"use client";

import React, { useEffect, useRef, useState } from "react";

/**
 * Hold-to-confirm for destructive actions (2026-12-30 micro-interaction rule):
 * press and hold fills the button; releasing early drains back and cancels.
 * Safer than a single tap, no modal. Keyboard: hold Enter/Space the same way.
 */
export function HoldToConfirmButton({
  onConfirm,
  holdMs = 900,
  className = "",
  ariaLabel,
  children,
}: {
  onConfirm: () => void | Promise<void>;
  holdMs?: number;
  className?: string;
  ariaLabel: string;
  children: React.ReactNode;
}) {
  const [progress, setProgress] = useState(0);
  const rafRef = useRef<number | null>(null);
  const startRef = useRef(0);
  const doneRef = useRef(false);

  const stop = () => {
    if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    if (!doneRef.current) setProgress(0);
  };

  const start = () => {
    if (doneRef.current) return;
    startRef.current = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - startRef.current) / holdMs);
      setProgress(p);
      if (p >= 1) {
        doneRef.current = true;
        stop();
        void onConfirm();
        // Allow reuse if the row survives (e.g. request failed upstream).
        setTimeout(() => {
          doneRef.current = false;
          setProgress(0);
        }, 600);
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  };

  useEffect(() => stop, []);

  return (
    <button
      type="button"
      aria-label={ariaLabel}
      title={ariaLabel}
      className={`hold-confirm press-squash ${className}`}
      onPointerDown={start}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onKeyDown={(e) => {
        if ((e.key === "Enter" || e.key === " ") && !e.repeat) start();
      }}
      onKeyUp={(e) => {
        if (e.key === "Enter" || e.key === " ") stop();
      }}
      onClick={(e) => e.preventDefault()}
    >
      <span
        className="hold-confirm-fill"
        style={{ transform: `scaleX(${progress})` }}
        aria-hidden="true"
      />
      <span className="relative">{children}</span>
    </button>
  );
}
