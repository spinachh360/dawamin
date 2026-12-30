import { NextResponse } from "next/server";
import { logRouteError } from "@/lib/server/log";
import { calculateMonthlyPayroll, type PayrollAdjustmentInput } from "@/core/payrollEngine";
import { getRequestSession, isAdminSession, requirePinChanged } from "@/lib/server/authContext";
import { consumeQuota } from "@/lib/server/rateLimit";
import {
  loadAttendanceForPeriodForOrg,
  loadWorkspaceForOrg,
  savePayrollRunForOrg,
} from "@/lib/server/workspaceService";

export async function POST(req: Request) {
  let organizationId: string | undefined;
  try {
    const session = await getRequestSession();
    organizationId = session?.organizationId;
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const pinGate = requirePinChanged(session);
    if (pinGate) return pinGate;
    if (!isAdminSession(session)) return NextResponse.json({ error: "Forbidden: Admin role required" }, { status: 403 });
    if (session.isDemo) return NextResponse.json({ error: "Create a company account to run payroll" }, { status: 403 });

    const quota = consumeQuota(`payroll-calculate:org:${session.organizationId}`, 30, 60 * 60_000);
    if (!quota.allowed) {
      return NextResponse.json(
        { error: "Too many payroll requests. Try again later.", errorCode: "RATE_LIMITED", retryAfterSeconds: quota.retryAfterSeconds },
        { status: 429, headers: { "Retry-After": String(quota.retryAfterSeconds) } }
      );
    }
    const body = (await req.json()) as {
      periodMonth: string;
      adjustments?: PayrollAdjustmentInput[];
    };

    if (!body.periodMonth || !/^\d{4}-\d{2}$/.test(body.periodMonth)) {
      return NextResponse.json({ error: "periodMonth must be YYYY-MM" }, { status: 400 });
    }

    const [snap, periodAttendance] = await Promise.all([
      loadWorkspaceForOrg(session.organizationId, session.companyName),
      loadAttendanceForPeriodForOrg(session.organizationId, body.periodMonth),
    ]);

    const run = calculateMonthlyPayroll({
      organizationId: session.organizationId,
      periodMonth: body.periodMonth,
      employees: snap.employees,
      attendance: periodAttendance,
      leaves: snap.leaves,
      tenant: snap.tenant,
      adjustments: body.adjustments,
    });

    const saved = await savePayrollRunForOrg(session.organizationId, run);
    return NextResponse.json({ ok: true, payrollRun: saved });
  } catch (err) {
    logRouteError("/api/payroll/calculate", err, organizationId);
    return NextResponse.json({ error: "Failed to calculate payroll", errorCode: "PAYROLL_FAILED" }, { status: 400 });
  }
}
