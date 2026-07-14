const STATUS_LABELS: Record<string, string> = {
  draft: "Borrador",
  active: "Activo",
  review: "En revisión",
  approved: "Aprobado",
  issued: "Emitido",
  canceled: "Cancelado",
  closed: "Cerrado",
  curing: "En curado",
  ready: "Listo para retiro",
  withdrawn: "Retirado",
  awaiting_test: "En espera de ruptura",
  tested: "Ensayado",
  discarded: "Descartado",
  pending: "Pendiente",
  valid: "Vigente",
  expired: "Vencida",
  minimo: "Mínimo",
  "en revision": "En revisión",
  "auditoria interna": "Auditoría interna",
  "accion correctiva": "Acción correctiva"
};

const AUDIT_ACTION_LABELS: Record<string, string> = {
  create: "Creación",
  update: "Actualización",
  delete: "Eliminación",
  issue: "Emisión",
  approve: "Aprobación",
  cancel: "Cancelación",
  withdraw: "Retiro",
  discard: "Descarte"
};

const OBJECT_TYPE_LABELS: Record<string, string> = {
  AuditLog: "Bitácora de auditoría",
  RequirementCatalog: "Requisito",
  Document: "Documento",
  Client: "Cliente",
  Project: "Obra",
  ServiceRequest: "Solicitud de servicio",
  FieldSheet: "Hoja de campo",
  Sample: "Muestra",
  ConcreteCylinder: "Cilindro",
  Equipment: "Equipo",
  Calibration: "Calibración",
  CompressionTest: "Ensayo de compresión",
  InventoryItem: "Artículo de inventario",
  InventoryMovement: "Movimiento de inventario",
  Report: "Informe",
  NonConformity: "No conformidad"
};

const FEMININE_OBJECT_TYPES = new Set([
  "AuditLog",
  "Calibration",
  "FieldSheet",
  "NonConformity",
  "Project",
  "Sample",
  "ServiceRequest"
]);

export function translateStatus(status: string) {
  const key = status.trim().toLowerCase();
  return STATUS_LABELS[key] ?? status;
}

export function translateAuditAction(action: string) {
  return AUDIT_ACTION_LABELS[action] ?? action;
}

export function translateObjectType(objectType: string) {
  return OBJECT_TYPE_LABELS[objectType] ?? objectType;
}

export function translateAuditSummary(summary: string) {
  for (const [objectType, label] of Object.entries(OBJECT_TYPE_LABELS)) {
    const feminine = FEMININE_OBJECT_TYPES.has(objectType);
    const exactLabels: Record<string, string> = {
      [`${objectType} creado`]: `${label} ${feminine ? "creada" : "creado"}`,
      [`${objectType} actualizado`]: `${label} ${feminine ? "actualizada" : "actualizado"}`,
      [`${objectType} eliminado`]: `${label} ${feminine ? "eliminada" : "eliminado"}`
    };
    if (exactLabels[summary]) {
      return exactLabels[summary];
    }
    if (summary.includes(objectType)) {
      return summary.split(objectType).join(label);
    }
  }
  return summary;
}
