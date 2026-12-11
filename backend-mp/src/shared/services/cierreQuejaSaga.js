const { sequelize } = require("../config/database");
const { Queja, Trabajo } = require("../../features");
const { MaterialesService } = require("./materialesService");
const { logAuditoria, getClientIp } = require("./auditService");
const logger = require("../config/logger");

class CierreQuejaSaga {
  constructor(options = {}) {
    this.materialesService = options.materialesService || new MaterialesService();
    this.timeoutMs = options.timeoutMs || 15000;
  }

  async execute(quejaId, { id_clavecierre, fechaok, userId, token, req }) {
    const t = await sequelize.transaction();
    const result = {
      success: false,
      queja: null,
      consumo: null,
      trabajos: [],
      compensacion: null,
    };

    try {
      const queja = await Queja.findByPk(quejaId, {
        attributes: ["id_queja", "estado", "id_telefono", "id_linea", "id_pizarra", "fecha"],
        transaction: t,
      });

      if (!queja) {
        result.compensacion = { motivo: "QUEJA_NO_ENCONTRADA" };
        await t.rollback();
        return result;
      }

      if (queja.estado === "Cerrada") {
        result.compensacion = { motivo: "YA_CERRADA" };
        await t.rollback();
        return result;
      }

      // 1) Solo se permite cerrar desde estado "Resuelta" (ya no desde "Probada")
      const estadosValidos = ["Resuelta"];
      if (!estadosValidos.includes(queja.estado)) {
        result.compensacion = { motivo: "ESTADO_INVALIDO", estado: queja.estado };
        await t.rollback();
        return result;
      }

      const estadoAnterior = queja.estado;

      // 2) Cerrar la queja en BD (transición Resuelta → Cerrada)
      result.queja = await this._cerrarQuejaEnDB(quejaId, { id_clavecierre, fechaok, userId, transaction: t });

      // 3) Auditar la transición Resuelta → Cerrada DENTRO de la transacción
      await logAuditoria({
        entidad: "Queja",
        id_entidad: quejaId,
        accion: "CERRAR",
        desde_estado: estadoAnterior,
        hacia_estado: "Cerrada",
        usuario_id: userId,
        detalle: { id_clavecierre, fechaok },
        ip: getClientIp(req),
        transaction: t,
      });

      // 4) Obtener trabajos asociados (error no tragado)
      const trabajos = await Trabajo.findAll({
        where: { id_queja: quejaId },
        attributes: ["id_trabajo", "probador", "fecha", "observaciones"],
        transaction: t,
      });
      result.trabajos = trabajos;

      await t.commit();

      // 5) Registrar consumo en Materials FUERA de la transacción
      // Solo si hay trabajos y se pueden obtener detalles de materiales
      if (trabajos.length > 0) {
        try {
          const consumoCreado = await this._registrarConsumosMaterials(trabajos, quejaId, userId, token);
          result.consumo = consumoCreado;
        } catch (materialesError) {
          logger.alerta("Saga: Materials service falló (post-cierre): %s", materialesError.message);
          // No compensamos el cierre ya que la queja ya está cerrada y auditada
          // El error se registra pero no revierte el estado
          result.compensacion = {
            motivo: "MATERIALES_FALLA_POST_CIERRE",
            error: materialesError.message,
            accion: "MANUAL_REQUIRED",
          };
        }
      }

      result.success = true;
      return result;
    } catch (error) {
      logger.error("Saga: Error inesperado: %s", error);
      result.compensacion = { motivo: "ERROR_INESPERADO", error: error.message };
      await t.rollback();
      return result;
    }
  }

