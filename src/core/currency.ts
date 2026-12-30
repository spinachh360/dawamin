export type CurrencyCode = "BHD" | "AED" | "SAR" | "QAR" | "OMR" | "USD" | "INR";

export interface CountryCurrencyOption {
  code: CurrencyCode;
  countryCode: string;
  flag: string;
  countryEn: string;
  countryAr: string;
  symbol: string;
  timezone: string;
  rateFromBhd: number;
}

export const COUNTRY_CURRENCIES: CountryCurrencyOption[] = [
  {
    code: "BHD",
    countryCode: "BH",
    flag: "🇧🇭",
    countryEn: "Bahrain",
    countryAr: "البحرين",
    symbol: "BD",
    timezone: "Asia/Bahrain",
    rateFromBhd: 1,
  },
  {
    code: "AED",
    countryCode: "AE",
    flag: "🇦🇪",
    countryEn: "UAE",
    countryAr: "الإمارات",
    symbol: "AED",
    timezone: "Asia/Dubai",
    rateFromBhd: 9.74,
  },
  {
    code: "SAR",
    countryCode: "SA",
    flag: "🇸🇦",
    countryEn: "Saudi Arabia",
    countryAr: "السعودية",
    symbol: "SAR",
    timezone: "Asia/Riyadh",
    rateFromBhd: 9.95,
  },
  {
    code: "QAR",
    countryCode: "QA",
    flag: "🇶🇦",
    countryEn: "Qatar",
    countryAr: "قطر",
    symbol: "QAR",
    timezone: "Asia/Qatar",
    rateFromBhd: 9.66,
  },
  {
    code: "OMR",
    countryCode: "OM",
    flag: "🇴🇲",
    countryEn: "Oman",
    countryAr: "عُمان",
    symbol: "OMR",
    timezone: "Asia/Muscat",
    rateFromBhd: 1.02,
  },
  {
    code: "USD",
    countryCode: "US",
    flag: "🇺🇸",
    countryEn: "United States",
    countryAr: "الولايات المتحدة",
    symbol: "$",
    timezone: "America/New_York",
    rateFromBhd: 2.65,
  },
  {
    code: "INR",
    countryCode: "IN",
    flag: "🇮🇳",
    countryEn: "India",
    countryAr: "الهند",
    symbol: "₹",
    timezone: "Asia/Kolkata",
    rateFromBhd: 225,
  },
];

export function getCurrencyOption(code: string | undefined | null): CountryCurrencyOption {
  return (
    COUNTRY_CURRENCIES.find((c) => c.code === code) ?? COUNTRY_CURRENCIES[0]
  );
}

export function formatConvertedPrice(bhdAmount: number, currencyCode: CurrencyCode): string {
  const opt = getCurrencyOption(currencyCode);
  const raw = bhdAmount * opt.rateFromBhd;

  if (opt.code === "BHD" || opt.code === "OMR") {
    const rounded = Math.round(raw * 10) / 10;
    const formatted = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
    return `${opt.symbol} ${formatted}`;
  }

  const whole = Math.round(raw);
  if (opt.code === "USD" || opt.code === "INR") {
    return `${opt.symbol}${whole.toLocaleString("en-US")}`;
  }
  return `${opt.symbol} ${whole.toLocaleString("en-US")}`;
}
