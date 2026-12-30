"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Cookie } from "lucide-react";
import { useLocale } from "@/components/providers/LocaleProvider";

const CONSENT_KEY = "dawamin_cookie_consent";

export function CookieConsentBanner() {
  const { locale } = useLocale();
  const isAr = locale === "ar";
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const saved = window.localStorage.getItem(CONSENT_KEY);
    if (!saved) {
      setVisible(true);
    }
    const onReopen = () => setVisible(true);
    window.addEventListener("dawamin:open-cookie-consent", onReopen);
    return () => window.removeEventListener("dawamin:open-cookie-consent", onReopen);
  }, []);

  const choose = (choice: "all" | "essential") => {
    window.localStorage.setItem(CONSENT_KEY, JSON.stringify({ choice, updatedAt: new Date().toISOString() }));
    setVisible(false);
  };

  if (!visible) return null;

  return (
    <div className="fixed bottom-4 inset-x-4 z-50 mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white p-4 shadow-xl no-print">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 text-xs text-slate-700">
          <Cookie className="h-4 w-4 text-slate-900 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-slate-900">
              {isAr ? "تفضيلات ملفات تعريف الارتباط (Cookies)" : "Cookie & Storage Preferences"}
            </p>
            <p className="mt-0.5 text-slate-600">
              {isAr
                ? "نستخدم ملفات تعريف ارتباط أساسية للجلسات الآمنة وتخزين البصمات دون اتصال. "
                : "We use essential cookies for secure sessions and offline PWA punch queuing. "}
              <Link href="/cookies" className="underline font-semibold text-slate-900">
                {isAr ? "سياسة الكوكيز" : "Cookie Policy"}
              </Link>
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => choose("essential")}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            {isAr ? "الضرورية فقط" : "Essential Only"}
          </button>
          <button
            type="button"
            onClick={() => choose("all")}
            className="rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            {isAr ? "قبول الكل" : "Accept All"}
          </button>
        </div>
      </div>
    </div>
  );
}
