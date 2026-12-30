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
        ? "h-14 w-14 p-1.5"
        : "h-11 w-11 p-1";

  return (
    <div
      className={`bg-white rounded-xl border border-slate-200 shadow-xs flex items-center justify-center overflow-hidden shrink-0 ${sizeClass}`}
      aria-label={companyName}
    >
      <img
        src={logoUrl || "/icons/logo.jpg"}
        alt={companyName}
        loading="lazy"
        decoding="async"
        className="h-full w-full max-w-full object-contain"
      />
    </div>
  );
}
