"use client";

/**
 * Canva-style media tray storage. Everything lives in the browser's IndexedDB,
 * so intermediate files never clutter the user's Downloads folder. If the
 * browser refuses to store a file (quota full, private mode…), we fall back to
 * a normal download so the workflow never breaks.
 */

export type MediaKind = "audio" | "video";

export interface MediaItem {
  id: string;
  name: string;
  kind: MediaKind;
  mime: string;
  size: number;
  duration?: number;
  createdAt: number;
  blob: Blob;
}

const DB_NAME = "reel-guru-studio";
const STORE = "media";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") return reject(new Error("IndexedDB not available"));
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "id" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(STORE, mode);
        const req = fn(t.objectStore(STORE));
        let result: T;
        req.onsuccess = () => (result = req.result);
        t.oncomplete = () => {
          db.close();
          resolve(result);
        };
        t.onerror = () => {
          db.close();
          reject(t.error || req.error);
        };
        t.onabort = () => {
          db.close();
          reject(t.error || new Error("Transaction aborted"));
        };
      })
  );
}

export async function listMedia(): Promise<MediaItem[]> {
  try {
    const items = await tx<MediaItem[]>("readonly", (s) => s.getAll() as IDBRequest<MediaItem[]>);
    return (items || []).sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [];
  }
}

export async function deleteMedia(id: string): Promise<void> {
  await tx("readwrite", (s) => s.delete(id));
}

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function newId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export interface SaveResult {
  item: MediaItem;
  stored: boolean;
}

/** Save into the tray; on any storage failure, download to disk instead. */
export async function saveMedia(
  blob: Blob,
  name: string,
  kind: MediaKind,
  duration?: number
): Promise<SaveResult> {
  const item: MediaItem = {
    id: newId(),
    name,
    kind,
    mime: blob.type,
    size: blob.size,
    duration,
    createdAt: Date.now(),
    blob,
  };
  try {
    if (navigator.storage?.persist) void navigator.storage.persist().catch(() => {});
    if (navigator.storage?.estimate) {
      const { usage = 0, quota = 0 } = await navigator.storage.estimate();
      if (quota && usage + blob.size > quota * 0.9) throw new Error("quota");
    }
    await tx("readwrite", (s) => s.put(item));
    return { item, stored: true };
  } catch {
    downloadBlob(blob, name);
    return { item, stored: false };
  }
}

export async function storageEstimate(): Promise<{ usage: number; quota: number } | null> {
  if (!navigator.storage?.estimate) return null;
  const { usage = 0, quota = 0 } = await navigator.storage.estimate();
  return { usage, quota };
}
