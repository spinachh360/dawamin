import { randomBytes, scrypt as scryptCb, timingSafeEqual, type ScryptOptions } from "node:crypto";
import { hashPin as hashPinLegacySha256 } from "@/core/pin";

function scryptAsync(password: string, salt: string, keylen: number, options: ScryptOptions): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCb(password, salt, keylen, options, (err, derivedKey) => {
      if (err) reject(err);
      else resolve(derivedKey);
    });
  });
}

const SCRYPT_PREFIX = "scrypt$";
const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEY_LEN = 32;

/**
 * Hashes a 4-digit or 6-digit PIN using Node's scrypt slow KDF with a 16-byte random salt.
 * Format: scrypt$<N>$<r>$<p>$<saltHex>$<derivedHex>
 */
export async function hashPinScrypt(pin: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const derived = await scryptAsync(pin, salt, KEY_LEN, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
  });
  return `${SCRYPT_PREFIX}${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt}$${derived.toString("hex")}`;
}

export function isScryptPinHash(hash: string | undefined | null): boolean {
  return Boolean(hash && hash.startsWith(SCRYPT_PREFIX));
}

/**
 * Verifies a PIN against either a scrypt hash or a legacy SHA-256 hash.
 * Returns { valid, needsMigration } so callers can upgrade legacy hashes to scrypt on success.
 */
export async function verifyPinWithMigration(
  pin: string,
  employee: { id: string; pinCode?: string; pinHash?: string }
): Promise<{ valid: boolean; needsMigration: boolean }> {
  const stored = employee.pinHash;
  if (stored && stored.startsWith(SCRYPT_PREFIX)) {
    const parts = stored.split("$");
    // scrypt$N$r$p$salt$derived
    if (parts.length !== 6) return { valid: false, needsMigration: false };
    const n = Number(parts[1]);
    const r = Number(parts[2]);
    const p = Number(parts[3]);
    const salt = parts[4];
    const expectedHex = parts[5];
    if (!salt || !expectedHex || !Number.isFinite(n) || !Number.isFinite(r) || !Number.isFinite(p)) {
      return { valid: false, needsMigration: false };
    }
    const derived = await scryptAsync(pin, salt, KEY_LEN, { N: n, r, p });
    const expected = Buffer.from(expectedHex, "hex");
    if (derived.length !== expected.length) return { valid: false, needsMigration: false };
    return { valid: timingSafeEqual(derived, expected), needsMigration: false };
  }

  if (stored) {
    const legacy = await hashPinLegacySha256(pin, employee.id);
    const a = Buffer.from(legacy, "utf8");
    const b = Buffer.from(stored, "utf8");
    const valid = a.length === b.length && timingSafeEqual(a, b);
    return { valid, needsMigration: valid };
  }

  const valid = Boolean(employee.pinCode) && pin === employee.pinCode;
  return { valid, needsMigration: valid };
}
