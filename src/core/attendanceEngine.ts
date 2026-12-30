import type {
  AttendanceRecord,
  Branch,
  DayShiftRule,
  EmployeeProfile,
  GeofenceStatus,
  TenantConfig,
} from "./types";

const EARTH_RADIUS_METERS = 6_371_000;

/**
 * Haversine distance in meters between two GPS coordinates.
 */
export function calculateDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(EARTH_RADIUS_METERS * c);
}

/**
 * Validates whether coordinates fall within a branch's configurable geofence radius.
 */
export function validateGeofence(
  lat: number | undefined,
  lon: number | undefined,
  branch: Branch
): { distanceMeters: number | undefined; status: GeofenceStatus; allowed: boolean } {
  if (branch.locationSet === false) {
    return { distanceMeters: undefined, status: "exempt", allowed: true };
  }
  if (lat === undefined || lon === undefined || Number.isNaN(lat) || Number.isNaN(lon)) {
    return { distanceMeters: undefined, status: "exempt", allowed: false };
  }
  const distanceMeters = calculateDistanceMeters(lat, lon, branch.latitude, branch.longitude);
  const inside = distanceMeters <= branch.geofenceRadiusMeters;
  return {
    distanceMeters,
    status: inside ? "inside" : "outside",
    allowed: inside,
  };
}

/**
 * Formats an ISO timestamp into YYYY-MM-DD and minutes-since-midnight in the tenant's IANA timezone.
 */
export function getLocalDateAndMinutes(
  isoTimestamp: string,
  timeZone: string
): { dateKey: string; minutesOfDay: number; dayOfWeek: number } {
  const date = new Date(isoTimestamp);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);

  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
  const year = get("year");
  const month = get("month");
  const day = get("day");
  let hour = Number(get("hour"));
  if (hour === 24) hour = 0;
  const minute = Number(get("minute"));

  const dateKey = `${year}-${month}-${day}`;
  const dayOfWeek = new Date(`${dateKey}T12:00:00Z`).getUTCDay();
  return {
    dateKey,
    minutesOfDay: hour * 60 + minute,
    dayOfWeek,
  };
}

export function parseTimeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

/**
 * Resolves an employee's effective shift for a given YYYY-MM-DD date,
 * supporting standard, split (single-punch with breakWindow), overnight,
 * fixed OFF days, and bi-weekly alternating schedules.
 */
export function resolveShiftForDate(
  employee: EmployeeProfile,
  dateKey: string,
  tenant: TenantConfig
): DayShiftRule {
  const dayOfWeek = new Date(`${dateKey}T12:00:00Z`).getUTCDay();
  const rule = employee.weeklySchedule[dayOfWeek];
  if (!rule || rule.isOff) {
    return { isOff: true };
  }

  if (rule.alternating) {
    const anchorMs = new Date(`${tenant.rotationAnchorDate}T00:00:00Z`).getTime();
    const targetMs = new Date(`${dateKey}T00:00:00Z`).getTime();
    const diffDays = Math.floor((targetMs - anchorMs) / 86_400_000);
    const weekIndex = Math.floor(diffDays / 7);
    const isEvenWeek = Math.abs(weekIndex) % 2 === 0;
    const activeOnEven = !tenant.rotationFlipped;
    const isDutyWeek = isEvenWeek === activeOnEven;
    if (!isDutyWeek) {
      return { isOff: true, alternating: true };
    }
  }

  return rule;
}

export interface PunchInInput {
  employee: EmployeeProfile;
  branch: Branch;
  tenant: TenantConfig;
  existingRecords: AttendanceRecord[];
  timestampIso: string;
  deviceId: string;
  latitude?: number;
  longitude?: number;
  enforceGeofence?: boolean;
  allowAfterShiftEnd?: boolean; // admin override only
  kioskMode?: boolean; // shared branch tablet mode (admin session + staff PIN verified)
  selfieUrl?: string;
  source?: AttendanceRecord["source"];
  offlineClientId?: string;
}

