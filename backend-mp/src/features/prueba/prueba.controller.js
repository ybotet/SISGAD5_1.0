const { Prueba, Queja, Clave } = require("../../features");
const { Op } = require("sequelize");
const { sequelize } = require("../../shared/config/database");
const { addFlowEntry, removeFlowEntry } = require("../../utils/quejaFlow");
const apiErrors = require("../../shared/utils/apiErrors");
const {
  createPruebaSchema,
  updatePruebaSchema,
  listPruebaSchema,
} = require("./prueba.validation");
const validate = require("../../shared/middleware/validate");
const { normalizeToDbDateTime } = require("../../shared/utils/dateUtils");
const { logAuditoria, getClientIp } = require("../../shared/services/auditService");

const PruebaController = {
  /**
   * @desc    Obtener todos los registros (CON validación Zod en query)
   * @route   GET /api/tbPrueba
   * @access  Public
   */
  getAll: [
    validate(listPruebaSchema, "query"),
    async (req, res, next) => {
      try {
        const { page, limit, sortBy, sortOrder, search } = req.query;

        const offset = (page - 1) * limit;

        // Construir where clause para búsqueda
        const whereClause = {};
        if (search) {
          // Prueba solo tiene IDs y fechas, buscar por ID si es número
          if (!isNaN(search)) {
            const searchNum = parseInt(search);
            whereClause[Op.or] = [
              { id_prueba: searchNum },
              { id_resultado: searchNum },
              { id_trabajador: searchNum },
              { id_cable: searchNum },
              { id_clave: searchNum },
              { id_queja: searchNum },
            ];
          }
        }

        // Forzar valores seguros (nunca undefined/NaN)
        const ALLOWED_SORT = [
          "id_prueba",
          "fecha",
          "id_resultado",
          "id_trabajador",
          "id_cable",
          "id_clave",
          "id_queja",
          "created_at",
          "updated_at",
        ];
        const sortByRaw = req.query.sortBy;
        const sortByValue =
          typeof sortByRaw === "string" && ALLOWED_SORT.includes(sortByRaw)
            ? sortByRaw
            : "createdAt";

        const sortOrderRaw = req.query.sortOrder;
        const sortOrderValue =
          typeof sortOrderRaw === "string" &&
          ["ASC", "DESC"].includes(sortOrderRaw.toUpperCase())
            ? sortOrderRaw.toUpperCase()
            : "DESC";

        const data = await Prueba.findAndCountAll({
          where: whereClause,
          limit: parseInt(limit),
          offset: parseInt(offset),
          order: [[sortByValue, sortOrderValue]],
        });

        res.json({
          success: true,
          data: data.rows,
          pagination: {
            page: parseInt(page),
            limit: parseInt(limit),
            total: data.count,
            pages: Math.ceil(data.count / limit),
          },
        });
      } catch (error) {
        return next(error);
      }
    },
  ],

  /**
   * @desc    Obtener un registro por ID
   * @route   GET /api/tbPrueba/:id
   * @access  Public
   */
  async getById(req, res, next) {
    try {
      const { id } = req.params;
      const data = await Prueba.findByPk(id);

      if (!data) {
        return next(apiErrors.notFound("Prueba"));
      }

      res.json({
        success: true,
        data,
      });
    } catch (error) {
      return next(error);
    }
  },

  /**
   * @desc    Crear nuevo registro (CON validación Zod en body)
   * @route   POST /api/tbPrueba
   * @access  Public
   */
  create: [
    validate(createPruebaSchema, "body"),
    async (req, res, next) => {
      const t = await sequelize.transaction();
      try {
        const payload = { ...req.body };

        if (payload.fecha) {
          payload.fecha = normalizeToDbDateTime(payload.fecha);
        }

        // 1) Validar la queja y su estado actual.
        // Solo se puede crear prueba si la queja está en Abierta o Pendiente.
        // Estados prohibidos: Asignada, Resuelta, Cerrada, Completada.
        const queja = await Queja.findByPk(payload.id_queja, { transaction: t });
        if (!queja) {
          await t.rollback();
          return next(apiErrors.notFound("Queja"));
        }
        const estadoAnterior = queja.estado;
        const estadosPermitidos = ["Abierta", "Pendiente"];
        if (!estadosPermitidos.includes(estadoAnterior)) {
          await t.rollback();
          return next(
            apiErrors.conflict(
              `La queja está en estado "${estadoAnterior}"; solo se pueden añadir pruebas en estados Abierta o Pendiente.`,
            ),
          );
        }

        // 2) Crear la prueba.
        const data = await Prueba.create(payload, { transaction: t });

        // 3) Actualizar la queja: estado -> Probada, id_clave = id_clave_prueba
        await Queja.update(
          { estado: "Probada", id_clave: data.id_clave },
          { where: { id_queja: data.id_queja }, transaction: t },
        );

        // 4) Auditar la transición Abierta/Pendiente -> Probada
        const detalleBase = { id_prueba: data.id_prueba };
        await logAuditoria({
          entidad: "Queja",
          id_entidad: data.id_queja,
          accion: "ESTADO",
          desde_estado: estadoAnterior,
          hacia_estado: "Probada",
          usuario_id: req.userId,
          detalle: detalleBase,
          ip: getClientIp(req),
          transaction: t,
        });

        // 5) Consultar la clave de la prueba para verificar es_pendiente
        const clavePrueba = await Clave.findByPk(data.id_clave, { transaction: t });

        // 6) Si la clave NO es pendiente (es_pendiente === false), la prueba resolvió la queja.
        //    Ejecutar segunda transición inmediata: Probada -> Resuelta
        if (clavePrueba && clavePrueba.es_pendiente === false) {
          await Queja.update(
            { estado: "Resuelta" },
            { where: { id_queja: data.id_queja }, transaction: t },
          );

          // Auditar la transición Probada -> Resuelta
          await logAuditoria({
            entidad: "Queja",
            id_entidad: data.id_queja,
            accion: "ESTADO",
            desde_estado: "Probada",
            hacia_estado: "Resuelta",
            usuario_id: req.userId,
            detalle: detalleBase,
            ip: getClientIp(req),
            transaction: t,
          });
        }

        // 6b) Actualizar flujo de la queja (solo si id_queja existe)
        if (data.id_queja) {
          await addFlowEntry(data.id_queja, data.id_clave, data.fecha);
        }

        await t.commit();

        // Recargar la queja para devolver su estado final
        const quejaFinal = await Queja.findByPk(data.id_queja);

        res.status(201).json({
          success: true,
          data: {
            prueba: data,
            queja: quejaFinal,
          },
          message: "Prueba creado exitosamente",
        });
      } catch (error) {
        await t.rollback();
        if (error.name === "SequelizeValidationError") {
          const mensaje =
            error.errors?.map((err) => err.message).join(". ") || error.message;
          return next(apiErrors.badRequest(mensaje));
        }

        return next(error);
      }
    },
  ],

  /**
   * @desc    Actualizar registro (CON validación Zod parcial)
   * @route   PUT /api/tbPrueba/:id
   * @access  Public
   */
  update: [
    validate(updatePruebaSchema, "body"),
    async (req, res, next) => {
      const t = await sequelize.transaction();
      try {
        const { id } = req.params;
        const payload = { ...req.body };
        if (payload.fecha) {
          payload.fecha = normalizeToDbDateTime(payload.fecha);
        }

        // obtener valores antiguos para mantener el flujo
        const existing = await Prueba.findByPk(id, { transaction: t });
        if (!existing) {
          await t.rollback();
          return next(apiErrors.notFound("Prueba"));
        }
        const oldQueja = existing.id_queja;
        const oldClave = existing.id_clave;
        const oldFecha = existing.fecha;

        // PROTECCIÓN: Si la prueba ya transicionó la queja (la queja ya no está en Abierta ni Pendiente),
        // no se permite modificar la prueba.
        if (oldQueja) {
          const queja = await Queja.findByPk(oldQueja, { transaction: t });
          if (queja && !["Abierta", "Pendiente"].includes(queja.estado)) {
            await t.rollback();
            return next(
              apiErrors.conflict(
                `No se puede modificar una prueba que ya ha transicionado la queja (estado actual: ${queja.estado}).`,
              ),
            );
          }
        }

        const [affectedRows] = await Prueba.update(payload, {
          where: { id_prueba: id },
          transaction: t,
        });

        if (affectedRows === 0) {
          await t.rollback();
          return next(apiErrors.notFound("Prueba"));
        }

        const updatedData = await Prueba.findByPk(id, { transaction: t });

        // si cambió alguna de las propiedades que afectan al flujo, ajustar arrays
        if (
          oldQueja &&
          (oldQueja !== updatedData.id_queja ||
            oldClave !== updatedData.id_clave ||
            oldFecha !== updatedData.fecha)
        ) {
          await removeFlowEntry(oldQueja, oldClave, oldFecha);
        }
        if (updatedData.id_queja) {
          await addFlowEntry(
            updatedData.id_queja,
            updatedData.id_clave,
            updatedData.fecha,
          );
        }

        await t.commit();

        res.json({
          success: true,
          data: updatedData,
          message: "Prueba actualizado exitosamente",
        });
      } catch (error) {
        await t.rollback();
        if (error.name === "SequelizeValidationError") {
          const mensaje =
            error.errors?.map((err) => err.message).join(". ") || error.message;
          return next(apiErrors.badRequest(mensaje));
        }

        return next(error);
      }
    },
  ],

  /**
   * @desc    Eliminar registro
   * @route   DELETE /api/tbPrueba/:id
   * @access  Public
   */
  async delete(req, res, next) {
    const t = await sequelize.transaction();
    try {
      const { id } = req.params;

      // obtener antes de borrar para limpiar flujo
      const existing = await Prueba.findByPk(id, { transaction: t });
      if (!existing) {
        await t.rollback();
        return next(apiErrors.notFound("Prueba"));
      }

      // PROTECCIÓN: Si la prueba ya transicionó la queja (la queja ya no está en Abierta ni Pendiente),
      // no se permite borrar la prueba.
      if (existing.id_queja) {
        const queja = await Queja.findByPk(existing.id_queja, { transaction: t });
        if (queja && !["Abierta", "Pendiente"].includes(queja.estado)) {
          await t.rollback();
          return next(
            apiErrors.conflict(
              `No se puede eliminar una prueba que ya ha transicionado la queja (estado actual: ${queja.estado}).`,
            ),
          );
        }
      }

      await removeFlowEntry(
        existing.id_queja,
        existing.id_clave,
        existing.fecha,
      );

      const affectedRows = await Prueba.destroy({
        where: { id_prueba: id },
        transaction: t,
      });

      await t.commit();

      res.json({
        success: true,
        message: "Prueba eliminado exitosamente",
      });
    } catch (error) {
      await t.rollback();
      return next(error);
    }
  },
};

module.exports = PruebaController;

