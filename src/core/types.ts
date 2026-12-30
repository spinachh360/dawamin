export type Locale = "ar" | "en";

export type UserRole = "super_admin" | "owner" | "hr_manager" | "employee";

export type WorkMode = "indoor" | "outdoor" | "other";

export type SubscriptionTier = "starter" | "pro" | "enterprise";

export type BillingCycle = "monthly" | "yearly";

export type ShiftType = "standard" | "split" | "overnight";

export type GeofenceStatus = "inside" | "outside" | "exempt" | "biometric";

export type PunchSource = "gps" | "offline_sync" | "zkteco_csv" | "manual";

export type AttendanceStatus = "on_time" | "late" | "early_leave" | "absent" | "off_day_work" | "missed_punch_out";

export type LeaveType = "annual" | "sick" | "unpaid" | "emergency";

export type ApprovalStatus = "pending" | "approved" | "rejected";

export type WebhookEvent = "punch.created" | "leave.approved" | "payroll.finalized";

export interface TenantConfig {
  id: string;
  nameAr: string;
  nameEn: string;
  slug: string;
  logoUrl?: string;
  defaultLocale: Locale;
  timezone: string; // e.g. "Asia/Bahrain" or "Asia/Riyadh"
  currency: string; // e.g. "BHD"
  gracePeriodMinutes: number;
  earlyLeaveGraceMinutes: number;
  overtimeThresholdMinutes: number;
  lateStreakThreshold: number; // default 2 (>2 triggers 3rd-strike alert)
  rotationAnchorDate: string; // YYYY-MM-DD
  rotationFlipped: boolean;
}

export interface SubscriptionState {
  organizationId: string;
  tier: SubscriptionTier;
  seatLimit: number;
  pricePerSeat: number;
  billingCycle: BillingCycle;
  status: "active" | "trialing" | "past_due" | "canceled";
  trialEndsAt: string; // ISO
  currentPeriodEnd: string; // ISO
}

export interface Branch {
  id: string;
  organizationId: string;
  nameAr: string;
  nameEn: string;
  latitude: number;
  longitude: number;
  geofenceRadiusMeters: number;
  // False until admin explicitly sets workplace location; geofence is
  // not enforced while unset (no silent default coordinates).
  locationSet?: boolean;
  // Optional per-branch IANA timezone; null/undefined = tenant timezone.
  timezone?: string | null;
  qrToken: string;
}

export interface DayShiftRule {
  isOff: boolean;
  shiftType?: ShiftType;
  startTime?: string; // HH:mm
  endTime?: string; // HH:mm
  breakWindow?: string; // legacy "13:00-16:00", regenerated from breakStart/breakEnd on save
  breakStart?: string; // HH:mm, split shift: first half ends
  breakEnd?: string; // HH:mm, split shift: second half starts
  alternating?: boolean; // bi-weekly alternating duty/off
}

// 0 = Sunday .. 6 = Saturday
export type WeeklySchedule = Record<number, DayShiftRule>;

export interface ShiftTemplate {
  id: string;
  organizationId: string;
  nameAr: string;
  nameEn: string;
  shiftType: ShiftType;
  startTime: string;
  endTime: string;
  breakStart?: string;
  breakEnd?: string;
  gracePeriodMinutes: number;
  overtimeMultiplier: number;
  lateDeductionPerMinute: number;
}

export interface EmployeeProfile {
  id: string;
  organizationId: string;
  branchId: string;
  fullNameAr: string;
  fullNameEn: string;
  email: string;
  role: UserRole;
  workMode?: WorkMode;
  positionTitle?: string;
  geofenceExempt?: boolean;
  pinCode: string; // transient form input only; scrubbed to pinHash on save
  pinHash?: string; // scrypt / salted SHA-256, never displayed
  mustChangePin?: boolean;
  zktecoPin?: string;
  boundDeviceId?: string | null;
  baseSalary: number;
  overtimeMultiplier: number;
  lateDeductionPerMinute: number;
  annualLeaveBalance: number;
  sickLeaveBalance: number;
  idNumber?: string;
  idExpiryDate?: string; // YYYY-MM-DD
  passportExpiryDate?: string; // YYYY-MM-DD
  contractExpiryDate?: string; // YYYY-MM-DD
  inviteToken?: string;
  weeklySchedule: WeeklySchedule;
  isActive: boolean;
}

