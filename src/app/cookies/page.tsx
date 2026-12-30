"use client";

import React from "react";
import Link from "next/link";
import { useLocale } from "@/components/providers/LocaleProvider";
import { BrandLogoBadge } from "@/components/ui/BrandLogoBadge";
import { LanguageToggle } from "@/components/ui/LanguageToggle";
import { SiteFooter } from "@/components/ui/SiteFooter";

export default function CookiesPage() {
  const { locale, t } = useLocale();
  const isAr = locale === "ar";

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC]">
      <header className="border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-4xl items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <BrandLogoBadge companyName={t.brandName} size="sm" />
            <span className="text-base font-bold text-slate-900">{t.brandName}</span>
          </Link>
          <LanguageToggle />
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-10 sm:px-6">
        <div className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-10 shadow-xs space-y-6">
          <h1 className="text-2xl font-bold text-slate-900">
            {isAr ? "سياسة ملفات تعريف الارتباط (Cookies)" : "Cookie & Local Storage Policy"}
          </h1>
          <p className="text-sm text-slate-700 leading-relaxed">
            {isAr
              ? "تستخدم منصة داومين ملفات تعريف ارتباط وتخزين محلي أساسية لتشغيل الجلسات الآمنة والعمل دون إنترنت:"
              : "Dawamin uses strictly necessary cookies and local browser storage to power secure authentication and offline PWA functionality:"}
          </p>

          <div className="space-y-3 text-xs">
            <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4">
              <div className="font-bold text-slate-900" dir="ltr">dawamin_session (HTTP-Only Cookie)</div>
              <p className="mt-1 text-slate-600">
                {isAr
                  ? "ملف تعريف ارتباط أمني مشفر لحفظ جلسة تسجيل الدخول وحماية لوحة التحكم."
                  : "Signed HTTP-only session cookie required to keep you authenticated securely."}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4">
              <div className="font-bold text-slate-900" dir="ltr">dawamin_locale & dawamin_currency (LocalStorage)</div>
              <p className="mt-1 text-slate-600">
                {isAr
                  ? "يحفظ تفضيل اللغة واتجاه الواجهة (عربي RTL / إنجليزي LTR) والدولة والعملة المختارة."
                  : "Stores your language (RTL/LTR) and selected country/currency preference (BHD, AED, SAR, QAR, OMR, USD, INR)."}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4">
              <div className="font-bold text-slate-900" dir="ltr">dawamin_device_id & dawamin_offline_punch_queue (IndexedDB)</div>
              <p className="mt-1 text-slate-600">
                {isAr
                  ? "يحفظ معرف الجهاز لمنع التلاعب بالحضور وطابور البصمات المؤقت عند انقطاع الإنترنت."
                  : "Stores the 1-to-1 device binding identifier and offline punch queue for automatic sync."}
              </p>
            </div>
          </div>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
