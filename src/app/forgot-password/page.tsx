"use client";

import React from "react";
import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { useLocale } from "@/components/providers/LocaleProvider";
import { BrandLogoBadge } from "@/components/ui/BrandLogoBadge";
import { LanguageToggle } from "@/components/ui/LanguageToggle";

export default function ForgotPasswordPage() {
  const { locale, t } = useLocale();
  const isAr = locale === "ar";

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

        <div className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <h1 className="text-xl font-bold text-slate-900">
              {isAr ? "استعادة كلمة المرور" : "Reset Password"}
            </h1>
          </div>

          <p className="text-xs text-slate-600 leading-relaxed">
            {isAr
              ? "إعادة تعيين كلمة المرور عبر البريد الإلكتروني غير مفعّلة تلقائياً في هذا النطاق. يرجى التواصل مع مالك الشركة أو الدعم الفني عبر dawamin.dash@gmail.com للتحقق وإعادة التعيين."
              : "Self-service email password reset is not enabled on this deployment. Please contact your company administrator or support at dawamin.dash@gmail.com for identity verification."}
          </p>

          <Link
            href="/login"
            className="block w-full rounded-xl bg-slate-900 py-3 text-center text-sm font-semibold text-white hover:bg-slate-800"
          >
            {t.signIn}
          </Link>
        </div>
      </div>
    </div>
  );
}
