import { hashPinScrypt, verifyPinWithMigration } from "./pinKdf";
import type {
  AlertItem,
  AttendanceRecord,
  AuditLogEntry,
  Branch,
  EmployeeProfile,
  FieldVisit,
  LeaveRequest,
  PayrollRun,
  ShiftSwapRequest,
  TenantConfig,
  WorkspaceSnapshot,
} from "@/core/types";
import { createCleanCompanyWorkspace } from "@/lib/seed/demoWorkspace";
import { getOrCreateDemoWorkspace, isDemoOrgId } from "./demoStore";
import { getSupabaseConfig } from "./supabaseClient";
import * as sb from "./supabaseStore";

const globalMem = globalThis as unknown as {
  __dawaminServerSnapshots?: Map<string, WorkspaceSnapshot>;
};

function getMemMap(): Map<string, WorkspaceSnapshot> {
  if (!globalMem.__dawaminServerSnapshots) {
    globalMem.__dawaminServerSnapshots = new Map<string, WorkspaceSnapshot>();
  }
  return globalMem.__dawaminServerSnapshots;
}

function useSupabase(orgId: string): boolean {
  if (isDemoOrgId(orgId)) return false;
  return Boolean(getSupabaseConfig());
}

async function scrubEmployeesForMemory(snap: WorkspaceSnapshot): Promise<WorkspaceSnapshot> {
  const employees = await Promise.all(
    snap.employees.map(async (e) => {
      const pinHash = e.pinHash || (e.pinCode ? await hashPinScrypt(e.pinCode) : undefined);
      return { ...e, pinHash, pinCode: "" };
    })
  );
  return { ...snap, employees };
}

function sanitizeForClient(snap: WorkspaceSnapshot): WorkspaceSnapshot {
  return {
    ...snap,
    employees: snap.employees.map((e) => ({
      ...e,
      pinCode: "",
      pinHash: undefined,
    })),
  };
}

async function getOrInitMemoryWorkspace(orgId: string, companyName?: string): Promise<WorkspaceSnapshot> {
  if (isDemoOrgId(orgId)) {
    return getOrCreateDemoWorkspace(orgId, companyName);
  }
  const map = getMemMap();
  if (!map.has(orgId)) {
    const raw = createCleanCompanyWorkspace({ organizationId: orgId, companyName });
    raw.tenant.id = orgId;
    raw.subscription.organizationId = orgId;
    map.set(orgId, await scrubEmployeesForMemory(raw));
  }
  return map.get(orgId)!;
}

/**
 * Role-scoped snapshot for employee (staff) sessions. Staff UI needs the
 * kiosk name list, branches, own schedule and own records only — never
 * other employees' salaries/documents, payroll, audit logs or webhooks.
 * Admin/demo-owner sessions keep the full snapshot.
 */
export function scopeWorkspaceForStaff(snap: WorkspaceSnapshot, userId: string): WorkspaceSnapshot {
  const own = (r: { userId: string }) => r.userId === userId;
  return {
    ...snap,
    subscription: { ...snap.subscription, pricePerSeat: 0 },
    branches: snap.branches.map((b) => ({ ...b, qrToken: "" })),
    employees: snap.employees
      .filter((e) => e.isActive)
      .map((e) => ({
        id: e.id,
        organizationId: e.organizationId,
        branchId: e.branchId,
        fullNameAr: e.fullNameAr,
        fullNameEn: e.fullNameEn,
        email: e.id === userId ? e.email : "",
        role: e.role,
        pinCode: "",
        baseSalary: 0,
        overtimeMultiplier: 0,
        lateDeductionPerMinute: 0,
        annualLeaveBalance: e.id === userId ? e.annualLeaveBalance : 0,
        sickLeaveBalance: e.id === userId ? e.sickLeaveBalance : 0,
        weeklySchedule: e.id === userId ? e.weeklySchedule : {},
        isActive: e.isActive,
      })),
    shiftTemplates: [],
    attendance: snap.attendance.filter(own),
    fieldVisits: snap.fieldVisits.filter(own),
    leaves: snap.leaves.filter(own),
    shiftSwaps: snap.shiftSwaps.filter((s) => s.requesterId === userId || s.targetUserId === userId),
    alerts: snap.alerts.filter(own),
    auditLogs: [],
    payrollRuns: [],
    apiKeys: [],
    webhooks: [],
  };
}

