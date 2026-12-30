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
  Clock,
  FileSpreadsheet,
  LayoutDashboard,
  Loader2,
  LogOut,
  MapPin,
  ShieldCheck,
  Sparkles,
  Users,
  Webhook,
} from "lucide-react";
import { useLocale } from "@/components/providers/LocaleProvider";
import { BrandLogoBadge } from "@/components/ui/BrandLogoBadge";
import { LanguageToggle } from "@/components/ui/LanguageToggle";
import { SiteFooter } from "@/components/ui/SiteFooter";

export default function LandingPage() {
  const { locale, t } = useLocale();
  const router = useRouter();
  const [billingCycle, setBillingCycle] = useState<"monthly" | "yearly">("monthly");
  const [loadingDemo, setLoadingDemo] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);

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
      name: isAr ? "باقة البداية (Starter Pack)" : "Starter Pack",
      price: billingCycle === "monthly" ? "10 BD" : "110 BD",
      sub:
        billingCycle === "monthly"
          ? isAr
            ? "شهرياً • حتى 3 مستخدمين (تجربة 3 أيام)"
            : "per month • up to 3 users (3-day trial)"
          : isAr
            ? "سنوياً • وفر 10 د.ب/سنة • حتى 3 مستخدمين"
            : "per year • Save 10 BD/year • up to 3 users",
      highlight: false,
      href: "/signup",
      cta: t.startTrial,
      bullets: isAr
        ? ["تسجيل حضور GPS وسياج جغرافي", "مناوبات مرنة وإجازات وتقارير CSV", "دعم العربية والإنجليزية + تطبيق PWA"]
        : ["GPS attendance & geofencing", "Flexible shifts, leaves & CSV exports", "Arabic RTL / English LTR + PWA"],
    },
    {
      id: "pro",
      name: isAr ? "الباقة الاحترافية (Pro Plan)" : "Pro Plan",
      price: billingCycle === "monthly" ? "15 BD" : "170 BD",
      sub:
        billingCycle === "monthly"
          ? isAr
            ? "شهرياً • مستخدمين غير محدودين"
            : "per month • Unlimited users"
          : isAr
            ? "سنوياً • وفر 10 د.ب/سنة • مستخدمين غير محدودين"
            : "per year • Save 10 BD/year • Unlimited users",
      highlight: true,
      href: "/signup",
      cta: t.startTrial,
      bullets: isAr
        ? ["مستخدمين وفروع غير محدودة + ملصق QR", "محرك الرواتب الآلي وقسائم PDF + ZKTeco", "السيلفي والزيارات الميدانية و API/Webhooks"]
        : ["Unlimited users & branches + QR posters", "Automated payroll, payslips & ZKTeco", "Selfie check-in, field visits & API/Webhooks"],
    },
    {
      id: "enterprise",
      name: isAr ? "المؤسسات (Enterprise)" : "Enterprise",
      price: t.custom,
      sub: isAr ? "حلول مخصصة للمؤسسات الكبرى" : "Custom seat limits & dedicated SLA",
      highlight: false,
      href: "mailto:qbitbid@muse.ai?subject=Dawamin%20Enterprise%20Inquiry",
      cta: isAr ? "تواصل مع المبيعات" : "Contact Sales",
      bullets: isAr
        ? ["دخول موحد SSO / SAML", "اتفاقية مستوى خدمة SLA مخصصة", "عزل وقاعدة بيانات مخصصة"]
        : ["SSO / SAML authentication", "Custom SLAs & onboarding", "Dedicated tenant configuration"],
    },
  ];

  return (
    <div className="min-h-screen flex flex-col animate-page-enter">
      <div className="scroll-progress-bar" aria-hidden="true" />
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5 sm:gap-3">
            <BrandLogoBadge companyName={t.brandName} size="md" />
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
      <section className="mx-auto w-full max-w-7xl px-4 pt-10 pb-14 sm:px-6 lg:pt-16">
        <div className="mx-auto max-w-3xl text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-800 mb-5">
            <Sparkles className="h-3.5 w-3.5" />
            {t.heroBadge}
          </span>
          <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-slate-900 leading-tight">
            {t.heroTitle}
          </h1>
          <p className="mt-4 text-base sm:text-lg text-slate-600 leading-relaxed">
            {t.heroSubtitle}
          </p>
          <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
            {isAuthenticated ? (
              <a
                href="/app"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl bg-slate-900 px-6 py-3.5 text-sm font-semibold text-white shadow-sm hover:bg-slate-800"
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
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl bg-slate-900 px-6 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 active:scale-[0.98] disabled:opacity-70"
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
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl border border-slate-300 bg-white px-6 py-3.5 text-sm font-semibold text-slate-800 hover:bg-slate-50"
                >
                  <Building2 className="h-4 w-4 text-emerald-600" />
                  <span>{t.startTrial}</span>
                </Link>
              </>
            )}
          </div>
          {demoError && (
            <div className="mt-4 mx-auto max-w-md rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-medium text-rose-700">
              {demoError}
            </div>
          )}
          <p className="mt-3 text-xs text-slate-500">{t.demoBanner}</p>
        </div>

        {/* Features Grid */}
        <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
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

            <div className="mt-6 inline-flex items-center rounded-xl border border-slate-200 bg-slate-100 p-1">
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
                  <h3 className="text-base font-bold">{tier.name}</h3>
                  <div className="mt-3 text-3xl font-bold tabular-nums">{tier.price}</div>
                  <p className={`mt-1 text-xs ${tier.highlight ? "text-slate-300" : "text-slate-500"}`}>
                    {tier.sub}
                  </p>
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
        </div>
      </section>

      <SiteFooter />
    </div>
  );
}
