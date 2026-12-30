import { hashPinScrypt } from "./pinKdf";
import type {
  AlertItem,
  ApiKeyEntry,
  AttendanceRecord,
  AuditLogEntry,
  Branch,
  EmployeeProfile,
  FieldVisit,
  LeaveRequest,
  PayrollLineItem,
  PayrollRun,
  ShiftSwapRequest,
  ShiftTemplate,
  SubscriptionState,
  TenantConfig,
  UserRole,
  WebhookEntry,
  WeeklySchedule,
  WorkspaceSnapshot,
} from "@/core/types";
import { supabaseRest } from "./supabaseClient";

/**
 * Server-side guard for image data-URLs (selfie / logo). The client
 * compresses to <=~300KB (src/lib/imageCompress.ts); this cap leaves
 * headroom for base64 overhead while rejecting multi-MB phone photos
 * and non-image payloads. SVG is rejected (script-bearing format).
 */
export const MAX_IMAGE_DATA_URL_CHARS = 512_000;
const IMAGE_DATA_URL_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=\s]+$/;

export function assertImageDataUrl(value: string | null | undefined, field: string): void {
  if (value === null || value === undefined || value === "") return;
  if (value.length > MAX_IMAGE_DATA_URL_CHARS) {
    throw new Error(`IMAGE_TOO_LARGE: ${field} exceeds the maximum image size. Please retake or choose a smaller image.`);
  }
  if (!IMAGE_DATA_URL_RE.test(value)) {
    throw new Error(`INVALID_IMAGE: ${field} must be a JPEG, PNG or WebP image.`);
  }
}

/** Logo may also be an external http(s) URL; data-URLs go through the cap. */
export function assertLogoUrl(value: string | null | undefined): void {
  if (value === null || value === undefined || value === "") return;
  if (value.startsWith("data:")) {
    assertImageDataUrl(value, "logo");
    return;
  }
  if (!/^https?:\/\/[^\s]{1,2048}$/.test(value)) {
    throw new Error("INVALID_IMAGE: logo must be an uploaded image or an http(s) URL.");
  }
}

interface DbTenant {
  id: string;
  name_ar: string;
  name_en: string;
  slug: string;
  logo_url?: string | null;
  default_locale: "ar" | "en";
  timezone: string;
  currency: string;
  grace_period_minutes: number;
  early_leave_grace_minutes: number;
  overtime_threshold_minutes: number;
  late_streak_threshold: number;
  rotation_anchor_date: string;
  rotation_flipped: boolean;
}

interface DbSubscription {
  organization_id: string;
  tier: SubscriptionState["tier"];
  seat_limit: number;
  price_per_seat: number;
  billing_cycle: SubscriptionState["billingCycle"];
  status: SubscriptionState["status"];
  trial_ends_at: string;
  current_period_end: string;
}

interface DbBranch {
  id: string;
  organization_id: string;
  name_ar: string;
  name_en: string;
  latitude: number;
  longitude: number;
  geofence_radius_meters: number;
  location_set?: boolean | null;
  qr_token: string;
}

export interface DbUser {
  id: string;
  organization_id: string;
  branch_id: string | null;
  full_name_ar: string;
  full_name_en: string;
  email: string;
  role: UserRole;
  password_hash?: string | null;
  pin_hash?: string | null;
  must_change_pin?: boolean;
  zkteco_pin?: string | null;
  bound_device_id?: string | null;
  base_salary: number;
  overtime_multiplier: number;
  late_deduction_per_minute: number;
  annual_leave_balance: number;
  sick_leave_balance: number;
  id_number?: string | null;
  id_expiry_date?: string | null;
  passport_expiry_date?: string | null;
  contract_expiry_date?: string | null;
  invite_token?: string | null;
  weekly_schedule: WeeklySchedule;
  is_active: boolean;
  // Soft-delete marker (migration: users.archived_at). Undefined pre-migration.
  archived_at?: string | null;
}

interface DbAttendance {
  id: string;
  organization_id: string;
  user_id: string;
  branch_id: string | null;
  work_date: string;
  clock_in_at: string;
  clock_out_at?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  distance_meters?: number | null;
  geofence_status: AttendanceRecord["geofenceStatus"];
  selfie_url?: string | null;
  source: AttendanceRecord["source"];
  status: AttendanceRecord["status"];
  late_minutes: number;
  early_leave_minutes: number;
  overtime_minutes: number;
  device_id?: string | null;
  offline_client_id?: string | null;
  break_started_at?: string | null;
  break_ended_at?: string | null;
  break_minutes?: number | null;
  adjusted_by?: string | null;
  adjusted_at?: string | null;
  notes?: string | null;
}

interface DbAlert {
  id: string;
  organization_id: string;
  user_id: string;
  type: AlertItem["type"];
  message_ar: string;
  message_en: string;
  work_date: string;
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  created_at: string;
}

interface DbLeave {
  id: string;
  organization_id: string;
  user_id: string;
  leave_type: LeaveRequest["leaveType"];
  start_date: string;
  end_date: string;
  days_count: number;
  reason?: string | null;
  status: LeaveRequest["status"];
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  created_at: string;
}

interface DbFieldVisit {
  id: string;
  organization_id: string;
  user_id: string;
  client_name: string;
  latitude: number;
  longitude: number;
  check_in_at: string;
  check_out_at?: string | null;
  notes?: string | null;
  photo_url?: string | null;
}

interface DbShiftSwap {
  id: string;
  organization_id: string;
  requester_id: string;
  target_user_id: string;
  shift_date: string;
  reason?: string | null;
  status: ShiftSwapRequest["status"];
  reviewed_by?: string | null;
  created_at: string;
}

interface DbPayrollRun {
  id: string;
  organization_id: string;
  period_month: string;
  status: PayrollRun["status"];
  total_gross: number;
  total_deductions: number;
  total_overtime: number;
  total_net: number;
  finalized_by?: string | null;
  finalized_at?: string | null;
}

interface DbPayrollItem {
  id: string;
  organization_id: string;
  payroll_run_id: string;
  user_id: string;
  base_salary: number;
  worked_days: number;
  late_minutes: number;
  overtime_minutes: number;
  unpaid_leave_days: number;
  overtime_pay: number;
  bonuses: number;
  late_deductions: number;
  unpaid_leave_deductions: number;
  manual_deductions: number;
  net_pay: number;
}

