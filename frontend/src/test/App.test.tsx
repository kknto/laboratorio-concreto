import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { App } from "../App";

describe("inicio de sesion", () => {
  it("muestra el login antes de cargar la aplicacion", () => {
    render(<App />);

    expect(screen.getByRole("heading", { name: "Inicio de sesion" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Entrar" })).toBeDisabled();
    expect(screen.queryByRole("navigation", { name: "Modulos" })).not.toBeInTheDocument();
  });

  it("habilita el acceso al capturar usuario y contrasena", () => {
    render(<App />);

    fireEvent.change(screen.getByLabelText("Usuario"), { target: { value: "admin" } });
    fireEvent.change(screen.getByLabelText("Contrasena"), { target: { value: "secreto" } });

    expect(screen.getByRole("button", { name: "Entrar" })).toBeEnabled();
  });
});
