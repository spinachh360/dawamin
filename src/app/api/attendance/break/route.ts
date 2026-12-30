import { NextResponse } from "next/server";
import { logRouteError } from "@/lib/server/log";
import { getRequestSession, isAdminSession, requirePinChanged } from "@/lib/server/authContext";
import { hasVerifiedStaffPunchCookie } from "@/lib/server/staffPunchToken";
import { loadWorkspaceForOrg, updateAttendanceForOrg } from "@/lib/server/workspaceService";

// Staff break start/end, recorded on the open attendance record.
export async function POST(req: Request) {
  let organizationId: string | undefined;
  try {
    const session = await getRequestSession();
    organizationId = session?.organizationId;
    if (!session) return NextResponse.json({ ok: false, errorCode: "UNAUTHORIZED" }, { status: 401 });
    const pinGate = requirePinChanged(session);
    if (pinGate) return pinGate;
    const body = (await req.json()) as { action: "start" | "end"; userId: string };
    if (!body.userId || (body.action !== "start" && body.action !== "end")) {
      return NextResponse.json({ ok: false, errorCode: "INVALID_BREAK_REQUEST" }, { status: 400 });
    }
    if (session.role === "employee" && body.userId !== session.userId) {
      return NextResponse.json({ ok: false, errorCode: "FORBIDDEN_OTHER_EMPLOYEE" }, { status: 403 });
    }
    const verified =
      (await hasVerifiedStaffPunchCookie(session.organizationId, body.userId)) || isAdminSession(session);
    if (!verified) return NextResponse.json({ ok: false, errorCode: "PIN_VERIFICATION_REQUIRED" }, { status: 401 });

    const snap = await loadWorkspaceForOrg(session.organizationId, session.companyName);
    const open = snap.attendance.find((r) => r.userId === body.userId && !r.clockOutAt);
    if (!open) return NextResponse.json({ ok: false, errorCode: "NO_ACTIVE_SHIFT" }, { status: 422 });
    const nowIso = new Date().toISOString();
    if (body.action === "start") {
      if (open.breakStartedAt) return NextResponse.json({ ok: false, errorCode: "ALREADY_ON_BREAK" }, { status: 422 });
      const rec = { ...open, breakStartedAt: nowIso };
      await updateAttendanceForOrg(session.organizationId, rec);
      return NextResponse.json({ ok: true, record: rec });
    }
    if (!open.breakStartedAt) return NextResponse.json({ ok: false, errorCode: "NOT_ON_BREAK" }, { status: 422 });
    const mins = Math.max(0, Math.round((Date.parse(nowIso) - Date.parse(open.breakStartedAt)) / 60000));
    const rec = {
      ...open,
      breakStartedAt: null,
      breakEndedAt: nowIso,
      breakMinutes: (open.breakMinutes ?? 0) + mins,
    };
    await updateAttendanceForOrg(session.organizationId, rec);
    return NextResponse.json({ ok: true, record: rec });
  } catch (err) {
    logRouteError("/api/attendance/break", err, organizationId);
    return NextResponse.json({ ok: false, error: "Invalid break payload", errorCode: "INTERNAL_ERROR" }, { status: 400 });
  }
}
