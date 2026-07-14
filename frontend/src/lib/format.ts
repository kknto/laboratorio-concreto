import type { DocumentRecord, NonConformity } from "../api";

export function formatDate(value: string | null | undefined) {
  if (!value) {
    return "Sin fecha";
  }
  return new Date(`${value}T00:00:00`).toLocaleDateString("es-MX", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  });
}

export function formatDateTime(value: string | null | undefined) {
  if (!value) {
    return "Sin fecha";
  }
  return new Date(value).toLocaleString("es-MX", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

export function formatSource(source: NonConformity["source"]) {
  const labels: Record<NonConformity["source"], string> = {
    complaint: "Queja",
    internal_audit: "Auditoria interna",
    work: "Trabajo no conforme",
    corrective_action: "Accion correctiva"
  };
  return labels[source] ?? source;
}

export function formatDocumentType(type: DocumentRecord["document_type"]) {
  const labels: Record<DocumentRecord["document_type"], string> = {
    procedure: "Procedimiento",
    format: "Formato",
    method: "Metodo",
    policy: "Politica"
  };
  return labels[type] ?? type;
}
