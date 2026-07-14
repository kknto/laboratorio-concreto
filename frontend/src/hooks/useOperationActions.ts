import { useEffect, useState, type Dispatch, type FormEvent, type SetStateAction } from "react";
import {
  api,
  type AuthSession,
  type Cylinder,
  type CylinderBatchPayload,
  type CompressionTestPayload
} from "../api";
import {
  defaultBatchForm,
  type BatchForm,
  type CompressionTestForm
} from "../domain/forms";
import type { LoadState } from "../domain/loadState";

type OperationActionsOptions = {
  session: AuthSession | null;
  data: LoadState;
  refreshData: () => Promise<void>;
  setError: Dispatch<SetStateAction<string | null>>;
  setNotice: Dispatch<SetStateAction<string | null>>;
  setActionBusy: Dispatch<SetStateAction<boolean>>;
};

export function useOperationActions({
  session,
  data,
  refreshData,
  setError,
  setNotice,
  setActionBusy
}: OperationActionsOptions) {
  const [batchForm, setBatchForm] = useState<BatchForm>(defaultBatchForm);
  const [discardReasons, setDiscardReasons] = useState<Record<number, string>>({});
  const [testForms, setTestForms] = useState<Record<number, CompressionTestForm>>({});

  useEffect(() => {
    setBatchForm((current) => ({ ...current, sample: current.sample || String(data.samples[0]?.id ?? "") }));
    setTestForms((current) => {
      const defaultEquipment = String(
        data.equipment.find((item) => item.calibration_valid_today && !item.blocked)?.id ??
          data.equipment[0]?.id ??
          ""
      );
      const next = { ...current };
      data.awaitingCylinders.forEach((cylinder) => {
        if (!next[cylinder.id]) {
          next[cylinder.id] = { equipment: defaultEquipment, max_load_kn: "", fracture_type: "" };
        }
      });
      return next;
    });
  }, [data.awaitingCylinders, data.equipment, data.samples]);

  async function handleBatchCreate(event: FormEvent) {
    event.preventDefault();
    if (!session) {
      setError("Inicia sesion para registrar cilindros.");
      return;
    }
    const payload: CylinderBatchPayload = {
      sample: Number(batchForm.sample),
      count: Number(batchForm.count),
      start_number: Number(batchForm.start_number),
      target_age_days: Number(batchForm.target_age_days),
      pool_location_prefix: batchForm.pool_location_prefix.trim(),
      pool_start_position: Number(batchForm.pool_start_position),
      diameter_mm: batchForm.diameter_mm,
      height_mm: batchForm.height_mm
    };
    setActionBusy(true);
    setError(null);
    setNotice(null);
    try {
      const cylinders = await api.batchCreateCylinders(payload, session);
      setNotice(`${cylinders.length} cilindros registrados.`);
      setBatchForm((current) => ({
        ...current,
        start_number: String(Number(current.start_number) + cylinders.length),
        pool_start_position: String(Number(current.pool_start_position) + cylinders.length)
      }));
      await refreshData();
    } catch (error) {
      setError(error instanceof Error ? error.message : "No se pudo registrar el lote.");
    } finally {
      setActionBusy(false);
    }
  }

  async function handleWithdraw(cylinder: Cylinder) {
    if (!session) {
      setError("Inicia sesion para retirar cilindros.");
      return;
    }
    setActionBusy(true);
    setError(null);
    setNotice(null);
    try {
      await api.withdrawCylinder(cylinder.id, "Retiro desde tablero operativo", session);
      setNotice(`${cylinder.label_code || cylinder.code} paso a espera de ruptura.`);
      await refreshData();
    } catch (error) {
      setError(error instanceof Error ? error.message : "No se pudo retirar el cilindro.");
    } finally {
      setActionBusy(false);
    }
  }

  async function handleDiscard(cylinder: Cylinder) {
    if (!session) {
      setError("Inicia sesion para descartar cilindros.");
      return;
    }
    const reason = discardReasons[cylinder.id]?.trim();
    if (!reason) {
      setError("Captura el motivo de descarte antes de continuar.");
      return;
    }
    setActionBusy(true);
    setError(null);
    setNotice(null);
    try {
      await api.discardCylinder(cylinder.id, reason, session);
      setDiscardReasons((current) => ({ ...current, [cylinder.id]: "" }));
      setNotice(`${cylinder.label_code || cylinder.code} descartado con trazabilidad.`);
      await refreshData();
    } catch (error) {
      setError(error instanceof Error ? error.message : "No se pudo descartar el cilindro.");
    } finally {
      setActionBusy(false);
    }
  }

  async function handleRecordTest(cylinder: Cylinder) {
    if (!session) {
      setError("Inicia sesion para registrar ensayos.");
      return;
    }
    const form = testForms[cylinder.id];
    if (!form?.equipment || !form.max_load_kn) {
      setError("Selecciona equipo y captura la carga maxima.");
      return;
    }
    const payload: CompressionTestPayload = {
      cylinder: cylinder.id,
      equipment: Number(form.equipment),
      max_load_kn: form.max_load_kn,
      fracture_type: form.fracture_type
    };
    setActionBusy(true);
    setError(null);
    setNotice(null);
    try {
      const test = await api.recordCompressionTest(payload, session);
      setNotice(`${cylinder.label_code || cylinder.code} ensayado: ${test.strength_mpa} MPa.`);
      await refreshData();
    } catch (error) {
      setError(error instanceof Error ? error.message : "No se pudo registrar el ensayo.");
    } finally {
      setActionBusy(false);
    }
  }

  return {
    batchForm,
    setBatchForm,
    discardReasons,
    setDiscardReasons,
    testForms,
    setTestForms,
    handleBatchCreate,
    handleWithdraw,
    handleDiscard,
    handleRecordTest
  };
}
