/**
 * Hand-rolled request validation shared by API routes (no new dependency).
 * Validators return booleans / narrowed values; routes decide the errorCode.
 * Arabic UI text for these codes is mapped client-side (see README "API error codes").
 */

export class BodyTooLargeError extends Error {
  constructor() {
    super("Request body too large");
    this.name = "BodyTooLargeError";
  }
}

/** Read a JSON body with a hard byte cap. Throws BodyTooLargeError / SyntaxError. */
export async function readJsonBody<T>(req: Request, maxBytes = 16_384): Promise<T> {
  const declared = Number(req.headers.get("content-length") ?? "");
  if (Number.isFinite(declared) && declared > maxBytes) throw new BodyTooLargeError();
  const text = await req.text();
  if (new TextEncoder().encode(text).byteLength > maxBytes) throw new BodyTooLargeError();
  return JSON.parse(text) as T;
}

export function isBoundedString(v: unknown, min: number, max: number): v is string {
  return typeof v === "string" && v.trim().length >= min && v.trim().length <= max;
}

export function isOptionalBoundedString(v: unknown, max: number): v is string | undefined {
  return v === undefined || v === null || (typeof v === "string" && v.length <= max);
}

export function isId(v: unknown): v is string {
  return typeof v === "string" && v.length >= 1 && v.length <= 128 && !/[\s\u0000-\u001f]/.test(v);
}

export function isEnum<T extends string>(v: unknown, allowed: readonly T[]): v is T {
  return typeof v === "string" && (allowed as readonly string[]).includes(v);
}

export function isFiniteNumberInRange(v: unknown, min: number, max: number): v is number {
  return typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;
}

/** Real calendar date in YYYY-MM-DD form (rejects e.g. 2026-02-31). */
export function isIsoDate(v: unknown): v is string {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

export function isHttpsUrl(v: unknown, max = 2048): v is string {
  if (!isBoundedString(v, 9, max)) return false;
  try {
    const u = new URL(v);
    return u.protocol === "https:" && !u.username && !u.password;
  } catch {
    return false;
  }
}
