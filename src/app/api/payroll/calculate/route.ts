import { NextResponse } from "next/server";
import { calculateMonthlyPayroll, type PayrollAdjustmentInput } from "@/core/payrollEngine";
import { getRequestSession, isAdminSession, requirePinChanged } from "@/lib/server/authContext";
import {
  loadAttendanceForPeriodForOrg,
  loadWorkspaceForOrg,
  savePayrollRunForOrg,
} from "@/lib/server/workspaceService";

export async function POST(req: Request) {
  try {
    const session = await getRequestSession();
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const pinGate = requirePinChanged(session);
    if (pinGate) return pinGate;
    if (!isAdminSession(session)) return NextResponse.json({ error: "Forbidden: Admin role required" }, { status: 403 });
    if (session.isDemo) return NextResponse.json({ error: "Create a company account to run payroll" }, { status: 403 });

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
  } catch {
    return NextResponse.json({ error: "Failed to calculate payroll" }, { status: 400 });
  }
}
