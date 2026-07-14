import type { AuthSession } from "../api";

export const ROLE_ADMIN = "Administrador";
export const ROLE_QUALITY = "Calidad";
export const ROLE_LAB_MANAGER = "Jefe de laboratorio";
export const ROLE_FIELD_TECH = "Tecnico de campo";
export const ROLE_LAB_TECH = "Tecnico de laboratorio";
export const ROLE_CAPTURIST = "Capturista";
export const ROLE_REVIEWER = "Revisor";

export const APPROVER_ROLES = [ROLE_ADMIN, ROLE_QUALITY, ROLE_LAB_MANAGER, ROLE_REVIEWER];
export const QUALITY_ROLES = [ROLE_ADMIN, ROLE_QUALITY, ROLE_LAB_MANAGER];
export const MASTER_DATA_ROLES = [ROLE_ADMIN, ROLE_LAB_MANAGER, ROLE_CAPTURIST];
export const BATCH_CREATE_ROLES = [ROLE_ADMIN, ROLE_LAB_MANAGER, ROLE_FIELD_TECH, ROLE_LAB_TECH, ROLE_CAPTURIST];
export const LAB_OPERATION_ROLES = [ROLE_ADMIN, ROLE_LAB_MANAGER, ROLE_LAB_TECH];
export const INVENTORY_MOVEMENT_ROLES = [ROLE_ADMIN, ROLE_LAB_MANAGER, ROLE_FIELD_TECH, ROLE_LAB_TECH, ROLE_CAPTURIST];
export const FIELD_CAPTURE_ROLES = [ROLE_ADMIN, ROLE_LAB_MANAGER, ROLE_FIELD_TECH, ROLE_CAPTURIST];
export const FIELD_REVIEW_ROLES = [ROLE_ADMIN, ROLE_QUALITY, ROLE_LAB_MANAGER, ROLE_REVIEWER];

export function hasAnyRole(session: AuthSession | null, roles: string[]) {
  if (!session) {
    return false;
  }
  return session.is_superuser || session.groups.some((role) => roles.includes(role));
}

export function roleSummary(session: AuthSession) {
  if (session.is_superuser) {
    return ROLE_ADMIN;
  }
  return session.groups[0] ?? "Consulta";
}
