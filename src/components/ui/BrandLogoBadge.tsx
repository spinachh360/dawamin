"use client";

import React from "react";

interface BrandLogoBadgeProps {
  logoUrl?: string;
  companyName?: string;
  size?: "sm" | "md" | "lg";
}

export function BrandLogoBadge({ logoUrl, companyName = "Dawamin", size = "md" }: BrandLogoBadgeProps) {
  const sizeClass =
    size === "sm"
      ? "h-9 w-9 p-1"
      : size === "lg"
        ? "h-14 w-14 p-2"
        : "h-11 w-11 p-1.5";

  return (
    <div
      className={`bg-white rounded-xl border border-slate-200 shadow-xs flex items-center justify-center overflow-hidden shrink-0 ${sizeClass}`}
      aria-label={companyName}
    >
      {logoUrl ? (
        <img
          src={logoUrl}
          alt={companyName}
          className="h-full w-full max-w-full object-contain"
        />
      ) : (
        <svg viewBox="0 0 64 64" className="h-full w-full object-contain" fill="none">
          <rect width="64" height="64" rx="14" fill="#0F172A" />
          <path
            d="M18 17h13c9.389 0 17 6.716 17 15s-7.611 15-17 15H18V17z"
            stroke="#38BDF8"
            strokeWidth="5"
            strokeLinejoin="round"
          />
          <circle cx="30" cy="32" r="5" fill="#10B981" />
        </svg>
      )}
    </div>
  );
}
