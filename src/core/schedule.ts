import type { DayShiftRule, ShiftType, WeeklySchedule } from "./types";

export const DAY_ORDER = [6, 0, 1, 2, 3, 4, 5]; // Sat..Fri
export const DAY_NAMES_EN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const DAY_NAMES_AR = ["الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
export const isValidTime = (v: unknown): v is string => typeof v === "string" && HHMM.test(v);
export function timeToMinutes(v: string): number {
  const [h, m] = v.split(":").map(Number);
  return h * 60 + m;
}

/** Parse legacy breakWindow "13:00-16:00" into breakStart/breakEnd. */
export function parseBreakWindow(rule: DayShiftRule): DayShiftRule {
  if (rule.breakStart && rule.breakEnd) return rule;
  const m = rule.breakWindow?.match(/(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})/);
  if (!m) return rule;
  const pad = (t: string) => t.padStart(5, "0");
  const breakStart = pad(m[1]);
  const breakEnd = pad(m[2]);
  if (!isValidTime(breakStart) || !isValidTime(breakEnd)) return rule;
  return { ...rule, breakStart, breakEnd };
}

/** Normalize one day: legacy break parsed, breakWindow regenerated, split defaults. */
export function normalizeDayRule(rule: DayShiftRule): DayShiftRule {
  const r = parseBreakWindow({ ...rule });
  if (r.isOff) return { ...r, isOff: true };
  r.shiftType = r.shiftType ?? "standard";
  r.startTime = r.startTime ?? "09:00";
  r.endTime = r.endTime ?? "18:00";
  if (r.shiftType === "split") {
    r.breakStart = r.breakStart ?? "13:00";
    r.breakEnd = r.breakEnd ?? "16:00";
    r.breakWindow = `${r.breakStart}-${r.breakEnd}`;
  } else {
    delete r.breakStart;
    delete r.breakEnd;
    delete r.breakWindow;
  }
  return r;
}

export function normalizeSchedule(schedule: WeeklySchedule | undefined): WeeklySchedule {
  const out: WeeklySchedule = {};
  for (let d = 0; d <= 6; d++) {
    out[d] = normalizeDayRule(schedule?.[d] ?? { isOff: true });
  }
  return out;
}

export function defaultWeeklySchedule(): WeeklySchedule {
  const work: DayShiftRule = { isOff: false, shiftType: "standard", startTime: "09:00", endTime: "18:00" };
  return normalizeSchedule({ 0: work, 1: work, 2: work, 3: work, 4: work, 5: { isOff: true }, 6: work });
}

/** Duty minutes for a working day, break subtracted for split. Overnight wraps. */
export function dutyMinutes(rule: DayShiftRule): number {
  const r = normalizeDayRule(rule);
  if (r.isOff || !r.startTime || !r.endTime) return 0;
  const start = timeToMinutes(r.startTime);
  let end = timeToMinutes(r.endTime);
  if (r.shiftType === "overnight" || end <= start) end += 1440;
  let mins = end - start;
  if (r.shiftType === "split" && r.breakStart && r.breakEnd) {
    let bs = timeToMinutes(r.breakStart);
    let be = timeToMinutes(r.breakEnd);
    if (bs < start) bs += 1440;
    if (be <= bs) be += 1440;
    mins -= be - bs;
  }
  return Math.max(0, mins);
}

export interface ScheduleError { day: number; message: string }

