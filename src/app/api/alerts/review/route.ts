import { NextResponse } from "next/server";
import { getRequestSession, isAdminSession } from "@/lib/server/authContext";
import { reviewAlertForOrg } from "@/lib/server/workspaceService";

export async function POST(req: Request) {
  try {
    const session = await getRequestSession();
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!isAdminSession(session)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    if (session.isDemo) return NextResponse.json({ error: "Demo mode is read-only" }, { status: 403 });

    const { alertId } = (await req.json()) as { alertId: string };
    await reviewAlertForOrg(session.organizationId, alertId, session.fullName);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Failed to review alert" }, { status: 400 });
  }
}
