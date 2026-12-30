/**
 * In-memory rate limiter with exponential lockout/backoff.
 *
 * Deployment note: Designed for single-instance deployments (e.g. Cloud Run Starter Tier
 * with `--max=1`). If scaling horizontally (`--max-instances > 1`), replace `buckets`
 * with a shared Redis/Upstash or Postgres-backed store so lockouts are shared across instances.
 */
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

/**
 * Extracts client IP safely without blindly trusting spoofable leftmost X-Forwarded-For entries.
 * On Cloud Run / Envoy reverse proxies, the proxy appends the verified peer IP to the rightmost slot.
 */
export function getClientIp(req: Request): string {
  const xff = req.headers.get("x-forwarded-for");
  if (xff) {
    const parts = xff
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const rightmost = parts[parts.length - 1];
    if (rightmost) return rightmost;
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

const gQuota = globalThis as unknown as { __dawaminQuota?: Map<string, { count: number; resetAt: number }> };
const quotaBuckets = (gQuota.__dawaminQuota ??= new Map<string, { count: number; resetAt: number }>());

export function consumeQuota(
  key: string,
  maxRequests: number,
  windowMs: number,
  now = Date.now()
): { allowed: boolean; retryAfterSeconds: number } {
  const prev = quotaBuckets.get(key);
  if (!prev || prev.resetAt <= now) {
    quotaBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSeconds: 0 };
  }
  if (prev.count >= maxRequests) {
    return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((prev.resetAt - now) / 1000)) };
  }
  prev.count += 1;
  return { allowed: true, retryAfterSeconds: 0 };
}

