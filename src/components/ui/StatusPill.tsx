"use client";

import React from "react";
import { useLocale } from "@/components/providers/LocaleProvider";

type StatusVariant =
  | "on_time"
  | "late"
  | "early_leave"
  | "absent"
  | "off_day_work"
  | "missed_punch_out"
  | "pending"
  | "approved"
  | "rejected";

const VARIANT_CLASSES: Record<StatusVariant, string> = {
  on_time: "bg-emerald-50 text-emerald-700 border-emerald-200",
  approved: "bg-emerald-50 text-emerald-700 border-emerald-200",
  late: "bg-amber-50 text-amber-800 border-amber-200",
  early_leave: "bg-amber-50 text-amber-800 border-amber-200",
  pending: "bg-amber-50 text-amber-800 border-amber-200",
  off_day_work: "bg-sky-50 text-sky-700 border-sky-200",
  absent: "bg-rose-50 text-rose-700 border-rose-200",
  missed_punch_out: "bg-rose-50 text-rose-700 border-rose-200",
  rejected: "bg-rose-50 text-rose-700 border-rose-200",
};

export function StatusPill({ status, extra }: { status: StatusVariant; extra?: string }) {
  const { t } = useLocale();
  const label = t.status[status] ?? status;

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${VARIANT_CLASSES[status]}`}
    >
      <span>{label}</span>
      {extra ? <span className="tabular-nums opacity-80">{extra}</span> : null}
    </span>
  );
}
