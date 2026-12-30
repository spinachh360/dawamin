import { NextResponse } from "next/server";
import { getRequestSession, isAdminSession, requirePinChanged } from "@/lib/server/authContext";
import { consumeQuota, getClientIp } from "@/lib/server/rateLimit";
import { exportOrgDataForOrg } from "@/lib/server/workspaceService";

/**
 * GET /api/workspace/export — full JSON export of the caller's own
 * organization (owner / HR admin only). Secrets (password/PIN hashes,
 * invite tokens) are stripped in the store layer.
 */
export async function GET(req: Request) {
  try {
    const session = await getRequestSession();
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const pinGate = requirePinChanged(session);
    if (pinGate) return pinGate;
    if (!isAdminSession(session)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    if (session.isDemo) return NextResponse.json({ error: "Demo mode is read-only" }, { status: 403 });

    const quota = consumeQuota(
      `org-export:${session.organizationId}:${session.userId}:${getClientIp(req)}`,
      5,
      60 * 60_000
    );
    if (!quota.allowed) {
      return NextResponse.json(
        { error: "Too many export requests. Please try again later.", errorCode: "RATE_LIMITED" },
        { status: 429, headers: { "Retry-After": String(quota.retryAfterSeconds) } }
      );
    }

    const data = await exportOrgDataForOrg(session.organizationId, session.companyName);
    const stamp = new Date().toISOString().slice(0, 10);
    return NextResponse.json(data, {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
        "Content-Disposition": `attachment; filename="dawamin-export-${stamp}.json"`,
      },
    });
  } catch (err) {
    console.error(
      JSON.stringify({
        level: "error",
        event: "org_export_failed",
        error: err instanceof Error ? err.message : String(err),
      })
    );
    return NextResponse.json({ error: "Failed to export organization data" }, { status: 500 });
  }
}
