import { afterEach, describe, expect, it } from "vitest";
import { findDemoUserByEmail } from "@/lib/auth/demoUsers";
import { getOrCreateDemoWorkspace, isDemoOrgId } from "@/lib/server/demoStore";
import { getSupabaseConfig } from "@/lib/server/supabaseClient";
import { reviewAlertForOrg } from "@/lib/server/workspaceService";

describe("Ephemeral demo isolation & fail-closed guarantees", () => {
  const origEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...origEnv };
  });

  it("isolates per-visitor ephemeral demo workspaces without shared org_demo_1 state", async () => {
    const idA = `demo_${crypto.randomUUID()}`;
    const idB = `demo_${crypto.randomUUID()}`;
    expect(isDemoOrgId(idA)).toBe(true);
    expect(isDemoOrgId("5d931b60-5770-4a9f-bb22-48d66b38e63b")).toBe(false);

    const wsA = await getOrCreateDemoWorkspace(idA);
    const wsB = await getOrCreateDemoWorkspace(idB);
    expect(wsA.tenant.id).toBe(idA);
    expect(wsB.tenant.id).toBe(idB);
    expect(wsA.alerts.length).toBeGreaterThan(0);

    const targetAlertId = wsA.alerts[0].id;
    await reviewAlertForOrg(idA, targetAlertId, "Demo Visitor A");

    const afterA = await getOrCreateDemoWorkspace(idA);
    const afterB = await getOrCreateDemoWorkspace(idB);
    expect(afterA.alerts.find((a) => a.id === targetAlertId)?.reviewedBy).toBe("Demo Visitor A");
    expect(afterB.alerts.find((a) => a.id === targetAlertId)?.reviewedBy).toBeUndefined();
  });

  it("removes known admin@dawamin.demo login in all modes", () => {
    process.env.DAWAMIN_DEMO_LOGIN = "enabled";
    expect(findDemoUserByEmail("admin@dawamin.demo")).toBeUndefined();
  });

  it("fails closed in production when Supabase env vars are missing even if DAWAMIN_DEMO_LOGIN=enabled", () => {
    process.env = {
      ...origEnv,
      NODE_ENV: "production",
      DAWAMIN_DEMO_LOGIN: "enabled",
      SUPABASE_URL: "",
      NEXT_PUBLIC_SUPABASE_URL: "",
      SUPABASE_SERVICE_ROLE_KEY: "",
    };
    expect(() => getSupabaseConfig()).toThrow(/SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY/);
  });
});
