import { NextResponse } from "next/server";
import type { LeaveType } from "@/core/types";
import { getRequestSession, isAdminSession, requirePinChanged } from "@/lib/server/authContext";
import { insertLeaveForOrg, updateLeaveStatusForOrg } from "@/lib/server/workspaceService";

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

    await insertLeaveForOrg(session.organizationId, {
      id: `lv_${Date.now()}`,
      organizationId: session.organizationId,
      userId: body.userId || session.userId,
      leaveType: body.leaveType,
      startDate: body.startDate,
      endDate: body.endDate,
      daysCount: body.daysCount,
      reason: body.reason,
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
