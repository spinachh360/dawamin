import { NextResponse } from "next/server";
import type { Branch } from "@/core/types";
import { getRequestSession, isAdminSession, requirePinChanged } from "@/lib/server/authContext";
import { deleteBranchForOrg, upsertBranchForOrg } from "@/lib/server/workspaceService";

export async function POST(req: Request) {
  try {
    const session = await getRequestSession();
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const pinGate = requirePinChanged(session);
    if (pinGate) return pinGate;
    if (!isAdminSession(session)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    if (session.isDemo) return NextResponse.json({ error: "Demo mode is read-only" }, { status: 403 });

    const body = (await req.json()) as Partial<Branch> & { nameAr: string; nameEn: string };
    const branch = await upsertBranchForOrg(session.organizationId, body);
    return NextResponse.json({ ok: true, branch });
  } catch {
    return NextResponse.json({ error: "Failed to save branch" }, { status: 400 });
  }
}

export async function DELETE(req: Request) {
  try {
    const session = await getRequestSession();
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!isAdminSession(session)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    if (session.isDemo) return NextResponse.json({ error: "Demo mode is read-only" }, { status: 403 });

    const { branchId } = (await req.json()) as { branchId: string };
    await deleteBranchForOrg(session.organizationId, branchId);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Failed to delete branch" }, { status: 400 });
  }
}
