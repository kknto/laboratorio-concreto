import { beforeEach, describe, expect, it } from "vitest";
import {
  clearFieldDraft,
  loadFieldDraft,
  loadFieldQueue,
  queueFieldSheet,
  replaceFieldQueue,
  saveFieldDraft
} from "../lib/fieldOffline";

const payload = {
  local_uuid: "d31d9727-06c6-4f09-9dbd-754e22dfdfd8",
  code: "HC-OFF-001",
  service_request: 1,
  sampled_at: "2026-06-18T08:00",
  sampler: "Tecnico",
  concrete_element: "Losa"
};

describe("persistencia offline de trabajo de campo", () => {
  beforeEach(async () => {
    localStorage.clear();
    await clearFieldDraft();
    await replaceFieldQueue([]);
  });

  it("conserva y limpia el borrador local", async () => {
    await saveFieldDraft(payload);
    expect((await loadFieldDraft())?.code).toBe("HC-OFF-001");
    await clearFieldDraft();
    expect(await loadFieldDraft()).toBeNull();
  });

  it("reemplaza una captura repetida por UUID en la cola", async () => {
    await queueFieldSheet(payload);
    await queueFieldSheet({ ...payload, concrete_element: "Columna" });
    expect(await loadFieldQueue()).toHaveLength(1);
    expect((await loadFieldQueue())[0].concrete_element).toBe("Columna");
  });

  it("permite retirar elementos sincronizados", async () => {
    await queueFieldSheet(payload);
    await replaceFieldQueue([]);
    expect(await loadFieldQueue()).toEqual([]);
  });

  it("usa IndexedDB cuando esta disponible", async () => {
    await saveFieldDraft(payload);
    expect(localStorage.getItem("lims.field-work.draft.v2")).toBeNull();
    expect((await loadFieldDraft())?.local_uuid).toBe(payload.local_uuid);
  });

  it("se recupera si los datos de respaldo estan corruptos", async () => {
    const originalIndexedDb = globalThis.indexedDB;
    Object.defineProperty(globalThis, "indexedDB", { configurable: true, value: undefined });
    localStorage.setItem("lims.field-work.draft.v2", "{json-invalido");
    localStorage.setItem("lims.field-work.queue.v2", "no-es-json");
    expect(await loadFieldDraft()).toBeNull();
    expect(await loadFieldQueue()).toEqual([]);
    Object.defineProperty(globalThis, "indexedDB", { configurable: true, value: originalIndexedDb });
  });
});
