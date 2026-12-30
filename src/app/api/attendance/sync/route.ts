import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { evaluatePunchIn, evaluatePunchOut } from "@/core/attendanceEngine";
import type {
  AttendanceRecord,
  Branch,
  EmployeeProfile,
  OfflinePunchItem,
  TenantConfig,
} from "@/core/types";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth/session";

export async function POST(req: Request) {
  try {
    const cookieStore = await cookies();
    const session = await verifySessionToken(cookieStore.get(SESSION_COOKIE_NAME)?.value);
    if (!session) {
      return NextResponse.json({ ok: false, error: "UNAUTHORIZED" }, { status: 401 });
    }

    const body = (await req.json()) as {
      queue: OfflinePunchItem[];
      employees: EmployeeProfile[];
      branches: Branch[];
      tenant: TenantConfig;
      existingRecords: AttendanceRecord[];
    };

    if (
      !body.tenant?.id ||
      body.tenant.id !== session.organizationId ||
      body.employees?.some((e) => e.organizationId !== session.organizationId) ||
      body.branches?.some((b) => b.organizationId !== session.organizationId)
    ) {
      return NextResponse.json({ ok: false, error: "FORBIDDEN_TENANT" }, { status: 403 });
    }

    const synced: AttendanceRecord[] = [];
    const rejected: Array<{ clientId: string; reason: string }> = [];
    let runningRecords = [...body.existingRecords];

    for (const item of body.queue) {
      const emp = body.employees.find((e) => e.id === item.userId);
      const branch = body.branches.find((b) => b.id === item.branchId);
      if (!emp || !branch) {
        rejected.push({ clientId: item.clientId, reason: "MISSING_ENTITY" });
        continue;
      }

      // Deduplicate by offlineClientId
      if (runningRecords.some((r) => r.offlineClientId === item.clientId)) {
        continue;
      }

      if (item.action === "in") {
        const res = evaluatePunchIn({
          employee: emp,
          branch,
          tenant: body.tenant,
          existingRecords: runningRecords,
          timestampIso: item.timestampIso,
          deviceId: item.deviceId,
          latitude: item.latitude,
          longitude: item.longitude,
          enforceGeofence: true,
          selfieUrl: item.selfieUrl,
          source: "offline_sync",
          offlineClientId: item.clientId,
        });
        if (res.ok) {
          runningRecords.unshift(res.record);
          synced.push(res.record);
        } else {
          rejected.push({ clientId: item.clientId, reason: res.errorCode });
        }
      } else {
        const res = evaluatePunchOut({
          employee: emp,
          tenant: body.tenant,
          existingRecords: runningRecords,
          timestampIso: item.timestampIso,
          deviceId: item.deviceId,
        });
        if (res.ok) {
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
