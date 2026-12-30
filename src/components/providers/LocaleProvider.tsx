"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { getDictionary } from "@/core/i18n";
import type { Locale } from "@/core/types";

interface LocaleContextValue {
  locale: Locale;
  dir: "rtl" | "ltr";
  setLocale: (loc: Locale) => void;
  toggleLocale: () => void;
  t: ReturnType<typeof getDictionary>;
}

const LocaleContext = createContext<LocaleContextValue | null>(null);

const LOCALE_KEY = "dawamin_locale";

export function LocaleProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>("ar");

  useEffect(() => {
    const saved = window.localStorage.getItem(LOCALE_KEY) as Locale | null;
    if (saved === "ar" || saved === "en") {
      setLocaleState(saved);
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === "ar" ? "rtl" : "ltr";
    window.localStorage.setItem(LOCALE_KEY, locale);
  }, [locale]);

  const setLocale = (loc: Locale) => setLocaleState(loc);
  const toggleLocale = () => setLocaleState((prev) => (prev === "ar" ? "en" : "ar"));

  return (
    <LocaleContext.Provider
      value={{
        locale,
        dir: locale === "ar" ? "rtl" : "ltr",
        setLocale,
        toggleLocale,
        t: getDictionary(locale),
      }}
    >
      {children}
    </LocaleContext.Provider>
  );
}

export function useLocale() {
  const ctx = useContext(LocaleContext);
  if (!ctx) throw new Error("useLocale must be used inside LocaleProvider");
  return ctx;
}
