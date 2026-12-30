import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

export const STAFF_PUNCH_COOKIE = "dawamin_staff_punch";

interface StaffPunchClaims {
  organizationId: string;
  userId: string;
  exp: number;
}

function getSigningSecret(): string {
  const secret = process.env.AUTH_SECRET;
  if (secret && secret.length >= 32) return secret;
  if (process.env.NODE_ENV === "production") {
    throw new Error("AUTH_SECRET must be set (min 32 chars) in production");
  }
  const g = globalThis as unknown as { __dawaminDevSecret?: string };
  if (!g.__dawaminDevSecret) {
    g.__dawaminDevSecret = "dev-ephemeral-staff-punch-key-0000000000000000";
  }
  return g.__dawaminDevSecret;
}

function sign(encoded: string): string {
  return createHmac("sha256", getSigningSecret()).update(encoded).digest("base64url");
}

export function createStaffPunchToken(organizationId: string, userId: string, ttlMs = 15 * 60_000): string {
  const claims: StaffPunchClaims = {
    organizationId,
    userId,
    exp: Date.now() + ttlMs,
  };
  const encoded = Buffer.from(JSON.stringify(claims), "utf8").toString("base64url");
  return `${encoded}.${sign(encoded)}`;
}

export function verifyStaffPunchToken(token: string | undefined, organizationId: string, userId: string): boolean {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [encoded, sig] = parts;
  const expected = sign(encoded);
  const a = Buffer.from(sig, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) return false;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as StaffPunchClaims;
    return (
      parsed.organizationId === organizationId &&
      parsed.userId === userId &&
      typeof parsed.exp === "number" &&
      Date.now() <= parsed.exp
    );
  } catch {
    return false;
  }
}

export async function hasVerifiedStaffPunchCookie(organizationId: string, userId: string): Promise<boolean> {
  const store = await cookies();
  const token = store.get(STAFF_PUNCH_COOKIE)?.value;
  return verifyStaffPunchToken(token, organizationId, userId);
}
