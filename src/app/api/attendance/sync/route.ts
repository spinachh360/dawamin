import { NextResponse } from "next/server";
import { logRouteError } from "@/lib/server/log";
import { evaluatePunchIn, evaluatePunchOut } from "@/core/attendanceEngine";
import type { AttendanceRecord, OfflinePunchItem } from "@/core/types";
import { getRequestSession, isAdminSession, requirePinChanged } from "@/lib/server/authContext";
import { consumeQuota, getClientIp } from "@/lib/server/rateLimit";
import { hasVerifiedStaffPunchCookie } from "@/lib/server/staffPunchToken";
import { readJsonBody } from "@/lib/server/validate";
import {
  insertAttendanceForOrg,
  insertAuditLogForOrg,
  loadWorkspaceForOrg,
  updateAttendanceForOrg,
} from "@/lib/server/workspaceService";

const MAX_PAST_DRIFT_MS = 7 * 86_400_000;
const MAX_FUTURE_DRIFT_MS = 2 * 60_000;

function validateOfflineTimestamp(iso: string, nowMs: number): { valid: boolean; reason?: string } {
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return { valid: false, reason: "INVALID_TIMESTAMP" };
  if (parsed > nowMs + MAX_FUTURE_DRIFT_MS || parsed < nowMs - MAX_PAST_DRIFT_MS) {
    return { valid: false, reason: "TIMESTAMP_DRIFT_EXCEEDED" };
  }
  return { valid: true };
}

export async function POST(req: Request) {
  let organizationId: string | undefined;
  try {
    const session = await getRequestSession();
    organizationId = session?.organizationId;
    if (!session) {
      return NextResponse.json({ ok: false, error: "UNAUTHORIZED" }, { status: 401 });
    }
    const pinGate = requirePinChanged(session);
    if (pinGate) return pinGate;

    // Per-org + per-IP quota: a whole site reconnecting at once stays well under this.
    const quota = consumeQuota(`sync:org:${session.organizationId}:ip:${getClientIp(req)}`, 300, 5 * 60_000);
    if (!quota.allowed) {
      return NextResponse.json(
        { ok: false, error: "RATE_LIMITED", errorCode: "RATE_LIMITED", retryAfterSeconds: quota.retryAfterSeconds },
        { status: 429, headers: { "Retry-After": String(quota.retryAfterSeconds) } }
      );
    }
    const body = await readJsonBody<{ queue: OfflinePunchItem[]; adminOverride?: boolean }>(req, 262_144);
    if (!Array.isArray(body.queue) || body.queue.length > 200) {
      return NextResponse.json({ ok: false, error: "INVALID_SYNC_QUEUE", errorCode: "INVALID_SYNC_QUEUE" }, { status: 400 });
    }
    const snap = await loadWorkspaceForOrg(session.organizationId, session.companyName);

    const synced: AttendanceRecord[] = [];
    const rejected: Array<{ clientId: string; reason: string }> = [];
    let runningRecords = [...snap.attendance];
    const nowMs = Date.now();

    for (const item of body.queue ?? []) {
      if (session.role === "employee" && item.userId !== session.userId) {
        rejected.push({ clientId: item.clientId, reason: "FORBIDDEN_OTHER_EMPLOYEE" });
        continue;
      }

      // Self-punch AND other-employee sync require verified PIN cookie, unless explicit adminOverride.
      const hasCookie = await hasVerifiedStaffPunchCookie(session.organizationId, item.userId);
      const isOverride = !hasCookie && isAdminSession(session) && body.adminOverride === true;
      if (!hasCookie && !isOverride) {
        rejected.push({ clientId: item.clientId, reason: "PIN_VERIFICATION_REQUIRED" });
        continue;
      }

      const driftCheck = validateOfflineTimestamp(item.timestampIso, nowMs);
      if (!driftCheck.valid) {
        rejected.push({ clientId: item.clientId, reason: driftCheck.reason || "TIMESTAMP_DRIFT_EXCEEDED" });
        continue;
      }

      const emp = snap.employees.find((e) => e.id === item.userId && e.isActive);
      // Branch is always server-derived from employee assignment.
      const branch = emp ? snap.branches.find((b) => b.id === emp.branchId) ?? snap.branches[0] : undefined;
      if (!emp || !branch) {
        rejected.push({ clientId: item.clientId, reason: "MISSING_ENTITY" });
        continue;
      }

      if (runningRecords.some((r) => r.offlineClientId === item.clientId)) {
        continue;
      }

      if (item.action === "in") {
        const res = evaluatePunchIn({
          employee: emp,
          branch,
          tenant: snap.tenant,
          existingRecords: runningRecords,
          timestampIso: item.timestampIso,
          deviceId: item.deviceId,
          latitude: item.latitude,
          longitude: item.longitude,
          enforceGeofence: true,
          allowAfterShiftEnd: isOverride,
          selfieUrl: item.selfieUrl,
          source: "offline_sync",
          offlineClientId: item.clientId,
        });
        if (res.ok) {
          const saved = await insertAttendanceForOrg(session.organizationId, res.record);
          if (isOverride) {
            await insertAuditLogForOrg(session.organizationId, {
              organizationId: session.organizationId,
              actorName: session.fullName,
              action: "ADMIN_PUNCH_OVERRIDE",
              entityType: "attendance",
              entityId: saved.id,
              summary: `Admin ${session.fullName} synced offline punch-in on behalf of ${emp.fullNameEn}`,
            });
          }
          runningRecords.unshift(saved);
          synced.push(saved);
        } else {
          rejected.push({ clientId: item.clientId, reason: res.errorCode });
        }
      } else {
        const res = evaluatePunchOut({
          employee: emp,
          branch,
          tenant: snap.tenant,
          existingRecords: runningRecords,
          timestampIso: item.timestampIso,
          deviceId: item.deviceId,
          latitude: item.latitude,
          longitude: item.longitude,
          enforceGeofence: true,
        });
        if (res.ok) {
          await updateAttendanceForOrg(session.organizationId, res.record);
          if (isOverride) {
            await insertAuditLogForOrg(session.organizationId, {
              organizationId: session.organizationId,
              actorName: session.fullName,
              action: "ADMIN_PUNCH_OVERRIDE",
              entityType: "attendance",
              entityId: res.record.id,
              summary: `Admin ${session.fullName} synced offline punch-out on behalf of ${emp.fullNameEn}`,
            });
          }
          runningRecords = runningRecords.map((r) => (r.id === res.record.id ? res.record : r));
          synced.push(res.record);
        } else {
          rejected.push({ clientId: item.clientId, reason: res.errorCode });
        }
      }
    }

    return NextResponse.json({ ok: true, syncedCount: synced.length, synced, rejected });
  } catch (err) {
    logRouteError("/api/attendance/sync", err, organizationId);
    return NextResponse.json({ ok: false, error: "Invalid sync payload", errorCode: "INVALID_SYNC_PAYLOAD" }, { status: 400 });
  }
}
