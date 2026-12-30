interface Bucket {
  failures: number;
  firstFailureAt: number;
  lockedUntil: number;
}

const g = globalThis as unknown as { __dawaminRateLimit?: Map<string, Bucket> };
const buckets = (g.__dawaminRateLimit ??= new Map<string, Bucket>());

const WINDOW_MS = 15 * 60_000;
const MAX_FREE_FAILURES = 5;
const BASE_LOCK_MS = 30_000;
const MAX_LOCK_MS = 15 * 60_000;

export function getClientIp(req: Request): string {
  const xff = req.headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first;
  }
  return req.headers.get("x-real-ip")?.trim() || "unknown";
}

export function checkRateLimit(keys: string[], now = Date.now()): { allowed: boolean; retryAfterSeconds: number } {
  let maxWaitMs = 0;
  for (const key of keys) {
    const b = buckets.get(key);
    if (!b) continue;
    if (b.lockedUntil > now) {
      maxWaitMs = Math.max(maxWaitMs, b.lockedUntil - now);
    } else if (now - b.firstFailureAt > WINDOW_MS && b.lockedUntil <= now) {
      buckets.delete(key);
    }
  }
  if (maxWaitMs > 0) {
    return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil(maxWaitMs / 1000)) };
  }
  return { allowed: true, retryAfterSeconds: 0 };
}

export function recordRateLimitFailure(keys: string[], now = Date.now()): { locked: boolean; retryAfterSeconds: number } {
  let maxLockMs = 0;
  for (const key of keys) {
    const prev = buckets.get(key);
    const expired = !prev || (now - prev.firstFailureAt > WINDOW_MS && prev.lockedUntil <= now);
    const failures = expired ? 1 : prev.failures + 1;
    const firstFailureAt = expired ? now : prev.firstFailureAt;

    let lockedUntil = prev && prev.lockedUntil > now ? prev.lockedUntil : 0;
    if (failures >= MAX_FREE_FAILURES) {
      const exponent = Math.min(5, failures - MAX_FREE_FAILURES);
      const lockMs = Math.min(MAX_LOCK_MS, BASE_LOCK_MS * Math.pow(2, exponent));
      lockedUntil = Math.max(lockedUntil, now + lockMs);
      maxLockMs = Math.max(maxLockMs, lockedUntil - now);
    }

    buckets.set(key, { failures, firstFailureAt, lockedUntil });
  }
  return {
    locked: maxLockMs > 0,
    retryAfterSeconds: maxLockMs > 0 ? Math.max(1, Math.ceil(maxLockMs / 1000)) : 0,
  };
}

export function clearRateLimit(keys: string[]): void {
  for (const key of keys) {
    buckets.delete(key);
  }
}
