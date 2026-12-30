"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Building2, Eye, EyeOff, Lock, Mail, User } from "lucide-react";
import { useLocale } from "@/components/providers/LocaleProvider";
import { BrandLogoBadge } from "@/components/ui/BrandLogoBadge";
import { LanguageToggle } from "@/components/ui/LanguageToggle";

export default function SignupPage() {
  const { locale, t } = useLocale();
  const isAr = locale === "ar";
  const router = useRouter();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName, email, password, companyName }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error || (isAr ? "تعذر إنشاء الحساب" : "Could not create account"));
        return;
      }
      router.push("/app");
    } catch {
      setError(isAr ? "تعذر الاتصال بالخادم" : "Network error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-center px-4 py-8 sm:px-6">
      <div className="mx-auto w-full max-w-md">
        <div className="flex items-center justify-between mb-6">
          <Link href="/" className="flex items-center gap-2.5">
            <BrandLogoBadge companyName={t.brandName} size="md" />
            <span className="text-lg font-bold text-slate-900">{t.brandName}</span>
          </Link>
          <LanguageToggle />
        </div>

        <div className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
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
            <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
              {error}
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
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 ps-9 pe-3 text-sm text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none"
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
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 ps-9 pe-3 text-sm text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none"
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
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 ps-9 pe-3 text-sm text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none"
                />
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
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 ps-9 pe-10 text-sm text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none"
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
              disabled={loading}
              className="w-full rounded-xl bg-slate-900 py-3 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {loading ? "..." : t.startTrial}
            </button>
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
