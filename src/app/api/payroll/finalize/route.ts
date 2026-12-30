import { NextResponse } from "next/server";
import { logRouteError } from "@/lib/server/log";
import { getRequestSession, isAdminSession, requirePinChanged } from "@/lib/server/authContext";
import { consumeQuota } from "@/lib/server/rateLimit";
import { finalizePayrollRunForOrg, insertAuditLogForOrg } from "@/lib/server/workspaceService";

export async function POST(req: Request) {
  let organizationId: string | undefined;
  try {
    const session = await getRequestSession();
    organizationId = session?.organizationId;
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const pinGate = requirePinChanged(session);
    if (pinGate) return pinGate;
    if (!isAdminSession(session)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    if (session.isDemo) return NextResponse.json({ error: "Demo mode is read-only" }, { status: 403 });

    const quota = consumeQuota(`payroll-finalize:org:${session.organizationId}`, 20, 60 * 60_000);
    if (!quota.allowed) {
      return NextResponse.json(
        { error: "Too many payroll requests. Try again later.", errorCode: "RATE_LIMITED", retryAfterSeconds: quota.retryAfterSeconds },
        { status: 429, headers: { "Retry-After": String(quota.retryAfterSeconds) } }
      );
    }
    const { runId } = (await req.json()) as { runId: string };
    await finalizePayrollRunForOrg(session.organizationId, runId, session.fullName);
    await insertAuditLogForOrg(session.organizationId, {
      organizationId: session.organizationId,
      actorName: session.fullName,
      action: "PAYROLL_FINALIZED",
      entityType: "payroll_run",
      entityId: runId,
      summary: `Payroll finalized by ${session.fullName}`,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    logRouteError("/api/payroll/finalize", err, organizationId);
    return NextResponse.json({ error: "Failed to finalize payroll", errorCode: "PAYROLL_FAILED" }, { status: 400 });
  }
}
