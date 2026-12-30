"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Building2, CheckCircle2, Eye, EyeOff, Globe, Loader2, Lock, Mail, User } from "lucide-react";
import { useLocale } from "@/components/providers/LocaleProvider";
import { BrandLogoBadge } from "@/components/ui/BrandLogoBadge";
import { LanguageToggle } from "@/components/ui/LanguageToggle";
import { COUNTRY_CURRENCIES, type CurrencyCode } from "@/core/currency";

export default function SignupPage() {
  const { locale, currency, setCurrency, t } = useLocale();
  const isAr = locale === "ar";

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [password, setPassword] = useState("");
  const [ownerPin, setOwnerPin] = useState("");
  const [oneTimePin, setOneTimePin] = useState<string | null>(null);
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [fromDemo, setFromDemo] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setFromDemo(new URLSearchParams(window.location.search).get("from") === "demo");
    }
    const check = () => {
      fetch("/api/auth/session", { cache: "no-store" })
        .then((r) => {
          if (r.ok) window.location.replace("/app");
        })
        .catch(() => undefined);
    };
    check();
    window.addEventListener("pageshow", check);
    return () => window.removeEventListener("pageshow", check);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName, email, password, companyName, currency, ownerPin: ownerPin || undefined }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string; oneTimePin?: string };
      if (!res.ok || !data.ok) {
        setError(data.error || (isAr ? "تعذر إنشاء الحساب" : "Could not create account"));
        setLoading(false);
        return;
      }
      setSuccess(true);
      try {
        window.localStorage.setItem("dawamin_has_company", "1");
      } catch {
        // ignore
      }
      if (data.oneTimePin) {
        setOneTimePin(data.oneTimePin);
        setLoading(false);
      } else {
        setTimeout(() => {
          window.location.replace("/app");
        }, 360);
      }
    } catch {
      setError(isAr ? "تعذر الاتصال بالخادم" : "Network error");
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-center px-4 py-8 sm:px-6 animate-page-enter">
      <div className="mx-auto w-full max-w-md">
        <div className="flex items-center justify-between mb-6">
          <Link href="/" className="flex items-center gap-2.5">
            <BrandLogoBadge companyName={t.brandName} size="md" priority />
            <span className="text-lg font-bold text-slate-900">{t.brandName}</span>
          </Link>
          <LanguageToggle />
        </div>

        <div className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
          {fromDemo && (
            <div className="mb-3 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-medium text-sky-900">
              {isAr
                ? "أنت قادم من العرض التجريبي — أنشئ مساحة شركتك الحقيقية الآن لتخصيص الاسم والفروع والموظفين."
                : "Upgrading from Live Demo — create your real company workspace to customize your name, branches, and staff."}
            </div>
          )}
          <span className="inline-block rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 mb-2">
            {isAr ? "تفعيل تلقائي للتجربة المجانية (3 أيام)" : "Auto-activates 3-Day Free Trial"}
          </span>
          <h1 className="text-xl font-bold text-slate-900">{t.signUp}</h1>
          <p className="mt-1 text-xs text-slate-500">
            {isAr
              ? "يمكنك تخصيص اسم الشركة، الشعار، الفروع، والموظفين لاحقاً في أي وقت."
              : "You can customize your company name, logo, branches, and staff anytime later."}
          </p>

          {error && (
            <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 animate-reward-pop">
              {error}
            </div>
          )}

          {success && (
            <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs font-semibold text-emerald-800 animate-reward-pop">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>{isAr ? "تم تجهيز شركتك! جارٍ الانتقال للوحة التحكم..." : "Workspace ready! Launching dashboard..."}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                {isAr ? "الاسم الكامل" : "Full Name"}
              </label>
              <div className="relative">
                <User className="absolute top-3 start-3 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={isAr ? "مثال: أحمد علي" : "e.g. Sarah Ahmed"}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 ps-9 pe-3 text-sm text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none transition"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                {isAr ? "البريد الإلكتروني للعمل" : "Work Email"}
              </label>
              <div className="relative">
                <Mail className="absolute top-3 start-3 h-4 w-4 text-slate-400" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 ps-9 pe-3 text-sm text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none transition"
                  dir="ltr"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                {isAr ? "اسم الشركة (اختياري — الافتراضي: شركتي)" : "Company Name (optional — defaults to My Company)"}
              </label>
              <div className="relative">
                <Building2 className="absolute top-3 start-3 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder={isAr ? "شركتي" : "My Company"}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 ps-9 pe-3 text-sm text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none transition"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                {isAr ? "الدولة والعملة" : "Country & Currency"}
              </label>
              <div className="relative">
                <Globe className="absolute top-3 start-3 h-4 w-4 text-slate-400 pointer-events-none" />
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 ps-9 pe-3 text-sm text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none transition"
                >
                  {COUNTRY_CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.flag} {isAr ? c.countryAr : c.countryEn} ({c.code})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                {isAr ? "كلمة المرور (8 أحرف + أرقام)" : "Password (8+ chars with letters & numbers)"}
              </label>
              <div className="relative">
                <Lock className="absolute top-3 start-3 h-4 w-4 text-slate-400" />
                <input
                  type={showPw ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 ps-9 pe-10 text-sm text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none transition"
                  dir="ltr"
                />
                <button
                  type="button"
                  onClick={() => setShowPw((p) => !p)}
                  className="absolute top-2.5 end-3 text-slate-400 hover:text-slate-700"
                  aria-label="Toggle password visibility"
                >
                  {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                {isAr ? "رمز PIN التنفيذي للإدارة (6 أرقام — اختياري)" : "Executive Admin PIN (6 digits — optional)"}
              </label>
              <input
                type="password"
                inputMode="numeric"
                autoComplete="new-password"
                maxLength={6}
                value={ownerPin}
                onChange={(e) => setOwnerPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder={isAr ? "اتركه فارغاً لإنشاء رمز عشوائي لمرة واحدة" : "Leave blank to auto-generate one-time PIN"}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 tabular-nums focus:border-slate-900 focus:bg-white focus:outline-none transition"
                dir="ltr"
              />
            </div>

            {oneTimePin && (
              <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 space-y-2 animate-reward-pop">
                <div className="text-xs font-bold text-amber-900">
                  {isAr ? "احفظ رمز PIN التنفيذي (يُعرض مرة واحدة فقط):" : "Save your one-time Executive PIN (shown once):"}
                </div>
                <div className="rounded-xl bg-white border border-amber-200 py-2 text-center text-xl font-extrabold tracking-widest text-slate-900 tabular-nums" dir="ltr">
                  {oneTimePin}
                </div>
                <button
                  type="button"
                  onClick={() => window.location.replace("/app")}
                  className="w-full rounded-xl bg-slate-900 py-2.5 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  {isAr ? "تم الحفظ — الانتقال للوحة التحكم" : "Saved — Continue to Dashboard"}
                </button>
              </div>
            )}

            {!oneTimePin && (
              <button
                type="submit"
                disabled={loading || success}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 active:scale-[0.98] disabled:opacity-70"
              >
                {success ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                ) : loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : null}
                <span>
                  {success
                    ? isAr
                      ? "تم إنشاء الحساب"
                      : "Workspace Ready"
                    : loading
                      ? isAr
                        ? "جارٍ تجهيز شركتك..."
                        : "Creating workspace..."
                      : t.startTrial}
                </span>
              </button>
            )}
          </form>

          <p className="mt-5 text-center text-xs text-slate-500">
            {isAr ? "لديك حساب بالفعل؟ " : "Already have an account? "}
            <Link href="/login" className="font-semibold text-slate-900 hover:underline">
              {t.signIn}
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
