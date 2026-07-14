import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import type { FieldSheetPayload } from "../api";
import { emptyState } from "../domain/loadState";
import { FieldWorkModule, scheduledDate } from "../modules/FieldWorkModule";

function Harness() {
  const [draft, setDraft] = useState<FieldSheetPayload>({
    code: "HC",
    service_request: 1,
    sampled_at: "2026-06-18T08:00",
    sampler: "Tecnico",
    concrete_element: "Losa",
    field_samples: [
      {
        sequence: 1,
        sample_number: "1",
        sample_identifier: "HC-M01",
        delivery_note: "R-1",
        truck: "C-1",
        volume_m3: "7.00",
        specified_strength_kg_cm2: "250.00",
        plant_departure_at: null,
        site_arrival_at: null,
        discharge_start_at: null,
        discharge_end_at: null,
        sample_prepared_at: null,
        obtained_slump_1_cm: null,
        obtained_slump_2_cm: null,
        concrete_temperature_c: null,
        air_content_percent: null,
        location: "Eje A",
        observations: "",
        collection_status: "pending",
        specimens: [1, 2].map((sequence) => ({
          sequence,
          specimen_identifier: `HC-M01-C0${sequence}-28D`,
          mold_type: "cylinder_15x30" as const,
          mold_identifier: "",
          age_days: 28,
          scheduled_test_date: "2026-07-16",
          date_override_reason: ""
        }))
      }
    ]
  });

  return (
    <FieldWorkModule
      data={emptyState}
      draft={draft}
      setDraft={setDraft}
      selectedId=""
      setSelectedId={vi.fn()}
      queueCount={0}
      online
      busy={false}
      canCapture
      canReview={false}
      canApprove={false}
      onSave={vi.fn()}
      onSync={vi.fn()}
      onReset={vi.fn()}
      onResidentSign={vi.fn()}
      onWorkflow={vi.fn()}
    />
  );
}

describe("modulo de trabajo de campo", () => {
  it("calcula fechas por día local sin desplazamiento UTC", () => {
    expect(scheduledDate("2026-06-18T23:30", 28)).toBe("2026-07-16");
  });

  it("elimina y renumera especimenes, pero conserva al menos uno", () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: /2Remisiones/ }));

    fireEvent.click(screen.getByRole("button", { name: "Eliminar especimen 1" }));

    expect(screen.getByText("No. de especimenes: 1")).toBeInTheDocument();
    expect(screen.getByDisplayValue("HC-M01-C01-28D")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Eliminar especimen 1" })).toBeDisabled();
  });

  it("elimina una remision completa", () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: /2Remisiones/ }));

    fireEvent.click(screen.getByRole("button", { name: "Eliminar remision 1" }));

    expect(screen.getByText("Agrega al menos una muestra antes de enviar")).toBeInTheDocument();
    expect(screen.queryByDisplayValue("R-1")).not.toBeInTheDocument();
  });

  it("navega por pasos sin mostrar toda la captura a la vez", () => {
    render(<Harness />);

    expect(screen.getByText("Obra y condiciones del muestreo")).toBeInTheDocument();
    expect(screen.queryByText("Equipo utilizado")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /3Equipo/ }));

    expect(screen.getByText("Equipo utilizado")).toBeInTheDocument();
    expect(screen.queryByText("Obra y condiciones del muestreo")).not.toBeInTheDocument();
  });
});