export async function loadWorkspaceForOrg(orgId: string, companyName?: string): Promise<WorkspaceSnapshot> {
  if (useSupabase(orgId)) {
    return sb.dbLoadWorkspace(orgId);
  }
  const snap = await getOrInitMemoryWorkspace(orgId, companyName);
  return sanitizeForClient(snap);
}

export async function loadRawEmployeesForOrg(orgId: string): Promise<EmployeeProfile[]> {
  if (useSupabase(orgId)) {
    const users = await sb.dbGetUsersWithHashes(orgId);
    return users.map((u) => ({
      ...sb.mapUserToPublic(u),
      pinHash: u.pin_hash ?? undefined,
    }));
  }
  const snap = await getOrInitMemoryWorkspace(orgId);
  return snap.employees;
}

export async function verifyStaffPinForOrg(orgId: string, userId: string, pin: string): Promise<boolean> {
  const emps = await loadRawEmployeesForOrg(orgId);
  const emp = emps.find((e) => e.id === userId && e.isActive);
  if (!emp) return false;
  const { valid, needsMigration } = await verifyPinWithMigration(pin, emp);
  if (valid && needsMigration) {
    const upgradedHash = await hashPinScrypt(pin);
    if (useSupabase(orgId)) {
      await sb.dbUpdateUserPinHash(orgId, emp.id, upgradedHash, emp.mustChangePin ?? false);
    } else {
      emp.pinHash = upgradedHash;
      emp.pinCode = "";
    }
  }
  return valid;
}

export async function changeUserPinForOrg(orgId: string, userId: string, newPin: string): Promise<void> {
  const pinHash = await hashPinScrypt(newPin);
  if (useSupabase(orgId)) {
    await sb.dbUpdateUserPinHash(orgId, userId, pinHash, false);
    return;
  }
  const snap = await getOrInitMemoryWorkspace(orgId);
  const emp = snap.employees.find((e) => e.id === userId);
  if (emp) {
    emp.pinHash = pinHash;
    emp.pinCode = "";
    emp.mustChangePin = false;
  }
}

export async function updateTenantForOrg(orgId: string, patch: Partial<TenantConfig>): Promise<void> {
  if (patch.logoUrl !== undefined) sb.assertLogoUrl(patch.logoUrl);
  if (useSupabase(orgId)) {
    await sb.dbUpdateTenant(orgId, patch);
    return;
  }
  const snap = await getOrInitMemoryWorkspace(orgId);
  snap.tenant = { ...snap.tenant, ...patch, id: orgId };
}

export async function upsertBranchForOrg(
  orgId: string,
  branch: Partial<Branch> & { nameAr: string; nameEn: string }
): Promise<Branch> {
  if (useSupabase(orgId)) {
    return sb.dbUpsertBranch(orgId, branch);
  }
  const snap = await getOrInitMemoryWorkspace(orgId);
  if (branch.id) {
    const idx = snap.branches.findIndex((b) => b.id === branch.id);
    if (idx >= 0) {
      snap.branches[idx] = { ...snap.branches[idx], ...branch, organizationId: orgId };
      return snap.branches[idx];
    }
  }
  const created: Branch = {
    id: `br_${Date.now()}`,
    organizationId: orgId,
    nameAr: branch.nameAr,
    nameEn: branch.nameEn,
    latitude: branch.locationSet ? (branch.latitude ?? 0) : 0,
    longitude: branch.locationSet ? (branch.longitude ?? 0) : 0,
    geofenceRadiusMeters: branch.geofenceRadiusMeters ?? 200,
    locationSet: branch.locationSet === true,
    qrToken: `DAWAMIN-${Date.now().toString(36).toUpperCase()}`,
  };
  snap.branches.push(created);
  return created;
}

export async function deleteBranchForOrg(orgId: string, branchId: string): Promise<void> {
  if (useSupabase(orgId)) {
    await sb.dbDeleteBranch(orgId, branchId);
    return;
  }
  const snap = await getOrInitMemoryWorkspace(orgId);
  snap.branches = snap.branches.filter((b) => b.id !== branchId);
}