export type PunchInResult =
  | {
      ok: true;
      record: AttendanceRecord;
      bindDeviceId: string | null;
      lateStreakWarning: boolean;
      streakCount: number;
    }
  | {
      ok: false;
      errorCode: "DUPLICATE_PUNCH_IN" | "DEVICE_MISMATCH" | "OUTSIDE_GEOFENCE" | "GPS_REQUIRED" | "SHIFT_ENDED" | "ALREADY_CLOCKED_OUT_TODAY";
      distanceMeters?: number;
    };

export function evaluatePunchIn(input: PunchInInput): PunchInResult {
  const {
    employee,
    branch,
    tenant,
    existingRecords,
    timestampIso,
    deviceId,
    latitude,
    longitude,
    enforceGeofence = false,
    kioskMode = false,
    selfieUrl,
    source = "gps",
    offlineClientId,
  } = input;

  // 1. 1-to-1 Anti-Buddy-Punching Device Binding Guard (skipped on authorized branch kiosk)
  if (!kioskMode && employee.boundDeviceId && employee.boundDeviceId !== deviceId) {
    return { ok: false, errorCode: "DEVICE_MISMATCH" };
  }

  const { dateKey, minutesOfDay } = getLocalDateAndMinutes(timestampIso, tenant.timezone);

  // 2. Duplicate Punch-In Guard (open shift or already punched on same date)
  const hasOpenShift = existingRecords.some(
    (r) => r.userId === employee.id && !r.clockOutAt
  );
  if (hasOpenShift) {
    return { ok: false, errorCode: "DUPLICATE_PUNCH_IN" };
  }

  // 3. Geofence Validation (Outdoor / geofence-exempt staff still log GPS coordinates without branch radius block)
  const isGeofenceExempt = employee.workMode === "outdoor" || Boolean(employee.geofenceExempt);
  const geo = validateGeofence(latitude, longitude, branch);
  if (enforceGeofence) {
    if (isGeofenceExempt) {
      if (branch.locationSet !== false && (latitude === undefined || longitude === undefined)) {
        return { ok: false, errorCode: "GPS_REQUIRED" };
      }
    } else if (!geo.allowed) {
      return {
        ok: false,
        errorCode: latitude === undefined || longitude === undefined ? "GPS_REQUIRED" : "OUTSIDE_GEOFENCE",
        distanceMeters: geo.distanceMeters,
      };
    }
  }

  // 4. Shift Resolution & Punctuality Evaluation
  const shift = resolveShiftForDate(employee, dateKey, tenant);

  // No repeat clock-in after clock-out, except split-shift second segment
  // (after break end, max 2 segments/day). Server-enforced incl. offline sync.
  const closedToday = existingRecords.filter(
    (r) => r.userId === employee.id && r.workDate === dateKey && r.clockOutAt
  );
  if (closedToday.length > 0) {
    const splitSecond =
      closedToday.length === 1 &&
      (shift.shiftType === "split" || Boolean(shift.breakStart && shift.breakEnd)) &&
      shift.breakEnd !== undefined &&
      minutesOfDay >= parseTimeToMinutes(shift.breakEnd);
    if (!splitSecond) return { ok: false, errorCode: "ALREADY_CLOCKED_OUT_TODAY" };
  }
  // No clock-in after shift end without admin override (overnight exempt:
  // its end falls next day; off-day work stays allowed and flagged).
  if (
    !input.allowAfterShiftEnd &&
    !shift.isOff &&
    shift.endTime &&
    shift.shiftType !== "overnight" &&
    minutesOfDay > parseTimeToMinutes(shift.endTime)
  ) {
    return { ok: false, errorCode: "SHIFT_ENDED" };
  }

  let status: AttendanceRecord["status"] = "on_time";
  let lateMinutes = 0;

  if (shift.isOff || !shift.startTime) {
    status = "off_day_work";
  } else {
    const startMins = parseTimeToMinutes(shift.startTime);
    const diff = minutesOfDay - startMins;
    if (diff > tenant.gracePeriodMinutes) {
      status = "late";
      lateMinutes = diff;
    } else {
      status = "on_time";
    }
  }

  const record: AttendanceRecord = {
    id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    organizationId: tenant.id,
    userId: employee.id,
    branchId: branch.id,
    workDate: dateKey,
    clockInAt: timestampIso,
    clockOutAt: null,
    latitude,
    longitude,
    distanceMeters: geo.distanceMeters,
    geofenceStatus: isGeofenceExempt ? "exempt" : geo.status,
    selfieUrl,
    source,
    status,
    lateMinutes,
    earlyLeaveMinutes: 0,
    overtimeMinutes: 0,
    deviceId,
    offlineClientId,
  };

  const streak = evaluateLateStreak([...existingRecords, record], employee, tenant, dateKey);

  return {
    ok: true,
    record,
    bindDeviceId: kioskMode || employee.boundDeviceId ? null : deviceId,
    lateStreakWarning: streak.shouldTriggerAlert,
    streakCount: streak.streak,
  };
}

