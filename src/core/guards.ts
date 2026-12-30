import type { EmployeeProfile, SubscriptionState, SubscriptionTier, UserRole } from "./types";

export interface PinLockoutState {
  failedAttempts: number;
  lockedUntilMs: number | null;
}

export const MAX_PIN_ATTEMPTS = 3;
export const PIN_LOCKOUT_MS = 30_000;

export function validatePasswordStrength(password: string): { valid: boolean; reason?: string } {
  if (password.length < 8) {
    return { valid: false, reason: "Password must be at least 8 characters" };
  }
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    return { valid: false, reason: "Password must contain letters and numbers" };
  }
  return { valid: true };
}

export function evaluatePinAttempt(
  state: PinLockoutState,
  enteredPin: string,
  expectedPin: string,
  nowMs: number
): { ok: boolean; locked: boolean; remainingLockSeconds: number; nextState: PinLockoutState } {
  if (state.lockedUntilMs && nowMs < state.lockedUntilMs) {
    return {
      ok: false,
      locked: true,
      remainingLockSeconds: Math.ceil((state.lockedUntilMs - nowMs) / 1000),
      nextState: state,
    };
  }

  if (enteredPin === expectedPin) {
    return {
      ok: true,
      locked: false,
      remainingLockSeconds: 0,
      nextState: { failedAttempts: 0, lockedUntilMs: null },
    };
  }

  const nextAttempts = (state.lockedUntilMs && nowMs >= state.lockedUntilMs ? 0 : state.failedAttempts) + 1;
  if (nextAttempts >= MAX_PIN_ATTEMPTS) {
    return {
      ok: false,
      locked: true,
      remainingLockSeconds: Math.ceil(PIN_LOCKOUT_MS / 1000),
      nextState: { failedAttempts: nextAttempts, lockedUntilMs: nowMs + PIN_LOCKOUT_MS },
    };
  }

  return {
    ok: false,
    locked: false,
    remainingLockSeconds: 0,
    nextState: { failedAttempts: nextAttempts, lockedUntilMs: null },
  };
}

export function canAccessAdminConsole(role: UserRole): boolean {
  return role === "super_admin" || role === "owner" || role === "hr_manager";
}

export type GatedFeature =
  | "gps_basic"
  | "shift_templates"
  | "leaves"
  | "unlimited_branches"
  | "exports_csv_pdf"
  | "api_webhooks"
  | "automated_payroll"
  | "geofence_enforcement"
  | "selfie_checkin"
  | "field_visits"
  | "audit_logs"
  | "sso_saml";

const TIER_ORDER: Record<SubscriptionTier, number> = {
  free: 0,
  starter: 1,
  growth: 2,
  enterprise: 3,
};

const FEATURE_MIN_TIER: Record<GatedFeature, SubscriptionTier> = {
  gps_basic: "free",
  shift_templates: "starter",
  leaves: "starter",
  unlimited_branches: "starter",
  exports_csv_pdf: "starter",
  api_webhooks: "starter",
  automated_payroll: "growth",
  geofence_enforcement: "growth",
  selfie_checkin: "growth",
  field_visits: "growth",
  audit_logs: "growth",
  sso_saml: "enterprise",
};

export function hasFeatureAccess(sub: SubscriptionState, feature: GatedFeature, nowMs = Date.now()): boolean {
  // Active 3-day free trial unlocks Growth features
  if (sub.status === "trialing" && new Date(sub.trialEndsAt).getTime() > nowMs) {
    return TIER_ORDER[FEATURE_MIN_TIER[feature]] <= TIER_ORDER["growth"];
  }
  if (sub.status === "canceled" || sub.status === "past_due") {
    return feature === "gps_basic";
  }
  return TIER_ORDER[sub.tier] >= TIER_ORDER[FEATURE_MIN_TIER[feature]];
}

export function canAddEmployeeSeat(sub: SubscriptionState, activeEmployeeCount: number): boolean {
  return activeEmployeeCount < sub.seatLimit;
}

export function getTrialDaysRemaining(sub: SubscriptionState, nowMs = Date.now()): number {
  if (sub.status !== "trialing") return 0;
  const diff = new Date(sub.trialEndsAt).getTime() - nowMs;
  if (diff <= 0) return 0;
  return Math.ceil(diff / 86_400_000);
}

export interface DocumentExpiryWarning {
  userId: string;
  fullNameAr: string;
  fullNameEn: string;
  docType: "id" | "passport" | "contract";
  expiryDate: string;
  daysLeft: number;
}

export function findExpiringDocuments(
  employees: EmployeeProfile[],
  currentDateKey: string,
  withinDays = 30
): DocumentExpiryWarning[] {
  const nowMs = new Date(`${currentDateKey}T00:00:00Z`).getTime();
  const warnings: DocumentExpiryWarning[] = [];

  for (const emp of employees) {
    const checks: Array<{ docType: "id" | "passport" | "contract"; date?: string }> = [
      { docType: "id", date: emp.idExpiryDate },
      { docType: "passport", date: emp.passportExpiryDate },
      { docType: "contract", date: emp.contractExpiryDate },
    ];
    for (const c of checks) {
      if (!c.date) continue;
      const expMs = new Date(`${c.date}T00:00:00Z`).getTime();
      const daysLeft = Math.ceil((expMs - nowMs) / 86_400_000);
      if (daysLeft <= withinDays) {
        warnings.push({
          userId: emp.id,
          fullNameAr: emp.fullNameAr,
          fullNameEn: emp.fullNameEn,
          docType: c.docType,
          expiryDate: c.date,
          daysLeft,
        });
      }
    }
  }
  return warnings;
}
