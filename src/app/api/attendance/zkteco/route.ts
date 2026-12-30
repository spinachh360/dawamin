import { NextResponse } from "next/server";
import { parseZKTecoCsv } from "@/core/attendanceEngine";
import { getRequestSession, isAdminSession } from "@/lib/server/authContext";
import { insertAttendanceForOrg, loadWorkspaceForOrg } from "@/lib/server/workspaceService";

export async function POST(req: Request) {
  try {
    const session = await getRequestSession();
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!isAdminSession(session)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    if (session.isDemo) return NextResponse.json({ error: "Demo mode is read-only" }, { status: 403 });

    const { csvText } = (await req.json()) as { csvText: string };
    const rows = parseZKTecoCsv(csvText || "");
    const snap = await loadWorkspaceForOrg(session.organizationId, session.companyName);

    let count = 0;
    for (const row of rows) {
      const emp = snap.employees.find((e) => e.zktecoPin === row.zktecoPin);
      if (!emp) continue;
      await insertAttendanceForOrg(session.organizationId, {
        id: `zk_${Date.now()}`,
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
      count++;
    }

    return NextResponse.json({ ok: true, importedCount: count });
  } catch {
    return NextResponse.json({ error: "Failed to import ZKTeco logs" }, { status: 400 });
  }
}
