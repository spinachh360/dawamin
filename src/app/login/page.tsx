"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Eye, EyeOff, Loader2, Lock, Mail, Sparkles } from "lucide-react";
import { useLocale } from "@/components/providers/LocaleProvider";
import { BrandLogoBadge } from "@/components/ui/BrandLogoBadge";
import { LanguageToggle } from "@/components/ui/LanguageToggle";

export default function LoginPage() {
  const { locale, t } = useLocale();
  const isAr = locale === "ar";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [demoEnabled, setDemoEnabled] = useState(true);
  const [hasCompany, setHasCompany] = useState(false);

  const getNextUrl = () => {
    if (typeof window === "undefined") return "/app";
    const next = new URLSearchParams(window.location.search).get("next");
    return next && next.startsWith("/app") ? next : "/app";
  };

  useEffect(() => {
    try {
      if (window.localStorage.getItem("dawamin_has_company") === "1") {
        setHasCompany(true);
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

  useEffect(() => {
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
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error || (isAr ? "بيانات الدخول غير صحيحة" : "Invalid credentials"));
        setLoading(false);
        return;
      }
      setSuccess(true);
      try {
        window.localStorage.setItem("dawamin_has_company", "1");
      } catch {
        // ignore
      }
      setTimeout(() => {
        window.location.replace(getNextUrl());
      }, 320);
    } catch {
      setError(isAr ? "تعذر الاتصال بالخادم" : "Network error");
      setLoading(false);
    }
  };

  const handleDemo = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/demo", { method: "POST", cache: "no-store" });
      if (res.ok) {
        setSuccess(true);
        setTimeout(() => {
          window.location.replace("/app");
        }, 280);
      } else {
        const d = (await res.json().catch(() => ({}))) as { error?: string };
        setError(d.error || (isAr ? "العرض المباشر غير متاح حالياً" : "Live Demo preview is disabled"));
        setLoading(false);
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
          <h1 className="text-xl font-bold text-slate-900">{t.signIn}</h1>
          <p className="mt-1 text-xs text-slate-500">
            {isAr
              ? "أدخل بريد العمل وكلمة المرور للوصول إلى لوحة شركتك"
              : "Enter your work email and password to access your workspace"}
          </p>

          {error && (
            <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 animate-reward-pop">
              {error}
            </div>
          )}

          {success && (
            <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs font-semibold text-emerald-800 animate-reward-pop">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>{isAr ? "تم تسجيل الدخول! جارٍ فتح لوحة التحكم..." : "Welcome back! Opening workspace..."}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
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
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 ps-9 pe-3 text-sm text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none transition"
                  dir="ltr"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-slate-700">
                  {isAr ? "كلمة المرور" : "Password"}
                </label>
                <Link href="/forgot-password" className="text-xs font-medium text-sky-700 hover:underline">
                  {isAr ? "نسيت كلمة المرور؟" : "Forgot password?"}
                </Link>
              </div>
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
              <span>{success ? (isAr ? "تم بنجاح" : "Signed In") : loading ? (isAr ? "جارٍ التحقق..." : "Signing in...") : t.signIn}</span>
            </button>
          </form>

          {!hasCompany && demoEnabled && (
            <>
              <div className="my-5 flex items-center gap-3">
                <div className="h-px flex-1 bg-slate-200" />
                <span className="text-xs text-slate-400">{isAr ? "أو" : "OR"}</span>
                <div className="h-px flex-1 bg-slate-200" />
              </div>

              <button
                type="button"
                onClick={handleDemo}
                disabled={loading || success}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-[#F8FAFC] py-2.5 text-xs font-semibold text-slate-800 transition hover:bg-slate-100 active:scale-[0.98]"
              >
                <Sparkles className="h-4 w-4 text-sky-600" />
                <span>{t.tryDemo}</span>
              </button>
            </>
          )}

          {!hasCompany && (
            <p className="mt-5 text-center text-xs text-slate-500">
              {isAr ? "ليس لديك حساب شركة؟ " : "Don't have a company account? "}
              <Link href="/signup" className="font-semibold text-slate-900 hover:underline">
                {t.signUp}
              </Link>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
