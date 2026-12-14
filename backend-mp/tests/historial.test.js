const request = require("supertest");

// Mock database to prevent connection during tests
jest.mock("../src/shared/config/database", () => ({
  sequelize: {
    authenticate: jest.fn().mockResolvedValue(true),
    sync: jest.fn().mockResolvedValue(true),
    query: jest.fn().mockResolvedValue([[]]),
    close: jest.fn().mockResolvedValue(true),
    QueryTypes: {
      SELECT: "SELECT",
      INSERT: "INSERT",
      UPDATE: "UPDATE",
      DELETE: "DELETE",
    },
  },
  testConnection: jest.fn().mockResolvedValue(true),
  setupPostgresTimezone: jest.fn().mockResolvedValue(true),
  getLocalDateTime: jest.fn().mockReturnValue("2025-01-01 00:00:00"),
}));

// Mock auth middleware — always sets req.usuario with admin permissions
jest.mock("../src/shared/middleware/auth", () => {
  return (req, _res, next) => {
    req.userId = 99;
    req.usuario = {
      id_usuario: 99,
      email: "test@example.com",
      activo: true,
      tb_rol: [{ nombre: "admin", tb_permiso: [{ nombre: "lineas.crear" }] }],
    };
    next();
  };
});

// Mock features (models) to avoid Sequelize.define calls
jest.mock("../src/features", () => {
  const mockModel = {
    findAll: jest.fn().mockResolvedValue([]),
    count: jest.fn().mockResolvedValue(0),
    findByPk: jest.fn().mockResolvedValue(null),
    findOne: jest.fn().mockResolvedValue(null),
    create: jest.fn().mockResolvedValue({}),
    findAndCountAll: jest.fn().mockResolvedValue({ count: 0, rows: [] }),
    update: jest.fn().mockResolvedValue([1]),
    sequelize: { query: jest.fn().mockResolvedValue([[]]) },
    hasMany: jest.fn().mockReturnThis(),
    belongsTo: jest.fn().mockReturnThis(),
    belongsToMany: jest.fn().mockReturnThis(),
  };
  const features = {};
  const names = [
    "Queja", "Prueba", "Trabajo", "Asignacion", "AsignacionTrabajadores",
    "Resultadoprueba", "Trabajador", "Cable", "Clave", "Linea", "Pizarra",
    "Telefono", "Tipoqueja", "Tipopizarra", "Tipomovimiento", "Tipolinea",
    "Senalizacion", "Sistema", "Planta", "Grupow", "Mando",
    "Clasificacion", "Clasificadorclave", "Clasifpizarra", "Propietario",
    "Movimiento", "Recorrido",
  ];
  names.forEach((n) => { features[n] = mockModel; });
  return features;
});

process.env.JWT_SECRET = "00f7d9f46b0fe16ff92419e9f0f8ee0510d6249374a267e68dd071851808b38e";
process.env.DB_HOST = "localhost";
process.env.DB_PORT = "5432";
process.env.DB_USER = "postgres";
process.env.DB_PASSWORD = "test_password_12345678";
process.env.MP_DB_NAME = "bd_sisgad5_mp";
process.env.NODE_ENV = "test";

const app = require("../src/server");

// Modelo mockeado compartido para pruebas directas del servicio
const models = require("../src/features");

const mockModelInstance = (overrides = {}) => ({
  id: 1,
  created_at: "2025-01-01T00:00:00Z",
  updated_at: "2025-01-01T00:00:00Z",
  ...overrides,
  toJSON: function () {
    return { ...this };
  },
});

const { getHistorial } = require("../src/features/historial/HistorialService");
const { sequelize } = require("../src/shared/config/database");

