"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Mail } from "lucide-react";
import { useLocale } from "@/components/providers/LocaleProvider";
import { BrandLogoBadge } from "@/components/ui/BrandLogoBadge";
import { LanguageToggle } from "@/components/ui/LanguageToggle";

export default function ForgotPasswordPage() {
  const { locale, t } = useLocale();
  const isAr = locale === "ar";
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await fetch("/api/auth/forgot-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    setSent(true);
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
          <h1 className="text-xl font-bold text-slate-900">
            {isAr ? "استعادة كلمة المرور" : "Reset Password"}
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            {isAr
              ? "أدخل بريدك الإلكتروني وسنرسل لك رابط إعادة التعيين."
              : "Enter your work email and we will send a password reset link."}
          </p>

          {sent ? (
            <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-800">
              {isAr
                ? "تم إرسال تعليمات إعادة تعيين كلمة المرور إلى بريدك الإلكتروني."
                : "If an account exists for that email, reset instructions have been sent."}
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {isAr ? "البريد الإلكتروني" : "Email"}
                </label>
                <div className="relative">
                  <Mail className="absolute top-3 start-3 h-4 w-4 text-slate-400" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 ps-9 pe-3 text-sm text-slate-900 focus:border-slate-900 focus:bg-white focus:outline-none"
                    dir="ltr"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="w-full rounded-xl bg-slate-900 py-3 text-sm font-semibold text-white hover:bg-slate-800"
              >
                {isAr ? "إرسال رابط الاستعادة" : "Send Reset Link"}
              </button>
            </form>
          )}

          <p className="mt-5 text-center text-xs text-slate-500">
            <Link href="/login" className="font-semibold text-slate-900 hover:underline">
              {t.signIn}
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