export function mapUserToPublic(u: DbUser): EmployeeProfile {
  const rawSchedule = (u.weekly_schedule ?? {}) as Record<string, unknown>;
  const meta = rawSchedule._meta as
    | { workMode?: EmployeeProfile["workMode"]; positionTitle?: string; geofenceExempt?: boolean }
    | undefined;
  const cleanSchedule: EmployeeProfile["weeklySchedule"] = {};
  for (let d = 0; d <= 6; d++) {
    if (rawSchedule[String(d)]) {
      cleanSchedule[d] = rawSchedule[String(d)] as EmployeeProfile["weeklySchedule"][number];
    }
  }
  return {
    id: u.id,
    organizationId: u.organization_id,
    branchId: u.branch_id || "",
    fullNameAr: u.full_name_ar,
    fullNameEn: u.full_name_en,
    email: u.email,
    role: u.role,
    workMode: meta?.workMode ?? "indoor",
    positionTitle: meta?.positionTitle || undefined,
    geofenceExempt: meta?.geofenceExempt ?? (meta?.workMode === "outdoor"),
    pinCode: "", // Never expose plaintext or hash to client
    mustChangePin: u.must_change_pin ?? false,
    zktecoPin: u.zkteco_pin ?? undefined,
    boundDeviceId: u.bound_device_id ?? null,
    baseSalary: Number(u.base_salary),
    overtimeMultiplier: Number(u.overtime_multiplier),
    lateDeductionPerMinute: Number(u.late_deduction_per_minute),
    annualLeaveBalance: Number(u.annual_leave_balance),
    sickLeaveBalance: Number(u.sick_leave_balance),
    idNumber: u.id_number ?? undefined,
    idExpiryDate: u.id_expiry_date ?? undefined,
    passportExpiryDate: u.passport_expiry_date ?? undefined,
    contractExpiryDate: u.contract_expiry_date ?? undefined,
    inviteToken: u.invite_token ?? undefined,
    weeklySchedule: cleanSchedule,
    isActive: u.is_active && !u.archived_at,
  };
}

export async function dbCreateTenantAndOwner(params: {
  fullName: string;
  email: string;
  passwordHash: string;
  companyName: string;
  ownerPinHash: string;
  mustChangePin?: boolean;
  currency?: string;
  timezone?: string;
}): Promise<{ userId: string; organizationId: string; companyName: string }> {
  const slugBase = params.companyName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "company";
  const slug = `${slugBase}-${Date.now().toString(36)}`;

  const [tenant] = await supabaseRest<DbTenant[]>("tenants", {
    method: "POST",
    prefer: "return=representation",
    body: JSON.stringify({
      name_ar: params.companyName,
      name_en: params.companyName,
      slug,
      default_locale: "ar",
      timezone: params.timezone || "Asia/Bahrain",
      currency: params.currency || "BHD",
    }),
  });

  await supabaseRest("subscriptions", {
    method: "POST",
    body: JSON.stringify({
      organization_id: tenant.id,
      tier: "pro",
      seat_limit: 9999,
      price_per_seat: 15,
      billing_cycle: "monthly",
      status: "trialing",
    }),
  });

  const [branch] = await supabaseRest<DbBranch[]>("branches", {
    method: "POST",
    prefer: "return=representation",
    body: JSON.stringify({
      organization_id: tenant.id,
      name_ar: "المقر الرئيسي",
      name_en: "Main Office",
      latitude: 0,
      longitude: 0,
      geofence_radius_meters: 200,
    }),
  });

  const userId = crypto.randomUUID();
  await supabaseRest("users", {
    method: "POST",
    body: JSON.stringify({
      id: userId,
      organization_id: tenant.id,
      branch_id: branch.id,
      full_name_ar: params.fullName,
      full_name_en: params.fullName,
      email: params.email.trim().toLowerCase(),
      role: "owner",
      password_hash: params.passwordHash,
      pin_hash: params.ownerPinHash,
      ...(params.mustChangePin ? { must_change_pin: true } : {}),
      is_active: true,
    }),
  });

  await supabaseRest("audit_logs", {
    method: "POST",
    body: JSON.stringify({
      organization_id: tenant.id,
      actor_name: params.fullName,
      action: "WORKSPACE_CREATED",
      entity_type: "tenant",
      entity_id: tenant.id,
      summary: `Created workspace for ${params.companyName}`,
    }),
  });

  return { userId, organizationId: tenant.id, companyName: params.companyName };
}

export async function dbFindUserByEmail(email: string): Promise<(DbUser & { company_name?: string }) | null> {
  const normalized = email.trim().toLowerCase();
  const rows = await supabaseRest<Array<DbUser & { tenants?: { name_en?: string } | null }>>(
    `users?select=*,tenants(name_en)&email=eq.${encodeURIComponent(normalized)}&is_active=eq.true&limit=2`
  );
  if (!rows || rows.length === 0) return null;
  if (rows.length > 1) {
    throw new Error("MULTIPLE_ACCOUNTS_FOR_EMAIL");
  }
  const { tenants: joinedTenant, ...user } = rows[0];
  return { ...user, company_name: joinedTenant?.name_en ?? "My Company" };
}

export async function dbUpdateUserPinHash(
  orgId: string,
  userId: string,
  pinHash: string,
  mustChangePin = false
): Promise<void> {
  try {
    await supabaseRest(
      `users?id=eq.${encodeURIComponent(userId)}&organization_id=eq.${encodeURIComponent(orgId)}`,
      {
        method: "PATCH",
        body: JSON.stringify({ pin_hash: pinHash, must_change_pin: mustChangePin }),
      }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("must_change_pin")) {
      await supabaseRest(
        `users?id=eq.${encodeURIComponent(userId)}&organization_id=eq.${encodeURIComponent(orgId)}`,
        {
          method: "PATCH",
          body: JSON.stringify({ pin_hash: pinHash }),
        }
      );
      return;
    }
    throw err;
  }
}

export async function dbGetUsersWithHashes(orgId: string): Promise<DbUser[]> {
  return supabaseRest<DbUser[]>(`users?organization_id=eq.${encodeURIComponent(orgId)}&order=created_at.asc`);
}

function mapDbAttendance(a: DbAttendance): AttendanceRecord {
  return {
    id: a.id,
    organizationId: a.organization_id,
    userId: a.user_id,
    branchId: a.branch_id || "",
    workDate: a.work_date,
    clockInAt: a.clock_in_at,
    clockOutAt: a.clock_out_at ?? null,
    latitude: a.latitude ?? undefined,
    longitude: a.longitude ?? undefined,
    distanceMeters: a.distance_meters ?? undefined,
    geofenceStatus: a.geofence_status,
    selfieUrl: a.selfie_url ?? undefined,
    source: a.source,
    status: a.status,
    lateMinutes: a.late_minutes,
    earlyLeaveMinutes: a.early_leave_minutes,
    overtimeMinutes: a.overtime_minutes,
    deviceId: a.device_id ?? undefined,
    offlineClientId: a.offline_client_id ?? undefined,
    breakStartedAt: a.break_started_at ?? null,
    breakEndedAt: a.break_ended_at ?? null,
    breakMinutes: a.break_minutes ?? 0,
    adjustedBy: a.adjusted_by ?? undefined,
    adjustedAt: a.adjusted_at ?? undefined,
    notes: a.notes ?? undefined,
  };
}

