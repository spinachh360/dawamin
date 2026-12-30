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
        <svg viewBox="0 0 100 100" className="h-full w-full object-contain" fill="none">
          <path
            d="M20 14C20 11.8 21.8 10 24 10H52C71.33 10 87 25.67 87 45C87 61.2 76 74.8 61.1 78.8L54.2 66.8C64.4 65.7 72.5 56.3 72.5 45C72.5 32.85 62.65 23 50.5 23C38.35 23 28.5 32.85 28.5 45C28.5 48.2 29.2 51.2 30.4 53.9C24.1 50.1 20 43.4 20 35.5V14Z"
            fill="#0F172A"
          />
          <path
            d="M31.5 35.5C27.2 44.8 27.8 56.5 34.4 66.5C39.2 73.8 45.2 81.2 48.5 90.5L58.8 78.2C50.4 74.8 42.8 68.4 38.2 59.8C34.2 52.3 32.7 43.6 31.5 35.5Z"
            fill="#0EA5E9"
          />
          <circle cx="48.5" cy="76.5" r="4.8" fill="#10B981" />
          <path
            d="M51.5 29.5V45L62.5 52.5"
            stroke="#0EA5E9"
            strokeWidth="5.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="51.5" cy="45" r="3.8" fill="#0EA5E9" />
        </svg>
      )}
    </div>
  );
}