export interface PunchOutInput {
  employee: EmployeeProfile;
  branch?: Branch;
  tenant: TenantConfig;
  existingRecords: AttendanceRecord[];
  timestampIso: string;
  deviceId: string;
  latitude?: number;
  longitude?: number;
  enforceGeofence?: boolean;
  kioskMode?: boolean;
}

export type PunchOutResult =
  | { ok: true; record: AttendanceRecord }
  | {
      ok: false;
      errorCode: "NO_ACTIVE_SHIFT" | "DEVICE_MISMATCH" | "OUTSIDE_GEOFENCE" | "GPS_REQUIRED";
      distanceMeters?: number;
    };

export function evaluatePunchOut(input: PunchOutInput): PunchOutResult {
  const {
    employee,
    branch,
    tenant,
    existingRecords,
    timestampIso,
    deviceId,
    latitude,
    longitude,
    enforceGeofence = false,
    kioskMode = false,
  } = input;

  if (!kioskMode && employee.boundDeviceId && employee.boundDeviceId !== deviceId) {
    return { ok: false, errorCode: "DEVICE_MISMATCH" };
  }

  if (enforceGeofence && branch) {
    const isGeofenceExempt = employee.workMode === "outdoor" || Boolean(employee.geofenceExempt);
    const geo = validateGeofence(latitude, longitude, branch);
    if (isGeofenceExempt) {
      if (branch.locationSet !== false && (latitude === undefined || longitude === undefined)) {
        return { ok: false, errorCode: "GPS_REQUIRED" };
      }
    } else if (!geo.allowed) {
      return {
        ok: false,
        errorCode: latitude === undefined || longitude === undefined ? "GPS_REQUIRED" : "OUTSIDE_GEOFENCE",
        distanceMeters: geo.distanceMeters,
      };
    }
  }

  const active = existingRecords.find(
    (r) => r.userId === employee.id && !r.clockOutAt
  );
  if (!active) {
    return { ok: false, errorCode: "NO_ACTIVE_SHIFT" };
  }

  const shift = resolveShiftForDate(employee, active.workDate, tenant);
  const { minutesOfDay: outMins, dateKey: outDateKey } = getLocalDateAndMinutes(
    timestampIso,
    tenant.timezone
  );

  let earlyLeaveMinutes = 0;
  let overtimeMinutes = 0;
  let status = active.status;

  if (!shift.isOff && shift.startTime && shift.endTime) {
    const startMins = parseTimeToMinutes(shift.startTime);
    let endMins = parseTimeToMinutes(shift.endTime);

    // Overnight shift adjustment
    if (shift.shiftType === "overnight" || endMins <= startMins) {
      endMins += 1440;
    }

    const effectiveOutMins =
      outDateKey > active.workDate ? outMins + 1440 : outMins;

    const earlyDiff = endMins - effectiveOutMins;
    const overDiff = effectiveOutMins - endMins;

    if (earlyDiff > tenant.earlyLeaveGraceMinutes) {
      earlyLeaveMinutes = earlyDiff;
      if (status === "on_time") {
        status = "early_leave";
      }
    } else if (overDiff > tenant.overtimeThresholdMinutes) {
      overtimeMinutes = overDiff;
    }
  }

  return {
    ok: true,
    record: {
      ...active,
      // Clock-out auto-ends an open break so minutes are recorded.
      breakStartedAt: null,
      breakEndedAt: active.breakStartedAt ? timestampIso : active.breakEndedAt ?? null,
      breakMinutes:
        (active.breakMinutes ?? 0) +
        (active.breakStartedAt
          ? Math.max(0, Math.round((Date.parse(timestampIso) - Date.parse(active.breakStartedAt)) / 60000))
          : 0),
      clockOutAt: timestampIso,
      earlyLeaveMinutes,
      overtimeMinutes,
      status,
    },
  };
}

