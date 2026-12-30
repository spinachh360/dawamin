import { NextResponse } from "next/server";
import { logRouteError } from "@/lib/server/log";
import { getRequestSession, isAdminSession } from "@/lib/server/authContext";
import { isBoundedString, isEnum, isId, isIsoDate, readJsonBody } from "@/lib/server/validate";
import { insertShiftSwapForOrg, updateShiftSwapStatusForOrg } from "@/lib/server/workspaceService";

export async function POST(req: Request) {
  let organizationId: string | undefined;
  try {
    const session = await getRequestSession();
    organizationId = session?.organizationId;
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = await readJsonBody<{
      requesterId: string;
      targetUserId: string;
      shiftDate: string;
      reason: string;
    }>(req, 16_384);
    const requesterId = body.requesterId || session.userId;
    if (!isId(requesterId) || !isId(body.targetUserId) || requesterId === body.targetUserId ||
        (session.role === "employee" && requesterId !== session.userId) ||
        !isIsoDate(body.shiftDate) || !isBoundedString(body.reason ?? "", 0, 500)) {
      return NextResponse.json({ error: "Invalid shift swap request", errorCode: "INVALID_SHIFT_SWAP" }, { status: 400 });
    }

    await insertShiftSwapForOrg(session.organizationId, {
      id: `sw_${Date.now()}`,
      organizationId: session.organizationId,
      requesterId,
      targetUserId: body.targetUserId,
      shiftDate: body.shiftDate,
      reason: (body.reason ?? "").trim(),
      status: "pending",
      createdAt: new Date().toISOString(),
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    logRouteError("/api/shift-swaps", err, organizationId);
    return NextResponse.json({ error: "Failed to request shift swap", errorCode: "SHIFT_SWAP_FAILED" }, { status: 400 });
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

    const { swapId, status } = await readJsonBody<{ swapId: string; status: "approved" | "rejected" }>(req, 16_384);
    if (!isId(swapId) || !isEnum(status, ["approved", "rejected"] as const)) {
      return NextResponse.json({ error: "Invalid request", errorCode: "INVALID_SHIFT_SWAP_UPDATE" }, { status: 400 });
    }
    await updateShiftSwapStatusForOrg(session.organizationId, swapId, status, session.fullName);
    return NextResponse.json({ ok: true });
  } catch (err) {
    logRouteError("/api/shift-swaps", err, organizationId);
    return NextResponse.json({ error: "Failed to update shift swap", errorCode: "SHIFT_SWAP_UPDATE_FAILED" }, { status: 400 });
  }
}
