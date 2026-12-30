import { NextResponse } from "next/server";
import { logRouteError } from "@/lib/server/log";
import { getRequestSession, isAdminSession } from "@/lib/server/authContext";
import { isDemoOrgId } from "@/lib/server/demoStore";
import { consumeQuota, getClientIp } from "@/lib/server/rateLimit";
import { reviewAlertForOrg } from "@/lib/server/workspaceService";

export async function POST(req: Request) {
  let organizationId: string | undefined;
  try {
    const session = await getRequestSession();
    organizationId = session?.organizationId;
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!isAdminSession(session)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    if (session.isDemo) {
      if (!isDemoOrgId(session.organizationId)) {
        return NextResponse.json({ error: "Invalid demo workspace" }, { status: 403 });
      }
      const quota = consumeQuota(`demo:act:${getClientIp(req)}`, 60, 5 * 60_000);
      if (!quota.allowed) {
        return NextResponse.json(
          { error: `Demo action rate limit reached. Try again in ${quota.retryAfterSeconds}s.` },
          { status: 429, headers: { "Retry-After": String(quota.retryAfterSeconds) } }
        );
      }
    }

    const { alertId } = (await req.json()) as { alertId: string };
    await reviewAlertForOrg(session.organizationId, alertId, session.fullName);
    return NextResponse.json({ ok: true });
  } catch (err) {
    logRouteError("/api/alerts/review", err, organizationId);
    return NextResponse.json({ error: "Failed to review alert", errorCode: "INTERNAL_ERROR" }, { status: 400 });
  }
}