/**
 * Auto-flags unclosed shifts from prior calendar days as MISSED_PUNCH_OUT.
 */
export function flagMissedPunchOuts(
  records: AttendanceRecord[],
  currentDateKey: string
): AttendanceRecord[] {
  return records.map((rec) => {
    if (!rec.clockOutAt && rec.workDate < currentDateKey && rec.status !== "missed_punch_out") {
      return { ...rec, status: "missed_punch_out" };
    }
    return rec;
  });
}

/**
 * Walks backward across an employee's scheduled working days, skipping scheduled OFF days,
 * and resets to 0 on the first ON_TIME punch. Triggers alert when streak > lateStreakThreshold.
 */
export function evaluateLateStreak(
  records: AttendanceRecord[],
  employee: EmployeeProfile,
  tenant: TenantConfig,
  upToDateKey: string
): { streak: number; shouldTriggerAlert: boolean } {
  const byDate = new Map<string, AttendanceRecord>();
  for (const r of records) {
    if (r.userId === employee.id) {
      byDate.set(r.workDate, r);
    }
  }

  let streak = 0;
  const cursor = new Date(`${upToDateKey}T12:00:00Z`);

  for (let i = 0; i < 60; i++) {
    const key = cursor.toISOString().slice(0, 10);
    const shift = resolveShiftForDate(employee, key, tenant);

    if (!shift.isOff) {
      const rec = byDate.get(key);
      if (rec) {
        if (rec.status === "late") {
          streak += 1;
        } else if (rec.status === "on_time") {
          break;
        }
      } else if (i > 0) {
        // No record on a past working day breaks consecutive arrival streak
        break;
      }
    }
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }

  return {
    streak,
    shouldTriggerAlert: streak > tenant.lateStreakThreshold,
  };
}

export interface ParsedZKTecoRow {
  zktecoPin: string;
  timestampIso: string;
  workDate: string;
}

/**
 * Parses legacy ZKTeco biometric CSV/TSV export lines:
 * Format: PIN,YYYY-MM-DD HH:mm:ss[,status]
 */
export function parseZKTecoCsv(csvText: string): ParsedZKTecoRow[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const results: ParsedZKTecoRow[] = [];
  for (const line of lines) {
    if (line.toLowerCase().startsWith("pin") || line.toLowerCase().startsWith("id")) {
      continue;
    }
    const cols = line.split(/[,\t;]+/).map((c) => c.trim());
    if (cols.length < 2) continue;
    const zktecoPin = cols[0];
    const rawDate = cols[1];
    const parsed = new Date(rawDate.replace(" ", "T"));
    if (!zktecoPin || Number.isNaN(parsed.getTime())) continue;
    results.push({
      zktecoPin,
      timestampIso: parsed.toISOString(),
      workDate: rawDate.slice(0, 10),
    });
  }
  return results;
}
