"use client";

import React from "react";
import Link from "next/link";
import { useLocale } from "@/components/providers/LocaleProvider";
import { BrandLogoBadge } from "@/components/ui/BrandLogoBadge";
import { LanguageToggle } from "@/components/ui/LanguageToggle";
import { SiteFooter } from "@/components/ui/SiteFooter";

export default function RefundPolicyPage() {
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
            {isAr ? "سياسة الإلغاء والاسترداد" : "Refund & Cancellation Policy"}
          </h1>
          <p className="text-xs text-slate-500">
            {isAr ? "آخر تحديث: ديسمبر 2026" : "Last updated: December 2026"}
          </p>

          <section className="space-y-2 text-sm text-slate-700 leading-relaxed">
            <h2 className="font-bold text-slate-900">
              {isAr ? "1. التجربة المجانية (3 أيام)" : "1. 3-Day Free Trial"}
            </h2>
            <p>
              {isAr
                ? "تبدأ جميع مساحات العمل الجديدة بفترة تجربة مجانية لمدة 3 أيام دون أي رسوم مسبقة. يمكنك تقييم كافة ميزات النظام مع فريقك قبل الترقية إلى باقة مدفوعة."
                : "All new workspaces begin with a 3-day free trial at zero cost. You may evaluate the platform with your team before upgrading to a paid plan."}
            </p>
          </section>

          <section className="space-y-2 text-sm text-slate-700 leading-relaxed">
            <h2 className="font-bold text-slate-900">
              {isAr ? "2. إلغاء الاشتراك" : "2. Subscription Cancellation"}
            </h2>
            <p>
              {isAr
                ? "يمكنك إلغاء الاشتراك الشهري أو السنوي في أي وقت من إعدادات الفوترة أو عبر التواصل مع الدعم. يستمر الوصول إلى مساحة العمل حتى نهاية دورة الفوترة المدفوعة دون تجديد تلقائي لاحق."
                : "You can cancel your monthly or annual subscription anytime from Billing settings or by contacting support. Workspace access continues through the end of your current paid billing period with no further renewals."}
            </p>
          </section>

          <section className="space-y-2 text-sm text-slate-700 leading-relaxed">
            <h2 className="font-bold text-slate-900">
              {isAr ? "3. شروط استرداد المبالغ" : "3. Refund Eligibility"}
            </h2>
            <p>
              {isAr
                ? "في حال الترقية لأول مرة إلى باقة Dawamin Core أو Dawamin Business ووجود خلل تقني موثق تعذّر حله خلال 7 أيام من الدفع، يحق للشركة طلب استرداد كامل المبلغ. لا تشمل المبالغ المستردة رسوم التحويل البنكي أو فروق العملات الأجنبية بعد مرور 7 أيام أو في حالات سوء الاستخدام."
                : "If you upgrade for the first time to Dawamin Core or Dawamin Business and experience a verified technical issue we cannot resolve within 7 days of payment, you are eligible for a full refund. Refunds do not apply after 7 days, to partial unused months on cancelled plans, or to accounts suspended for Terms violations."}
            </p>
          </section>

          <section className="space-y-2 text-sm text-slate-700 leading-relaxed">
            <h2 className="font-bold text-slate-900">
              {isAr ? "4. كيفية طلب الاسترداد" : "4. How to Request a Refund"}
            </h2>
            <p>
              {isAr
                ? "لطلب الاسترداد أو تعديل الفاتورة، يرجى مراسلتنا على dawamin.dash@gmail.com مع ذكر اسم الشركة والبريد الإلكتروني المسجل ورقم الفاتورة."
                : "To request a refund or billing adjustment, email dawamin.dash@gmail.com with your company name, account email, and invoice reference."}
            </p>
          </section>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
