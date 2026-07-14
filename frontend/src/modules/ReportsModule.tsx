import { Database, FileCheck2, Gauge } from "lucide-react";
import type { Dispatch, SetStateAction } from "react";
import type { CompressionTest, Report } from "../api";
import { EmptyLine } from "../components/EmptyLine";
import { Panel } from "../components/Panel";
import { RestrictedNotice } from "../components/RestrictedNotice";
import { StatusBadge } from "../components/StatusBadge";
import { defaultReportFilters, type ReportFilters } from "../domain/forms";
import type { LoadState } from "../domain/loadState";

type ReportsModuleProps = {
  data: LoadState;
  canApprove: boolean;
  actionBusy: boolean;
  reportFilters: ReportFilters;
  setReportFilters: Dispatch<SetStateAction<ReportFilters>>;
  replacementReasons: Record<number, string>;
  setReplacementReasons: Dispatch<SetStateAction<Record<number, string>>>;
  onIssueReport: (test: CompressionTest) => void;
  onCancelAndReplace: (report: Report) => void;
};

export function ReportsModule({
  data,
  canApprove,
  actionBusy,
  reportFilters,
  setReportFilters,
  replacementReasons,
  setReplacementReasons,
  onIssueReport,
  onCancelAndReplace
}: ReportsModuleProps) {
  const query = reportFilters.query.trim().toLowerCase();
  const selectedServiceRequest = data.serviceRequests.find(
    (request) => String(request.id) === reportFilters.service_request
  );
  const filteredReports = data.reports.filter((report) => {
    const matchesStatus = !reportFilters.status || report.status === reportFilters.status;
    const matchesServiceRequest =
      !selectedServiceRequest || report.service_request_code === selectedServiceRequest.code;
    const haystack = [
      report.folio,
      report.client_name,
      report.project_name,
      report.service_request_code,
      report.cylinder_label,
      report.test_code,
      report.replaces_folio
    ]
      .join(" ")
      .toLowerCase();
    return matchesStatus && matchesServiceRequest && (!query || haystack.includes(query));
  });
  const issuedReportsCount = data.reports.filter((report) => report.status === "issued").length;
  const canceledReportsCount = data.reports.filter((report) => report.status === "canceled").length;

  return (
    <>
      <RestrictedNotice
        show={!canApprove}
        text="Consulta habilitada; aprobacion, emision y sustitucion restringidas por rol."
      />
      <Panel title="Resumen de reportes" icon={<FileCheck2 size={18} />}>
        <div className="next-steps">
          <article>
            <strong>Pendientes</strong>
            <span>{data.pendingTests.length} ensayos por revisar</span>
          </article>
          <article>
            <strong>Emitidos</strong>
            <span>{issuedReportsCount} informes emitidos</span>
          </article>
          <article>
            <strong>Cancelados</strong>
            <span>{canceledReportsCount} informes cancelados</span>
          </article>
          <article>
            <strong>Resultado filtrado</strong>
            <span>{filteredReports.length} informes encontrados</span>
          </article>
        </div>
      </Panel>

      <Panel title="Filtros" icon={<Database size={18} />}>
        <form className="form-grid">
          <label>
            Busqueda
            <input
              placeholder="Folio, cliente, obra, cilindro"
              value={reportFilters.query}
              onChange={(event) => setReportFilters((current) => ({ ...current, query: event.target.value }))}
            />
          </label>
          <label>
            Estado
            <select
              value={reportFilters.status}
              onChange={(event) => setReportFilters((current) => ({ ...current, status: event.target.value }))}
            >
              <option value="">Todos</option>
              <option value="draft">Borrador</option>
              <option value="issued">Emitido</option>
              <option value="canceled">Cancelado</option>
            </select>
          </label>
          <label className="wide">
            Solicitud
            <select
              value={reportFilters.service_request}
              onChange={(event) =>
                setReportFilters((current) => ({ ...current, service_request: event.target.value }))
              }
            >
              <option value="">Todas</option>
              {data.serviceRequests.map((request) => (
                <option key={request.id} value={request.id}>
                  {request.code} - {request.client_name} - {request.project_name}
                </option>
              ))}
            </select>
          </label>
          <button className="icon-button wide" type="button" onClick={() => setReportFilters(defaultReportFilters)}>
            Limpiar filtros
          </button>
        </form>
      </Panel>

      <Panel title="Ensayos pendientes de revision" icon={<Gauge size={18} />}>
        <div className="review-list">
          {data.pendingTests.map((test) => (
            <article className="review-item" key={test.id}>
              <div>
                <strong>{test.cylinder_label || test.cylinder_code}</strong>
                <span>
                  {test.client_name} - {test.project_name} - {test.strength_mpa} MPa
                </span>
              </div>
              <button
                className="primary-button small"
                onClick={() => onIssueReport(test)}
                disabled={actionBusy || !canApprove}
              >
                <FileCheck2 size={15} />
                Aprobar y emitir
              </button>
            </article>
          ))}
          {!data.pendingTests.length && <EmptyLine text="Sin ensayos pendientes de revision" />}
        </div>
      </Panel>

      <Panel title="Informes controlados" icon={<FileCheck2 size={18} />}>
        <div className="report-list">
          {filteredReports.map((report) => (
            <article className="report-item" key={report.id}>
              <div className="report-main">
                <div>
                  <strong>{report.folio}</strong>
                  <span>
                    {report.client_name} - {report.project_name} - {report.service_request_code}
                  </span>
                  <span>
                    {report.cylinder_label} - {report.strength_mpa} MPa
                  </span>
                  {report.replaces_folio && <span>Sustituye a {report.replaces_folio}</span>}
                </div>
                <StatusBadge status={report.status} />
              </div>
              <div className="row-actions">
                {report.pdf && (
                  <a className="icon-button small" href={report.pdf} target="_blank" rel="noreferrer">
                    <FileCheck2 size={15} />
                    PDF
                  </a>
                )}
                <input
                  placeholder="Motivo de sustitucion"
                  value={replacementReasons[report.id] ?? ""}
                  onChange={(event) =>
                    setReplacementReasons((current) => ({ ...current, [report.id]: event.target.value }))
                  }
                  disabled={actionBusy || !canApprove || report.status === "canceled"}
                />
                <button
                  className="danger-button small"
                  onClick={() => onCancelAndReplace(report)}
                  disabled={actionBusy || !canApprove || report.status === "canceled"}
                >
                  Sustituir
                </button>
              </div>
            </article>
          ))}
          {!filteredReports.length && <EmptyLine text="Sin reportes con esos filtros" />}
        </div>
      </Panel>
    </>
  );
}
