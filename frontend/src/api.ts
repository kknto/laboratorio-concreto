const API_BASE = import.meta.env.VITE_API_BASE_URL ?? "";

export type Credentials = {
  username: string;
  password: string;
};

export type AuthSession = {
  token: string;
  username: string;
  groups: string[];
  is_superuser: boolean;
};

export type AuditEntry = {
  id: number;
  actor_name: string | null;
  action: string;
  object_type: string;
  object_id: string;
  summary: string;
  created_at: string;
};

export type Dashboard = {
  clients: number;
  active_requests: number;
  cylinders_due: number;
  cylinders_waiting_test: number;
  tests_pending_review: number;
  reports_issued: number;
  inventory_alerts: number;
  equipment_without_valid_calibration: number;
  nonconformities_open: number;
  cylinders_by_state: Record<string, number>;
  recent_audit: AuditEntry[];
};

export type Sample = {
  id: number;
  code: string;
  service_request: number;
  field_sheet: number | null;
  service_request_code: string;
  cast_at: string;
  concrete_mix: string;
};

export type Client = {
  id: number;
  code: string;
  name: string;
  contact_name: string;
  email: string;
  phone: string;
};

export type Project = {
  id: number;
  code: string;
  client: number;
  client_name: string;
  name: string;
  location: string;
  contract_number: string;
};

export type ServiceRequest = {
  id: number;
  code: string;
  project: number;
  project_name: string;
  client_name: string;
  requested_by: string;
  service_description: string;
};

export type FieldSheet = {
  id: number;
  local_uuid: string;
  code: string;
  folio: string | null;
  service_request: number;
  supersedes: number | null;
  service_request_code: string;
  project_name: string;
  client_name: string;
  workflow_status: "draft" | "submitted" | "reviewed" | "approved";
  is_locked: boolean;
  sampled_at: string;
  sampler: string;
  concrete_element: string;
  slump_cm: string | null;
  temperature_c: string | null;
  location: string;
  origin: string;
  specified_strength_kg_cm2: string | null;
  concrete_type: string;
  concrete_supplier: string;
  max_aggregate_mm: string | null;
  cement: string;
  resident_name: string;
  format_code: string;
  format_revision: string;
  format_effective_date: string | null;
  methods: string[];
  accreditation_reference: string;
  general_observations: string;
  source_device: string;
  return_reason: string;
  pdf: string;
  content_hash: string;
  field_samples: FieldSample[];
  equipment_usages: FieldEquipmentUsage[];
  signatures: FieldSheetSignature[];
};

export type FieldSpecimen = {
  id?: number;
  sequence: number;
  specimen_identifier: string;
  mold_type: "cylinder_15x30" | "cylinder_10x20" | "beam_50x15x15";
  mold_identifier: string;
  age_days: number;
  scheduled_test_date: string;
  date_override_reason: string;
};

export type FieldSample = {
  id?: number;
  sequence: number;
  sample_number: string;
  sample_identifier: string;
  delivery_note: string;
  truck: string;
  volume_m3: string | null;
  specified_strength_kg_cm2: string | null;
  plant_departure_at: string | null;
  site_arrival_at: string | null;
  discharge_start_at: string | null;
  discharge_end_at: string | null;
  sample_prepared_at: string | null;
  obtained_slump_1_cm: string | null;
  obtained_slump_2_cm: string | null;
  concrete_temperature_c: string | null;
  air_content_percent: string | null;
  location: string;
  observations: string;
  collection_status: string;
  specimens: FieldSpecimen[];
};

export type FieldEquipmentUsage = {
  id?: number;
  equipment: number | null;
  equipment_name: string;
  equipment_identifier: string;
  used: boolean;
  verification_notes: string;
  calibration_valid?: boolean;
};

export type FieldSheetSignature = {
  id?: number;
  signature_type: "performed" | "reviewed" | "authorized" | "resident";
  signer_name: string;
  signed_at?: string;
  signature_hash?: string;
  signature_data: string;
  device_info: string;
};

export type Cylinder = {
  id: number;
  code: string;
  sample: number;
  label_code: string;
  sample_code: string;
  service_request_code: string;
  project_name: string;
  client_name: string;
  pool_location: string;
  state: string;
  state_display: string;
  target_age_days: number;
  target_test_date: string;
  due_at: string;
  age_days: number;
};

export type Report = {
  id: number;
  folio: string;
  status: string;
  service_request_code: string;
  test_code: string;
  cylinder_label: string;
  project_name: string;
  client_name: string;
  replaces_folio: string;
  strength_mpa: string;
  pdf: string;
};

export type CompressionTest = {
  id: number;
  code: string;
  cylinder: number;
  cylinder_code: string;
  cylinder_label: string;
  service_request: number;
  service_request_code: string;
  project_name: string;
  client_name: string;
  equipment: number;
  equipment_name: string;
  max_load_kn: string;
  fracture_type: string;
  strength_mpa: string;
  status: string;
};

