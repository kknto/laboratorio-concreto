import { FileCheck2, Gauge, Plus } from "lucide-react";
import type { Dispatch, FormEvent, SetStateAction } from "react";
import { EmptyLine } from "../components/EmptyLine";
import { Panel } from "../components/Panel";
import { RestrictedNotice } from "../components/RestrictedNotice";
import { StatusBadge } from "../components/StatusBadge";
import type { CalibrationForm, EquipmentForm } from "../domain/forms";
import type { LoadState } from "../domain/loadState";
import { formatDate } from "../lib/format";

type EquipmentModuleProps = {
  data: LoadState;
  canManageEquipment: boolean;
  actionBusy: boolean;
  equipmentForm: EquipmentForm;
  setEquipmentForm: Dispatch<SetStateAction<EquipmentForm>>;
  calibrationForm: CalibrationForm;
  setCalibrationForm: Dispatch<SetStateAction<CalibrationForm>>;
  onEquipmentCreate: (event: FormEvent) => void;
  onCalibrationCreate: (event: FormEvent) => void;
};

export function EquipmentModule({
  data,
  canManageEquipment,
  actionBusy,
  equipmentForm,
  setEquipmentForm,
  calibrationForm,
  setCalibrationForm,
  onEquipmentCreate,
  onCalibrationCreate
}: EquipmentModuleProps) {
  return (
    <>
      <RestrictedNotice
        show={!canManageEquipment}
        text="Consulta habilitada; alta de equipos y calibraciones restringida por rol."
      />
      <Panel title="Alta de equipo" icon={<Plus size={18} />}>
        <form className="form-grid" onSubmit={onEquipmentCreate}>
          <label>
            Codigo
            <input
              value={equipmentForm.code}
              onChange={(event) => setEquipmentForm((current) => ({ ...current, code: event.target.value }))}
            />
          </label>
          <label>
            Nombre
            <input
              value={equipmentForm.name}
              onChange={(event) => setEquipmentForm((current) => ({ ...current, name: event.target.value }))}
            />
          </label>
          <label>
            Tipo
            <select
              value={equipmentForm.equipment_type}
              onChange={(event) =>
                setEquipmentForm((current) => ({ ...current, equipment_type: event.target.value }))
              }
            >
              <option value="compression_machine">Maquina de compresion</option>
              <option value="scale">Bascula</option>
              <option value="thermometer">Termometro</option>
              <option value="slump_plate">Placa de revenimiento</option>
              <option value="slump_cone">Cono de revenimiento</option>
              <option value="tamping_rod">Varilla</option>
              <option value="scoop">Cucharon</option>
              <option value="wheelbarrow">Carretilla</option>
              <option value="rubber_mallet">Mazo de goma</option>
              <option value="strike_off_bar">Enrasador</option>
              <option value="tape_measure">Flexometro</option>
              <option value="air_meter">Equipo de contenido de aire</option>
              <option value="unit_weight_bucket">Tara de masa unitaria</option>
              <option value="strike_off_plate">Placa enrasadora</option>
              <option value="tool">Herramienta</option>
            </select>
          </label>
          <label>
            Serie
            <input
              value={equipmentForm.serial_number}
              onChange={(event) =>
                setEquipmentForm((current) => ({ ...current, serial_number: event.target.value }))
              }
            />
          </label>
          <label>
            Ubicacion
            <input
              value={equipmentForm.location}
              onChange={(event) => setEquipmentForm((current) => ({ ...current, location: event.target.value }))}
            />
          </label>
          <label className="toggle-row">
            <input
              type="checkbox"
              checked={equipmentForm.blocked}
              onChange={(event) => setEquipmentForm((current) => ({ ...current, blocked: event.target.checked }))}
            />
            Bloqueado
          </label>
          <button
            className="primary-button wide"
            disabled={actionBusy || !canManageEquipment || !equipmentForm.code || !equipmentForm.name}
          >
            Registrar equipo
          </button>
        </form>
      </Panel>

      <Panel title="Certificado de calibracion" icon={<FileCheck2 size={18} />}>
        <form className="form-grid" onSubmit={onCalibrationCreate}>
          <label className="wide">
            Equipo
            <select
              value={calibrationForm.equipment}
              onChange={(event) =>
                setCalibrationForm((current) => ({ ...current, equipment: event.target.value }))
              }
            >
              <option value="">Seleccionar equipo</option>
              {data.equipment.map((equipment) => (
                <option key={equipment.id} value={equipment.id}>
                  {equipment.code} - {equipment.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Codigo
            <input
              value={calibrationForm.code}
              onChange={(event) => setCalibrationForm((current) => ({ ...current, code: event.target.value }))}
            />
          </label>
          <label>
            Certificado
            <input
              value={calibrationForm.certificate_number}
              onChange={(event) =>
                setCalibrationForm((current) => ({ ...current, certificate_number: event.target.value }))
              }
            />
          </label>
          <label>
            Proveedor
            <input
              value={calibrationForm.provider}
              onChange={(event) => setCalibrationForm((current) => ({ ...current, provider: event.target.value }))}
            />
          </label>
          <label>
            Vigente desde
            <input
              type="date"
              value={calibrationForm.valid_from}
              onChange={(event) =>
                setCalibrationForm((current) => ({ ...current, valid_from: event.target.value }))
              }
            />
          </label>
          <label>
            Vigente hasta
            <input
              type="date"
              value={calibrationForm.valid_until}
              onChange={(event) =>
                setCalibrationForm((current) => ({ ...current, valid_until: event.target.value }))
              }
            />
          </label>
          <button
            className="primary-button wide"
            disabled={
              actionBusy ||
              !canManageEquipment ||
              !calibrationForm.equipment ||
              !calibrationForm.code ||
              !calibrationForm.provider ||
              !calibrationForm.certificate_number ||
              !calibrationForm.valid_from ||
              !calibrationForm.valid_until
            }
          >
            Registrar calibracion
          </button>
        </form>
      </Panel>

      <Panel title="Equipos criticos" icon={<Gauge size={18} />}>
        <div className="table compact">
          <div className="table-row table-head">
            <span>Codigo</span>
            <span>Equipo</span>
            <span>Calibracion</span>
            <span>Bloqueo</span>
          </div>
          {data.equipment.slice(0, 8).map((equipment) => (
            <div className="table-row" key={equipment.id}>
              <strong>{equipment.code}</strong>
              <span>{equipment.name}</span>
              <StatusBadge status={equipment.calibration_valid_today ? "vigente" : "vencida"} />
              <span>{equipment.blocked ? "Si" : "No"}</span>
            </div>
          ))}
          {!data.equipment.length && <EmptyLine text="Sin equipos registrados" />}
        </div>
      </Panel>

      <Panel title="Calibraciones registradas" icon={<FileCheck2 size={18} />}>
        <div className="table calibration-table">
          <div className="table-row table-head">
            <span>Codigo</span>
            <span>Equipo</span>
            <span>Certificado</span>
            <span>Vigencia</span>
          </div>
          {data.calibrations.slice(0, 8).map((calibration) => (
            <div className="table-row" key={calibration.id}>
              <strong>{calibration.code}</strong>
              <span>{calibration.equipment_name}</span>
              <span>{calibration.certificate_number}</span>
              <span>
                {formatDate(calibration.valid_from)} - {formatDate(calibration.valid_until)}
              </span>
            </div>
          ))}
          {!data.calibrations.length && <EmptyLine text="Sin calibraciones registradas" />}
        </div>
      </Panel>
    </>
  );
}
