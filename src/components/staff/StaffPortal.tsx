"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeftRight,
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  FileText,
  History,
  LogOut,
  MapPin,
  Printer,
  RefreshCw,
  ShieldAlert,
  UserCheck,
} from "lucide-react";
import { useLocale } from "@/components/providers/LocaleProvider";
import { BrandLogoBadge } from "@/components/ui/BrandLogoBadge";
import { LanguageToggle } from "@/components/ui/LanguageToggle";
import { PinKeypadSheet } from "@/components/ui/PinKeypadSheet";
import { ConnectivityBadge } from "@/components/ui/PwaInstallBanner";
import { StatusPill } from "@/components/ui/StatusPill";
import { WorkspaceSkeleton } from "@/components/ui/WorkspaceSkeleton";
import {
  getLocalDateAndMinutes,
  resolveShiftForDate,
  validateGeofence,
} from "@/core/attendanceEngine";
import { evaluatePinAttempt, type PinLockoutState } from "@/core/guards";
import type {
  Branch,
  EmployeeProfile,
  LeaveType,
  OfflinePunchItem,
  WorkspaceSnapshot,
} from "@/core/types";
import { compressImageFile } from "@/lib/imageCompress";
import {
  clearOfflinePunchQueue,
  enqueueOfflinePunch,
  setOfflinePunchQueue,
  getOfflinePunchQueue,
  getOrCreateDeviceId,
} from "@/lib/device/deviceId";

interface StaffPortalProps {
  organizationId: string;
  companyName?: string;
  isDemo?: boolean;
  // Admin link is shown only to admin sessions using the kiosk view;
  // staff sessions must never see admin console traces.
  viewerIsAdmin?: boolean;
}

