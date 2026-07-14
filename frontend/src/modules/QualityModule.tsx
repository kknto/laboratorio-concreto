import { AlertTriangle, Database, FileCheck2, Plus, ShieldCheck } from "lucide-react";
import type { Dispatch, FormEvent, SetStateAction } from "react";
import type { DocumentRecord, NonConformity } from "../api";
import { AuditList } from "../components/AuditList";
import { EmptyLine } from "../components/EmptyLine";
import { Panel } from "../components/Panel";
import { RestrictedNotice } from "../components/RestrictedNotice";
import { StatusBadge } from "../components/StatusBadge";
import type { DocumentForm, NonConformityForm } from "../domain/forms";
import type { LoadState } from "../domain/loadState";
import { formatDate, formatDateTime, formatDocumentType, formatSource } from "../lib/format";

type QualityModuleProps = {
  data: LoadState;
  canManageQuality: boolean;
  canApprove: boolean;
  actionBusy: boolean;
  nonConformityForm: NonConformityForm;
  setNonConformityForm: Dispatch<SetStateAction<NonConformityForm>>;
  editingNonConformityId: number | null;
  documentForm: DocumentForm;
  setDocumentForm: Dispatch<SetStateAction<DocumentForm>>;
  onNonConformitySubmit: (event: FormEvent) => void;
  onNonConformityEdit: (item: NonConformity) => void;
  onNonConformityCancelEdit: () => void;
  onNonConformityClose: (item: NonConformity) => void;
  onDocumentCreate: (event: FormEvent) => void;
  onDocumentApprove: (document: DocumentRecord) => void;
};