export interface AttendanceRecord {
  id: string;
  organizationId: string;
  userId: string;
  branchId: string;
  workDate: string; // YYYY-MM-DD
  clockInAt: string; // ISO
  clockOutAt?: string | null; // ISO
  latitude?: number;
  longitude?: number;
  distanceMeters?: number;
  geofenceStatus: GeofenceStatus;
  selfieUrl?: string;
  source: PunchSource;
  status: AttendanceStatus;
  lateMinutes: number;
  earlyLeaveMinutes: number;
  overtimeMinutes: number;
  deviceId?: string;
  offlineClientId?: string;
  breakStartedAt?: string | null; // ISO, set while on break
  breakEndedAt?: string | null;
  breakMinutes?: number; // accumulated recorded break
  adjustedBy?: string;
  adjustedAt?: string;
  notes?: string;
}

export interface OfflinePunchItem {
  clientId: string;
  organizationId: string;
  userId: string;
  branchId: string;
  action: "in" | "out";
  timestampIso: string;
  latitude?: number;
  longitude?: number;
  selfieUrl?: string;
  deviceId: string;
  notes?: string;
}

export interface FieldVisit {
  id: string;
  organizationId: string;
  userId: string;
  clientName: string;
  latitude: number;
  longitude: number;
  checkInAt: string;
  checkOutAt?: string | null;
  notes?: string;
  photoUrl?: string;
}

export interface LeaveRequest {
  id: string;
  organizationId: string;
  userId: string;
  leaveType: LeaveType;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  daysCount: number;
  reason: string;
  status: ApprovalStatus;
  reviewedBy?: string;
  reviewedAt?: string;
  createdAt: string;
}

export interface ShiftSwapRequest {
  id: string;
  organizationId: string;
  requesterId: string;
  targetUserId: string;
  shiftDate: string; // YYYY-MM-DD
  reason: string;
  status: ApprovalStatus;
  reviewedBy?: string;
  createdAt: string;
}

export interface AlertItem {
  id: string;
  organizationId: string;
  userId: string;
  type: "LATE_STREAK" | "DEVICE_MISMATCH" | "DOCUMENT_EXPIRY" | "MISSED_PUNCH_OUT";
  messageAr: string;
  messageEn: string;
  workDate: string;
  reviewedBy?: string;
  reviewedAt?: string;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  organizationId: string;
  actorName: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  createdAt: string;
}

export interface PayrollLineItem {
  userId: string;
  fullNameAr: string;
  fullNameEn: string;
  baseSalary: number;
  workedDays: number;
  lateMinutes: number;
  overtimeMinutes: number;
  unpaidLeaveDays: number;
  overtimePay: number;
  bonuses: number;
  lateDeductions: number;
  unpaidLeaveDeductions: number;
  manualDeductions: number;
  netPay: number;
}

export interface PayrollRun {
  id: string;
  organizationId: string;
  periodMonth: string; // YYYY-MM
  status: "draft" | "finalized";
  totalGross: number;
  totalDeductions: number;
  totalOvertime: number;
  totalNet: number;
  items: PayrollLineItem[];
  finalizedBy?: string;
  finalizedAt?: string;
}

export interface ApiKeyEntry {
  id: string;
  organizationId: string;
  label: string;
  keyPrefix: string;
  createdAt: string;
  lastUsedAt?: string;
}

export interface WebhookEntry {
  id: string;
  organizationId: string;
  targetUrl: string;
  events: WebhookEvent[];
  isActive: boolean;
  createdAt: string;
}

export interface WorkspaceSnapshot {
  tenant: TenantConfig;
  subscription: SubscriptionState;
  branches: Branch[];
  employees: EmployeeProfile[];
  shiftTemplates: ShiftTemplate[];
  attendance: AttendanceRecord[];
  fieldVisits: FieldVisit[];
  leaves: LeaveRequest[];
  shiftSwaps: ShiftSwapRequest[];
  alerts: AlertItem[];
  auditLogs: AuditLogEntry[];
  payrollRuns: PayrollRun[];
  apiKeys: ApiKeyEntry[];
  webhooks: WebhookEntry[];
  // Truncation metadata per collection (latest-N windows).
  windows?: Record<string, { limit: number; returned: number; truncated: boolean }>;
}
