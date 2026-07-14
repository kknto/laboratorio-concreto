import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { defaultBatchForm } from "../domain/forms";
import { emptyState } from "../domain/loadState";
import { OperationModule } from "../modules/OperationModule";

describe("modulo de operacion", () => {
  it("muestra consulta restringida y bloquea el alta sin permisos", () => {
    render(
      <OperationModule
        data={emptyState}
        permissions={{ canBatchCreateCylinders: false, canOperateLab: false }}
        actionBusy={false}
        batchForm={defaultBatchForm}
        setBatchForm={vi.fn()}
        discardReasons={{}}
        setDiscardReasons={vi.fn()}
        testForms={{}}
        setTestForms={vi.fn()}
        onBatchCreate={vi.fn()}
        onWithdraw={vi.fn()}
        onDiscard={vi.fn()}
        onRecordTest={vi.fn()}
      />
    );

    expect(screen.getByText("Consulta habilitada; edicion restringida por rol.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Registrar lote" })).toBeDisabled();
    expect(screen.getByText("Sin retiros vencidos")).toBeInTheDocument();
  });
});
