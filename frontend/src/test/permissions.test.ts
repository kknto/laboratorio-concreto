import { describe, expect, it } from "vitest";
import type { AuthSession } from "../api";
import {
  APPROVER_ROLES,
  LAB_OPERATION_ROLES,
  MASTER_DATA_ROLES,
  QUALITY_ROLES,
  hasAnyRole,
  roleSummary
} from "../lib/permissions";

function session(groups: string[], isSuperuser = false): AuthSession {
  return {
    token: "test-token",
    username: "usuario",
    groups,
    is_superuser: isSuperuser
  };
}

describe("permisos por rol", () => {
  it("restringe sesiones ausentes y roles no autorizados", () => {
    expect(hasAnyRole(null, APPROVER_ROLES)).toBe(false);
    expect(hasAnyRole(session(["Cliente/consulta"]), LAB_OPERATION_ROLES)).toBe(false);
  });

  it("reconoce permisos operativos y administrativos", () => {
    expect(hasAnyRole(session(["Tecnico de laboratorio"]), LAB_OPERATION_ROLES)).toBe(true);
    expect(hasAnyRole(session(["Capturista"]), MASTER_DATA_ROLES)).toBe(true);
    expect(hasAnyRole(session(["Calidad"]), QUALITY_ROLES)).toBe(true);
  });

  it("otorga todos los permisos al superusuario", () => {
    const admin = session([], true);
    expect(hasAnyRole(admin, APPROVER_ROLES)).toBe(true);
    expect(hasAnyRole(admin, LAB_OPERATION_ROLES)).toBe(true);
    expect(roleSummary(admin)).toBe("Administrador");
  });
});
