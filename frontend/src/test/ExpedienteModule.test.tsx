import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { LoadState } from "../domain/loadState";
import { emptyState } from "../domain/loadState";
import { ExpedienteModule } from "../modules/ExpedienteModule";

const data: LoadState = {
  ...emptyState,
  serviceRequests: [
    {
      id: 1,
      code: "SOL-001",
      project: 1,
      project_name: "Obra",
      client_name: "Cliente",
      requested_by: "Residente",
      service_description: "Compresion"
    }
  ],
  samples: [
    {
      id: 10,
      code: "MUE-001",
      service_request: 1,
      field_sheet: null,
      service_request_code: "SOL-001",
      cast_at: "2026-06-01T10:00:00",
      concrete_mix: "250 kg/cm2"
    },
    {
      id: 11,
      code: "MUE-002",
      service_request: 1,
      field_sheet: null,
      service_request_code: "SOL-001",
      cast_at: "2026-06-01T10:00:00",
      concrete_mix: "300 kg/cm2"
    }
  ],
  allCylinders: [
    {
      id: 100,
      code: "CIL-001",
      sample: 10,
      label_code: "MUE-001-01",
      sample_code: "MUE-001",
      service_request_code: "SOL-001",
      project_name: "Obra",
      client_name: "Cliente",
      pool_location: "A-01",
      state: "curing",
      state_display: "En curado",
      target_age_days: 28,
      target_test_date: "2026-06-29",
      due_at: "2026-06-29T10:00:00",
      age_days: 16
    },
    {
      id: 101,
      code: "CIL-002",
      sample: 11,
      label_code: "MUE-002-01",
      sample_code: "MUE-002",
      service_request_code: "SOL-001",
      project_name: "Obra",
      client_name: "Cliente",
      pool_location: "A-02",
      state: "curing",
      state_display: "En curado",
      target_age_days: 28,
      target_test_date: "2026-06-29",
      due_at: "2026-06-29T10:00:00",
      age_days: 16
    }
  ]
};

describe("modulo de expediente", () => {
  it("muestra todas las muestras cuando el filtro de muestra esta vacio", () => {
    render(
      <ExpedienteModule
        data={data}
        selectedRequestId="1"
        selectedSampleId=""
        setSelectedRequestId={vi.fn()}
        setSelectedSampleId={vi.fn()}
      />
    );

    expect(screen.getByText("MUE-001-01")).toBeInTheDocument();
    expect(screen.getByText("MUE-002-01")).toBeInTheDocument();
    expect(screen.getByText("2 registrados")).toBeInTheDocument();
  });
});
