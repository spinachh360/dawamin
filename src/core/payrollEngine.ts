import type {
  AttendanceRecord,
  EmployeeProfile,
  LeaveRequest,
  PayrollLineItem,
  PayrollRun,
} from "./types";

export interface PayrollAdjustmentInput {
  userId: string;
  bonuses?: number;
  manualDeductions?: number;
}

/**
 * Pure automated monthly payroll calculator from approved attendance logs,
 * late deductions, overtime multipliers, unpaid leaves, and manual adjustments.
 */
export function calculateMonthlyPayroll(params: {
  organizationId: string;
  periodMonth: string; // YYYY-MM
  employees: EmployeeProfile[];
  attendance: AttendanceRecord[];
  leaves: LeaveRequest[];
  adjustments?: PayrollAdjustmentInput[];
}): PayrollRun {
  const { organizationId, periodMonth, employees, attendance, leaves, adjustments = [] } = params;
  const adjMap = new Map(adjustments.map((a) => [a.userId, a]));

  const items: PayrollLineItem[] = employees
    .filter((e) => e.isActive && e.role !== "super_admin")
    .map((emp) => {
      const monthLogs = attendance.filter(
        (a) => a.userId === emp.id && a.workDate.startsWith(periodMonth)
      );

      const workedDays = monthLogs.length;
      const lateMinutes = monthLogs.reduce((sum, a) => sum + a.lateMinutes, 0);
      const overtimeMinutes = monthLogs.reduce((sum, a) => sum + a.overtimeMinutes, 0);

      const unpaidLeaveDays = leaves
        .filter(
          (l) =>
            l.userId === emp.id &&
            l.leaveType === "unpaid" &&
            l.status === "approved" &&
            l.startDate.startsWith(periodMonth)
        )
        .reduce((sum, l) => sum + l.daysCount, 0);

      const dailyRate = emp.baseSalary / 30;
      const hourlyRate = dailyRate / 8;
      const minuteRate = hourlyRate / 60;

      const overtimePay = round2(overtimeMinutes * minuteRate * emp.overtimeMultiplier);
      const lateDeductions = round2(lateMinutes * emp.lateDeductionPerMinute);
      const unpaidLeaveDeductions = round2(unpaidLeaveDays * dailyRate);

      const adj = adjMap.get(emp.id);
      const bonuses = round2(adj?.bonuses ?? 0);
      const manualDeductions = round2(adj?.manualDeductions ?? 0);

      const netPay = round2(
        Math.max(
          0,
          emp.baseSalary + overtimePay + bonuses - lateDeductions - unpaidLeaveDeductions - manualDeductions
        )
      );

      return {
        userId: emp.id,
        fullNameAr: emp.fullNameAr,
        fullNameEn: emp.fullNameEn,
        baseSalary: round2(emp.baseSalary),
        workedDays,
        lateMinutes,
        overtimeMinutes,
        unpaidLeaveDays,
        overtimePay,
        bonuses,
        lateDeductions,
        unpaidLeaveDeductions,
        manualDeductions,
        netPay,
      };
    });

  const totalGross = round2(items.reduce((s, i) => s + i.baseSalary + i.bonuses, 0));
  const totalOvertime = round2(items.reduce((s, i) => s + i.overtimePay, 0));
  const totalDeductions = round2(
    items.reduce((s, i) => s + i.lateDeductions + i.unpaidLeaveDeductions + i.manualDeductions, 0)
  );
  const totalNet = round2(items.reduce((s, i) => s + i.netPay, 0));

  return {
    id: `pay_${periodMonth}_${Date.now()}`,
    organizationId,
    periodMonth,
    status: "draft",
    totalGross,
    totalDeductions,
    totalOvertime,
    totalNet,
    items,
  };
}

function round2(val: number): number {
  return Math.round(val * 100) / 100;
}
