import { NextResponse } from "next/server";
import type { AttendanceRecord } from "@/core/types";
import { getRequestSession, isAdminSession } from "@/lib/server/authContext";
import {
  insertAuditLogForOrg,
  loadWorkspaceForOrg,
  updateAttendanceForOrg,
} from "@/lib/server/workspaceService";

export async function POST(req: Request) {
  try {
    const session = await getRequestSession();
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!isAdminSession(session)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    if (session.isDemo) return NextResponse.json({ error: "Demo mode is read-only" }, { status: 403 });

    const body = (await req.json()) as {
      id: string;
      status: AttendanceRecord["status"];
      lateMinutes: number;
      overtimeMinutes: number;
    };

    const snap = await loadWorkspaceForOrg(session.organizationId, session.companyName);
    const existing = snap.attendance.find((a) => a.id === body.id);
    if (!existing) {
      return NextResponse.json({ error: "Record not found" }, { status: 404 });
    }

    const updated: AttendanceRecord = {
      ...existing,
      status: body.status,
      lateMinutes: body.lateMinutes,
      overtimeMinutes: body.overtimeMinutes,
      adjustedBy: session.fullName,
      adjustedAt: new Date().toISOString(),
    };

    await updateAttendanceForOrg(session.organizationId, updated);
    await insertAuditLogForOrg(session.organizationId, {
      organizationId: session.organizationId,
      actorName: session.fullName,
      action: "ATTENDANCE_OVERRIDE",
      entityType: "attendance_log",
      entityId: updated.id,
      summary: `Attendance override (${updated.status}) by ${session.fullName}`,
    });

    return NextResponse.json({ ok: true, record: updated });
  } catch {
    return NextResponse.json({ error: "Failed to override attendance" }, { status: 400 });
  }
}
