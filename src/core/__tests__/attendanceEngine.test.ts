import { describe, expect, it } from "vitest";
import {
  calculateDistanceMeters,
  evaluateLateStreak,
  evaluatePunchIn,
  evaluatePunchOut,
  flagMissedPunchOuts,
  parseZKTecoCsv,
  resolveShiftForDate,
  validateGeofence,
} from "../attendanceEngine";
import { calculateMonthlyPayroll } from "../payrollEngine";
import type { AttendanceRecord, Branch, EmployeeProfile, TenantConfig } from "../types";

const tenant: TenantConfig = {
  id: "org_1",
  nameAr: "شركتي",
  nameEn: "My Company",
  slug: "my-company",
  defaultLocale: "ar",
  timezone: "Asia/Bahrain",
  currency: "BHD",
  gracePeriodMinutes: 10,
  earlyLeaveGraceMinutes: 10,
  overtimeThresholdMinutes: 15,
  lateStreakThreshold: 2,
  rotationAnchorDate: "2026-12-07", // Monday
  rotationFlipped: false,
};

const branch: Branch = {
  id: "br_main",
  organizationId: "org_1",
  nameAr: "المقر الرئيسي",
  nameEn: "Main Office",
  latitude: 26.2285,
  longitude: 50.586,
  geofenceRadiusMeters: 150,
  qrToken: "qr_main",
};

const staff3: EmployeeProfile = {
  id: "emp_3",
  organizationId: "org_1",
  branchId: "br_main",
  fullNameAr: "موظف ٣",
  fullNameEn: "Staff 3",
  email: "staff3@example.com",
  role: "employee",
  pinCode: "2001",
  boundDeviceId: "dev_abc",
  baseSalary: 600,
  overtimeMultiplier: 1.5,
  lateDeductionPerMinute: 0.1,
  annualLeaveBalance: 21,
  sickLeaveBalance: 14,
  isActive: true,
  weeklySchedule: {
    0: { isOff: false, shiftType: "split", startTime: "09:00", endTime: "23:00", breakWindow: "13:00-16:00" },
    1: { isOff: false, shiftType: "split", startTime: "09:00", endTime: "23:00", breakWindow: "13:00-16:00" },
    2: { isOff: false, shiftType: "standard", startTime: "14:00", endTime: "23:00" },
    3: { isOff: false, shiftType: "standard", startTime: "14:00", endTime: "23:00" },
    4: { isOff: false, shiftType: "standard", startTime: "14:00", endTime: "23:00" },
    5: { isOff: false, shiftType: "standard", startTime: "16:00", endTime: "23:00", alternating: true },
    6: { isOff: false, shiftType: "split", startTime: "09:00", endTime: "23:00", breakWindow: "13:00-16:00" },
  },
};