export async function dbLoadAttendanceForPeriod(orgId: string, periodMonth: string): Promise<AttendanceRecord[]> {
  const [yStr, mStr] = periodMonth.split("-");
  const daysInMonth = new Date(Date.UTC(Number(yStr), Number(mStr), 0)).getUTCDate() || 31;
  const startDate = `${periodMonth}-01`;
  const endDate = `${periodMonth}-${String(daysInMonth).padStart(2, "0")}`;

  const pageSize = 500;
  let offset = 0;
  const all: AttendanceRecord[] = [];

  while (true) {
    const rows = await supabaseRest<DbAttendance[]>(
      `attendance_logs?organization_id=eq.${encodeURIComponent(orgId)}&work_date=gte.${startDate}&work_date=lte.${endDate}&order=clock_in_at.desc&limit=${pageSize}&offset=${offset}`
    );
    all.push(...rows.map(mapDbAttendance));
    if (rows.length < pageSize) break;
    offset += pageSize;
  }

  return all;
}

// Rarely-changing workspace config (tenant/subscription/branches/shifts) is
// cached in-process for 15s; attendance/leaves/alerts are always read fresh.
// Invalidated on tenant/branch writes in this instance; other instances see
// changes within the TTL. Never cache users (PIN hashes / device binding).
const STATIC_TTL_MS = 15_000;
type StaticWorkspace = {
  tenants: DbTenant[];
  subs: DbSubscription[];
  branches: DbBranch[];
  shifts: Array<Record<string, unknown>>;
};
const staticCache = new Map<string, { at: number; data: Promise<StaticWorkspace> }>();
export function invalidateStaticWorkspaceCache(orgId: string): void {
  staticCache.delete(orgId);
}
async function loadStaticWorkspace(orgId: string): Promise<StaticWorkspace> {
  const hit = staticCache.get(orgId);
  if (hit && Date.now() - hit.at < STATIC_TTL_MS) return hit.data;
  const pending = (async (): Promise<StaticWorkspace> => {
    const [tenants, subs, branches, shifts] = await Promise.all([
      supabaseRest<DbTenant[]>(`tenants?id=eq.${encodeURIComponent(orgId)}&limit=1`),
      supabaseRest<DbSubscription[]>(`subscriptions?organization_id=eq.${encodeURIComponent(orgId)}&limit=1`),
      supabaseRest<DbBranch[]>(`branches?organization_id=eq.${encodeURIComponent(orgId)}&order=created_at.asc`),
      supabaseRest<Array<Record<string, unknown>>>(`shifts?organization_id=eq.${encodeURIComponent(orgId)}`),
    ]);
    return { tenants, subs, branches, shifts };
  })();
  staticCache.set(orgId, { at: Date.now(), data: pending });
  pending.catch(() => staticCache.delete(orgId));
  return pending;
}

