import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { logRouteError } from "../log";
import { consumeQuota } from "../rateLimit";
import { isBoundedString, isHttpsUrl, isIsoDate, readJsonBody } from "../validate";

/**
 * Two-org isolation at the logic level with a mocked store.
 * LIMIT: this proves the org-scoping pattern (every access keyed by
 * organizationId, cross-org ids invisible), not the live Supabase queries.
 * The static test below guards the real store file; a DB-backed integration
 * test against a staging Supabase project is still needed for full proof.
 */
class MockOrgStore<T extends { id: string }> {
  private rows = new Map<string, Map<string, T>>();
  put(orgId: string, row: T) {
    if (!this.rows.has(orgId)) this.rows.set(orgId, new Map());
    this.rows.get(orgId)!.set(row.id, row);
  }
  get(orgId: string, id: string) {
    return this.rows.get(orgId)?.get(id);
  }
  list(orgId: string) {
    return [...(this.rows.get(orgId)?.values() ?? [])];
  }
  remove(orgId: string, id: string) {
    return this.rows.get(orgId)?.delete(id) ?? false;
  }
}

describe("two-org isolation (mocked store)", () => {
  it("org B cannot read, list, or delete org A's rows by id", () => {
    const store = new MockOrgStore<{ id: string; name: string }>();
    store.put("org_a", { id: "emp_1", name: "Amina" });
    store.put("org_b", { id: "emp_2", name: "Bilal" });
    expect(store.get("org_b", "emp_1")).toBeUndefined();
    expect(store.list("org_b").map((r) => r.id)).toEqual(["emp_2"]);
    expect(store.remove("org_b", "emp_1")).toBe(false);
    expect(store.get("org_a", "emp_1")?.name).toBe("Amina");
  });
});

/**
 * Concurrent finalize guard at the logic level.
 * The live Supabase path (dbFinalizePayrollRun) now claims via conditional
 * PATCH ...&status=eq.draft and accrues only when a row changed. This test
 * pins those semantics at logic level: the transition must be
 * a single conditional claim (e.g. PATCH ...&status=eq.draft and check a row
 * came back) so exactly one caller accrues. It does not prove the DB path.
 */
describe("concurrent finalize (logic-level guard)", () => {
  it("exactly one of N concurrent claims wins and accrues once", async () => {
    const run = { status: "draft" as "draft" | "finalized", accruals: 0 };
    const claimFinalize = async () => {
      // Synchronous check-and-set models an atomic conditional UPDATE.
      if (run.status !== "draft") return false;
      run.status = "finalized";
      run.accruals += 1;
      return true;
    };
    const results = await Promise.all(Array.from({ length: 10 }, claimFinalize));
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(run.accruals).toBe(1);
  });
});

describe("static org-scoping guard for supabaseStore.ts", () => {
  it("every supabaseRest/write call carries organization_id or is allowlisted", () => {
    const file = path.join(process.cwd(), "src/lib/server/supabaseStore.ts");
    const src = readFileSync(file, "utf8");
    // Allowlist (reviewed): tenant creation (no org exists yet), tenant row
    // fetched/patched by its own id (= org id), and the pre-auth login lookup
    // by email (org unknown until the user row is found).
    const allowlist = [
      /supabaseRest<DbTenant\[\]>\("tenants"/,
      /`tenants\?id=eq\.\$\{encodeURIComponent\(orgId\)\}/,
      /users\?select=\*,tenants\(name_en\)&email=eq\./,
    ];
    const callRe = /(?:supabaseRest|write)(?:<[^>]*>)?\(/g;
    const offenders: string[] = [];
    let m: RegExpExecArray | null;
    while ((m = callRe.exec(src)) !== null) {
      const chunk = src.slice(m.index, m.index + 900);
      if (chunk.includes("organization_id")) continue;
      if (allowlist.some((re) => re.test(chunk.slice(0, 200)))) continue;
      // write(url, ...) where url was built just above with organization_id.
      if (/^write\(url\b/.test(chunk) && src.slice(Math.max(0, m.index - 400), m.index).includes("organization_id")) continue;
      offenders.push(src.slice(0, m.index).split("\n").length + ": " + chunk.slice(0, 120).replace(/\s+/g, " "));
    }
    expect(offenders).toEqual([]);
  });
});

describe("validate helpers", () => {
  it("rejects impossible dates, oversized strings, non-https webhook URLs", () => {
    expect(isIsoDate("2026-02-31")).toBe(false);
    expect(isIsoDate("2026-02-28")).toBe(true);
    expect(isBoundedString("x".repeat(501), 1, 500)).toBe(false);
    expect(isHttpsUrl("http://example.com/hook")).toBe(false);
    expect(isHttpsUrl("https://user:pass@example.com/hook")).toBe(false);
    expect(isHttpsUrl("https://example.com/hook")).toBe(true);
  });
  it("readJsonBody enforces the byte cap", async () => {
    const req = new Request("http://localhost/api", {
      method: "POST",
      body: JSON.stringify({ blob: "x".repeat(2000) }),
      headers: { "content-type": "application/json" },
    });
    await expect(readJsonBody(req, 1024)).rejects.toThrow("Request body too large");
  });
});

describe("rate limit quota + structured logging", () => {
  it("consumeQuota blocks after the limit with a retry hint", () => {
    const key = `test:${Math.random()}`;
    expect(consumeQuota(key, 2, 60_000).allowed).toBe(true);
    expect(consumeQuota(key, 2, 60_000).allowed).toBe(true);
    const blocked = consumeQuota(key, 2, 60_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
  });
  it("logRouteError emits route/org/error only", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    logRouteError("/api/leaves", new Error("db exploded"), "org_a");
    const payload = JSON.parse(String(spy.mock.calls[0][0]));
    expect(payload).toMatchObject({ route: "/api/leaves", organizationId: "org_a", errorName: "Error" });
    spy.mockRestore();
  });
});
