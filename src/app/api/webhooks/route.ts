import { NextResponse } from "next/server";
import { logRouteError } from "@/lib/server/log";
import { getRequestSession, isAdminSession } from "@/lib/server/authContext";
import { isHttpsUrl, readJsonBody } from "@/lib/server/validate";
import { insertWebhookForOrg } from "@/lib/server/workspaceService";

export async function POST(req: Request) {
  let organizationId: string | undefined;
  try {
    const session = await getRequestSession();
    organizationId = session?.organizationId;
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!isAdminSession(session)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    if (session.isDemo) return NextResponse.json({ error: "Demo mode is read-only" }, { status: 403 });

    const { targetUrl } = await readJsonBody<{ targetUrl: string }>(req, 16_384);
    if (!isHttpsUrl(targetUrl)) {
      return NextResponse.json({ error: "Webhook URL must be a valid https:// URL", errorCode: "INVALID_WEBHOOK_URL" }, { status: 400 });
    }
    await insertWebhookForOrg(session.organizationId, targetUrl);
    return NextResponse.json({ ok: true });
  } catch (err) {
    logRouteError("/api/webhooks", err, organizationId);
    return NextResponse.json({ error: "Failed to add webhook", errorCode: "WEBHOOK_FAILED" }, { status: 400 });
  }
}
