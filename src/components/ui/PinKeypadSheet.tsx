"use client";

import React, { useEffect, useState } from "react";
import { Delete, Lock, X } from "lucide-react";

interface PinKeypadSheetProps {
  open: boolean;
  title: string;
  subtitle?: string;
  pinLength?: number;
  error?: string | null;
  lockedSeconds?: number;
  onClose: () => void;
  onSubmit: (pin: string) => void;
}

export function PinKeypadSheet({
  open,
  title,
  subtitle,
  pinLength = 4,
  error,
  lockedSeconds = 0,
  onClose,
  onSubmit,
}: PinKeypadSheetProps) {
  const [pin, setPin] = useState("");

  useEffect(() => {
    if (!open) {
      setPin("");
      return;
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (lockedSeconds > 0) return;
      if (/^[0-9]$/.test(e.key)) {
        setPin((prev) => {
          const next = (prev + e.key).slice(0, pinLength);
          if (next.length === pinLength) {
            setTimeout(() => onSubmit(next), 60);
          }
          return next;
        });
      } else if (e.key === "Backspace") {
        setPin((prev) => prev.slice(0, -1));
      } else if (e.key === "Enter" && pin.length === pinLength) {
        onSubmit(pin);
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, pinLength, lockedSeconds, onClose, onSubmit, pin]);

  if (!open) return null;

  const pushDigit = (d: string) => {
    if (lockedSeconds > 0) return;
    const next = (pin + d).slice(0, pinLength);
    setPin(next);
    if (next.length === pinLength) {
      setTimeout(() => {
        onSubmit(next);
        setPin("");
      }, 90);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full max-w-sm rounded-t-3xl sm:rounded-3xl bg-white border border-slate-200 shadow-2xl p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <div className="flex items-start justify-between mb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-white">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">{title}</h3>
              {subtitle ? <p className="text-xs text-slate-500">{subtitle}</p> : null}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex justify-center gap-3 my-5" dir="ltr">
          {Array.from({ length: pinLength }).map((_, idx) => (
            <div
              key={idx}
              className={`h-4 w-4 rounded-full border-2 transition ${
                idx < pin.length
                  ? "border-slate-900 bg-slate-900 scale-110"
                  : "border-slate-300 bg-slate-100"
              }`}
            />
          ))}
        </div>

        {error ? (
          <p className="mb-3 rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-center text-xs font-medium text-rose-700">
            {error}
          </p>
        ) : null}

        {lockedSeconds > 0 ? (
          <p className="mb-3 rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-center text-xs font-semibold text-amber-800 tabular-nums">
            Locked: {lockedSeconds}s
          </p>
        ) : null}

        <div className="grid grid-cols-3 gap-3" dir="ltr">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
            <button
              key={d}
              type="button"
              disabled={lockedSeconds > 0}
              onClick={() => pushDigit(d)}
              className="min-h-[56px] min-w-[56px] rounded-2xl border border-slate-200 bg-slate-50 text-xl font-bold text-slate-900 tabular-nums transition hover:bg-slate-100 active:scale-95 disabled:opacity-40"
            >
              {d}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setPin("")}
            className="min-h-[56px] min-w-[56px] rounded-2xl border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50 active:scale-95"
          >
            CLR
          </button>
          <button
            type="button"
            disabled={lockedSeconds > 0}
            onClick={() => pushDigit("0")}
            className="min-h-[56px] min-w-[56px] rounded-2xl border border-slate-200 bg-slate-50 text-xl font-bold text-slate-900 tabular-nums transition hover:bg-slate-100 active:scale-95 disabled:opacity-40"
          >
            0
          </button>
          <button
            type="button"
            onClick={() => setPin((p) => p.slice(0, -1))}
            className="min-h-[56px] min-w-[56px] rounded-2xl border border-slate-200 bg-white flex items-center justify-center text-slate-600 hover:bg-slate-50 active:scale-95"
            aria-label="Backspace"
          >
            <Delete className="h-5 w-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
