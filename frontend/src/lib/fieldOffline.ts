import type { FieldSheetPayload } from "../api";

const DATABASE = "lims-field-work";
const STORE = "records";
const DRAFT_KEY = "draft";
const QUEUE_KEY = "queue";
const FALLBACK_DRAFT_KEY = "lims.field-work.draft.v2";
const FALLBACK_QUEUE_KEY = "lims.field-work.queue.v2";

export type OfflineFieldSheet = FieldSheetPayload & {
  local_uuid: string;
  queued_at: string;
};

function fallbackRead<T>(key: string, fallback: T): T {
  try {
    const value = localStorage.getItem(key);
    return value ? (JSON.parse(value) as T) : fallback;
  } catch {
    return fallback;
  }
}

function openDatabase(): Promise<IDBDatabase | null> {
  if (!globalThis.indexedDB?.open) return Promise.resolve(null);
  return new Promise((resolve) => {
    let request: IDBOpenDBRequest;
    try {
      request = globalThis.indexedDB.open(DATABASE, 1);
    } catch {
      resolve(null);
      return;
    }
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
  });
}

async function readRecord<T>(key: string, fallbackKey: string, fallback: T): Promise<T> {
  const database = await openDatabase();
  if (!database) return fallbackRead(fallbackKey, fallback);
  return new Promise((resolve) => {
    const request = database.transaction(STORE, "readonly").objectStore(STORE).get(key);
    request.onsuccess = () => resolve((request.result as T | undefined) ?? fallback);
    request.onerror = () => resolve(fallbackRead(fallbackKey, fallback));
  });
}

async function writeRecord(key: string, fallbackKey: string, value: unknown) {
  const database = await openDatabase();
  if (!database) {
    localStorage.setItem(fallbackKey, JSON.stringify(value));
    return;
  }
  await new Promise<void>((resolve) => {
    const request = database.transaction(STORE, "readwrite").objectStore(STORE).put(value, key);
    request.onsuccess = () => resolve();
    request.onerror = () => {
      localStorage.setItem(fallbackKey, JSON.stringify(value));
      resolve();
    };
  });
}

export function createLocalUuid() {
  return (
    globalThis.crypto?.randomUUID?.() ??
    `${Date.now().toString(16)}-${Math.random().toString(16).slice(2)}-4000-8000-${Math.random()
      .toString(16)
      .slice(2)}`
  );
}

export function loadFieldDraft() {
  return readRecord<FieldSheetPayload | null>(DRAFT_KEY, FALLBACK_DRAFT_KEY, null);
}

export function saveFieldDraft(payload: FieldSheetPayload) {
  return writeRecord(DRAFT_KEY, FALLBACK_DRAFT_KEY, payload);
}

export function clearFieldDraft() {
  return writeRecord(DRAFT_KEY, FALLBACK_DRAFT_KEY, null);
}

export function loadFieldQueue() {
  return readRecord<OfflineFieldSheet[]>(QUEUE_KEY, FALLBACK_QUEUE_KEY, []);
}

export async function queueFieldSheet(payload: FieldSheetPayload) {
  const local_uuid = payload.local_uuid || createLocalUuid();
  const next = (await loadFieldQueue()).filter((item) => item.local_uuid !== local_uuid);
  next.push({ ...payload, local_uuid, queued_at: new Date().toISOString() });
  await writeRecord(QUEUE_KEY, FALLBACK_QUEUE_KEY, next);
  return local_uuid;
}

export function replaceFieldQueue(queue: OfflineFieldSheet[]) {
  return writeRecord(QUEUE_KEY, FALLBACK_QUEUE_KEY, queue);
}
