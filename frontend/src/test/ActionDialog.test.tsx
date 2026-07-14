import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ActionDialog } from "../components/ActionDialog";

describe("dialogos de acciones controladas", () => {
  it("exige valor antes de confirmar y no expone la contraseña", () => {
    const onConfirm = vi.fn();
    render(
      <ActionDialog
        open
        title="Confirmar firma"
        description="Reautenticacion"
        fieldLabel="Contraseña"
        secret
        confirmLabel="Firmar"
        onCancel={vi.fn()}
        onConfirm={onConfirm}
      />
    );

    const confirm = screen.getByRole("button", { name: "Firmar" });
    expect(confirm).toBeDisabled();
    const password = screen.getByLabelText("Contraseña");
    expect(password).toHaveAttribute("type", "password");
    fireEvent.change(password, { target: { value: "secreto" } });
    fireEvent.click(confirm);
    expect(onConfirm).toHaveBeenCalledWith("secreto");
  });
});
