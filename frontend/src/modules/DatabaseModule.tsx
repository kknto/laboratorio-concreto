import { ClipboardCheck, Database, Plus, ShieldCheck, TestTube2 } from "lucide-react";
import type { Dispatch, FormEvent, SetStateAction } from "react";
import { AuditList } from "../components/AuditList";
import { EmptyLine } from "../components/EmptyLine";
import { Panel } from "../components/Panel";
import { RestrictedNotice } from "../components/RestrictedNotice";
import type {
  ClientForm,
  ProjectForm,
  SampleForm,
  ServiceRequestForm
} from "../domain/forms";
import type { LoadState } from "../domain/loadState";

type DatabaseModuleProps = {
  data: LoadState;
  canManageMasterData: boolean;
  actionBusy: boolean;
  clientForm: ClientForm;
  setClientForm: Dispatch<SetStateAction<ClientForm>>;
  projectForm: ProjectForm;
  setProjectForm: Dispatch<SetStateAction<ProjectForm>>;
  serviceRequestForm: ServiceRequestForm;
  setServiceRequestForm: Dispatch<SetStateAction<ServiceRequestForm>>;
  sampleForm: SampleForm;
  setSampleForm: Dispatch<SetStateAction<SampleForm>>;
  onClientCreate: (event: FormEvent) => void;
  onProjectCreate: (event: FormEvent) => void;
  onServiceRequestCreate: (event: FormEvent) => void;
  onSampleCreate: (event: FormEvent) => void;
};

