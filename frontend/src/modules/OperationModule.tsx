import { Gauge, Plus, TestTube2, Trash2 } from "lucide-react";
import type { Dispatch, FormEvent, SetStateAction } from "react";
import type { Cylinder } from "../api";
import { EmptyLine } from "../components/EmptyLine";
import { NumberField } from "../components/NumberField";
import { Panel } from "../components/Panel";
import { RestrictedNotice } from "../components/RestrictedNotice";
import { StatusBadge } from "../components/StatusBadge";
import type { BatchForm, CompressionTestForm } from "../domain/forms";
import type { LoadState } from "../domain/loadState";
import { formatDate } from "../lib/format";

type OperationPermissions = {
  canBatchCreateCylinders: boolean;
  canOperateLab: boolean;
};

type OperationModuleProps = {
  data: LoadState;
  permissions: OperationPermissions;
  actionBusy: boolean;
  batchForm: BatchForm;
  setBatchForm: Dispatch<SetStateAction<BatchForm>>;
  discardReasons: Record<number, string>;
  setDiscardReasons: Dispatch<SetStateAction<Record<number, string>>>;
  testForms: Record<number, CompressionTestForm>;
  setTestForms: Dispatch<SetStateAction<Record<number, CompressionTestForm>>>;
  onBatchCreate: (event: FormEvent) => void;
  onWithdraw: (cylinder: Cylinder) => void;
  onDiscard: (cylinder: Cylinder) => void;
  onRecordTest: (cylinder: Cylinder) => void;
};

