import type {
  AttendanceRecord,
  Branch,
  EmployeeProfile,
  FieldVisit,
  LeaveRequest,
  PayrollRun,
  ShiftSwapRequest,
  TenantConfig,
  WorkspaceSnapshot,
} from "@/core/types";
import { createCleanCompanyWorkspace, createDemoWorkspaceSnapshot } from "@/lib/seed/demoWorkspace";
import { hashPin } from "@/core/pin";
import type { IRepository } from "./types";

async function scrubPins(snapshot: WorkspaceSnapshot): Promise<WorkspaceSnapshot> {
  for (const emp of snapshot.employees) {
    if (emp.pinCode) {
      emp.pinHash = await hashPin(emp.pinCode, emp.id);
      emp.pinCode = "";
    }
  }
  return snapshot;
}

const STORAGE_PREFIX = "dawamin_workspace_";

export class LocalDemoRepository implements IRepository {
  private memoryFallback = new Map<string, WorkspaceSnapshot>();

  private key(orgId: string) {
    return `${STORAGE_PREFIX}${orgId}`;
  }

  async loadWorkspace(organizationId: string, customCompanyName?: string): Promise<WorkspaceSnapshot> {
    if (typeof window !== "undefined") {
      try {
        const raw = window.localStorage.getItem(this.key(organizationId));
        if (raw) {
          const parsed = JSON.parse(raw) as WorkspaceSnapshot;
          const hadPlaintext = parsed.employees?.some((e) => e.pinCode);
          await scrubPins(parsed);
          if (hadPlaintext) await this.saveWorkspace(parsed);
          return parsed;
        }
      } catch {
        // fall through to seed
      }
    } else if (this.memoryFallback.has(organizationId)) {
      return this.memoryFallback.get(organizationId)!;
    }

    const seeded =
      organizationId === "org_demo_1"
        ? createDemoWorkspaceSnapshot(customCompanyName)
        : createCleanCompanyWorkspace({ organizationId, companyName: customCompanyName });
    seeded.tenant.id = organizationId;
    seeded.subscription.organizationId = organizationId;
    await this.saveWorkspace(seeded);
    return seeded;
  }

  async saveWorkspace(snapshot: WorkspaceSnapshot): Promise<void> {
    await scrubPins(snapshot);
    const orgId = snapshot.tenant.id;
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(this.key(orgId), JSON.stringify(snapshot));
      } catch {
        // ignore quota errors
      }
    }
    this.memoryFallback.set(orgId, snapshot);
  }

  async resetWorkspace(organizationId: string, customCompanyName?: string): Promise<WorkspaceSnapshot> {
    const seeded = createDemoWorkspaceSnapshot(customCompanyName);
    seeded.tenant.id = organizationId;
    seeded.subscription.organizationId = organizationId;
    await this.saveWorkspace(seeded);
    return seeded;
  }

  async updateTenant(tenant: TenantConfig): Promise<void> {
    const snap = await this.loadWorkspace(tenant.id);
    snap.tenant = tenant;
    await this.saveWorkspace(snap);
  }

  async upsertBranch(branch: Branch): Promise<void> {
    const snap = await this.loadWorkspace(branch.organizationId);
    const idx = snap.branches.findIndex((b) => b.id === branch.id);
    if (idx >= 0) snap.branches[idx] = branch;
    else snap.branches.push(branch);
    await this.saveWorkspace(snap);
  }

  async upsertEmployee(employee: EmployeeProfile): Promise<void> {
    const snap = await this.loadWorkspace(employee.organizationId);
    const idx = snap.employees.findIndex((e) => e.id === employee.id);
    if (idx >= 0) snap.employees[idx] = employee;
    else snap.employees.push(employee);
    await this.saveWorkspace(snap);
  }

  async appendAttendance(record: AttendanceRecord): Promise<void> {
    const snap = await this.loadWorkspace(record.organizationId);
    snap.attendance.unshift(record);
    await this.saveWorkspace(snap);
  }

  async updateAttendance(record: AttendanceRecord): Promise<void> {
    const snap = await this.loadWorkspace(record.organizationId);
    const idx = snap.attendance.findIndex((a) => a.id === record.id);
    if (idx >= 0) snap.attendance[idx] = record;
    await this.saveWorkspace(snap);
  }

  async appendFieldVisit(visit: FieldVisit): Promise<void> {
    const snap = await this.loadWorkspace(visit.organizationId);
    snap.fieldVisits.unshift(visit);
    await this.saveWorkspace(snap);
  }

  async upsertLeave(leave: LeaveRequest): Promise<void> {
    const snap = await this.loadWorkspace(leave.organizationId);
    const idx = snap.leaves.findIndex((l) => l.id === leave.id);
    if (idx >= 0) snap.leaves[idx] = leave;
    else snap.leaves.unshift(leave);
    await this.saveWorkspace(snap);
  }

  async upsertShiftSwap(swap: ShiftSwapRequest): Promise<void> {
    const snap = await this.loadWorkspace(swap.organizationId);
    const idx = snap.shiftSwaps.findIndex((s) => s.id === swap.id);
    if (idx >= 0) snap.shiftSwaps[idx] = swap;
    else snap.shiftSwaps.unshift(swap);
    await this.saveWorkspace(snap);
  }

  async savePayrollRun(run: PayrollRun): Promise<void> {
    const snap = await this.loadWorkspace(run.organizationId);
    const idx = snap.payrollRuns.findIndex((p) => p.periodMonth === run.periodMonth);
    if (idx >= 0) snap.payrollRuns[idx] = run;
    else snap.payrollRuns.unshift(run);
    await this.saveWorkspace(snap);
  }
}
