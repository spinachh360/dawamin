"use client";

import React, { useState } from "react";
import {
  DAY_NAMES_AR,
  DAY_NAMES_EN,
  DAY_ORDER,
  applyDayToWorkingDays,
  daySummary,
  normalizeDayRule,
  normalizeSchedule,
  offDayNames,
  otherWorkingDaysDiffer,
  validateWeeklySchedule,
} from "@/core/schedule";
import type { DayShiftRule, ShiftType, WeeklySchedule } from "@/core/types";

interface Props {
  schedule: WeeklySchedule;
  isAr: boolean;
  onChange: (schedule: WeeklySchedule) => void;
}

const inputCls = "rounded-lg border border-slate-200 bg-white px-2 py-1.5 tabular-nums min-h-[36px]";

export function WeeklyScheduleEditor({ schedule, isAr, onChange }: Props) {
  const [promptDay, setPromptDay] = useState<number | null>(null);
  const names = isAr ? DAY_NAMES_AR : DAY_NAMES_EN;
  const short = (d: number) => (isAr ? names[d] : names[d].slice(0, 3));
  const errors = validateWeeklySchedule(schedule);
  const errorByDay = new Map(errors.filter((e) => e.day >= 0).map((e) => [e.day, e.message]));

  const setSchedule = (next: WeeklySchedule, changedDay?: number) => {
    const normalized = normalizeSchedule(next);
    onChange(normalized);
    if (changedDay !== undefined && otherWorkingDaysDiffer(normalized, changedDay)) {
      setPromptDay(changedDay);
    } else if (changedDay !== undefined) {
      setPromptDay(null);
    }
  };

  const updateDay = (dow: number, patch: Partial<DayShiftRule>, prompt = true) => {
    const rule = normalizeDayRule(schedule[dow] ?? { isOff: true });
    const nextRule = normalizeDayRule({ ...rule, ...patch });
    // Switching to split pre-fills break selectors so they are never empty.
    setSchedule({ ...schedule, [dow]: nextRule }, prompt && !nextRule.isOff ? dow : undefined);
  };

  const toggleOff = (dow: number) => {
    const rule = schedule[dow] ?? { isOff: true };
    updateDay(dow, { isOff: !rule.isOff }, false);
    setPromptDay(null);
  };

  const promptRule = promptDay !== null ? schedule[promptDay] : null;
  const offNames = offDayNames(schedule, isAr);

  return (
    <div className="space-y-3">
      {/* Weekly off picker */}
      <div>
        <div className="font-semibold text-slate-600 mb-1.5">
          {isAr ? "أيام الإجازة الأسبوعية" : "Weekly off days"}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {DAY_ORDER.map((dow) => {
            const off = Boolean(schedule[dow]?.isOff);
            return (
              <button
                key={dow}
                type="button"
                aria-pressed={off}
                onClick={() => toggleOff(dow)}
                className={`rounded-full px-3 py-1.5 text-[11px] font-semibold border min-h-[36px] ${
                  off
                    ? "bg-slate-900 text-white border-slate-900"
                    : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                }`}
              >
                {short(dow)}{off ? ` · ${isAr ? "إجازة" : "OFF"}` : ""}
              </button>
            );
          })}
        </div>
      </div>

      {/* Apply-to-all-working-days prompt */}
      {promptDay !== null && promptRule && !promptRule.isOff && (
        <div className="rounded-xl border border-sky-200 bg-sky-50 p-3 space-y-2" role="alert">
          <p className="text-slate-800">
            {isAr
              ? `تطبيق دوام ${names[promptDay]} (${daySummary(promptRule, true)}) على كل أيام العمل؟ ${offNames.length ? `أيام الإجازة (${offNames.join("، ")}) تبقى إجازة.` : ""}`
              : `Apply ${short(promptDay)} ${daySummary(promptRule, false)} to all working days?${offNames.length ? ` Off days (${offNames.join(", ")}) stay off.` : ""}`}
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="rounded-lg bg-slate-900 px-3 py-1.5 font-semibold text-white min-h-[36px]"
              onClick={() => {
                onChange(applyDayToWorkingDays(normalizeSchedule(schedule), promptDay));
                setPromptDay(null);
              }}
            >
              {isAr ? "تطبيق على كل أيام العمل" : "Apply to all working days"}
            </button>
            <button
              type="button"
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700 min-h-[36px]"
              onClick={() => setPromptDay(null)}
            >
              {isAr ? `فقط ${names[promptDay]}` : `Only ${short(promptDay)}`}
            </button>
          </div>
        </div>
      )}

      {/* Per-day rows */}
      <div className="space-y-2">
        {DAY_ORDER.map((dow) => {
          const rule = normalizeDayRule(schedule[dow] ?? { isOff: true });
          const err = errorByDay.get(dow);
          return (
            <div
              key={dow}
              className={`rounded-xl border p-2.5 space-y-2 ${err ? "border-rose-300 bg-rose-50" : "border-slate-200 bg-[#F8FAFC]"}`}
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="w-14 font-semibold">{short(dow)}</span>
                <label className="inline-flex items-center gap-1">
                  <input type="checkbox" checked={rule.isOff} onChange={() => toggleOff(dow)} />
                  <span>OFF</span>
                </label>
                {!rule.isOff && (
                  <>
                    <select
                      value={rule.shiftType || "standard"}
                      onChange={(e) => updateDay(dow, { shiftType: e.target.value as ShiftType })}
                      className={inputCls}
                      aria-label={isAr ? "نوع الدوام" : "Shift type"}
                    >
                      <option value="standard">{isAr ? "قياسي" : "Standard"}</option>
                      <option value="split">{isAr ? "مقسم" : "Split"}</option>
                      <option value="overnight">{isAr ? "ليلي" : "Overnight"}</option>
                    </select>
                    <span className="font-semibold text-slate-600">{isAr ? "الدوام" : "Duty"}</span>
                    <div className="flex items-center gap-1" dir="ltr">
                      <input
                        type="time" value={rule.startTime || "09:00"}
                        onChange={(e) => updateDay(dow, { startTime: e.target.value })}
                        className={inputCls} aria-label={`${names[dow]} duty start`}
                      />
                      <span className="text-slate-400">–</span>
                      <input
                        type="time" value={rule.endTime || "18:00"}
                        onChange={(e) => updateDay(dow, { endTime: e.target.value })}
                        className={inputCls} aria-label={`${names[dow]} duty end`}
                      />
                    </div>
                    <label className="inline-flex items-center gap-1">
                      <input
                        type="checkbox" checked={Boolean(rule.alternating)}
                        onChange={(e) => updateDay(dow, { alternating: e.target.checked }, false)}
                      />
                      <span>{isAr ? "متناوب" : "Alt"}</span>
                    </label>
                    <button
                      type="button"
                      className="text-[11px] font-semibold text-sky-700 underline"
                      onClick={() => {
                        onChange(applyDayToWorkingDays(normalizeSchedule(schedule), dow));
                        setPromptDay(null);
                      }}
                    >
                      {isAr ? "نسخ لكل أيام العمل" : "Copy to all working days"}
                    </button>
                  </>
                )}
              </div>

              {!rule.isOff && rule.shiftType === "split" && (
                <div className="flex flex-wrap items-center gap-2 ps-14">
                  <span className="font-semibold text-slate-600">{isAr ? "الاستراحة" : "Break"}</span>
                  <div className="flex items-center gap-1" dir="ltr">
                    <input
                      type="time" value={rule.breakStart || "13:00"}
                      onChange={(e) => updateDay(dow, { breakStart: e.target.value })}
                      className={inputCls} aria-label={`${names[dow]} break start`}
                    />
                    <span className="text-slate-400">–</span>
                    <input
                      type="time" value={rule.breakEnd || "16:00"}
                      onChange={(e) => updateDay(dow, { breakEnd: e.target.value })}
                      className={inputCls} aria-label={`${names[dow]} break end`}
                    />
                  </div>
                  <span className="text-slate-500 tabular-nums" dir="ltr">{daySummary(rule, isAr)}</span>
                </div>
              )}
              {!rule.isOff && rule.shiftType !== "split" && (
                <div className="ps-14 text-slate-500 tabular-nums" dir="ltr">{daySummary(rule, isAr)}</div>
              )}
              {err && <p className="text-rose-700 font-semibold">{err}</p>}
            </div>
          );
        })}
      </div>
      {errors.filter((e) => e.day < 0).map((e) => (
        <p key={e.message} className="text-rose-700 font-semibold">{e.message}</p>
      ))}
    </div>
  );
}
