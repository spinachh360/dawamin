import { NextResponse } from "next/server";
import { logRouteError } from "@/lib/server/log";
import { parseZKTecoCsv } from "@/core/attendanceEngine";
import type { AttendanceRecord } from "@/core/types";
import { getRequestSession, isAdminSession } from "@/lib/server/authContext";
import { insertAttendanceBatchForOrg, loadWorkspaceForOrg } from "@/lib/server/workspaceService";

export async function POST(req: Request) {
  let organizationId: string | undefined;
  try {
    const session = await getRequestSession();
    organizationId = session?.organizationId;
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!isAdminSession(session)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    if (session.isDemo) return NextResponse.json({ error: "Demo mode is read-only" }, { status: 403 });

    const { csvText } = (await req.json()) as { csvText: string };
    const rows = parseZKTecoCsv(csvText || "");
    const snap = await loadWorkspaceForOrg(session.organizationId, session.companyName);

    const empByZktecoPin = new Map(
      snap.employees.filter((e) => Boolean(e.zktecoPin)).map((e) => [e.zktecoPin as string, e])
    );

    const batch: AttendanceRecord[] = [];
    const baseTs = Date.now();
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const emp = empByZktecoPin.get(row.zktecoPin);
      if (!emp) continue;
      batch.push({
        id: `zk_${baseTs}_${i}`,
        organizationId: session.organizationId,
        userId: emp.id,
        branchId: emp.branchId,
        workDate: row.workDate,
        clockInAt: row.timestampIso,
        clockOutAt: null,
        geofenceStatus: "biometric",
        source: "zkteco_csv",
        status: "on_time",
        lateMinutes: 0,
        earlyLeaveMinutes: 0,
        overtimeMinutes: 0,
      });
    }

    await insertAttendanceBatchForOrg(session.organizationId, batch);

    return NextResponse.json({ ok: true, importedCount: batch.length });
  } catch (err) {
    logRouteError("/api/attendance/zkteco", err, organizationId);
    return NextResponse.json({ error: "Failed to import ZKTeco logs", errorCode: "INTERNAL_ERROR" }, { status: 400 });
  }
}
