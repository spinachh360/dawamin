import { NextResponse } from "next/server";
import { calculateMonthlyPayroll, type PayrollAdjustmentInput } from "@/core/payrollEngine";
import { getRequestSession, isAdminSession } from "@/lib/server/authContext";
import { loadWorkspaceForOrg, savePayrollRunForOrg } from "@/lib/server/workspaceService";

export async function POST(req: Request) {
  try {
    const session = await getRequestSession();
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!isAdminSession(session)) return NextResponse.json({ error: "Forbidden: Admin role required" }, { status: 403 });
    if (session.isDemo) return NextResponse.json({ error: "Create a company account to run payroll" }, { status: 403 });

    const body = (await req.json()) as {
      periodMonth: string;
      adjustments?: PayrollAdjustmentInput[];
    };

    if (!body.periodMonth || !/^\d{4}-\d{2}$/.test(body.periodMonth)) {
      return NextResponse.json({ error: "periodMonth must be YYYY-MM" }, { status: 400 });
    }

    const snap = await loadWorkspaceForOrg(session.organizationId, session.companyName);
    const run = calculateMonthlyPayroll({
      organizationId: session.organizationId,
      periodMonth: body.periodMonth,
      employees: snap.employees,
      attendance: snap.attendance,
      leaves: snap.leaves,
      adjustments: body.adjustments,
    });

    const saved = await savePayrollRunForOrg(session.organizationId, run);
    return NextResponse.json({ ok: true, payrollRun: saved });
  } catch {
    return NextResponse.json({ error: "Failed to calculate payroll" }, { status: 400 });
  }
}