export function DatabaseModule({
  data,
  canManageMasterData,
  actionBusy,
  clientForm,
  setClientForm,
  projectForm,
  setProjectForm,
  serviceRequestForm,
  setServiceRequestForm,
  sampleForm,
  setSampleForm,
  onClientCreate,
  onProjectCreate,
  onServiceRequestCreate,
  onSampleCreate
}: DatabaseModuleProps) {
  return (
    <>
      <RestrictedNotice
        show={!canManageMasterData}
        text="Consulta habilitada; captura de datos maestros restringida por rol."
      />
      <Panel title="Resumen de datos" icon={<Database size={18} />}>
        <div className="next-steps">
          <article>
            <strong>Solicitudes activas</strong>
            <span>{data.dashboard?.active_requests ?? 0} registros en operacion</span>
          </article>
          <article>
            <strong>Cilindros por retirar</strong>
            <span>{data.dashboard?.cylinders_due ?? 0} registros vencidos o programados</span>
          </article>
          <article>
            <strong>Reportes emitidos</strong>
            <span>{data.reports.filter((report) => report.status === "issued").length} informes controlados</span>
          </article>
        </div>
      </Panel>

      <Panel title="Cliente" icon={<Plus size={18} />}>
        <form className="form-grid" onSubmit={onClientCreate}>
          <label>
            Codigo
            <input
              value={clientForm.code}
              onChange={(event) => setClientForm((current) => ({ ...current, code: event.target.value }))}
            />
          </label>
          <label>
            Nombre
            <input
              value={clientForm.name}
              onChange={(event) => setClientForm((current) => ({ ...current, name: event.target.value }))}
            />
          </label>
          <label>
            Contacto
            <input
              value={clientForm.contact_name}
              onChange={(event) =>
                setClientForm((current) => ({ ...current, contact_name: event.target.value }))
              }
            />
          </label>
          <label>
            Correo
            <input
              value={clientForm.email}
              onChange={(event) => setClientForm((current) => ({ ...current, email: event.target.value }))}
            />
          </label>
          <label className="wide">
            Telefono
            <input
              value={clientForm.phone}
              onChange={(event) => setClientForm((current) => ({ ...current, phone: event.target.value }))}
            />
          </label>
          <button
            className="primary-button wide"
            disabled={actionBusy || !canManageMasterData || !clientForm.code || !clientForm.name}
          >
            Registrar cliente
          </button>
        </form>
      </Panel>

      <Panel title="Obra" icon={<Plus size={18} />}>
        <form className="form-grid" onSubmit={onProjectCreate}>
          <label className="wide">
            Cliente
            <select
              value={projectForm.client}
              onChange={(event) => setProjectForm((current) => ({ ...current, client: event.target.value }))}
            >
              <option value="">Seleccionar cliente</option>
              {data.clients.map((client) => (
                <option key={client.id} value={client.id}>
                  {client.code} - {client.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Codigo
            <input
              value={projectForm.code}
              onChange={(event) => setProjectForm((current) => ({ ...current, code: event.target.value }))}
            />
          </label>
          <label>
            Nombre
            <input
              value={projectForm.name}
              onChange={(event) => setProjectForm((current) => ({ ...current, name: event.target.value }))}
            />
          </label>
          <label>
            Ubicacion
            <input
              value={projectForm.location}
              onChange={(event) => setProjectForm((current) => ({ ...current, location: event.target.value }))}
            />
          </label>
          <label>
            Contrato
            <input
              value={projectForm.contract_number}
              onChange={(event) =>
                setProjectForm((current) => ({ ...current, contract_number: event.target.value }))
              }
            />
          </label>
          <button
            className="primary-button wide"
            disabled={
              actionBusy ||
              !canManageMasterData ||
              !projectForm.client ||
              !projectForm.code ||
              !projectForm.name
            }
          >
            Registrar obra
          </button>
        </form>
      </Panel>

      <Panel title="Solicitud de servicio" icon={<ClipboardCheck size={18} />}>
        <form className="form-grid" onSubmit={onServiceRequestCreate}>
          <label className="wide">
            Obra
            <select
              value={serviceRequestForm.project}
              onChange={(event) =>
                setServiceRequestForm((current) => ({ ...current, project: event.target.value }))
              }
            >
              <option value="">Seleccionar obra</option>
              {data.projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.code} - {project.client_name} - {project.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Codigo
            <input
              value={serviceRequestForm.code}
              onChange={(event) =>
                setServiceRequestForm((current) => ({ ...current, code: event.target.value }))
              }
            />
          </label>
          <label>
            Solicitante
            <input
              value={serviceRequestForm.requested_by}
              onChange={(event) =>
                setServiceRequestForm((current) => ({ ...current, requested_by: event.target.value }))
              }
            />
          </label>
          <label className="wide">
            Servicio
            <input
              value={serviceRequestForm.service_description}
              onChange={(event) =>
                setServiceRequestForm((current) => ({
                  ...current,
                  service_description: event.target.value
                }))
              }
            />
          </label>
          <button
            className="primary-button wide"
            disabled={
              actionBusy ||
              !canManageMasterData ||
              !serviceRequestForm.project ||
              !serviceRequestForm.code ||
              !serviceRequestForm.requested_by
            }
          >
            Registrar solicitud
          </button>
        </form>
      </Panel>

      <Panel title="Muestra" icon={<TestTube2 size={18} />}>
        <form className="form-grid" onSubmit={onSampleCreate}>
          <label className="wide">
            Solicitud
            <select
              value={sampleForm.service_request}
              onChange={(event) =>
                setSampleForm((current) => ({ ...current, service_request: event.target.value }))
              }
            >
              <option value="">Seleccionar solicitud</option>
              {data.serviceRequests.map((request) => (
                <option key={request.id} value={request.id}>
                  {request.code} - {request.client_name} - {request.project_name}
                </option>
              ))}
            </select>
          </label>
          <label className="wide">
            Hoja de campo
            <select
              value={sampleForm.field_sheet}
              onChange={(event) =>
                setSampleForm((current) => ({ ...current, field_sheet: event.target.value }))
              }
            >
              <option value="">Sin hoja vinculada</option>
              {data.fieldSheets.map((sheet) => (
                <option key={sheet.id} value={sheet.id}>
                  {sheet.code} - {sheet.service_request_code}
                </option>
              ))}
            </select>
          </label>
          <label>
            Codigo
            <input
              value={sampleForm.code}
              onChange={(event) => setSampleForm((current) => ({ ...current, code: event.target.value }))}
            />
          </label>
          <label>
            Fecha colado
            <input
              type="datetime-local"
              value={sampleForm.cast_at}
              onChange={(event) => setSampleForm((current) => ({ ...current, cast_at: event.target.value }))}
            />
          </label>
          <label>
            Mezcla
            <input
              value={sampleForm.concrete_mix}
              onChange={(event) =>
                setSampleForm((current) => ({ ...current, concrete_mix: event.target.value }))
              }
            />
          </label>
          <label>
            Custodia
            <input
              value={sampleForm.custody_notes}
              onChange={(event) =>
                setSampleForm((current) => ({ ...current, custody_notes: event.target.value }))
              }
            />
          </label>
          <button
            className="primary-button wide"
            disabled={
              actionBusy ||
              !canManageMasterData ||
              !sampleForm.service_request ||
              !sampleForm.code ||
              !sampleForm.cast_at
            }
          >
            Registrar muestra
          </button>
        </form>
      </Panel>

      <Panel title="Registros recientes" icon={<Database size={18} />}>
        <div className="next-steps">
          {data.serviceRequests.slice(0, 4).map((request) => (
            <article key={request.id}>
              <strong>{request.code}</strong>
              <span>
                {request.client_name} - {request.project_name} - {request.requested_by}
              </span>
            </article>
          ))}
          {data.samples.slice(0, 4).map((sample) => (
            <article key={sample.id}>
              <strong>{sample.code}</strong>
              <span>
                {sample.service_request_code} - {sample.concrete_mix || "sin mezcla"}
              </span>
            </article>
          ))}
          {!data.serviceRequests.length && !data.samples.length && <EmptyLine text="Sin registros operativos" />}
        </div>
      </Panel>

      <Panel title="Auditoria reciente" icon={<ShieldCheck size={18} />}>
        <AuditList entries={data.dashboard?.recent_audit ?? []} />
      </Panel>
    </>
  );
}
