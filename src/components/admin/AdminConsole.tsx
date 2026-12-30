"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  Bell,
  Building2,
  CalendarClock,
  Check,
  CreditCard,
  Download,
  FileSpreadsheet,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  MapPin,
  MessageSquare,
  Pencil,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  Settings,
  ShieldAlert,
  Smartphone,
  Trash2,
  Upload,
  Users,
  Webhook,
  X,
} from "lucide-react";
import { useLocale } from "@/components/providers/LocaleProvider";
import { BrandLogoBadge } from "@/components/ui/BrandLogoBadge";
import { LanguageToggle } from "@/components/ui/LanguageToggle";
import { PinKeypadSheet } from "@/components/ui/PinKeypadSheet";
import { ConnectivityBadge } from "@/components/ui/PwaInstallBanner";
import { StatusPill } from "@/components/ui/StatusPill";
import { HoldToConfirmButton } from "@/components/ui/HoldToConfirmButton";
import { WorkspaceSkeleton } from "@/components/ui/WorkspaceSkeleton";
import { StaffFormCard } from "./StaffFormCard";
import { defaultWeeklySchedule } from "@/core/schedule";
import { compressImageFile } from "@/lib/imageCompress";
import {
  getLocalDateAndMinutes,
  resolveShiftForDate,
} from "@/core/attendanceEngine";
import { evaluatePinAttempt, getTrialDaysRemaining, type PinLockoutState } from "@/core/guards";
import type {
  AttendanceRecord,
  BillingCycle,
  Branch,
  EmployeeProfile,
  PayrollLineItem,
  SubscriptionTier,
  TenantConfig,
  WorkspaceSnapshot,
} from "@/core/types";

interface AdminConsoleProps {
  organizationId: string;
  companyName?: string;
  adminName?: string;
  isDemo?: boolean;
}

type AdminTab = "live" | "alerts" | "roster" | "payroll" | "manage";

/**
 * Escape one CSV cell: quote it, double embedded quotes, and neutralize
 * spreadsheet formula injection by prefixing a leading = + - @ (or tab/CR)
 * with an apostrophe. Numbers pass through untouched (a negative amount
 * is data, not a formula).
 */
