import { describe, expect, it } from "vitest";
import { DEFAULT_MODULE, NAV_ITEMS } from "../config/navigation";

describe("navegacion modular", () => {
  it("incluye todos los modulos operativos sin nombres duplicados", () => {
    const names = NAV_ITEMS.map((item) => item.name);
    expect(names).toEqual([
      "Expediente",
      "Trabajo de campo",
      "Operacion",
      "Reportes",
      "Inventario",
      "Equipos",
      "Calidad",
      "Base de datos"
    ]);
    expect(new Set(names).size).toBe(names.length);
  });

  it("inicia en el expediente", () => {
    expect(DEFAULT_MODULE).toBe("Expediente");
  });
});
