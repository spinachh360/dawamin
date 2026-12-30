"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { getDictionary } from "@/core/i18n";
import { COUNTRY_CURRENCIES, type CurrencyCode } from "@/core/currency";
import type { Locale } from "@/core/types";

interface LocaleContextValue {
  locale: Locale;
  dir: "rtl" | "ltr";
  setLocale: (loc: Locale) => void;
  toggleLocale: () => void;
  currency: CurrencyCode;
  setCurrency: (code: CurrencyCode) => void;
  t: ReturnType<typeof getDictionary>;
}

const LocaleContext = createContext<LocaleContextValue | null>(null);

const LOCALE_KEY = "dawamin_locale";
const CURRENCY_KEY = "dawamin_currency";

export function LocaleProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>("ar");
  const [currency, setCurrencyState] = useState<CurrencyCode>("BHD");

  useEffect(() => {
    const saved = window.localStorage.getItem(LOCALE_KEY) as Locale | null;
    if (saved === "ar" || saved === "en") {
      setLocaleState(saved);
    }
    const savedCurrency = window.localStorage.getItem(CURRENCY_KEY) as CurrencyCode | null;
    if (savedCurrency && COUNTRY_CURRENCIES.some((c) => c.code === savedCurrency)) {
      setCurrencyState(savedCurrency);
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === "ar" ? "rtl" : "ltr";
    window.localStorage.setItem(LOCALE_KEY, locale);
  }, [locale]);

  const setLocale = (loc: Locale) => setLocaleState(loc);
  const toggleLocale = () => setLocaleState((prev) => (prev === "ar" ? "en" : "ar"));
  const setCurrency = (code: CurrencyCode) => {
    setCurrencyState(code);
    try {
      window.localStorage.setItem(CURRENCY_KEY, code);
    } catch {
      // ignore
    }
  };

  return (
    <LocaleContext.Provider
      value={{
        locale,
        dir: locale === "ar" ? "rtl" : "ltr",
        setLocale,
        toggleLocale,
        currency,
        setCurrency,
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
