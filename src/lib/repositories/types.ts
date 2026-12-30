import type {
  AttendanceRecord,
  BillingCycle,
  Branch,
  EmployeeProfile,
  FieldVisit,
  LeaveRequest,
  PayrollRun,
  ShiftSwapRequest,
  SubscriptionState,
  SubscriptionTier,
  TenantConfig,
  WorkspaceSnapshot,
} from "@/core/types";

export interface IRepository {
  loadWorkspace(organizationId: string, customCompanyName?: string): Promise<WorkspaceSnapshot>;
  saveWorkspace(snapshot: WorkspaceSnapshot): Promise<void>;
  resetWorkspace(organizationId: string, customCompanyName?: string): Promise<WorkspaceSnapshot>;
  updateTenant(tenant: TenantConfig): Promise<void>;
  upsertBranch(branch: Branch): Promise<void>;
  upsertEmployee(employee: EmployeeProfile): Promise<void>;
  appendAttendance(record: AttendanceRecord): Promise<void>;
  updateAttendance(record: AttendanceRecord): Promise<void>;
  appendFieldVisit(visit: FieldVisit): Promise<void>;
  upsertLeave(leave: LeaveRequest): Promise<void>;
  upsertShiftSwap(swap: ShiftSwapRequest): Promise<void>;
  savePayrollRun(run: PayrollRun): Promise<void>;
}

export interface CheckoutResult {
  ok: boolean;
  provider: "demo" | "stripe" | "tap";
  subscription: SubscriptionState;
  invoiceId: string;
}

export interface IPaymentAdapter {
  createCheckoutSession(params: {
    organizationId: string;
    tier: SubscriptionTier;
    seatCount: number;
    billingCycle: BillingCycle;
  }): Promise<CheckoutResult>;
}
