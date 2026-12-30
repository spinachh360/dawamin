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
        <svg viewBox="0 0 128 128" className="h-full w-full object-contain" fill="none">
          <path
            d="M34 22H62C85.196 22 104 40.804 104 64C104 82.9 91.5 98.9 74.3 104.2L65.5 90.2C77.7 87.2 86.8 76.7 86.8 64C86.8 49.1 74.7 37 59.8 37C44.9 37 32.8 49.1 32.8 64C32.8 69.2 34.3 74.1 36.9 78.2C34.8 73.1 34 67.5 34 62V22Z"
            fill="#0F172A"
          />
          <path
            d="M39.5 47.5C34.6 56.8 34.5 68.7 41.2 79.1C47.5 88.9 58.6 97.6 61.8 106.5L71.2 94.2C61.8 90.2 52.8 83.2 47.6 73.8C42.9 65.3 41.5 55.6 39.5 47.5Z"
            fill="#0EA5E9"
          />
          <path d="M53.5 93.8L62.2 109L71.2 94.2L61.8 88.5Z" fill="#0EA5E9" />
          <circle cx="62" cy="94" r="5.5" fill="#10B981" />
          <path
            d="M62 43V64L75 73"
            stroke="#0EA5E9"
            strokeWidth="6.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="62" cy="64" r="4.5" fill="#0F172A" />
        </svg>
      )}
    </div>
  );
}
