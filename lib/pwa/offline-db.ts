"use client";

import type { CachedPlanSnapshot, OfflineMutation } from "@/lib/pwa/sync-queue";
import {
  enqueueOrDeduplicateMutation,
  slicePlanWindow14Days,
} from "@/lib/pwa/sync-queue";

const DB_NAME = "cadenza-offline-v1";
const DB_VERSION = 1;
const STORE_SNAPSHOT = "plan_snapshot";
const STORE_QUEUE = "mutation_queue";

function openOfflineDb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_SNAPSHOT)) {
          db.createObjectStore(STORE_SNAPSHOT, { keyPath: "key" });
        }
        if (!db.objectStoreNames.contains(STORE_QUEUE)) {
          db.createObjectStore(STORE_QUEUE, { keyPath: "id" });
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveCachedPlan14Days(
  snapshot: Omit<CachedPlanSnapshot, "key" | "cachedAt">,
): Promise<void> {
  const db = await openOfflineDb();
  if (!db) return;

  const sliced = slicePlanWindow14Days({
    weeks: snapshot.weeks,
    sessions: snapshot.sessions,
    logs: snapshot.logs,
    todayIso: snapshot.todayIso,
  });

  const record: CachedPlanSnapshot = {
    key: "active",
    userId: snapshot.userId,
    cachedAt: new Date().toISOString(),
    todayIso: snapshot.todayIso,
    raceDate: snapshot.raceDate,
    weeks: sliced.weeks,
    sessions: sliced.sessions,
    logs: sliced.logs,
  };

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_SNAPSHOT, "readwrite");
      tx.objectStore(STORE_SNAPSHOT).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function readCachedPlan14Days(
  expectedUserId?: string,
): Promise<CachedPlanSnapshot | null> {
  const db = await openOfflineDb();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_SNAPSHOT, "readonly");
      const req = tx.objectStore(STORE_SNAPSHOT).get("active");
      req.onsuccess = () => {
        const result = req.result as CachedPlanSnapshot | undefined;
        if (!result) {
          resolve(null);
          return;
        }
        if (expectedUserId && result.userId !== expectedUserId) {
          resolve(null);
          return;
        }
        resolve(result);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function listQueuedMutations(
  userId?: string,
): Promise<OfflineMutation[]> {
  const db = await openOfflineDb();
  if (!db) return [];

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_QUEUE, "readonly");
      const req = tx.objectStore(STORE_QUEUE).getAll();
      req.onsuccess = () => {
        const all = (req.result as OfflineMutation[] | undefined) ?? [];
        const filtered = userId ? all.filter((m) => m.userId === userId) : all;
        resolve(
          filtered.sort((a, b) =>
            a.clientUpdatedAt.localeCompare(b.clientUpdatedAt),
          ),
        );
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function enqueueOfflineMutation(
  incoming: OfflineMutation,
): Promise<OfflineMutation[]> {
  const db = await openOfflineDb();
  const current = await listQueuedMutations(incoming.userId);
  const next = enqueueOrDeduplicateMutation(current, incoming);

  if (!db) return next;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_QUEUE, "readwrite");
      const store = tx.objectStore(STORE_QUEUE);
      // Rewrite only records belonging to this user cleanly
      for (const oldItem of current) {
        store.delete(oldItem.id);
      }
      for (const item of next) {
        store.put(item);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });

  window.dispatchEvent(new CustomEvent("cadenza:queue-updated"));
  return next;
}

export async function removeSyncedMutations(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const db = await openOfflineDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_QUEUE, "readwrite");
      const store = tx.objectStore(STORE_QUEUE);
      for (const id of ids) {
        store.delete(id);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });

  window.dispatchEvent(new CustomEvent("cadenza:queue-updated"));
}

export async function clearOfflineStorage(): Promise<void> {
  const db = await openOfflineDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction([STORE_SNAPSHOT, STORE_QUEUE], "readwrite");
      tx.objectStore(STORE_SNAPSHOT).clear();
      tx.objectStore(STORE_QUEUE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });

  window.dispatchEvent(new CustomEvent("cadenza:queue-updated"));
}
