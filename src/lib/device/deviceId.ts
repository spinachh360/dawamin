import type { OfflinePunchItem } from "@/core/types";

const DEVICE_STORAGE_KEY = "dawamin_device_id";
const OFFLINE_QUEUE_KEY = "dawamin_offline_punch_queue";
const DB_NAME = "dawamin_pwa_db";
const STORE_NAME = "kv_store";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet<T>(key: string): Promise<T | null> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

async function idbSet<T>(key: string, value: T): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const req = tx.objectStore(STORE_NAME).put(value, key);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // fallback handled by localStorage
  }
}

export async function getOrCreateDeviceId(): Promise<string> {
  if (typeof window === "undefined") return "server_device";
  const fromIdb = await idbGet<string>(DEVICE_STORAGE_KEY);
  if (fromIdb) return fromIdb;

  const fromLs = window.localStorage.getItem(DEVICE_STORAGE_KEY);
  if (fromLs) {
    await idbSet(DEVICE_STORAGE_KEY, fromLs);
    return fromLs;
  }

  const newId =
    typeof crypto !== "undefined" && crypto.randomUUID
      ? `dev_${crypto.randomUUID().slice(0, 12)}`
      : `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

  window.localStorage.setItem(DEVICE_STORAGE_KEY, newId);
  await idbSet(DEVICE_STORAGE_KEY, newId);
  return newId;
}

export async function getOfflinePunchQueue(): Promise<OfflinePunchItem[]> {
  if (typeof window === "undefined") return [];
  const fromIdb = await idbGet<OfflinePunchItem[]>(OFFLINE_QUEUE_KEY);
  if (fromIdb) return fromIdb;
  try {
    const raw = window.localStorage.getItem(OFFLINE_QUEUE_KEY);
    return raw ? (JSON.parse(raw) as OfflinePunchItem[]) : [];
  } catch {
    return [];
  }
}

export async function enqueueOfflinePunch(item: OfflinePunchItem): Promise<OfflinePunchItem[]> {
  const current = await getOfflinePunchQueue();
  const next = [...current, item];
  if (typeof window !== "undefined") {
    window.localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(next));
    await idbSet(OFFLINE_QUEUE_KEY, next);
  }
  return next;
}

export async function setOfflinePunchQueue(queue: OfflinePunchItem[]): Promise<void> {
  if (typeof window !== "undefined") {
    window.localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(queue));
    await idbSet(OFFLINE_QUEUE_KEY, queue);
  }
}

export async function clearOfflinePunchQueue(): Promise<void> {
  if (typeof window !== "undefined") {
    window.localStorage.removeItem(OFFLINE_QUEUE_KEY);
    await idbSet(OFFLINE_QUEUE_KEY, []);
  }
}
