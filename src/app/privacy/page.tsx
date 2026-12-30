"use client";

import React from "react";
import Link from "next/link";
import { useLocale } from "@/components/providers/LocaleProvider";
import { BrandLogoBadge } from "@/components/ui/BrandLogoBadge";
import { LanguageToggle } from "@/components/ui/LanguageToggle";
import { SiteFooter } from "@/components/ui/SiteFooter";

export default function PrivacyPage() {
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
            {isAr ? "سياسة الخصوصية" : "Privacy Policy"}
          </h1>
          <p className="text-xs text-slate-500">
            {isAr ? "آخر تحديث: ديسمبر 2026" : "Last updated: December 2026"}
          </p>

          <section className="space-y-2 text-sm text-slate-700 leading-relaxed">
            <h2 className="font-bold text-slate-900">
              {isAr ? "1. البيانات التي نجمعها" : "1. Data We Collect"}
            </h2>
            <p>
              {isAr
                ? "نجمع بيانات الحساب (الاسم، البريد الإلكتروني، اسم الشركة)، بيانات الحضور (وقت البصمة، إحداثيات GPS عند تسجيل الدخول/الخروج فقط، وصورة السيلفي الاختيارية)، ومعلومات الرواتب والإجازات التي تدخلها إدارة شركتك."
                : "We process account details (name, work email, company name), attendance events (timestamps, GPS coordinates captured only at punch-in/out, optional verification selfie), and payroll/leave records configured by your organization."}
            </p>
          </section>

          <section className="space-y-2 text-sm text-slate-700 leading-relaxed">
            <h2 className="font-bold text-slate-900">
              {isAr ? "2. الموقع الجغرافي والسيلفي" : "2. Location & Selfie Verification"}
            </h2>
            <p>
              {isAr
                ? "لا تقوم منصة داومين بتتبع الموقع في الخلفية؛ يتم قراءة إحداثيات GPS فقط لحظة ضغط الموظف على زر الحضور أو الانصراف أو تسجيل زيارة ميدانية للتحقق من السياج الجغرافي."
                : "Dawamin does not perform background location tracking. GPS coordinates are read only at the moment a user taps Clock In, Clock Out, or Logs a Field Visit."}
            </p>
          </section>

          <section className="space-y-2 text-sm text-slate-700 leading-relaxed">
            <h2 className="font-bold text-slate-900">
              {isAr ? "3. العزل الأمني وحقوق المستخدم" : "3. Security Isolation & User Rights"}
            </h2>
            <p>
              {isAr
                ? "يتم عزل بيانات كل شركة عبر Row-Level Security على مستوى قاعدة البيانات. يحق للمسؤولين طلب تصدير أو حذف بيانات الشركة في أي وقت."
                : "Tenant data is isolated via database Row-Level Security (RLS). Workspace owners may export or request deletion of their organization data at any time."}
            </p>
          </section>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
