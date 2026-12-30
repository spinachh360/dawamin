"use client";

import React from "react";
import Link from "next/link";
import { useLocale } from "@/components/providers/LocaleProvider";
import { BrandLogoBadge } from "./BrandLogoBadge";

export function SiteFooter() {
  const { locale, t } = useLocale();
  const isAr = locale === "ar";

  return (
    <footer className="border-t border-slate-200 bg-white py-10 px-4 sm:px-6 text-xs text-slate-600 no-print">
      <div className="mx-auto max-w-7xl grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-3">
          <div className="flex items-center gap-2.5">
            <BrandLogoBadge companyName={t.brandName} size="sm" />
            <span className="text-sm font-bold text-slate-900">{t.brandName}</span>
          </div>
          <p className="text-slate-500 leading-relaxed">{t.tagline}</p>
        </div>

        <div>
          <h4 className="font-bold text-slate-900 mb-3">{isAr ? "المنصة" : "Platform"}</h4>
          <ul className="space-y-2">
            <li>
              <Link href="/login" className="hover:text-slate-900 hover:underline">
                {t.signIn}
              </Link>
            </li>
            <li>
              <Link href="/signup" className="hover:text-slate-900 hover:underline">
                {t.signUp}
              </Link>
            </li>
            <li>
              <Link href="/app/staff" className="hover:text-slate-900 hover:underline">
                {t.common.switchRole}
              </Link>
            </li>
            <li>
              <Link href="/app/admin" className="hover:text-slate-900 hover:underline">
                {t.common.switchAdmin}
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h4 className="font-bold text-slate-900 mb-3">{isAr ? "القانونية والخصوصية" : "Legal & Compliance"}</h4>
          <ul className="space-y-2">
            <li>
              <Link href="/terms" className="hover:text-slate-900 hover:underline">
                {isAr ? "الشروط والأحكام" : "Terms & Conditions"}
              </Link>
            </li>
            <li>
              <Link href="/privacy" className="hover:text-slate-900 hover:underline">
                {isAr ? "سياسة الخصوصية" : "Privacy Policy"}
              </Link>
            </li>
            <li>
              <Link href="/cookies" className="hover:text-slate-900 hover:underline">
                {isAr ? "سياسة ملفات الارتباط" : "Cookie Policy"}
              </Link>
            </li>
            <li>
              <button
                type="button"
                onClick={() => window.dispatchEvent(new Event("dawamin:open-cookie-consent"))}
                className="hover:text-slate-900 hover:underline"
              >
                {isAr ? "إدارة تفضيلات الكوكيز" : "Cookie Preferences"}
              </button>
            </li>
          </ul>
        </div>

        <div>
          <h4 className="font-bold text-slate-900 mb-3">{isAr ? "الدعم والتقنية" : "Support & Technical"}</h4>
          <ul className="space-y-2 text-slate-500">
            <li dir="ltr">support@dawamin.app</li>
            <li>{isAr ? "التوقيت الافتراضي: Asia/Bahrain (UTC+3)" : "Default TZ: Asia/Bahrain (UTC+3)"}</li>
            <li>{isAr ? "جاهز للتثبيت على iOS و Android (PWA)" : "Installable PWA (iOS & Android)"}</li>
            <li>{isAr ? "تشفير الجلسات HTTP-Only + RLS" : "HTTP-Only Session + Postgres RLS"}</li>
          </ul>
        </div>
      </div>

      <div className="mx-auto max-w-7xl mt-8 pt-6 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
        <span>© {new Date().getFullYear()} {t.brandName} (Dawamin). {isAr ? "جميع الحقوق محفوظة." : "All rights reserved."}</span>
        <span>{isAr ? "عزل متعدد المستأجرين • RTL/LTR" : "Multi-Tenant SaaS • RTL/LTR"}</span>
      </div>
    </footer>
  );
}
