"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CalendarClock,
  Check,
  ChevronDown,
  Clock,
  FileSpreadsheet,
  LayoutDashboard,
  Loader2,
  LogOut,
  MapPin,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Users,
  Webhook,
} from "lucide-react";
import { useLocale } from "@/components/providers/LocaleProvider";
import { BrandLogoBadge } from "@/components/ui/BrandLogoBadge";
import { LanguageToggle } from "@/components/ui/LanguageToggle";
import { SiteFooter } from "@/components/ui/SiteFooter";
import { COUNTRY_CURRENCIES, formatConvertedPrice } from "@/core/currency";

export default function LandingPage() {
  const { locale, currency, setCurrency, t } = useLocale();
  const router = useRouter();
  const [billingCycle, setBillingCycle] = useState<"monthly" | "yearly">("monthly");
  const [loadingDemo, setLoadingDemo] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [heroPreviewRole, setHeroPreviewRole] = useState<"admin" | "staff">("admin");
  const [roiStaffCount, setRoiStaffCount] = useState(15);
  const [roiLateMins, setRoiLateMins] = useState(12);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const isAr = locale === "ar";
  const ArrowIcon = isAr ? ArrowLeft : ArrowRight;

  const syncSession = async () => {
    try {
      const r = await fetch("/api/auth/session", { cache: "no-store" });
      if (!r.ok) {
        setIsAuthenticated(false);
        return;
      }
      const d = (await r.json()) as { authenticated?: boolean };
      setIsAuthenticated(Boolean(d?.authenticated));
    } catch {
      setIsAuthenticated(false);
    }
  };

  useEffect(() => {
    syncSession();
    const onPageShow = () => syncSession();
    window.addEventListener("pageshow", onPageShow);
    window.addEventListener("focus", onPageShow);
    return () => {
      window.removeEventListener("pageshow", onPageShow);
      window.removeEventListener("focus", onPageShow);
    };
  }, []);

  const [demoEnabled, setDemoEnabled] = useState(true);
  const [demoError, setDemoError] = useState<string | null>(null);

  useEffect(() => {
    try {
      if (window.localStorage.getItem("dawamin_has_company") === "1") {
        setDemoEnabled(false);
        return;
      }
    } catch {
      // ignore
    }
    fetch("/api/auth/demo", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { enabled?: boolean }) => {
        if (typeof d.enabled === "boolean") setDemoEnabled(d.enabled);
      })
      .catch(() => undefined);
  }, []);

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setIsAuthenticated(false);
    router.refresh();
  };

  const handleStartDemo = async () => {
    setLoadingDemo(true);
    setDemoError(null);
    try {
      const res = await fetch("/api/auth/demo", { method: "POST", cache: "no-store" });
      if (res.ok) {
        window.location.assign("/app");
      } else {
        const d = (await res.json().catch(() => ({}))) as { error?: string };
        setDemoError(
          d.error ||
            (isAr ? "العرض المباشر غير متاح حالياً" : "Live Demo preview is currently unavailable")
        );
        setLoadingDemo(false);
      }
    } catch {
      setDemoError(isAr ? "تعذر الاتصال بالخادم" : "Network error");
      setLoadingDemo(false);
    }
  };

  const features = [
    {
      icon: MapPin,
      title: isAr ? "حضور GPS وسياج جغرافي" : "GPS & Geofencing",
      desc: isAr
        ? "تحقق دقيق من تواجد الموظف داخل نطاق الفرع مع خيار التقاط سيلفي."
        : "Configurable branch geofence radius with optional verification selfie.",
    },
    {
      icon: ShieldCheck,
      title: isAr ? "قفل الجهاز لمنع التلاعب" : "Anti-Buddy-Punching",
      desc: isAr
        ? "ربط 1-لـ-1 بين حساب الموظف وهاتفه مع تنبيه أمني فوري للإدارة."
        : "1-to-1 device binding blocks proxy punches and alerts managers.",
    },
    {
      icon: CalendarClock,
      title: isAr ? "مناوبات مرنة وتبديل الشفت" : "Split & Rotating Shifts",
      desc: isAr
        ? "دعم الدوام القياسي، الفترتين ببصمة واحدة، الليلي، والمناوبات المتناوبة."
        : "Standard, single-punch split shifts, overnight, and bi-weekly rotations.",
    },
    {
      icon: FileSpreadsheet,
      title: isAr ? "رواتب آلية + استيراد ZKTeco" : "Automated Payroll & ZKTeco",
      desc: isAr
        ? "احتساب تلقائي للإضافي والتأخير والإجازات مع قسائم رواتب PDF/CSV."
        : "Auto-calculate overtime, deductions, unpaid leaves, and ZKTeco CSV logs.",
    },
    {
      icon: Users,
      title: isAr ? "بوابة موظفين تعمل أوفلاين" : "Offline-First PWA",
      desc: isAr
        ? "طابور بصمات محلي في IndexedDB يزامن تلقائياً فور عودة الإنترنت."
        : "Queues punches offline in IndexedDB and auto-syncs when online.",
    },
    {
      icon: Webhook,
      title: isAr ? "ربط ERP عبر API و Webhooks" : "REST API & ERP Webhooks",
      desc: isAr
        ? "مزامنة فورية مع Odoo و Xero و Daftra لأحداث الحضور والرواتب."
        : "Real-time outbound webhooks for Odoo, Xero, and Daftra integrations.",
    },
  ];

  const tiers = [
    {
      id: "starter",
      name: isAr ? "دوامين الأساسية (Dawamin Core)" : "Dawamin Core",
      offerBadge: isAr
        ? `عرض الإطلاق: خصم ${formatConvertedPrice(10, currency)}`
        : `Launch Offer: ${formatConvertedPrice(10, currency)} OFF`,
      originalPrice: formatConvertedPrice(billingCycle === "monthly" ? 19.9 : 228.8, currency),
      price: formatConvertedPrice(billingCycle === "monthly" ? 9.9 : 108.8, currency),
      sub:
        billingCycle === "monthly"
          ? isAr
            ? "شهرياً • حتى 10 موظفين وموقعين (تجربة 3 أيام)"
            : "per month • up to 10 staff & 2 locations (3-day trial)"
          : isAr
            ? `سنوياً • وفر ${formatConvertedPrice(10, currency)} إضافية • حتى 10 موظفين وموقعين`
            : `per year • Save ${formatConvertedPrice(10, currency)} extra • up to 10 staff & 2 locations`,
      highlight: false,
      perStaff: isAr
        ? `≈ ${formatConvertedPrice(0.99, currency)} / موظف عند اكتمال 10 موظفين`
        : `≈ ${formatConvertedPrice(0.99, currency)} / staff at full 10-staff capacity`,
      href: "/signup",
      cta: t.startTrial,
      bullets: isAr
        ? ["حتى 10 موظفين وفرعين", "تسجيل حضور GPS وسياج جغرافي", "مناوبات مرنة وإجازات وتقارير CSV"]
        : ["Up to 10 staff & 2 locations", "GPS attendance & geofencing", "Flexible shifts, leaves & CSV exports"],
    },
    {
      id: "pro",
      name: isAr ? "دوامين للأعمال (Dawamin Business)" : "Dawamin Business",
      offerBadge: isAr
        ? `عرض الإطلاق: خصم ${formatConvertedPrice(10, currency)}`
        : `Launch Offer: ${formatConvertedPrice(10, currency)} OFF`,
      originalPrice: formatConvertedPrice(billingCycle === "monthly" ? 29.9 : 348.8, currency),
      price: formatConvertedPrice(billingCycle === "monthly" ? 19.9 : 228.8, currency),
      sub:
        billingCycle === "monthly"
          ? isAr
            ? "شهرياً • حتى 25 موظفاً و 5 مواقع"
            : "per month • up to 25 staff & 5 locations"
          : isAr
            ? `سنوياً • وفر ${formatConvertedPrice(10, currency)} إضافية • حتى 25 موظفاً و 5 مواقع`
            : `per year • Save ${formatConvertedPrice(10, currency)} extra • up to 25 staff & 5 locations`,
      highlight: true,
      perStaff: isAr
        ? `≈ ${formatConvertedPrice(0.8, currency)} / موظف عند اكتمال 25 موظفاً — الأقل لكل موظف`
        : `≈ ${formatConvertedPrice(0.8, currency)} / staff at full 25-staff capacity — lowest per staff`,
      href: "/signup",
      cta: t.startTrial,
      bullets: isAr
        ? ["حتى 25 موظفاً و 5 مواقع + ملصق QR", "محرك الرواتب الآلي وقسائم PDF + WPS", "وضع الكشك + السيلفي و API/Webhooks"]
        : ["Up to 25 staff & 5 locations + QR posters", "Automated payroll, payslips & WPS CSV", "Branch Kiosk, selfie check-in & API/Webhooks"],
    },
    {
      id: "enterprise",
      name: isAr ? "دوامين للمؤسسات (Dawamin Enterprise)" : "Dawamin Enterprise",
      offerBadge: isAr ? "40+ موظف / مواقع غير محدودة" : "40+ staff / unlimited locations",
      originalPrice: null as string | null,
      price: t.custom,
      sub: isAr ? "حلول مخصصة للمؤسسات الكبرى والشبكات متعددة الفروع" : "Custom pricing • 40+ staff / unlimited locations",
      highlight: false,
      perStaff: null as string | null,
      href: "mailto:qbitbid@muse.ai?subject=Dawamin%20Enterprise%20Inquiry",
      cta: isAr ? "تواصل مع المبيعات" : "Contact Sales",
      bullets: isAr
        ? ["40+ موظف وفروع غير محدودة", "دخول موحد SSO / SAML واتفاقية SLA", "تكامل ERP مخصص ودعم أولوية"]
        : ["40+ staff & unlimited locations", "SSO / SAML & custom SLAs", "Dedicated tenant config & priority support"],
    },
  ];

  return (
    <div className="min-h-screen flex flex-col animate-page-enter">
      <div className="scroll-progress-bar" aria-hidden="true" />
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5 sm:gap-3">
            <BrandLogoBadge companyName={t.brandName} size="md" priority />
            <div className="flex flex-col justify-center">
              <span className="text-base font-bold text-slate-900 leading-tight">{t.brandName}</span>
              <span className="hidden sm:block text-xs text-slate-500 leading-tight mt-0.5">{t.brandSub}</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <LanguageToggle />
            {isAuthenticated ? (
              <>
                <a
                  href="/app"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-slate-800"
                >
                  <LayoutDashboard className="h-4 w-4" />
                  <span>{isAr ? "لوحة التحكم" : "Dashboard"}</span>
                </a>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{t.common.logout}</span>
                </button>
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {t.signIn}
                </Link>
                <Link
                  href="/signup"
                  className="hidden sm:inline-flex rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
                >
                  {t.signUp}
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden border-b border-slate-200/70 bg-gradient-to-b from-white via-slate-50/70 to-[#F8FAFC]">
        {/* Ambient background orbs (compositor-friendly, contained by overflow-hidden) */}
        <div aria-hidden="true" className="pointer-events-none absolute -top-24 start-1/4 h-72 w-72 rounded-full bg-sky-200/40 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-24 end-1/4 h-72 w-72 rounded-full bg-emerald-200/35 blur-3xl" />

        <div className="relative mx-auto w-full max-w-7xl px-4 py-12 sm:px-6 lg:py-20">
          <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
            {/* Hero Copy */}
            <div className="lg:col-span-6 text-start">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-800 mb-5">
                <Sparkles className="h-3.5 w-3.5" />
                {t.heroBadge}
              </span>
              <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-slate-900 leading-[1.15]">
                {t.heroTitle}
              </h1>
              <p className="mt-4 text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
                {t.heroSubtitle}
              </p>

              <div className="mt-8 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                {isAuthenticated ? (
                  <a
                    href="/app"
                    className="inline-flex items-center justify-center gap-2 rounded-2xl bg-slate-900 px-6 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 active:scale-[0.98]"
                  >
                    <LayoutDashboard className="h-4 w-4 text-sky-400" />
                    <span>{isAr ? "الذهاب إلى لوحة التحكم" : "Go to Dashboard"}</span>
                    <ArrowIcon className="h-4 w-4" />
                  </a>
                ) : (
                  <>
                    {demoEnabled && (
                      <button
                        type="button"
                        onClick={handleStartDemo}
                        disabled={loadingDemo}
                        className="inline-flex items-center justify-center gap-2 rounded-2xl bg-slate-900 px-6 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 active:scale-[0.98] disabled:opacity-70"
                      >
                        {loadingDemo ? (
                          <Loader2 className="h-4 w-4 animate-spin text-sky-400" />
                        ) : (
                          <Clock className="h-4 w-4 text-sky-400" />
                        )}
                        <span>{loadingDemo ? (isAr ? "جارٍ تجهيز العرض..." : "Launching Demo...") : t.tryDemo}</span>
                        <ArrowIcon className="h-4 w-4" />
                      </button>
                    )}
                    <Link
                      href="/signup"
                      className="inline-flex items-center justify-center gap-2 rounded-2xl border border-slate-300 bg-white px-6 py-3.5 text-sm font-semibold text-slate-800 shadow-xs transition hover:bg-slate-50 active:scale-[0.98]"
                    >
                      <Building2 className="h-4 w-4 text-emerald-600" />
                      <span>{t.startTrial}</span>
                    </Link>
                  </>
                )}
              </div>

              {demoError && (
                <div className="mt-4 max-w-md rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-medium text-rose-700">
                  {demoError}
                </div>
              )}
              <p className="mt-3.5 text-xs text-slate-500">{t.demoBanner}</p>
              {/* RACE Act step + open loop: small step before Convert; question answered by the 3-step section below */}
              <p className="mt-4 max-w-xl text-sm font-medium text-slate-700">
                {isAr
                  ? "ما زلت تطارد جداول الحضور عبر واتساب؟ ابدأ بالعرض المباشر — بدون تسجيل — وشاهد كيف يتحول تسجيل الحضور إلى كشف راتب في 3 خطوات."
                  : "Still chasing timesheets on WhatsApp? Start with the live demo — no signup — and see how a clock-in becomes a payslip in 3 steps below."}
              </p>
              {/* Theory of planned behavior: perceived control, honest terms only */}
              <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs font-medium text-slate-600">
                {[
                  isAr ? "بالعربية أولاً" : "Arabic-first",
                  isAr ? "يعمل بدون إنترنت" : "Works offline",
                  isAr ? "تجربة مجانية 3 أيام" : "3-day free trial",
                  isAr ? "مصمم لفرق البحرين والخليج" : "Built for Bahrain & Gulf teams",
                ].map((item) => (
                  <li key={item} className="inline-flex items-center gap-1.5">
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Hero Floating Live Preview Showcase */}
            <div className="lg:col-span-6">
              <div className="relative mx-auto max-w-lg sm:py-6">
                {/* Interactive Role Switcher */}
                <div className="mb-3 flex justify-center sm:justify-end">
                  <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white/95 p-1 shadow-xs">
                    <button
                      type="button"
                      onClick={() => setHeroPreviewRole("admin")}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                        heroPreviewRole === "admin"
                          ? "bg-slate-900 text-white shadow-xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      <LayoutDashboard className="h-3.5 w-3.5" />
                      <span>{isAr ? "لوحة الإدارة" : "Admin Board"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setHeroPreviewRole("staff")}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                        heroPreviewRole === "staff"
                          ? "bg-slate-900 text-white shadow-xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      <Smartphone className="h-3.5 w-3.5" />
                      <span>{isAr ? "بوابة الموظف" : "Staff Mobile"}</span>
                    </button>
                  </div>
                </div>

                {/* Main Elevated Attendance Card */}
                <div className="rounded-3xl border border-slate-200/90 bg-white/95 p-5 sm:p-6 shadow-xl shadow-slate-200/60 backdrop-blur-sm">
                  {heroPreviewRole === "admin" ? (
                    <>
                      <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-4">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-700 border border-sky-100">
                            <Building2 className="h-4 w-4" />
                          </div>
                          <div className="min-w-0 text-start">
                            <p className="truncate text-sm font-bold text-slate-900">
                              {isAr ? "المقر الرئيسي • البحرين" : "Main Office • Bahrain"}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {isAr ? "مزامنة فورية للحضور" : "Real-time Shift Sync"}
                            </p>
                          </div>
                        </div>
                        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                          {isAr ? "مباشر" : "Live"}
                        </span>
                      </div>

                      <div className="mt-4 space-y-3">
                        <div className="flex items-center justify-between rounded-2xl border border-slate-100 bg-slate-50/80 px-4 py-3">
                          <div className="flex items-center gap-3">
                            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white">
                              S1
                            </div>
                            <div className="text-start">
                              <p className="text-sm font-semibold text-slate-900">
                                {isAr ? "الموظف ١ — مناوبة صباحية" : "Staff 1 — Morning Shift"}
                              </p>
                              <p className="text-xs text-slate-500 tabular-nums">09:00 – 18:00</p>
                            </div>
                          </div>
                          <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-semibold text-emerald-800">
                            {isAr ? "في الوقت" : "ON TIME"}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <div className="rounded-2xl border border-slate-100 bg-white p-3.5 text-start shadow-2xs">
                            <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                              <Clock className="h-3.5 w-3.5 text-sky-600" />
                              <span>{isAr ? "وقت الحضور" : "Clocked In"}</span>
                            </div>
                            <p className="mt-1 text-lg font-bold text-slate-900 tabular-nums">08:54:12</p>
                          </div>
                          <div className="rounded-2xl border border-slate-100 bg-white p-3.5 text-start shadow-2xs">
                            <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                              <MapPin className="h-3.5 w-3.5 text-emerald-600" />
                              <span>{isAr ? "النطاق الجغرافي" : "Geofence"}</span>
                            </div>
                            <p className="mt-1 text-sm font-bold text-emerald-700">
                              {isAr ? "داخل الفرع (١٨م)" : "Inside (18m)"}
                            </p>
                          </div>
                        </div>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-4">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-100">
                            <Smartphone className="h-4 w-4" />
                          </div>
                          <div className="min-w-0 text-start">
                            <p className="truncate text-sm font-bold text-slate-900">
                              {isAr ? "بوابة الموظف • تسجيل سريع" : "Staff Portal • Quick Punch"}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {isAr ? "جهاز موثق • رقم سري ٤ أرقام" : "Bound Device • 4-Digit PIN"}
                            </p>
                          </div>
                        </div>
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-sky-50 border border-sky-200 px-2.5 py-1 text-[11px] font-semibold text-sky-700 tabular-nums">
                          09:00 – 21:00
                        </span>
                      </div>

                      <div className="mt-4 space-y-3">
                        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-start">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold text-emerald-800">
                              {isAr ? "تم تسجيل الحضور بنجاح" : "Shift Active • Elapsed"}
                            </span>
                            <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                              {isAr ? "GPS موثق" : "GPS Verified"}
                            </span>
                          </div>
                          <p className="mt-1.5 text-2xl font-extrabold text-slate-900 tabular-nums">
                            03:42:18
                          </p>
                          <p className="mt-1 text-[11px] text-slate-600">
                            {isAr ? "استراحة الوردية: ١٣:٠٠ – ١٦:٠٠" : "Split Break Window: 13:00 – 16:00"}
                          </p>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                          <div className="rounded-xl border border-slate-200 bg-slate-900 px-3 py-2.5 text-center text-xs font-semibold text-white">
                            {isAr ? "بدء الاستراحة" : "Start Break"}
                          </div>
                          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-center text-xs font-semibold text-rose-700">
                            {isAr ? "تسجيل الانصراف" : "Punch Out"}
                          </div>
                        </div>
                      </div>
                    </>
                  )}
                </div>

                {/* Floating Cards (grid on mobile, floating pills on sm+) */}
                <div className="mt-3 grid grid-cols-2 gap-2.5 sm:mt-0 sm:block">
                  <div className="animate-float-slow rounded-2xl border border-emerald-200/90 bg-white px-3.5 py-2.5 shadow-lg shadow-slate-200/70 sm:absolute sm:top-9 sm:end-4">
                    <div className="flex items-center gap-2">
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                        <ShieldCheck className="h-4 w-4" />
                      </div>
                      <div className="text-start">
                        <p className="text-[11px] font-bold text-slate-900">
                          {isAr ? "قفل الجهاز 1:1" : "1-to-1 Device Lock"}
                        </p>
                        <p className="text-[10px] text-emerald-700 font-medium">
                          {isAr ? "منع التحضير بالإنابة" : "Anti-Buddy-Punch"}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="animate-float-delayed rounded-2xl border border-sky-200/90 bg-white px-3.5 py-2.5 shadow-lg shadow-slate-200/70 sm:absolute sm:-bottom-4 sm:start-4">
                    <div className="flex items-center gap-2">
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-sky-600">
                        <FileSpreadsheet className="h-4 w-4" />
                      </div>
                      <div className="text-start">
                        <p className="text-[11px] font-bold text-slate-900">
                          {isAr ? "كشف الرواتب جاهز" : "Payroll Ready"}
                        </p>
                        <p className="text-[10px] text-sky-700 font-medium tabular-nums">
                          {isAr ? "د.ب • مزامنة ١٠٠٪" : "BHD • 100% Synced"}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* GCC Trust & Industry Strip */}
      <section className="border-b border-slate-200/70 bg-white/80 py-5 px-4 sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 sm:flex-row">
          <p className="text-xs font-semibold text-slate-600 text-center sm:text-start">
            {isAr
              ? "مصمم لبيئة العمل في البحرين والخليج • توقيت Asia/Bahrain • كشوف رواتب بالدينار البحريني"
              : "Built for Bahrain & GCC Operations • Asia/Bahrain UTC+3 • BHD Payroll Ready"}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {(isAr
              ? ["المتاجر والمقاهي", "العيادات الطبية", "المقاولات والفرق الميدانية", "المستودعات"]
              : ["Retail & Cafés", "Clinics", "Field & Contracting", "Warehouses"]
            ).map((sector) => (
              <span
                key={sector}
                className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-medium text-slate-700"
              >
                {sector}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* 3-Step Workflow Strip */}
      <section className="mx-auto w-full max-w-7xl px-4 pt-14 pb-6 sm:px-6 lg:pt-20">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-bold uppercase tracking-wider text-sky-700">
            {isAr ? "كيف يعمل دوامين" : "How Dawamin Works"}
          </p>
          <h2 className="mt-2 text-2xl sm:text-3xl font-bold text-slate-900">
            {isAr ? "من تسجيل الموظف إلى كشف الراتب في 3 خطوات" : "From Staff Check-In to Payroll in 3 Steps"}
          </h2>
        </div>

        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {[
            {
              step: "01",
              title: isAr ? "أنشئ الشركة والفروع" : "Set Up Company & Branches",
              desc: isAr
                ? "اضبط الورديات العادية والمنقسمة، وفترات السماح، ونطاق الموقع الجغرافي لكل فرع."
                : "Configure standard or split shifts, grace periods, and branch geofence radius in minutes.",
              icon: Building2,
            },
            {
              step: "02",
              title: isAr ? "تحضير ذكي وموثق" : "Verified PIN & GPS Punch",
              desc: isAr
                ? "يسجل الموظف حضوره بالرمز الشخصي من جهازه المربوط مع دعم الطابور دون إنترنت."
                : "Staff punch in with their personal PIN from their bound phone, even offline.",
              icon: MapPin,
            },
            {
              step: "03",
              title: isAr ? "تنبيهات ورواتب تلقائية" : "Alerts & Automated Payroll",
              desc: isAr
                ? "رصد التأخير المتكرر، اعتماد الإجازات، وتصدير كشوف الرواتب بالدينار البحريني."
                : "Catch consecutive lateness early, approve leaves, and export itemized BHD payroll.",
              icon: CalendarClock,
            },
          ].map((item) => {
            const StepIcon = item.icon;
            return (
              <div
                key={item.step}
                className="scroll-reveal relative rounded-2xl border border-slate-200 bg-white p-6 shadow-xs transition hover:border-slate-300 hover:shadow-md"
              >
                <div className="flex items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-white">
                    <StepIcon className="h-5 w-5 text-sky-400" />
                  </div>
                  <span className="text-2xl font-extrabold text-slate-200 tabular-nums">{item.step}</span>
                </div>
                <h3 className="mt-4 text-base font-bold text-slate-900">{item.title}</h3>
                <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">{item.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Features Grid */}
      <section className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-6 lg:py-16">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((f) => (
            <div
              key={f.title}
              className="scroll-reveal rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition duration-200 hover:-translate-y-1 hover:border-slate-300 hover:shadow-md"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-900 mb-3">
                <f.icon className="h-5 w-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900">{f.title}</h3>
              <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Pricing */}
      <section className="border-t border-slate-200 bg-white py-14 px-4 sm:px-6">
        <div className="mx-auto max-w-7xl">
          <div className="scroll-reveal text-center max-w-2xl mx-auto">
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900">{t.pricingTitle}</h2>
            <p className="mt-2 text-sm sm:text-base text-slate-600">{t.pricingSubtitle}</p>

            <div className="mt-6 flex flex-col items-center gap-3">
              <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setBillingCycle("monthly")}
                  className={`rounded-lg px-4 py-1.5 text-xs font-semibold transition ${
                    billingCycle === "monthly" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
                  }`}
                >
                  {t.monthly}
                </button>
                <button
                  type="button"
                  onClick={() => setBillingCycle("yearly")}
                  className={`rounded-lg px-4 py-1.5 text-xs font-semibold transition ${
                    billingCycle === "yearly" ? "bg-white text-slate-900 shadow-xs" : "text-slate-600"
                  }`}
                >
                  {t.yearly}
                </button>
              </div>

              {/* Currency Selector with Country Flags */}
              <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
                {COUNTRY_CURRENCIES.map((c) => (
                  <button
                    key={c.code}
                    type="button"
                    onClick={() => setCurrency(c.code)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition ${
                      currency === c.code
                        ? "border-slate-900 bg-slate-900 text-white shadow-xs"
                        : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    <span aria-hidden="true">{c.flag}</span>
                    <span>{c.code}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {tiers.map((tier) => (
              <div
                key={tier.id}
                className={`scroll-reveal flex flex-col justify-between rounded-2xl border p-6 transition duration-200 hover:-translate-y-1 hover:shadow-md ${
                  tier.highlight
                    ? "border-slate-900 bg-slate-900 text-white shadow-lg"
                    : "border-slate-200 bg-[#F8FAFC] text-slate-900"
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-base font-bold">{tier.name}</h3>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        tier.highlight
                          ? "bg-emerald-500/20 text-emerald-300 border border-emerald-400/30"
                          : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                      }`}
                    >
                      {tier.offerBadge}
                    </span>
                  </div>
                  <div className="mt-3 flex items-baseline gap-2.5">
                    {tier.originalPrice && (
                      <span
                        className={`text-base font-semibold line-through tabular-nums ${
                          tier.highlight ? "text-slate-400" : "text-slate-400"
                        }`}
                      >
                        {tier.originalPrice}
                      </span>
                    )}
                    <span className="text-3xl font-bold tabular-nums">{tier.price}</span>
                  </div>
                  <p className={`mt-1 text-xs ${tier.highlight ? "text-slate-300" : "text-slate-500"}`}>
                    {tier.sub}
                  </p>
                  {tier.perStaff && (
                    <p className={`mt-1 text-xs font-semibold tabular-nums ${tier.highlight ? "text-emerald-300" : "text-emerald-700"}`}>
                      {tier.perStaff}
                    </p>
                  )}
                  <ul className="mt-5 space-y-2.5 text-sm">
                    {tier.bullets.map((b) => (
                      <li key={b} className="flex items-start gap-2">
                        <Check
                          className={`h-4 w-4 mt-0.5 shrink-0 ${
                            tier.highlight ? "text-emerald-400" : "text-emerald-600"
                          }`}
                        />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {tier.href.startsWith("mailto:") ? (
                  <a
                    href={tier.href}
                    className="mt-6 inline-flex items-center justify-center rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-slate-800"
                  >
                    {tier.cta}
                  </a>
                ) : (
                  <Link
                    href={tier.href}
                    className={`mt-6 inline-flex items-center justify-center rounded-xl px-4 py-2.5 text-xs font-semibold transition ${
                      tier.highlight
                        ? "bg-white text-slate-900 hover:bg-slate-100"
                        : "bg-slate-900 text-white hover:bg-slate-800"
                    }`}
                  >
                    {tier.cta}
                  </Link>
                )}
              </div>
            ))}
          </div>

          {/* Plan Comparison Table */}
          <div className="scroll-reveal mt-12 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-5 sm:p-6">
            <h3 className="text-base font-bold text-slate-900">
              {isAr ? "مقارنة سريعة للباقات" : "Quick Plan Comparison"}
            </h3>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[540px] text-start text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2.5 pe-4 font-semibold text-start">{isAr ? "الميزة" : "Feature"}</th>
                    <th className="py-2.5 px-3 font-semibold text-center">
                      {isAr ? `الأساسية (${formatConvertedPrice(9.9, currency)})` : `Dawamin Core (${formatConvertedPrice(9.9, currency)})`}
                    </th>
                    <th className="py-2.5 px-3 font-semibold text-center text-slate-900">
                      {isAr ? `الأعمال (${formatConvertedPrice(19.9, currency)})` : `Dawamin Business (${formatConvertedPrice(19.9, currency)})`}
                    </th>
                    <th className="py-2.5 ps-3 font-semibold text-center">{isAr ? "المؤسسات" : "Enterprise"}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70">
                  {[
                    {
                      label: isAr ? "الحد الأقصى للموظفين والمواقع" : "Staff & Location Limits",
                      starter: isAr ? "١٠ موظفين • موقعان" : "10 staff • 2 locations",
                      pro: isAr ? "٢٥ موظفاً • ٥ مواقع" : "25 staff • 5 locations",
                      ent: isAr ? "٤٠+ موظف • مواقع غير محدودة" : "40+ staff • Unlimited",
                    },
                    {
                      label: isAr ? "الورديات المنقسمة والمتناوبة" : "Split & Rotating Shifts",
                      starter: "✓",
                      pro: "✓",
                      ent: "✓",
                    },
                    {
                      label: isAr ? "قفل الجهاز 1:1 وكشف التأخير" : "1-to-1 Device Lock & Late Streak",
                      starter: "✓",
                      pro: "✓",
                      ent: "✓",
                    },
                    {
                      label: isAr ? "الرواتب التلقائية وتصدير WPS" : "Automated Payroll & WPS CSV",
                      starter: "—",
                      pro: "✓",
                      ent: "✓",
                    },
                    {
                      label: isAr ? "وضع الكشك (التابلت) و Webhooks" : "Branch Kiosk Mode & Webhooks",
                      starter: "—",
                      pro: "✓",
                      ent: "✓",
                    },
                  ].map((row) => (
                    <tr key={row.label}>
                      <td className="py-2.5 pe-4 font-medium text-slate-800">{row.label}</td>
                      <td className="py-2.5 px-3 text-center text-slate-600">{row.starter}</td>
                      <td className="py-2.5 px-3 text-center font-semibold text-emerald-700">{row.pro}</td>
                      <td className="py-2.5 ps-3 text-center text-slate-600">{row.ent}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* ROI / Savings Mini-Calculator */}
          <div className="scroll-reveal mt-10 rounded-3xl border border-slate-200 bg-slate-900 p-6 sm:p-8 text-white">
            <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
              <div className="lg:col-span-6 text-start">
                <span className="inline-flex rounded-full bg-sky-500/20 px-3 py-1 text-[11px] font-semibold text-sky-300">
                  {isAr ? "حاسبة التوفير الشهرية" : "Monthly ROI Calculator"}
                </span>
                <h3 className="mt-3 text-xl sm:text-2xl font-bold">
                  {isAr ? "كم توفر شركتك عند إيقاف التأخير والتحضير بالإنابة؟" : "How much does your team save by eliminating lateness & buddy-punching?"}
                </h3>
                <p className="mt-2 text-xs sm:text-sm text-slate-300">
                  {isAr
                    ? `تقدير مبني على متوسط أجر ${formatConvertedPrice(2.5, currency)}/ساعة على مدار ٢٦ يوم عمل شهرياً.`
                    : `Estimated using a conservative ${formatConvertedPrice(2.5, currency)}/hr average wage across 26 working days/month.`}
                </p>

                <div className="mt-5 space-y-4">
                  <div>
                    <div className="flex justify-between text-xs font-medium text-slate-200 mb-1.5">
                      <span>{isAr ? "عدد الموظفين" : "Team Size"}</span>
                      <span className="tabular-nums font-bold text-sky-300">{roiStaffCount}</span>
                    </div>
                    <input
                      type="range"
                      min={3}
                      max={100}
                      value={roiStaffCount}
                      onChange={(e) => setRoiStaffCount(Number(e.target.value))}
                      className="w-full accent-sky-400"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-xs font-medium text-slate-200 mb-1.5">
                      <span>{isAr ? "متوسط دقائق التأخير المُوفّرة يومياً / موظف" : "Avg. late minutes saved / staff / day"}</span>
                      <span className="tabular-nums font-bold text-emerald-300">{roiLateMins} {isAr ? "دقيقة" : "min"}</span>
                    </div>
                    <input
                      type="range"
                      min={5}
                      max={30}
                      value={roiLateMins}
                      onChange={(e) => setRoiLateMins(Number(e.target.value))}
                      className="w-full accent-emerald-400"
                    />
                  </div>
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="rounded-2xl border border-slate-700 bg-slate-800/80 p-6 text-center">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    {isAr ? "التوفير الشهري المتوقع" : "Estimated Monthly Savings"}
                  </p>
                  <p className="mt-2 text-4xl sm:text-5xl font-extrabold text-emerald-400 tabular-nums">
                    {formatConvertedPrice(Math.round(roiStaffCount * (roiLateMins / 60) * 26 * 2.5), currency)}
                  </p>
                  <p className="mt-2 text-xs text-slate-300">
                    {isAr
                      ? `مقابل ${formatConvertedPrice(9.9, currency)} شهرياً فقط لباقة دوامين الأساسية (عرض الإطلاق)`
                      : `vs. just ${formatConvertedPrice(9.9, currency)}/month for Dawamin Core (Launch Offer)`}
                  </p>
                  <Link
                    href="/signup"
                    className="mt-5 inline-flex items-center justify-center gap-2 rounded-xl bg-white px-5 py-2.5 text-xs font-bold text-slate-900 transition hover:bg-slate-100"
                  >
                    <span>{isAr ? "ابدأ التجربة المجانية ٣ أيام" : "Start 3-Day Free Trial"}</span>
                    <ArrowIcon className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          </div>

          {/* B2B FAQ Accordion */}
          <div className="scroll-reveal mt-12 mx-auto max-w-3xl">
            <h3 className="text-center text-xl sm:text-2xl font-bold text-slate-900">
              {isAr ? "الأسئلة الشائعة للشركات" : "Frequently Asked Questions"}
            </h3>
            <div className="mt-6 space-y-3">
              {[
                {
                  q: isAr ? "كيف يعمل قفل الجهاز 1-to-1 إذا غيّر الموظف هاتفه؟" : "How does 1-to-1 device lock work if an employee gets a new phone?",
                  a: isAr
                    ? "يرتبط حساب الموظف بأول هاتف يسجل منه الحضور تلقائياً لمنع التحضير بالإنابة. وعند تغيير الهاتف، يمكن للمدير الضغط على زر «إعادة تعيين الجهاز» من لوحة التحكم في ثوانٍ."
                    : "Each staff profile binds to their primary phone on first punch to stop buddy-punching. If they replace their phone, an Admin can click 'Reset Device' in one tap.",
                },
                {
                  q: isAr ? "هل يعمل النظام إذا انقطع الإنترنت في الفرع أو المستودع؟" : "Does check-in work if internet drops in a branch or warehouse?",
                  a: isAr
                    ? "نعم. التطبيق يحفظ عمليات تسجيل الحضور والانصراف محلياً في طابور مشفر غير متصل بالإنترنت وتتم مزامنتها تلقائياً فور عودة الاتصال."
                    : "Yes. Dawamin queues punches securely offline on the device and syncs them automatically as soon as connectivity returns.",
                },
                {
                  q: isAr ? "هل يدعم دوامين الورديات المنقسمة (صباح + مساء) والمناوبات المتناوبة؟" : "Does Dawamin support split shifts and alternating Friday schedules?",
                  a: isAr
                    ? "نعم، بنظام تسجيل واحد للوردية المنقسمة (الدخول في بداية الفترة الأولى والخروج في نهاية الفترة الثانية مع عرض وقت الراحة) بالإضافة إلى دعم المناوبات الأسبوعية المتناوبة."
                    : "Yes. Split shifts use single-punch mode (clock in at block 1 start, clock out at block 2 end, with break window shown) alongside bi-weekly alternating duty days.",
                },
                {
                  q: isAr ? "هل يمكن استخدام جهاز لوحي (آيباد/تابلت) مشترك في الفرع بدلاً من هواتف الموظفين؟" : "Can we use a shared branch tablet/iPad instead of personal phones?",
                  a: isAr
                    ? "نعم! يوفر دوامين وضع الكشك (/kiosk) المخصص للأجهزة اللوحية في الفروع حيث يختار الموظف اسمه ويدخل رمزه السري الشخصي."
                    : "Yes! Dawamin includes a dedicated Branch Kiosk Mode (/kiosk) for shared branch tablets where staff select their profile and enter their personal PIN.",
                },
              ].map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={item.q} className="rounded-2xl border border-slate-200 bg-[#F8FAFC] overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      className="flex w-full items-center justify-between gap-4 px-5 py-4 text-start text-sm font-bold text-slate-900 hover:bg-slate-100/70 transition"
                    >
                      <span>{item.q}</span>
                      <ChevronDown className={`h-4 w-4 shrink-0 text-slate-500 transition-transform ${isOpen ? "rotate-180" : ""}`} />
                    </button>
                    {isOpen && (
                      <div className="px-5 pb-4 text-xs sm:text-sm text-slate-600 leading-relaxed">
                        {item.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      <SiteFooter />
    </div>
  );
}