/** Shared client/server validation. Returns [] when valid. */
export function validateWeeklySchedule(schedule: unknown): ScheduleError[] {
  const errors: ScheduleError[] = [];
  if (!schedule || typeof schedule !== "object") {
    return [{ day: -1, message: "Weekly schedule is required" }];
  }
  const s = schedule as Record<string, unknown>;
  for (const key of Object.keys(s)) {
    const d = Number(key);
    if (!Number.isInteger(d) || d < 0 || d > 6) {
      errors.push({ day: -1, message: `Invalid schedule day: ${key}` });
    }
  }
  let workingDays = 0;
  for (let d = 0; d <= 6; d++) {
    const raw = s[d] as DayShiftRule | undefined;
    if (!raw || typeof raw !== "object" || typeof raw.isOff !== "boolean") {
      errors.push({ day: d, message: `${DAY_NAMES_EN[d]}: schedule entry is required` });
      continue;
    }
    if (raw.isOff) continue;
    workingDays++;
    const rule = parseBreakWindow(raw);
    const shiftType: ShiftType = rule.shiftType ?? "standard";
    if (!["standard", "split", "overnight"].includes(shiftType)) {
      errors.push({ day: d, message: `${DAY_NAMES_EN[d]}: invalid shift type` });
      continue;
    }
    if (!isValidTime(rule.startTime) || !isValidTime(rule.endTime)) {
      errors.push({ day: d, message: `${DAY_NAMES_EN[d]}: duty start and end times are required (HH:mm)` });
      continue;
    }
    const start = timeToMinutes(rule.startTime);
    let end = timeToMinutes(rule.endTime);
    if (shiftType === "overnight" || end <= start) {
      if (shiftType !== "overnight" && end <= start) {
        errors.push({ day: d, message: `${DAY_NAMES_EN[d]}: duty end must be after start (or choose Overnight)` });
        continue;
      }
      end += 1440;
    }
    if (end - start < 60) {
      errors.push({ day: d, message: `${DAY_NAMES_EN[d]}: duty must be at least 1 hour` });
      continue;
    }
    if (shiftType === "split") {
      if (!isValidTime(rule.breakStart) || !isValidTime(rule.breakEnd)) {
        errors.push({ day: d, message: `${DAY_NAMES_EN[d]}: split shift needs break start and end times` });
        continue;
      }
      let bs = timeToMinutes(rule.breakStart);
      let be = timeToMinutes(rule.breakEnd);
      if (bs < start) bs += 1440;
      if (be <= bs) be += 1440;
      if (bs <= start || be >= end) {
        errors.push({ day: d, message: `${DAY_NAMES_EN[d]}: break must be inside the duty window` });
      } else if (end - start - (be - bs) < 60) {
        errors.push({ day: d, message: `${DAY_NAMES_EN[d]}: duty after break must be at least 1 hour` });
      }
    }
  }
  if (workingDays === 0 && errors.length === 0) {
    errors.push({ day: -1, message: "At least one working day is required" });
  }
  return errors;
}

function sameDuty(a: DayShiftRule, b: DayShiftRule): boolean {
  const x = normalizeDayRule(a);
  const y = normalizeDayRule(b);
  return (
    x.shiftType === y.shiftType &&
    x.startTime === y.startTime &&
    x.endTime === y.endTime &&
    x.breakStart === y.breakStart &&
    x.breakEnd === y.breakEnd
  );
}

/** True when other working days differ from the source day (prompt trigger). */
export function otherWorkingDaysDiffer(schedule: WeeklySchedule, sourceDay: number): boolean {
  const source = schedule[sourceDay];
  if (!source || source.isOff) return false;
  return DAY_ORDER.some(
    (d) => d !== sourceDay && !schedule[d]?.isOff && !sameDuty(schedule[d], source)
  );
}

/**
 * Copy duty (type/times/break) from source day to every working day.
 * Off days are never touched; each day's alternating flag is preserved.
 */
export function applyDayToWorkingDays(schedule: WeeklySchedule, sourceDay: number): WeeklySchedule {
  const source = normalizeDayRule(schedule[sourceDay]);
  if (source.isOff) return schedule;
  const out: WeeklySchedule = { ...schedule };
  for (let d = 0; d <= 6; d++) {
    const cur = schedule[d];
    if (!cur || cur.isOff) continue;
    out[d] = normalizeDayRule({
      isOff: false,
      shiftType: source.shiftType,
      startTime: source.startTime,
      endTime: source.endTime,
      breakStart: source.breakStart,
      breakEnd: source.breakEnd,
      alternating: cur.alternating,
    });
  }
  return out;
}

export function offDayNames(schedule: WeeklySchedule, isAr: boolean): string[] {
  const names = isAr ? DAY_NAMES_AR : DAY_NAMES_EN;
  return DAY_ORDER.filter((d) => schedule[d]?.isOff).map((d) =>
    isAr ? names[d] : names[d].slice(0, 3)
  );
}

export function daySummary(rule: DayShiftRule, isAr: boolean): string {
  const r = normalizeDayRule(rule);
  if (r.isOff) return isAr ? "إجازة" : "Off";
  const hours = Math.round((dutyMinutes(r) / 60) * 10) / 10;
  if (r.shiftType === "split" && r.breakStart && r.breakEnd) {
    return `${r.startTime}–${r.breakStart} · ${isAr ? "استراحة" : "break"} · ${r.breakEnd}–${r.endTime} · ${hours}h`;
  }
  return `${r.startTime}–${r.endTime} · ${hours}h`;
}
