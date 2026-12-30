import fs from "node:fs";
import path from "node:path";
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

const USERS_FILE = path.join("/tmp", "dawamin-users.json");

const globalStore = globalThis as unknown as {
  __dawaminUsers?: Map<string, DemoUserRecord>;
};

function loadFromDisk(): Map<string, DemoUserRecord> {
  const map = new Map<string, DemoUserRecord>();
  map.set("admin@dawamin.demo", {
    userId: "adm_1",
    organizationId: "org_demo_1",
    email: "admin@dawamin.demo",
    fullName: "Admin 1 (Owner)",
    companyName: "My Company",
    role: "owner",
    passwordHash: hashPassword("Dawamin2026"),
  });

  try {
    if (fs.existsSync(USERS_FILE)) {
      const raw = fs.readFileSync(USERS_FILE, "utf8");
      const list = JSON.parse(raw) as DemoUserRecord[];
      for (const u of list) {
        map.set(u.email.trim().toLowerCase(), u);
      }
    }
  } catch {
    // ignore disk read errors
  }
  return map;
}

function getStore(): Map<string, DemoUserRecord> {
  if (!globalStore.__dawaminUsers) {
    globalStore.__dawaminUsers = loadFromDisk();
  }
  return globalStore.__dawaminUsers;
}

function saveToDisk(store: Map<string, DemoUserRecord>): void {
  try {
    const list = Array.from(store.values());
    fs.writeFileSync(USERS_FILE, JSON.stringify(list, null, 2), "utf8");
  } catch {
    // ignore disk write errors
  }
}

export function findDemoUserByEmail(email: string): DemoUserRecord | undefined {
  return getStore().get(email.trim().toLowerCase());
}

export function registerDemoUser(user: DemoUserRecord): void {
  const store = getStore();
  store.set(user.email.trim().toLowerCase(), user);
  saveToDisk(store);
}
