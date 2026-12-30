import { NextResponse } from "next/server";
import { logRouteError } from "@/lib/server/log";
import type { LeaveType } from "@/core/types";
import { getRequestSession, isAdminSession, requirePinChanged } from "@/lib/server/authContext";
import { getLocalDateAndMinutes } from "@/core/attendanceEngine";
import { isBoundedString, isEnum, isId, isIsoDate, readJsonBody } from "@/lib/server/validate";
import { insertLeaveForOrg, loadWorkspaceForOrg, updateLeaveStatusForOrg } from "@/lib/server/workspaceService";

export async function POST(req: Request) {
  let organizationId: string | undefined;
  try {
    const session = await getRequestSession();
    organizationId = session?.organizationId;
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const pinGate = requirePinChanged(session);
    if (pinGate) return pinGate;

    const body = await readJsonBody<{
      userId: string;
      leaveType: LeaveType;
      startDate: string;
      endDate: string;
      daysCount: number;
      reason: string;
    }>(req, 16_384);

    const userId = body.userId || session.userId;
    if (session.role === "employee" && userId !== session.userId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const reason = typeof body.reason === "string" ? body.reason.trim() : "";
    if (!isBoundedString(reason, 1, 500)) return NextResponse.json({ error: "REASON_REQUIRED", errorCode: "REASON_REQUIRED" }, { status: 400 });
    if (!isIsoDate(body.startDate) || !isIsoDate(body.endDate) || body.endDate < body.startDate ||
        Date.parse(body.endDate) - Date.parse(body.startDate) > 366 * 86_400_000) {
      return NextResponse.json({ error: "INVALID_DATE_RANGE", errorCode: "INVALID_DATE_RANGE" }, { status: 400 });
    }
    if (!isEnum(body.leaveType, ["annual", "sick", "unpaid", "emergency"] as const)) {
      return NextResponse.json({ error: "INVALID_LEAVE_TYPE", errorCode: "INVALID_LEAVE_TYPE" }, { status: 400 });
    }
    // No same-day leave while clocked in, except emergency.
    const snap = await loadWorkspaceForOrg(session.organizationId, session.companyName);
    const { dateKey: today } = getLocalDateAndMinutes(new Date().toISOString(), snap.tenant.timezone);
    const clockedIn = snap.attendance.some((r) => r.userId === userId && !r.clockOutAt);
    if (body.startDate <= today && today <= body.endDate && clockedIn && body.leaveType !== "emergency") {
      return NextResponse.json({ error: "CLOCKED_IN_SAME_DAY" }, { status: 422 });
    }
    const daysCount =
      Math.round((Date.parse(body.endDate) - Date.parse(body.startDate)) / 86_400_000) + 1;
    await insertLeaveForOrg(session.organizationId, {
      id: `lv_${Date.now()}`,
      organizationId: session.organizationId,
      userId,
      leaveType: body.leaveType,
      startDate: body.startDate,
      endDate: body.endDate,
      daysCount,
      reason,
      status: "pending",
      createdAt: new Date().toISOString(),
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    logRouteError("/api/leaves", err, organizationId);
    return NextResponse.json({ error: "Failed to submit leave", errorCode: "LEAVE_SUBMIT_FAILED" }, { status: 400 });
  }
}

export async function PATCH(req: Request) {
  let organizationId: string | undefined;
  try {
    const session = await getRequestSession();
    organizationId = session?.organizationId;
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!isAdminSession(session)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    if (session.isDemo) return NextResponse.json({ error: "Demo mode is read-only" }, { status: 403 });

    const { leaveId, status } = await readJsonBody<{ leaveId: string; status: "approved" | "rejected" }>(req, 16_384);
    if (!isId(leaveId) || !isEnum(status, ["approved", "rejected"] as const)) {
      return NextResponse.json({ error: "Invalid request", errorCode: "INVALID_LEAVE_UPDATE" }, { status: 400 });
    }
    await updateLeaveStatusForOrg(session.organizationId, leaveId, status, session.fullName);
    return NextResponse.json({ ok: true });
  } catch (err) {
    logRouteError("/api/leaves", err, organizationId);
    return NextResponse.json({ error: "Failed to update leave", errorCode: "LEAVE_UPDATE_FAILED" }, { status: 400 });
  }
}
