import { useEffect, useState, type Dispatch, type FormEvent, type SetStateAction } from "react";
import { api, type AuthSession, type InventoryMovementPayload } from "../api";
import {
  defaultCalibrationForm,
  defaultEquipmentForm,
  defaultInventoryForm,
  defaultInventoryItemForm,
  type CalibrationForm,
  type EquipmentForm,
  type InventoryItemForm,
  type InventoryMovementForm
} from "../domain/forms";
import type { LoadState } from "../domain/loadState";
import { trimPayload } from "../lib/forms";

type AssetActionsOptions = {
  session: AuthSession | null;
  data: LoadState;
  refreshData: () => Promise<void>;
  setError: Dispatch<SetStateAction<string | null>>;
  setNotice: Dispatch<SetStateAction<string | null>>;
  setActionBusy: Dispatch<SetStateAction<boolean>>;
};

export function useAssetActions({
  session,
  data,
  refreshData,
  setError,
  setNotice,
  setActionBusy
}: AssetActionsOptions) {
  const [inventoryItemForm, setInventoryItemForm] = useState<InventoryItemForm>(defaultInventoryItemForm);
  const [inventoryForm, setInventoryForm] = useState<InventoryMovementForm>(defaultInventoryForm);
  const [equipmentForm, setEquipmentForm] = useState<EquipmentForm>(defaultEquipmentForm);
  const [calibrationForm, setCalibrationForm] = useState<CalibrationForm>(defaultCalibrationForm);

  useEffect(() => {
    setInventoryForm((current) => ({
      ...current,
      item: current.item || String(data.inventory[0]?.id ?? "")
    }));
    setCalibrationForm((current) => ({
      ...current,
      equipment: current.equipment || String(data.equipment[0]?.id ?? "")
    }));
  }, [data.equipment, data.inventory]);

  async function handleInventoryMovement(event: FormEvent) {
    event.preventDefault();
    if (!session) {
      setError("Inicia sesion para registrar movimientos de inventario.");
      return;
    }
    if (!inventoryForm.item || !inventoryForm.quantity || !inventoryForm.reason.trim()) {
      setError("Selecciona item, cantidad y motivo del movimiento.");
      return;
    }
    const payload: InventoryMovementPayload = {
      code: `MOV-${Date.now()}`,
      item: Number(inventoryForm.item),
      movement_type: inventoryForm.movement_type,
      quantity: inventoryForm.quantity,
      reason: inventoryForm.reason.trim()
    };
    setActionBusy(true);
    setError(null);
    setNotice(null);
    try {
      await api.createInventoryMovement(payload, session);
      setNotice("Movimiento de inventario registrado.");
      setInventoryForm((current) => ({ ...current, quantity: "", reason: "" }));
      await refreshData();
    } catch (error) {
      setError(error instanceof Error ? error.message : "No se pudo registrar el movimiento de inventario.");
    } finally {
      setActionBusy(false);
    }
  }

  async function handleInventoryItemCreate(event: FormEvent) {
    event.preventDefault();
    if (!session) {
      setError("Inicia sesion para registrar items de inventario.");
      return;
    }
    if (!inventoryItemForm.code.trim() || !inventoryItemForm.name.trim() || !inventoryItemForm.category.trim()) {
      setError("Captura codigo, nombre y categoria del item.");
      return;
    }
    setActionBusy(true);
    setError(null);
    setNotice(null);
    try {
      const item = await api.createInventoryItem(trimPayload(inventoryItemForm), session);
      setNotice(`Item ${item.code} registrado. Captura un movimiento de entrada para aumentar existencia.`);
      setInventoryForm((current) => ({ ...current, item: String(item.id), movement_type: "in" }));
      setInventoryItemForm(defaultInventoryItemForm);
      await refreshData();
    } catch (error) {
      setError(error instanceof Error ? error.message : "No se pudo registrar el item de inventario.");
    } finally {
      setActionBusy(false);
    }
  }

  async function handleEquipmentCreate(event: FormEvent) {
    event.preventDefault();
    if (!session) {
      setError("Inicia sesion para registrar equipos.");
      return;
    }
    if (!equipmentForm.code.trim() || !equipmentForm.name.trim()) {
      setError("Captura codigo y nombre del equipo.");
      return;
    }
    setActionBusy(true);
    setError(null);
    setNotice(null);
    try {
      const equipment = await api.createEquipment(trimPayload(equipmentForm), session);
      setNotice(`Equipo ${equipment.code} registrado.`);
      setCalibrationForm((current) => ({ ...current, equipment: String(equipment.id) }));
      setEquipmentForm(defaultEquipmentForm);
      await refreshData();
    } catch (error) {
      setError(error instanceof Error ? error.message : "No se pudo registrar el equipo.");
    } finally {
      setActionBusy(false);
    }
  }

  async function handleCalibrationCreate(event: FormEvent) {
    event.preventDefault();
    if (!session) {
      setError("Inicia sesion para registrar calibraciones.");
      return;
    }
    if (
      !calibrationForm.equipment ||
      !calibrationForm.code.trim() ||
      !calibrationForm.provider.trim() ||
      !calibrationForm.certificate_number.trim() ||
      !calibrationForm.valid_from ||
      !calibrationForm.valid_until
    ) {
      setError("Completa equipo, codigo, proveedor, certificado y vigencia.");
      return;
    }
    if (calibrationForm.valid_until < calibrationForm.valid_from) {
      setError("La vigencia final no puede ser anterior a la inicial.");
      return;
    }
    setActionBusy(true);
    setError(null);
    setNotice(null);
    try {
      const calibration = await api.createCalibration(
        {
          ...trimPayload(calibrationForm),
          equipment: Number(calibrationForm.equipment)
        },
        session
      );
      setNotice(`Calibracion ${calibration.code} registrada.`);
      setCalibrationForm((current) => ({ ...defaultCalibrationForm, equipment: current.equipment }));
      await refreshData();
    } catch (error) {
      setError(error instanceof Error ? error.message : "No se pudo registrar la calibracion.");
    } finally {
      setActionBusy(false);
    }
  }

  return {
    inventoryItemForm,
    setInventoryItemForm,
    inventoryForm,
    setInventoryForm,
    equipmentForm,
    setEquipmentForm,
    calibrationForm,
    setCalibrationForm,
    handleInventoryMovement,
    handleInventoryItemCreate,
    handleEquipmentCreate,
    handleCalibrationCreate
  };
}
