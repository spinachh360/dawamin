import { NextResponse } from "next/server";
import { getRequestSession, requirePinChanged } from "@/lib/server/authContext";
import { consumeQuota, getClientIp } from "@/lib/server/rateLimit";
import { requestOrgDeletionForOrg } from "@/lib/server/workspaceService";

/**
 * POST /api/workspace/deletion-request — records an organization
 * deletion REQUEST for manual verification. Nothing is deleted here.
 * Owner / super-admin only, and the caller must type the confirmation.
 */
export async function POST(req: Request) {
  try {
    const session = await getRequestSession();
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const pinGate = requirePinChanged(session);
    if (pinGate) return pinGate;
    if (session.role !== "owner" && session.role !== "super_admin") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    if (session.isDemo) return NextResponse.json({ error: "Demo mode is read-only" }, { status: 403 });

    const quota = consumeQuota(
      `org-deletion-request:${session.organizationId}:${session.userId}:${getClientIp(req)}`,
      3,
      24 * 60 * 60_000
    );
    if (!quota.allowed) {
      return NextResponse.json(
        { error: "Too many deletion requests. Please try again later.", errorCode: "RATE_LIMITED" },
        { status: 429, headers: { "Retry-After": String(quota.retryAfterSeconds) } }
      );
    }

    const body = (await req.json().catch(() => ({}))) as {
      confirmation?: string;
      reason?: string;
    };
    if (body.confirmation !== "DELETE") {
      return NextResponse.json(
        {
          error: 'Please type DELETE to confirm you want to request organization deletion.',
          errorCode: "CONFIRMATION_REQUIRED",
        },
        { status: 400 }
      );
    }
    const reason = (body.reason ?? "").trim().slice(0, 500);

    const result = await requestOrgDeletionForOrg(session.organizationId, session.fullName, reason);
    return NextResponse.json({
      ok: true,
      alreadyPending: result.alreadyPending,
      message:
        "Deletion request recorded. Nothing has been deleted yet — support will verify ownership before scheduling deletion.",
    });
  } catch (err) {
    console.error(
      JSON.stringify({
        level: "error",
        event: "org_deletion_request_failed",
        error: err instanceof Error ? err.message : String(err),
      })
    );
    return NextResponse.json({ error: "Failed to record deletion request" }, { status: 500 });
  }
}
