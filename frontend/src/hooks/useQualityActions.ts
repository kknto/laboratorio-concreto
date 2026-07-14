import { useState, type Dispatch, type FormEvent, type SetStateAction } from "react";
import { api, type AuthSession, type DocumentRecord, type NonConformity } from "../api";
import {
  defaultDocumentForm,
  defaultNonConformityForm,
  type DocumentForm,
  type NonConformityForm
} from "../domain/forms";
import { removeEmptyFields, trimPayload } from "../lib/forms";

type QualityActionsOptions = {
  session: AuthSession | null;
  refreshData: () => Promise<void>;
  setError: Dispatch<SetStateAction<string | null>>;
  setNotice: Dispatch<SetStateAction<string | null>>;
  setActionBusy: Dispatch<SetStateAction<boolean>>;
};

export function useQualityActions({
  session,
  refreshData,
  setError,
  setNotice,
  setActionBusy
}: QualityActionsOptions) {
  const [nonConformityForm, setNonConformityForm] =
    useState<NonConformityForm>(defaultNonConformityForm);
  const [editingNonConformityId, setEditingNonConformityId] = useState<number | null>(null);
  const [documentForm, setDocumentForm] = useState<DocumentForm>(defaultDocumentForm);

  async function handleNonConformityCreate(event: FormEvent) {
    event.preventDefault();
    if (!session) {
      setError("Inicia sesion para registrar no conformidades.");
      return;
    }
    if (!nonConformityForm.code.trim() || !nonConformityForm.description.trim()) {
      setError("Captura codigo y descripcion de la no conformidad.");
      return;
    }
    setActionBusy(true);
    setError(null);
    setNotice(null);
    try {
      const payload = removeEmptyFields(trimPayload(nonConformityForm));
      const nonConformity = editingNonConformityId
        ? await api.updateNonConformity(editingNonConformityId, payload, session)
        : await api.createNonConformity(payload, session);
      setNotice(
        editingNonConformityId
          ? `Seguimiento de ${nonConformity.code} actualizado.`
          : `No conformidad ${nonConformity.code} registrada.`
      );
      setNonConformityForm(defaultNonConformityForm);
      setEditingNonConformityId(null);
      await refreshData();
    } catch (error) {
      setError(error instanceof Error ? error.message : "No se pudo guardar la no conformidad.");
    } finally {
      setActionBusy(false);
    }
  }

  function handleNonConformityEdit(item: NonConformity) {
    setEditingNonConformityId(item.id);
    setNonConformityForm({
      code: item.code,
      source: item.source,
      description: item.description,
      root_cause: item.root_cause,
      corrective_action: item.corrective_action,
      due_date: item.due_date ?? "",
      status: item.status
    });
    setNotice(`Editando seguimiento de ${item.code}.`);
    setError(null);
  }

  function cancelNonConformityEdit() {
    setEditingNonConformityId(null);
    setNonConformityForm(defaultNonConformityForm);
    setNotice(null);
  }

  async function handleNonConformityClose(item: NonConformity) {
    if (!session) {
      setError("Inicia sesion para cerrar no conformidades.");
      return;
    }
    if (!item.corrective_action) {
      setError("Captura una accion correctiva antes de cerrar la no conformidad.");
      return;
    }
    setActionBusy(true);
    setError(null);
    setNotice(null);
    try {
      const closed = await api.closeNonConformity(item.id, session);
      setNotice(`No conformidad ${closed.code} cerrada.`);
      await refreshData();
    } catch (error) {
      setError(error instanceof Error ? error.message : "No se pudo cerrar la no conformidad.");
    } finally {
      setActionBusy(false);
    }
  }

  async function handleDocumentCreate(event: FormEvent) {
    event.preventDefault();
    if (!session) {
      setError("Inicia sesion para registrar documentos.");
      return;
    }
    if (!documentForm.code.trim() || !documentForm.title.trim()) {
      setError("Captura codigo y titulo del documento.");
      return;
    }
    setActionBusy(true);
    setError(null);
    setNotice(null);
    try {
      const document = await api.createDocument(
        removeEmptyFields({
          ...trimPayload(documentForm),
          requirements: documentForm.requirements.map(Number)
        }),
        session
      );
      setNotice(`Documento ${document.code} registrado.`);
      setDocumentForm(defaultDocumentForm);
      await refreshData();
    } catch (error) {
      setError(error instanceof Error ? error.message : "No se pudo registrar el documento.");
    } finally {
      setActionBusy(false);
    }
  }

  async function handleDocumentApprove(document: DocumentRecord) {
    if (!session) {
      setError("Inicia sesion para aprobar documentos.");
      return;
    }
    setActionBusy(true);
    setError(null);
    setNotice(null);
    try {
      const approved = await api.approveDocument(document.id, session);
      setNotice(`Documento ${approved.code} aprobado.`);
      await refreshData();
    } catch (error) {
      setError(error instanceof Error ? error.message : "No se pudo aprobar el documento.");
    } finally {
      setActionBusy(false);
    }
  }

  return {
    nonConformityForm,
    setNonConformityForm,
    editingNonConformityId,
    documentForm,
    setDocumentForm,
    handleNonConformityCreate,
    handleNonConformityEdit,
    cancelNonConformityEdit,
    handleNonConformityClose,
    handleDocumentCreate,
    handleDocumentApprove
  };
}