export async function dbLoadWorkspace(orgId: string): Promise<WorkspaceSnapshot> {
  const [
    staticWs,
    users,
    attendance,
    fieldVisits,
    leaves,
    swaps,
    alerts,
    auditLogs,
    payrollRuns,
    apiKeys,
    webhooks,
  ] = await Promise.all([
    loadStaticWorkspace(orgId),
    dbGetUsersWithHashes(orgId),
    supabaseRest<DbAttendance[]>(
      `attendance_logs?organization_id=eq.${encodeURIComponent(orgId)}&order=clock_in_at.desc&limit=200`
    ),
    supabaseRest<DbFieldVisit[]>(
      `field_visits?organization_id=eq.${encodeURIComponent(orgId)}&order=check_in_at.desc&limit=100`
    ),
    supabaseRest<DbLeave[]>(
      `leaves?organization_id=eq.${encodeURIComponent(orgId)}&order=created_at.desc&limit=200`
    ),
    supabaseRest<DbShiftSwap[]>(
      `shift_swaps?organization_id=eq.${encodeURIComponent(orgId)}&order=created_at.desc&limit=100`
    ),
    supabaseRest<DbAlert[]>(
      `alerts?organization_id=eq.${encodeURIComponent(orgId)}&order=created_at.desc&limit=100`
    ),
    supabaseRest<Array<{ id: string; organization_id: string; actor_name: string; action: string; entity_type: string; entity_id: string; summary: string; created_at: string }>>(
      `audit_logs?organization_id=eq.${encodeURIComponent(orgId)}&order=created_at.desc&limit=100`
    ),
    // Latest 24 payroll months only; older history stays in the DB and is
    // available via the org export endpoint. Items are fetched below,
    // scoped to these runs, instead of every item ever recorded.
    supabaseRest<DbPayrollRun[]>(
      `payroll_runs?organization_id=eq.${encodeURIComponent(orgId)}&order=period_month.desc&limit=24`
    ),
    supabaseRest<Array<{ id: string; organization_id: string; label: string; key_prefix: string; created_at: string; last_used_at?: string }>>(
      `api_keys?organization_id=eq.${encodeURIComponent(orgId)}`
    ),
    supabaseRest<Array<{ id: string; organization_id: string; target_url: string; events: WebhookEntry["events"]; is_active: boolean; created_at: string }>>(
      `webhooks?organization_id=eq.${encodeURIComponent(orgId)}`
    ),
  ]);

  const PAYROLL_ITEMS_LIMIT = 5000;
  const payrollItems: DbPayrollItem[] =
    payrollRuns.length === 0
      ? []
      : await supabaseRest<DbPayrollItem[]>(
          `payroll_items?organization_id=eq.${encodeURIComponent(orgId)}&payroll_run_id=in.(${payrollRuns
            .map((r) => r.id)
            .join(",")})&limit=${PAYROLL_ITEMS_LIMIT}`
        );

  const { tenants, subs, branches, shifts } = staticWs;
  const t = tenants[0];
  if (!t) throw new Error("TENANT_NOT_FOUND");
  const sub = subs[0];

  const tenant: TenantConfig = {
    id: t.id,
    nameAr: t.name_ar,
    nameEn: t.name_en,
    slug: t.slug,
    logoUrl: t.logo_url ?? undefined,
    defaultLocale: t.default_locale,
    timezone: t.timezone,
    currency: t.currency,
    gracePeriodMinutes: t.grace_period_minutes,
    earlyLeaveGraceMinutes: t.early_leave_grace_minutes,
    overtimeThresholdMinutes: t.overtime_threshold_minutes,
    lateStreakThreshold: t.late_streak_threshold,
    rotationAnchorDate: t.rotation_anchor_date,
    rotationFlipped: t.rotation_flipped,
  };

  const subscription: SubscriptionState = sub
    ? {
        organizationId: sub.organization_id,
        tier: sub.tier,
        seatLimit: sub.seat_limit,
        pricePerSeat: Number(sub.price_per_seat),
        billingCycle: sub.billing_cycle,
        status: sub.status,
        trialEndsAt: sub.trial_ends_at,
        currentPeriodEnd: sub.current_period_end,
      }
    : {
        organizationId: orgId,
        tier: "starter",
        seatLimit: 3,
        pricePerSeat: 10,
        billingCycle: "monthly",
        status: "trialing",
        trialEndsAt: new Date(Date.now() + 3 * 86_400_000).toISOString(),
        currentPeriodEnd: new Date(Date.now() + 30 * 86_400_000).toISOString(),
      };

  const userMap = new Map(users.map((u) => [u.id, u]));
  // Group payroll items once (was filter-per-run: O(runs x items) on every load).
  const itemsByRun = new Map<string, DbPayrollItem[]>();
  for (const pi of payrollItems) {
    const arr = itemsByRun.get(pi.payroll_run_id);
    if (arr) arr.push(pi);
    else itemsByRun.set(pi.payroll_run_id, [pi]);
  }

  const snapshot: WorkspaceSnapshot = {
    tenant,
    subscription,
    branches: branches.map((b): Branch => ({
      id: b.id,
      organizationId: b.organization_id,
      nameAr: b.name_ar,
      nameEn: b.name_en,
      latitude: b.latitude,
      longitude: b.longitude,
      geofenceRadiusMeters: b.geofence_radius_meters,
      // Pre-migration rows have no location_set: derive from 0,0 sentinel.
      locationSet: b.location_set ?? !(b.latitude === 0 && b.longitude === 0),
      qrToken: b.qr_token,
    })),
    // Archived (soft-deleted) employees leave the roster; userMap above
    // still resolves their names on historical payroll items.
    employees: users.filter((u) => !u.archived_at).map(mapUserToPublic),
    shiftTemplates: shifts.map((s): ShiftTemplate => ({
      id: String(s.id),
      organizationId: String(s.organization_id),
      nameAr: String(s.name_ar),
      nameEn: String(s.name_en),
      shiftType: s.shift_type as ShiftTemplate["shiftType"],
      startTime: String(s.start_time).slice(0, 5),
      endTime: String(s.end_time).slice(0, 5),
      breakStart: s.break_start ? String(s.break_start).slice(0, 5) : undefined,
      breakEnd: s.break_end ? String(s.break_end).slice(0, 5) : undefined,
      gracePeriodMinutes: Number(s.grace_period_minutes),
      overtimeMultiplier: Number(s.overtime_multiplier),
      lateDeductionPerMinute: Number(s.late_deduction_per_minute),
    })),
    attendance: attendance.map(mapDbAttendance),
    fieldVisits: fieldVisits.map((f): FieldVisit => ({
      id: f.id,
      organizationId: f.organization_id,
      userId: f.user_id,
      clientName: f.client_name,
      latitude: f.latitude,
      longitude: f.longitude,
      checkInAt: f.check_in_at,
      checkOutAt: f.check_out_at ?? null,
      notes: f.notes ?? undefined,
      photoUrl: f.photo_url ?? undefined,
    })),
    leaves: leaves.map((l): LeaveRequest => ({
      id: l.id,
      organizationId: l.organization_id,
      userId: l.user_id,
      leaveType: l.leave_type,
      startDate: l.start_date,
      endDate: l.end_date,
      daysCount: Number(l.days_count),
      reason: l.reason ?? "",
      status: l.status,
      reviewedBy: l.reviewed_by ?? undefined,
      reviewedAt: l.reviewed_at ?? undefined,
      createdAt: l.created_at,
    })),
    shiftSwaps: swaps.map((s): ShiftSwapRequest => ({
      id: s.id,
      organizationId: s.organization_id,
      requesterId: s.requester_id,
      targetUserId: s.target_user_id,
      shiftDate: s.shift_date,
      reason: s.reason ?? "",
      status: s.status,
      reviewedBy: s.reviewed_by ?? undefined,
      createdAt: s.created_at,
    })),
    alerts: alerts.map((a): AlertItem => ({
      id: a.id,
      organizationId: a.organization_id,
      userId: a.user_id,
      type: a.type,
      messageAr: a.message_ar,
      messageEn: a.message_en,
      workDate: a.work_date,
      reviewedBy: a.reviewed_by ?? undefined,
      reviewedAt: a.reviewed_at ?? undefined,
      createdAt: a.created_at,
    })),
    auditLogs: auditLogs.map((a): AuditLogEntry => ({
      id: a.id,
      organizationId: a.organization_id,
      actorName: a.actor_name,
      action: a.action,
      entityType: a.entity_type,
      entityId: a.entity_id ?? "",
      summary: a.summary,
      createdAt: a.created_at,
    })),
    payrollRuns: payrollRuns.map((pr): PayrollRun => ({
      id: pr.id,
      organizationId: pr.organization_id,
      periodMonth: pr.period_month,
      status: pr.status,
      totalGross: Number(pr.total_gross),
      totalDeductions: Number(pr.total_deductions),
      totalOvertime: Number(pr.total_overtime),
      totalNet: Number(pr.total_net),
      finalizedBy: pr.finalized_by ?? undefined,
      finalizedAt: pr.finalized_at ?? undefined,
      items: (itemsByRun.get(pr.id) ?? []).map((pi): PayrollLineItem => {
          const u = userMap.get(pi.user_id);
          return {
            userId: pi.user_id,
            fullNameAr: u?.full_name_ar ?? pi.user_id,
            fullNameEn: u?.full_name_en ?? pi.user_id,
            baseSalary: Number(pi.base_salary),
            workedDays: pi.worked_days,
            lateMinutes: pi.late_minutes,
            overtimeMinutes: pi.overtime_minutes,
            unpaidLeaveDays: Number(pi.unpaid_leave_days),
            overtimePay: Number(pi.overtime_pay),
            bonuses: Number(pi.bonuses),
            lateDeductions: Number(pi.late_deductions),
            unpaidLeaveDeductions: Number(pi.unpaid_leave_deductions),
            manualDeductions: Number(pi.manual_deductions),
            netPay: Number(pi.net_pay),
          };
        }),
    })),
    apiKeys: apiKeys.map((k): ApiKeyEntry => ({
      id: k.id,
      organizationId: k.organization_id,
      label: k.label,
      keyPrefix: k.key_prefix,
      createdAt: k.created_at,
      lastUsedAt: k.last_used_at,
    })),
    webhooks: webhooks.map((w): WebhookEntry => ({
      id: w.id,
      organizationId: w.organization_id,
      targetUrl: w.target_url,
      events: w.events,
      isActive: w.is_active,
      createdAt: w.created_at,
    })),
  };
  // Truncation honesty: extra field, ignored by current UI. Integrator:
  // add `windows` to WorkspaceSnapshot (src/core/types.ts) and surface
  // "showing latest N" where a window is truncated.
  const win = (limit: number, returned: number) => ({ limit, returned, truncated: returned >= limit });
  return Object.assign(snapshot, {
    windows: {
      attendance: win(200, attendance.length),
      fieldVisits: win(100, fieldVisits.length),
      leaves: win(200, leaves.length),
      shiftSwaps: win(100, swaps.length),
      alerts: win(100, alerts.length),
      auditLogs: win(100, auditLogs.length),
      payrollRuns: win(24, payrollRuns.length),
      payrollItems: win(PAYROLL_ITEMS_LIMIT, payrollItems.length),
    },
  });
}

