import { NextResponse } from "next/server";
import { getRequestSession, isAdminSession } from "@/lib/server/authContext";
import { insertWebhookForOrg } from "@/lib/server/workspaceService";

export async function POST(req: Request) {
  try {
    const session = await getRequestSession();
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!isAdminSession(session)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    if (session.isDemo) return NextResponse.json({ error: "Demo mode is read-only" }, { status: 403 });

    const { targetUrl } = (await req.json()) as { targetUrl: string };
    if (!targetUrl?.startsWith("https://")) {
      return NextResponse.json({ error: "Webhook URL must start with https://" }, { status: 400 });
    }
    await insertWebhookForOrg(session.organizationId, targetUrl);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Failed to add webhook" }, { status: 400 });
  }
}