describe("Historial service (unit)", () => {
  beforeEach(() => {
    models.Telefono.findByPk.mockResolvedValue(null);
    models.Linea.findByPk.mockResolvedValue(null);
    models.Pizarra.findByPk.mockResolvedValue(null);
    models.Queja.findAll.mockResolvedValue([]);
    models.Movimiento.findAll.mockResolvedValue([]);
    models.Recorrido.findAll.mockResolvedValue([]);
    // Mock sequelize.query para las nuevas consultas (auditoría, pruebas, trabajos)
    sequelize.query.mockResolvedValue([]);
  });

  it("telefono: devuelve eventos ordenados por fecha desc", async () => {
    const telefonoMock = mockModelInstance({ id_telefono: 1, telefono: "1234567" });
    const quejaMock = mockModelInstance({
      id_queja: 10, estado: "Abierta", fecha: "2025-01-05", id_telefono: 1,
    });
    const movimientoMock = mockModelInstance({
      id_movimiento: 20, motivo: "Cambio", fecha: "2025-01-03", id_telefono: 1,
    });
    const recorridoMock = mockModelInstance({
      id_recorrido: 30, numero: 5, created_at: "2025-01-01", id_telefono: 1,
    });

    models.Telefono.findByPk.mockResolvedValue(telefonoMock);
    models.Queja.findAll.mockImplementationOnce(() => Promise.resolve([quejaMock]));
    models.Movimiento.findAll.mockImplementationOnce(() => Promise.resolve([movimientoMock]));
    models.Recorrido.findAll.mockImplementationOnce(() => Promise.resolve([recorridoMock]));
    // Las consultas de auditoría/pruebas/trabajos devuelven vacío
    sequelize.query.mockResolvedValue([]);

    const result = await getHistorial("telefono", 1, { models });
    expect(result.entidad).toBe("telefono");
    expect(result.id).toBe(1);
    expect(result.eventos.length).toBe(3);
    const fechas = result.eventos.map((e) => e.fecha);
    expect(fechas[0]).toBe("2025-01-05");
    expect(fechas[2]).toBe("2025-01-01");
  });

  it("linea: devuelve eventos ordenados por fecha desc", async () => {
    const lineaMock = mockModelInstance({ id_linea: 1, clavelinea: "L001" });
    const quejaMock = mockModelInstance({
      id_queja: 11, estado: "Resuelta", fecha: "2025-01-10", id_linea: 1,
    });
    const movimientoMock = mockModelInstance({
      id_movimiento: 21, motivo: "Mantenimiento", fecha: "2025-01-08", id_linea: 1,
    });

    models.Linea.findByPk.mockResolvedValue(lineaMock);
    models.Queja.findAll.mockImplementationOnce(() => Promise.resolve([quejaMock]));
    models.Movimiento.findAll.mockImplementationOnce(() => Promise.resolve([movimientoMock]));
    models.Recorrido.findAll.mockResolvedValue([]);
    sequelize.query.mockResolvedValue([]);

    const result = await getHistorial("linea", 1, { models });
    expect(result.entidad).toBe("linea");
    expect(result.eventos.length).toBe(2);
    const fechas = result.eventos.map((e) => e.fecha);
    expect(fechas[0]).toBe("2025-01-10");
    expect(fechas[1]).toBe("2025-01-08");
  });

  it("pizarra: devuelve solo quejas (no movimientos ni recorridos)", async () => {
    const pizarraMock = mockModelInstance({ id_pizarra: 1, nombre: "Pizarra A" });
    const quejaMock = mockModelInstance({
      id_queja: 12, estado: "Abierta", fecha: "2025-01-07", id_pizarra: 1,
    });

    models.Pizarra.findByPk.mockResolvedValue(pizarraMock);
    models.Queja.findAll.mockImplementationOnce(() => Promise.resolve([quejaMock]));
    models.Movimiento.findAll.mockResolvedValue([]);
    models.Recorrido.findAll.mockResolvedValue([]);
    sequelize.query.mockResolvedValue([]);

    const result = await getHistorial("pizarra", 1, { models });
    expect(result.entidad).toBe("pizarra");
    expect(result.eventos.length).toBe(1);
    expect(result.eventos[0].tipo).toBe("queja");
  });

  it("telefono: entidad inexistente → notFound", async () => {
    models.Telefono.findByPk.mockResolvedValue(null);
    await expect(getHistorial("telefono", 999, { models })).rejects.toThrow();
  });

  it("telefono: ciclo completo (crear → probar → asignar → resolver → cerrar → completar) devuelve timeline completo", async () => {
    const telefonoMock = mockModelInstance({ id_telefono: 1, telefono: "1234567" });
    models.Telefono.findByPk.mockResolvedValue(telefonoMock);

    // Mock modelos básicos
    models.Queja.findAll.mockResolvedValue([]);
    models.Movimiento.findAll.mockResolvedValue([]);
    models.Recorrido.findAll.mockResolvedValue([]);

    // Mock auditoría - transiciones de estado de la queja
    const auditoriaMock = [
      { id_auditoria: 1, entidad: "Queja", id_entidad: 100, accion: "CREATE", desde_estado: null, hacia_estado: "Abierta", usuario_id: 1, detalle: { num_reporte: "REP-001" }, ip: "127.0.0.1", created_at: "2025-01-01T10:00:00Z" },
      { id_auditoria: 2, entidad: "Queja", id_entidad: 100, accion: "ESTADO", desde_estado: "Abierta", hacia_estado: "Probada", usuario_id: 1, detalle: { id_prueba: 1 }, ip: "127.0.0.1", created_at: "2025-01-01T11:00:00Z" },
      { id_auditoria: 3, entidad: "Queja", id_entidad: 100, accion: "ESTADO", desde_estado: "Probada", hacia_estado: "Resuelta", usuario_id: 1, detalle: { id_prueba: 1 }, ip: "127.0.0.1", created_at: "2025-01-01T11:05:00Z" },
      { id_auditoria: 4, entidad: "Queja", id_entidad: 100, accion: "ESTADO", desde_estado: "Resuelta", hacia_estado: "Asignada", usuario_id: 1, detalle: { id_asignacion: 1, id_trabajo: 10 }, ip: "127.0.0.1", created_at: "2025-01-01T12:00:00Z" },
      { id_auditoria: 5, entidad: "Trabajo", id_entidad: 10, accion: "CREATE", desde_estado: null, hacia_estado: "Abierto", usuario_id: 1, detalle: { origen: "asignacion", id_asignacion: 1, id_queja: 100, trabajadores: [5] }, ip: "127.0.0.1", created_at: "2025-01-01T12:00:00Z" },
      { id_auditoria: 6, entidad: "Trabajo", id_entidad: 10, accion: "ESTADO", desde_estado: "Abierto", hacia_estado: "Resuelto", usuario_id: 1, detalle: { id_queja: 100, resultado: "completado", duracionReal: 2.5 }, ip: "127.0.0.1", created_at: "2025-01-01T14:30:00Z" },
      { id_auditoria: 7, entidad: "Queja", id_entidad: 100, accion: "ESTADO", desde_estado: "Asignada", hacia_estado: "Resuelta", usuario_id: 1, detalle: { id_trabajo: 10, resultado: "completado" }, ip: "127.0.0.1", created_at: "2025-01-01T14:30:00Z" },
      { id_auditoria: 8, entidad: "Queja", id_entidad: 100, accion: "CERRAR", desde_estado: "Resuelta", hacia_estado: "Cerrada", usuario_id: 1, detalle: { id_clavecierre: 1, fechaok: "2025-01-01 15:00:00" }, ip: "127.0.0.1", created_at: "2025-01-01T15:00:00Z" },
      { id_auditoria: 9, entidad: "Queja", id_entidad: 100, accion: "COMPLETAR", desde_estado: "Cerrada", hacia_estado: "Completada", usuario_id: 1, detalle: { consumoRegistrado: true, declaracionSinMateriales: false }, ip: "127.0.0.1", created_at: "2025-01-01T16:00:00Z" },
    ];
    sequelize.query.mockImplementation((sql) => {
      if (sql.includes("FROM tb_auditoria")) {
        return Promise.resolve(auditoriaMock);
      }
      return Promise.resolve([]);
    });

    // Mock pruebas - prueba que transicionó Abierta → Probada → Resuelta
    const pruebasMock = [
      { id_prueba: 1, id_queja: 100, fecha: "2025-01-01T11:00:00Z", id_clave: 1, id_resultado: 1, id_trabajador: 5, id_cable: 1, created_at: "2025-01-01T11:00:00Z", updated_at: "2025-01-01T11:00:00Z" },
    ];
    // We need to mock the second call to sequelize.query for pruebas
    let queryCallCount = 0;
    sequelize.query.mockImplementation((sql) => {
      queryCallCount++;
      if (sql.includes("FROM tb_auditoria")) {
        return Promise.resolve(auditoriaMock);
      }
      if (sql.includes("FROM tb_prueba")) {
        return Promise.resolve(pruebasMock);
      }
      if (sql.includes("FROM tb_trabajo")) {
        return Promise.resolve([
          { id_trabajo: 10, id_queja: 100, fecha: "2025-01-01T12:00:00Z", estado: "Resuelto", probador: 5, observaciones: "Test completado", duracionReal: 2.5, created_at: "2025-01-01T12:00:00Z", updated_at: "2025-01-01T14:30:00Z" },
        ]);
      }
      return Promise.resolve([]);
    });

    const result = await getHistorial("telefono", 1, { models });

    expect(result.entidad).toBe("telefono");
    expect(result.id).toBe(1);

    // Debe tener eventos de auditoría (9 transiciones)
    const auditoriaEventos = result.eventos.filter((e) => e.tipo === "auditoria");
    expect(auditoriaEventos.length).toBeGreaterThanOrEqual(8); // Al menos las 8 transiciones clave

    // Debe tener eventos de prueba
    const pruebaEventos = result.eventos.filter((e) => e.tipo === "prueba");
    expect(pruebaEventos.length).toBe(1);
    expect(pruebaEventos[0].id_prueba).toBe(1);
    expect(pruebaEventos[0].id_clave).toBe(1);

    // Debe tener eventos de trabajo
    const trabajoEventos = result.eventos.filter((e) => e.tipo === "trabajo");
    expect(trabajoEventos.length).toBe(1);
    expect(trabajoEventos[0].id_trabajo).toBe(10);
    expect(trabajoEventos[0].duracionReal).toBe(2.5);

    // Verificar orden cronológico (más reciente primero)
    const fechas = result.eventos.map((e) => new Date(e.fecha).getTime());
    for (let i = 1; i < fechas.length; i++) {
      expect(fechas[i - 1]).toBeGreaterThanOrEqual(fechas[i]);
    }

    // Verificar transiciones clave están presentes
    const transiciones = auditoriaEventos.map((e) => `${e.desde_estado || "—"}→${e.hacia_estado || e.accion}`);
    expect(transiciones).toContain("—→Abierta"); // Creación (primera transición hacia Abierta)
    expect(transiciones).toContain("Abierta→Probada");
    expect(transiciones).toContain("Probada→Resuelta");
    expect(transiciones).toContain("Resuelta→Asignada");
    expect(transiciones).toContain("Abierto→Resuelto"); // Trabajo
    expect(transiciones).toContain("Asignada→Resuelta");
    expect(transiciones).toContain("Resuelta→Cerrada");
    expect(transiciones).toContain("Cerrada→Completada");
  });
});