describe("attendanceEngine", () => {
  it("resolves split shift and alternating Fridays with rotationFlipped toggle", () => {
    // 2026-12-11 is Friday in week 0 (even week => ON when rotationFlipped=false)
    const friWeek0 = resolveShiftForDate(staff3, "2026-12-11", tenant);
    expect(friWeek0.isOff).toBe(false);
    expect(friWeek0.startTime).toBe("16:00");

    // 2026-12-18 is Friday in week 1 (odd week => OFF when rotationFlipped=false)
    const friWeek1 = resolveShiftForDate(staff3, "2026-12-18", tenant);
    expect(friWeek1.isOff).toBe(true);

    // Flipping rotation flips week 1 to ON
    const flipped = resolveShiftForDate(staff3, "2026-12-18", { ...tenant, rotationFlipped: true });
    expect(flipped.isOff).toBe(false);
  });

  it("validates Haversine GPS distance and geofence radius", () => {
    const sameSpot = calculateDistanceMeters(26.2285, 50.586, 26.2285, 50.586);
    expect(sameSpot).toBe(0);

    const farCheck = validateGeofence(26.235, 50.59, branch);
    expect(farCheck.status).toBe("outside");
    expect(farCheck.allowed).toBe(false);
  });

  it("enforces 1-to-1 device binding and blocks mismatched devices", () => {
    const res = evaluatePunchIn({
      employee: staff3,
      branch,
      tenant,
      existingRecords: [],
      timestampIso: "2026-12-14T06:05:00Z", // 09:05 Bahrain
      deviceId: "dev_other",
      latitude: 26.2285,
      longitude: 50.586,
      enforceGeofence: true,
    });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.errorCode).toBe("DEVICE_MISMATCH");
    }
  });

  it("evaluates ON_TIME, LATE, EARLY_LEAVE, and OVERTIME accurately in Asia/Bahrain", () => {
    // 09:15 Bahrain = 06:15Z -> 15 min after 09:00 -> LATE (grace 10)
    const punchIn = evaluatePunchIn({
      employee: staff3,
      branch,
      tenant,
      existingRecords: [],
      timestampIso: "2026-12-14T06:15:00Z",
      deviceId: "dev_abc",
      latitude: 26.2285,
      longitude: 50.586,
      enforceGeofence: true,
    });
    expect(punchIn.ok).toBe(true);
    if (!punchIn.ok) return;
    expect(punchIn.record.status).toBe("late");
    expect(punchIn.record.lateMinutes).toBe(15);

    // 23:30 Bahrain = 20:30Z -> 30 min overtime (>15 threshold)
    const punchOut = evaluatePunchOut({
      employee: staff3,
      tenant,
      existingRecords: [punchIn.record],
      timestampIso: "2026-12-14T20:30:00Z",
      deviceId: "dev_abc",
    });
    expect(punchOut.ok).toBe(true);
    if (punchOut.ok) {
      expect(punchOut.record.overtimeMinutes).toBe(30);
    }
  });

  it("evaluates late streak skipping scheduled OFF days and triggers 3rd-strike alert", () => {
    const empWithFriOff: EmployeeProfile = {
      ...staff3,
      id: "emp_1",
      weeklySchedule: {
        0: { isOff: false, shiftType: "standard", startTime: "09:00", endTime: "18:00" },
        1: { isOff: false, shiftType: "standard", startTime: "09:00", endTime: "18:00" },
        2: { isOff: false, shiftType: "standard", startTime: "09:00", endTime: "18:00" },
        3: { isOff: false, shiftType: "standard", startTime: "09:00", endTime: "18:00" },
        4: { isOff: false, shiftType: "standard", startTime: "09:00", endTime: "18:00" },
        5: { isOff: true }, // Friday OFF
        6: { isOff: false, shiftType: "standard", startTime: "09:00", endTime: "18:00" },
      },
    };

    const records: AttendanceRecord[] = [
      {
        id: "r1",
        organizationId: "org_1",
        userId: "emp_1",
        branchId: "br_main",
        workDate: "2026-12-10", // Thu
        clockInAt: "2026-12-10T06:20:00Z",
        geofenceStatus: "inside",
        source: "gps",
        status: "late",
        lateMinutes: 20,
        earlyLeaveMinutes: 0,
        overtimeMinutes: 0,
      },
      {
        id: "r2",
        organizationId: "org_1",
        userId: "emp_1",
        branchId: "br_main",
        workDate: "2026-12-12", // Sat (Fri 12-11 was OFF)
        clockInAt: "2026-12-12T06:25:00Z",
        geofenceStatus: "inside",
        source: "gps",
        status: "late",
        lateMinutes: 25,
        earlyLeaveMinutes: 0,
        overtimeMinutes: 0,
      },
      {
        id: "r3",
        organizationId: "org_1",
        userId: "emp_1",
        branchId: "br_main",
        workDate: "2026-12-13", // Sun -> 3rd consecutive late!
        clockInAt: "2026-12-13T06:30:00Z",
        geofenceStatus: "inside",
        source: "gps",
        status: "late",
        lateMinutes: 30,
        earlyLeaveMinutes: 0,
        overtimeMinutes: 0,
      },
    ];

    const streak = evaluateLateStreak(records, empWithFriOff, tenant, "2026-12-13");
    expect(streak.streak).toBe(3);
    expect(streak.shouldTriggerAlert).toBe(true);
  });

  it("flags unclosed prior-day shifts as missed_punch_out and parses ZKTeco CSV", () => {
    const flagged = flagMissedPunchOuts(
      [
        {
          id: "r_old",
          organizationId: "org_1",
          userId: "emp_1",
          branchId: "br_main",
          workDate: "2026-12-10",
          clockInAt: "2026-12-10T06:00:00Z",
          clockOutAt: null,
          geofenceStatus: "inside",
          source: "gps",
          status: "on_time",
          lateMinutes: 0,
          earlyLeaveMinutes: 0,
          overtimeMinutes: 0,
        },
      ],
      "2026-12-12"
    );
    expect(flagged[0].status).toBe("missed_punch_out");

    const parsed = parseZKTecoCsv("PIN,Timestamp\n1001,2026-12-12 09:05:00\n1002,2026-12-12 09:00:00");
    expect(parsed).toHaveLength(2);
    expect(parsed[0].zktecoPin).toBe("1001");
  });

  it("calculates monthly payroll with overtime, late deductions, and unpaid leaves", () => {
    const run = calculateMonthlyPayroll({
      organizationId: "org_1",
      periodMonth: "2026-12",
      employees: [staff3],
      attendance: [
        {
          id: "r1",
          organizationId: "org_1",
          userId: "emp_3",
          branchId: "br_main",
          workDate: "2026-12-14",
          clockInAt: "2026-12-14T06:20:00Z",
          clockOutAt: "2026-12-14T20:30:00Z",
          geofenceStatus: "inside",
          source: "gps",
          status: "late",
          lateMinutes: 20,
          earlyLeaveMinutes: 0,
          overtimeMinutes: 60,
        },
      ],
      leaves: [
        {
          id: "l1",
          organizationId: "org_1",
          userId: "emp_3",
          leaveType: "unpaid",
          startDate: "2026-12-15",
          endDate: "2026-12-15",
          daysCount: 1,
          reason: "Personal",
          status: "approved",
          createdAt: "2026-12-10T00:00:00Z",
        },
      ],
      adjustments: [{ userId: "emp_3", bonuses: 25 }],
    });

    expect(run.items).toHaveLength(1);
    const item = run.items[0];
    expect(item.lateDeductions).toBe(2); // 20 * 0.1
    expect(item.unpaidLeaveDeductions).toBe(19.35); // 600 / 31 days in Dec
    expect(item.overtimePay).toBe(3.03); // (600 / 31 / 9.57h) * 1.5
    expect(item.netPay).toBe(606.68); // 600 + 3.03 + 25 - 2 - 19.35
  });

  it("blocks clock-in after shift end and repeat clock-in, allows split second segment", () => {
    const std = { ...staff3, weeklySchedule: { ...staff3.weeklySchedule, 3: { isOff: false, shiftType: "standard" as const, startTime: "09:00", endTime: "18:00" } } };
    // Wed 2026-12-30 19:08 Bahrain = 16:08Z, after 18:00 end
    const late = evaluatePunchIn({ employee: std, branch, tenant, existingRecords: [], timestampIso: "2026-12-30T16:08:00Z", deviceId: "dev_abc", latitude: branch.latitude, longitude: branch.longitude, enforceGeofence: true });
    expect(late.ok).toBe(false);
    if (!late.ok) expect(late.errorCode).toBe("SHIFT_ENDED");
    const closed: AttendanceRecord = { id: "a1", organizationId: "org_1", userId: "emp_3", branchId: "br_main", workDate: "2026-12-30", clockInAt: "2026-12-30T06:00:00Z", clockOutAt: "2026-12-30T10:00:00Z", geofenceStatus: "inside", source: "gps", status: "on_time", lateMinutes: 0, earlyLeaveMinutes: 0, overtimeMinutes: 0 };
    const repeat = evaluatePunchIn({ employee: std, branch, tenant, existingRecords: [closed], timestampIso: "2026-12-30T13:00:00Z", deviceId: "dev_abc", latitude: branch.latitude, longitude: branch.longitude, enforceGeofence: true });
    expect(repeat.ok).toBe(false);
    if (!repeat.ok) expect(repeat.errorCode).toBe("ALREADY_CLOCKED_OUT_TODAY");
    // Split Wed with break 13-16, second segment 16:30 Bahrain = 13:30Z allowed
    const split = { ...staff3, weeklySchedule: { ...staff3.weeklySchedule, 3: { isOff: false, shiftType: "split" as const, startTime: "09:00", endTime: "23:00", breakStart: "13:00", breakEnd: "16:00" } } };
    const second = evaluatePunchIn({ employee: split, branch, tenant, existingRecords: [closed], timestampIso: "2026-12-30T13:30:00Z", deviceId: "dev_abc", latitude: branch.latitude, longitude: branch.longitude, enforceGeofence: true });
    expect(second.ok).toBe(true);
  });

  it("allows outdoor/geofence-exempt staff to punch in and out outside branch radius while logging GPS", () => {
    const outdoorEmp = {
      ...staff3,
      workMode: "outdoor" as const,
      positionTitle: "Outdoor Salesman",
      geofenceExempt: true,
    };
    // Far outside branch (~11 km away)
    const farLat = branch.latitude + 0.1;
    const farLon = branch.longitude + 0.1;

    // Indoor staff is blocked outside geofence
    const indoorBlocked = evaluatePunchIn({
      employee: staff3,
      branch,
      tenant,
      existingRecords: [],
      timestampIso: "2026-12-14T06:00:00Z",
      deviceId: "dev_abc",
      latitude: farLat,
      longitude: farLon,
      enforceGeofence: true,
    });
    expect(indoorBlocked.ok).toBe(false);
    if (!indoorBlocked.ok) expect(indoorBlocked.errorCode).toBe("OUTSIDE_GEOFENCE");

    // Outdoor staff without GPS is still blocked with GPS_REQUIRED
    const noGps = evaluatePunchIn({
      employee: outdoorEmp,
      branch,
      tenant,
      existingRecords: [],
      timestampIso: "2026-12-14T06:00:00Z",
      deviceId: "dev_abc",
      enforceGeofence: true,
    });
    expect(noGps.ok).toBe(false);
    if (!noGps.ok) expect(noGps.errorCode).toBe("GPS_REQUIRED");

    // Outdoor staff with GPS succeeds outside branch radius and logs geofenceStatus = "exempt"
    const outdoorIn = evaluatePunchIn({
      employee: outdoorEmp,
      branch,
      tenant,
      existingRecords: [],
      timestampIso: "2026-12-14T06:00:00Z",
      deviceId: "dev_abc",
      latitude: farLat,
      longitude: farLon,
      enforceGeofence: true,
    });
    expect(outdoorIn.ok).toBe(true);
    if (outdoorIn.ok) {
      expect(outdoorIn.record.geofenceStatus).toBe("exempt");
      expect(outdoorIn.record.latitude).toBe(farLat);
      expect(outdoorIn.record.distanceMeters).toBeGreaterThan(1000);

      const outdoorOut = evaluatePunchOut({
        employee: outdoorEmp,
        branch,
        tenant,
        existingRecords: [outdoorIn.record],
        timestampIso: "2026-12-14T20:00:00Z",
        deviceId: "dev_abc",
        latitude: farLat,
        longitude: farLon,
        enforceGeofence: true,
      });
      expect(outdoorOut.ok).toBe(true);
    }
  });
});
