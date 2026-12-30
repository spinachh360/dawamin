"use client";

import React, { useEffect, useState } from "react";
import { Download, Share, Wifi, WifiOff, X } from "lucide-react";
import { useLocale } from "@/components/providers/LocaleProvider";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function PwaInstallBanner() {
  const { locale, t } = useLocale();
  const [isOnline, setIsOnline] = useState(true);
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }

    setIsOnline(navigator.onLine);
    const goOnline = () => setIsOnline(true);
    const goOffline = () => setIsOnline(false);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);

    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
    };
  }, []);

  const isIos =
    typeof navigator !== "undefined" &&
    /iphone|ipad|ipod/i.test(navigator.userAgent) &&
    !(window.matchMedia && window.matchMedia("(display-mode: standalone)").matches);

  const handleInstall = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      setDeferredPrompt(null);
      setDismissed(true);
    } else if (isIos) {
      setShowIosGuide(true);
    }
  };

  return (
    <>
      {!isOnline && (
        <div className="bg-amber-600 text-white px-4 py-1.5 text-xs font-medium flex items-center justify-center gap-2">
          <WifiOff className="h-3.5 w-3.5" />
          <span>{t.common.offline}</span>
        </div>
      )}

      {!dismissed && (deferredPrompt || isIos) && (
        <div className="bg-slate-900 text-white px-4 py-2 text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Download className="h-4 w-4 text-sky-400 shrink-0" />
            <span>{t.common.installApp}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleInstall}
              className="rounded-lg bg-sky-500 px-3 py-1 font-semibold text-slate-950 hover:bg-sky-400"
            >
              {locale === "ar" ? "تثبيت" : "Install"}
            </button>
            <button
              type="button"
              onClick={() => setDismissed(true)}
              className="p-1 text-slate-400 hover:text-white"
              aria-label="Dismiss"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {showIosGuide && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl border border-slate-200">
            <div className="flex items-center justify-between mb-3">
              <h4 className="font-bold text-slate-900">{t.common.installApp}</h4>
              <button type="button" onClick={() => setShowIosGuide(false)} className="p-1 text-slate-400">
                <X className="h-5 w-5" />
              </button>
            </div>
            <ol className="space-y-2 text-sm text-slate-600 list-decimal ps-5">
              <li>
                {locale === "ar"
                  ? "اضغط على زر المشاركة (Share) في متصفح Safari"
                  : "Tap the Share button in Safari"}
                <Share className="inline h-4 w-4 ms-1 text-sky-600" />
              </li>
              <li>
                {locale === "ar"
                  ? "اختر «إضافة إلى الشاشة الرئيسية» (Add to Home Screen)"
                  : "Select 'Add to Home Screen'"}
              </li>
              <li>{locale === "ar" ? "اضغط «إضافة» في الأعلى" : "Tap 'Add' in the top corner"}</li>
            </ol>
          </div>
        </div>
      )}
    </>
  );
}

export function ConnectivityBadge() {
  const { t } = useLocale();
  const [online, setOnline] = useState(true);

  useEffect(() => {
    setOnline(navigator.onLine);
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
    };
  }, []);

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
        online
          ? "bg-emerald-50 border-emerald-200 text-emerald-700"
          : "bg-amber-50 border-amber-200 text-amber-800"
      }`}
    >
      {online ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
      <span>{online ? t.common.online : t.common.offline}</span>
    </span>
  );
}
