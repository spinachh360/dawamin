import { describe, expect, it } from "vitest";
import {
  canAccessAdminConsole,
  canAddEmployeeSeat,
  evaluatePinAttempt,
  findExpiringDocuments,
  getTrialDaysRemaining,
  hasFeatureAccess,
  type PinLockoutState,
  validatePasswordStrength,
} from "../guards";
import type { EmployeeProfile, SubscriptionState } from "../types";

describe("guards", () => {
  it("validates password strength", () => {
    expect(validatePasswordStrength("short").valid).toBe(false);
    expect(validatePasswordStrength("onlyletters").valid).toBe(false);
    expect(validatePasswordStrength("Dawamin2026").valid).toBe(true);
  });

  it("enforces 3-attempt 30-second PIN lockout", () => {
    let state: PinLockoutState = { failedAttempts: 0, lockedUntilMs: null };
    const t0 = 1_000_000;

    const a1 = evaluatePinAttempt(state, "0000", "100100", t0);
    expect(a1.ok).toBe(false);
    expect(a1.locked).toBe(false);
    state = a1.nextState;

    const a2 = evaluatePinAttempt(state, "0000", "100100", t0 + 1000);
    expect(a2.locked).toBe(false);
    state = a2.nextState;

    const a3 = evaluatePinAttempt(state, "0000", "100100", t0 + 2000);
    expect(a3.locked).toBe(true);
    expect(a3.remainingLockSeconds).toBe(30);
    state = a3.nextState;

    // Still locked 10s later even with right PIN
    const a4 = evaluatePinAttempt(state, "100100", "100100", t0 + 12_000);
    expect(a4.ok).toBe(false);
    expect(a4.locked).toBe(true);
  });

  it("enforces starter/pro subscription seat limits & feature gating", () => {
    const starterSub: SubscriptionState = {
      organizationId: "org_1",
      tier: "starter",
      seatLimit: 3,
      pricePerSeat: 10,
      billingCycle: "monthly",
      status: "active",
      trialEndsAt: new Date(Date.now() - 1000).toISOString(),
      currentPeriodEnd: new Date(Date.now() + 30 * 86400_000).toISOString(),
    };

    expect(canAddEmployeeSeat(starterSub, 2)).toBe(true);
    expect(canAddEmployeeSeat(starterSub, 3)).toBe(false);
    expect(hasFeatureAccess(starterSub, "gps_basic")).toBe(true);
    expect(hasFeatureAccess(starterSub, "automated_payroll")).toBe(false);

    const trialSub: SubscriptionState = {
      ...starterSub,
      status: "trialing",
      trialEndsAt: new Date(Date.now() + 3 * 86400_000).toISOString(),
    };
    expect(getTrialDaysRemaining(trialSub)).toBe(3);
    expect(hasFeatureAccess(trialSub, "automated_payroll")).toBe(true);
    expect(hasFeatureAccess(trialSub, "sso_saml")).toBe(false);
  });

  it("isolates admin console access by role and detects expiring documents", () => {
    expect(canAccessAdminConsole("employee")).toBe(false);
    expect(canAccessAdminConsole("hr_manager")).toBe(true);
    expect(canAccessAdminConsole("owner")).toBe(true);

    const emp: EmployeeProfile = {
      id: "e1",
      organizationId: "org_1",
      branchId: "b1",
      fullNameAr: "موظف",
      fullNameEn: "Staff",
      email: "s@example.com",
      role: "employee",
      pinCode: "1001",
      baseSalary: 500,
      overtimeMultiplier: 1.5,
      lateDeductionPerMinute: 0.1,
      annualLeaveBalance: 21,
      sickLeaveBalance: 14,
      idExpiryDate: "2027-01-10",
      weeklySchedule: {},
      isActive: true,
    };

    const warnings = findExpiringDocuments([emp], "2026-12-30", 30);
    expect(warnings).toHaveLength(1);
    expect(warnings[0].docType).toBe("id");
  });
});
