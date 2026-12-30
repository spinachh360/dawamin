import { describe, expect, it } from "vitest";
import { evaluatePunchOut } from "@/core/attendanceEngine";
import {
  calculateMonthlyPayroll,
  countLeaveDaysInMonth,
  getCalendarDaysInMonth,
  getContractedDailyHours,
} from "@/core/payrollEngine";
import type { AttendanceRecord, Branch, EmployeeProfile, LeaveRequest, TenantConfig } from "@/core/types";

function makeEmployee(overrides: Partial<EmployeeProfile> = {}): EmployeeProfile {
  return {
    id: "emp_1",
    organizationId: "org_1",
    branchId: "br_1",
    fullNameAr: "موظف",
    fullNameEn: "Staff One",
    email: "staff1@example.com",
    role: "employee",
    pinCode: "",
    baseSalary: 300,
    overtimeMultiplier: 1.5,
    lateDeductionPerMinute: 0.1,
    annualLeaveBalance: 21,
    sickLeaveBalance: 14,
    weeklySchedule: {
      0: { isOff: false, shiftType: "standard", startTime: "09:00", endTime: "17:00" }, // 8h
      1: { isOff: false, shiftType: "standard", startTime: "09:00", endTime: "17:00" },
      2: { isOff: false, shiftType: "standard", startTime: "09:00", endTime: "17:00" },
      3: { isOff: false, shiftType: "standard", startTime: "09:00", endTime: "17:00" },
      4: { isOff: false, shiftType: "standard", startTime: "09:00", endTime: "17:00" },
      5: { isOff: true },
      6: { isOff: false, shiftType: "standard", startTime: "09:00", endTime: "17:00" },
    },
    isActive: true,
    ...overrides,
  };
}