const DAY_NAMES_AR = ["الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
const DAY_NAMES_EN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DEMO_STAFF_PINS: Record<string, string> = {
  emp_1: "1001",
  emp_2: "1002",
  emp_3: "2001",
  emp_4: "3001",
};

export function StaffPortal({ organizationId, companyName, isDemo, viewerIsAdmin }: StaffPortalProps) {
  const { locale, t } = useLocale();
  const isAr = locale === "ar";
  const router = useRouter();

  const [snapshot, setSnapshot] = useState<WorkspaceSnapshot | null>(null);
  const [selectedBranchId, setSelectedBranchId] = useState<string>("");
  const [pendingStaff, setPendingStaff] = useState<EmployeeProfile | null>(null);
  const [authedStaffId, setAuthedStaffId] = useState<string | null>(null);
  const [pinError, setPinError] = useState<string | null>(null);
  const [pinState, setPinState] = useState<PinLockoutState>({ failedAttempts: 0, lockedUntilMs: null });
  const [lockSeconds, setLockSeconds] = useState(0);

  const [activeTab, setActiveTab] = useState<"punch" | "schedule" | "history">("punch");
  const [nowIso, setNowIso] = useState<string>(() => new Date().toISOString());
  const [deviceId, setDeviceId] = useState<string>("");
  const [coords, setCoords] = useState<{ lat: number; lon: number; accuracy?: number } | null>(null);
  const [gpsStatus, setGpsStatus] = useState<"locating" | "ok" | "denied" | "unavailable">("locating");
  const [simulateDemoGps, setSimulateDemoGps] = useState(Boolean(isDemo));
  const [selfieDataUrl, setSelfieDataUrl] = useState<string | undefined>(undefined);
  const [offlineQueue, setOfflineQueue] = useState<OfflinePunchItem[]>([]);
  const [feedback, setFeedback] = useState<{ type: "ok" | "warn" | "err"; text: string } | null>(null);
  // Button-to-progress punch state: idle -> working (bar) -> done (check) -> idle.
  const [punchState, setPunchState] = useState<"idle" | "working" | "done">("idle");
  const [showPayslipModal, setShowPayslipModal] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Field visit, Leave & Swap states
  const [clientName, setClientName] = useState("");
  const [visitNotes, setVisitNotes] = useState("");
  const [leaveType, setLeaveType] = useState<LeaveType>("annual");
  const [leaveStart, setLeaveStart] = useState(() => new Date().toISOString().slice(0, 10));
  const [leaveEnd, setLeaveEnd] = useState(() => new Date().toISOString().slice(0, 10));
  const [leaveReason, setLeaveReason] = useState("");
  const [swapTargetId, setSwapTargetId] = useState("");
  const [swapDate, setSwapDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [swapReason, setSwapReason] = useState("");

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
          if (!selectedBranchId && data.workspace.branches.length > 0) {
            setSelectedBranchId(data.workspace.branches[0].id);
          }
        }
      }
    } catch {
      try {
        const cached = window.localStorage.getItem(cacheKey);
        if (cached) {
          const snap = JSON.parse(cached) as WorkspaceSnapshot;
          setSnapshot(snap);
          if (!selectedBranchId && snap.branches.length > 0) {
            setSelectedBranchId(snap.branches[0].id);
          }
        }
      } catch {
        // ignore
      }
    }
    const devId = await getOrCreateDeviceId();
    setDeviceId(devId);
    const q = await getOfflinePunchQueue();
    setOfflineQueue(q);
  }, [organizationId, selectedBranchId]);

  useEffect(() => {
    loadData();
    const timer = setInterval(() => setNowIso(new Date().toISOString()), 1000);
    const verify = () => {
      fetch("/api/auth/session", { cache: "no-store" })
        .then((r) => {
          if (!r.ok) window.location.replace("/login");
        })
        .catch(() => undefined);
    };
    window.addEventListener("pageshow", verify);
    return () => {
      clearInterval(timer);
      window.removeEventListener("pageshow", verify);
    };
  }, [loadData]);

  // Live GPS: watch while portal open, high accuracy, never fake coords.
  useEffect(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGpsStatus("unavailable");
      setCoords(null);
      return;
    }
    setGpsStatus((prev) => (prev === "ok" ? prev : "locating"));
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lon: pos.coords.longitude, accuracy: pos.coords.accuracy });
        setGpsStatus("ok");
      },
      (err) => {
        setCoords(null); // GPS denied/unavailable: never fake branch coords
        setGpsStatus(err.code === err.PERMISSION_DENIED ? "denied" : "unavailable");
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 }
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, []);

  const refreshGps = useCallback(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) return;
    setGpsStatus("locating");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lon: pos.coords.longitude, accuracy: pos.coords.accuracy });
        setGpsStatus("ok");
      },
      (err) => {
        setCoords(null);
        setGpsStatus(err.code === err.PERMISSION_DENIED ? "denied" : "unavailable");
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  }, []);

  const activeStaff = useMemo(() => {
    if (!snapshot || !authedStaffId) return null;
    return snapshot.employees.find((e) => e.id === authedStaffId) ?? null;
  }, [snapshot, authedStaffId]);

  const staffBranch: Branch | undefined = useMemo(() => {
    if (!snapshot) return undefined;
    const targetId = activeStaff?.branchId || selectedBranchId;
    return snapshot.branches.find((b) => b.id === targetId) ?? snapshot.branches[0];
  }, [snapshot, activeStaff, selectedBranchId]);

  const handleSyncOffline = useCallback(async () => {
    if (!snapshot || offlineQueue.length === 0) return;
    try {
      const res = await fetch("/api/attendance/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ queue: offlineQueue }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        syncedCount?: number;
        rejected?: Array<{ clientId: string; reason: string }>;
      };
      if (data.ok) {
        const rejected = data.rejected ?? [];
        if (rejected.length > 0) {
          // Keep rejected punches visible in queue; never silently drop.
          const rejectedIds = new Set(rejected.map((r) => r.clientId));
          const remaining = offlineQueue.filter((q) => rejectedIds.has(q.clientId));
          await setOfflinePunchQueue(remaining);
          setOfflineQueue(remaining);
          const reasons = [...new Set(rejected.map((r) => r.reason))].join(", ");
          await loadData();
          setFeedback({
            type: "err",
            text: isAr
              ? `تمت مزامنة ${data.syncedCount ?? 0}، ورُفضت ${rejected.length} بصمة (${reasons}). لم تُسجّل البصمات المرفوضة — تواصل مع الإدارة.`
              : `Synced ${data.syncedCount ?? 0}, but ${rejected.length} punch(es) were REJECTED (${reasons}). Rejected punches are NOT recorded — contact admin.`,
          });
        } else {
          await clearOfflinePunchQueue();
          setOfflineQueue([]);
          await loadData();
          setFeedback({
            type: "ok",
            text: isAr
              ? `تمت مزامنة ${data.syncedCount ?? 0} بصمات محفوظة بنجاح.`
              : `Synced ${data.syncedCount ?? 0} offline punch(es) successfully.`,
          });
        }
      }
    } catch {
      // still offline
    }
  }, [snapshot, offlineQueue, isAr, loadData]);

  useEffect(() => {
    const onOnline = () => {
      handleSyncOffline();
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [handleSyncOffline]);

  useEffect(() => {
    if (lockSeconds <= 0) return;
    const id = setInterval(() => setLockSeconds((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(id);
  }, [lockSeconds]);

  if (!snapshot) {
    return <WorkspaceSkeleton />;
  }

  const branchEmployees = snapshot.employees.filter(
    (e) => e.role === "employee" && e.isActive && (!selectedBranchId || e.branchId === selectedBranchId)
  );

  const handlePinSubmit = async (pin: string) => {
    if (!pendingStaff) return;
    if (pinState.lockedUntilMs && Date.now() < pinState.lockedUntilMs) {
      const secs = Math.ceil((pinState.lockedUntilMs - Date.now()) / 1000);
      setLockSeconds(secs);
      setPinError(isAr ? `تم القفل لمدة ${secs} ثانية` : `Locked for ${secs}s`);
      return;
    }

    const res = await fetch("/api/staff/verify-pin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: pendingStaff.id, pin }),
    });

    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as { retryAfterSeconds?: number };
      if (res.status === 429 && errData.retryAfterSeconds) {
        setPinState({ failedAttempts: 5, lockedUntilMs: Date.now() + errData.retryAfterSeconds * 1000 });
        setLockSeconds(errData.retryAfterSeconds);
        setPinError(
          isAr ? `تم القفل لمدة ${errData.retryAfterSeconds} ثانية` : `Locked for ${errData.retryAfterSeconds}s`
        );
        return;
      }
      const lockCheck = evaluatePinAttempt(pinState, "wrong", "expected", Date.now());
      setPinState(lockCheck.nextState);
      setLockSeconds(lockCheck.remainingLockSeconds);
      setPinError(
        lockCheck.locked
          ? isAr
            ? `تم القفل لمدة ${lockCheck.remainingLockSeconds} ثانية`
            : `Locked for ${lockCheck.remainingLockSeconds}s`
          : isAr
            ? "رمز PIN غير صحيح"
            : "Incorrect PIN"
      );
      return;
    }

    setPinState({ failedAttempts: 0, lockedUntilMs: null });
    setLockSeconds(0);
    setPinError(null);
    setAuthedStaffId(pendingStaff.id);
    setPendingStaff(null);
    setFeedback(null);
  };

  // Unauthenticated Staff Selector Screen
  if (!activeStaff) {
    return (
      <div className="min-h-screen flex flex-col bg-[#F8FAFC]">
        <header className="border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
          <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <BrandLogoBadge
                logoUrl={snapshot.tenant.logoUrl}
                companyName={isAr ? snapshot.tenant.nameAr : snapshot.tenant.nameEn}
                size="sm"
              />
              <div>
                <h1 className="text-sm font-bold text-slate-900">
                  {isAr ? snapshot.tenant.nameAr : snapshot.tenant.nameEn}
                </h1>
                <p className="text-[11px] text-slate-500">
                  {isAr ? "بوابة الموظف الذاتية" : "Staff Self-Service Portal"}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 sm:gap-2">
              <div className="hidden sm:block">
                <ConnectivityBadge />
              </div>
              <LanguageToggle />
            </div>
          </div>
        </header>

        {isDemo && (
          <div className="bg-sky-50 border-b border-sky-200 px-4 py-2 text-center text-xs text-sky-900">
            {t.demoBanner}
          </div>
        )}

        <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <label className="block text-xs font-semibold text-slate-600 mb-2">
              {t.staff.selectBranch}
            </label>
            <div className="flex flex-wrap gap-2 mb-6">
              {snapshot.branches.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setSelectedBranchId(b.id)}
                  className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                    selectedBranchId === b.id
                      ? "border-slate-900 bg-slate-900 text-white"
                      : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {isAr ? b.nameAr : b.nameEn}
                </button>
              ))}
            </div>

            <label className="block text-xs font-semibold text-slate-600 mb-2">
              {t.staff.selectProfile}
            </label>
            {branchEmployees.length === 0 && (
              <div className="rounded-xl border border-dashed border-slate-300 bg-[#F8FAFC] p-4 text-center">
                <p className="text-xs text-slate-500">{isAr ? "لا يوجد موظفون في هذا الفرع بعد. جرّب فرعاً آخر أو تواصل مع الإدارة." : "No staff in this branch yet. Try another branch or contact your admin."}</p>
                <button type="button" onClick={() => setSelectedBranchId("")} className="mt-2 inline-flex min-h-[40px] items-center rounded-lg bg-slate-900 px-3 py-1.5 text-[11px] font-semibold text-white">{isAr ? "عرض كل الفروع" : "Show all branches"}</button>
              </div>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              {branchEmployees.map((emp) => (
                <button
                  key={emp.id}
                  type="button"
                  onClick={() => {
                    setPinError(null);
                    setPendingStaff(emp);
                  }}
                  className="flex items-center justify-between rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4 text-start transition hover:border-slate-400 hover:bg-white active:scale-[0.99]"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-sm font-bold text-white">
                      {(isAr ? emp.fullNameAr : emp.fullNameEn).slice(0, 2)}
                    </div>
                    <div>
                      <div className="text-sm font-bold text-slate-900">
                        {isAr ? emp.fullNameAr : emp.fullNameEn}
                      </div>
                      <div className="text-xs text-slate-500 tabular-nums">
                        {isDemo && DEMO_STAFF_PINS[emp.id]
                          ? `${isAr ? "رمز التجربة" : "Demo PIN"}: ${DEMO_STAFF_PINS[emp.id]}`
                          : isAr
                            ? "مطلوب رمز PIN"
                            : "4-digit PIN"}
                      </div>
                    </div>
                  </div>
                  <UserCheck className="h-4 w-4 text-slate-400" />
                </button>
              ))}
            </div>
          </div>
        </main>

        <PinKeypadSheet
          open={Boolean(pendingStaff)}
          title={pendingStaff ? (isAr ? pendingStaff.fullNameAr : pendingStaff.fullNameEn) : ""}
          subtitle={t.staff.enterPin}
          pinLength={4}
          error={pinError}
          lockedSeconds={lockSeconds}
          onClose={() => setPendingStaff(null)}
          onSubmit={handlePinSubmit}
        />
      </div>
    );
  }

  // Authenticated Staff View
  const { dateKey } = getLocalDateAndMinutes(nowIso, snapshot.tenant.timezone);
  const todayShift = resolveShiftForDate(activeStaff, dateKey, snapshot.tenant);
  const openShift = snapshot.attendance.find((r) => r.userId === activeStaff.id && !r.clockOutAt);
  const myRecords = snapshot.attendance.filter((r) => r.userId === activeStaff.id);
  const effectiveCoords =
    isDemo && simulateDemoGps && staffBranch
      ? { lat: staffBranch.latitude, lon: staffBranch.longitude }
      : coords;
  const geoCheck = staffBranch
    ? validateGeofence(effectiveCoords?.lat, effectiveCoords?.lon, staffBranch)
    : { distanceMeters: 0, status: "inside" as const, allowed: true };

  const localTimeStr = new Intl.DateTimeFormat(isAr ? "ar-BH" : "en-GB", {
    timeZone: snapshot.tenant.timezone,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(new Date(nowIso));

  const handlePunch = async (action: "in" | "out") => {
    if (!staffBranch || punchState === "working") return;
    setFeedback(null);
    setPunchState("working");

    if (typeof navigator !== "undefined" && !navigator.onLine) {
      const item: OfflinePunchItem = {
        clientId: `off_${Date.now()}`,
        organizationId: snapshot.tenant.id,
        userId: activeStaff.id,
        branchId: staffBranch.id,
        action,
        timestampIso: new Date().toISOString(),
        latitude: effectiveCoords?.lat,
        longitude: effectiveCoords?.lon,
        selfieUrl: selfieDataUrl,
        deviceId,
      };
      const nextQ = await enqueueOfflinePunch(item);
      setOfflineQueue(nextQ);
      setPunchState("done");
      setTimeout(() => setPunchState("idle"), 900);
      const geoWarn =
        staffBranch.locationSet !== false && !geoCheck.allowed
          ? isAr
            ? " تحذير: أنت خارج النطاق أو GPS متوقف — ستُرفض هذه البصمة عند المزامنة."
            : " Warning: you are outside the geofence or GPS is off — this punch will be rejected on sync."
          : "";
      setFeedback({ type: "warn", text: `${t.staff.offlineQueued}${geoWarn}` });
      return;
    }

    let res: Response;
    try {
      res = await fetch("/api/attendance/punch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          userId: activeStaff.id,
          deviceId,
          latitude: effectiveCoords?.lat,
          longitude: effectiveCoords?.lon,
          selfieUrl: selfieDataUrl,
        }),
      });
    } catch {
      setPunchState("idle");
      setFeedback({
        type: "err",
        text: isAr ? "تعذّر الاتصال، حاول مرة أخرى" : "Connection failed, try again",
      });
      return;
    }

    const data = (await res.json()) as {
      ok?: boolean;
      errorCode?: string;
      distanceMeters?: number;
      retryAfterSeconds?: number;
      lateStreakWarning?: boolean;
      streakCount?: number;
      record?: { lateMinutes?: number };
    };

    if (!res.ok || !data.ok) {
      if (data.errorCode === "DEVICE_MISMATCH") {
        await loadData();
        setFeedback({
          type: "err",
          text: isAr
            ? "تم حظر البصمة: هذا الحساب مربوط بجهاز آخر. اطلب من الإدارة إعادة تعيين الجهاز."
            : "Punch blocked: Profile is bound to another device. Ask Admin to reset device.",
        });
      } else if (data.errorCode === "GPS_REQUIRED") {
        setFeedback({
          type: "err",
          text: isAr ? "GPS متوقف — فعّل إذن الموقع للبصمة." : "GPS off — enable location permission to punch.",
        });
      } else if (data.errorCode === "SHIFT_ENDED") {
        setFeedback({
          type: "err",
          text: isAr ? "انتهت المناوبة — لا يمكن تسجيل الحضور بعد نهايتها. تواصل مع الإدارة." : "Shift has ended — clock-in after shift end needs admin override.",
        });
      } else if (data.errorCode === "ALREADY_CLOCKED_OUT_TODAY") {
        setFeedback({
          type: "err",
          text: isAr ? "لقد سجّلت الانصراف اليوم بالفعل." : "You already clocked out today.",
        });
      } else if (data.errorCode === "OUTSIDE_GEOFENCE") {
        setFeedback({
          type: "err",
          text: isAr
            ? `أنت خارج النطاق الجغرافي للفرع${data.distanceMeters != null ? ` (${data.distanceMeters}م)` : ""}.`
            : `Outside branch geofence${data.distanceMeters != null ? ` (${data.distanceMeters}m away)` : ""}.`,
        });
      } else if (data.errorCode === "RATE_LIMITED") {
        setFeedback({
          type: "err",
          text: isAr
            ? `تم القفل مؤقتاً لمدة ${data.retryAfterSeconds ?? 30} ثانية.`
            : `Temporarily locked for ${data.retryAfterSeconds ?? 30}s.`,
        });
      } else {
        setFeedback({ type: "err", text: data.errorCode || "Punch failed" });
      }
      setPunchState("idle");
      return;
    }

    setSelfieDataUrl(undefined);
    setPunchState("done");
    setTimeout(() => setPunchState("idle"), 900);
    await loadData();

    if (action === "in") {
      setFeedback({
        type: data.lateStreakWarning ? "warn" : "ok",
        text: data.lateStreakWarning
          ? isAr
            ? `تم تسجيل الحضور (متأخر ${data.record?.lateMinutes ?? 0} دقيقة) — تحذير: تأخير متكرر للمرة ${data.streakCount}!`
            : `Clocked in (${data.record?.lateMinutes ?? 0}m late) — Warning: ${data.streakCount} consecutive late arrivals!`
          : isAr
            ? "تم تسجيل الحضور بنجاح"
            : "Clocked in successfully",
      });
    } else {
      setFeedback({
        type: "ok",
        text: isAr ? "تم تسجيل الانصراف بنجاح" : "Clocked out successfully",
      });
    }
  };

  const handleFieldVisit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientName.trim()) return;
    if (!coords) {
      setFeedback({ type: "err", text: isAr ? "يلزم تفعيل GPS" : "GPS location required" });
      return;
    }
    await fetch("/api/field-visits", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId: activeStaff.id,
        clientName: clientName.trim(),
        latitude: coords.lat,
        longitude: coords.lon,
        notes: visitNotes.trim(),
      }),
    });
    await loadData();
    setClientName("");
    setVisitNotes("");
    setFeedback({
      type: "ok",
      text: isAr ? "تم تسجيل الزيارة الميدانية" : "Field visit logged",
    });
  };

  const handleLeaveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!leaveReason.trim()) {
      setFeedback({ type: "err", text: isAr ? "سبب الإجازة مطلوب" : "Leave reason is required" });
      return;
    }
    if (leaveEnd < leaveStart) {
      setFeedback({ type: "err", text: isAr ? "تاريخ النهاية قبل البداية" : "End date is before start date" });
      return;
    }
    const d1 = new Date(`${leaveStart}T00:00:00Z`).getTime();
    const d2 = new Date(`${leaveEnd}T00:00:00Z`).getTime();
    const days = Math.max(1, Math.round((d2 - d1) / 86_400_000) + 1);
    const res = await fetch("/api/leaves", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId: activeStaff.id,
        leaveType,
        startDate: leaveStart,
        endDate: leaveEnd,
        daysCount: days,
        reason: leaveReason.trim(),
      }),
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      setFeedback({
        type: "err",
        text: err.error === "CLOCKED_IN_SAME_DAY"
          ? isAr ? "أنت مسجّل حضور اليوم — الإجازة لنفس اليوم للطوارئ فقط" : "You are clocked in today — same-day leave is emergency only"
          : err.error || (isAr ? "فشل إرسال الطلب" : "Leave request failed"),
      });
      return;
    }
    await loadData();
    setLeaveReason("");
    setFeedback({ type: "ok", text: isAr ? "تم إرسال طلب الإجازة" : "Leave request submitted" });
  };

  const handleSwapSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!swapTargetId) return;
    await fetch("/api/shift-swaps", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        requesterId: activeStaff.id,
        targetUserId: swapTargetId,
        shiftDate: swapDate,
        reason: swapReason || (isAr ? "تبديل مناوبة" : "Shift swap"),
      }),
    });
    await loadData();
    setSwapReason("");
    setFeedback({ type: "ok", text: isAr ? "تم إرسال طلب تبديل المناوبة" : "Shift swap requested" });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] pb-24 md:pb-8">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <BrandLogoBadge
              logoUrl={snapshot.tenant.logoUrl}
              companyName={isAr ? snapshot.tenant.nameAr : snapshot.tenant.nameEn}
              size="sm"
              priority
            />
            <div>
              <div className="text-sm font-bold text-slate-900">
                {isAr ? activeStaff.fullNameAr : activeStaff.fullNameEn}
              </div>
              <div className="text-[11px] text-slate-500">
                {staffBranch ? (isAr ? staffBranch.nameAr : staffBranch.nameEn) : ""}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isRefreshing}
              onClick={async () => {
                setIsRefreshing(true);
                const minDelay = new Promise((r) => setTimeout(r, 350));
                await Promise.all([loadData(), minDelay]);
                setIsRefreshing(false);
              }}
              className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50 disabled:opacity-60"
              aria-label={isAr ? "تحديث" : "Refresh"}
            >
              <RefreshCw className={`h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`} />
            </button>
            <ConnectivityBadge />
            <LanguageToggle />
            <button
              type="button"
              onClick={async () => {
                await fetch("/api/staff/verify-pin", { method: "DELETE" }).catch(() => undefined);
                setAuthedStaffId(null);
              }}
              className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50"
              aria-label={t.common.logout}
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-5 space-y-5">
        {/* Desktop top tabs */}
        <div className="hidden md:flex gap-2">
          {(["punch", "schedule", "history"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
                activeTab === tab
                  ? "bg-slate-900 text-white"
                  : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
              }`}
            >
              {t.nav[tab]}
            </button>
          ))}
        </div>

        {offlineQueue.length > 0 && (
          <div className="flex items-center justify-between rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
            <span>
              {t.staff.syncPending}: <strong className="tabular-nums">{offlineQueue.length}</strong>
            </span>
            <button
              type="button"
              onClick={handleSyncOffline}
              className="inline-flex items-center gap-1 rounded-lg bg-amber-900 px-3 py-1.5 font-semibold text-white"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              {t.staff.syncNow}
            </button>
          </div>
        )}

        {feedback && (
          <div
            className={`flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-xs font-medium ${
              feedback.type === "ok"
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : feedback.type === "warn"
                  ? "border-amber-200 bg-amber-50 text-amber-900"
                  : "border-rose-200 bg-rose-50 text-rose-800"
            }`}
          >
            {feedback.type === "ok" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
            ) : feedback.type === "warn" ? (
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            ) : (
              <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        {activeTab === "punch" && (
          <div className="space-y-5">
            {/* Live Clock & Primary Thumb-Zone Punch Card */}
            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="flex items-center justify-between gap-2 mb-4">
                <span className="text-xs font-medium text-slate-500">{snapshot.tenant.timezone}</span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    openShift ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-700"
                  }`}
                >
                  {openShift ? t.staff.onShift : t.staff.offDuty}
                </span>
              </div>

              <div className="text-center py-2">
                <div className="text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 tabular-nums">
                  {localTimeStr}
                </div>
                {openShift && (() => {
                  const elapsedSec = Math.max(0, Math.floor((Date.parse(nowIso) - Date.parse(openShift.clockInAt)) / 1000));
                  const hh = String(Math.floor(elapsedSec / 3600)).padStart(2, "0");
                  const mm = String(Math.floor((elapsedSec % 3600) / 60)).padStart(2, "0");
                  const ss = String(elapsedSec % 60).padStart(2, "0");
                  return (
                    <div className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800 tabular-nums">
                      <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                      <span>{isAr ? "مدة العمل الحالية:" : "Shift elapsed:"} {hh}:{mm}:{ss}</span>
                    </div>
                  );
                })()}
                <div className="mt-2 text-xs text-slate-500 tabular-nums">
                  {todayShift.isOff
                    ? isAr
                      ? "اليوم: راحة أسبوعية (OFF)"
                      : "Today: Scheduled OFF"
                    : `${todayShift.startTime} – ${todayShift.endTime}${
                        todayShift.breakStart && todayShift.breakEnd
                          ? ` (${isAr ? "استراحة" : "Break"} ${todayShift.breakStart}–${todayShift.breakEnd})`
                          : todayShift.breakWindow
                            ? ` (${isAr ? "استراحة" : "Break"} ${todayShift.breakWindow})`
                            : ""
                      }`}
                </div>
              </div>

              {/* GPS & Selfie Bar */}
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                {(() => {
                  const isOutdoorExempt = activeStaff.workMode === "outdoor" || Boolean(activeStaff.geofenceExempt);
                  return (
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium ${
                        isOutdoorExempt
                          ? effectiveCoords
                            ? "border-sky-200 bg-sky-50 text-sky-800"
                            : "border-amber-200 bg-amber-50 text-amber-800"
                          : staffBranch?.locationSet === false
                            ? "border-slate-200 bg-slate-50 text-slate-600"
                            : geoCheck.allowed && (effectiveCoords || (isDemo && simulateDemoGps))
                              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                              : "border-amber-200 bg-amber-50 text-amber-800"
                      }`}
                    >
                      <MapPin className="h-3.5 w-3.5" />
                      <span>
                        {isOutdoorExempt
                          ? !effectiveCoords && staffBranch?.locationSet !== false
                            ? gpsStatus === "locating"
                              ? isAr ? "وضع ميداني — جارٍ تحديد موقع GPS…" : "Field Mode — locating GPS…"
                              : isAr ? "وضع ميداني — فعّل GPS لتسجيل الموقع" : "Field Mode — enable GPS to log location"
                            : isAr
                              ? `وضع ميداني (${activeStaff.positionTitle || "موظف خارجي"}) — تسجيل GPS بدون قيد الفرع`
                              : `Field Mode (${activeStaff.positionTitle || "Outdoor"}) — GPS logged, geofence exempt`
                          : staffBranch?.locationSet === false
                            ? isAr
                              ? "لم تعيّن الإدارة موقع الفرع — النطاق متوقف"
                              : "Branch location not set by admin — geofence off"
                            : !effectiveCoords
                              ? gpsStatus === "locating"
                                ? isAr ? "جارٍ تحديد الموقع…" : "Locating…"
                                : isAr
                                  ? "GPS متوقف — فعّل إذن الموقع للبصمة"
                                  : "GPS off — enable location permission to punch"
                              : geoCheck.allowed
                                ? `${t.staff.insideGeofence}${geoCheck.distanceMeters !== undefined ? ` (${geoCheck.distanceMeters}${t.common.meters} / ${staffBranch?.geofenceRadiusMeters ?? 200}${t.common.meters})` : ""}`
                                : isAr
                                  ? `خارج النطاق — ${geoCheck.distanceMeters ?? "?"}م من الفرع (المسموح خلال ${staffBranch?.geofenceRadiusMeters ?? 200}م)`
                                  : `Outside — ${geoCheck.distanceMeters ?? "?"}m from branch (allowed within ${staffBranch?.geofenceRadiusMeters ?? 200}m)`}
                        {coords?.accuracy ? ` · GPS ±${Math.round(coords.accuracy)}m` : ""}
                      </span>
                    </span>
                  );
                })()}
                <button
                  type="button"
                  onClick={refreshGps}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  {isAr ? "تحديث الموقع" : "Refresh location"}
                </button>

                {isDemo && (
                  <button
                    type="button"
                    onClick={() => { setSimulateDemoGps((prev) => !prev); setFeedback(null); }}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                      simulateDemoGps
                        ? "border-sky-300 bg-sky-50 text-sky-800"
                        : "border-slate-200 bg-slate-50 text-slate-600"
                    }`}
                  >
                    <span>
                      {isAr
                        ? `وضع العرض فقط: محاكاة موقع الفرع (${simulateDemoGps ? "مفعّل" : "معطّل"})`
                        : `Demo Only: Simulate Inside-Branch GPS (${simulateDemoGps ? "ON" : "OFF"})`}
                    </span>
                  </button>
                )}

                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100">
                  <Camera className="h-3.5 w-3.5" />
                  <span>{selfieDataUrl ? (isAr ? "تم التقاط السيلفي ✓" : "Selfie Ready ✓") : t.staff.captureSelfie}</span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="user"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      if (!file) return;
                      try {
                        // Compress on-device (<=~300KB JPEG) before the
                        // punch payload / offline queue stores it.
                        const dataUrl = await compressImageFile(file, {
                          maxBytes: 300_000,
                          maxDimension: 1024,
                          format: "jpeg",
                        });
                        setSelfieDataUrl(dataUrl);
                      } catch {
                        // Unreadable/oversized image: clear rather than
                        // queue a multi-MB or invalid selfie.
                        setSelfieDataUrl(undefined);
                      }
                    }}
                  />
                </label>
              </div>

              {/* Lower Thumb-Zone Primary Action */}
              <div className="mt-6">
                {!openShift ? (
                  <button
                    type="button"
                    disabled={punchState === "working" || (staffBranch?.locationSet !== false && !geoCheck.allowed)}
                    onClick={() => handlePunch("in")}
                    className="press-squash relative w-full overflow-hidden rounded-2xl bg-emerald-600 py-4 text-base font-bold text-white shadow-sm shadow-tint-emerald transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {punchState === "working" ? (
                      <span className="inline-flex items-center gap-2">
                        <RefreshCw className="h-5 w-5 animate-spin" />
                        {isAr ? "جارٍ التسجيل..." : "Recording..."}
                      </span>
                    ) : punchState === "done" ? (
                      <span className="ring-to-check inline-flex items-center gap-2">
                        <CheckCircle2 className="h-5 w-5" />
                        {isAr ? "تم" : "Done"}
                      </span>
                    ) : (
                      t.staff.clockIn
                    )}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={punchState === "working" || (staffBranch?.locationSet !== false && !geoCheck.allowed)}
                    onClick={() => handlePunch("out")}
                    className="press-squash relative w-full overflow-hidden rounded-2xl bg-rose-600 py-4 text-base font-bold text-white shadow-sm shadow-tint-rose transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {punchState === "working" ? (
                      <span className="inline-flex items-center gap-2">
                        <RefreshCw className="h-5 w-5 animate-spin" />
                        {isAr ? "جارٍ التسجيل..." : "Recording..."}
                      </span>
                    ) : punchState === "done" ? (
                      <span className="ring-to-check inline-flex items-center gap-2">
                        <CheckCircle2 className="h-5 w-5" />
                        {isAr ? "تم" : "Done"}
                      </span>
                    ) : (
                      t.staff.clockOut
                    )}
                  </button>
                )}
              </div>
            </div>

            {openShift && (
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-slate-600">
                  {openShift.breakStartedAt
                    ? isAr ? `في استراحة منذ ${new Date(openShift.breakStartedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}` : `On break since ${new Date(openShift.breakStartedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
                    : isAr ? `الاستراحة المسجلة اليوم: ${openShift.breakMinutes ?? 0} دقيقة` : `Break recorded today: ${openShift.breakMinutes ?? 0} min`}
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await fetch("/api/attendance/break", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ action: openShift.breakStartedAt ? "end" : "start", userId: activeStaff.id }),
                    });
                    const data = (await res.json().catch(() => ({}))) as { ok?: boolean; errorCode?: string };
                    await loadData();
                    setFeedback(data.ok
                      ? { type: "ok", text: openShift.breakStartedAt ? (isAr ? "انتهت الاستراحة" : "Break ended") : (isAr ? "بدأت الاستراحة" : "Break started") }
                      : { type: "err", text: data.errorCode || "Break failed" });
                  }}
                  className="rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white hover:bg-amber-700"
                >
                  {openShift.breakStartedAt ? (isAr ? "إنهاء الاستراحة" : "End Break") : (isAr ? "بدء استراحة" : "Start Break")}
                </button>
              </div>
            )}

            {/* Field Visit Logger */}
            <form
              onSubmit={handleFieldVisit}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3"
            >
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <MapPin className="h-4 w-4 text-sky-600" />
                {t.staff.fieldVisit}
              </h3>
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  required
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder={t.staff.clientName}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900"
                />
                <input
                  type="text"
                  value={visitNotes}
                  onChange={(e) => setVisitNotes(e.target.value)}
                  placeholder={t.staff.visitNotes}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900"
                />
              </div>
              <button
                type="submit"
                className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                {t.staff.fieldVisit}
              </button>
            </form>
          </div>
        )}

        {activeTab === "schedule" && (
          <div className="space-y-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h3 className="text-sm font-bold text-slate-900 mb-3 flex items-center gap-2">
                <Calendar className="h-4 w-4" />
                {isAr ? "جدول المناوبات الأسبوعي" : "Weekly Shift Schedule"}
              </h3>
              <div className="grid gap-2 sm:grid-cols-2">
                {[6, 0, 1, 2, 3, 4, 5].map((dow) => {
                  const rule = activeStaff.weeklySchedule[dow];
                  return (
                    <div
                      key={dow}
                      className="flex items-center justify-between rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 py-2.5 text-xs"
                    >
                      <span className="font-semibold text-slate-800">
                        {isAr ? DAY_NAMES_AR[dow] : DAY_NAMES_EN[dow]}
                      </span>
                      <span className="tabular-nums text-slate-600">
                        {!rule || rule.isOff
                          ? isAr
                            ? "راحة (OFF)"
                            : "OFF"
                          : `${rule.startTime}–${rule.endTime}${rule.alternating ? " (Alt)" : ""}`}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Leave Request & Shift Swap */}
            <div className="grid gap-4 md:grid-cols-2">
              <form
                onSubmit={handleLeaveSubmit}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3"
              >
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <FileText className="h-4 w-4 text-emerald-600" />
                  {t.staff.requestLeave}
                </h3>
                <select
                  value={leaveType}
                  onChange={(e) => setLeaveType(e.target.value as LeaveType)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                >
                  <option value="annual">{isAr ? "إجازة سنوية" : "Annual Leave"}</option>
                  <option value="sick">{isAr ? "إجازة مرضية" : "Sick Leave"}</option>
                  <option value="unpaid">{isAr ? "إجازة بدون راتب" : "Unpaid Leave"}</option>
                  <option value="emergency">{isAr ? "إجازة طارئة" : "Emergency Leave"}</option>
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="date"
                    value={leaveStart}
                    onChange={(e) => setLeaveStart(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs tabular-nums"
                  />
                  <input
                    type="date"
                    value={leaveEnd}
                    min={leaveStart}
                    onChange={(e) => setLeaveEnd(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs tabular-nums"
                  />
                </div>
                <input
                  type="text"
                  required
                  value={leaveReason}
                  onChange={(e) => setLeaveReason(e.target.value)}
                  placeholder={isAr ? "السبب" : "Reason"}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  className="w-full rounded-xl bg-slate-900 py-2 text-xs font-semibold text-white"
                >
                  {t.staff.requestLeave}
                </button>
                {snapshot.leaves.filter((l) => l.userId === activeStaff.id).length === 0 && (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-[#F8FAFC] p-4 text-center">
                    <p className="text-xs text-slate-500">{isAr ? "لا توجد طلبات إجازة بعد. املأ النموذج أعلاه لإرسال أول طلب." : "No leave requests yet. Use the form above to send your first request."}</p>
                    <button type="button" onClick={() => void loadData()} className="mt-2 inline-flex min-h-[40px] items-center rounded-lg bg-slate-900 px-3 py-1.5 text-[11px] font-semibold text-white">{isAr ? "تحديث" : "Refresh"}</button>
                  </div>
                )}
                {snapshot.leaves.filter((l) => l.userId === activeStaff.id).length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <div className="text-[11px] font-semibold text-slate-500">{isAr ? "طلباتي" : "My requests"}</div>
                    {snapshot.leaves.filter((l) => l.userId === activeStaff.id).slice(0, 5).map((l) => (
                      <div key={l.id} className="flex items-center justify-between rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-700">
                        <span className="tabular-nums">{l.startDate} → {l.endDate} · {l.leaveType}</span>
                        <span className={`font-bold ${l.status === "approved" ? "text-emerald-700" : l.status === "rejected" ? "text-rose-700" : "text-amber-700"}`}>{l.status}</span>
                      </div>
                    ))}
                  </div>
                )}
              </form>

              <form
                onSubmit={handleSwapSubmit}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3"
              >
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <ArrowLeftRight className="h-4 w-4 text-sky-600" />
                  {t.staff.requestSwap}
                </h3>
                <select
                  required
                  value={swapTargetId}
                  onChange={(e) => setSwapTargetId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                >
                  <option value="">{isAr ? "اختر الزميل البديل" : "Select colleague"}</option>
                  {snapshot.employees
                    .filter((e) => e.role === "employee" && e.id !== activeStaff.id)
                    .map((e) => (
                      <option key={e.id} value={e.id}>
                        {isAr ? e.fullNameAr : e.fullNameEn}
                      </option>
                    ))}
                </select>
                <input
                  type="date"
                  value={swapDate}
                  onChange={(e) => setSwapDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs tabular-nums"
                />
                <input
                  type="text"
                  value={swapReason}
                  onChange={(e) => setSwapReason(e.target.value)}
                  placeholder={isAr ? "سبب التبديل" : "Swap reason"}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  className="w-full rounded-xl bg-slate-900 py-2 text-xs font-semibold text-white"
                >
                  {t.staff.requestSwap}
                </button>
                {snapshot.shiftSwaps.filter((s) => s.requesterId === activeStaff.id || s.targetUserId === activeStaff.id).length === 0 && (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-[#F8FAFC] p-4 text-center">
                    <p className="text-xs text-slate-500">{isAr ? "لا توجد طلبات تبديل بعد. اختر زميلاً أعلاه لإرسال أول طلب." : "No swap requests yet. Pick a colleague above to send your first request."}</p>
                    <button type="button" onClick={() => void loadData()} className="mt-2 inline-flex min-h-[40px] items-center rounded-lg bg-slate-900 px-3 py-1.5 text-[11px] font-semibold text-white">{isAr ? "تحديث" : "Refresh"}</button>
                  </div>
                )}
                {snapshot.shiftSwaps.filter((s) => s.requesterId === activeStaff.id || s.targetUserId === activeStaff.id).length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <div className="text-[11px] font-semibold text-slate-500">{isAr ? "طلبات التبديل" : "My swap requests"}</div>
                    {snapshot.shiftSwaps
                      .filter((s) => s.requesterId === activeStaff.id || s.targetUserId === activeStaff.id)
                      .slice(0, 5)
                      .map((s) => (
                        <div key={s.id} className="flex items-center justify-between rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-700">
                          <span className="tabular-nums">{s.shiftDate} · {s.reason}</span>
                          <span className={`font-bold ${s.status === "approved" ? "text-emerald-700" : s.status === "rejected" ? "text-rose-700" : "text-amber-700"}`}>{s.status}</span>
                        </div>
                      ))}
                  </div>
                )}
              </form>
            </div>
          </div>
        )}

        {activeTab === "history" && (() => {
          const totalLateMins = myRecords.reduce((acc, r) => acc + (r.lateMinutes || 0), 0);
          const totalOtMins = myRecords.reduce((acc, r) => acc + (r.overtimeMinutes || 0), 0);
          const latestFinalizedRun = snapshot.payrollRuns.find((r) => r.status === "finalized") ?? snapshot.payrollRuns[0];
          const myPayslipItem = latestFinalizedRun?.items.find((item) => item.userId === activeStaff.id);

          return (
            <div className="space-y-4">
              {/* Monthly Summary Cards */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-2xl border border-slate-200 bg-white p-3.5 text-start shadow-xs">
                  <div className="text-[11px] font-medium text-slate-500">{isAr ? "أيام الحضور" : "Days Worked"}</div>
                  <div className="mt-1 text-xl font-bold text-slate-900 tabular-nums">{myRecords.length}</div>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-3.5 text-start shadow-xs">
                  <div className="text-[11px] font-medium text-slate-500">{isAr ? "دقائق التأخير" : "Late Mins"}</div>
                  <div className="mt-1 text-xl font-bold text-amber-700 tabular-nums">{totalLateMins}m</div>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-3.5 text-start shadow-xs">
                  <div className="text-[11px] font-medium text-slate-500">{isAr ? "العمل الإضافي" : "Overtime"}</div>
                  <div className="mt-1 text-xl font-bold text-emerald-700 tabular-nums">{(totalOtMins / 60).toFixed(1)}h</div>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <History className="h-4 w-4" />
                    {isAr ? "سجل حضوري الشخصي" : "My Attendance History"}
                  </h3>
                  {myPayslipItem && latestFinalizedRun && (
                    <button
                      type="button"
                      onClick={() => setShowPayslipModal(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                      <FileText className="h-3.5 w-3.5 text-sky-400" />
                      <span>{isAr ? "عرض قسيمة الراتب" : "View Payslip"}</span>
                    </button>
                  )}
                </div>
                <div className="space-y-2">
                  {myRecords.length === 0 && (
                    <div className="rounded-xl border border-dashed border-slate-300 bg-[#F8FAFC] p-4 text-center">
                      <p className="text-xs text-slate-500">{isAr ? "لا توجد سجلات حضور بعد. سجّل حضورك من تبويب البصمة." : "No attendance records yet. Clock in from the punch tab."}</p>
                      <button type="button" onClick={() => setActiveTab("punch")} className="mt-2 inline-flex min-h-[40px] items-center rounded-lg bg-slate-900 px-3 py-1.5 text-[11px] font-semibold text-white">{isAr ? "الذهاب إلى البصمة" : "Go to punch"}</button>
                    </div>
                  )}
                  {myRecords.map((rec) => (
                    <div
                      key={rec.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-[#F8FAFC] p-3 text-xs"
                    >
                      <div>
                        <div className="font-bold text-slate-900 tabular-nums">{rec.workDate}</div>
                        <div className="text-slate-500 tabular-nums">
                          {new Date(rec.clockInAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                          {" → "}
                          {rec.clockOutAt
                            ? new Date(rec.clockOutAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
                            : "—"}
                        </div>
                      </div>
                      <StatusPill
                        status={rec.status}
                        extra={rec.lateMinutes > 0 ? `+${rec.lateMinutes}m` : undefined}
                      />
                    </div>
                  ))}
                </div>
              </div>

              {showPayslipModal && myPayslipItem && latestFinalizedRun && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
                  <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                      <div>
                        <h4 className="text-base font-bold text-slate-900">
                          {isAr ? "قسيمة الراتب الشهرية" : "Monthly Payslip"}
                        </h4>
                        <p className="text-xs text-slate-500 tabular-nums">
                          {isAr ? snapshot.tenant.nameAr : snapshot.tenant.nameEn} · {latestFinalizedRun.periodMonth}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => window.print()}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        <span>{isAr ? "طباعة" : "Print"}</span>
                      </button>
                    </div>
                    <div className="space-y-2 text-xs">
                      <div className="flex justify-between">
                        <span className="text-slate-500">{isAr ? "الموظف" : "Employee"}</span>
                        <span className="font-bold text-slate-900">{isAr ? myPayslipItem.fullNameAr : myPayslipItem.fullNameEn}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">{isAr ? "الراتب الأساسي" : "Base Salary"}</span>
                        <span className="font-semibold tabular-nums">{myPayslipItem.baseSalary.toFixed(3)} BD</span>
                      </div>
                      <div className="flex justify-between text-emerald-700">
                        <span>{isAr ? "العمل الإضافي والمكافآت" : "Overtime & Bonuses"}</span>
                        <span className="font-semibold tabular-nums">+{(myPayslipItem.overtimePay + myPayslipItem.bonuses).toFixed(3)} BD</span>
                      </div>
                      <div className="flex justify-between text-rose-700">
                        <span>{isAr ? "الخصومات (تأخير/إجازات)" : "Deductions (Late/Unpaid)"}</span>
                        <span className="font-semibold tabular-nums">-{(myPayslipItem.lateDeductions + myPayslipItem.unpaidLeaveDeductions + myPayslipItem.manualDeductions).toFixed(3)} BD</span>
                      </div>
                      <div className="flex justify-between border-t border-slate-200 pt-2.5 text-sm font-extrabold text-slate-900">
                        <span>{isAr ? "صافي الراتب" : "Net Pay"}</span>
                        <span className="tabular-nums">{myPayslipItem.netPay.toFixed(3)} BD</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowPayslipModal(false)}
                      className="w-full rounded-xl bg-slate-900 py-2.5 text-xs font-semibold text-white"
                    >
                      {isAr ? "إغلاق" : "Close"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })()}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]">
        <div className="grid grid-cols-3">
          {(
            [
              { id: "punch", icon: Clock, label: t.nav.punch },
              { id: "schedule", icon: Calendar, label: t.nav.schedule },
              { id: "history", icon: History, label: t.nav.history },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center justify-center py-2.5 text-[11px] font-semibold ${
                activeTab === item.id ? "text-slate-900" : "text-slate-400"
              }`}
            >
              <item.icon className="h-5 w-5 mb-0.5" />
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}
