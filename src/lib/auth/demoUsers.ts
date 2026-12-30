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

// Account store: DAWAMIN_USERS_FILE must point to a persistent, private path
// in production (Batch 2 replaces this with Supabase Auth). Fail closed:
// no /tmp fallback, no seeded known-credential owner in production.
function usersFile(): string | null {
  const configured = process.env.DAWAMIN_USERS_FILE;
  if (configured) return configured;
  if (process.env.NODE_ENV === "production") {
    throw new Error("DAWAMIN_USERS_FILE must be set in production (persistent private path)");
  }
  return path.join(process.cwd(), ".data", "dawamin-users.json");
}

const globalStore = globalThis as unknown as {
  __dawaminUsers?: Map<string, DemoUserRecord>;
};

function loadFromDisk(): Map<string, DemoUserRecord> {
  const map = new Map<string, DemoUserRecord>();
  // Known demo owner only outside production, or when explicitly enabled.
  if (process.env.NODE_ENV !== "production" || process.env.DAWAMIN_DEMO_LOGIN === "enabled") {
    map.set("admin@dawamin.demo", {
      userId: "adm_1",
      organizationId: "org_demo_1",
      email: "admin@dawamin.demo",
      fullName: "Admin 1 (Owner)",
      companyName: "My Company",
      role: "owner",
      passwordHash: hashPassword("Dawamin2026"),
    });
  }
  const file = usersFile();
  try {
    if (file && fs.existsSync(file)) {
      const list = JSON.parse(fs.readFileSync(file, "utf8")) as DemoUserRecord[];
      for (const u of list) map.set(u.email.trim().toLowerCase(), u);
    }
  } catch (err) {
    if (process.env.NODE_ENV === "production") throw err;
  }
  return map;
}

function getStore(): Map<string, DemoUserRecord> {
  if (!globalStore.__dawaminUsers) globalStore.__dawaminUsers = loadFromDisk();
  return globalStore.__dawaminUsers;
}

function saveToDisk(store: Map<string, DemoUserRecord>): void {
  const file = usersFile();
  if (!file) return;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(Array.from(store.values()), null, 2), {
    encoding: "utf8",
    mode: 0o600,
  });
}

export function findDemoUserByEmail(email: string): DemoUserRecord | undefined {
  return getStore().get(email.trim().toLowerCase());
}

export function registerDemoUser(user: DemoUserRecord): void {
  const store = getStore();
  const key = user.email.trim().toLowerCase();
  if (store.has(key)) throw new Error("EMAIL_EXISTS");
  store.set(key, user);
  saveToDisk(store);
}
