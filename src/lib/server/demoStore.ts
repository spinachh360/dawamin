import type { WorkspaceSnapshot } from "@/core/types";
import { createDemoWorkspaceSnapshot } from "@/lib/seed/demoWorkspace";
import { hashPinScrypt } from "./pinKdf";

const DEMO_TTL_MS = 2 * 60 * 60_000; // 2 hours auto-expiry
const MAX_DEMO_WORKSPACES = 250;

interface EphemeralEntry {
  snapshot: WorkspaceSnapshot;
  expiresAt: number;
}

const g = globalThis as unknown as { __dawaminEphemeralDemos?: Map<string, EphemeralEntry> };
function getDemoMap(): Map<string, EphemeralEntry> {
  if (!g.__dawaminEphemeralDemos) {
    g.__dawaminEphemeralDemos = new Map<string, EphemeralEntry>();
  }
  return g.__dawaminEphemeralDemos;
}

function pruneExpiredDemos(now = Date.now()): void {
  const map = getDemoMap();
  for (const [id, entry] of map.entries()) {
    if (entry.expiresAt <= now) {
      map.delete(id);
    }
  }
  while (map.size >= MAX_DEMO_WORKSPACES) {
    const oldestKey = map.keys().next().value;
    if (!oldestKey) break;
    map.delete(oldestKey);
  }
}

export function isDemoOrgId(orgId: string): boolean {
  return orgId.startsWith("demo_");
}

function stampOrganizationId(snap: WorkspaceSnapshot, orgId: string): WorkspaceSnapshot {
  return {
    ...snap,
    tenant: { ...snap.tenant, id: orgId },
    subscription: { ...snap.subscription, organizationId: orgId },
    branches: snap.branches.map((b) => ({ ...b, organizationId: orgId })),
    employees: snap.employees.map((e) => ({ ...e, organizationId: orgId })),
    shiftTemplates: snap.shiftTemplates.map((s) => ({ ...s, organizationId: orgId })),
    attendance: snap.attendance.map((a) => ({ ...a, organizationId: orgId })),
    fieldVisits: snap.fieldVisits.map((f) => ({ ...f, organizationId: orgId })),
    leaves: snap.leaves.map((l) => ({ ...l, organizationId: orgId })),
    shiftSwaps: snap.shiftSwaps.map((s) => ({ ...s, organizationId: orgId })),
    alerts: snap.alerts.map((a) => ({ ...a, organizationId: orgId })),
    auditLogs: snap.auditLogs.map((a) => ({ ...a, organizationId: orgId })),
    payrollRuns: snap.payrollRuns.map((p) => ({ ...p, organizationId: orgId })),
    apiKeys: snap.apiKeys.map((k) => ({ ...k, organizationId: orgId })),
    webhooks: snap.webhooks.map((w) => ({ ...w, organizationId: orgId })),
  };
}

export async function getOrCreateDemoWorkspace(orgId: string, companyName?: string): Promise<WorkspaceSnapshot> {
  const now = Date.now();
  pruneExpiredDemos(now);
  const map = getDemoMap();
  const existing = map.get(orgId);
  if (existing && existing.expiresAt > now) {
    return existing.snapshot;
  }

  const seeded = stampOrganizationId(createDemoWorkspaceSnapshot(companyName, orgId), orgId);
  seeded.employees = await Promise.all(
    seeded.employees.map(async (e) => ({
      ...e,
      pinHash: e.pinHash || (e.pinCode ? await hashPinScrypt(e.pinCode) : undefined),
      pinCode: "",
    }))
  );

  map.set(orgId, { snapshot: seeded, expiresAt: now + DEMO_TTL_MS });
  return seeded;
}
