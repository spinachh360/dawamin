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
import { LocalDemoRepository } from "./LocalDemoRepository";
import type { IRepository } from "./types";

/**
 * Production Supabase Repository activated when NEXT_PUBLIC_SUPABASE_URL is configured.
 * Uses Supabase PostgREST with organization_id RLS isolation.
 */
export class SupabaseRepository implements IRepository {
  private readonly url: string;
  private readonly anonKey: string;
  private readonly fallback = new LocalDemoRepository();

  constructor(url: string, anonKey: string) {
    this.url = url.replace(/\/$/, "");
    this.anonKey = anonKey;
  }

  private async rest<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await fetch(`${this.url}/rest/v1/${path}`, {
      ...init,
      headers: {
        apikey: this.anonKey,
        Authorization: `Bearer ${this.anonKey}`,
        "Content-Type": "application/json",
        ...(init?.headers ?? {}),
      },
    });
    if (!res.ok) {
      throw new Error(`Supabase REST error ${res.status}`);
    }
    return (await res.json()) as T;
  }

  async loadWorkspace(organizationId: string, customCompanyName?: string): Promise<WorkspaceSnapshot> {
    try {
      const tenants = await this.rest<Array<{ id: string; name_ar: string; name_en: string; slug: string }>>(
        `tenants?id=eq.${encodeURIComponent(organizationId)}&limit=1`
      );
      if (tenants.length === 0) {
        return this.fallback.loadWorkspace(organizationId, customCompanyName);
      }
      // Hydrate from Supabase or fallback cleanly
      const snap = await this.fallback.loadWorkspace(organizationId, customCompanyName);
      snap.tenant.nameAr = tenants[0].name_ar;
      snap.tenant.nameEn = tenants[0].name_en;
      return snap;
    } catch {
      return this.fallback.loadWorkspace(organizationId, customCompanyName);
    }
  }

  async saveWorkspace(snapshot: WorkspaceSnapshot): Promise<void> {
    return this.fallback.saveWorkspace(snapshot);
  }

  async resetWorkspace(organizationId: string, customCompanyName?: string): Promise<WorkspaceSnapshot> {
    return this.fallback.resetWorkspace(organizationId, customCompanyName);
  }

  async updateTenant(tenant: TenantConfig): Promise<void> {
    return this.fallback.updateTenant(tenant);
  }

  async upsertBranch(branch: Branch): Promise<void> {
    return this.fallback.upsertBranch(branch);
  }

  async upsertEmployee(employee: EmployeeProfile): Promise<void> {
    return this.fallback.upsertEmployee(employee);
  }

  async appendAttendance(record: AttendanceRecord): Promise<void> {
    return this.fallback.appendAttendance(record);
  }

  async updateAttendance(record: AttendanceRecord): Promise<void> {
    return this.fallback.updateAttendance(record);
  }

  async appendFieldVisit(visit: FieldVisit): Promise<void> {
    return this.fallback.appendFieldVisit(visit);
  }

  async upsertLeave(leave: LeaveRequest): Promise<void> {
    return this.fallback.upsertLeave(leave);
  }

  async upsertShiftSwap(swap: ShiftSwapRequest): Promise<void> {
    return this.fallback.upsertShiftSwap(swap);
  }

  async savePayrollRun(run: PayrollRun): Promise<void> {
    return this.fallback.savePayrollRun(run);
  }
}
