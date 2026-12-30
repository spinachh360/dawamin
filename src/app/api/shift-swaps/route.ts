import { NextResponse } from "next/server";
import { getRequestSession, isAdminSession } from "@/lib/server/authContext";
import { insertShiftSwapForOrg, updateShiftSwapStatusForOrg } from "@/lib/server/workspaceService";

export async function POST(req: Request) {
  try {
    const session = await getRequestSession();
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = (await req.json()) as {
      requesterId: string;
      targetUserId: string;
      shiftDate: string;
      reason: string;
    };

    await insertShiftSwapForOrg(session.organizationId, {
      id: `sw_${Date.now()}`,
      organizationId: session.organizationId,
      requesterId: body.requesterId || session.userId,
      targetUserId: body.targetUserId,
      shiftDate: body.shiftDate,
      reason: body.reason,
      status: "pending",
      createdAt: new Date().toISOString(),
    });

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Failed to request shift swap" }, { status: 400 });
  }
}

export async function PATCH(req: Request) {
  try {
    const session = await getRequestSession();
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!isAdminSession(session)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    if (session.isDemo) return NextResponse.json({ error: "Demo mode is read-only" }, { status: 403 });

    const { swapId, status } = (await req.json()) as { swapId: string; status: "approved" | "rejected" };
    if (!swapId || (status !== "approved" && status !== "rejected")) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }
    await updateShiftSwapStatusForOrg(session.organizationId, swapId, status, session.fullName);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Failed to update shift swap" }, { status: 400 });
  }
}