export async function dbUpdateTenant(orgId: string, patch: Partial<TenantConfig>): Promise<void> {
  if (patch.logoUrl !== undefined) assertLogoUrl(patch.logoUrl);
  invalidateStaticWorkspaceCache(orgId);
  await supabaseRest(`tenants?id=eq.${encodeURIComponent(orgId)}`, {
    method: "PATCH",
    body: JSON.stringify({
      ...(patch.nameAr !== undefined ? { name_ar: patch.nameAr } : {}),
      ...(patch.nameEn !== undefined ? { name_en: patch.nameEn } : {}),
      ...(patch.logoUrl !== undefined ? { logo_url: patch.logoUrl || null } : {}),
      ...(patch.timezone !== undefined ? { timezone: patch.timezone } : {}),
      ...(patch.gracePeriodMinutes !== undefined ? { grace_period_minutes: patch.gracePeriodMinutes } : {}),
      ...(patch.earlyLeaveGraceMinutes !== undefined ? { early_leave_grace_minutes: patch.earlyLeaveGraceMinutes } : {}),
      ...(patch.overtimeThresholdMinutes !== undefined ? { overtime_threshold_minutes: patch.overtimeThresholdMinutes } : {}),
      ...(patch.lateStreakThreshold !== undefined ? { late_streak_threshold: patch.lateStreakThreshold } : {}),
      ...(patch.rotationFlipped !== undefined ? { rotation_flipped: patch.rotationFlipped } : {}),
      updated_at: new Date().toISOString(),
    }),
  });
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function dbUpsertBranch(orgId: string, b: Partial<Branch> & { nameAr: string; nameEn: string }): Promise<Branch> {
  invalidateStaticWorkspaceCache(orgId);
  const locationSet = b.locationSet === true;
  const payload = {
    name_ar: b.nameAr,
    name_en: b.nameEn,
    latitude: locationSet ? (b.latitude ?? 0) : 0,
    longitude: locationSet ? (b.longitude ?? 0) : 0,
    geofence_radius_meters: b.geofenceRadiusMeters ?? 200,
    location_set: locationSet,
  };
  // Retry without location_set if the migration column is not applied yet;
  // 0,0 sentinel still derives locationSet=false on load.
  const write = async (url: string, method: string, body: Record<string, unknown>) => {
    try {
      return await supabaseRest<DbBranch[]>(url, { method, prefer: "return=representation", body: JSON.stringify(body) });
    } catch (err) {
      if (!("location_set" in body)) throw err;
      const { location_set: _drop, ...rest } = body;
      return supabaseRest<DbBranch[]>(url, { method, prefer: "return=representation", body: JSON.stringify(rest) });
    }
  };
  const toBranch = (row: DbBranch): Branch => ({
    id: row.id,
    organizationId: row.organization_id,
    nameAr: row.name_ar,
    nameEn: row.name_en,
    latitude: row.latitude,
    longitude: row.longitude,
    geofenceRadiusMeters: row.geofence_radius_meters,
    locationSet: row.location_set ?? !(row.latitude === 0 && row.longitude === 0),
    qrToken: row.qr_token,
  });
  if (b.id && UUID_RE.test(b.id)) {
    const [updated] = await write(
      `branches?id=eq.${encodeURIComponent(b.id)}&organization_id=eq.${encodeURIComponent(orgId)}`,
      "PATCH", payload
    );
    if (updated) return toBranch(updated);
  }
  const [created] = await write("branches", "POST", { organization_id: orgId, ...payload });
  return toBranch(created);
}

export async function dbDeleteBranch(orgId: string, branchId: string): Promise<void> {
  invalidateStaticWorkspaceCache(orgId);
  await supabaseRest(`branches?id=eq.${encodeURIComponent(branchId)}&organization_id=eq.${encodeURIComponent(orgId)}`, {
    method: "DELETE",
  });
}

export async function dbUpsertEmployee(
  orgId: string,
  emp: Partial<EmployeeProfile> & { fullNameAr: string; fullNameEn: string; branchId: string },
  newPlainPin?: string
): Promise<EmployeeProfile> {
  const scheduleWithMeta = {
    ...(emp.weeklySchedule ?? {}),
    _meta: {
      workMode: emp.workMode ?? "indoor",
      positionTitle: emp.positionTitle ?? "",
      geofenceExempt: emp.workMode === "outdoor" ? true : Boolean(emp.geofenceExempt),
    },
  };
  if (emp.id && UUID_RE.test(emp.id)) {
    const pinPatch = newPlainPin
      ? { pin_hash: await hashPinScrypt(newPlainPin), ...(emp.mustChangePin ? { must_change_pin: true } : {}) }
      : {};
    const [updated] = await supabaseRest<DbUser[]>(
      `users?id=eq.${encodeURIComponent(emp.id)}&organization_id=eq.${encodeURIComponent(orgId)}`,
      {
        method: "PATCH",
        prefer: "return=representation",
        body: JSON.stringify({
          branch_id: emp.branchId || null,
          full_name_ar: emp.fullNameAr,
          full_name_en: emp.fullNameEn,
          zkteco_pin: emp.zktecoPin ?? null,
          base_salary: emp.baseSalary ?? 500,
          overtime_multiplier: emp.overtimeMultiplier ?? 1.5,
          late_deduction_per_minute: emp.lateDeductionPerMinute ?? 0.1,
          weekly_schedule: scheduleWithMeta,
          ...pinPatch,
        }),
      }
    );
    if (updated) {
      return mapUserToPublic(updated);
    }
  }

  const newId = emp.id && UUID_RE.test(emp.id) ? emp.id : crypto.randomUUID();
  const pinHash = await hashPinScrypt(newPlainPin || String(Math.floor(1000 + Math.random() * 9000)));
  const [created] = await supabaseRest<DbUser[]>("users", {
    method: "POST",
    prefer: "return=representation",
    body: JSON.stringify({
      id: newId,
      organization_id: orgId,
      branch_id: emp.branchId || null,
      full_name_ar: emp.fullNameAr,
      full_name_en: emp.fullNameEn,
      email: emp.email || `staff_${Date.now()}_${Math.random().toString(36).slice(2, 6)}@company.local`,
      role: emp.role || "employee",
      pin_hash: pinHash,
      ...(emp.mustChangePin ? { must_change_pin: true } : {}),
      zkteco_pin: emp.zktecoPin ?? null,
      base_salary: emp.baseSalary ?? 500,
      overtime_multiplier: emp.overtimeMultiplier ?? 1.5,
      late_deduction_per_minute: emp.lateDeductionPerMinute ?? 0.1,
      weekly_schedule: scheduleWithMeta,
      is_active: true,
    }),
  });
  return mapUserToPublic(created);
}

/**
 * Soft-delete (archive) an employee: the row, attendance and payroll
 * history are preserved; the employee leaves the roster and can no
 * longer sign in (is_active=false). Falls back to is_active=false only
 * on a pre-migration DB without users.archived_at.
 */
export async function dbDeleteEmployee(orgId: string, userId: string): Promise<void> {
  const url = `users?id=eq.${encodeURIComponent(userId)}&organization_id=eq.${encodeURIComponent(orgId)}&role=eq.employee`;
  try {
    const updated = await supabaseRest<DbUser[]>(url, {
      method: "PATCH",
      prefer: "return=representation",
      body: JSON.stringify({ archived_at: new Date().toISOString(), is_active: false, bound_device_id: null }),
    });
    if (!updated || updated.length === 0) throw new Error("EMPLOYEE_NOT_FOUND");
  } catch (err) {
    if (!String(err).includes("archived_at")) throw err;
    const updated = await supabaseRest<DbUser[]>(url, {
      method: "PATCH",
      prefer: "return=representation",
      body: JSON.stringify({ is_active: false, bound_device_id: null }),
    });
    if (!updated || updated.length === 0) throw new Error("EMPLOYEE_NOT_FOUND");
  }
}

export async function dbSetEmployeeDevice(orgId: string, userId: string, deviceId: string | null): Promise<void> {
  await supabaseRest(
    `users?id=eq.${encodeURIComponent(userId)}&organization_id=eq.${encodeURIComponent(orgId)}`,
    { method: "PATCH", body: JSON.stringify({ bound_device_id: deviceId }) }
  );
}

export async function dbInsertAttendance(orgId: string, rec: AttendanceRecord): Promise<AttendanceRecord> {
  assertImageDataUrl(rec.selfieUrl, "selfie");
  const [inserted] = await supabaseRest<DbAttendance[]>("attendance_logs", {
    method: "POST",
    prefer: "return=representation",
    body: JSON.stringify({
      organization_id: orgId,
      user_id: rec.userId,
      branch_id: rec.branchId || null,
      work_date: rec.workDate,
      clock_in_at: rec.clockInAt,
      clock_out_at: rec.clockOutAt ?? null,
      latitude: rec.latitude ?? null,
      longitude: rec.longitude ?? null,
      distance_meters: rec.distanceMeters ?? null,
      geofence_status: rec.geofenceStatus,
      selfie_url: rec.selfieUrl ?? null,
      source: rec.source,
      status: rec.status,
      late_minutes: rec.lateMinutes,
      early_leave_minutes: rec.earlyLeaveMinutes,
      overtime_minutes: rec.overtimeMinutes,
      device_id: rec.deviceId ?? null,
      offline_client_id: rec.offlineClientId ?? null,
      notes: rec.notes ?? null,
    }),
  });
  return { ...rec, id: inserted.id };
}

export async function dbInsertAttendanceBatch(orgId: string, records: AttendanceRecord[]): Promise<void> {
  if (records.length === 0) return;
  for (const rec of records) assertImageDataUrl(rec.selfieUrl, "selfie");
  await supabaseRest("attendance_logs", {
    method: "POST",
    body: JSON.stringify(
      records.map((rec) => ({
        organization_id: orgId,
        user_id: rec.userId,
        branch_id: rec.branchId || null,
        work_date: rec.workDate,
        clock_in_at: rec.clockInAt,
        clock_out_at: rec.clockOutAt ?? null,
        latitude: rec.latitude ?? null,
        longitude: rec.longitude ?? null,
        distance_meters: rec.distanceMeters ?? null,
        geofence_status: rec.geofenceStatus,
        selfie_url: rec.selfieUrl ?? null,
        source: rec.source,
        status: rec.status,
        late_minutes: rec.lateMinutes,
        early_leave_minutes: rec.earlyLeaveMinutes,
        overtime_minutes: rec.overtimeMinutes,
        device_id: rec.deviceId ?? null,
        offline_client_id: rec.offlineClientId ?? null,
        notes: rec.notes ?? null,
      }))
    ),
  });
}

export async function dbUpdateAttendance(orgId: string, rec: AttendanceRecord): Promise<void> {
  const base = {
    clock_out_at: rec.clockOutAt ?? null,
    status: rec.status,
    late_minutes: rec.lateMinutes,
    early_leave_minutes: rec.earlyLeaveMinutes,
    overtime_minutes: rec.overtimeMinutes,
    adjusted_by: rec.adjustedBy ?? null,
    adjusted_at: rec.adjustedAt ?? null,
  };
  const url = `attendance_logs?id=eq.${encodeURIComponent(rec.id)}&organization_id=eq.${encodeURIComponent(orgId)}`;
  try {
    await supabaseRest(url, {
      method: "PATCH",
      body: JSON.stringify({
        ...base,
        break_started_at: rec.breakStartedAt ?? null,
        break_ended_at: rec.breakEndedAt ?? null,
        break_minutes: rec.breakMinutes ?? 0,
      }),
    });
  } catch (err) {
    // Pre-migration DB (no break columns): retry without them.
    if (!String(err).includes("break_")) throw err;
    await supabaseRest(url, { method: "PATCH", body: JSON.stringify(base) });
  }
}

export async function dbInsertAlert(orgId: string, alert: AlertItem): Promise<void> {
  await supabaseRest("alerts", {
    method: "POST",
    body: JSON.stringify({
      organization_id: orgId,
      user_id: alert.userId,
      type: alert.type,
      message_ar: alert.messageAr,
      message_en: alert.messageEn,
      work_date: alert.workDate,
    }),
  });
}

export async function dbReviewAlert(orgId: string, alertId: string, reviewerName: string): Promise<void> {
  await supabaseRest(
    `alerts?id=eq.${encodeURIComponent(alertId)}&organization_id=eq.${encodeURIComponent(orgId)}`,
    { method: "PATCH", body: JSON.stringify({ reviewed_by: reviewerName, reviewed_at: new Date().toISOString() }) }
  );
}

export async function dbInsertFieldVisit(orgId: string, visit: FieldVisit): Promise<void> {
  assertImageDataUrl(visit.photoUrl, "photo");
  await supabaseRest("field_visits", {
    method: "POST",
    body: JSON.stringify({
      organization_id: orgId,
      user_id: visit.userId,
      client_name: visit.clientName,
      latitude: visit.latitude,
      longitude: visit.longitude,
      check_in_at: visit.checkInAt,
      notes: visit.notes ?? null,
    }),
  });
}

export async function dbInsertLeave(orgId: string, leave: LeaveRequest): Promise<void> {
  // Reject an identical still-pending request (double-tap / retry dupes).
  const dupes = await supabaseRest<DbLeave[]>(
    `leaves?organization_id=eq.${encodeURIComponent(orgId)}&user_id=eq.${encodeURIComponent(leave.userId)}` +
      `&leave_type=eq.${encodeURIComponent(leave.leaveType)}&start_date=eq.${encodeURIComponent(leave.startDate)}` +
      `&end_date=eq.${encodeURIComponent(leave.endDate)}&status=eq.pending&limit=1`
  );
  if (dupes.length > 0) {
    throw new Error("DUPLICATE_PENDING_LEAVE: an identical leave request is already pending review.");
  }
  await supabaseRest("leaves", {
    method: "POST",
    body: JSON.stringify({
      organization_id: orgId,
      user_id: leave.userId,
      leave_type: leave.leaveType,
      start_date: leave.startDate,
      end_date: leave.endDate,
      days_count: leave.daysCount,
      reason: leave.reason,
      status: leave.status,
    }),
  });
}

export async function dbUpdateLeaveStatus(
  orgId: string,
  leaveId: string,
  status: "approved" | "rejected",
  reviewerName: string
): Promise<void> {
  const existing = await supabaseRest<DbLeave[]>(
    `leaves?id=eq.${encodeURIComponent(leaveId)}&organization_id=eq.${encodeURIComponent(orgId)}&limit=1`
  );
  const leave = existing[0];

  await supabaseRest(
    `leaves?id=eq.${encodeURIComponent(leaveId)}&organization_id=eq.${encodeURIComponent(orgId)}`,
    { method: "PATCH", body: JSON.stringify({ status, reviewed_by: reviewerName, reviewed_at: new Date().toISOString() }) }
  );

  if (leave && leave.status === "pending" && status === "approved" && (leave.leave_type === "annual" || leave.leave_type === "sick")) {
    const users = await supabaseRest<DbUser[]>(
      `users?id=eq.${encodeURIComponent(leave.user_id)}&organization_id=eq.${encodeURIComponent(orgId)}&limit=1`
    );
    const u = users[0];
    if (u) {
      const days = Number(leave.days_count) || 0;
      if (leave.leave_type === "annual") {
        const nextBal = Math.max(0, Math.round((Number(u.annual_leave_balance) - days) * 100) / 100);
        await supabaseRest(
          `users?id=eq.${encodeURIComponent(u.id)}&organization_id=eq.${encodeURIComponent(orgId)}`,
          { method: "PATCH", body: JSON.stringify({ annual_leave_balance: nextBal }) }
        );
      } else {
        const nextBal = Math.max(0, Math.round((Number(u.sick_leave_balance) - days) * 100) / 100);
        await supabaseRest(
          `users?id=eq.${encodeURIComponent(u.id)}&organization_id=eq.${encodeURIComponent(orgId)}`,
          { method: "PATCH", body: JSON.stringify({ sick_leave_balance: nextBal }) }
        );
      }
    }
  }
}

export async function dbInsertShiftSwap(orgId: string, swap: ShiftSwapRequest): Promise<void> {
  await supabaseRest("shift_swaps", {
    method: "POST",
    body: JSON.stringify({
      organization_id: orgId,
      requester_id: swap.requesterId,
      target_user_id: swap.targetUserId,
      shift_date: swap.shiftDate,
      reason: swap.reason,
      status: swap.status,
    }),
  });
}

export async function dbUpdateShiftSwapStatus(
  orgId: string,
  swapId: string,
  status: "approved" | "rejected",
  reviewerName: string
): Promise<void> {
  await supabaseRest(
    `shift_swaps?id=eq.${encodeURIComponent(swapId)}&organization_id=eq.${encodeURIComponent(orgId)}`,
    {
      method: "PATCH",
      body: JSON.stringify({
        status,
        reviewed_by: reviewerName,
      }),
    }
  );
}

export async function dbSavePayrollRun(orgId: string, run: PayrollRun): Promise<PayrollRun> {
  const existing = await supabaseRest<DbPayrollRun[]>(
    `payroll_runs?organization_id=eq.${encodeURIComponent(orgId)}&period_month=eq.${encodeURIComponent(run.periodMonth)}&limit=1`
  );
  if (existing[0]?.status === "finalized") {
    throw new Error(
      `PAYROLL_FINALIZED: payroll for ${run.periodMonth} is already finalized and cannot be recalculated.`
    );
  }
  // Delete only a draft; if a concurrent finalize won the race, the
  // status filter matches nothing and we refuse instead of overwriting.
  const deleted = await supabaseRest<DbPayrollRun[]>(
    `payroll_runs?organization_id=eq.${encodeURIComponent(orgId)}&period_month=eq.${encodeURIComponent(run.periodMonth)}&status=eq.draft`,
    { method: "DELETE", prefer: "return=representation" }
  );
  if (existing.length > 0 && (!deleted || deleted.length === 0)) {
    throw new Error(
      `PAYROLL_FINALIZED: payroll for ${run.periodMonth} was just finalized and cannot be recalculated.`
    );
  }
  const [insertedRun] = await supabaseRest<DbPayrollRun[]>("payroll_runs", {
    method: "POST",
    prefer: "return=representation",
    body: JSON.stringify({
      organization_id: orgId,
      period_month: run.periodMonth,
      // A recalculation always lands as a draft, whatever the caller sent.
      status: "draft",
      total_gross: run.totalGross,
      total_deductions: run.totalDeductions,
      total_overtime: run.totalOvertime,
      total_net: run.totalNet,
    }),
  });

  if (run.items.length > 0) {
    await supabaseRest("payroll_items", {
      method: "POST",
      body: JSON.stringify(
        run.items.map((item) => ({
          organization_id: orgId,
          payroll_run_id: insertedRun.id,
          user_id: item.userId,
          base_salary: item.baseSalary,
          worked_days: item.workedDays,
          late_minutes: item.lateMinutes,
          overtime_minutes: item.overtimeMinutes,
          unpaid_leave_days: item.unpaidLeaveDays,
          overtime_pay: item.overtimePay,
          bonuses: item.bonuses,
          late_deductions: item.lateDeductions,
          unpaid_leave_deductions: item.unpaidLeaveDeductions,
          manual_deductions: item.manualDeductions,
          net_pay: item.netPay,
        }))
      ),
    });
  }

  return { ...run, id: insertedRun.id };
}

export async function dbFinalizePayrollRun(orgId: string, runId: string, adminName: string): Promise<void> {
  // Atomic draft->finalized transition: the status=eq.draft filter means
  // exactly one concurrent caller changes a row, and only that caller
  // accrues leave below. No read-then-write race.
  const updated = await supabaseRest<DbPayrollRun[]>(
    `payroll_runs?id=eq.${encodeURIComponent(runId)}&organization_id=eq.${encodeURIComponent(orgId)}&status=eq.draft`,
    {
      method: "PATCH",
      prefer: "return=representation",
      body: JSON.stringify({ status: "finalized", finalized_by: adminName, finalized_at: new Date().toISOString() }),
    }
  );
  if (!updated || updated.length === 0) {
    const existingRuns = await supabaseRest<DbPayrollRun[]>(
      `payroll_runs?id=eq.${encodeURIComponent(runId)}&organization_id=eq.${encodeURIComponent(orgId)}&limit=1`
    );
    if (existingRuns[0]?.status === "finalized") {
      throw new Error("PAYROLL_ALREADY_FINALIZED: this payroll run is already finalized.");
    }
    throw new Error("PAYROLL_NOT_FOUND: payroll run not found.");
  }

  // Accrue monthly annual leave (+1.75 days/month = 21 days/year) once on
  // finalization — only reached when this call actually flipped the row.
  {
    const users = await supabaseRest<DbUser[]>(
      `users?organization_id=eq.${encodeURIComponent(orgId)}&is_active=eq.true`
    );
    const updates = users
      .filter((u) => u.role !== "super_admin" && !u.archived_at)
      .map((u) => ({
        id: u.id,
        organization_id: u.organization_id,
        full_name_ar: u.full_name_ar,
        full_name_en: u.full_name_en,
        email: u.email,
        role: u.role,
        annual_leave_balance: Math.round((Number(u.annual_leave_balance) + 1.75) * 100) / 100,
      }));
    if (updates.length > 0) {
      await supabaseRest("users?on_conflict=id", {
        method: "POST",
        prefer: "resolution=merge-duplicates",
        body: JSON.stringify(updates),
      });
    }
  }
}

export async function dbInsertAuditLog(orgId: string, entry: Omit<AuditLogEntry, "id" | "createdAt">): Promise<void> {
  await supabaseRest("audit_logs", {
    method: "POST",
    body: JSON.stringify({
      organization_id: orgId,
      actor_name: entry.actorName,
      action: entry.action,
      entity_type: entry.entityType,
      entity_id: entry.entityId,
      summary: entry.summary,
    }),
  });
}

export async function dbInsertWebhook(orgId: string, targetUrl: string): Promise<void> {
  await supabaseRest("webhooks", {
    method: "POST",
    body: JSON.stringify({
      organization_id: orgId,
      target_url: targetUrl,
      events: ["punch.created", "leave.approved", "payroll.finalized"],
      is_active: true,
    }),
  });
}

/**
 * Full org data export (admin endpoint). Secrets are stripped: password /
 * PIN hashes and invite tokens never leave the server. Large tables are
 * capped and flagged in `truncated` rather than silently cut.
 */
export async function dbExportOrgData(orgId: string): Promise<Record<string, unknown>> {
  const CAP = 10_000;
  const page = async <T,>(table: string, order: string): Promise<{ rows: T[]; truncated: boolean }> => {
    const rows: T[] = [];
    const pageSize = 1000;
    for (let offset = 0; offset < CAP; offset += pageSize) {
      const batch = await supabaseRest<T[]>(
        `${table}?organization_id=eq.${encodeURIComponent(orgId)}&order=${order}&limit=${pageSize}&offset=${offset}`
      );
      rows.push(...batch);
      if (batch.length < pageSize) return { rows, truncated: false };
    }
    return { rows, truncated: true };
  };

  const [tenants, branches, users, attendance, leaves, payrollRuns, payrollItems, auditLogs] =
    await Promise.all([
      supabaseRest<DbTenant[]>(`tenants?id=eq.${encodeURIComponent(orgId)}&limit=1`),
      page<DbBranch>("branches", "created_at.asc"),
      page<DbUser>("users", "created_at.asc"),
      page<DbAttendance>("attendance_logs", "clock_in_at.desc"),
      page<DbLeave>("leaves", "created_at.desc"),
      page<DbPayrollRun>("payroll_runs", "period_month.desc"),
      page<DbPayrollItem>("payroll_items", "payroll_run_id.asc"),
      page<Record<string, unknown>>("audit_logs", "created_at.desc"),
    ]);

  const stripUser = (u: DbUser) => {
    const { password_hash: _pw, pin_hash: _pin, invite_token: _inv, ...rest } = u;
    return rest;
  };
  const truncated: Record<string, boolean> = {};
  for (const [name, part] of Object.entries({ branches, users, attendance, leaves, payrollRuns, payrollItems, auditLogs })) {
    if (part.truncated) truncated[name] = true;
  }

  return {
    exportedAt: new Date().toISOString(),
    organizationId: orgId,
    tenant: tenants[0] ?? null,
    branches: branches.rows,
    employees: users.rows.map(stripUser),
    attendance: attendance.rows,
    leaves: leaves.rows,
    payrollRuns: payrollRuns.rows,
    payrollItems: payrollItems.rows,
    auditLogs: auditLogs.rows,
    ...(Object.keys(truncated).length ? { truncated } : {}),
  };
}

/**
 * Record an organization deletion request (never an instant delete).
 * Throws if org_deletion_requests does not exist yet (pre-migration);
 * the caller falls back to an audit-log entry.
 */
export async function dbInsertDeletionRequest(
  orgId: string,
  requestedBy: string,
  reason: string
): Promise<{ alreadyPending: boolean }> {
  const pending = await supabaseRest<Array<{ id: string }>>(
    `org_deletion_requests?organization_id=eq.${encodeURIComponent(orgId)}&status=eq.pending&limit=1`
  );
  if (pending.length > 0) return { alreadyPending: true };
  await supabaseRest("org_deletion_requests", {
    method: "POST",
    body: JSON.stringify({ organization_id: orgId, requested_by: requestedBy, reason: reason || null }),
  });
  return { alreadyPending: false };
}