describe("payrollEngine (calendar days, contracted hours, cross-month leaves, >200 rows)", () => {
  it("uses actual calendar days for Feb (28), leap Feb (29), and 31-day months", () => {
    expect(getCalendarDaysInMonth("2026-02")).toBe(28);
    expect(getCalendarDaysInMonth("2024-02")).toBe(29);
    expect(getCalendarDaysInMonth("2026-12")).toBe(31);

    const makeUnpaid = (date: string): LeaveRequest => ({
      id: `lv_${date}`,
      organizationId: "org_1",
      userId: "emp_1",
      leaveType: "unpaid",
      startDate: date,
      endDate: date,
      daysCount: 1,
      reason: "Unpaid",
      status: "approved",
      createdAt: date,
    });

    const feb26 = calculateMonthlyPayroll({
      organizationId: "org_1",
      periodMonth: "2026-02",
      employees: [makeEmployee({ baseSalary: 280 })],
      attendance: [],
      leaves: [makeUnpaid("2026-02-10")],
    });
    expect(feb26.items[0].unpaidLeaveDeductions).toBe(10);
    expect(feb26.items[0].netPay).toBe(270);

    const feb24 = calculateMonthlyPayroll({
      organizationId: "org_1",
      periodMonth: "2024-02",
      employees: [makeEmployee({ baseSalary: 290 })],
      attendance: [],
      leaves: [makeUnpaid("2024-02-10")],
    });
    expect(feb24.items[0].unpaidLeaveDeductions).toBe(10);
    expect(feb24.items[0].netPay).toBe(280);

    const dec26 = calculateMonthlyPayroll({
      organizationId: "org_1",
      periodMonth: "2026-12",
      employees: [makeEmployee({ baseSalary: 310 })],
      attendance: [],
      leaves: [makeUnpaid("2026-12-10")],
    });
    expect(dec26.items[0].unpaidLeaveDeductions).toBe(10);
    expect(dec26.items[0].netPay).toBe(300);
  });

  it("splits cross-month unpaid leaves accurately between months", () => {
    expect(countLeaveDaysInMonth("2026-11-28", "2026-12-03", "2026-11")).toBe(3);
    expect(countLeaveDaysInMonth("2026-11-28", "2026-12-03", "2026-12")).toBe(3);

    const crossLeave: LeaveRequest = {
      id: "lv_cross",
      organizationId: "org_1",
      userId: "emp_1",
      leaveType: "unpaid",
      startDate: "2026-11-28",
      endDate: "2026-12-03",
      daysCount: 6,
      reason: "Trip",
      status: "approved",
      createdAt: "2026-11-20",
    };

    const novRun = calculateMonthlyPayroll({
      organizationId: "org_1",
      periodMonth: "2026-11",
      employees: [makeEmployee({ baseSalary: 300 })],
      attendance: [],
      leaves: [crossLeave],
    });
    expect(novRun.items[0].unpaidLeaveDays).toBe(3);
    expect(novRun.items[0].unpaidLeaveDeductions).toBe(30);
    expect(novRun.items[0].netPay).toBe(270);

    const decRun = calculateMonthlyPayroll({
      organizationId: "org_1",
      periodMonth: "2026-12",
      employees: [makeEmployee({ baseSalary: 310 })],
      attendance: [],
      leaves: [crossLeave],
    });
    expect(decRun.items[0].unpaidLeaveDays).toBe(3);
    expect(decRun.items[0].unpaidLeaveDeductions).toBe(30);
    expect(decRun.items[0].netPay).toBe(280);
  });

  it("computes overtime using contracted daily hours and tenant threshold", () => {
    const tenHourEmp = makeEmployee({
      baseSalary: 3000, // 3000 / 30 = 100/day -> 100 / 10h = 10/hr -> 10/60 per min
      overtimeMultiplier: 1.5,
      weeklySchedule: {
        0: { isOff: false, shiftType: "standard", startTime: "08:00", endTime: "18:00" },
        5: { isOff: true },
      },
    });
    expect(getContractedDailyHours(tenHourEmp)).toBe(10);

    const log: AttendanceRecord = {
      id: "att_1",
      organizationId: "org_1",
      userId: "emp_1",
      branchId: "br_1",
      workDate: "2026-04-05",
      clockInAt: "2026-04-05T05:00:00Z",
      clockOutAt: "2026-04-05T17:00:00Z",
      geofenceStatus: "inside",
      source: "mobile",
      status: "on_time",
      lateMinutes: 0,
      earlyLeaveMinutes: 0,
      overtimeMinutes: 120,
    };

    const run = calculateMonthlyPayroll({
      organizationId: "org_1",
      periodMonth: "2026-04",
      employees: [tenHourEmp],
      attendance: [log],
      leaves: [],
      tenant: { overtimeThresholdMinutes: 15 },
    });

    // 120 * (10 / 60) * 1.5 = 30
    expect(run.items[0].overtimePay).toBe(30);
    expect(run.items[0].netPay).toBe(3030);
  });

  it("processes >200 attendance rows without truncation", () => {
    const employees: EmployeeProfile[] = Array.from({ length: 10 }, (_, idx) =>
      makeEmployee({ id: `emp_${idx}`, fullNameEn: `Staff ${idx}`, baseSalary: 310 })
    );
    const attendance: AttendanceRecord[] = [];
    for (let e = 0; e < 10; e++) {
      for (let d = 1; d <= 25; d++) {
        const day = String(d).padStart(2, "0");
        attendance.push({
          id: `att_${e}_${d}`,
          organizationId: "org_1",
          userId: `emp_${e}`,
          branchId: "br_1",
          workDate: `2026-12-${day}`,
          clockInAt: `2026-12-${day}T06:00:00Z`,
          clockOutAt: `2026-12-${day}T15:00:00Z`,
          geofenceStatus: "inside",
          source: "mobile",
          status: "on_time",
          lateMinutes: 0,
          earlyLeaveMinutes: 0,
          overtimeMinutes: 10,
        });
      }
    }
    expect(attendance.length).toBe(250);

    const run = calculateMonthlyPayroll({
      organizationId: "org_1",
      periodMonth: "2026-12",
      employees,
      attendance,
      leaves: [],
    });

    expect(run.items.length).toBe(10);
    for (const item of run.items) {
      expect(item.workedDays).toBe(25);
      expect(item.overtimeMinutes).toBe(250);
    }
  });

  it("enforces geofence on punch-out when enforceGeofence is true", () => {
    const emp = makeEmployee();
    const branch: Branch = {
      id: "br_1",
      organizationId: "org_1",
      nameAr: "الفرع",
      nameEn: "Main",
      latitude: 26.2285,
      longitude: 50.586,
      geofenceRadiusMeters: 200,
      qrToken: "qr_1",
    };
    const tenant: TenantConfig = {
      id: "org_1",
      nameAr: "شركة",
      nameEn: "Co",
      slug: "co",
      defaultLocale: "ar",
      timezone: "Asia/Bahrain",
      currency: "BHD",
      gracePeriodMinutes: 10,
      earlyLeaveGraceMinutes: 10,
      overtimeThresholdMinutes: 15,
      lateStreakThreshold: 2,
      rotationAnchorDate: "2026-12-30",
      rotationFlipped: false,
    };
    const activeLog: AttendanceRecord = {
      id: "att_open",
      organizationId: "org_1",
      userId: emp.id,
      branchId: branch.id,
      workDate: "2026-12-30",
      clockInAt: "2026-12-30T06:00:00Z",
      clockOutAt: null,
      geofenceStatus: "inside",
      source: "mobile",
      status: "on_time",
      lateMinutes: 0,
      earlyLeaveMinutes: 0,
      overtimeMinutes: 0,
    };

    const res = evaluatePunchOut({
      employee: emp,
      branch,
      tenant,
      existingRecords: [activeLog],
      timestampIso: "2026-12-30T14:00:00Z",
      deviceId: "dev_1",
      latitude: 25.0,
      longitude: 55.0,
      enforceGeofence: true,
    });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.errorCode).toBe("OUTSIDE_GEOFENCE");
    }
  });
});
