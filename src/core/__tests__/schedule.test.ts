import { describe, expect, it } from "vitest";
import {
  applyDayToWorkingDays,
  defaultWeeklySchedule,
  dutyMinutes,
  normalizeSchedule,
  otherWorkingDaysDiffer,
  parseBreakWindow,
  validateWeeklySchedule,
} from "@/core/schedule";
import { getContractedDailyHours } from "@/core/payrollEngine";
import type { EmployeeProfile } from "@/core/types";

describe("schedule (split break, apply-to-all, validation)", () => {
  it("parses legacy breakWindow and regenerates it on normalize", () => {
    const parsed = parseBreakWindow({ isOff: false, shiftType: "split", startTime: "09:00", endTime: "23:00", breakWindow: "13:00-16:00" });
    expect(parsed.breakStart).toBe("13:00");
    expect(parsed.breakEnd).toBe("16:00");
    const normalized = normalizeSchedule({ 1: parsed });
    expect(normalized[1].breakWindow).toBe("13:00-16:00");
  });

  it("split contracted hours subtract break: 09-23 break 13-16 = 11h", () => {
    expect(dutyMinutes({ isOff: false, shiftType: "split", startTime: "09:00", endTime: "23:00", breakStart: "13:00", breakEnd: "16:00" })).toBe(660);
    const emp = {
      weeklySchedule: {
        1: { isOff: false, shiftType: "split", startTime: "09:00", endTime: "23:00", breakWindow: "13:00-16:00" },
        5: { isOff: true },
      },
    } as unknown as EmployeeProfile;
    expect(getContractedDailyHours(emp)).toBe(11);
  });

  it("apply Monday to all working days preserves off day and alternating", () => {
    const schedule = defaultWeeklySchedule(); // Fri off
    schedule[1] = { isOff: false, shiftType: "split", startTime: "08:00", endTime: "20:00", breakStart: "13:00", breakEnd: "16:00" };
    schedule[2] = { ...schedule[2], alternating: true };
    expect(otherWorkingDaysDiffer(schedule, 1)).toBe(true);
    const applied = applyDayToWorkingDays(schedule, 1);
    expect(applied[5].isOff).toBe(true);
    for (const d of [0, 1, 2, 3, 4, 6]) {
      expect(applied[d].startTime).toBe("08:00");
      expect(applied[d].endTime).toBe("20:00");
      expect(applied[d].breakStart).toBe("13:00");
      expect(applied[d].breakWindow).toBe("13:00-16:00");
    }
    expect(applied[2].alternating).toBe(true);
    expect(otherWorkingDaysDiffer(applied, 1)).toBe(false);
  });

  it("validator rejects break outside duty and end before start", () => {
    const bad = defaultWeeklySchedule();
    bad[1] = { isOff: false, shiftType: "split", startTime: "09:00", endTime: "18:00", breakStart: "07:00", breakEnd: "08:00" };
    expect(validateWeeklySchedule(bad).some((e) => e.day === 1)).toBe(true);
    const bad2 = defaultWeeklySchedule();
    bad2[2] = { isOff: false, shiftType: "standard", startTime: "18:00", endTime: "09:00" };
    expect(validateWeeklySchedule(bad2).some((e) => e.day === 2)).toBe(true);
    expect(validateWeeklySchedule(defaultWeeklySchedule())).toEqual([]);
  });
});
