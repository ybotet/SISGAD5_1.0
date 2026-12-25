const {
  TRANSICIONES,
  validateStateTransition,
  getTransicionesPermitidas,
} = require("../src/features/queja/queja.states");

describe("Máquina de estados de Queja (tabla canónica)", () => {
  describe("TRANSICIONES", () => {
    it("define 7 estados válidos", () => {
      expect(Object.keys(TRANSICIONES).sort()).toEqual([
        "Abierta",
        "Asignada",
        "Cerrada",
        "Completada",
        "Pendiente",
        "Probada",
        "Resuelta",
      ].sort());
    });

    it("Abierta solo puede ir a Probada", () => {
      expect(TRANSICIONES.Abierta).toEqual(["Probada"]);
    });

    it("Probada puede ir a Asignada o Resuelta", () => {
      expect(TRANSICIONES.Probada.sort()).toEqual(["Asignada", "Resuelta"].sort());
    });

    it("Pendiente puede ir a Probada o Asignada", () => {
      expect(TRANSICIONES.Pendiente.sort()).toEqual(["Asignada", "Probada"].sort());
    });

    it("Asignada puede ir a Resuelta o Pendiente", () => {
      expect(TRANSICIONES.Asignada.sort()).toEqual(["Pendiente", "Resuelta"].sort());
    });

    it("Resuelta solo puede ir a Cerrada", () => {
      expect(TRANSICIONES.Resuelta).toEqual(["Cerrada"]);
    });

    it("Cerrada solo puede ir a Completada", () => {
      expect(TRANSICIONES.Cerrada).toEqual(["Completada"]);
    });

    it("Completada es terminal (sin transiciones)", () => {
      expect(TRANSICIONES.Completada).toEqual([]);
    });

    it("NO existen transiciones prohibidas: Probada→Pendiente, Pendiente→Pendiente, Asignada→Cerrada", () => {
      expect(TRANSICIONES.Probada).not.toContain("Pendiente");
      expect(TRANSICIONES.Pendiente).not.toContain("Pendiente");
      expect(TRANSICIONES.Asignada).not.toContain("Cerrada");
    });
  });

  describe("validateStateTransition", () => {
    const transicionesValidas = [
      ["Abierta", "Probada"],
      ["Probada", "Asignada"],
      ["Probada", "Resuelta"],
      ["Pendiente", "Probada"],
      ["Pendiente", "Asignada"],
      ["Asignada", "Resuelta"],
      ["Asignada", "Pendiente"],
      ["Resuelta", "Cerrada"],
      ["Cerrada", "Completada"],
    ];

    it.each(transicionesValidas)("permite %s → %s", (desde, hacia) => {
      expect(validateStateTransition(desde, hacia)).toBe(true);
    });

    const transicionesInvalidas = [
      ["Abierta", "Resuelta"],
      ["Abierta", "Asignada"],
      ["Abierta", "Cerrada"],
      ["Abierta", "Completada"],
      ["Probada", "Pendiente"],
      ["Probada", "Completada"],
      ["Pendiente", "Pendiente"],
      ["Pendiente", "Cerrada"],
      ["Pendiente", "Completada"],
      ["Asignada", "Cerrada"],
      ["Asignada", "Completada"],
      ["Resuelta", "Completada"],
      ["Resuelta", "Abierta"],
      ["Cerrada", "Resuelta"],
      ["Cerrada", "Probada"],
      ["Completada", "Cerrada"],
      ["Completada", "Abierta"],
    ];

    it.each(transicionesInvalidas)("rechaza %s → %s", (desde, hacia) => {
      expect(() => validateStateTransition(desde, hacia)).toThrow();
    });

    it("lanza AppError con código 400 en transición inválida", () => {
      try {
        validateStateTransition("Abierta", "Cerrada");
        fail("debería haber lanzado");
      } catch (e) {
        expect(e.statusCode).toBe(400);
        expect(e.message).toContain("Abierta → Cerrada");
      }
    });

    it("estado desconocido devuelve vacío en getTransicionesPermitidas", () => {
      expect(getTransicionesPermitidas("Desconocido")).toEqual([]);
      expect(getTransicionesPermitidas(null)).toEqual([]);
      expect(getTransicionesPermitidas(undefined)).toEqual([]);
    });
  });

  describe("getTransicionesPermitidas", () => {
    it("devuelve array vacío para estado terminal", () => {
      expect(getTransicionesPermitidas("Completada")).toEqual([]);
    });

    it("devuelve estados destino para estado válido", () => {
      expect(getTransicionesPermitidas("Probada")).toContain("Asignada");
      expect(getTransicionesPermitidas("Probada")).toContain("Resuelta");
    });
  });

  describe("Ciclo completo de 7 estados", () => {
    const ciclo = [
      "Abierta",
      "Probada",
      "Asignada",
      "Resuelta",
      "Cerrada",
      "Completada",
    ];

    it("cada transición del ciclo es válida", () => {
      for (let i = 0; i < ciclo.length - 1; i++) {
        expect(() => validateStateTransition(ciclo[i], ciclo[i + 1])).not.toThrow();
      }
    });

    it("Completada no acepta ninguna transición de salida", () => {
      expect(getTransicionesPermitidas("Completada")).toHaveLength(0);
    });
  });
});
