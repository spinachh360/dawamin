import { NextResponse } from "next/server";
import type { LeaveType } from "@/core/types";
import { getRequestSession, isAdminSession, requirePinChanged } from "@/lib/server/authContext";
import { getLocalDateAndMinutes } from "@/core/attendanceEngine";
import { insertLeaveForOrg, loadWorkspaceForOrg, updateLeaveStatusForOrg } from "@/lib/server/workspaceService";

export async function POST(req: Request) {
  try {
    const session = await getRequestSession();
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const pinGate = requirePinChanged(session);
    if (pinGate) return pinGate;

    const body = (await req.json()) as {
      userId: string;
      leaveType: LeaveType;
      startDate: string;
      endDate: string;
      daysCount: number;
      reason: string;
    };

    const userId = body.userId || session.userId;
    if (session.role === "employee" && userId !== session.userId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const reason = (body.reason ?? "").trim();
    const dateRe = /^\d{4}-\d{2}-\d{2}$/;
    if (!reason) return NextResponse.json({ error: "REASON_REQUIRED" }, { status: 400 });
    if (!dateRe.test(body.startDate ?? "") || !dateRe.test(body.endDate ?? "") || body.endDate < body.startDate) {
      return NextResponse.json({ error: "INVALID_DATE_RANGE" }, { status: 400 });
    }
    if (!["annual", "sick", "unpaid", "emergency"].includes(body.leaveType)) {
      return NextResponse.json({ error: "INVALID_LEAVE_TYPE" }, { status: 400 });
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
  } catch {
    return NextResponse.json({ error: "Failed to submit leave" }, { status: 400 });
  }
}

export async function PATCH(req: Request) {
  try {
    const session = await getRequestSession();
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!isAdminSession(session)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    if (session.isDemo) return NextResponse.json({ error: "Demo mode is read-only" }, { status: 403 });

    const { leaveId, status } = (await req.json()) as { leaveId: string; status: "approved" | "rejected" };
    await updateLeaveStatusForOrg(session.organizationId, leaveId, status, session.fullName);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Failed to update leave" }, { status: 400 });
  }
}
