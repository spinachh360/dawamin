import { NextResponse } from "next/server";
import { getRequestSession } from "@/lib/server/authContext";
import { verifyStaffPinForOrg } from "@/lib/server/workspaceService";

export async function POST(req: Request) {
  try {
    const session = await getRequestSession();
    if (!session) return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });

    const { userId, pin } = (await req.json()) as { userId: string; pin: string };
    if (!userId || !pin) {
      return NextResponse.json({ ok: false, error: "Missing userId or PIN" }, { status: 400 });
    }

    const ok = await verifyStaffPinForOrg(session.organizationId, userId, pin);
    if (!ok) {
      return NextResponse.json({ ok: false, error: "Incorrect PIN" }, { status: 401 });
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false, error: "Verification failed" }, { status: 400 });
  }
}
