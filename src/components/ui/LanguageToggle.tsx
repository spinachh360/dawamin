"use client";

import React from "react";
import { Globe } from "lucide-react";
import { useLocale } from "@/components/providers/LocaleProvider";

export function LanguageToggle() {
  const { locale, toggleLocale } = useLocale();
  return (
    <button
      type="button"
      onClick={toggleLocale}
      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50 active:scale-[0.98]"
      aria-label="Switch language"
    >
      <Globe className="h-3.5 w-3.5 text-slate-500" />
      <span>{locale === "ar" ? "English" : "العربية"}</span>
    </button>
  );
}
