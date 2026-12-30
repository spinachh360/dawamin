import { NextResponse } from "next/server";
import { calculateMonthlyPayroll, type PayrollAdjustmentInput } from "@/core/payrollEngine";
import type { AttendanceRecord, EmployeeProfile, LeaveRequest } from "@/core/types";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      organizationId: string;
      periodMonth: string;
      employees: EmployeeProfile[];
      attendance: AttendanceRecord[];
      leaves: LeaveRequest[];
      adjustments?: PayrollAdjustmentInput[];
    };

    if (!body.periodMonth || !/^\d{4}-\d{2}$/.test(body.periodMonth)) {
      return NextResponse.json({ error: "periodMonth must be YYYY-MM" }, { status: 400 });
    }

    const run = calculateMonthlyPayroll({
      organizationId: body.organizationId,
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