export type Equipment = {
  id: number;
  code: string;
  name: string;
  equipment_type: string;
  calibration_valid_today: boolean;
  blocked: boolean;
};

export type FieldEquipmentReadiness = {
  total: number;
  ready: number;
  pending: number;
  items: Array<{
    id: number;
    code: string;
    name: string;
    equipment_type: string;
    serial_number: string;
    blocked: boolean;
    calibration_valid: boolean;
    ready: boolean;
    reasons: string[];
  }>;
};

export type Calibration = {
  id: number;
  code: string;
  equipment: number;
  equipment_name: string;
  provider: string;
  certificate_number: string;
  valid_from: string;
  valid_until: string;
};

export type InventoryItem = {
  id: number;
  code: string;
  name: string;
  category: string;
  current_quantity: string;
  minimum_quantity: string;
  unit: string;
  below_minimum: boolean;
};

export type InventoryItemPayload = {
  code: string;
  name: string;
  category: string;
  unit: string;
  minimum_quantity: string;
  supplier: string;
  lot_number: string;
};

export type InventoryMovementPayload = {
  code: string;
  item: number;
  movement_type: "in" | "out" | "adjustment";
  quantity: string;
  reason: string;
};

export type NonConformity = {
  id: number;
  code: string;
  status: string;
  source: "complaint" | "internal_audit" | "work" | "corrective_action";
  description: string;
  root_cause: string;
  corrective_action: string;
  due_date: string | null;
  closed_at: string | null;
  owner: number | null;
  owner_name: string | null;
};

export type NonConformityPayload = {
  code: string;
  source: "complaint" | "internal_audit" | "work" | "corrective_action";
  description: string;
  root_cause: string;
  corrective_action: string;
  due_date?: string;
  status: string;
};

export type Requirement = {
  id: number;
  code: string;
  clause: string;
  title: string;
  source: string;
  evidence_hint: string;
};

export type DocumentRecord = {
  id: number;
  code: string;
  status: string;
  title: string;
  document_type: "procedure" | "format" | "method" | "policy";
  revision: string;
  effective_date: string | null;
  approved_at: string | null;
  requirements: number[];
};

export type DocumentPayload = {
  code: string;
  title: string;
  document_type: "procedure" | "format" | "method" | "policy";
  revision: string;
  effective_date?: string;
  requirements: number[];
  status: string;
};

export type AuditPackage = {
  generated_at: string;
  counts: {
    issued_reports: number;
    equipment_without_valid_calibration: number;
    inventory_below_minimum: number;
    open_nonconformities: number;
    approved_documents: number;
  };
  issued_reports: Report[];
  equipment_without_valid_calibration: Equipment[];
  inventory_below_minimum: InventoryItem[];
  open_nonconformities: NonConformity[];
  approved_documents: DocumentRecord[];
  recent_audit: AuditEntry[];
};

export type CylinderBatchPayload = {
  sample: number;
  count: number;
  start_number: number;
  target_age_days: number;
  pool_location_prefix: string;
  pool_start_position: number;
  diameter_mm: string;
  height_mm: string;
};

export type CompressionTestPayload = {
  cylinder: number;
  equipment: number;
  max_load_kn: string;
  fracture_type: string;
};

export type ClientPayload = {
  code: string;
  name: string;
  contact_name: string;
  email: string;
  phone: string;
};

export type ProjectPayload = {
  code: string;
  client: number;
  name: string;
  location: string;
  contract_number: string;
};

export type ServiceRequestPayload = {
  code: string;
  project: number;
  requested_by: string;
  service_description: string;
};

export type FieldSheetPayload = {
  local_uuid?: string;
  version?: number;
  code: string;
  service_request: number;
  sampled_at: string;
  sampler: string;
  concrete_element: string;
  slump_cm?: string;
  temperature_c?: string;
  location?: string;
  origin?: string;
  specified_strength_kg_cm2?: string;
  concrete_type?: string;
  concrete_supplier?: string;
  max_aggregate_mm?: string;
  cement?: string;
  resident_name?: string;
  general_observations?: string;
  source_device?: string;
  format_code?: string;
  format_revision?: string;
  format_effective_date?: string;
  accreditation_reference?: string;
  methods?: string[];
  field_samples?: Omit<FieldSample, "id">[];
  equipment_usages?: Omit<FieldEquipmentUsage, "id" | "calibration_valid">[];
  signatures?: Omit<FieldSheetSignature, "id" | "signed_at" | "signature_hash">[];
};

export type SamplePayload = {
  code: string;
  service_request: number;
  field_sheet?: number | null;
  cast_at: string;
  concrete_mix: string;
  custody_notes: string;
};