export function QualityModule({
  data,
  canManageQuality,
  canApprove,
  actionBusy,
  nonConformityForm,
  setNonConformityForm,
  editingNonConformityId,
  documentForm,
  setDocumentForm,
  onNonConformitySubmit,
  onNonConformityEdit,
  onNonConformityCancelEdit,
  onNonConformityClose,
  onDocumentCreate,
  onDocumentApprove
}: QualityModuleProps) {
  return (
    <>
      <RestrictedNotice
        show={!canManageQuality}
        text="Consulta habilitada; gestion de calidad restringida por rol."
      />
      <Panel title="Control de calidad" icon={<AlertTriangle size={18} />}>
        <div className="next-steps">
          <article>
            <strong>No conformidades</strong>
            <span>{data.dashboard?.nonconformities_open ?? 0} abiertas para seguimiento</span>
          </article>
          <article>
            <strong>Alertas metrologicas</strong>
            <span>{data.dashboard?.equipment_without_valid_calibration ?? 0} equipos sin calibracion vigente</span>
          </article>
          <article>
            <strong>Alertas de inventario</strong>
            <span>{data.dashboard?.inventory_alerts ?? 0} insumos por debajo del minimo</span>
          </article>
        </div>
      </Panel>

      <Panel title="Paquete de auditoria" icon={<Database size={18} />}>
        <div className="next-steps">
          <article>
            <strong>Generado</strong>
            <span>{data.auditPackage ? formatDateTime(data.auditPackage.generated_at) : "Sin datos"}</span>
          </article>
          <article>
            <strong>Reportes emitidos</strong>
            <span>{data.auditPackage?.counts.issued_reports ?? 0} informes</span>
          </article>
          <article>
            <strong>Equipos sin calibracion vigente</strong>
            <span>{data.auditPackage?.counts.equipment_without_valid_calibration ?? 0} equipos</span>
          </article>
          <article>
            <strong>Inventario bajo minimo</strong>
            <span>{data.auditPackage?.counts.inventory_below_minimum ?? 0} items</span>
          </article>
          <article>
            <strong>No conformidades abiertas</strong>
            <span>{data.auditPackage?.counts.open_nonconformities ?? 0} registros</span>
          </article>
          <article>
            <strong>Documentos aprobados</strong>
            <span>{data.auditPackage?.counts.approved_documents ?? 0} documentos</span>
          </article>
        </div>
      </Panel>

      <Panel title="Evidencias destacadas" icon={<FileCheck2 size={18} />}>
        <div className="quality-list">
          {data.auditPackage?.issued_reports.slice(0, 4).map((report) => (
            <article className="quality-item" key={`audit-report-${report.id}`}>
              <div>
                <strong>{report.folio}</strong>
                <span>
                  {report.client_name} - {report.project_name} - {report.strength_mpa} MPa
                </span>
              </div>
              <StatusBadge status={report.status} />
            </article>
          ))}
          {data.auditPackage?.equipment_without_valid_calibration.slice(0, 4).map((equipment) => (
            <article className="quality-item" key={`audit-equipment-${equipment.id}`}>
              <div>
                <strong>{equipment.code}</strong>
                <span>{equipment.name}</span>
              </div>
              <StatusBadge status="vencida" />
            </article>
          ))}
          {data.auditPackage?.open_nonconformities.slice(0, 4).map((item) => (
            <article className="quality-item" key={`audit-nc-${item.id}`}>
              <div>
                <strong>{item.code}</strong>
                <span>
                  {formatSource(item.source)} - {item.description}
                </span>
              </div>
              <StatusBadge status={item.status} />
            </article>
          ))}
          {!data.auditPackage && <EmptyLine text="Sin paquete de auditoria cargado" />}
          {data.auditPackage &&
            !data.auditPackage.issued_reports.length &&
            !data.auditPackage.equipment_without_valid_calibration.length &&
            !data.auditPackage.open_nonconformities.length && <EmptyLine text="Sin evidencias destacadas" />}
        </div>
      </Panel>

      <Panel
        title={editingNonConformityId ? "Seguimiento de no conformidad" : "Alta de no conformidad"}
        icon={<Plus size={18} />}
      >
        <form className="form-grid" onSubmit={onNonConformitySubmit}>
          <label>
            Codigo
            <input
              value={nonConformityForm.code}
              onChange={(event) =>
                setNonConformityForm((current) => ({ ...current, code: event.target.value }))
              }
            />
          </label>
          <label>
            Fuente
            <select
              value={nonConformityForm.source}
              onChange={(event) =>
                setNonConformityForm((current) => ({
                  ...current,
                  source: event.target.value as NonConformityForm["source"]
                }))
              }
            >
              <option value="complaint">Queja</option>
              <option value="internal_audit">Auditoria interna</option>
              <option value="work">Trabajo no conforme</option>
              <option value="corrective_action">Accion correctiva</option>
            </select>
          </label>
          <label>
            Fecha compromiso
            <input
              type="date"
              value={nonConformityForm.due_date}
              onChange={(event) =>
                setNonConformityForm((current) => ({ ...current, due_date: event.target.value }))
              }
            />
          </label>
          <label>
            Estado
            <select
              value={nonConformityForm.status}
              onChange={(event) =>
                setNonConformityForm((current) => ({ ...current, status: event.target.value }))
              }
            >
              <option value="active">Activo</option>
              <option value="review">En revision</option>
              <option value="closed">Cerrado</option>
            </select>
          </label>
          <label className="wide">
            Descripcion
            <input
              value={nonConformityForm.description}
              onChange={(event) =>
                setNonConformityForm((current) => ({ ...current, description: event.target.value }))
              }
            />
          </label>
          <label className="wide">
            Causa raiz
            <input
              value={nonConformityForm.root_cause}
              onChange={(event) =>
                setNonConformityForm((current) => ({ ...current, root_cause: event.target.value }))
              }
            />
          </label>
          <label className="wide">
            Accion correctiva
            <input
              value={nonConformityForm.corrective_action}
              onChange={(event) =>
                setNonConformityForm((current) => ({ ...current, corrective_action: event.target.value }))
              }
            />
          </label>
          <button
            className="primary-button wide"
            disabled={actionBusy || !canManageQuality || !nonConformityForm.code || !nonConformityForm.description}
          >
            {editingNonConformityId ? "Guardar seguimiento" : "Registrar no conformidad"}
          </button>
          {editingNonConformityId && (
            <button
              className="icon-button wide"
              type="button"
              onClick={onNonConformityCancelEdit}
              disabled={actionBusy}
            >
              Cancelar edicion
            </button>
          )}
        </form>
      </Panel>

      <Panel title="Seguimiento" icon={<ShieldCheck size={18} />}>
        <div className="quality-list">
          {data.nonConformities.slice(0, 8).map((item) => (
            <article className="quality-item" key={item.id}>
              <div>
                <strong>{item.code}</strong>
                <span>
                  {formatSource(item.source)} - {item.description}
                </span>
                {item.closed_at && <span>Cerrada: {formatDateTime(item.closed_at)}</span>}
              </div>
              <div>
                <StatusBadge status={item.status} />
                <span>{item.due_date ? formatDate(item.due_date) : "Sin compromiso"}</span>
                {item.status !== "closed" && (
                  <button
                    className="icon-button small"
                    onClick={() => onNonConformityEdit(item)}
                    disabled={actionBusy || !canManageQuality}
                  >
                    Editar
                  </button>
                )}
                {item.status !== "closed" && (
                  <button
                    className="primary-button small"
                    onClick={() => onNonConformityClose(item)}
                    disabled={actionBusy || !canManageQuality || !item.corrective_action}
                  >
                    Cerrar
                  </button>
                )}
              </div>
            </article>
          ))}
          {!data.nonConformities.length && <EmptyLine text="Sin no conformidades registradas" />}
        </div>
      </Panel>

      <Panel title="Documento controlado" icon={<FileCheck2 size={18} />}>
        <form className="form-grid" onSubmit={onDocumentCreate}>
          <label>
            Codigo
            <input
              value={documentForm.code}
              onChange={(event) => setDocumentForm((current) => ({ ...current, code: event.target.value }))}
            />
          </label>
          <label>
            Titulo
            <input
              value={documentForm.title}
              onChange={(event) => setDocumentForm((current) => ({ ...current, title: event.target.value }))}
            />
          </label>
          <label>
            Tipo
            <select
              value={documentForm.document_type}
              onChange={(event) =>
                setDocumentForm((current) => ({
                  ...current,
                  document_type: event.target.value as DocumentForm["document_type"]
                }))
              }
            >
              <option value="procedure">Procedimiento</option>
              <option value="format">Formato</option>
              <option value="method">Metodo de ensayo</option>
              <option value="policy">Politica</option>
            </select>
          </label>
          <label>
            Revision
            <input
              value={documentForm.revision}
              onChange={(event) =>
                setDocumentForm((current) => ({ ...current, revision: event.target.value }))
              }
            />
          </label>
          <label>
            Vigencia
            <input
              type="date"
              value={documentForm.effective_date}
              onChange={(event) =>
                setDocumentForm((current) => ({ ...current, effective_date: event.target.value }))
              }
            />
          </label>
          <label>
            Estado
            <select
              value={documentForm.status}
              onChange={(event) => setDocumentForm((current) => ({ ...current, status: event.target.value }))}
            >
              <option value="draft">Borrador</option>
              <option value="review">En revision</option>
              <option value="active">Activo</option>
            </select>
          </label>
          <label className="wide">
            Requisitos asociados
            <select
              multiple
              value={documentForm.requirements}
              onChange={(event) =>
                setDocumentForm((current) => ({
                  ...current,
                  requirements: Array.from(event.currentTarget.selectedOptions, (option) => option.value)
                }))
              }
            >
              {data.requirements.map((requirement) => (
                <option key={requirement.id} value={requirement.id}>
                  {requirement.clause} - {requirement.title}
                </option>
              ))}
            </select>
          </label>
          <button
            className="primary-button wide"
            disabled={actionBusy || !canManageQuality || !documentForm.code || !documentForm.title}
          >
            Registrar documento
          </button>
        </form>
      </Panel>

      <Panel title="Documentos controlados" icon={<FileCheck2 size={18} />}>
        <div className="quality-list">
          {data.documents.slice(0, 8).map((document) => (
            <article className="quality-item" key={document.id}>
              <div>
                <strong>{document.code}</strong>
                <span>
                  {formatDocumentType(document.document_type)} - Rev. {document.revision} - {document.title}
                </span>
              </div>
              <div>
                <StatusBadge status={document.status} />
                {document.status !== "approved" && (
                  <button
                    className="primary-button small"
                    onClick={() => onDocumentApprove(document)}
                    disabled={actionBusy || !canApprove}
                  >
                    Aprobar
                  </button>
                )}
              </div>
            </article>
          ))}
          {!data.documents.length && <EmptyLine text="Sin documentos registrados" />}
        </div>
      </Panel>

      <Panel title="Auditoria reciente" icon={<ShieldCheck size={18} />}>
        <AuditList entries={data.dashboard?.recent_audit ?? []} />
      </Panel>
    </>
  );
}
