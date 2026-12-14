const apiErrors = require("../../shared/utils/apiErrors");
const { sequelize } = require("../../shared/config/database");

/**
 * HistorialService
 *
 * Obtiene el historial unificado de una entidad (telefono, linea o pizarra).
 * Une los eventos de tipo queja, movimiento, recorrido, auditoría (transiciones de estado),
 * pruebas (con su clave), y trabajos (con su clave y duración) relacionados a la entidad,
 * ordenados por fecha descendente.
 *
 * Relaciones usadas (definidas en src/features/index.js):
 *   - TbQueja.belongsTo(TbTelefono) / TbQueja.belongsTo(TbLinea) / TbQueja.belongsTo(TbPizarra)
 *   - TbMovimiento.belongsTo(TbTelefono) / TbMovimiento.belongsTo(TbLinea)
 *   - TbRecorrido.belongsTo(TbTelefono) / TbRecorrido.belongsTo(TbLinea)
 *   - TbAuditoria (tabla de auditoría unificada)
 *
 * Índices necesarios (ya creados por las FK en migrations):
 *   - tb_queja(id_telefono), tb_queja(id_linea), tb_queja(id_pizarra)
 *   - tb_movimiento(id_telefono), tb_movimiento(id_linea)
 *   - tb_recorrido(id_telefono), tb_recorrido(id_linea)
 *   - tb_auditoria(entidad, id_entidad)
 */

const ENTITY_CONFIG = {
  telefono: {
    entityModel: "Telefono",
    entityPk: "id_telefono",
    entityName: "telefono",
    quejaFk: "id_telefono",
    movimientoFk: "id_telefono",
    recorridoFk: "id_telefono",
  },
  linea: {
    entityModel: "Linea",
    entityPk: "id_linea",
    entityName: "linea",
    quejaFk: "id_linea",
    movimientoFk: "id_linea",
    recorridoFk: "id_linea",
  },
  pizarra: {
    entityModel: "Pizarra",
    entityPk: "id_pizarra",
    entityName: "pizarra",
    quejaFk: "id_pizarra",
    movimientoFk: null,
    recorridoFk: null,
  },
};

const normalizeFecha = (value) => {
  if (!value) return null;
  if (typeof value === "string") return value;
  return value.toISOString ? value.toISOString() : String(value);
};

const buildEvento = (item, tipo) => {
  const json = item.toJSON ? item.toJSON() : item;
  const fecha = normalizeFecha(json.created_at || json.createdAt || json.fecha);
  return {
    tipo,
    id:
      json.id_queja ||
      json.id_movimiento ||
      json.id_recorrido ||
      json.id_auditoria ||
      json.id_prueba ||
      json.id_trabajo ||
      json.id ||
      null,
    fecha,
    entidad: tipo,
    descripcion:
      json.descripcion ||
      json.motivo ||
      json.estado ||
      `Evento ${tipo} #${json.id_queja || json.id_movimiento || json.id_recorrido || json.id_auditoria || json.id_prueba || json.id_trabajo || json.id}`,
    ...json,
  };
};

const buildAuditoriaEvento = (item) => {
  const json = item.toJSON ? item.toJSON() : item;
  const fecha = normalizeFecha(json.created_at);
  return {
    tipo: "auditoria",
    id: json.id_auditoria,
    fecha,
    entidad: "auditoria",
    accion: json.accion,
    desde_estado: json.desde_estado,
    hacia_estado: json.hacia_estado,
    entidad_afectada: json.entidad,
    id_entidad_afectada: json.id_entidad,
    usuario_id: json.usuario_id,
    detalle: json.detalle,
    descripcion: `${json.entidad} #${json.id_entidad}: ${json.desde_estado || "—"} → ${json.hacia_estado || json.accion}`,
    ...json,
  };
};

const buildPruebaEvento = (item) => {
  const json = item.toJSON ? item.toJSON() : item;
  const fecha = normalizeFecha(json.fecha || json.created_at);
  return {
    tipo: "prueba",
    id: json.id_prueba,
    fecha,
    entidad: "prueba",
    id_queja: json.id_queja,
    id_clave: json.id_clave,
    id_resultado: json.id_resultado,
    id_trabajador: json.id_trabajador,
    id_cable: json.id_cable,
    descripcion: `Prueba #${json.id_prueba} (clave: ${json.id_clave || "—"}, resultado: ${json.id_resultado || "—"})`,
    ...json,
  };
};

const buildTrabajoEvento = (item) => {
  const json = item.toJSON ? item.toJSON() : item;
  const fecha = normalizeFecha(json.fecha || json.created_at);
  return {
    tipo: "trabajo",
    id: json.id_trabajo,
    fecha,
    entidad: "trabajo",
    id_queja: json.id_queja,
    estado: json.estado,
    probador: json.probador,
    observaciones: json.observaciones,
    duracionReal: json.duracionReal,
    descripcion: `Trabajo #${json.id_trabajo} (estado: ${json.estado || "—"}, duracion: ${json.duracionReal != null ? json.duracionReal + "h" : "—"})`,
    ...json,
  };
};