describe("Historial endpoints (supertest)", () => {
  beforeEach(() => {
    models.Telefono.findByPk.mockResolvedValue(null);
    models.Linea.findByPk.mockResolvedValue(null);
    models.Pizarra.findByPk.mockResolvedValue(null);
    sequelize.query.mockResolvedValue([]);
  });

  it("GET /api/mp/telefono/:id/historial → 404 si no existe", async () => {
    const res = await request(app).get("/api/mp/telefono/999/historial");
    expect(res.status).toBe(404);
  });

  it("GET /api/mp/linea/:id/historial → 404 si no existe", async () => {
    const res = await request(app).get("/api/mp/linea/999/historial");
    expect(res.status).toBe(404);
  });

  it("GET /api/mp/pizarra/:id/historial → 404 si no existe", async () => {
    const res = await request(app).get("/api/mp/pizarra/999/historial");
    expect(res.status).toBe(404);
  });

  it("GET /api/mp/telefono/:id/historial → 200 con entidad vacía", async () => {
    const telefonoMock = mockModelInstance({ id_telefono: 1, telefono: "1234567" });
    models.Telefono.findByPk.mockResolvedValue(telefonoMock);
    models.Queja.findAll.mockResolvedValue([]);
    models.Movimiento.findAll.mockResolvedValue([]);
    models.Recorrido.findAll.mockResolvedValue([]);

    const res = await request(app).get("/api/mp/telefono/1/historial?limit=5");
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.entidad).toBe("telefono");
    expect(res.body.data.id).toBe("1");
    expect(Array.isArray(res.body.data.eventos)).toBe(true);
    expect(models.Queja.findAll).toHaveBeenCalledWith(
      expect.objectContaining({ limit: 5 })
    );
  });
});
