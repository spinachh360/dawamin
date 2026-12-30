import { NextResponse } from "next/server";
import { evaluatePunchIn, evaluatePunchOut } from "@/core/attendanceEngine";
import type { AttendanceRecord, OfflinePunchItem } from "@/core/types";
import { getRequestSession } from "@/lib/server/authContext";
import {
  insertAttendanceForOrg,
  loadWorkspaceForOrg,
  updateAttendanceForOrg,
} from "@/lib/server/workspaceService";

export async function POST(req: Request) {
  try {
    const session = await getRequestSession();
    if (!session) {
      return NextResponse.json({ ok: false, error: "UNAUTHORIZED" }, { status: 401 });
    }

    const body = (await req.json()) as { queue: OfflinePunchItem[] };
    const snap = await loadWorkspaceForOrg(session.organizationId, session.companyName);

    const synced: AttendanceRecord[] = [];
    const rejected: Array<{ clientId: string; reason: string }> = [];
    let runningRecords = [...snap.attendance];

    for (const item of body.queue ?? []) {
      const emp = snap.employees.find((e) => e.id === item.userId);
      const branch = snap.branches.find((b) => b.id === item.branchId) ?? snap.branches[0];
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
          enforceGeofence: false,
          selfieUrl: item.selfieUrl,
          source: "offline_sync",
          offlineClientId: item.clientId,
        });
        if (res.ok) {
          const saved = await insertAttendanceForOrg(session.organizationId, res.record);
          runningRecords.unshift(saved);
          synced.push(saved);
        } else {
          rejected.push({ clientId: item.clientId, reason: res.errorCode });
        }
      } else {
        const res = evaluatePunchOut({
          employee: emp,
          tenant: snap.tenant,
          existingRecords: runningRecords,
          timestampIso: item.timestampIso,
          deviceId: item.deviceId,
        });
        if (res.ok) {
          await updateAttendanceForOrg(session.organizationId, res.record);
          runningRecords = runningRecords.map((r) => (r.id === res.record.id ? res.record : r));
          synced.push(res.record);
        } else {
          rejected.push({ clientId: item.clientId, reason: res.errorCode });
        }
      }
    }

    return NextResponse.json({ ok: true, syncedCount: synced.length, synced, rejected });
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid sync payload" }, { status: 400 });
  }
}
