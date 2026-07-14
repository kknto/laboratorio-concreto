import { ClipboardCheck, Cloud, CloudOff, FileText, Plus, Send, ShieldCheck, Trash2 } from "lucide-react";
import { useState, type Dispatch, type SetStateAction } from "react";
import type { FieldSample, FieldSheet, FieldSheetPayload, FieldSpecimen } from "../api";
import { ActionDialog } from "../components/ActionDialog";
import { EmptyLine } from "../components/EmptyLine";
import { Panel } from "../components/Panel";
import { RestrictedNotice } from "../components/RestrictedNotice";
import { SignaturePad } from "../components/SignaturePad";
import { StatusBadge } from "../components/StatusBadge";
import type { LoadState } from "../domain/loadState";

type Props = {
  data: LoadState;
  draft: FieldSheetPayload;
  setDraft: Dispatch<SetStateAction<FieldSheetPayload>>;
  selectedId: string;
  setSelectedId: Dispatch<SetStateAction<string>>;
  queueCount: number;
  online: boolean;
  busy: boolean;
  canCapture: boolean;
  canReview: boolean;
  canApprove: boolean;
  onSave: () => void;
  onSync: () => void;
  onReset: () => void;
  onResidentSign: (sheet: FieldSheet, signerName: string, signatureData: string) => void;
  onWorkflow: (
    sheet: FieldSheet,
    action: "submit" | "review" | "approve" | "return" | "pdf" | "revise",
    reason?: string
  ) => void;
};

export function scheduledDate(sampledAt: string, ageDays: number) {
  if (!sampledAt || !ageDays) return "";
  const [year, month, day] = sampledAt.slice(0, 10).split("-").map(Number);
  if (!year || !month || !day) return "";
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + ageDays);
  return date.toISOString().slice(0, 10);
}

