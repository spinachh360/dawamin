import { NextResponse } from "next/server";
import { getRequestSession, isAdminSession, requirePinChanged } from "@/lib/server/authContext";
import { finalizePayrollRunForOrg, insertAuditLogForOrg } from "@/lib/server/workspaceService";

export async function POST(req: Request) {
  try {
    const session = await getRequestSession();
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const pinGate = requirePinChanged(session);
    if (pinGate) return pinGate;
    if (!isAdminSession(session)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    if (session.isDemo) return NextResponse.json({ error: "Demo mode is read-only" }, { status: 403 });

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
  } catch {
    return NextResponse.json({ error: "Failed to finalize payroll" }, { status: 400 });
  }
}
