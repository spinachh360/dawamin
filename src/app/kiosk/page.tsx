"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, CheckCircle2, Clock, ShieldAlert, Smartphone } from "lucide-react";
import { useLocale } from "@/components/providers/LocaleProvider";
import { BrandLogoBadge } from "@/components/ui/BrandLogoBadge";
import { LanguageToggle } from "@/components/ui/LanguageToggle";
import { PinKeypadSheet } from "@/components/ui/PinKeypadSheet";
import { WorkspaceSkeleton } from "@/components/ui/WorkspaceSkeleton";
import type { EmployeeProfile, WorkspaceSnapshot } from "@/core/types";

export default function KioskPage() {
  const { locale } = useLocale();
  const isAr = locale === "ar";
  const router = useRouter();
  const BackIcon = isAr ? ArrowRight : ArrowLeft;

  const [snapshot, setSnapshot] = useState<WorkspaceSnapshot | null>(null);
  const [selectedBranchId, setSelectedBranchId] = useState<string>("");
  const [selectedStaff, setSelectedStaff] = useState<EmployeeProfile | null>(null);
  const [pinError, setPinError] = useState<string | null>(null);
  const [nowStr, setNowStr] = useState(() =>
    new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })
  );
  const [banner, setBanner] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const loadWorkspace = useCallback(async () => {
    try {
      const sessRes = await fetch("/api/auth/session", { cache: "no-store" });
      if (!sessRes.ok) {
        router.replace("/login");
        return;
      }
      const sess = (await sessRes.json()) as { authenticated?: boolean; role?: string };
      if (!sess.authenticated) {
        router.replace("/login");
        return;
      }
      if (sess.role === "employee") {
        router.replace("/app/staff");
        return;
      }

      const wsRes = await fetch("/api/workspace", { cache: "no-store" });
      if (!wsRes.ok) return;
      const data = (await wsRes.json()) as { workspace?: WorkspaceSnapshot };
      if (data.workspace) {
        setSnapshot(data.workspace);
        const params = new URLSearchParams(window.location.search);
        const branchParam = params.get("branch");
        if (branchParam && data.workspace.branches.some((b) => b.id === branchParam)) {
          setSelectedBranchId(branchParam);
        } else if (!selectedBranchId && data.workspace.branches.length > 0) {
          setSelectedBranchId(data.workspace.branches[0].id);
        }
      }
    } catch {
      // ignore transient error
    }
  }, [router, selectedBranchId]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  useEffect(() => {
    const t = setInterval(() => {
      setNowStr(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
    }, 1000);
    return () => clearInterval(t);
  }, []);

  if (!snapshot) return <WorkspaceSkeleton />;

  const activeBranch =
    snapshot.branches.find((b) => b.id === selectedBranchId) ?? snapshot.branches[0];
  const branchStaff = snapshot.employees.filter(
    (e) => e.role === "employee" && e.isActive && (!activeBranch || e.branchId === activeBranch.id)
  );

  const handleKioskPinSubmit = async (pin: string) => {
    if (!selectedStaff) return;
    setPinError(null);
    const hasOpenShift = snapshot.attendance.some(
      (a) => a.userId === selectedStaff.id && !a.clockOutAt
    );
    const action = hasOpenShift ? "out" : "in";

    try {
      const res = await fetch("/api/attendance/punch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          userId: selectedStaff.id,
          pin,
          kioskMode: true,
          deviceId: `kiosk_${activeBranch?.id ?? "main"}`,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; errorCode?: string };
      if (!res.ok || !data.ok) {
        if (data.errorCode === "INVALID_PIN") {
          setPinError(isAr ? "الرمز السري غير صحيح" : "Incorrect PIN");
        } else {
          setPinError(data.errorCode ?? (isAr ? "تعذّر تسجيل البصمة" : "Punch failed"));
        }
        return;
      }

      const staffName = isAr ? selectedStaff.fullNameAr : selectedStaff.fullNameEn;
      setSelectedStaff(null);
      setBanner({
        type: "ok",
        text: isAr
          ? `${staffName}: تم تسجيل ${action === "in" ? "الحضور" : "الانصراف"} بنجاح (${nowStr})`
          : `${staffName}: Punched ${action.toUpperCase()} successfully at ${nowStr}`,
      });
      await loadWorkspace();
      setTimeout(() => setBanner(null), 4500);
    } catch {
      setPinError(isAr ? "تعذّر الاتصال بالخادم" : "Network error");
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      <header className="border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/app/admin"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <BackIcon className="h-3.5 w-3.5" />
              <span>{isAr ? "لوحة الإدارة" : "Admin"}</span>
            </Link>
            <BrandLogoBadge
              logoUrl={snapshot.tenant.logoUrl}
              companyName={isAr ? snapshot.tenant.nameAr : snapshot.tenant.nameEn}
              size="sm"
              priority
            />
            <div>
              <div className="text-sm font-bold text-slate-900">
                {isAr ? "كشك الفرع" : "Branch Kiosk"}
              </div>
              <div className="text-[11px] text-slate-500">
                {activeBranch ? (isAr ? activeBranch.nameAr : activeBranch.nameEn) : ""}
              </div>
            </div>
          </div>
          <LanguageToggle />
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 space-y-6">
        <div className="rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-xs">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 border border-sky-200 px-3 py-1 text-xs font-semibold text-sky-800 mb-3">
            <Smartphone className="h-3.5 w-3.5" />
            <span>{isAr ? "جهاز التحضير المشترك للفرع" : "Shared Branch Tablet Kiosk"}</span>
          </div>
          <div className="text-4xl sm:text-6xl font-extrabold tracking-tight text-slate-900 tabular-nums">
            {nowStr}
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            {snapshot.branches.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => setSelectedBranchId(b.id)}
                className={`rounded-xl border px-3.5 py-1.5 text-xs font-semibold transition ${
                  activeBranch?.id === b.id
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                }`}
              >
                {isAr ? b.nameAr : b.nameEn}
              </button>
            ))}
          </div>
        </div>

        {banner && (
          <div
            className={`flex items-center gap-2.5 rounded-2xl border px-4 py-3 text-sm font-semibold ${
              banner.type === "ok"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-rose-200 bg-rose-50 text-rose-800"
            }`}
          >
            {banner.type === "ok" ? (
              <CheckCircle2 className="h-5 w-5 shrink-0" />
            ) : (
              <ShieldAlert className="h-5 w-5 shrink-0" />
            )}
            <span>{banner.text}</span>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {branchStaff.map((emp) => {
            const onShift = snapshot.attendance.some(
              (a) => a.userId === emp.id && !a.clockOutAt
            );
            return (
              <button
                key={emp.id}
                type="button"
                onClick={() => {
                  setPinError(null);
                  setSelectedStaff(emp);
                }}
                className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 text-start shadow-xs transition hover:border-slate-400 hover:shadow-md active:scale-[0.98]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-900 text-sm font-bold text-white">
                    {(emp.fullNameEn || "S").slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-bold text-slate-900">
                      {isAr ? emp.fullNameAr : emp.fullNameEn}
                    </div>
                    <div className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                      <Clock className="h-3 w-3" />
                      <span>{onShift ? (isAr ? "اضغط للانصراف" : "Tap to Punch Out") : (isAr ? "اضغط للحضور" : "Tap to Punch In")}</span>
                    </div>
                  </div>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                    onShift ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {onShift ? (isAr ? "حاضر" : "IN") : (isAr ? "خارج" : "OUT")}
                </span>
              </button>
            );
          })}
        </div>
      </main>

      <PinKeypadSheet
        open={Boolean(selectedStaff)}
        title={
          selectedStaff
            ? isAr
              ? `أدخل رمز PIN — ${selectedStaff.fullNameAr}`
              : `Enter PIN — ${selectedStaff.fullNameEn}`
            : ""
        }
        subtitle={isAr ? "الرمز السري الشخصي المكون من ٤ أرقام" : "4-digit personal PIN"}
        pinLength={4}
        error={pinError}
        onClose={() => {
          setSelectedStaff(null);
          setPinError(null);
        }}
        onSubmit={handleKioskPinSubmit}
      />
    </div>
  );
}
