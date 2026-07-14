import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { emptyState } from "../domain/loadState";
import { ReportsModule } from "../modules/ReportsModule";

describe("modulo de reportes", () => {
  it("filtra informes por texto y conserva el control de sustitucion", () => {
    render(
      <ReportsModule
        data={{
          ...emptyState,
          reports: [
            {
              id: 1,
              folio: "INF-001",
              status: "issued",
              service_request_code: "SOL-001",
              test_code: "ENS-001",
              cylinder_label: "CIL-001",
              project_name: "Obra Norte",
              client_name: "Cliente Uno",
              replaces_folio: "",
              strength_mpa: "25.00",
              pdf: "/media/inf-001.pdf"
            },
            {
              id: 2,
              folio: "INF-002",
              status: "issued",
              service_request_code: "SOL-002",
              test_code: "ENS-002",
              cylinder_label: "CIL-002",
              project_name: "Obra Sur",
              client_name: "Cliente Dos",
              replaces_folio: "",
              strength_mpa: "30.00",
              pdf: ""
            }
          ]
        }}
        canApprove={true}
        actionBusy={false}
        reportFilters={{ query: "INF-002", status: "", service_request: "" }}
        setReportFilters={vi.fn()}
        replacementReasons={{}}
        setReplacementReasons={vi.fn()}
        onIssueReport={vi.fn()}
        onCancelAndReplace={vi.fn()}
      />
    );

    expect(screen.getByText("INF-002")).toBeInTheDocument();
    expect(screen.queryByText("INF-001")).not.toBeInTheDocument();
    expect(screen.getAllByText("Emitido")).toHaveLength(2);
    expect(screen.queryByText("issued")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sustituir" })).toBeEnabled();
  });
});
