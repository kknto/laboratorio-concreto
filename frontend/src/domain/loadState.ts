import type {
  AuditPackage,
  Calibration,
  Client,
  CompressionTest,
  Cylinder,
  Dashboard,
  DocumentRecord,
  Equipment,
  FieldEquipmentReadiness,
  FieldSheet,
  InventoryItem,
  NonConformity,
  Project,
  Report,
  Requirement,
  Sample,
  ServiceRequest
} from "../api";

export type LoadState = {
  dashboard: Dashboard | null;
  auditPackage: AuditPackage | null;
  cylinders: Cylinder[];
  allCylinders: Cylinder[];
  awaitingCylinders: Cylinder[];
  clients: Client[];
  projects: Project[];
  serviceRequests: ServiceRequest[];
  fieldSheets: FieldSheet[];
  samples: Sample[];
  reports: Report[];
  pendingTests: CompressionTest[];
  compressionTests: CompressionTest[];
  equipment: Equipment[];
  fieldEquipmentReadiness: FieldEquipmentReadiness | null;
  calibrations: Calibration[];
  inventory: InventoryItem[];
  nonConformities: NonConformity[];
  requirements: Requirement[];
  documents: DocumentRecord[];
};

export const emptyState: LoadState = {
  dashboard: null,
  auditPackage: null,
  cylinders: [],
  allCylinders: [],
  awaitingCylinders: [],
  clients: [],
  projects: [],
  serviceRequests: [],
  fieldSheets: [],
  samples: [],
  reports: [],
  pendingTests: [],
  compressionTests: [],
  equipment: [],
  fieldEquipmentReadiness: null,
  calibrations: [],
  inventory: [],
  nonConformities: [],
  requirements: [],
  documents: []
};
