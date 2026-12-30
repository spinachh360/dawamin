import type { Metadata, Viewport } from "next";
import { LocaleProvider } from "@/components/providers/LocaleProvider";
import { CookieConsentBanner } from "@/components/ui/CookieConsentBanner";
import { PwaInstallBanner } from "@/components/ui/PwaInstallBanner";
import "./globals.css";

const title = "داومين | Dawamin — Workforce Attendance, Shifts & Payroll";
const description =
  "منصة سحابية متكاملة لإدارة الحضور بالـ GPS، المناوبات، الإجازات، والرواتب الآلية — Arabic-first Multi-tenant SaaS PWA";

export const metadata: Metadata = {
  metadataBase: new URL("https://dawamin-app.cloud.run"),
  title,
  description,
  alternates: {
    canonical: "/",
  },
  icons: {
    icon: "/icons/logo.jpg",
    shortcut: "/icons/logo.jpg",
    apple: "/icons/logo.jpg",
  },
  openGraph: {
    type: "website",
    url: "/",
    siteName: "Dawamin",
    title,
    description,
    locale: "ar_BH",
    alternateLocale: ["en_US"],
    images: [
      {
        url: "/icons/logo.jpg",
        width: 1024,
        height: 1024,
        alt: "Dawamin — داومين",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
    images: ["/icons/logo.jpg"],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Dawamin",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0F172A",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl">
      <body className="min-h-dvh bg-canvas text-ink antialiased font-sans">
        <LocaleProvider>
          <PwaInstallBanner />
          {children}
          <CookieConsentBanner />
        </LocaleProvider>
      </body>
    </html>
  );
}
