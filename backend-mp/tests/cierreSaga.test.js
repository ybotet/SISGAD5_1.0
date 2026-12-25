jest.mock("../src/shared/config/database", () => ({
  sequelize: {
    authenticate: jest.fn().mockResolvedValue(true),
    sync: jest.fn().mockResolvedValue(true),
    close: jest.fn().mockResolvedValue(true),
    query: jest.fn().mockResolvedValue([[]]),
    transaction: jest.fn().mockResolvedValue({
      commit: jest.fn().mockResolvedValue(),
      rollback: jest.fn().mockResolvedValue(),
    }),
  },
  testConnection: jest.fn().mockResolvedValue(true),
}));

const mockQueja = {
  findByPk: jest.fn(),
  update: jest.fn(),
  sequelize: { query: jest.fn().mockResolvedValue([[]]) },
};
const mockTrabajo = {
  findAll: jest.fn(),
};

jest.mock("../src/features", () => {
  const features = {};
  const mockModel = {
    findAll: jest.fn().mockResolvedValue([]),
    count: jest.fn().mockResolvedValue(0),
    findByPk: jest.fn().mockResolvedValue(null),
    findOne: jest.fn().mockResolvedValue(null),
    create: jest.fn().mockResolvedValue({}),
    update: jest.fn().mockResolvedValue([0]),
    findAndCountAll: jest.fn().mockResolvedValue({ count: 0, rows: [] }),
    sequelize: { query: jest.fn().mockResolvedValue([[]]) },
    hasMany: jest.fn().mockReturnThis(),
    belongsTo: jest.fn().mockReturnThis(),
    belongsToMany: jest.fn().mockReturnThis(),
  };
  return {
    Queja: { ...mockModel, ...mockQueja, findByPk: mockQueja.findByPk, update: mockQueja.update, sequelize: mockQueja.sequelize },
    Trabajo: { ...mockModel, findAll: mockTrabajo.findAll },
  };
});

jest.mock("../src/shared/services/materialesService", () => ({
  MaterialesService: jest.fn().mockImplementation(() => ({
    registrarConsumo: jest.fn(),
  })),
}));

const { MaterialesService } = require("../src/shared/services/materialesService");
const { CierreQuejaSaga } = require("../src/shared/services/cierreQuejaSaga");
const features = require("../src/features");

// Helper para mock fetch
const mockFetch = (responses) => {
  global.fetch = jest.fn((url) => {
    const match = responses.find((r) => url.includes(r.urlContains));
    if (match) {
      return Promise.resolve({
        ok: match.ok,
        status: match.status || 200,
        json: () => Promise.resolve(match.body || {}),
        text: () => Promise.resolve(match.errorText || ""),
      });
    }
    return Promise.resolve({
      ok: false,
      status: 404,
      json: () => Promise.resolve({}),
      text: () => Promise.resolve("Not Found"),
    });
  });
};