export async function upsertEmployeeForOrg(
  orgId: string,
  emp: Partial<EmployeeProfile> & { fullNameAr: string; fullNameEn: string; branchId: string },
  newPlainPin?: string
): Promise<EmployeeProfile> {
  if (useSupabase(orgId)) {
    return sb.dbUpsertEmployee(orgId, emp, newPlainPin);
  }
  const snap = await getOrInitMemoryWorkspace(orgId);
  if (emp.id) {
    const idx = snap.employees.findIndex((e) => e.id === emp.id);
    if (idx >= 0) {
      const existing = snap.employees[idx];
      const pinHash = newPlainPin ? await hashPinScrypt(newPlainPin) : existing.pinHash;
      snap.employees[idx] = { ...existing, ...emp, organizationId: orgId, pinHash, pinCode: "" };
      return { ...snap.employees[idx], pinHash: undefined };
    }
  }
  const newId = `emp_${Date.now()}`;
  const pinHash = await hashPinScrypt(newPlainPin || String(Math.floor(1000 + Math.random() * 9000)));
  const created: EmployeeProfile = {
    id: newId,
    organizationId: orgId,
    branchId: emp.branchId,
    fullNameAr: emp.fullNameAr,
    fullNameEn: emp.fullNameEn,
    email: emp.email || `staff_${Date.now()}@company.local`,
    role: emp.role || "employee",
    pinCode: "",
    pinHash,
    zktecoPin: emp.zktecoPin,
    baseSalary: emp.baseSalary ?? 500,
    overtimeMultiplier: emp.overtimeMultiplier ?? 1.5,
    lateDeductionPerMinute: emp.lateDeductionPerMinute ?? 0.1,
    annualLeaveBalance: emp.annualLeaveBalance ?? 21,
    sickLeaveBalance: emp.sickLeaveBalance ?? 14,
    weeklySchedule: emp.weeklySchedule ?? {},
    isActive: true,
  };
  snap.employees.push(created);
  return { ...created, pinHash: undefined };
}

export async function deleteEmployeeForOrg(orgId: string, userId: string): Promise<void> {
  if (useSupabase(orgId)) {
    await sb.dbDeleteEmployee(orgId, userId);
    return;
  }
  const snap = await getOrInitMemoryWorkspace(orgId);
  const target = snap.employees.find((e) => e.id === userId && e.role === "employee");
  if (!target) throw new Error("EMPLOYEE_NOT_FOUND");
  // Archive: leaves the roster / cannot sign in; payroll items keep the
  // employee name snapshot, so history is preserved.
  snap.employees = snap.employees.filter((e) => e.id !== userId);
}

export async function setEmployeeDeviceForOrg(orgId: string, userId: string, deviceId: string | null): Promise<void> {
  if (useSupabase(orgId)) {
    await sb.dbSetEmployeeDevice(orgId, userId, deviceId);
    return;
  }
  const snap = await getOrInitMemoryWorkspace(orgId);
  snap.employees = snap.employees.map((e) => (e.id === userId ? { ...e, boundDeviceId: deviceId } : e));
}

export async function insertAttendanceForOrg(orgId: string, rec: AttendanceRecord): Promise<AttendanceRecord> {
  sb.assertImageDataUrl(rec.selfieUrl, "selfie");
  if (useSupabase(orgId)) {
    return sb.dbInsertAttendance(orgId, rec);
  }
  const snap = await getOrInitMemoryWorkspace(orgId);
  snap.attendance.unshift(rec);
  return rec;
}

export async function insertAttendanceBatchForOrg(orgId: string, records: AttendanceRecord[]): Promise<void> {
  if (records.length === 0) return;
  for (const rec of records) sb.assertImageDataUrl(rec.selfieUrl, "selfie");
  if (useSupabase(orgId)) {
    await sb.dbInsertAttendanceBatch(orgId, records);
    return;
  }
  const snap = await getOrInitMemoryWorkspace(orgId);
  snap.attendance.unshift(...records);
}

export async function updateAttendanceForOrg(orgId: string, rec: AttendanceRecord): Promise<void> {
  if (useSupabase(orgId)) {
    await sb.dbUpdateAttendance(orgId, rec);
    return;
  }
  const snap = await getOrInitMemoryWorkspace(orgId);
  snap.attendance = snap.attendance.map((a) => (a.id === rec.id ? rec : a));
}

export async function insertAlertForOrg(orgId: string, alert: AlertItem): Promise<void> {
  if (useSupabase(orgId)) {
    await sb.dbInsertAlert(orgId, alert);
    return;
  }
  const snap = await getOrInitMemoryWorkspace(orgId);
  snap.alerts.unshift(alert);
}

export async function reviewAlertForOrg(orgId: string, alertId: string, reviewerName: string): Promise<void> {
  if (useSupabase(orgId)) {
    await sb.dbReviewAlert(orgId, alertId, reviewerName);
    return;
  }
  const snap = await getOrInitMemoryWorkspace(orgId);
  snap.alerts = snap.alerts.map((a) =>
    a.id === alertId ? { ...a, reviewedBy: reviewerName, reviewedAt: new Date().toISOString() } : a
  );
}