const getHistorial = async (tipoEntidad, id, { limit = 50, models } = {}) => {
  const config = ENTITY_CONFIG[tipoEntidad];
  if (!config) {
    throw apiErrors.badRequest(`Tipo de entidad no soportado: ${tipoEntidad}`);
  }

  // Usar modelos pasados por parámetro o importados del scope del módulo
  const modelMap = models
    ? { telefono: models.Telefono, linea: models.Linea, pizarra: models.Pizarra }
    : {
        telefono: require("../telefono/telefono.model"),
        linea: require("../linea/linea.model"),
        pizarra: require("../pizarra/pizarra.model"),
      };
  const EntityModel = modelMap[tipoEntidad];
  const Queja = models && models.Queja ? models.Queja : require("../queja/queja.model");
  const Movimiento =
    models && models.Movimiento ? models.Movimiento : require("../movimiento/movimiento.model");
  const Recorrido =
    models && models.Recorrido ? models.Recorrido : require("../recorrido/recorrido.model");
  const Prueba = models && models.Prueba ? models.Prueba : require("../prueba/prueba.model");
  const Trabajo = models && models.Trabajo ? models.Trabajo : require("../trabajo/trabajo.model");

  // Nota: los modelos importados con require() son funciones factory que necesitan
  // sequelize. En producción, se instancian una sola vez en src/features/index.js.
  // Aquí los usamos directamente asumiendo que ya están instanciados (patrón de
  // este proyecto donde los modelos se exportan ya instanciados desde index.js).
  // Para tests, pasar los modelos mockeados vía parámetro 'models'.

  // Verificar que la entidad exista
  const entidad = await EntityModel.findByPk(id, { attributes: [config.entityPk] });
  if (!entidad) {
    throw apiErrors.notFound(`${config.entityName} con id ${id} no encontrada`);
  }

  const promises = [];

  // 1. Quejas (siempre aplica)
  promises.push(
    Queja.findAll({
      where: { [config.quejaFk]: id },
      attributes: [
        "id_queja",
        "fecha",
        "estado",
        "prioridad",
        "reportado_por",
        "created_at",
        "updated_at",
      ],
      limit,
    }).then((rows) => rows.map((r) => buildEvento(r, "queja"))),
  );

  // 2. Movimientos (solo telefono y linea)
  if (config.movimientoFk) {
    promises.push(
      Movimiento.findAll({
        where: { [config.movimientoFk]: id },
        attributes: [
          "id_movimiento",
          "fecha",
          "motivo",
          "os",
          "created_at",
          "updated_at",
        ],
        limit,
      }).then((rows) => rows.map((r) => buildEvento(r, "movimiento"))),
    );
  }

  // 3. Recorridos (solo telefono y linea)
  if (config.recorridoFk) {
    promises.push(
      Recorrido.findAll({
        where: { [config.recorridoFk]: id },
        attributes: [
          "id_recorrido",
          "numero",
          "par",
          "terminal",
          "createdAt",
          "updatedAt",
        ],
        limit,
      }).then((rows) => rows.map((r) => buildEvento(r, "recorrido"))),
    );
  }

  // 4. Auditoría (transiciones de estado) - para todas las entidades
  promises.push(
    sequelize
      .query(
        `
        SELECT id_auditoria, entidad, id_entidad, accion, desde_estado, hacia_estado,
               usuario_id, detalle, ip, created_at
        FROM tb_auditoria
        WHERE (entidad = 'Queja' AND id_entidad IN (
          SELECT id_queja FROM tb_queja WHERE ${config.quejaFk} = $1
        )) OR (entidad = 'Trabajo' AND id_entidad IN (
          SELECT id_trabajo FROM tb_trabajo WHERE id_queja IN (
            SELECT id_queja FROM tb_queja WHERE ${config.quejaFk} = $1
          )
        )) OR (entidad = 'Prueba' AND id_entidad IN (
          SELECT id_prueba FROM tb_prueba WHERE id_queja IN (
            SELECT id_queja FROM tb_queja WHERE ${config.quejaFk} = $1
          )
        ))
        ORDER BY created_at DESC
        LIMIT $2
      `,
        { bind: [id, limit], type: sequelize.QueryTypes.SELECT },
      )
      .then((rows) => rows.map((r) => buildAuditoriaEvento(r))),
  );

  // 5. Pruebas con su clave (solo para telefono y linea - están asociadas a quejas)
  promises.push(
    sequelize
      .query(
        `
        SELECT p.id_prueba, p.id_queja, p.fecha, p.id_clave, p.id_resultado,
               p.id_trabajador, p.id_cable, p.created_at, p.updated_at
        FROM tb_prueba p
        JOIN tb_queja q ON p.id_queja = q.id_queja
        WHERE q.${config.quejaFk} = $1
        ORDER BY p.created_at DESC
        LIMIT $2
      `,
        { bind: [id, limit], type: sequelize.QueryTypes.SELECT },
      )
      .then((rows) => rows.map((r) => buildPruebaEvento(r))),
  );

  // 6. Trabajos con su clave y duración (solo para telefono y linea)
  promises.push(
    sequelize
      .query(
        `
        SELECT t.id_trabajo, t.id_queja, t.fecha, t.estado, t.probador,
               t.observaciones, t.duracionReal, t.created_at, t.updated_at
        FROM tb_trabajo t
        JOIN tb_queja q ON t.id_queja = q.id_queja
        WHERE q.${config.quejaFk} = $1
        ORDER BY t.created_at DESC
        LIMIT $2
      `,
        { bind: [id, limit], type: sequelize.QueryTypes.SELECT },
      )
      .then((rows) => rows.map((r) => buildTrabajoEvento(r))),
  );

  const results = await Promise.all(promises);

  // Unir y ordenar por fecha descendente
  const eventos = results.flat().sort((a, b) => {
    const fa = new Date(a.fecha || 0).getTime();
    const fb = new Date(b.fecha || 0).getTime();
    return fb - fa;
  });

  // Aplicar paginación final sobre el array unido
  const eventosPaginados = eventos.slice(0, limit);

  return {
    entidad: config.entityName,
    id,
    total: eventos.length,
    eventos: eventosPaginados,
  };
};

module.exports = { getHistorial, ENTITY_CONFIG };