export function FieldWorkModule({
  data,
  draft,
  setDraft,
  selectedId,
  setSelectedId,
  queueCount,
  online,
  busy,
  canCapture,
  canReview,
  canApprove,
  onSave,
  onSync,
  onReset,
  onResidentSign,
  onWorkflow
}: Props) {
  const steps = ["Obra", "Remisiones", "Equipo", "Cierre"] as const;
  const [activeStep, setActiveStep] = useState(0);
  const [pendingAction, setPendingAction] = useState<{
    sheet: FieldSheet;
    action: "submit" | "review" | "approve" | "return";
  } | null>(null);
  const selected = data.fieldSheets.find((sheet) => String(sheet.id) === selectedId);
  const samples = draft.field_samples ?? [];
  const equipment = draft.equipment_usages ?? [];

  function updateSample(index: number, changes: Partial<FieldSample>) {
    setDraft((current) => ({
      ...current,
      field_samples: (current.field_samples ?? []).map((sample, currentIndex) =>
        currentIndex === index ? { ...sample, ...changes } : sample
      )
    }));
  }

  function updateSpecimen(sampleIndex: number, specimenIndex: number, changes: Partial<FieldSpecimen>) {
    setDraft((current) => ({
      ...current,
      field_samples: (current.field_samples ?? []).map((sample, currentSampleIndex) =>
        currentSampleIndex === sampleIndex
          ? {
              ...sample,
              specimens: sample.specimens.map((specimen, currentSpecimenIndex) =>
                currentSpecimenIndex === specimenIndex ? { ...specimen, ...changes } : specimen
              )
            }
          : sample
      )
    }));
  }

  function addSample() {
    const sequence = samples.length + 1;
    const identifier = `${draft.code || "HC"}-M${String(sequence).padStart(2, "0")}`;
    setDraft((current) => ({
      ...current,
      field_samples: [
        ...(current.field_samples ?? []),
        {
          sequence,
          sample_number: String(sequence),
          sample_identifier: identifier,
          delivery_note: "",
          truck: "",
          volume_m3: null,
          specified_strength_kg_cm2: current.specified_strength_kg_cm2 || null,
          plant_departure_at: null,
          site_arrival_at: null,
          discharge_start_at: null,
          discharge_end_at: null,
          sample_prepared_at: current.sampled_at || null,
          obtained_slump_1_cm: current.slump_cm || null,
          obtained_slump_2_cm: null,
          concrete_temperature_c: null,
          air_content_percent: null,
          location: current.location || "",
          observations: "",
          collection_status: "pending",
          specimens: [
            {
              sequence: 1,
              specimen_identifier: `${identifier}-C01-28D`,
              mold_type: "cylinder_15x30",
              mold_identifier: "",
              age_days: 28,
              scheduled_test_date: scheduledDate(current.sampled_at, 28),
              date_override_reason: ""
            }
          ]
        }
      ]
    }));
  }

  function removeSample(sampleIndex: number) {
    setDraft((current) => ({
      ...current,
      field_samples: (current.field_samples ?? [])
        .filter((_, index) => index !== sampleIndex)
        .map((sample, index) => {
          const sequence = index + 1;
          const sampleIdentifier = `${current.code || "HC"}-M${String(sequence).padStart(2, "0")}`;
          return {
            ...sample,
            sequence,
            sample_number: String(sequence),
            sample_identifier: sampleIdentifier,
            specimens: sample.specimens.map((specimen, specimenIndex) => ({
              ...specimen,
              sequence: specimenIndex + 1,
              specimen_identifier: `${sampleIdentifier}-C${String(specimenIndex + 1).padStart(2, "0")}-${specimen.age_days}D`
            }))
          };
        })
    }));
  }

  function addSpecimen(sampleIndex: number) {
    const sample = samples[sampleIndex];
    if (!sample || sample.specimens.length >= 6) return;
    const sequence = sample.specimens.length + 1;
    const ageDays = sequence === 1 ? 7 : 28;
    updateSample(sampleIndex, {
      specimens: [
        ...sample.specimens,
        {
          sequence,
          specimen_identifier: `${sample.sample_identifier}-C${String(sequence).padStart(2, "0")}-${ageDays}D`,
          mold_type: "cylinder_15x30",
          mold_identifier: "",
          age_days: ageDays,
          scheduled_test_date: scheduledDate(draft.sampled_at, ageDays),
          date_override_reason: ""
        }
      ]
    });
  }

  function removeSpecimen(sampleIndex: number, specimenIndex: number) {
    const sample = samples[sampleIndex];
    if (!sample || sample.specimens.length <= 1) return;
    const specimens = sample.specimens
      .filter((_, index) => index !== specimenIndex)
      .map((specimen, index) => {
        const sequence = index + 1;
        return {
          ...specimen,
          sequence,
          specimen_identifier: `${sample.sample_identifier}-C${String(sequence).padStart(2, "0")}-${specimen.age_days}D`
        };
      });
    updateSample(sampleIndex, { specimens });
  }

  function addEquipment(equipmentId: string) {
    const record = data.equipment.find((item) => String(item.id) === equipmentId);
    if (!record || equipment.some((item) => item.equipment === record.id)) return;
    setDraft((current) => ({
      ...current,
      equipment_usages: [
        ...(current.equipment_usages ?? []),
        {
          equipment: record.id,
          equipment_name: record.name,
          equipment_identifier: record.code,
          used: true,
          verification_notes: ""
        }
      ]
    }));
  }

  function requestWorkflow(sheet: FieldSheet, action: "submit" | "review" | "approve" | "return") {
    setPendingAction({ sheet, action });
  }

  return (
    <section className="field-work-shell">
      <RestrictedNotice show={!canCapture} text="Consulta habilitada; la captura de campo esta restringida por rol." />

      <nav className="field-stepper" aria-label="Pasos de trabajo de campo">
        {steps.map((step, index) => (
          <button
            type="button"
            key={step}
            className={activeStep === index ? "active" : ""}
            aria-current={activeStep === index ? "step" : undefined}
            onClick={() => setActiveStep(index)}
          >
            <span>{index + 1}</span>{step}
          </button>
        ))}
      </nav>

      <Panel title="Estado de captura" icon={online ? <Cloud size={18} /> : <CloudOff size={18} />}>
        <div className="next-steps">
          <article>
            <strong>{online ? "En linea" : "Sin conexion"}</strong>
            <span>{online ? "Sincronizacion disponible" : "La captura se conserva en este dispositivo"}</span>
          </article>
          <article>
            <strong>{queueCount}</strong>
            <span>hojas pendientes de sincronizar</span>
          </article>
          <button className="icon-button" type="button" disabled={!online || busy || !queueCount} onClick={onSync}>
            Sincronizar cola
          </button>
        </div>
      </Panel>

      {activeStep === 0 && (
      <Panel title="Obra y condiciones del muestreo" icon={<ClipboardCheck size={18} />}>
        <form className="form-grid" onSubmit={(event) => event.preventDefault()}>
          <label className="wide">
            Solicitud / Cliente / Obra
            <select
              value={draft.service_request || ""}
              onChange={(event) => setDraft((current) => ({ ...current, service_request: Number(event.target.value) }))}
            >
              <option value="">Seleccionar solicitud</option>
              {data.serviceRequests.map((request) => (
                <option value={request.id} key={request.id}>
                  {request.code} - {request.client_name} - {request.project_name}
                </option>
              ))}
            </select>
          </label>
          <label>Codigo local<input value={draft.code} onChange={(event) => setDraft((current) => ({ ...current, code: event.target.value }))} /></label>
          <label>Fecha de muestreo<input type="datetime-local" value={draft.sampled_at} onChange={(event) => setDraft((current) => ({ ...current, sampled_at: event.target.value }))} /></label>
          <label>Laboratorista de campo<input value={draft.sampler} onChange={(event) => setDraft((current) => ({ ...current, sampler: event.target.value }))} /></label>
          <label>Residente de obra<input value={draft.resident_name} onChange={(event) => setDraft((current) => ({ ...current, resident_name: event.target.value }))} /></label>
          <label>Localizacion<input value={draft.location} onChange={(event) => setDraft((current) => ({ ...current, location: event.target.value }))} /></label>
          <label>Procedencia<input value={draft.origin} onChange={(event) => setDraft((current) => ({ ...current, origin: event.target.value }))} /></label>
          <label>Elemento<input value={draft.concrete_element} onChange={(event) => setDraft((current) => ({ ...current, concrete_element: event.target.value }))} /></label>
          <label>Revenimiento especificado cm<input inputMode="decimal" value={draft.slump_cm} onChange={(event) => setDraft((current) => ({ ...current, slump_cm: event.target.value }))} /></label>
          <label>f'c kg/cm2<input inputMode="decimal" value={draft.specified_strength_kg_cm2} onChange={(event) => setDraft((current) => ({ ...current, specified_strength_kg_cm2: event.target.value }))} /></label>
          <label>Temperatura ambiente °C<input inputMode="decimal" value={draft.temperature_c} onChange={(event) => setDraft((current) => ({ ...current, temperature_c: event.target.value }))} /></label>
          <label>Tipo de concreto<input value={draft.concrete_type} onChange={(event) => setDraft((current) => ({ ...current, concrete_type: event.target.value }))} /></label>
          <label>Concretera<input value={draft.concrete_supplier} onChange={(event) => setDraft((current) => ({ ...current, concrete_supplier: event.target.value }))} /></label>
          <label>TMA mm<input inputMode="decimal" value={draft.max_aggregate_mm} onChange={(event) => setDraft((current) => ({ ...current, max_aggregate_mm: event.target.value }))} /></label>
          <label>Cemento<input value={draft.cement} onChange={(event) => setDraft((current) => ({ ...current, cement: event.target.value }))} /></label>
        </form>
      </Panel>
      )}

      {activeStep === 1 && (
      <Panel title="Remisiones, tiempos, propiedades y especimenes" icon={<Plus size={18} />}>
        <div className="quality-list">
          {samples.map((sample, sampleIndex) => (
            <article className="quality-item field-sample-card" key={`${sample.sample_identifier}-${sampleIndex}`}>
              <div className="specimen-heading">
                <strong>Muestra / remision {sample.sample_number}</strong>
                <button
                  className="danger-button small"
                  type="button"
                  onClick={() => removeSample(sampleIndex)}
                  aria-label={`Eliminar remision ${sample.sample_number}`}
                >
                  <Trash2 size={15} /> Eliminar remision
                </button>
              </div>
              <div className="form-grid">
                <label>No. muestra<input value={sample.sample_number} onChange={(event) => updateSample(sampleIndex, { sample_number: event.target.value })} /></label>
                <label>ID muestra<input value={sample.sample_identifier} onChange={(event) => updateSample(sampleIndex, { sample_identifier: event.target.value })} /></label>
                <label>Remision<input value={sample.delivery_note} onChange={(event) => updateSample(sampleIndex, { delivery_note: event.target.value })} /></label>
                <label>Camion<input value={sample.truck} onChange={(event) => updateSample(sampleIndex, { truck: event.target.value })} /></label>
                <label>Volumen m3<input inputMode="decimal" value={sample.volume_m3 ?? ""} onChange={(event) => updateSample(sampleIndex, { volume_m3: event.target.value || null })} /></label>
                <label>Ubicacion<input value={sample.location} onChange={(event) => updateSample(sampleIndex, { location: event.target.value })} /></label>
                <label>Salida planta<input type="datetime-local" value={sample.plant_departure_at ?? ""} onChange={(event) => updateSample(sampleIndex, { plant_departure_at: event.target.value || null })} /></label>
                <label>Llegada obra<input type="datetime-local" value={sample.site_arrival_at ?? ""} onChange={(event) => updateSample(sampleIndex, { site_arrival_at: event.target.value || null })} /></label>
                <label>Inicio descarga<input type="datetime-local" value={sample.discharge_start_at ?? ""} onChange={(event) => updateSample(sampleIndex, { discharge_start_at: event.target.value || null })} /></label>
                <label>Fin descarga<input type="datetime-local" value={sample.discharge_end_at ?? ""} onChange={(event) => updateSample(sampleIndex, { discharge_end_at: event.target.value || null })} /></label>
                <label>Elaboracion muestra<input type="datetime-local" value={sample.sample_prepared_at ?? ""} onChange={(event) => updateSample(sampleIndex, { sample_prepared_at: event.target.value || null })} /></label>
                <label>Revenimiento 1 cm<input value={sample.obtained_slump_1_cm ?? ""} onChange={(event) => updateSample(sampleIndex, { obtained_slump_1_cm: event.target.value || null })} /></label>
                <label>Revenimiento 2 cm<input value={sample.obtained_slump_2_cm ?? ""} onChange={(event) => updateSample(sampleIndex, { obtained_slump_2_cm: event.target.value || null })} /></label>
                <label>Temp. concreto °C<input value={sample.concrete_temperature_c ?? ""} onChange={(event) => updateSample(sampleIndex, { concrete_temperature_c: event.target.value || null })} /></label>
                <label>Contenido aire %<input value={sample.air_content_percent ?? ""} onChange={(event) => updateSample(sampleIndex, { air_content_percent: event.target.value || null })} /></label>
                <label>
                  Estatus recoleccion
                  <select value={sample.collection_status} onChange={(event) => updateSample(sampleIndex, { collection_status: event.target.value })}>
                    <option value="pending">Pendiente</option><option value="scheduled">Programada</option>
                    <option value="collected">Recolectada</option><option value="received">Recibida</option>
                    <option value="canceled">Cancelada</option>
                  </select>
                </label>
                <label className="wide">Observaciones<textarea value={sample.observations} onChange={(event) => updateSample(sampleIndex, { observations: event.target.value })} /></label>
              </div>
              <strong>No. de especimenes: {sample.specimens.length}</strong>
              {sample.specimens.map((specimen, specimenIndex) => (
                <div className="form-grid specimen-row" key={specimen.sequence}>
                  <div className="specimen-heading wide">
                    <strong>Especimen {specimen.sequence}</strong>
                    <button
                      className="danger-button small"
                      type="button"
                      disabled={sample.specimens.length <= 1}
                      onClick={() => removeSpecimen(sampleIndex, specimenIndex)}
                      aria-label={`Eliminar especimen ${specimen.sequence}`}
                      title={sample.specimens.length <= 1 ? "Cada muestra requiere al menos un especimen" : "Eliminar especimen"}
                    >
                      <Trash2 size={15} /> Eliminar
                    </button>
                  </div>
                  <label>Especimen<input value={specimen.specimen_identifier} onChange={(event) => updateSpecimen(sampleIndex, specimenIndex, { specimen_identifier: event.target.value })} /></label>
                  <label>
                    Tipo de molde
                    <select value={specimen.mold_type} onChange={(event) => updateSpecimen(sampleIndex, specimenIndex, { mold_type: event.target.value as FieldSpecimen["mold_type"] })}>
                      <option value="cylinder_15x30">Cilindro 15x30 cm</option>
                      <option value="cylinder_10x20">Cilindro 10x20 cm</option>
                      <option value="beam_50x15x15">Viga 50x15x15 cm</option>
                    </select>
                  </label>
                  <label>ID molde<input value={specimen.mold_identifier} onChange={(event) => updateSpecimen(sampleIndex, specimenIndex, { mold_identifier: event.target.value })} /></label>
                  <label>
                    Edad dias
                    <input type="number" min="1" value={specimen.age_days} onChange={(event) => {
                      const ageDays = Number(event.target.value);
                      updateSpecimen(sampleIndex, specimenIndex, { age_days: ageDays, scheduled_test_date: scheduledDate(draft.sampled_at, ageDays) });
                    }} />
                  </label>
                  <label>Fecha de ensaye<input type="date" value={specimen.scheduled_test_date} onChange={(event) => updateSpecimen(sampleIndex, specimenIndex, { scheduled_test_date: event.target.value })} /></label>
                  <label>Motivo de ajuste<input value={specimen.date_override_reason} onChange={(event) => updateSpecimen(sampleIndex, specimenIndex, { date_override_reason: event.target.value })} /></label>
                </div>
              ))}
              <button className="icon-button small" type="button" disabled={sample.specimens.length >= 6} onClick={() => addSpecimen(sampleIndex)}>Agregar especimen</button>
            </article>
          ))}
          {!samples.length && <EmptyLine text="Agrega al menos una muestra antes de enviar" />}
        </div>
        <button className="icon-button" type="button" onClick={addSample}><Plus size={16} /> Agregar muestra / remision</button>
      </Panel>
      )}

      {activeStep === 2 && (
      <Panel title="Equipo utilizado" icon={<ShieldCheck size={18} />}>
        <div className="equipment-readiness">
          <article>
            <strong>{data.fieldEquipmentReadiness?.ready ?? 0} / {data.fieldEquipmentReadiness?.total ?? 0}</strong>
            <span>equipos de campo liberados</span>
          </article>
          {(data.fieldEquipmentReadiness?.items ?? []).filter((item) => !item.ready).map((item) => (
            <article key={item.id} className="readiness-pending">
              <strong>{item.name}</strong>
              <span>{item.code} · {item.reasons.join(", ")}</span>
            </article>
          ))}
          {data.fieldEquipmentReadiness?.total === 0 && (
            <p>No existe catálogo de equipos de campo. Ejecuta la carga inicial desde administración.</p>
          )}
        </div>
        <div className="form-grid">
          <label className="wide">
            Agregar equipo calibrado
            <select defaultValue="" onChange={(event) => { addEquipment(event.target.value); event.target.value = ""; }}>
              <option value="">Seleccionar equipo</option>
              {data.equipment.filter((item) => item.calibration_valid_today && !item.blocked).map((item) => (
                <option value={item.id} key={item.id} disabled={item.blocked || !item.calibration_valid_today}>
                  {item.code} - {item.name}
                </option>
              ))}
            </select>
          </label>
          {equipment.map((item) => (
            <label key={`${item.equipment_identifier}-${item.equipment}`}>
              {item.equipment_name} · {item.equipment_identifier}
              <input
                placeholder="Verificacion"
                value={item.verification_notes}
                onChange={(event) => setDraft((current) => ({
                  ...current,
                  equipment_usages: (current.equipment_usages ?? []).map((usage) =>
                    usage.equipment === item.equipment ? { ...usage, verification_notes: event.target.value } : usage
                  )
                }))}
              />
            </label>
          ))}
          <p className="wide">Las firmas se registran únicamente en línea durante envío, revisión y aprobación.</p>
          <button className="primary-button" disabled={busy || !canCapture} type="button" onClick={onSave}><Send size={16} /> Guardar / sincronizar borrador</button>
          <button className="icon-button" disabled={busy} type="button" onClick={onReset}>Limpiar captura local</button>
        </div>
      </Panel>
      )}

      {activeStep === 3 && (
      <Panel title="Control documental, observaciones y flujo" icon={<FileText size={18} />}>
        <div className="form-grid">
          <label>Codigo de formato<input value={draft.format_code} onChange={(event) => setDraft((current) => ({ ...current, format_code: event.target.value }))} /></label>
          <label>Revision digital<input value={draft.format_revision} onChange={(event) => setDraft((current) => ({ ...current, format_revision: event.target.value }))} /></label>
          <label>Vigencia<input type="date" value={draft.format_effective_date} onChange={(event) => setDraft((current) => ({ ...current, format_effective_date: event.target.value }))} /></label>
          <label className="wide">Acreditacion<input value={draft.accreditation_reference} onChange={(event) => setDraft((current) => ({ ...current, accreditation_reference: event.target.value }))} /></label>
          <label className="wide">Observaciones generales<textarea value={draft.general_observations} onChange={(event) => setDraft((current) => ({ ...current, general_observations: event.target.value }))} /></label>
        </div>
        <label>
          Hoja sincronizada
          <select value={selectedId} onChange={(event) => setSelectedId(event.target.value)}>
            <option value="">Seleccionar hoja</option>
            {data.fieldSheets.map((sheet) => <option value={sheet.id} key={sheet.id}>{sheet.folio || sheet.code} - {sheet.client_name} - {sheet.workflow_status}</option>)}
          </select>
        </label>
        {selected ? (
          <>
          <article className="quality-item">
            <div>
              <strong>{selected.folio || selected.code}</strong>
              <span>{selected.client_name} - {selected.project_name}</span>
              {selected.return_reason && <span>Devolucion: {selected.return_reason}</span>}
              {selected.content_hash && <span>Hash: {selected.content_hash}</span>}
            </div>
            <div className="row-actions">
              <StatusBadge status={selected.workflow_status} />
              {selected.workflow_status === "draft" && <button className="primary-button small" disabled={busy || !canCapture || !online} onClick={() => requestWorkflow(selected, "submit")}>Enviar y firmar</button>}
              {selected.workflow_status === "submitted" && <button className="primary-button small" disabled={busy || !canReview || !online} onClick={() => requestWorkflow(selected, "review")}>Revisar y firmar</button>}
              {selected.workflow_status === "reviewed" && <button className="primary-button small" disabled={busy || !canApprove || !online} onClick={() => requestWorkflow(selected, "approve")}>Aprobar, firmar y emitir</button>}
              {["submitted", "reviewed"].includes(selected.workflow_status) && (
                <button className="danger-button small" disabled={busy || !canReview || !online} onClick={() => requestWorkflow(selected, "return")}>Devolver</button>
              )}
              <button className="icon-button small" disabled={busy || !online} onClick={() => onWorkflow(selected, "pdf")}>Generar PDF</button>
              {selected.is_locked && <button className="icon-button small" disabled={busy || !canCapture || !online} onClick={() => onWorkflow(selected, "revise")}>Crear nueva version</button>}
              {selected.pdf && <a className="icon-button small" href={selected.pdf} target="_blank" rel="noreferrer">Abrir PDF</a>}
            </div>
          </article>
          {!selected.is_locked && (
            <SignaturePad
              disabled={busy || !online || !canCapture}
              defaultName={selected.resident_name}
              onSign={(signerName, signatureData) => onResidentSign(selected, signerName, signatureData)}
            />
          )}
          </>
        ) : <EmptyLine text="Selecciona una hoja para continuar el flujo" />}
      </Panel>
      )}
      <div className="field-step-actions">
        <button className="icon-button" type="button" disabled={activeStep === 0} onClick={() => setActiveStep((current) => current - 1)}>Anterior</button>
        <span>Paso {activeStep + 1} de {steps.length}</span>
        <button className="primary-button" type="button" disabled={activeStep === steps.length - 1} onClick={() => setActiveStep((current) => current + 1)}>Siguiente</button>
      </div>
      <ActionDialog
        open={Boolean(pendingAction)}
        title={pendingAction?.action === "return" ? "Devolver hoja a borrador" : "Confirmar firma electrónica"}
        description={
          pendingAction?.action === "return"
            ? "La devolución quedará registrada en la bitácora."
            : "Confirma tu identidad para registrar usuario, fecha, hora y hash."
        }
        fieldLabel={pendingAction?.action === "return" ? "Motivo obligatorio" : "Contraseña"}
        secret={pendingAction?.action !== "return"}
        confirmLabel={pendingAction?.action === "return" ? "Devolver" : "Firmar y continuar"}
        busy={busy}
        onCancel={() => setPendingAction(null)}
        onConfirm={(value) => {
          if (!pendingAction) return;
          onWorkflow(pendingAction.sheet, pendingAction.action, value);
          setPendingAction(null);
        }}
      />
    </section>
  );
}
