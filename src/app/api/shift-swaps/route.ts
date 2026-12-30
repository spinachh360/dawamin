import { NextResponse } from "next/server";
import { getRequestSession } from "@/lib/server/authContext";
import { insertShiftSwapForOrg } from "@/lib/server/workspaceService";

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