export async function insertFieldVisitForOrg(orgId: string, visit: FieldVisit): Promise<void> {
  sb.assertImageDataUrl(visit.photoUrl, "photo");
  if (useSupabase(orgId)) {
    await sb.dbInsertFieldVisit(orgId, visit);
    return;
  }
  const snap = await getOrInitMemoryWorkspace(orgId);
  snap.fieldVisits.unshift(visit);
}

export async function insertLeaveForOrg(orgId: string, leave: LeaveRequest): Promise<void> {
  if (useSupabase(orgId)) {
    await sb.dbInsertLeave(orgId, leave);
    return;
  }
  const snap = await getOrInitMemoryWorkspace(orgId);
  const dupe = snap.leaves.some(
    (l) =>
      l.userId === leave.userId &&
      l.leaveType === leave.leaveType &&
      l.startDate === leave.startDate &&
      l.endDate === leave.endDate &&
      l.status === "pending"
  );
  if (dupe) {
    throw new Error("DUPLICATE_PENDING_LEAVE: an identical leave request is already pending review.");
  }
  snap.leaves.unshift(leave);
}

export async function updateLeaveStatusForOrg(
  orgId: string,
  leaveId: string,
  status: "approved" | "rejected",
  reviewerName: string
): Promise<void> {
  if (useSupabase(orgId)) {
    await sb.dbUpdateLeaveStatus(orgId, leaveId, status, reviewerName);
    return;
  }
  const snap = await getOrInitMemoryWorkspace(orgId);
  const existing = snap.leaves.find((l) => l.id === leaveId);
  snap.leaves = snap.leaves.map((l) =>
    l.id === leaveId ? { ...l, status, reviewedBy: reviewerName, reviewedAt: new Date().toISOString() } : l
  );
  if (existing && existing.status === "pending" && status === "approved") {
    const emp = snap.employees.find((e) => e.id === existing.userId);
    if (emp) {
      if (existing.leaveType === "annual") {
        emp.annualLeaveBalance = Math.max(0, Math.round((emp.annualLeaveBalance - existing.daysCount) * 100) / 100);
      } else if (existing.leaveType === "sick") {
        emp.sickLeaveBalance = Math.max(0, Math.round((emp.sickLeaveBalance - existing.daysCount) * 100) / 100);
      }
    }
  }
}

export async function insertShiftSwapForOrg(orgId: string, swap: ShiftSwapRequest): Promise<void> {
  if (useSupabase(orgId)) {
    await sb.dbInsertShiftSwap(orgId, swap);
    return;
  }
  const snap = await getOrInitMemoryWorkspace(orgId);
  snap.shiftSwaps.unshift(swap);
}

export async function updateShiftSwapStatusForOrg(
  orgId: string,
  swapId: string,
  status: "approved" | "rejected",
  reviewerName: string
): Promise<void> {
  if (useSupabase(orgId)) {
    await sb.dbUpdateShiftSwapStatus(orgId, swapId, status, reviewerName);
    return;
  }
  const snap = await getOrInitMemoryWorkspace(orgId);
  snap.shiftSwaps = snap.shiftSwaps.map((s) =>
    s.id === swapId ? { ...s, status, reviewedBy: reviewerName } : s
  );
}

export async function loadAttendanceForPeriodForOrg(orgId: string, periodMonth: string): Promise<AttendanceRecord[]> {
  if (useSupabase(orgId)) {
    return sb.dbLoadAttendanceForPeriod(orgId, periodMonth);
  }
  const snap = await getOrInitMemoryWorkspace(orgId);
  return snap.attendance.filter((a) => a.workDate.startsWith(periodMonth));
}

export async function savePayrollRunForOrg(orgId: string, run: PayrollRun): Promise<PayrollRun> {
  if (useSupabase(orgId)) {
    return sb.dbSavePayrollRun(orgId, run);
  }
  const snap = await getOrInitMemoryWorkspace(orgId);
  const existing = snap.payrollRuns.find((p) => p.periodMonth === run.periodMonth);
  if (existing?.status === "finalized") {
    throw new Error(
      `PAYROLL_FINALIZED: payroll for ${run.periodMonth} is already finalized and cannot be recalculated.`
    );
  }
  const draft: PayrollRun = { ...run, status: "draft", finalizedBy: undefined, finalizedAt: undefined };
  snap.payrollRuns = [draft, ...snap.payrollRuns.filter((p) => p.periodMonth !== run.periodMonth)];
  return draft;
}