export function OperationModule({
  data,
  permissions,
  actionBusy,
  batchForm,
  setBatchForm,
  discardReasons,
  setDiscardReasons,
  testForms,
  setTestForms,
  onBatchCreate,
  onWithdraw,
  onDiscard,
  onRecordTest
}: OperationModuleProps) {
  return (
    <>
      <RestrictedNotice show={!permissions.canBatchCreateCylinders && !permissions.canOperateLab} />
      <Panel title="Retiro diario de pileta" icon={<TestTube2 size={18} />}>
        <div className="pool-list">
          {data.cylinders.map((cylinder) => (
            <article className="pool-item" key={cylinder.id}>
              <div className="pool-main">
                <strong>{cylinder.label_code || cylinder.code}</strong>
                <span>
                  {cylinder.client_name} - {cylinder.project_name}
                </span>
              </div>
              <div className="pool-meta">
                <span>{cylinder.pool_location}</span>
                <span>
                  {cylinder.age_days} dias / {cylinder.target_age_days} dias
                </span>
                <span>{formatDate(cylinder.target_test_date)}</span>
                <StatusBadge status={cylinder.state_display || cylinder.state} />
              </div>
              <div className="row-actions">
                <button
                  className="primary-button small"
                  onClick={() => onWithdraw(cylinder)}
                  disabled={actionBusy || !permissions.canOperateLab}
                >
                  <TestTube2 size={15} />
                  Retirar
                </button>
                <input
                  placeholder="Motivo de descarte"
                  value={discardReasons[cylinder.id] ?? ""}
                  onChange={(event) =>
                    setDiscardReasons((current) => ({ ...current, [cylinder.id]: event.target.value }))
                  }
                  disabled={actionBusy || !permissions.canOperateLab}
                />
                <button
                  className="danger-button small"
                  onClick={() => onDiscard(cylinder)}
                  disabled={actionBusy || !permissions.canOperateLab}
                >
                  <Trash2 size={15} />
                  Descartar
                </button>
              </div>
            </article>
          ))}
          {!data.cylinders.length && <EmptyLine text="Sin retiros vencidos" />}
        </div>
      </Panel>

      <Panel title="Alta masiva de cilindros" icon={<Plus size={18} />}>
        <form className="form-grid batch-form" onSubmit={onBatchCreate}>
          <label className="wide">
            Muestra
            <select
              value={batchForm.sample}
              onChange={(event) => setBatchForm((current) => ({ ...current, sample: event.target.value }))}
            >
              {data.samples.map((sample) => (
                <option key={sample.id} value={sample.id}>
                  {sample.code} - {sample.service_request_code} - {sample.concrete_mix || "sin mezcla"}
                </option>
              ))}
            </select>
          </label>
          <NumberField label="Cantidad" field="count" value={batchForm.count} setBatchForm={setBatchForm} />
          <NumberField label="Numero inicial" field="start_number" value={batchForm.start_number} setBatchForm={setBatchForm} />
          <NumberField
            label="Edad objetivo"
            field="target_age_days"
            value={batchForm.target_age_days}
            setBatchForm={setBatchForm}
          />
          <label>
            Prefijo ubicacion
            <input
              value={batchForm.pool_location_prefix}
              onChange={(event) =>
                setBatchForm((current) => ({ ...current, pool_location_prefix: event.target.value }))
              }
            />
          </label>
          <NumberField
            label="Posicion inicial"
            field="pool_start_position"
            value={batchForm.pool_start_position}
            setBatchForm={setBatchForm}
          />
          <label>
            Diametro mm
            <input
              value={batchForm.diameter_mm}
              onChange={(event) => setBatchForm((current) => ({ ...current, diameter_mm: event.target.value }))}
            />
          </label>
          <label>
            Altura mm
            <input
              value={batchForm.height_mm}
              onChange={(event) => setBatchForm((current) => ({ ...current, height_mm: event.target.value }))}
            />
          </label>
          <button
            className="primary-button wide"
            disabled={actionBusy || !permissions.canBatchCreateCylinders || !batchForm.sample}
          >
            <Plus size={17} />
            Registrar lote
          </button>
        </form>
      </Panel>

      <Panel title="Captura de ruptura" icon={<Gauge size={18} />}>
        <div className="test-list">
          {data.awaitingCylinders.map((cylinder) => {
            const form = testForms[cylinder.id] ?? { equipment: "", max_load_kn: "", fracture_type: "" };
            return (
              <article className="test-item" key={cylinder.id}>
                <div className="pool-main">
                  <strong>{cylinder.label_code || cylinder.code}</strong>
                  <span>
                    {cylinder.client_name} - {cylinder.project_name}
                  </span>
                </div>
                <div className="test-form">
                  <label>
                    Equipo
                    <select
                      value={form.equipment}
                      onChange={(event) =>
                        setTestForms((current) => ({
                          ...current,
                          [cylinder.id]: { ...form, equipment: event.target.value }
                        }))
                      }
                      disabled={actionBusy || !permissions.canOperateLab}
                    >
                      {data.equipment.map((equipment) => (
                        <option key={equipment.id} value={equipment.id}>
                          {equipment.code} - {equipment.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Carga maxima kN
                    <input
                      value={form.max_load_kn}
                      onChange={(event) =>
                        setTestForms((current) => ({
                          ...current,
                          [cylinder.id]: { ...form, max_load_kn: event.target.value }
                        }))
                      }
                      disabled={actionBusy || !permissions.canOperateLab}
                      inputMode="decimal"
                    />
                  </label>
                  <label>
                    Tipo de falla
                    <input
                      value={form.fracture_type}
                      onChange={(event) =>
                        setTestForms((current) => ({
                          ...current,
                          [cylinder.id]: { ...form, fracture_type: event.target.value }
                        }))
                      }
                      disabled={actionBusy || !permissions.canOperateLab}
                    />
                  </label>
                  <button
                    className="primary-button small"
                    onClick={() => onRecordTest(cylinder)}
                    disabled={actionBusy || !permissions.canOperateLab || !form.equipment || !form.max_load_kn}
                  >
                    <Gauge size={15} />
                    Registrar
                  </button>
                </div>
              </article>
            );
          })}
          {!data.awaitingCylinders.length && <EmptyLine text="Sin cilindros en espera de ruptura" />}
        </div>
      </Panel>
    </>
  );
}
