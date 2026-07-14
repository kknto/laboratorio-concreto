import { useEffect, useState, type Dispatch, type FormEvent, type SetStateAction } from "react";
import { api, type AuthSession } from "../api";
import {
  defaultClientForm,
  defaultFieldSheetForm,
  defaultProjectForm,
  defaultSampleForm,
  defaultServiceRequestForm,
  type ClientForm,
  type FieldSheetForm,
  type ProjectForm,
  type SampleForm,
  type ServiceRequestForm
} from "../domain/forms";
import type { LoadState } from "../domain/loadState";
import { removeEmptyFields, trimPayload } from "../lib/forms";

type MasterDataActionsOptions = {
  session: AuthSession | null;
  data: LoadState;
  refreshData: () => Promise<void>;
  selectBatchSample: (sampleId: number) => void;
  setError: Dispatch<SetStateAction<string | null>>;
  setNotice: Dispatch<SetStateAction<string | null>>;
  setActionBusy: Dispatch<SetStateAction<boolean>>;
};

export function useMasterDataActions({
  session,
  data,
  refreshData,
  selectBatchSample,
  setError,
  setNotice,
  setActionBusy
}: MasterDataActionsOptions) {
  const [clientForm, setClientForm] = useState<ClientForm>(defaultClientForm);
  const [projectForm, setProjectForm] = useState<ProjectForm>(defaultProjectForm);
  const [serviceRequestForm, setServiceRequestForm] = useState<ServiceRequestForm>(defaultServiceRequestForm);
  const [fieldSheetForm, setFieldSheetForm] = useState<FieldSheetForm>(defaultFieldSheetForm);
  const [sampleForm, setSampleForm] = useState<SampleForm>(defaultSampleForm);

  useEffect(() => {
    setProjectForm((current) => ({ ...current, client: current.client || String(data.clients[0]?.id ?? "") }));
    setServiceRequestForm((current) => ({
      ...current,
      project: current.project || String(data.projects[0]?.id ?? "")
    }));
    setFieldSheetForm((current) => ({
      ...current,
      service_request: current.service_request || String(data.serviceRequests[0]?.id ?? "")
    }));
    setSampleForm((current) => ({
      ...current,
      service_request: current.service_request || String(data.serviceRequests[0]?.id ?? ""),
      field_sheet: current.field_sheet || String(data.fieldSheets[0]?.id ?? "")
    }));
  }, [data.clients, data.fieldSheets, data.projects, data.serviceRequests]);

  async function handleClientCreate(event: FormEvent) {
    event.preventDefault();
    if (!session) {
      setError("Inicia sesion para registrar clientes.");
      return;
    }
    if (!clientForm.code.trim() || !clientForm.name.trim()) {
      setError("Captura codigo y nombre del cliente.");
      return;
    }
    setActionBusy(true);
    setError(null);
    setNotice(null);
    try {
      const client = await api.createClient(trimPayload(clientForm), session);
      setNotice(`Cliente ${client.code} registrado.`);
      setProjectForm((current) => ({ ...current, client: String(client.id) }));
      setClientForm(defaultClientForm);
      await refreshData();
    } catch (error) {
      setError(error instanceof Error ? error.message : "No se pudo registrar el cliente.");
    } finally {
      setActionBusy(false);
    }
  }

  async function handleProjectCreate(event: FormEvent) {
    event.preventDefault();
    if (!session) {
      setError("Inicia sesion para registrar obras.");
      return;
    }
    if (!projectForm.client || !projectForm.code.trim() || !projectForm.name.trim()) {
      setError("Selecciona cliente y captura codigo/nombre de obra.");
      return;
    }
    setActionBusy(true);
    setError(null);
    setNotice(null);
    try {
      const project = await api.createProject(
        {
          ...trimPayload(projectForm),
          client: Number(projectForm.client)
        },
        session
      );
      setNotice(`Obra ${project.code} registrada.`);
      setServiceRequestForm((current) => ({ ...current, project: String(project.id) }));
      setProjectForm((current) => ({ ...defaultProjectForm, client: current.client }));
      await refreshData();
    } catch (error) {
      setError(error instanceof Error ? error.message : "No se pudo registrar la obra.");
    } finally {
      setActionBusy(false);
    }
  }

  async function handleServiceRequestCreate(event: FormEvent) {
    event.preventDefault();
    if (!session) {
      setError("Inicia sesion para registrar solicitudes.");
      return;
    }
    if (!serviceRequestForm.project || !serviceRequestForm.code.trim() || !serviceRequestForm.requested_by.trim()) {
      setError("Selecciona obra y captura codigo/responsable de solicitud.");
      return;
    }
    setActionBusy(true);
    setError(null);
    setNotice(null);
    try {
      const serviceRequest = await api.createServiceRequest(
        {
          ...trimPayload(serviceRequestForm),
          project: Number(serviceRequestForm.project)
        },
        session
      );
      setNotice(`Solicitud ${serviceRequest.code} registrada.`);
      setFieldSheetForm((current) => ({ ...current, service_request: String(serviceRequest.id) }));
      setSampleForm((current) => ({ ...current, service_request: String(serviceRequest.id) }));
      setServiceRequestForm((current) => ({ ...defaultServiceRequestForm, project: current.project }));
      await refreshData();
    } catch (error) {
      setError(error instanceof Error ? error.message : "No se pudo registrar la solicitud.");
    } finally {
      setActionBusy(false);
    }
  }

  async function handleFieldSheetCreate(event: FormEvent) {
    event.preventDefault();
    if (!session) {
      setError("Inicia sesion para registrar hojas de campo.");
      return;
    }
    if (
      !fieldSheetForm.service_request ||
      !fieldSheetForm.code.trim() ||
      !fieldSheetForm.sampled_at ||
      !fieldSheetForm.sampler.trim() ||
      !fieldSheetForm.concrete_element.trim()
    ) {
      setError("Completa solicitud, codigo, fecha, muestreador y elemento colado.");
      return;
    }
    setActionBusy(true);
    setError(null);
    setNotice(null);
    try {
      const fieldSheet = await api.createFieldSheet(
        removeEmptyFields({
          ...trimPayload(fieldSheetForm),
          service_request: Number(fieldSheetForm.service_request)
        }),
        session
      );
      setNotice(`Hoja de campo ${fieldSheet.code} registrada.`);
      setSampleForm((current) => ({ ...current, field_sheet: String(fieldSheet.id) }));
      setFieldSheetForm((current) => ({ ...defaultFieldSheetForm, service_request: current.service_request }));
      await refreshData();
    } catch (error) {
      setError(error instanceof Error ? error.message : "No se pudo registrar la hoja de campo.");
    } finally {
      setActionBusy(false);
    }
  }

  async function handleSampleCreate(event: FormEvent) {
    event.preventDefault();
    if (!session) {
      setError("Inicia sesion para registrar muestras.");
      return;
    }
    if (!sampleForm.service_request || !sampleForm.code.trim() || !sampleForm.cast_at) {
      setError("Selecciona solicitud y captura codigo/fecha de colado.");
      return;
    }
    setActionBusy(true);
    setError(null);
    setNotice(null);
    try {
      const sample = await api.createSample(
        removeEmptyFields({
          ...trimPayload(sampleForm),
          service_request: Number(sampleForm.service_request),
          field_sheet: sampleForm.field_sheet ? Number(sampleForm.field_sheet) : null
        }),
        session
      );
      setNotice(`Muestra ${sample.code} registrada. Ya puedes generar cilindros.`);
      selectBatchSample(sample.id);
      setSampleForm((current) => ({
        ...defaultSampleForm,
        service_request: current.service_request,
        field_sheet: current.field_sheet
      }));
      await refreshData();
    } catch (error) {
      setError(error instanceof Error ? error.message : "No se pudo registrar la muestra.");
    } finally {
      setActionBusy(false);
    }
  }

  return {
    clientForm,
    setClientForm,
    projectForm,
    setProjectForm,
    serviceRequestForm,
    setServiceRequestForm,
    fieldSheetForm,
    setFieldSheetForm,
    sampleForm,
    setSampleForm,
    handleClientCreate,
    handleProjectCreate,
    handleServiceRequestCreate,
    handleFieldSheetCreate,
    handleSampleCreate
  };
}