  async _cerrarQuejaEnDB(quejaId, { id_clavecierre, fechaok, userId, transaction }) {
    const { normalizeToDbDateTime } = require("../utils/dateUtils");
    const fechaokNormalized = normalizeToDbDateTime(fechaok);

    await Queja.update(
      {
        estado: "Cerrada",
        id_clavecierre: id_clavecierre,
        fechaok: fechaokNormalized,
        updated_by: userId,
      },
      {
        where: { id_queja: parseInt(quejaId) },
        validate: false,
        individualHooks: false,
        transaction,
      },
    );

    return Queja.findByPk(quejaId, {
      include: [
        { association: "tb_clave", attributes: ["id_clave", "clave"] },
        {
          association: "tb_clave_cierre",
          attributes: ["id_clave", "clave", "es_pendiente"],
          required: false,
        },
      ],
      transaction,
    });
  }

  /**
   * Registra consumos en Materials para cada trabajo.
   * Consulta el backend de Materials para obtener las asignaciones vinculadas a cada trabajo
   * y construir los detalles reales del consumo.
   */
  async _registrarConsumosMaterials(trabajos, quejaId, userId, token) {
    const env = require("../config/env");
    const serviceUrl = env.MATERIALES_SERVICE_URL;

    let consumosCreados = [];

    for (const trabajo of trabajos) {
      // Consultar asignaciones en Materials vinculadas a este trabajo
      const asignacionesUrl = `${serviceUrl}/api/materiales/asignaciones?trabajo_id=${trabajo.id_trabajo}`;
      let asignacionesResponse;
      try {
        const response = await fetch(asignacionesUrl, {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            Authorization: token ? `Bearer ${token}` : undefined,
          },
        });
        if (!response.ok) {
          logger.alerta("Saga: No se pudieron obtener asignaciones para trabajo %s: HTTP %s", trabajo.id_trabajo, response.status);
          continue;
        }
        asignacionesResponse = await response.json();
      } catch (err) {
        logger.alerta("Saga: Error consultando asignaciones para trabajo %s: %s", trabajo.id_trabajo, err.message);
        continue;
      }

      const asignaciones = Array.isArray(asignacionesResponse) ? asignacionesResponse : (asignacionesResponse.data || []);
      if (asignaciones.length === 0) {
        logger.informacion("Saga: No hay asignaciones en Materials para trabajo %s, saltando consumo", trabajo.id_trabajo);
        continue;
      }

      // Tomar la primera asignación y usar sus detalles
      const asignacion = asignaciones[0];
      const detalles = asignacion.detalles || asignacion.Detalles || [];

      if (detalles.length === 0) {
        logger.informacion("Saga: Asignación %s para trabajo %s no tiene detalles, saltando consumo", asignacion.id_asignacion || asignacion.id, trabajo.id_trabajo);
        continue;
      }

      // Construir payload con detalles reales
      const payload = {
        id_trabajo: trabajo.id_trabajo,
        id_trabajador: trabajo.probador, // Usar probador, no id_trabajador (que no existe en modelo)
        fecha_consumo: new Date().toISOString(),
        observaciones: `Cierre de queja ${quejaId} - trabajo ${trabajo.id_trabajo}`,
        id_creado_por: userId,
        detalles: detalles.map(d => ({
          id_material: d.id_material || d.IDMaterial || d.ID,
          cantidad: d.cantidad || d.Cantidad || 0,
          costo_unitario: d.costo_unitario || d.CostoUnitario || 0,
        })),
      };

      // Registrar consumo
      try {
        const consumoUrl = `${serviceUrl}/api/materiales/consumos`;
        const response = await fetch(consumoUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: token ? `Bearer ${token}` : undefined,
          },
          body: JSON.stringify(payload),
        });

        if (!response.ok) {
          const errorText = await response.text();
          throw new Error(`HTTP ${response.status}: ${errorText}`);
        }

        const consumoCreado = await response.json();
        consumosCreados.push(consumoCreado);
        logger.informacion("Saga: Consumo registrado para trabajo %s: %s", trabajo.id_trabajo, JSON.stringify(consumoCreado));
      } catch (err) {
        logger.error("Saga: Falló registro de consumo para trabajo %s: %s", trabajo.id_trabajo, err.message);
        throw err; // Propagar error para que se capture arriba
      }
    }

    return consumosCreados.length > 0 ? consumosCreados : null;
  }
}

module.exports = { CierreQuejaSaga };