export type EquipmentPayload = {
  code: string;
  name: string;
  equipment_type: string;
  serial_number: string;
  location: string;
  blocked: boolean;
};

export type CalibrationPayload = {
  code: string;
  equipment: number;
  provider: string;
  certificate_number: string;
  valid_from: string;
  valid_until: string;
};

function authHeaders(session?: AuthSession | null): HeadersInit {
  if (!session) {
    return {};
  }
  return {
    Authorization: `Token ${session.token}`
  };
}

async function parseResponse<T>(response: Response, path: string): Promise<T> {
  if (!response.ok) {
    let detail = `Error ${response.status} en ${path}`;
    try {
      const data = await response.json();
      detail = typeof data.detail === "string" ? data.detail : JSON.stringify(data);
    } catch {
      detail = `${detail}: ${response.statusText}`;
    }
    throw new Error(detail);
  }
  return response.json();
}

async function getJson<T>(path: string, session?: AuthSession | null): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: authHeaders(session)
  });
  return parseResponse<T>(response, path);
}

async function postJson<T>(path: string, body: unknown, session?: AuthSession | null): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(session)
    },
    body: JSON.stringify(body)
  });
  return parseResponse<T>(response, path);
}

async function patchJson<T>(path: string, body: unknown, session?: AuthSession | null): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      ...authHeaders(session)
    },
    body: JSON.stringify(body)
  });
  return parseResponse<T>(response, path);
}

function unwrapList<T>(data: { results?: T[] } | T[]): T[] {
  return Array.isArray(data) ? data : data.results ?? [];
}

