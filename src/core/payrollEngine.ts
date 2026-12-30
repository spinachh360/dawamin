import { parseTimeToMinutes } from "./attendanceEngine";
import type {
  AttendanceRecord,
  EmployeeProfile,
  LeaveRequest,
  PayrollLineItem,
  PayrollRun,
  TenantConfig,
} from "./types";

export interface PayrollAdjustmentInput {
  userId: string;
  bonuses?: number;
  manualDeductions?: number;
}

/**
 * Returns the exact number of calendar days in a YYYY-MM period (e.g., 28/29 for Feb, 30, 31).
 */
export function getCalendarDaysInMonth(periodMonth: string): number {
  const [yStr, mStr] = periodMonth.split("-");
  const year = Number(yStr);
  const month = Number(mStr);
  if (!Number.isFinite(year) || !Number.isFinite(month) || month < 1 || month > 12) {
    return 30;
  }
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * Computes an employee's contracted daily working hours from their weeklySchedule.
 * Falls back to 8 hours only if no working shifts are defined.
 */
export function getContractedDailyHours(emp: EmployeeProfile): number {
  const rules = Object.values(emp.weeklySchedule ?? {});
  const durationsHours: number[] = [];

  for (const rule of rules) {
    if (!rule || rule.isOff || !rule.startTime || !rule.endTime) continue;
    const start = parseTimeToMinutes(rule.startTime);
    let end = parseTimeToMinutes(rule.endTime);
    if (rule.shiftType === "overnight" || end <= start) {
      end += 1440;
    }
    const mins = end - start;
    if (mins > 0) {
      durationsHours.push(mins / 60);
    }
  }

  if (durationsHours.length === 0) return 8;
  const avg = durationsHours.reduce((s, h) => s + h, 0) / durationsHours.length;
  return Math.max(1, round2(avg));
}

/**
 * Counts how many calendar days of a leave request fall within a specific YYYY-MM month,
 * splitting cross-month leaves accurately.
 */
export function countLeaveDaysInMonth(startDate: string, endDate: string, periodMonth: string): number {
  const start = Date.parse(`${startDate}T00:00:00Z`);
  const end = Date.parse(`${endDate}T00:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return 0;

  let count = 0;
  for (let ms = start; ms <= end; ms += 86_400_000) {
    const isoDate = new Date(ms).toISOString().slice(0, 10);
    if (isoDate.startsWith(periodMonth)) {
      count += 1;
    }
  }
  return count;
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
  tenant?: Pick<TenantConfig, "overtimeThresholdMinutes">;
  adjustments?: PayrollAdjustmentInput[];
}): PayrollRun {
  const { organizationId, periodMonth, employees, attendance, leaves, tenant, adjustments = [] } = params;
  const adjMap = new Map(adjustments.map((a) => [a.userId, a]));
  const daysInMonth = getCalendarDaysInMonth(periodMonth);
  const overtimeThreshold = tenant?.overtimeThresholdMinutes ?? 0;

  const items: PayrollLineItem[] = employees
    .filter((e) => e.isActive && e.role !== "super_admin")
    .map((emp) => {
      const monthLogs = attendance.filter(
        (a) => a.userId === emp.id && a.workDate.startsWith(periodMonth)
      );

      const workedDays = new Set(monthLogs.map((a) => a.workDate)).size;
      const lateMinutes = monthLogs.reduce((sum, a) => sum + a.lateMinutes, 0);
      const overtimeMinutes = monthLogs.reduce((sum, a) => {
        if (overtimeThreshold > 0 && a.overtimeMinutes <= overtimeThreshold) return sum;
        return sum + a.overtimeMinutes;
      }, 0);

      const unpaidLeaveDays = leaves
        .filter(
          (l) =>
            l.userId === emp.id &&
            l.leaveType === "unpaid" &&
            l.status === "approved"
        )
        .reduce((sum, l) => sum + countLeaveDaysInMonth(l.startDate, l.endDate, periodMonth), 0);

      const dailyHours = getContractedDailyHours(emp);
      const dailyRate = emp.baseSalary / daysInMonth;
      const hourlyRate = dailyRate / dailyHours;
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
