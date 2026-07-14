import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AuditList } from "../components/AuditList";
import { StatusBadge } from "../components/StatusBadge";
import {
  translateAuditAction,
  translateAuditSummary,
  translateObjectType,
  translateStatus
} from "../lib/translations";

describe("traducciones de interfaz", () => {
  it("traduce estados internos sin cambiar la clave recibida", () => {
    expect(translateStatus("issued")).toBe("Emitido");
    expect(translateStatus("canceled")).toBe("Cancelado");
    expect(translateStatus("review")).toBe("En revisión");
    expect(translateStatus("awaiting_test")).toBe("En espera de ruptura");
  });

  it("traduce acciones, entidades y resúmenes de auditoría", () => {
    expect(translateAuditAction("create")).toBe("Creación");
    expect(translateObjectType("CompressionTest")).toBe("Ensayo de compresión");
    expect(translateAuditSummary("Report creado")).toBe("Informe creado");
    expect(translateAuditSummary("NonConformity actualizada")).toBe("No conformidad actualizada");
  });

  it("muestra insignias y bitácora completamente en español", () => {
    const { rerender } = render(<StatusBadge status="issued" />);
    expect(screen.getByText("Emitido")).toBeInTheDocument();
    expect(screen.queryByText("issued")).not.toBeInTheDocument();

    rerender(
      <AuditList
        entries={[
          {
            id: 1,
            actor_name: "revisor",
            action: "approve",
            object_type: "CompressionTest",
            object_id: "10",
            summary: "CompressionTest actualizado",
            created_at: "2026-06-17T12:00:00Z"
          }
        ]}
      />
    );

    expect(screen.getByText("Ensayo de compresión actualizado")).toBeInTheDocument();
    expect(screen.getByText(/Ensayo de compresión #10 - Aprobación/)).toBeInTheDocument();
  });
});
