"use client";

import React from "react";
import Link from "next/link";
import { useLocale } from "@/components/providers/LocaleProvider";
import { BrandLogoBadge } from "@/components/ui/BrandLogoBadge";
import { LanguageToggle } from "@/components/ui/LanguageToggle";
import { SiteFooter } from "@/components/ui/SiteFooter";

export default function TermsPage() {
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
            {isAr ? "الشروط والأحكام" : "Terms & Conditions"}
          </h1>
          <p className="text-xs text-slate-500">
            {isAr ? "آخر تحديث: ديسمبر 2026" : "Last updated: December 2026"}
          </p>

          <section className="space-y-2 text-sm text-slate-700 leading-relaxed">
            <h2 className="font-bold text-slate-900">
              {isAr ? "1. نطاق الخدمة" : "1. Service Scope"}
            </h2>
            <p>
              {isAr
                ? "توفر منصة داومين (Dawamin) خدمات سحابية لإدارة حضور الموظفين، المناوبات، الإجازات، وحساب الرواتب للشركات بنظام تعدد المستأجرين (Multi-Tenant SaaS)."
                : "Dawamin provides cloud-based workforce attendance, shift scheduling, leave management, and automated payroll software on a multi-tenant SaaS basis."}
            </p>
          </section>

          <section className="space-y-2 text-sm text-slate-700 leading-relaxed">
            <h2 className="font-bold text-slate-900">
              {isAr ? "2. التجربة المجانية والاشتراكات وعرض الإطلاق" : "2. Free Trial, Launch Offer & Subscriptions"}
            </h2>
            <p>
              {isAr
                ? "تحصل كل شركة جديدة على تجربة مجانية لمدة 3 أيام. بعد انتهاء التجربة، تتوفر الباقات التالية بأسعار عرض الإطلاق (بخصم 10 د.ب شهرياً عن السعر الأساسي): باقة Dawamin Core بسعر 9.9 د.ب/شهرياً (بدلاً من 19.9 د.ب) حتى 10 موظفين وموقعين، وباقة Dawamin Business بسعر 19.9 د.ب/شهرياً (بدلاً من 29.9 د.ب) حتى 25 موظفاً و5 مواقع، وباقة Dawamin Enterprise للمؤسسات (40+ موظف ومواقع غير محدودة). تُعرض الأسعار بعملات متعددة (BHD، AED، SAR، QAR، OMR، USD، INR) وتخضع جميع الاشتراكات لسياسة الاسترداد."
                : "Every new company receives a 3-day free trial. Afterwards, workspaces may subscribe under our Launch Offer (10 BD/month discount off standard rates): Dawamin Core at BD 9.9/month (regularly BD 19.9) for up to 10 staff and 2 locations; Dawamin Business at BD 19.9/month (regularly BD 29.9) for up to 25 staff and 5 locations; or Dawamin Enterprise (Custom) for 40+ staff and unlimited locations. Prices may be previewed in BHD, AED, SAR, QAR, OMR, USD, or INR and are governed by our Refund Policy."}
            </p>
          </section>

          <section className="space-y-2 text-sm text-slate-700 leading-relaxed">
            <h2 className="font-bold text-slate-900">
              {isAr ? "3. ملكية البيانات وسجلات التدقيق" : "3. Data Ownership & Audit Logs"}
            </h2>
            <p>
              {isAr
                ? "تحتفظ الشركة المشتركة بكامل ملكية بيانات موظفيها وسجلات الحضور والرواتب، مع عزل صارم للبيانات وتوثيق غير قابل للتعديل لجميع التعديلات الإدارية."
                : "Customer organizations retain full ownership of all employee, attendance, and payroll records, protected by strict tenant isolation and immutable audit logs."}
            </p>
          </section>

          <section className="space-y-2 text-sm text-slate-700 leading-relaxed">
            <h2 className="font-bold text-slate-900">
              {isAr ? "4. الاستخدام المقبول" : "4. Acceptable Use"}
            </h2>
            <p>
              {isAr
                ? "يلتزم المستخدمون بعدم محاولة تجاوز قيود الأجهزة أو السياج الجغرافي أو الوصول غير المصرح به إلى بيانات شركات أخرى."
                : "Users agree not to bypass device-binding or geofence controls or attempt unauthorized access to other organizations' workspaces."}
            </p>
          </section>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