describe("CierreQuejaSaga", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    global.fetch = jest.fn();
  });

  it("retorna compensación QUEJA_NO_ENCONTRADA cuando no existe la queja", async () => {
    features.Queja.findByPk.mockResolvedValue(null);
    const saga = new CierreQuejaSaga();
    const result = await saga.execute(999, {
      id_clavecierre: 1,
      fechaok: "2026-01-01 00:00:00",
      userId: 1,
      token: "token",
    });

    expect(result.success).toBe(false);
    expect(result.compensacion.motivo).toBe("QUEJA_NO_ENCONTRADA");
  });

  it("retorna compensación YA_CERRADA cuando la queja ya está cerrada", async () => {
    features.Queja.findByPk.mockResolvedValue({
      id_queja: 1,
      estado: "Cerrada",
      id_telefono: null,
      id_linea: null,
      id_pizarra: null,
    });
    const saga = new CierreQuejaSaga();
    const result = await saga.execute(1, {
      id_clavecierre: 1,
      fechaok: "2026-01-01 00:00:00",
      userId: 1,
      token: "token",
    });

    expect(result.success).toBe(false);
    expect(result.compensacion.motivo).toBe("YA_CERRADA");
  });

  it("retorna compensación ESTADO_INVALIDO para estado no permitido", async () => {
    features.Queja.findByPk.mockResolvedValue({
      id_queja: 1,
      estado: "Abierta",
      id_telefono: null,
      id_linea: null,
      id_pizarra: null,
    });
    const saga = new CierreQuejaSaga();
    const result = await saga.execute(1, {
      id_clavecierre: 1,
      fechaok: "2026-01-01 00:00:00",
      userId: 1,
      token: "token",
    });

    expect(result.success).toBe(false);
    expect(result.compensacion.motivo).toBe("ESTADO_INVALIDO");
  });

  it("cierra queja sin trabajos y retorna success sin consumo", async () => {
    const savedQueja = { id_queja: 1, estado: "Cerrada" };
    features.Queja.findByPk
      .mockResolvedValueOnce({ id_queja: 1, estado: "Resuelta", id_telefono: null, id_linea: null, id_pizarra: null, fecha: "2026-01-01 00:00:00" })
      .mockResolvedValueOnce(savedQueja);
    features.Queja.update.mockResolvedValue([1]);
    features.Trabajo.findAll.mockResolvedValue([]);

    const saga = new CierreQuejaSaga();
    const result = await saga.execute(1, {
      id_clavecierre: 1,
      fechaok: "2026-01-01 12:00:00",
      userId: 1,
      token: "token",
      req: { ip: "127.0.0.1" },
    });

    expect(result.success).toBe(true);
    expect(result.queja).toEqual(savedQueja);
    expect(result.consumo).toBeNull();
    expect(result.trabajos).toHaveLength(0);
  });

  it("cierra queja con trabajos, llama a Materials, retorna success con consumo", async () => {
    const savedQueja = { id_queja: 1, estado: "Cerrada" };
    features.Queja.findByPk
      .mockResolvedValueOnce({ id_queja: 1, estado: "Resuelta", id_telefono: null, id_linea: null, id_pizarra: null, fecha: "2026-01-01 00:00:00" })
      .mockResolvedValueOnce(savedQueja);
    features.Queja.update.mockResolvedValue([1]);
    features.Trabajo.findAll.mockResolvedValue([{ id_trabajo: 10, probador: 5, fecha: "2026-01-01 00:00:00", observaciones: "test" }]);

    // Mock fetch para Materials service
    mockFetch([
      {
        urlContains: "/api/materiales/asignaciones?trabajo_id=10",
        ok: true,
        body: [{ id_asignacion: 1, detalles: [{ id_material: 1, cantidad: 2, costo_unitario: 10 }] }],
      },
      {
        urlContains: "/api/materiales/consumos",
        ok: true,
        body: { id: 100, id_trabajo: 10 },
      },
    ]);

    const saga = new CierreQuejaSaga();
    const result = await saga.execute(1, {
      id_clavecierre: 1,
      fechaok: "2026-01-01 12:00:00",
      userId: 1,
      token: "bearer-token",
      req: { ip: "127.0.0.1" },
    });

    expect(result.success).toBe(true);
    expect(result.queja).toEqual(savedQueja);
    // La saga devuelve un array de consumos creados
    expect(result.consumo).toEqual([{ id: 100, id_trabajo: 10 }]);
    // Verificar que fetch fue llamado para consumos
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining("/api/materiales/consumos"),
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          Authorization: "Bearer bearer-token",
        }),
      }),
    );
  });

  it("cierra la queja pero registra compensación informativa cuando Materials falla (post-cierre)", async () => {
    const savedQueja = { id_queja: 1, estado: "Cerrada" };
    features.Queja.findByPk
      .mockResolvedValueOnce({ id_queja: 1, estado: "Resuelta", id_telefono: null, id_linea: null, id_pizarra: null, fecha: "2026-01-01 00:00:00" })
      .mockResolvedValueOnce(savedQueja);
    features.Queja.update.mockResolvedValue([1]);
    features.Trabajo.findAll.mockResolvedValue([{ id_trabajo: 10, probador: 5, fecha: "2026-01-01 00:00:00", observaciones: "test" }]);

    // Mock fetch que falla en la creación del consumo
    mockFetch([
      {
        urlContains: "/api/materiales/asignaciones?trabajo_id=10",
        ok: true,
        body: [{ id_asignacion: 1, detalles: [{ id_material: 1, cantidad: 2, costo_unitario: 10 }] }],
      },
      {
        urlContains: "/api/materiales/consumos",
        ok: false,
        status: 500,
        errorText: "Internal Server Error",
      },
    ]);

    const saga = new CierreQuejaSaga();
    const result = await saga.execute(1, {
      id_clavecierre: 1,
      fechaok: "2026-01-01 12:00:00",
      userId: 1,
      token: "token",
      req: { ip: "127.0.0.1" },
    });

    // La saga YA NO revierte el cierre. El cierre se comitea, pero se registra compensación informativa.
    expect(result.success).toBe(true); // El cierre tuvo éxito
    expect(result.queja).toEqual(savedQueja);
    expect(result.compensacion).toBeDefined();
    expect(result.compensacion.motivo).toBe("MATERIALES_FALLA_POST_CIERRE");
    expect(result.compensacion.accion).toBe("MANUAL_REQUIRED");
    expect(result.consumo).toBeNull(); // No se pudo registrar consumo
  });
});