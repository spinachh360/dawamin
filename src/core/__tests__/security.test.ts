import { describe, expect, it } from "vitest";
import { hashPin } from "@/core/pin";
import { hashPinScrypt, isScryptPinHash, verifyPinWithMigration } from "@/lib/server/pinKdf";
import { checkRateLimit, clearRateLimit, recordRateLimitFailure } from "@/lib/server/rateLimit";
import { createStaffPunchToken, verifyStaffPunchToken } from "@/lib/server/staffPunchToken";

describe("Slow KDF PIN hashing & migration", () => {
  it("hashes with scrypt and verifies valid/invalid PINs without migration flag", async () => {
    const hash = await hashPinScrypt("482910");
    expect(isScryptPinHash(hash)).toBe(true);

    const ok = await verifyPinWithMigration("482910", { id: "u1", pinHash: hash });
    expect(ok).toEqual({ valid: true, needsMigration: false });

    const bad = await verifyPinWithMigration("100100", { id: "u1", pinHash: hash });
    expect(bad).toEqual({ valid: false, needsMigration: false });
  });

  it("verifies legacy SHA-256 hash and flags needsMigration=true on success", async () => {
    const legacy = await hashPin("4321", "emp_legacy");
    expect(isScryptPinHash(legacy)).toBe(false);

    const ok = await verifyPinWithMigration("4321", { id: "emp_legacy", pinHash: legacy });
    expect(ok).toEqual({ valid: true, needsMigration: true });

    const bad = await verifyPinWithMigration("9999", { id: "emp_legacy", pinHash: legacy });
    expect(bad).toEqual({ valid: false, needsMigration: false });
  });
});

describe("Rate limiting with exponential lockout", () => {
  it("locks out after 5 failures and resets on clearRateLimit", () => {
    const keys = [`test:ip:1.2.3.4`, `test:user:u1`];
    clearRateLimit(keys);

    for (let i = 0; i < 4; i++) {
      const f = recordRateLimitFailure(keys, 1000);
      expect(f.locked).toBe(false);
    }
    const fifth = recordRateLimitFailure(keys, 1000);
    expect(fifth.locked).toBe(true);
    expect(fifth.retryAfterSeconds).toBeGreaterThanOrEqual(30);

    const blocked = checkRateLimit(keys, 5000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);

    clearRateLimit(keys);
    expect(checkRateLimit(keys, 5000).allowed).toBe(true);
  });
});

describe("Signed staff punch token", () => {
  it("binds token strictly to organizationId and userId", () => {
    const tok = createStaffPunchToken("org_1", "emp_1", 60_000);
    expect(verifyStaffPunchToken(tok, "org_1", "emp_1")).toBe(true);
    expect(verifyStaffPunchToken(tok, "org_1", "emp_2")).toBe(false);
    expect(verifyStaffPunchToken(tok, "org_2", "emp_1")).toBe(false);
  });
});
