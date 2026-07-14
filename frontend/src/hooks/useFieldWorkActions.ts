import { useCallback, useEffect, useState, type Dispatch, type SetStateAction } from "react";
import { api, type AuthSession, type FieldSheet, type FieldSheetPayload } from "../api";
import type { LoadState } from "../domain/loadState";
import {
  clearFieldDraft,
  createLocalUuid,
  loadFieldDraft,
  loadFieldQueue,
  queueFieldSheet,
  replaceFieldQueue,
  saveFieldDraft
} from "../lib/fieldOffline";

type Options = {
  session: AuthSession | null;
  data: LoadState;
  refreshData: () => Promise<void>;
  setError: Dispatch<SetStateAction<string | null>>;
  setNotice: Dispatch<SetStateAction<string | null>>;
};

export const FIELD_METHODS = [
  "NMX-C-161-ONNCCE-2013",
  "NMX-C-156-ONNCCE-2010",
  "NMX-C-159-ONNCCE-2016",
  "NMX-C-109-ONNCCE-2013",
  "NMX-C-083-ONNCCE-2014",
  "NMX-C-157-ONNCCE-2006",
  "NMX-C-162-ONNCCE-2014",
  "NMX-C-435-ONNCCE-2010"
];

function defaultPayload(serviceRequest = 0): FieldSheetPayload {
  return {
    local_uuid: createLocalUuid(),
    code: "",
    service_request: serviceRequest,
    sampled_at: "",
    sampler: "",
    concrete_element: "",
    slump_cm: "",
    temperature_c: "",
    location: "",
    origin: "",
    specified_strength_kg_cm2: "",
    concrete_type: "",
    concrete_supplier: "",
    max_aggregate_mm: "",
    cement: "",
    resident_name: "",
    general_observations: "",
    source_device: navigator.userAgent,
    format_code: "MC-LBS-CC-MO-04-DIG",
    format_revision: "0",
    format_effective_date: "",
    accreditation_reference: "Acreditacion EMA No. C-1861-357/24",
    methods: FIELD_METHODS,
    field_samples: [],
    equipment_usages: [],
    signatures: []
  };
}

function normalizedPayload(payload: FieldSheetPayload): FieldSheetPayload {
  const cleaned = {
    ...payload,
    signatures: (payload.signatures ?? []).filter((signature) => signature.signer_name.trim())
  };
  for (const key of ["slump_cm", "temperature_c", "specified_strength_kg_cm2", "max_aggregate_mm"] as const) {
    if (!cleaned[key]) delete cleaned[key];
  }
  return cleaned;
}

export function useFieldWorkActions({ session, data, refreshData, setError, setNotice }: Options) {
  const [draft, setDraft] = useState<FieldSheetPayload>(() => defaultPayload());
  const [selectedId, setSelectedId] = useState("");
  const [queueCount, setQueueCount] = useState(0);
  const [online, setOnline] = useState(() => navigator.onLine);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void Promise.all([loadFieldDraft(), loadFieldQueue()]).then(([storedDraft, queue]) => {
      if (storedDraft) setDraft(storedDraft);
      setQueueCount(queue.length);
    });
  }, []);

  useEffect(() => {
    if (!draft.service_request && data.serviceRequests[0]) {
      setDraft((current) => ({ ...current, service_request: data.serviceRequests[0].id }));
    }
  }, [data.serviceRequests, draft.service_request]);

  useEffect(() => {
    void saveFieldDraft(draft);
  }, [draft]);

  const syncQueue = useCallback(async () => {
    if (!session || !navigator.onLine) return;
    const queue = await loadFieldQueue();
    if (!queue.length) return;
    const remaining = [];
    for (const item of queue) {
      try {
        const { queued_at: _queuedAt, ...payload } = item;
        await api.syncFieldSheet(payload, session);
      } catch {
        remaining.push(item);
      }
    }
    await replaceFieldQueue(remaining);
    setQueueCount(remaining.length);
    if (remaining.length !== queue.length) {
      await refreshData();
      setNotice(`${queue.length - remaining.length} hoja(s) de campo sincronizada(s).`);
    }
  }, [refreshData, session, setNotice]);

  useEffect(() => {
    const handleOnline = () => {
      setOnline(true);
      void syncQueue();
    };
    const handleOffline = () => setOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    if (navigator.onLine) void syncQueue();
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [syncQueue]);

  async function saveOrQueue() {
    if (!draft.code || !draft.service_request || !draft.sampled_at || !draft.sampler || !draft.concrete_element) {
      setError("Completa solicitud, codigo, fecha, muestreador y elemento.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (!session || !navigator.onLine) {
        await queueFieldSheet(normalizedPayload(draft));
        setQueueCount((await loadFieldQueue()).length);
        setNotice("Hoja guardada en la cola offline.");
        return;
      }
      const saved = await api.syncFieldSheet(normalizedPayload(draft), session);
      setSelectedId(String(saved.id));
      await clearFieldDraft();
      setDraft(defaultPayload(saved.service_request));
      await refreshData();
      setNotice(`Hoja ${saved.code} sincronizada como borrador.`);
    } catch (error) {
      await queueFieldSheet(normalizedPayload(draft));
      setQueueCount((await loadFieldQueue()).length);
      setNotice("No hubo respuesta del servidor; la hoja quedo en la cola offline.");
      setError(error instanceof Error ? error.message : "No se pudo sincronizar la hoja.");
    } finally {
      setBusy(false);
    }
  }

  async function runWorkflow(
    sheet: FieldSheet,
    action: "submit" | "review" | "approve" | "return" | "pdf" | "revise",
    value = ""
  ) {
    if (!session) return;
    setBusy(true);
    setError(null);
    try {
      if (action === "submit") await api.submitFieldSheet(sheet.id, value, session);
      if (action === "review") await api.reviewFieldSheet(sheet.id, value, session);
      if (action === "approve") await api.approveFieldSheet(sheet.id, value, session);
      if (action === "return") await api.returnFieldSheet(sheet.id, value, session);
      if (action === "pdf") await api.generateFieldSheetPdf(sheet.id, session);
      if (action === "revise") {
        const revision = await api.reviseFieldSheet(sheet.id, session);
        setSelectedId(String(revision.id));
      }
      await refreshData();
      setNotice(`Hoja ${sheet.folio || sheet.code} actualizada.`);
    } catch (error) {
      setError(error instanceof Error ? error.message : "No se pudo actualizar la hoja.");
    } finally {
      setBusy(false);
    }
  }

  async function signResident(sheet: FieldSheet, signerName: string, signatureData: string) {
    if (!session || !navigator.onLine) {
      setError("La firma del residente requiere conexion.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.signFieldSheetResident(
        sheet.id,
        { signer_name: signerName, signature_data: signatureData, device_info: navigator.userAgent },
        session
      );
      await refreshData();
      setNotice(`Firma del residente registrada en ${sheet.folio || sheet.code}.`);
    } catch (error) {
      setError(error instanceof Error ? error.message : "No se pudo registrar la firma.");
    } finally {
      setBusy(false);
    }
  }

  function resetDraft() {
    void clearFieldDraft();
    setDraft(defaultPayload(data.serviceRequests[0]?.id));
  }

  return {
    draft,
    setDraft,
    selectedId,
    setSelectedId,
    queueCount,
    online,
    busy,
    saveOrQueue,
    syncQueue,
    runWorkflow,
    signResident,
    resetDraft
  };
}
