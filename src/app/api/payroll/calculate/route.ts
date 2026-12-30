import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { canAccessAdminConsole } from "@/core/guards";
import { calculateMonthlyPayroll, type PayrollAdjustmentInput } from "@/core/payrollEngine";
import type { AttendanceRecord, EmployeeProfile, LeaveRequest } from "@/core/types";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth/session";

export async function POST(req: Request) {
  try {
    const cookieStore = await cookies();
    const session = await verifySessionToken(cookieStore.get(SESSION_COOKIE_NAME)?.value);
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!canAccessAdminConsole(session.role)) {
      return NextResponse.json({ error: "Forbidden: Admin role required" }, { status: 403 });
    }
    if (session.isDemo) {
      return NextResponse.json({ error: "Create a company account to run payroll" }, { status: 403 });
    }

    const body = (await req.json()) as {
      organizationId: string;
      periodMonth: string;
      employees: EmployeeProfile[];
      attendance: AttendanceRecord[];
      leaves: LeaveRequest[];
      adjustments?: PayrollAdjustmentInput[];
    };

    if (
      body.organizationId !== session.organizationId ||
      body.employees?.some((e) => e.organizationId !== session.organizationId)
    ) {
      return NextResponse.json({ error: "Forbidden tenant" }, { status: 403 });
    }

    if (!body.periodMonth || !/^\d{4}-\d{2}$/.test(body.periodMonth)) {
      return NextResponse.json({ error: "periodMonth must be YYYY-MM" }, { status: 400 });
    }

    const run = calculateMonthlyPayroll({
      organizationId: session.organizationId,
      periodMonth: body.periodMonth,
      employees: body.employees,
      attendance: body.attendance,
      leaves: body.leaves,
      adjustments: body.adjustments,
    });

    return NextResponse.json({ ok: true, payrollRun: run });
  } catch {
    return NextResponse.json({ error: "Failed to calculate payroll" }, { status: 400 });
  }
}