function csvCell(value: string | number | null | undefined): string {
  if (typeof value === "number") return String(value);
  let text = value ?? "";
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export function AdminConsole({
  organizationId,
  companyName,
  adminName = "Admin 1 (Owner)",
  isDemo = false,
}: AdminConsoleProps) {
  const { locale, t } = useLocale();
  const isAr = locale === "ar";
  const router = useRouter();

  const [snapshot, setSnapshot] = useState<WorkspaceSnapshot | null>(null);
  const [activeTab, setActiveTab] = useState<AdminTab>("live");
  const [branchFilter, setBranchFilter] = useState<string>("all");
  const [liveStatusFilter, setLiveStatusFilter] = useState<"all" | "clocked_in" | "late" | "not_in" | "off_duty">("all");
  const [liveSearch, setLiveSearch] = useState("");
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Optional 6-digit Executive PIN lock
  const [execPinUnlocked, setExecPinUnlocked] = useState(true);
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [pinState, setPinState] = useState<PinLockoutState>({ failedAttempts: 0, lockedUntilMs: null });
  const [pinError, setPinError] = useState<string | null>(null);
  const [lockSeconds, setLockSeconds] = useState(0);

  // Modals & forms
  const [qrBranchId, setQrBranchId] = useState<string | null>(null);
  const [payslipItem, setPayslipItem] = useState<PayrollLineItem | null>(null);
  const [zkCsvText, setZkCsvText] = useState("PIN,Timestamp\n1001,2026-12-29 09:04:00\n1002,2026-12-29 09:01:00");
  const [payrollMonth, setPayrollMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const payrollMonthTouched = useRef(false);
  // Default to the tenant's local month (not UTC) once settings load,
  // unless the admin already picked a month manually.
  useEffect(() => {
    if (!snapshot || payrollMonthTouched.current) return;
    try {
      const local = getLocalDateAndMinutes(new Date().toISOString(), snapshot.tenant.timezone);
      if (local.dateKey) setPayrollMonth(local.dateKey.slice(0, 7));
    } catch {
      // Unknown timezone string: keep the UTC default.
    }
  }, [snapshot]);
  const [billingCycle, setBillingCycle] = useState<BillingCycle>("monthly");
  const [toast, setToast] = useState<string | null>(null);

  const [newWebhookUrl, setNewWebhookUrl] = useState("");
  // Unified add/edit cards: all details upfront, no create-then-edit.
  const [staffForm, setStaffForm] = useState<{ mode: "add" | "edit"; initial: EmployeeProfile } | null>(null);

  // Edit modals for every workspace entity
  const [editingBranch, setEditingBranch] = useState<Branch | null>(null);
  const [branchLocInput, setBranchLocInput] = useState("");
  const [branchSaving, setBranchSaving] = useState(false);
  const [editingAttendance, setEditingAttendance] = useState<AttendanceRecord | null>(null);
  const [demoGateModalOpen, setDemoGateModalOpen] = useState(false);
  const [mustChangePin, setMustChangePin] = useState(false);
  const [forcedNewPin, setForcedNewPin] = useState("");
  const [forcedPinError, setForcedPinError] = useState<string | null>(null);
  const [forcedPinSaving, setForcedPinSaving] = useState(false);

  const isTabLockedInDemo = (tab: AdminTab) =>
    isDemo && (tab === "roster" || tab === "payroll" || tab === "manage");

  const handleSelectTab = (tab: AdminTab) => {
    if (isTabLockedInDemo(tab)) {
      setDemoGateModalOpen(true);
      return;
    }
    setActiveTab(tab);
  };

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const loadData = useCallback(async () => {
    const cacheKey = `dawamin_cache_${organizationId}`;
    try {
      const res = await fetch("/api/workspace", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as { workspace?: WorkspaceSnapshot };
        if (data.workspace) {
          setSnapshot(data.workspace);
          try {
            window.localStorage.setItem(cacheKey, JSON.stringify(data.workspace));
          } catch {
            // ignore quota
          }
        }
      }
    } catch {
      try {
        const cached = window.localStorage.getItem(cacheKey);
        if (cached) setSnapshot(JSON.parse(cached) as WorkspaceSnapshot);
      } catch {
        // ignore
      }
    }
  }, [organizationId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    const verify = () => {
      fetch("/api/auth/session", { cache: "no-store" })
        .then(async (r) => {
          if (!r.ok) {
            window.location.replace("/login");
            return;
          }
          const d = (await r.json().catch(() => ({}))) as {
            session?: { mustChangePin?: boolean; isDemo?: boolean };
          };
          if (d.session && !d.session.isDemo && d.session.mustChangePin) {
            setMustChangePin(true);
          }
        })
        .catch(() => undefined);
    };
    verify();
    window.addEventListener("pageshow", verify);
    return () => window.removeEventListener("pageshow", verify);
  }, []);

  useEffect(() => {
    if (lockSeconds <= 0) return;
    const id = setInterval(() => setLockSeconds((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(id);
  }, [lockSeconds]);

  const updateTenant = async (patch: Partial<TenantConfig>) => {
    if (!snapshot) return;
    setSnapshot({ ...snapshot, tenant: { ...snapshot.tenant, ...patch } });
    await fetch("/api/workspace/tenant", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
  };

  const todayKey = useMemo(() => {
    if (!snapshot) return new Date().toISOString().slice(0, 10);
    return getLocalDateAndMinutes(new Date().toISOString(), snapshot.tenant.timezone).dateKey;
  }, [snapshot]);

  if (!snapshot) {
    return <WorkspaceSkeleton />;
  }

  const trialDays = getTrialDaysRemaining(snapshot.subscription);
  const unreadAlerts = snapshot.alerts.filter((a) => !a.reviewedAt).length;
  const staffList = snapshot.employees.filter((e) => e.role === "employee" && e.isActive);
  const filteredStaff =
    branchFilter === "all" ? staffList : staffList.filter((s) => s.branchId === branchFilter);

  // Live KPI computation
  const todayRecords = snapshot.attendance.filter((a) => a.workDate === todayKey);
  const clockedInCount = filteredStaff.filter((s) =>
    todayRecords.some((r) => r.userId === s.id && !r.clockOutAt)
  ).length;
  const lateTodayCount = filteredStaff.filter((s) =>
    todayRecords.some((r) => r.userId === s.id && r.status === "late")
  ).length;
  const offDutyCount = filteredStaff.filter(
    (s) => resolveShiftForDate(s, todayKey, snapshot.tenant).isOff
  ).length;
  const notYetInCount = Math.max(
    0,
    filteredStaff.length -
      offDutyCount -
      filteredStaff.filter((s) => todayRecords.some((r) => r.userId === s.id)).length
  );

  const handleExecPinSubmit = async (pin: string) => {
    if (pinState.lockedUntilMs && Date.now() < pinState.lockedUntilMs) {
      const secs = Math.ceil((pinState.lockedUntilMs - Date.now()) / 1000);
      setLockSeconds(secs);
      setPinError(isAr ? `تم القفل لمدة ${secs} ثانية` : `Locked for ${secs}s`);
      return;
    }

    const admins = snapshot.employees.filter((e) => e.role === "owner" || e.role === "hr_manager");
    let matched = false;
    for (const adm of admins) {
      const r = await fetch("/api/staff/verify-pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: adm.id, pin }),
      });
      if (r.ok) {
        matched = true;
        break;
      }
    }

    if (!matched) {
      const res = evaluatePinAttempt(pinState, "wrong", "expected", Date.now());
      setPinState(res.nextState);
      setLockSeconds(res.remainingLockSeconds);
      setPinError(
        res.locked
          ? isAr
            ? `تم القفل لمدة ${res.remainingLockSeconds} ثانية`
            : `Locked for ${res.remainingLockSeconds}s`
          : isAr
            ? "رمز الإدارة غير صحيح"
            : "Incorrect Executive PIN"
      );
      return;
    }

    setPinState({ failedAttempts: 0, lockedUntilMs: null });
    setLockSeconds(0);
    setPinError(null);
    setExecPinUnlocked(true);
    setPinModalOpen(false);
  };

  const handleLogout = async () => {
    if (!isDemo) {
      try {
        window.localStorage.setItem("dawamin_has_company", "1");
      } catch {
        // ignore
      }
    }
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.replace("/login");
  };

  const handleMarkReviewed = async (alertId: string) => {
    // Optimistic UI: mark reviewed instantly, roll back if the server refuses.
    const prev = snapshot;
    if (prev) {
      setSnapshot({
        ...prev,
        alerts: prev.alerts.map((a) =>
          a.id === alertId ? { ...a, reviewedAt: new Date().toISOString() } : a
        ),
      });
    }
    try {
      const res = await fetch("/api/alerts/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ alertId }),
      });
      if (!res.ok) throw new Error("review failed");
      await loadData();
    } catch {
      if (prev) setSnapshot(prev);
      showToast(isAr ? "تعذّر تحديث التنبيه" : "Could not update alert");
    }
  };

  const handleResetDevice = async (userId: string) => {
    await fetch("/api/workspace/employees", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId }),
    });
    await loadData();
    showToast(isAr ? "تمت إعادة تعيين الجهاز" : "Device binding reset");
  };

  const handleApproveLeave = async (leaveId: string, status: "approved" | "rejected") => {
    // Optimistic UI: reflect the decision instantly, roll back on failure.
    const prev = snapshot;
    if (prev) {
      setSnapshot({
        ...prev,
        leaves: prev.leaves.map((l) => (l.id === leaveId ? { ...l, status } : l)),
      });
    }
    try {
      const res = await fetch("/api/leaves", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leaveId, status }),
      });
      if (!res.ok) throw new Error("leave update failed");
      await loadData();
    } catch {
      if (prev) setSnapshot(prev);
      showToast(isAr ? "تعذّر تحديث طلب الإجازة" : "Could not update leave request");
    }
  };

  const handleApproveSwap = async (swapId: string, status: "approved" | "rejected") => {
    const prev = snapshot;
    if (prev) {
      setSnapshot({
        ...prev,
        shiftSwaps: prev.shiftSwaps.map((s) => (s.id === swapId ? { ...s, status } : s)),
      });
    }
    try {
      const res = await fetch("/api/shift-swaps", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ swapId, status }),
      });
      if (!res.ok) throw new Error("swap update failed");
      await loadData();
      showToast(isAr ? "تم تحديث طلب تبديل المناوبة" : "Shift swap updated");
    } catch {
      if (prev) setSnapshot(prev);
      showToast(isAr ? "تعذّر تحديث طلب التبديل" : "Could not update shift swap");
    }
  };

  const handleZKTecoImport = async () => {
    const res = await fetch("/api/attendance/zkteco", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ csvText: zkCsvText }),
    });
    const data = (await res.json()) as { ok?: boolean; importedCount?: number };
    await loadData();
    showToast(
      isAr
        ? `تم استيراد ${data.importedCount ?? 0} سجل من ZKTeco`
        : `Imported ${data.importedCount ?? 0} ZKTeco records`
    );
  };

  const handleCalculatePayroll = async () => {
    const res = await fetch("/api/payroll/calculate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ periodMonth: payrollMonth }),
    });
    const data = (await res.json()) as { ok?: boolean; error?: string };
    if (data.ok) {
      await loadData();
      showToast(isAr ? "تم احتساب مسير الرواتب" : "Payroll calculated");
    } else {
      showToast(data.error || "Payroll error");
    }
  };

  const handleFinalizePayroll = async (runId: string) => {
    const res = await fetch("/api/payroll/finalize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ runId }),
    });
    const data = await res.json().catch(() => ({}));
    await loadData();
    if (res.ok) {
      showToast(isAr ? "تم اعتماد الرواتب" : "Payroll finalized");
    } else {
      showToast(data.error || (isAr ? "تعذر اعتماد الرواتب" : "Could not finalize payroll"));
    }
  };

  const handleExportCsv = (type: "attendance" | "payroll" | "wps_bank") => {
    if (isDemo) {
      setDemoGateModalOpen(true);
      return;
    }
    let csv = "";
    if (type === "attendance") {
      csv = "Date,Employee,Status,LateMinutes,OvertimeMinutes,Source\n";
      for (const r of snapshot.attendance) {
        const emp = snapshot.employees.find((e) => e.id === r.userId);
        csv += [csvCell(r.workDate), csvCell(emp?.fullNameEn ?? r.userId), csvCell(r.status), csvCell(r.lateMinutes), csvCell(r.overtimeMinutes), csvCell(r.source)].join(",") + "\n";
      }
    } else if (type === "wps_bank") {
      const run = snapshot.payrollRuns.find((p) => p.periodMonth === payrollMonth);
      csv = "EmployeeName,CPR_or_ID,BaseSalary_BHD,Overtime_BHD,TotalDeductions_BHD,NetPay_BHD,Currency\n";
      for (const item of run?.items ?? []) {
        const emp = snapshot.employees.find((e) => e.id === item.userId);
        const totalDed = Number((item.lateDeductions + item.unpaidLeaveDeductions + item.manualDeductions).toFixed(3));
        csv += [csvCell(item.fullNameEn), csvCell(emp?.idNumber ?? ""), item.baseSalary.toFixed(3), item.overtimePay.toFixed(3), totalDed.toFixed(3), item.netPay.toFixed(3), "BHD"].join(",") + "\n";
      }
    } else {
      const run = snapshot.payrollRuns.find((p) => p.periodMonth === payrollMonth);
      csv = "Employee,BaseSalary,OvertimePay,LateDeductions,UnpaidLeaveDeductions,NetPay\n";
      for (const item of run?.items ?? []) {
        csv += [csvCell(item.fullNameEn), csvCell(item.baseSalary), csvCell(item.overtimePay), csvCell(item.lateDeductions), csvCell(item.unpaidLeaveDeductions), csvCell(item.netPay)].join(",") + "\n";
      }
    }
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `dawamin-${type}-${payrollMonth}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleUpgradePlan = async (tier: SubscriptionTier) => {
    const res = await fetch("/api/billing/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        organizationId: snapshot.tenant.id,
        tier,
        seatCount: Math.max(10, staffList.length),
        billingCycle,
      }),
    });
    const data = (await res.json()) as { ok?: boolean; subscription?: WorkspaceSnapshot["subscription"]; invoiceId?: string };
    if (!data.ok) {
      showToast(isAr ? "الفوترة غير مفعّلة بعد" : "Billing is not enabled yet");
    }
    if (data.ok && data.subscription) {
      await loadData();
      showToast(
        isAr ? `تمت الترقية بنجاح (${data.invoiceId})` : `Upgraded to ${tier} (${data.invoiceId})`
      );
    }
  };

  const activeRun = snapshot.payrollRuns.find((p) => p.periodMonth === payrollMonth);
  const qrBranch = snapshot.branches.find((b) => b.id === qrBranchId);

  const navItems: Array<{ id: AdminTab; label: string; icon: typeof Activity; badge?: number }> = [
    { id: "live", label: t.nav.live, icon: Activity },
    { id: "alerts", label: t.nav.alerts, icon: Bell, badge: unreadAlerts },
    { id: "roster", label: t.nav.roster, icon: CalendarClock },
    { id: "payroll", label: t.nav.payroll, icon: FileSpreadsheet },
    { id: "manage", label: t.nav.manage, icon: Settings },
  ];

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-[#F8FAFC] pb-20 md:pb-0">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:border-e md:border-slate-200 md:bg-white md:p-4 no-print">
        <div className="flex items-center gap-3 pb-4 border-b border-slate-200">
          <BrandLogoBadge
            logoUrl={snapshot.tenant.logoUrl}
            companyName={isAr ? snapshot.tenant.nameAr : snapshot.tenant.nameEn}
            size="md"
          />
          <div className="min-w-0">
            <div className="truncate text-sm font-bold text-slate-900">
              {isAr ? snapshot.tenant.nameAr : snapshot.tenant.nameEn}
            </div>
            <div className="text-[11px] text-slate-500">{t.brandName}</div>
          </div>
        </div>

        <nav className="mt-4 flex-1 space-y-1">
          {navItems.map((item, i) => {
            const locked = isTabLockedInDemo(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectTab(item.id)}
                style={{ "--stagger-i": i } as React.CSSProperties}
                className={`stagger-item press-squash w-full flex items-center justify-between rounded-xl px-3 py-2.5 text-xs font-semibold transition ${
                  locked
                    ? "text-slate-400 bg-slate-50/60 opacity-60 hover:opacity-80"
                    : activeTab === item.id
                      ? "bg-slate-900 text-white"
                      : "text-slate-700 hover:bg-slate-100"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <item.icon className="h-4 w-4 shrink-0" />
                  {item.label}
                </span>
                {locked ? (
                  <Lock className="h-3.5 w-3.5 text-slate-400" />
                ) : item.badge ? (
                  <span className="rounded-full bg-rose-500 px-2 py-0.5 text-[10px] font-bold text-white tabular-nums">
                    {item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        <div className="pt-4 border-t border-slate-200 space-y-2">
          <Link
            href="/app/staff"
            className="w-full flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            <Users className="h-3.5 w-3.5" />
            {t.common.switchRole}
          </Link>
          <button
            type="button"
            onClick={() => {
              setExecPinUnlocked(false);
              setPinModalOpen(true);
            }}
            className="w-full flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Lock className="h-3.5 w-3.5" />
            {isAr ? "قفل الإدارة" : "Lock Console"}
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 rounded-xl py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50"
          >
            <LogOut className="h-3.5 w-3.5" />
            {t.common.logout}
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 border-b border-slate-200 bg-white px-3 py-2.5 sm:px-6 no-print">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0 md:hidden">
              <BrandLogoBadge
                logoUrl={snapshot.tenant.logoUrl}
                companyName={isAr ? snapshot.tenant.nameAr : snapshot.tenant.nameEn}
                size="sm"
                priority
              />
              <span className="text-sm font-bold text-slate-900 truncate">
                {isAr ? snapshot.tenant.nameAr : snapshot.tenant.nameEn}
              </span>
            </div>
            <div className="hidden md:block text-sm font-bold text-slate-900">
              {navItems.find((n) => n.id === activeTab)?.label}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={isRefreshing}
                onClick={async () => {
                  setIsRefreshing(true);
                  const minDelay = new Promise((r) => setTimeout(r, 350));
                  await Promise.all([loadData(), minDelay]);
                  setIsRefreshing(false);
                }}
                className="rounded-xl border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-60"
                aria-label={isAr ? "تحديث البيانات" : "Refresh data"}
              >
                <RefreshCw className={`h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`} />
              </button>
              <div className="hidden sm:block">
                <ConnectivityBadge />
              </div>
              <LanguageToggle />
              <Link
                href="/app/staff"
                className="md:hidden rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700"
              >
                {t.nav.punch}
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="md:hidden rounded-xl border border-rose-200 bg-rose-50 p-1.5 text-rose-600"
                aria-label={t.common.logout}
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
        </header>

        {/* Banners */}
        {isDemo && (
          <div className="bg-sky-50 border-b border-sky-200 px-4 py-2 text-xs text-sky-900 flex flex-wrap items-center justify-center gap-2 no-print">
            <span>{t.demoBanner}</span>
            <button
              type="button"
              onClick={async () => {
                await fetch("/api/auth/logout", { method: "POST" });
                router.push("/signup?from=demo");
              }}
              className="underline font-bold"
            >
              {isAr ? "إنشاء حساب شركة" : "Create Company Account"}
            </button>
          </div>
        )}
        {trialDays > 0 && (
          <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 text-xs text-amber-900 flex flex-wrap items-center justify-center gap-2 no-print">
            <span className="tabular-nums font-semibold">
              {isAr
                ? `متبقي ${trialDays} أيام في التجربة المجانية`
                : `${trialDays} day(s) left in your Free Trial`}
            </span>
            <button
              type="button"
              onClick={() => setActiveTab("manage")}
              className="underline font-bold"
            >
              {isAr ? "ترقية الباقة" : "Upgrade Plan"}
            </button>
          </div>
        )}

        {toast && (
          <div className="mx-4 mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
            {toast}
          </div>
        )}

        {!execPinUnlocked ? (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
            <Lock className="h-10 w-10 text-slate-400 mb-3" />
            <h2 className="text-base font-bold text-slate-900">{t.admin.execPinTitle}</h2>
            <button
              type="button"
              onClick={() => setPinModalOpen(true)}
              className="mt-4 rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-semibold text-white"
            >
              {isAr ? "إدخال رمز الإدارة" : "Unlock Admin Console"}
            </button>
          </div>
        ) : (
          <main className="flex-1 p-4 sm:p-6 space-y-5 max-w-6xl w-full mx-auto">
            {/* TAB 1: LIVE OPERATIONS */}
            {activeTab === "live" && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setBranchFilter("all")}
                      className={`rounded-xl px-3 py-1.5 text-xs font-semibold border ${
                        branchFilter === "all"
                          ? "bg-slate-900 text-white border-slate-900"
                          : "bg-white text-slate-700 border-slate-200"
                      }`}
                    >
                      {isAr ? "كل الفروع" : "All Branches"}
                    </button>
                    {snapshot.branches.map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => setBranchFilter(b.id)}
                        className={`rounded-xl px-3 py-1.5 text-xs font-semibold border ${
                          branchFilter === b.id
                            ? "bg-slate-900 text-white border-slate-900"
                            : "bg-white text-slate-700 border-slate-200"
                        }`}
                      >
                        {isAr ? b.nameAr : b.nameEn}
                      </button>
                    ))}
                  </div>
                  {!isDemo && (
                    <button
                      type="button"
                      onClick={() => handleExportCsv("attendance")}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      {t.admin.exportCsv}
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <button
                    type="button"
                    onClick={() => setLiveStatusFilter(liveStatusFilter === "clocked_in" ? "all" : "clocked_in")}
                    className={`rounded-2xl border bg-white p-4 text-start transition ${
                      liveStatusFilter === "clocked_in" ? "border-emerald-500 ring-2 ring-emerald-500/20" : "border-slate-200 hover:border-slate-300"
                    }`}
                  >
                    <div className="text-xs text-slate-500">{t.admin.clockedIn}</div>
                    <div className="mt-1 text-2xl font-bold text-emerald-600 tabular-nums">
                      {clockedInCount}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setLiveStatusFilter(liveStatusFilter === "late" ? "all" : "late")}
                    className={`rounded-2xl border bg-white p-4 text-start transition ${
                      liveStatusFilter === "late" ? "border-amber-500 ring-2 ring-amber-500/20" : "border-slate-200 hover:border-slate-300"
                    }`}
                  >
                    <div className="text-xs text-slate-500">{t.admin.lateToday}</div>
                    <div className="mt-1 text-2xl font-bold text-amber-600 tabular-nums">
                      {lateTodayCount}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setLiveStatusFilter(liveStatusFilter === "not_in" ? "all" : "not_in")}
                    className={`rounded-2xl border bg-white p-4 text-start transition ${
                      liveStatusFilter === "not_in" ? "border-slate-900 ring-2 ring-slate-900/15" : "border-slate-200 hover:border-slate-300"
                    }`}
                  >
                    <div className="text-xs text-slate-500">{t.admin.notYetIn}</div>
                    <div className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
                      {notYetInCount}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setLiveStatusFilter(liveStatusFilter === "off_duty" ? "all" : "off_duty")}
                    className={`rounded-2xl border bg-white p-4 text-start transition ${
                      liveStatusFilter === "off_duty" ? "border-slate-500 ring-2 ring-slate-500/15" : "border-slate-200 hover:border-slate-300"
                    }`}
                  >
                    <div className="text-xs text-slate-500">{t.admin.offDuty}</div>
                    <div className="mt-1 text-2xl font-bold text-slate-500 tabular-nums">
                      {offDutyCount}
                    </div>
                  </button>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <h3 className="text-sm font-bold text-slate-900">{t.admin.liveFeed}</h3>
                    <div className="flex items-center gap-2">
                      {liveStatusFilter !== "all" && (
                        <button
                          type="button"
                          onClick={() => setLiveStatusFilter("all")}
                          className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-200"
                        >
                          {isAr ? "إظهار الكل" : "Clear filter"}
                        </button>
                      )}
                      <input
                        type="search"
                        value={liveSearch}
                        onChange={(e) => setLiveSearch(e.target.value)}
                        placeholder={isAr ? "بحث عن موظف..." : "Search staff..."}
                        className="w-40 sm:w-52 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs"
                      />
                    </div>
                  </div>
                  {(liveStatusFilter === "not_in" || liveStatusFilter === "off_duty") ? (
                    <div className="space-y-2.5">
                      {filteredStaff
                        .filter((s) => {
                          const name = `${s.fullNameAr} ${s.fullNameEn}`.toLowerCase();
                          if (liveSearch.trim() && !name.includes(liveSearch.trim().toLowerCase())) return false;
                          const isOff = resolveShiftForDate(s, todayKey, snapshot.tenant).isOff;
                          if (liveStatusFilter === "off_duty") return isOff;
                          return !isOff && !todayRecords.some((r) => r.userId === s.id);
                        })
                        .map((s) => {
                          const br = snapshot.branches.find((b) => b.id === s.branchId);
                          return (
                            <div
                              key={s.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-[#F8FAFC] p-3 text-xs"
                            >
                              <div>
                                <div className="font-bold text-slate-900">{isAr ? s.fullNameAr : s.fullNameEn}</div>
                                <div className="text-slate-500">{br ? (isAr ? br.nameAr : br.nameEn) : ""}</div>
                              </div>
                              {liveStatusFilter === "not_in" && (
                                <a
                                  href={`https://wa.me/?text=${encodeURIComponent(
                                    isAr
                                      ? `مرحباً ${s.fullNameAr}، تذكير بتسجيل الحضور في دوامين.`
                                      : `Hi ${s.fullNameEn}, friendly reminder to clock in on Dawamin.`
                                  )}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white"
                                >
                                  <MessageSquare className="h-3 w-3" />
                                  {isAr ? "تذكير" : "Remind"}
                                </a>
                              )}
                            </div>
                          );
                        })}
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {snapshot.attendance.length === 0 && (
                        <div className="rounded-xl border border-dashed border-slate-300 bg-[#F8FAFC] p-4 text-center">
                          <p className="text-xs text-slate-500">{isAr ? "لا توجد سجلات حضور بعد. أضف موظفين ليبدأوا تسجيل الحضور." : "No attendance records yet. Add staff so they can start clocking in."}</p>
                          <button type="button" onClick={() => setActiveTab("roster")} className="mt-2 inline-flex min-h-[40px] items-center rounded-lg bg-slate-900 px-3 py-1.5 text-[11px] font-semibold text-white">{isAr ? "إضافة موظفين" : "Add staff"}</button>
                        </div>
                      )}
                      {snapshot.attendance
                        .filter((rec) => {
                          if (branchFilter !== "all" && rec.branchId !== branchFilter) return false;
                          const emp = snapshot.employees.find((e) => e.id === rec.userId);
                          if (liveSearch.trim()) {
                            const name = `${emp?.fullNameAr ?? ""} ${emp?.fullNameEn ?? ""}`.toLowerCase();
                            if (!name.includes(liveSearch.trim().toLowerCase())) return false;
                          }
                          if (liveStatusFilter === "clocked_in") return rec.workDate === todayKey && !rec.clockOutAt;
                          if (liveStatusFilter === "late") return rec.workDate === todayKey && rec.status === "late";
                          return true;
                        })
                        .slice(0, 12)
                        .map((rec) => {
                      const emp = snapshot.employees.find((e) => e.id === rec.userId);
                      const br = snapshot.branches.find((b) => b.id === rec.branchId);
                      return (
                        <div
                          key={rec.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-[#F8FAFC] p-3 text-xs"
                        >
                          <div>
                            <div className="font-bold text-slate-900">
                              {emp ? (isAr ? emp.fullNameAr : emp.fullNameEn) : rec.userId}
                            </div>
                            <div className="text-slate-500 tabular-nums">
                              {br ? (isAr ? br.nameAr : br.nameEn) : ""} • {rec.workDate} •{" "}
                              {new Date(rec.clockInAt).toLocaleTimeString([], {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                              {rec.distanceMeters !== undefined ? ` • ${rec.distanceMeters}m` : ""}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            {rec.adjustedBy && (
                              <span className="text-[11px] text-slate-500">
                                {isAr ? `عدّله ${rec.adjustedBy}` : `Adjusted by ${rec.adjustedBy}`}
                              </span>
                            )}
                            <StatusPill
                              status={rec.status}
                              extra={rec.lateMinutes > 0 ? `+${rec.lateMinutes}m` : undefined}
                            />
                            <button
                              type="button"
                              onClick={() => setEditingAttendance(rec)}
                              className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100"
                              aria-label={isAr ? "تعديل السجل" : "Edit record"}
                            >
                              <Pencil className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                    </div>
                  )}
                </div>
              </>
            )}

            {/* TAB 2: ALERTS & APPROVALS */}
            {activeTab === "alerts" && (
              <div className="space-y-5">
                <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
                  <h3 className="text-sm font-bold text-slate-900">{t.admin.escalations}</h3>
                  {snapshot.alerts.length === 0 && (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-[#F8FAFC] p-4 text-center">
                    <p className="text-xs text-slate-500">{isAr ? "لا توجد تنبيهات حالياً. كل شيء على ما يرام." : "No alerts right now. Everything looks fine."}</p>
                    <button type="button" onClick={() => void loadData()} className="mt-2 inline-flex min-h-[40px] items-center rounded-lg bg-slate-900 px-3 py-1.5 text-[11px] font-semibold text-white">{isAr ? "تحديث" : "Refresh"}</button>
                  </div>
                  )}
                  {snapshot.alerts.map((al) => {
                    const emp = snapshot.employees.find((e) => e.id === al.userId);
                    const msg = isAr ? al.messageAr : al.messageEn;
                    return (
                      <div
                        key={al.id}
                        className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="flex items-start gap-2.5">
                          {al.type === "DEVICE_MISMATCH" ? (
                            <ShieldAlert className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
                          ) : (
                            <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                          )}
                          <div>
                            <div className="text-xs font-bold text-slate-900">{msg}</div>
                            <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                              {al.workDate}
                              {al.reviewedBy
                                ? ` • ${isAr ? "راجعه" : "Reviewed by"} ${al.reviewedBy}`
                                : ""}
                            </div>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {emp && (
                            <>
                              <a
                                href={`https://wa.me/?text=${encodeURIComponent(msg)}`}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-700"
                              >
                                <MessageSquare className="h-3 w-3" />
                                WhatsApp
                              </a>
                              <a
                                href={`mailto:${emp.email}?subject=Dawamin%20Alert&body=${encodeURIComponent(msg)}`}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700"
                              >
                                <Mail className="h-3 w-3" />
                                Email
                              </a>
                            </>
                          )}
                          {!al.reviewedAt && (
                            <button
                              type="button"
                              onClick={() => handleMarkReviewed(al.id)}
                              className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-[11px] font-semibold text-white"
                            >
                              <Check className="h-3 w-3" />
                              {t.admin.markReviewed}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Leaves Approval */}
                <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
                  <h3 className="text-sm font-bold text-slate-900">
                    {isAr ? "طلبات الإجازات" : "Leave Requests"}
                  </h3>
                  {snapshot.leaves.length === 0 && (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-[#F8FAFC] p-4 text-center">
                    <p className="text-xs text-slate-500">{isAr ? "لا توجد طلبات إجازة بعد. ستظهر طلبات الموظفين هنا للموافقة عليها." : "No leave requests yet. Staff requests will appear here for approval."}</p>
                    <button type="button" onClick={() => void loadData()} className="mt-2 inline-flex min-h-[40px] items-center rounded-lg bg-slate-900 px-3 py-1.5 text-[11px] font-semibold text-white">{isAr ? "تحديث" : "Refresh"}</button>
                  </div>
                  )}
                  {snapshot.leaves.map((lv) => {
                    const emp = snapshot.employees.find((e) => e.id === lv.userId);
                    return (
                      <div
                        key={lv.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-[#F8FAFC] p-3 text-xs"
                      >
                        <div>
                          <div className="font-bold text-slate-900">
                            {emp ? (isAr ? emp.fullNameAr : emp.fullNameEn) : lv.userId} ({lv.leaveType})
                          </div>
                          <div className="text-slate-500 tabular-nums">
                            {lv.startDate} → {lv.endDate} ({lv.daysCount}d) • {lv.reason}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <StatusPill status={lv.status} />
                          {lv.status === "pending" && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleApproveLeave(lv.id, "approved")}
                                className="rounded-lg bg-emerald-600 px-2.5 py-1 text-white font-semibold"
                              >
                                {isAr ? "موافقة" : "Approve"}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleApproveLeave(lv.id, "rejected")}
                                className="rounded-lg bg-rose-600 px-2.5 py-1 text-white font-semibold"
                              >
                                {isAr ? "رفض" : "Reject"}
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Shift Swap Requests */}
                <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
                  <h3 className="text-sm font-bold text-slate-900">
                    {isAr ? "طلبات تبديل المناوبات" : "Shift Swap Requests"}
                  </h3>
                  {snapshot.shiftSwaps.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-[#F8FAFC] p-4 text-center">
                    <p className="text-xs text-slate-500">{isAr ? "لا توجد طلبات تبديل حالياً." : "No shift swap requests yet."}</p>
                    <button type="button" onClick={() => void loadData()} className="mt-2 inline-flex min-h-[40px] items-center rounded-lg bg-slate-900 px-3 py-1.5 text-[11px] font-semibold text-white">{isAr ? "تحديث" : "Refresh"}</button>
                  </div>
                  ) : (
                    snapshot.shiftSwaps.map((sw) => {
                      const reqEmp = snapshot.employees.find((e) => e.id === sw.requesterId);
                      const tgtEmp = snapshot.employees.find((e) => e.id === sw.targetUserId);
                      return (
                        <div
                          key={sw.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-[#F8FAFC] p-3 text-xs"
                        >
                          <div>
                            <div className="font-bold text-slate-900">
                              {reqEmp ? (isAr ? reqEmp.fullNameAr : reqEmp.fullNameEn) : sw.requesterId}
                              {" ↔ "}
                              {tgtEmp ? (isAr ? tgtEmp.fullNameAr : tgtEmp.fullNameEn) : sw.targetUserId}
                            </div>
                            <div className="text-slate-500 tabular-nums">
                              {sw.shiftDate} • {sw.reason}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <StatusPill status={sw.status} />
                            {sw.status === "pending" && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleApproveSwap(sw.id, "approved")}
                                  className="rounded-lg bg-emerald-600 px-2.5 py-1 text-white font-semibold"
                                >
                                  {isAr ? "موافقة" : "Approve"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleApproveSwap(sw.id, "rejected")}
                                  className="rounded-lg bg-rose-600 px-2.5 py-1 text-white font-semibold"
                                >
                                  {isAr ? "رفض" : "Reject"}
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Document & ID Expiry Watchlist */}
                {(() => {
                  const nowMs = Date.now();
                  const expiringDocs: { emp: EmployeeProfile; docLabel: string; date: string; daysLeft: number }[] = [];
                  for (const emp of staffList) {
                    const checks: { label: string; date?: string }[] = [
                      { label: isAr ? "البطاقة السكانية / الهوية" : "National ID / CPR", date: emp.idExpiryDate },
                      { label: isAr ? "جواز السفر" : "Passport", date: emp.passportExpiryDate },
                      { label: isAr ? "عقد العمل" : "Employment Contract", date: emp.contractExpiryDate },
                    ];
                    for (const c of checks) {
                      if (!c.date) continue;
                      const diffDays = Math.ceil((Date.parse(c.date) - nowMs) / 86_400_000);
                      if (diffDays <= 30) {
                        expiringDocs.push({ emp, docLabel: c.label, date: c.date, daysLeft: diffDays });
                      }
                    }
                  }
                  return (
                    <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
                      <h3 className="text-sm font-bold text-slate-900">
                        {isAr ? "تنبيهات انتهاء الوثائق (خلال ٣٠ يوماً)" : "Document & ID Expiry Watchlist (≤ 30 Days)"}
                      </h3>
                      {expiringDocs.length === 0 ? (
                        <p className="text-xs text-slate-500">
                          {isAr ? "جميع وثائق الموظفين سارية المفعول." : "All employee documents are valid for 30+ days."}
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {expiringDocs.map((d, idx) => (
                            <div
                              key={`${d.emp.id}-${d.docLabel}-${idx}`}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs"
                            >
                              <div>
                                <div className="font-bold text-slate-900">
                                  {isAr ? d.emp.fullNameAr : d.emp.fullNameEn} — {d.docLabel}
                                </div>
                                <div className="text-slate-600 tabular-nums">
                                  {isAr ? "تاريخ الانتهاء:" : "Expires:"} {d.date}
                                </div>
                              </div>
                              <span
                                className={`rounded-full px-2.5 py-1 text-[11px] font-bold tabular-nums ${
                                  d.daysLeft <= 7 ? "bg-rose-100 text-rose-800" : "bg-amber-100 text-amber-800"
                                }`}
                              >
                                {d.daysLeft <= 0
                                  ? isAr ? "منتهي" : "Expired"
                                  : isAr ? `متبقي ${d.daysLeft} يوم` : `${d.daysLeft}d left`}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            )}

            {/* TAB 3: ROSTER & SHIFT BUILDER */}
            {activeTab === "roster" && (
              <div className="space-y-5">
                <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-900">
                      {isAr ? "الفروع وملصقات QR" : "Branches & Printable QR Posters"}
                    </h3>
                    <button
                      type="button"
                      onClick={() => updateTenant({ rotationFlipped: !snapshot.tenant.rotationFlipped })}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      {isAr ? "عكس دورة المناوبة المتناوبة" : "Flip Alternating Cycle"}
                    </button>
                  </div>

                  {snapshot.branches.some((b) => b.locationSet === false) && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs text-amber-900">
                      <span className="inline-flex items-center gap-1.5 font-semibold">
                        <MapPin className="h-4 w-4" />
                        {isAr
                          ? "لم يتم تعيين موقع مكان العمل بعد — النطاق الجغرافي غير مفعّل حتى تعيينه."
                          : "Workplace location not set yet — geofence stays off until you set it."}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const unset = snapshot.branches.find((b) => b.locationSet === false);
                          if (unset) { setBranchLocInput(""); setEditingBranch(unset); }
                        }}
                        className="rounded-lg bg-amber-900 px-3 py-1.5 font-semibold text-white"
                      >
                        {isAr ? "تعيين الموقع" : "Set location"}
                      </button>
                    </div>
                  )}
                  <div className="grid gap-3 sm:grid-cols-3">
                    {snapshot.branches.map((b) => (
                      <div key={b.id} className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="font-bold text-xs text-slate-900">
                            {isAr ? b.nameAr : b.nameEn}
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setEditingBranch(b)}
                              className="rounded-lg border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-100"
                              aria-label={isAr ? "تعديل الفرع" : "Edit branch"}
                            >
                              <Pencil className="h-3 w-3" />
                            </button>
                            {snapshot.branches.length > 1 && (
                              <HoldToConfirmButton
                                onConfirm={async () => {
                                  await fetch("/api/workspace/branches", {
                                    method: "DELETE",
                                    headers: { "Content-Type": "application/json" },
                                    body: JSON.stringify({ branchId: b.id }),
                                  });
                                  await loadData();
                                  showToast(isAr ? "تم حذف الفرع" : "Branch removed");
                                }}
                                className="rounded-lg border border-rose-200 bg-rose-50 p-1 text-rose-600 hover:bg-rose-100"
                                ariaLabel={isAr ? "اضغط مطولاً لحذف الفرع" : "Hold to delete branch"}
                              >
                                <Trash2 className="h-3 w-3" />
                              </HoldToConfirmButton>
                            )}
                          </div>
                        </div>
                        {b.locationSet === false ? (
                          <div className="text-[11px] font-semibold text-amber-700">
                            {isAr ? "الموقع غير معيّن — النطاق غير مفعّل" : "Location not set — geofence off"}
                          </div>
                        ) : (
                          <div className="text-[11px] text-slate-500 tabular-nums" dir="ltr">
                            Geofence: {b.geofenceRadiusMeters}m · {b.latitude.toFixed(5)}, {b.longitude.toFixed(5)}{" "}
                            <a
                              href={`https://www.google.com/maps?q=${b.latitude},${b.longitude}`}
                              target="_blank" rel="noreferrer"
                              className="font-semibold text-slate-700 underline"
                            >
                              {isAr ? "فتح في الخرائط" : "Open in Maps"}
                            </a>
                          </div>
                        )}
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setQrBranchId(b.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-white border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700"
                          >
                            <QrCode className="h-3.5 w-3.5" />
                            {t.admin.printQr}
                          </button>
                          <Link
                            href={`/kiosk?branch=${encodeURIComponent(b.id)}`}
                            className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-slate-800"
                          >
                            <Smartphone className="h-3.5 w-3.5 text-sky-400" />
                            {isAr ? "وضع الكشك" : "Kiosk Mode"}
                          </Link>
                        </div>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setBranchLocInput("");
                      setEditingBranch({
                        id: "",
                        organizationId: snapshot.tenant.id,
                        nameAr: "",
                        nameEn: "",
                        latitude: 0,
                        longitude: 0,
                        geofenceRadiusMeters: 200,
                        locationSet: false,
                        qrToken: "",
                      });
                    }}
                    className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white min-h-[40px]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {isAr ? "إضافة فرع — كل التفاصيل" : "Add Branch — all details"}
                  </button>
                </div>

                {/* Staff Roster & Device Reset */}
                <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
                  <h3 className="text-sm font-bold text-slate-900">
                    {isAr ? "فريق العمل وقفل الأجهزة" : "Staff Roster & Device Binding"}
                  </h3>
                  <div className="space-y-2.5">
                    {staffList.length === 0 && (
                      <div className="rounded-xl border border-dashed border-slate-300 bg-[#F8FAFC] p-4 text-center">
                        <p className="text-xs text-slate-500">{isAr ? "لا يوجد موظفون بعد. أضف أول موظف لبدء تتبّع الحضور." : "No staff yet. Add your first employee to start tracking attendance."}</p>
                        <button type="button" onClick={() => setStaffForm({ mode: "add", initial: { id: `emp_${Date.now()}`, organizationId: snapshot.tenant.id, branchId: snapshot.branches[0]?.id ?? "", fullNameAr: "", fullNameEn: "", email: "", role: "employee", pinCode: "", baseSalary: 0, overtimeMultiplier: 1.5, lateDeductionPerMinute: 0.1, annualLeaveBalance: 21, sickLeaveBalance: 14, weeklySchedule: defaultWeeklySchedule(), isActive: true } })} className="mt-2 inline-flex min-h-[40px] items-center rounded-lg bg-slate-900 px-3 py-1.5 text-[11px] font-semibold text-white">{isAr ? "إضافة موظف" : "Add staff"}</button>
                      </div>
                    )}
                    {staffList.map((emp, i) => {
                      const empBranch = snapshot.branches.find((b) => b.id === emp.branchId);
                      return (
                        <div
                          key={emp.id}
                          style={{ "--stagger-i": Math.min(i, 8) } as React.CSSProperties}
                          className="stagger-item flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-[#F8FAFC] p-3 text-xs"
                        >
                          <div>
                            <div className="flex flex-wrap items-center gap-2 font-bold text-slate-900">
                              <span>{isAr ? emp.fullNameAr : emp.fullNameEn}</span>
                              {(emp.workMode === "outdoor" || emp.workMode === "other") && (
                                <span className="rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-800">
                                  {emp.workMode === "outdoor"
                                    ? isAr ? "ميداني (GPS)" : "Outdoor (Field)"
                                    : emp.positionTitle || (isAr ? "أخرى" : "Other")}
                                </span>
                              )}
                            </div>
                            <div className="text-slate-500 tabular-nums">
                              {empBranch ? (isAr ? empBranch.nameAr : empBranch.nameEn) : ""} • PIN: •••• •{" "}
                              {emp.baseSalary} BD •{" "}
                              {emp.boundDeviceId ? `Device: ${emp.boundDeviceId}` : isAr ? "غير مربوط" : "Unbound"}
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setStaffForm({ mode: "edit", initial: emp })}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                            >
                              <Pencil className="h-3 w-3" />
                              {isAr ? "تعديل" : "Edit"}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const link = `${window.location.origin}/app/staff?invite=${emp.id}`;
                                navigator.clipboard?.writeText(link);
                                showToast(isAr ? "تم نسخ رابط الدعوة" : "Magic invite link copied");
                              }}
                              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700"
                            >
                              {isAr ? "نسخ رابط الدعوة" : "Invite Link"}
                            </button>
                            {emp.boundDeviceId && (
                              <button
                                type="button"
                                onClick={() => handleResetDevice(emp.id)}
                                className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800"
                              >
                                <Smartphone className="h-3 w-3" />
                                {t.admin.resetDevice}
                              </button>
                            )}
                            <HoldToConfirmButton
                              onConfirm={async () => {
                                await fetch("/api/workspace/employees", {
                                  method: "DELETE",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({ id: emp.id }),
                                });
                                await loadData();
                                showToast(isAr ? "تمت أرشفة الموظف" : "Staff member archived");
                              }}
                              className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100"
                              ariaLabel={isAr ? "اضغط مطولاً لأرشفة الموظف" : "Hold to archive staff"}
                            >
                              <Trash2 className="h-3 w-3" />
                            </HoldToConfirmButton>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setStaffForm({
                        mode: "add",
                        initial: {
                          id: `emp_${Date.now()}`,
                          organizationId: snapshot.tenant.id,
                          branchId: snapshot.branches[0]?.id ?? "",
                          fullNameAr: "",
                          fullNameEn: "",
                          email: "",
                          role: "employee",
                          pinCode: "",
                          baseSalary: 0,
                          overtimeMultiplier: 1.5,
                          lateDeductionPerMinute: 0.1,
                          annualLeaveBalance: 21,
                          sickLeaveBalance: 14,
                          weeklySchedule: defaultWeeklySchedule(),
                          isActive: true,
                        },
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white min-h-[40px]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {isAr ? "إضافة موظف — كل التفاصيل" : "Add Staff — all details"}
                  </button>
                </div>
              </div>
            )}

            {/* TAB 4: PAYROLL & ZKTECO */}
            {activeTab === "payroll" && (
              <div className="space-y-5">
                <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <input
                        type="month"
                        value={payrollMonth}
                        onChange={(e) => { payrollMonthTouched.current = true; setPayrollMonth(e.target.value); }}
                        className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={handleCalculatePayroll}
                        className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                      >
                        {t.admin.calculatePayroll}
                      </button>
                    </div>
                    {activeRun && (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleExportCsv("payroll")}
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
                        >
                          <Download className="h-3.5 w-3.5" />
                          {t.admin.exportCsv}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleExportCsv("wps_bank")}
                          className="inline-flex items-center gap-1 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-semibold text-sky-800 hover:bg-sky-100"
                        >
                          <FileSpreadsheet className="h-3.5 w-3.5" />
                          {isAr ? "تصدير ملف البنك (WPS)" : "WPS / Bank CSV"}
                        </button>
                        {activeRun.status === "draft" && (
                          <button
                            type="button"
                            onClick={() => handleFinalizePayroll(activeRun.id)}
                            className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white"
                          >
                            {t.admin.finalizePayroll}
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {activeRun ? (
                    <div className="space-y-3">
                      <div className="grid grid-cols-3 gap-3 text-xs">
                        <div className="rounded-xl bg-[#F8FAFC] border border-slate-200 p-3">
                          <div className="text-slate-500">{isAr ? "إجمالي الرواتب" : "Total Gross"}</div>
                          <div className="font-bold text-slate-900 tabular-nums mt-1">
                            {activeRun.totalGross} BD
                          </div>
                        </div>
                        <div className="rounded-xl bg-[#F8FAFC] border border-slate-200 p-3">
                          <div className="text-slate-500">{isAr ? "الخصومات" : "Deductions"}</div>
                          <div className="font-bold text-rose-600 tabular-nums mt-1">
                            -{activeRun.totalDeductions} BD
                          </div>
                        </div>
                        <div className="rounded-xl bg-[#F8FAFC] border border-slate-200 p-3">
                          <div className="text-slate-500">{isAr ? "الصافي" : "Net Payroll"}</div>
                          <div className="font-bold text-emerald-700 tabular-nums mt-1">
                            {activeRun.totalNet} BD
                          </div>
                        </div>
                      </div>

                      <div className="space-y-2">
                        {activeRun.items.map((item) => (
                          <div
                            key={item.userId}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-[#F8FAFC] p-3 text-xs"
                          >
                            <div>
                              <div className="font-bold text-slate-900">
                                {isAr ? item.fullNameAr : item.fullNameEn}
                              </div>
                              <div className="text-slate-500 tabular-nums">
                                Base: {item.baseSalary} • OT: +{item.overtimePay} • Ded: -
                                {item.lateDeductions + item.unpaidLeaveDeductions}
                              </div>
                            </div>
                            <div className="flex items-center gap-3">
                              <span className="font-bold text-slate-900 tabular-nums">{item.netPay} BD</span>
                              <button
                                type="button"
                                onClick={() => setPayslipItem(item)}
                                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-slate-700"
                              >
                                {t.admin.downloadPayslip}
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500">
                      {isAr
                        ? "اضغط «احتساب رواتب الشهر» لتوليد مسير الرواتب الآلي."
                        : "Click 'Calculate Monthly Payroll' to generate this month's run."}
                    </p>
                  )}
                </div>

                {/* ZKTeco CSV Importer */}
                <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Upload className="h-4 w-4 text-sky-600" />
                    {t.admin.zktecoImport}
                  </h3>
                  <textarea
                    rows={3}
                    value={zkCsvText}
                    onChange={(e) => setZkCsvText(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs font-mono"
                    dir="ltr"
                  />
                  <button
                    type="button"
                    onClick={handleZKTecoImport}
                    className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
                  >
                    {t.admin.zktecoImport}
                  </button>
                </div>
              </div>
            )}

            {/* TAB 5: MANAGE (SETTINGS, BILLING, INTEGRATIONS) */}
            {activeTab === "manage" && (
              <div className="space-y-5">
                <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Building2 className="h-4 w-4" />
                    {t.admin.companySettings}
                  </h3>

                  {/* Logo Upload */}
                  <div className="flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 bg-[#F8FAFC] p-3">
                    <BrandLogoBadge
                      logoUrl={snapshot.tenant.logoUrl}
                      companyName={isAr ? snapshot.tenant.nameAr : snapshot.tenant.nameEn}
                      size="lg"
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="cursor-pointer rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800">
                        {isAr ? "تغيير شعار الشركة" : "Upload Logo"}
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            e.target.value = "";
                            if (!file) return;
                            try {
                              const logoUrl = await compressImageFile(file, {
                                maxBytes: 300_000,
                                maxDimension: 512,
                                format: "auto",
                              });
                              await updateTenant({ logoUrl });
                              showToast(isAr ? "تم تحديث الشعار" : "Logo updated");
                            } catch {
                              showToast(isAr ? "تعذر معالجة الصورة، جرّب صورة أصغر" : "Could not process image, try a smaller one");
                            }
                          }}
                        />
                      </label>
                      {snapshot.tenant.logoUrl && (
                        <button
                          type="button"
                          onClick={() => void updateTenant({ logoUrl: undefined })}
                          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
                        >
                          {isAr ? "استعادة الشعار الافتراضي" : "Reset Logo"}
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        {isAr ? "اسم الشركة (عربي)" : "Company Name (Arabic)"}
                      </label>
                      <input
                        type="text"
                        value={snapshot.tenant.nameAr}
                        onChange={(e) => void updateTenant({ nameAr: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        {isAr ? "اسم الشركة (إنجليزي)" : "Company Name (English)"}
                      </label>
                      <input
                        type="text"
                        value={snapshot.tenant.nameEn}
                        onChange={(e) => void updateTenant({ nameEn: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                        dir="ltr"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        {isAr ? "المنطقة الزمنية" : "Timezone"}
                      </label>
                      <select
                        value={snapshot.tenant.timezone}
                        onChange={(e) => void updateTenant({ timezone: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                        dir="ltr"
                      >
                        <option value="Asia/Bahrain">Asia/Bahrain (UTC+3)</option>
                        <option value="Asia/Riyadh">Asia/Riyadh (UTC+3)</option>
                        <option value="Asia/Dubai">Asia/Dubai (UTC+4)</option>
                        <option value="Asia/Kuwait">Asia/Kuwait (UTC+3)</option>
                        <option value="UTC">UTC</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        {isAr ? "فترة السماح للتأخير (دقيقة)" : "Grace Period (min)"}
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={120}
                        value={snapshot.tenant.gracePeriodMinutes}
                        onChange={(e) =>
                          void updateTenant({ gracePeriodMinutes: Number(e.target.value) || 0 })
                        }
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs tabular-nums"
                        dir="ltr"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        {isAr ? "عتبة الإضافي (دقيقة)" : "Overtime Threshold (min)"}
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={120}
                        value={snapshot.tenant.overtimeThresholdMinutes}
                        onChange={(e) =>
                          void updateTenant({ overtimeThresholdMinutes: Number(e.target.value) || 0 })
                        }
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs tabular-nums"
                        dir="ltr"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        {isAr ? "عتبة إنذار التأخير المتتالي" : "Late Streak Threshold"}
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={10}
                        value={snapshot.tenant.lateStreakThreshold}
                        onChange={(e) =>
                          void updateTenant({ lateStreakThreshold: Number(e.target.value) || 2 })
                        }
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs tabular-nums"
                        dir="ltr"
                      />
                    </div>
                  </div>

                  {/* Admin Accounts & Executive PINs */}
                  <div className="pt-2 border-t border-slate-200 space-y-2">
                    <div className="text-xs font-bold text-slate-700">
                      {isAr ? "حسابات الإدارة ورموز PIN التنفيذية" : "Admin Accounts & Executive PINs"}
                    </div>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {snapshot.employees
                        .filter((e) => e.role === "owner" || e.role === "hr_manager")
                        .map((adm) => (
                          <div key={adm.id} className="flex items-center gap-2 rounded-xl border border-slate-200 bg-[#F8FAFC] p-2.5 text-xs">
                            <input
                              type="text"
                              value={isAr ? adm.fullNameAr : adm.fullNameEn}
                              onChange={async (e) => {
                                const updatedAdmin = isAr
                                  ? { ...adm, fullNameAr: e.target.value }
                                  : { ...adm, fullNameEn: e.target.value };
                                setSnapshot((prev) =>
                                  prev
                                    ? {
                                        ...prev,
                                        employees: prev.employees.map((x) =>
                                          x.id === adm.id ? updatedAdmin : x
                                        ),
                                      }
                                    : prev
                                );
                                await fetch("/api/workspace/employees", {
                                  method: "POST",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({ employee: updatedAdmin }),
                                });
                              }}
                              className="flex-1 min-w-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold"
                            />
                            <input
                              type="password"
                              inputMode="numeric"
                              autoComplete="off"
                              defaultValue=""
                              placeholder="••••••"
                              maxLength={6}
                              onBlur={async (e) => {
                                const nextPin = e.target.value.replace(/\D/g, "").slice(0, 6);
                                if (nextPin.length === 6) {
                                  await fetch("/api/workspace/employees", {
                                    method: "POST",
                                    headers: { "Content-Type": "application/json" },
                                    body: JSON.stringify({ employee: adm, newPlainPin: nextPin }),
                                  });
                                  await loadData();
                                  e.target.value = "";
                                  showToast(isAr ? "تم تحديث رمز PIN" : "PIN updated");
                                }
                              }}
                              className="w-20 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs tabular-nums text-center"
                              dir="ltr"
                              aria-label="Admin PIN"
                            />
                          </div>
                        ))}
                    </div>
                  </div>
                </div>

                {/* Billing */}
                <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <CreditCard className="h-4 w-4 text-emerald-600" />
                      {isAr ? "الاشتراك والفوترة" : "Subscription & Billing"} (
                      <span className="uppercase">{snapshot.subscription.tier}</span>)
                    </h3>
                    <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-0.5 text-xs">
                      <button
                        type="button"
                        onClick={() => setBillingCycle("monthly")}
                        className={`rounded-lg px-3 py-1 font-semibold ${
                          billingCycle === "monthly" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
                        }`}
                      >
                        {t.monthly}
                      </button>
                      <button
                        type="button"
                        onClick={() => setBillingCycle("yearly")}
                        className={`rounded-lg px-3 py-1 font-semibold ${
                          billingCycle === "yearly" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
                        }`}
                      >
                        {t.yearly}
                      </button>
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-3">
                    {(
                      [
                        {
                          tier: "starter" as const,
                          title:
                            billingCycle === "monthly"
                              ? isAr
                                ? "دوامين الأساسية — Core (9.9 د.ب/شهر)"
                                : "Dawamin Core (BD 9.9/mo)"
                              : isAr
                                ? "دوامين الأساسية — Core (108.8 د.ب/سنة)"
                                : "Dawamin Core (BD 108.8/yr — Save 10 BD)",
                          desc: isAr ? "حتى 10 موظفين وفرعين • GPS والمناوبات والإجازات" : "Up to 10 staff & 2 locations • GPS, Shifts, Leaves",
                        },
                        {
                          tier: "pro" as const,
                          title:
                            billingCycle === "monthly"
                              ? isAr
                                ? "دوامين للأعمال — Business (19.9 د.ب/شهر)"
                                : "Dawamin Business (BD 19.9/mo)"
                              : isAr
                                ? "دوامين للأعمال — Business (228.8 د.ب/سنة)"
                                : "Dawamin Business (BD 228.8/yr — Save 10 BD)",
                          desc: isAr ? "حتى 25 موظفاً و 5 فروع • الرواتب الآلية والسيلفي و API" : "Up to 25 staff & 5 locations • Payroll, Selfie, API",
                        },
                      ]
                    ).map((plan) => (
                      <div
                        key={plan.tier}
                        className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 flex flex-col justify-between gap-3"
                      >
                        <div>
                          <div className="text-xs font-bold text-slate-900">{plan.title}</div>
                          <div className="text-[11px] text-slate-500 mt-1">{plan.desc}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleUpgradePlan(plan.tier)}
                          className="rounded-xl bg-slate-900 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                        >
                          {snapshot.subscription.tier === plan.tier
                            ? isAr
                              ? "الباقة الحالية"
                              : "Current Plan"
                            : isAr
                              ? "اختيار الباقة"
                              : "Select Plan"}
                        </button>
                      </div>
                    ))}
                    <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 flex flex-col justify-between gap-3">
                      <div>
                        <div className="text-xs font-bold text-slate-900">
                          {isAr ? "المؤسسات (Enterprise)" : "Enterprise"}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-1">
                          {isAr ? "SSO/SAML، SLA مخصص وقاعدة بيانات معزولة" : "SSO/SAML, custom SLAs & dedicated tenant"}
                        </div>
                      </div>
                      <a
                        href="mailto:dawamin.dash@gmail.com?subject=Dawamin%20Enterprise%20Inquiry"
                        className="rounded-xl bg-slate-900 py-2 text-center text-xs font-semibold text-white hover:bg-slate-800"
                      >
                        {isAr ? "تواصل مع المبيعات" : "Contact Sales"}
                      </a>
                    </div>
                  </div>
                </div>

                {/* API Keys & Webhooks */}
                <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Webhook className="h-4 w-4 text-sky-600" />
                    {isAr ? "مفاتيح API و Webhooks (Odoo / Xero / Daftra)" : "REST API Keys & ERP Webhooks"}
                  </h3>
                  <div className="space-y-2 text-xs">
                    {snapshot.apiKeys.map((k) => (
                      <div key={k.id} className="flex items-center justify-between rounded-xl bg-[#F8FAFC] border border-slate-200 px-3 py-2">
                        <span className="font-semibold flex items-center gap-1.5">
                          <KeyRound className="h-3.5 w-3.5 text-slate-400" />
                          {k.label}
                        </span>
                        <code className="text-slate-600" dir="ltr">{k.keyPrefix}...</code>
                      </div>
                    ))}
                    {snapshot.webhooks.map((w) => (
                      <div key={w.id} className="flex items-center justify-between rounded-xl bg-[#F8FAFC] border border-slate-200 px-3 py-2">
                        <span className="truncate font-mono text-[11px]" dir="ltr">{w.targetUrl}</span>
                        <span className="text-emerald-700 font-semibold">Active</span>
                      </div>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="url"
                      value={newWebhookUrl}
                      onChange={(e) => setNewWebhookUrl(e.target.value)}
                      placeholder="https://erp.company.com/webhooks/dawamin"
                      className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                      dir="ltr"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        if (!newWebhookUrl.trim()) return;
                        await fetch("/api/webhooks", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({
                            targetUrl: newWebhookUrl.trim(),
                            events: ["punch.created", "leave.approved", "payroll.finalized"],
                          }),
                        });
                        await loadData();
                        setNewWebhookUrl("");
                        showToast(isAr ? "تمت إضافة Webhook" : "Webhook added");
                      }}
                      className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
                    >
                      {isAr ? "إضافة Webhook" : "Add Webhook"}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </main>
        )}
      </div>

      {/* Mobile Bottom Nav */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)] no-print">
        <div className="grid grid-cols-5">
          {navItems.map((item) => {
            const locked = isTabLockedInDemo(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectTab(item.id)}
                className={`relative flex flex-col items-center justify-center py-2 text-[10px] font-semibold ${
                  locked
                    ? "text-slate-300 opacity-60"
                    : activeTab === item.id
                      ? "text-slate-900"
                      : "text-slate-400"
                }`}
              >
                <item.icon className="h-4 w-4 mb-0.5" />
                <span>{item.label}</span>
                {locked ? (
                  <Lock className="absolute top-1.5 end-3 h-2.5 w-2.5 text-slate-400" />
                ) : item.badge ? (
                  <span className="absolute top-1.5 end-3 h-2 w-2 rounded-full bg-rose-500" />
                ) : null}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Printable Branch QR Poster Modal */}
      {qrBranch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 text-center shadow-xl border border-slate-200 space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              {isAr ? qrBranch.nameAr : qrBranch.nameEn}
            </h3>
            <div className="mx-auto flex h-44 w-44 items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50">
              <QrCode className="h-28 w-28 text-slate-900" />
            </div>
            <div className="font-mono text-xs text-slate-600">{qrBranch.qrToken}</div>
            <div className="flex gap-2 justify-center no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
              >
                <Printer className="h-3.5 w-3.5" />
                {isAr ? "طباعة الملصق" : "Print Poster"}
              </button>
              <button
                type="button"
                onClick={() => setQrBranchId(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                {isAr ? "إغلاق" : "Close"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Printable Bilingual Payslip Modal */}
      {payslipItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-3xl bg-white p-6 shadow-xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {isAr ? "قسيمة راتب شهرية" : "Monthly Payslip"} — {payrollMonth}
                </h3>
                <p className="text-xs text-slate-500">
                  {isAr ? payslipItem.fullNameAr : payslipItem.fullNameEn}
                </p>
              </div>
              <BrandLogoBadge
                logoUrl={snapshot.tenant.logoUrl}
                companyName={isAr ? snapshot.tenant.nameAr : snapshot.tenant.nameEn}
                size="sm"
              />
            </div>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span>{isAr ? "الراتب الأساسي" : "Base Salary"}</span>
                <span className="font-semibold tabular-nums">{payslipItem.baseSalary} BD</span>
              </div>
              <div className="flex justify-between text-emerald-700">
                <span>{isAr ? "العمل الإضافي" : "Overtime Pay"}</span>
                <span className="font-semibold tabular-nums">+{payslipItem.overtimePay} BD</span>
              </div>
              <div className="flex justify-between text-rose-700">
                <span>{isAr ? "خصم التأخير" : "Late Deductions"}</span>
                <span className="font-semibold tabular-nums">-{payslipItem.lateDeductions} BD</span>
              </div>
              <div className="flex justify-between text-rose-700">
                <span>{isAr ? "إجازات بدون راتب" : "Unpaid Leave"}</span>
                <span className="font-semibold tabular-nums">-{payslipItem.unpaidLeaveDeductions} BD</span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold">
                <span>{isAr ? "صافي الراتب" : "Net Pay"}</span>
                <span className="tabular-nums">{payslipItem.netPay} BD</span>
              </div>
            </div>
            <div className="flex gap-2 justify-end no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
              >
                <Printer className="h-3.5 w-3.5" />
                {isAr ? "طباعة / PDF" : "Print / PDF"}
              </button>
              <button
                type="button"
                onClick={() => setPayslipItem(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                {isAr ? "إغلاق" : "Close"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Branch Modal */}
      {editingBranch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-3xl bg-white p-6 shadow-xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {editingBranch.id ? (isAr ? "تعديل بيانات الفرع" : "Edit Branch") : (isAr ? "إضافة فرع — كل التفاصيل" : "Add Branch — all details")}
              </h3>
              <button type="button" onClick={() => setEditingBranch(null)} className="p-1 text-slate-400">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-600 mb-1">{isAr ? "الاسم (عربي)" : "Name (Arabic)"}</label>
                <input
                  type="text"
                  value={editingBranch.nameAr}
                  onChange={(e) => setEditingBranch({ ...editingBranch, nameAr: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">{isAr ? "الاسم (إنجليزي)" : "Name (English)"}</label>
                <input
                  type="text"
                  value={editingBranch.nameEn}
                  onChange={(e) => setEditingBranch({ ...editingBranch, nameEn: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2"
                  dir="ltr"
                />
              </div>
              {/* Workplace location picker */}
              <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-800 inline-flex items-center gap-1.5">
                    <MapPin className="h-4 w-4" />
                    {isAr ? "موقع مكان العمل" : "Workplace location"}
                  </span>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${editingBranch.locationSet ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}`}>
                    {editingBranch.locationSet
                      ? (isAr ? "النطاق مفعّل" : "Geofence on")
                      : (isAr ? "غير معيّن — النطاق متوقف" : "Not set — geofence off")}
                  </span>
                </div>
                {editingBranch.locationSet && (
                  <>
                    <iframe
                      title={isAr ? "خريطة موقع الفرع" : "Branch location map"}
                      className="h-44 w-full rounded-xl border border-slate-200"
                      loading="lazy"
                      src={`https://www.openstreetmap.org/export/embed.html?bbox=${editingBranch.longitude - 0.01}%2C${editingBranch.latitude - 0.006}%2C${editingBranch.longitude + 0.01}%2C${editingBranch.latitude + 0.006}&layer=mapnik&marker=${editingBranch.latitude}%2C${editingBranch.longitude}`}
                    />
                    <div className="flex items-center gap-3" dir="ltr">
                      <div className="relative flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-white border border-slate-200">
                        <div
                          className="rounded-full border-2 border-emerald-500 bg-emerald-100/70"
                          style={{ width: `${Math.max(14, Math.min(56, editingBranch.geofenceRadiusMeters / 12))}px`, height: `${Math.max(14, Math.min(56, editingBranch.geofenceRadiusMeters / 12))}px` }}
                        />
                        <MapPin className="absolute h-3.5 w-3.5 text-emerald-700" />
                      </div>
                      <div className="text-[11px] text-slate-600 tabular-nums">
                        {editingBranch.latitude.toFixed(6)}, {editingBranch.longitude.toFixed(6)} · {editingBranch.geofenceRadiusMeters}m
                        <br />
                        <a href={`https://www.google.com/maps?q=${editingBranch.latitude},${editingBranch.longitude}`} target="_blank" rel="noreferrer" className="font-semibold underline">
                          {isAr ? "فتح في الخرائط" : "Open in Maps"}
                        </a>
                      </div>
                    </div>
                  </>
                )}
                <button
                  type="button"
                  className="w-full rounded-xl bg-slate-900 px-3 py-2 font-semibold text-white"
                  onClick={() => {
                    if (!navigator.geolocation) { showToast(isAr ? "الموقع غير متاح في هذا الجهاز" : "Location unavailable on this device"); return; }
                    navigator.geolocation.getCurrentPosition(
                      (pos) => setEditingBranch({ ...editingBranch, latitude: pos.coords.latitude, longitude: pos.coords.longitude, locationSet: true }),
                      () => showToast(isAr ? "تعذّر الحصول على الموقع — فعّل إذن الموقع" : "Could not get location — allow location permission"),
                      { enableHighAccuracy: true, timeout: 10000 }
                    );
                  }}
                >
                  {isAr ? "استخدام موقعي الحالي (وأنا في الفرع)" : "Use my current location (standing at branch)"}
                </button>
                <div className="flex gap-2">
                  <input
                    type="text" value={branchLocInput} dir="ltr"
                    onChange={(e) => setBranchLocInput(e.target.value)}
                    placeholder={isAr ? "الصق رابط خرائط أو إحداثيات 26.2285, 50.586" : "Paste Maps link or coords 26.2285, 50.586"}
                    className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 tabular-nums"
                  />
                  <button
                    type="button"
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 font-semibold text-slate-700"
                    onClick={() => {
                      const m = branchLocInput.match(/(-?\d{1,2}\.\d+)\s*[, ]\s*(-?\d{1,3}\.\d+)/);
                      if (!m) { showToast(isAr ? "لم يتم العثور على إحداثيات" : "No coordinates found in that text"); return; }
                      const lat = Number(m[1]); const lng = Number(m[2]);
                      if (lat < -90 || lat > 90 || lng < -180 || lng > 180) { showToast(isAr ? "إحداثيات غير صالحة" : "Invalid coordinates"); return; }
                      setEditingBranch({ ...editingBranch, latitude: lat, longitude: lng, locationSet: true });
                    }}
                  >
                    {isAr ? "تطبيق" : "Apply"}
                  </button>
                </div>
                {editingBranch.locationSet && (
                  <button
                    type="button"
                    className="text-[11px] font-semibold text-rose-600 underline"
                    onClick={() => setEditingBranch({ ...editingBranch, latitude: 0, longitude: 0, locationSet: false })}
                  >
                    {isAr ? "مسح الموقع (إيقاف النطاق)" : "Clear location (turn geofence off)"}
                  </button>
                )}
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">
                  {isAr ? `نطاق النطاق الجغرافي: ${editingBranch.geofenceRadiusMeters}م` : `Geofence radius: ${editingBranch.geofenceRadiusMeters}m`}
                </label>
                <input
                  type="range" min={25} max={1000} step={25} dir="ltr"
                  value={Math.min(1000, Math.max(25, editingBranch.geofenceRadiusMeters))}
                  onChange={(e) => setEditingBranch({ ...editingBranch, geofenceRadiusMeters: Number(e.target.value) })}
                  className="w-full"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">{isAr ? "النطاق (م)" : "Radius (m)"}</label>
                  <input
                    type="number"
                    value={editingBranch.geofenceRadiusMeters}
                    onChange={(e) => setEditingBranch({ ...editingBranch, geofenceRadiusMeters: Number(e.target.value) || 25 })}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 tabular-nums"
                    dir="ltr"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Lat</label>
                  <input
                    type="number"
                    step="0.0001"
                    value={editingBranch.latitude}
                    onChange={(e) => setEditingBranch({ ...editingBranch, latitude: Number(e.target.value), locationSet: true })}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 tabular-nums"
                    dir="ltr"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Lng</label>
                  <input
                    type="number"
                    step="0.0001"
                    value={editingBranch.longitude}
                    onChange={(e) => setEditingBranch({ ...editingBranch, longitude: Number(e.target.value), locationSet: true })}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 tabular-nums"
                    dir="ltr"
                  />
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingBranch(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                {isAr ? "إلغاء" : "Cancel"}
              </button>
              <button
                type="button"
                disabled={branchSaving}
                onClick={async () => {
                  if (editingBranch.locationSet && (!editingBranch.latitude || !editingBranch.longitude)) {
                    showToast(isAr ? "عيّن الموقع أولاً أو امسحه" : "Set a location first, or clear it");
                    return;
                  }
                  setBranchSaving(true);
                  try {
                    const res = await fetch("/api/workspace/branches", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify(editingBranch),
                    });
                    const data = (await res.json().catch(() => ({}))) as { error?: string };
                    if (!res.ok) {
                      showToast(data.error || (isAr ? "فشل حفظ الفرع" : "Failed to save branch"));
                      return;
                    }
                    await loadData();
                    setEditingBranch(null);
                    showToast(editingBranch.id ? (isAr ? "تم تحديث الفرع" : "Branch updated") : (isAr ? "تمت إضافة الفرع" : "Branch added"));
                  } catch {
                    showToast(isAr ? "فشل حفظ الفرع — تحقق من الاتصال" : "Failed to save branch — check connection");
                  } finally {
                    setBranchSaving(false);
                  }
                }}
                className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
              >
                {t.admin.saveChanges}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add/Edit Staff card — all details upfront */}
      {staffForm && (
        <StaffFormCard
          mode={staffForm.mode}
          initial={staffForm.initial}
          branches={snapshot.branches}
          isAr={isAr}
          onClose={() => setStaffForm(null)}
          onSave={async (employee) => {
            const res = await fetch("/api/workspace/employees", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                employee,
                newPlainPin: employee.pinCode || undefined,
              }),
            });
            const data = (await res.json().catch(() => ({}))) as { error?: string };
            if (!res.ok) {
              return data.error || (isAr ? "فشل حفظ الموظف" : "Failed to save staff member");
            }
            await loadData();
            setStaffForm(null);
            showToast(
              staffForm.mode === "add"
                ? isAr ? "تمت إضافة الموظف" : "Staff member added"
                : isAr ? "تم تحديث بيانات الموظف" : "Staff profile updated"
            );
            return null;
          }}
        />
      )}

      {/* Edit Attendance Override Modal */}
      {editingAttendance && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {isAr ? "تعديل سجل الحضور (تدقيق)" : "Override Attendance Record"}
              </h3>
              <button type="button" onClick={() => setEditingAttendance(null)} className="p-1 text-slate-400">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-600 mb-1">{isAr ? "الحالة" : "Status"}</label>
                <select
                  value={editingAttendance.status}
                  onChange={(e) =>
                    setEditingAttendance({
                      ...editingAttendance,
                      status: e.target.value as AttendanceRecord["status"],
                    })
                  }
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2"
                >
                  <option value="on_time">{t.status.on_time}</option>
                  <option value="late">{t.status.late}</option>
                  <option value="early_leave">{t.status.early_leave}</option>
                  <option value="off_day_work">{t.status.off_day_work}</option>
                  <option value="missed_punch_out">{t.status.missed_punch_out}</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">{isAr ? "دقائق التأخير" : "Late (min)"}</label>
                  <input
                    type="number"
                    min={0}
                    value={editingAttendance.lateMinutes}
                    onChange={(e) =>
                      setEditingAttendance({ ...editingAttendance, lateMinutes: Number(e.target.value) || 0 })
                    }
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 tabular-nums"
                    dir="ltr"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">{isAr ? "دقائق الإضافي" : "Overtime (min)"}</label>
                  <input
                    type="number"
                    min={0}
                    value={editingAttendance.overtimeMinutes}
                    onChange={(e) =>
                      setEditingAttendance({ ...editingAttendance, overtimeMinutes: Number(e.target.value) || 0 })
                    }
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 tabular-nums"
                    dir="ltr"
                  />
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingAttendance(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                {isAr ? "إلغاء" : "Cancel"}
              </button>
              <button
                type="button"
                onClick={async () => {
                  await fetch("/api/attendance/override", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      id: editingAttendance.id,
                      status: editingAttendance.status,
                      lateMinutes: editingAttendance.lateMinutes,
                      overtimeMinutes: editingAttendance.overtimeMinutes,
                    }),
                  });
                  await loadData();
                  setEditingAttendance(null);
                  showToast(isAr ? "تم حفظ التعديل في سجل التدقيق" : "Attendance override saved");
                }}
                className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
              >
                {t.admin.saveChanges}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Demo Restriction Pop-up Modal */}
      {demoGateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl border border-slate-200 space-y-4 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 text-white">
              <Building2 className="h-6 w-6 text-sky-400" />
            </div>
            <h3 className="text-base font-bold text-slate-900">
              {isAr ? "أنشئ حساب شركتك لفتح جميع المزايا" : "Create Your Company Account to Unlock"}
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              {isAr
                ? "في وضع العرض المباشر، تتوفر لوحة العمليات المباشرة والتنبيهات فقط. أنشئ حساب شركتك الآن مجاناً لمدة 3 أيام لفتح إدارة المناوبات، الرواتب الآلية، وإعدادات الشركة."
                : "In Live Demo Preview, only Live Operations and Alerts are unlocked. Create your company account with a 3-day free trial to unlock Roster & Shifts, Automated Payroll, and Company Settings."}
            </p>
            <div className="flex flex-col sm:flex-row gap-2 justify-center pt-1">
              <button
                type="button"
                onClick={async () => {
                  await fetch("/api/auth/logout", { method: "POST" });
                  router.push("/signup?from=demo");
                }}
                className="rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-semibold text-white hover:bg-slate-800"
              >
                {isAr ? "إنشاء حساب شركة الآن" : "Create Company Account"}
              </button>
              <button
                type="button"
                onClick={() => setDemoGateModalOpen(false)}
                className="rounded-xl border border-slate-200 px-5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                {isAr ? "متابعة العرض" : "Continue Preview"}
              </button>
            </div>
          </div>
        </div>
      )}

      {mustChangePin && !isDemo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4 backdrop-blur-xs">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setForcedPinError(null);
              if (!/^\d{6}$/.test(forcedNewPin) || forcedNewPin === "100100") {
                setForcedPinError(
                  isAr
                    ? "أدخل رمز PIN مكون من 6 أرقام (لا يمكن استخدام 100100)"
                    : "Enter a private 6-digit PIN (100100 is not allowed)"
                );
                return;
              }
              setForcedPinSaving(true);
              try {
                const res = await fetch("/api/workspace/change-pin", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ newPin: forcedNewPin }),
                });
                const data = (await res.json()) as { ok?: boolean; error?: string };
                if (!res.ok || !data.ok) {
                  setForcedPinError(data.error || (isAr ? "تعذر تحديث الرمز" : "Failed to update PIN"));
                  setForcedPinSaving(false);
                  return;
                }
                setMustChangePin(false);
                setForcedNewPin("");
                await loadData();
                showToast(isAr ? "تم تحديث رمز PIN التنفيذي" : "Executive PIN updated");
              } catch {
                setForcedPinError(isAr ? "خطأ في الشبكة" : "Network error");
              } finally {
                setForcedPinSaving(false);
              }
            }}
            className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl border border-slate-200 space-y-4"
          >
            <h3 className="text-base font-bold text-slate-900">
              {isAr ? "تحديث رمز PIN التنفيذي مطلوب" : "Update Default Executive PIN"}
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              {isAr
                ? "لحماية حساب شركتك، يجب تغيير رمز PIN الافتراضي إلى رمز خاص مكون من 6 أرقام قبل المتابعة."
                : "For account security, you must replace the default PIN with a private 6-digit PIN before continuing."}
            </p>
            {forcedPinError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {forcedPinError}
              </div>
            )}
            <input
              type="password"
              inputMode="numeric"
              autoComplete="new-password"
              maxLength={6}
              required
              value={forcedNewPin}
              onChange={(e) => setForcedNewPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder="••••••"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-center text-lg font-bold tracking-widest tabular-nums"
              dir="ltr"
            />
            <button
              type="submit"
              disabled={forcedPinSaving}
              className="w-full rounded-xl bg-slate-900 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {forcedPinSaving
                ? isAr
                  ? "جارٍ الحفظ..."
                  : "Saving..."
                : isAr
                  ? "حفظ رمز PIN الجديد"
                  : "Save New Executive PIN"}
            </button>
          </form>
        </div>
      )}

      <PinKeypadSheet
        open={pinModalOpen}
        title={t.admin.execPinTitle}
        subtitle={isAr ? "أدخل رمز الإدارة" : "Enter executive PIN"}
        pinLength={6}
        error={pinError}
        lockedSeconds={lockSeconds}
        onClose={() => setPinModalOpen(false)}
        onSubmit={handleExecPinSubmit}
      />
    </div>
  );
}
