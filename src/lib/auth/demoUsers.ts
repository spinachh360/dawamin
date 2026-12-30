import type { UserRole } from "@/core/types";
import { hashPassword } from "./password";

export interface DemoUserRecord {
  userId: string;
  organizationId: string;
  email: string;
  fullName: string;
  companyName: string;
  role: UserRole;
  passwordHash: string;
}

const globalStore = globalThis as unknown as {
  __dawaminUsers?: Map<string, DemoUserRecord>;
};

function getStore(): Map<string, DemoUserRecord> {
  if (!globalStore.__dawaminUsers) {
    globalStore.__dawaminUsers = new Map<string, DemoUserRecord>();
    // Seed default demo owner account
    globalStore.__dawaminUsers.set("admin@dawamin.demo", {
      userId: "adm_1",
      organizationId: "org_demo_1",
      email: "admin@dawamin.demo",
      fullName: "Admin 1 (Owner)",
      companyName: "My Company",
      role: "owner",
      passwordHash: hashPassword("Dawamin2026"),
    });
  }
  return globalStore.__dawaminUsers;
}

export function findDemoUserByEmail(email: string): DemoUserRecord | undefined {
  return getStore().get(email.trim().toLowerCase());
}

export function registerDemoUser(user: DemoUserRecord): void {
  getStore().set(user.email.trim().toLowerCase(), user);
}