export async function finalizePayrollRunForOrg(orgId: string, runId: string, adminName: string): Promise<void> {
  if (useSupabase(orgId)) {
    await sb.dbFinalizePayrollRun(orgId, runId, adminName);
    return;
  }
  const snap = await getOrInitMemoryWorkspace(orgId);
  const existing = snap.payrollRuns.find((r) => r.id === runId);
  if (!existing) throw new Error("PAYROLL_NOT_FOUND: payroll run not found.");
  if (existing.status === "finalized") {
    throw new Error("PAYROLL_ALREADY_FINALIZED: this payroll run is already finalized.");
  }
  snap.payrollRuns = snap.payrollRuns.map((r) =>
    r.id === runId ? { ...r, status: "finalized", finalizedBy: adminName, finalizedAt: new Date().toISOString() } : r
  );
  // Accrue only on the draft->finalized transition (checked above).
  {
    snap.employees = snap.employees.map((e) =>
      e.isActive && e.role !== "super_admin"
        ? { ...e, annualLeaveBalance: Math.round((e.annualLeaveBalance + 1.75) * 100) / 100 }
        : e
    );
  }
}

export async function insertAuditLogForOrg(
  orgId: string,
  entry: Omit<AuditLogEntry, "id" | "createdAt">
): Promise<void> {
  if (useSupabase(orgId)) {
    await sb.dbInsertAuditLog(orgId, entry);
    return;
  }
  const snap = await getOrInitMemoryWorkspace(orgId);
  snap.auditLogs.unshift({
    ...entry,
    id: `aud_${Date.now()}`,
    createdAt: new Date().toISOString(),
  });
}

export async function insertWebhookForOrg(orgId: string, targetUrl: string): Promise<void> {
  if (useSupabase(orgId)) {
    await sb.dbInsertWebhook(orgId, targetUrl);
    return;
  }
  const snap = await getOrInitMemoryWorkspace(orgId);
  snap.webhooks.push({
    id: `wh_${Date.now()}`,
    organizationId: orgId,
    targetUrl,
    events: ["punch.created", "leave.approved", "payroll.finalized"],
    isActive: true,
    createdAt: new Date().toISOString().slice(0, 10),
  });
}

/** Full org export for the admin export endpoint (secrets stripped). */
export async function exportOrgDataForOrg(
  orgId: string,
  companyName?: string
): Promise<Record<string, unknown>> {
  if (useSupabase(orgId)) {
    return sb.dbExportOrgData(orgId);
  }
  const snap = sanitizeForClient(await getOrInitMemoryWorkspace(orgId, companyName));
  return {
    exportedAt: new Date().toISOString(),
    organizationId: orgId,
    tenant: snap.tenant,
    branches: snap.branches,
    employees: snap.employees,
    attendance: snap.attendance,
    leaves: snap.leaves,
    payrollRuns: snap.payrollRuns,
    auditLogs: snap.auditLogs,
  };
}

/**
 * Record an organization deletion request. Never deletes anything:
 * support verifies ownership and schedules deletion manually.
 * Falls back to an audit-log entry on a pre-migration DB without the
 * org_deletion_requests table.
 */
export async function requestOrgDeletionForOrg(
  orgId: string,
  requestedBy: string,
  reason: string
): Promise<{ alreadyPending: boolean; recordedIn: "table" | "audit_log" }> {
  let alreadyPending = false;
  let recordedIn: "table" | "audit_log" = "audit_log";
  if (useSupabase(orgId)) {
    try {
      ({ alreadyPending } = await sb.dbInsertDeletionRequest(orgId, requestedBy, reason));
      recordedIn = "table";
    } catch (err) {
      console.error(
        JSON.stringify({
          level: "error",
          event: "org_deletion_request_table_unavailable",
          organizationId: orgId,
          error: err instanceof Error ? err.message : String(err),
        })
      );
    }
  }
  await insertAuditLogForOrg(orgId, {
    organizationId: orgId,
    actorName: requestedBy,
    action: "ORG_DELETION_REQUESTED",
    entityType: "tenant",
    entityId: orgId,
    summary: `Organization deletion requested by ${requestedBy}${reason ? `: ${reason}` : ""}`,
  });
  return { alreadyPending, recordedIn };
}
