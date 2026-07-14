import { ClipboardCheck, FileCheck2, FolderSearch, TestTube2 } from "lucide-react";
import type { Dispatch, SetStateAction } from "react";
import type { LoadState } from "../domain/loadState";
import { EmptyLine } from "../components/EmptyLine";
import { Panel } from "../components/Panel";
import { StatusBadge } from "../components/StatusBadge";
import { formatDateTime } from "../lib/format";

type ExpedienteModuleProps = {
  data: LoadState;
  selectedRequestId: string;
  selectedSampleId: string;
  setSelectedRequestId: Dispatch<SetStateAction<string>>;
  setSelectedSampleId: Dispatch<SetStateAction<string>>;
};

export function ExpedienteModule({
  data,
  selectedRequestId,
  selectedSampleId,
  setSelectedRequestId,
  setSelectedSampleId
}: ExpedienteModuleProps) {
  const selectedRequest =
    data.serviceRequests.find((request) => String(request.id) === selectedRequestId) ?? data.serviceRequests[0];
  const requestSamples = selectedRequest
    ? data.samples.filter((sample) => sample.service_request === selectedRequest.id)
    : data.samples;
  const selectedSample = selectedSampleId
    ? requestSamples.find((sample) => String(sample.id) === selectedSampleId)
    : undefined;
  const expedienteSamples = selectedSample ? [selectedSample] : requestSamples;
  const expedienteSampleIds = new Set(expedienteSamples.map((sample) => sample.id));
  const expedienteCylinders = data.allCylinders.filter((cylinder) => expedienteSampleIds.has(cylinder.sample));
  const expedienteCylinderIds = new Set(expedienteCylinders.map((cylinder) => cylinder.id));
  const expedienteTests = data.compressionTests.filter((test) => expedienteCylinderIds.has(test.cylinder));
  const expedienteReports = selectedRequest
    ? data.reports.filter((report) => report.service_request_code === selectedRequest.code)
    : [];
  const expedienteFieldSheets = selectedRequest
    ? data.fieldSheets.filter((sheet) => sheet.service_request === selectedRequest.id)
    : [];

  return (
    <>
      <Panel title="Selector de expediente" icon={<FolderSearch size={18} />}>
        <form className="form-grid">
          <label className="wide">
            Solicitud
            <select
              value={selectedRequest ? String(selectedRequest.id) : ""}
              onChange={(event) => {
                setSelectedRequestId(event.target.value);
                setSelectedSampleId("");
              }}
            >
              {data.serviceRequests.map((request) => (
                <option key={request.id} value={request.id}>
                  {request.code} - {request.client_name} - {request.project_name}
                </option>
              ))}
            </select>
          </label>
          <label className="wide">
            Muestra
            <select value={selectedSampleId} onChange={(event) => setSelectedSampleId(event.target.value)}>
              <option value="">Todas las muestras de la solicitud</option>
              {requestSamples.map((sample) => (
                <option key={sample.id} value={sample.id}>
                  {sample.code} - {sample.concrete_mix || "sin mezcla"}
                </option>
              ))}
            </select>
          </label>
        </form>
      </Panel>

      <Panel title="Flujo del expediente" icon={<ClipboardCheck size={18} />}>
        <div className="next-steps">
          <article>
            <strong>Solicitud</strong>
            <span>
              {selectedRequest
                ? `${selectedRequest.code} - ${selectedRequest.client_name} - ${selectedRequest.project_name}`
                : "Sin solicitud"}
            </span>
          </article>
          <article>
            <strong>Hoja de campo</strong>
            <span>
              {expedienteFieldSheets.length
                ? expedienteFieldSheets.map((sheet) => `${sheet.code} (${formatDateTime(sheet.sampled_at)})`).join(", ")
                : "Sin hoja de campo vinculada"}
            </span>
          </article>
          <article>
            <strong>Muestras</strong>
            <span>{expedienteSamples.length ? expedienteSamples.map((sample) => sample.code).join(", ") : "Sin muestras"}</span>
          </article>
          <article>
            <strong>Cilindros</strong>
            <span>{expedienteCylinders.length} registrados</span>
          </article>
          <article>
            <strong>Ensayos</strong>
            <span>{expedienteTests.length} capturados</span>
          </article>
          <article>
            <strong>Reportes</strong>
            <span>{expedienteReports.length} controlados</span>
          </article>
        </div>
      </Panel>

      <Panel title="Cilindros del expediente" icon={<TestTube2 size={18} />}>
        <div className="table expediente-table">
          <div className="table-row table-head">
            <span>Codigo</span>
            <span>Muestra</span>
            <span>Edad</span>
            <span>Estado</span>
          </div>
          {expedienteCylinders.map((cylinder) => (
            <div className="table-row" key={cylinder.id}>
              <strong>{cylinder.label_code || cylinder.code}</strong>
              <span>{cylinder.sample_code}</span>
              <span>
                {cylinder.age_days} / {cylinder.target_age_days} dias
              </span>
              <StatusBadge status={cylinder.state_display || cylinder.state} />
            </div>
          ))}
          {!expedienteCylinders.length && <EmptyLine text="Sin cilindros en el expediente" />}
        </div>
      </Panel>

      <Panel title="Ensayos y reportes" icon={<FileCheck2 size={18} />}>
        <div className="quality-list">
          {expedienteTests.map((test) => (
            <article className="quality-item" key={`test-${test.id}`}>
              <div>
                <strong>{test.cylinder_label || test.cylinder_code}</strong>
                <span>
                  {test.equipment_name} - {test.max_load_kn} kN - {test.strength_mpa} MPa
                </span>
              </div>
              <StatusBadge status={test.status} />
            </article>
          ))}
          {expedienteReports.map((report) => (
            <article className="quality-item" key={`report-${report.id}`}>
              <div>
                <strong>{report.folio}</strong>
                <span>
                  {report.cylinder_label} - {report.strength_mpa} MPa
                </span>
              </div>
              <div>
                <StatusBadge status={report.status} />
                {report.pdf && (
                  <a className="icon-button small" href={report.pdf} target="_blank" rel="noreferrer">
                    PDF
                  </a>
                )}
              </div>
            </article>
          ))}
          {!expedienteTests.length && !expedienteReports.length && (
            <EmptyLine text="Sin ensayos ni reportes en el expediente" />
          )}
        </div>
      </Panel>
    </>
  );
}
