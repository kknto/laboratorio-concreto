import type {
  CalibrationPayload,
  ClientPayload,
  DocumentPayload,
  EquipmentPayload,
  FieldSheetPayload,
  InventoryItemPayload,
  NonConformityPayload,
  ProjectPayload,
  SamplePayload,
  ServiceRequestPayload
} from "../api";

export type BatchForm = {
  sample: string;
  count: string;
  start_number: string;
  target_age_days: string;
  pool_location_prefix: string;
  pool_start_position: string;
  diameter_mm: string;
  height_mm: string;
};

export type InventoryMovementForm = {
  item: string;
  movement_type: "in" | "out" | "adjustment";
  quantity: string;
  reason: string;
};

export type CompressionTestForm = {
  equipment: string;
  max_load_kn: string;
  fracture_type: string;
};

export type InventoryItemForm = InventoryItemPayload;
export type NonConformityForm = NonConformityPayload;
export type DocumentForm = Omit<DocumentPayload, "requirements"> & { requirements: string[] };

export type ReportFilters = {
  query: string;
  status: string;
  service_request: string;
};

export type ClientForm = ClientPayload;
export type ProjectForm = Omit<ProjectPayload, "client"> & { client: string };
export type ServiceRequestForm = Omit<ServiceRequestPayload, "project"> & { project: string };
export type FieldSheetForm = Omit<FieldSheetPayload, "service_request"> & { service_request: string };
export type SampleForm = Omit<SamplePayload, "service_request" | "field_sheet"> & {
  service_request: string;
  field_sheet: string;
};
export type EquipmentForm = EquipmentPayload;
export type CalibrationForm = Omit<CalibrationPayload, "equipment"> & { equipment: string };

export const defaultBatchForm: BatchForm = {
  sample: "",
  count: "3",
  start_number: "1",
  target_age_days: "28",
  pool_location_prefix: "Pileta A",
  pool_start_position: "1",
  diameter_mm: "150.00",
  height_mm: "300.00"
};

export const defaultInventoryForm: InventoryMovementForm = {
  item: "",
  movement_type: "in",
  quantity: "",
  reason: ""
};

export const defaultInventoryItemForm: InventoryItemForm = {
  code: "",
  name: "",
  category: "",
  unit: "pieza",
  minimum_quantity: "0.00",
  supplier: "",
  lot_number: ""
};

export const defaultNonConformityForm: NonConformityForm = {
  code: "",
  source: "work",
  description: "",
  root_cause: "",
  corrective_action: "",
  due_date: "",
  status: "active"
};

export const defaultDocumentForm: DocumentForm = {
  code: "",
  title: "",
  document_type: "procedure",
  revision: "0",
  effective_date: "",
  requirements: [],
  status: "draft"
};

export const defaultReportFilters: ReportFilters = {
  query: "",
  status: "",
  service_request: ""
};

export const defaultClientForm: ClientForm = {
  code: "",
  name: "",
  contact_name: "",
  email: "",
  phone: ""
};

export const defaultProjectForm: ProjectForm = {
  code: "",
  client: "",
  name: "",
  location: "",
  contract_number: ""
};

export const defaultServiceRequestForm: ServiceRequestForm = {
  code: "",
  project: "",
  requested_by: "",
  service_description: "Ensayo de cilindros a compresion"
};

export const defaultFieldSheetForm: FieldSheetForm = {
  code: "",
  service_request: "",
  sampled_at: "",
  sampler: "",
  concrete_element: "",
  slump_cm: "",
  temperature_c: ""
};

export const defaultSampleForm: SampleForm = {
  code: "",
  service_request: "",
  field_sheet: "",
  cast_at: "",
  concrete_mix: "",
  custody_notes: ""
};

export const defaultEquipmentForm: EquipmentForm = {
  code: "",
  name: "",
  equipment_type: "compression_machine",
  serial_number: "",
  location: "",
  blocked: false
};

export const defaultCalibrationForm: CalibrationForm = {
  code: "",
  equipment: "",
  provider: "",
  certificate_number: "",
  valid_from: "",
  valid_until: ""
};