export const api = {
  login: (credentials: Credentials) => postJson<AuthSession>("/api/auth/login/", credentials),
  logout: (session: AuthSession) => postJson<{ detail: string }>("/api/auth/logout/", {}, session),
  dashboard: (session: AuthSession) => getJson<Dashboard>("/api/dashboard/", session),
  auditPackage: (session: AuthSession) => getJson<AuditPackage>("/api/audit-package/", session),
  dueCylinders: (session: AuthSession) => getJson<Cylinder[]>("/api/cylinders/due-for-withdrawal/", session),
  cylinders: (session: AuthSession) => getJson<{ results?: Cylinder[] } | Cylinder[]>("/api/cylinders/", session).then(unwrapList),
  awaitingTestCylinders: (session: AuthSession) => getJson<Cylinder[]>("/api/cylinders/awaiting-test/", session),
  compressionTests: (session: AuthSession) =>
    getJson<{ results?: CompressionTest[] } | CompressionTest[]>("/api/compression-tests/", session).then(unwrapList),
  pendingReviewTests: (session: AuthSession) => getJson<CompressionTest[]>("/api/compression-tests/pending-review/", session),
  clients: (session: AuthSession) => getJson<{ results?: Client[] } | Client[]>("/api/clients/", session).then(unwrapList),
  projects: (session: AuthSession) => getJson<{ results?: Project[] } | Project[]>("/api/projects/", session).then(unwrapList),
  serviceRequests: (session: AuthSession) =>
    getJson<{ results?: ServiceRequest[] } | ServiceRequest[]>("/api/service-requests/", session).then(unwrapList),
  fieldSheets: (session: AuthSession) =>
    getJson<{ results?: FieldSheet[] } | FieldSheet[]>("/api/field-sheets/", session).then(unwrapList),
  samples: (session: AuthSession) => getJson<{ results?: Sample[] } | Sample[]>("/api/samples/", session).then(unwrapList),
  reports: (session: AuthSession) => getJson<{ results?: Report[] } | Report[]>("/api/reports/", session).then(unwrapList),
  equipment: (session: AuthSession) =>
    getJson<{ results?: Equipment[] } | Equipment[]>("/api/equipment/", session).then(unwrapList),
  fieldEquipmentReadiness: (session: AuthSession) =>
    getJson<FieldEquipmentReadiness>("/api/equipment/field-readiness/", session),
  calibrations: (session: AuthSession) =>
    getJson<{ results?: Calibration[] } | Calibration[]>("/api/calibrations/", session).then(unwrapList),
  inventory: (session: AuthSession) =>
    getJson<{ results?: InventoryItem[] } | InventoryItem[]>("/api/inventory/", session).then(unwrapList),
  nonConformities: (session: AuthSession) =>
    getJson<{ results?: NonConformity[] } | NonConformity[]>("/api/nonconformities/", session).then(unwrapList),
  requirements: (session: AuthSession) =>
    getJson<{ results?: Requirement[] } | Requirement[]>("/api/requirements/", session).then(unwrapList),
  documents: (session: AuthSession) =>
    getJson<{ results?: DocumentRecord[] } | DocumentRecord[]>("/api/documents/", session).then(unwrapList),
  createInventoryItem: (payload: InventoryItemPayload, session: AuthSession) =>
    postJson<InventoryItem>("/api/inventory/", payload, session),
  createInventoryMovement: (payload: InventoryMovementPayload, session: AuthSession) =>
    postJson("/api/inventory-movements/", payload, session),
  createNonConformity: (payload: NonConformityPayload, session: AuthSession) =>
    postJson<NonConformity>("/api/nonconformities/", payload, session),
  updateNonConformity: (id: number, payload: Partial<NonConformityPayload>, session: AuthSession) =>
    patchJson<NonConformity>(`/api/nonconformities/${id}/`, payload, session),
  closeNonConformity: (id: number, session: AuthSession) =>
    postJson<NonConformity>(`/api/nonconformities/${id}/close/`, {}, session),
  createDocument: (payload: DocumentPayload, session: AuthSession) => postJson<DocumentRecord>("/api/documents/", payload, session),
  approveDocument: (document: number, session: AuthSession) => postJson<DocumentRecord>(`/api/documents/${document}/approve/`, {}, session),
  createClient: (payload: ClientPayload, session: AuthSession) => postJson<Client>("/api/clients/", payload, session),
  createProject: (payload: ProjectPayload, session: AuthSession) => postJson<Project>("/api/projects/", payload, session),
  createServiceRequest: (payload: ServiceRequestPayload, session: AuthSession) =>
    postJson<ServiceRequest>("/api/service-requests/", payload, session),
  createFieldSheet: (payload: FieldSheetPayload, session: AuthSession) =>
    postJson<FieldSheet>("/api/field-sheets/", payload, session),
  syncFieldSheet: (payload: FieldSheetPayload, session: AuthSession) =>
    postJson<FieldSheet>("/api/field-sheets/sync/", payload, session),
  updateFieldSheet: (id: number, payload: Partial<FieldSheetPayload>, session: AuthSession) =>
    patchJson<FieldSheet>(`/api/field-sheets/${id}/`, payload, session),
  submitFieldSheet: (id: number, password: string, session: AuthSession) =>
    postJson<FieldSheet>(`/api/field-sheets/${id}/submit/`, { password }, session),
  reviewFieldSheet: (id: number, password: string, session: AuthSession) =>
    postJson<FieldSheet>(`/api/field-sheets/${id}/review/`, { password }, session),
  returnFieldSheet: (id: number, reason: string, session: AuthSession) =>
    postJson<FieldSheet>(`/api/field-sheets/${id}/return/`, { reason }, session),
  approveFieldSheet: (id: number, password: string, session: AuthSession) =>
    postJson<FieldSheet>(`/api/field-sheets/${id}/approve/`, { password }, session),
  signFieldSheetResident: (
    id: number,
    payload: { signer_name: string; signature_data: string; device_info: string },
    session: AuthSession
  ) => postJson<FieldSheetSignature>(`/api/field-sheets/${id}/resident-signature/`, payload, session),
  generateFieldSheetPdf: (id: number, session: AuthSession) =>
    getJson<FieldSheet>(`/api/field-sheets/${id}/pdf/`, session),
  reviseFieldSheet: (id: number, session: AuthSession) =>
    postJson<FieldSheet>(`/api/field-sheets/${id}/revise/`, {}, session),
  fieldSheetHistory: (id: number, session: AuthSession) =>
    getJson<FieldSheet[]>(`/api/field-sheets/${id}/history/`, session),
  createSample: (payload: SamplePayload, session: AuthSession) => postJson<Sample>("/api/samples/", payload, session),
  createEquipment: (payload: EquipmentPayload, session: AuthSession) => postJson<Equipment>("/api/equipment/", payload, session),
  createCalibration: (payload: CalibrationPayload, session: AuthSession) =>
    postJson<Calibration>("/api/calibrations/", payload, session),
  batchCreateCylinders: (payload: CylinderBatchPayload, session: AuthSession) =>
    postJson<Cylinder[]>("/api/cylinders/batch-create/", payload, session),
  withdrawCylinder: (id: number, notes: string, session: AuthSession) =>
    postJson<Cylinder>(`/api/cylinders/${id}/withdraw/`, { notes }, session),
  discardCylinder: (id: number, reason: string, session: AuthSession) =>
    postJson<Cylinder>(`/api/cylinders/${id}/discard/`, { reason }, session),
  recordCompressionTest: (payload: CompressionTestPayload, session: AuthSession) =>
    postJson<CompressionTest>("/api/compression-tests/record/", payload, session),
  createAndIssueReport: (compressionTest: number, session: AuthSession) =>
    postJson<Report>("/api/reports/create-and-issue/", { compression_test: compressionTest }, session),
  cancelAndReplaceReport: (report: number, reason: string, session: AuthSession) =>
    postJson<Report>(`/api/reports/${report}/cancel-and-replace/`, { reason }, session)
};
