const { Clave } = require("../../features");
const { Op } = require("sequelize");
const apiErrors = require("../../shared/utils/apiErrors");
const { parseListParams } = require("../../shared/utils/parseListParams");
const {
  createClaveSchema,
  updateClaveSchema,
  listClaveSchema,
} = require("./clave.validation");
const validate = require("../../shared/middleware/validate");
const { logAuditoria, getClientIp } = require("../../shared/services/auditService");

// Claves del sistema protegidas (no se pueden editar ni borrar)
const CLAVES_SISTEMA_PROTEGIDAS = ["ABIERTO", "RESUELTO", "PEND"];

const ClaveController = {
  /**
   * @desc    Obtener todos los registros (CON validación Zod en query)
   * @route   GET /api/tbClave
   * @access  Public
   */
  getAll: [
    validate(listClaveSchema, "query"),
    async (req, res, next) => {
      try {
        // 🔹 1. Parsear parámetros CON parseListParams (REEMPLAZA desestructuración manual)
        const { page, limit, offset, sortBy, sortOrder, search } = parseListParams(req.query, {
          allowedSortFields: ["clave", "descripcion", "createdAt", "updatedAt"],
          defaultSort: "clave", // ← Ajustar al campo principal de Clave
          defaultOrder: "ASC",
          maxLimit: 1000,
        });

        // 🔹 2. BLINDAJE EXTRA: Fallback explícito por seguridad
        const ALLOWED_SORT = ["clave", "descripcion", "createdAt", "updatedAt"];
        const sortBySafe = ALLOWED_SORT.includes(sortBy) ? sortBy : "clave";
        const sortOrderSafe = ["ASC", "DESC"].includes(sortOrder?.toUpperCase())
          ? sortOrder.toUpperCase()
          : "ASC";

        // 🔹 3. Debug temporal (puedes quitarlo después)
        console.log("🔍 CLAVE ORDER:", {
          sortBySafe,
          sortOrderSafe,
          offset,
          limit,
        });

        // 🔹 4. Where clause
        const whereClause = {};
        if (search) {
          whereClause[Op.or] = [{ clave: { [Op.iLike]: `%${search}%` } }];
        }

        // 🔹 5. Consulta con valores 100% seguros
        const data = await Clave.findAndCountAll({
          where: whereClause,
          limit: limit, // ← Ya es número válido
          offset: offset, // ← Ya es número válido (NO parseInt)
          order: [[sortBySafe, sortOrderSafe]], // ← Strings válidos, NUNCA undefined
          distinct: true,
        });

        res.json({
          success: true,
          data: data.rows,
          pagination: {
            page,
            limit,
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
   * @route   GET /api/tbClave/:id
   * @access  Public
   */
  async getById(req, res, next) {
    try {
      const { id } = req.params;
      const data = await Clave.findByPk(id);

      if (!data) {
        return next(apiErrors.notFound("Clave"));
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
   * @route   POST /api/tbClave
   * @access  Public
   */
  create: [
    validate(createClaveSchema, "body"),
    async (req, res, next) => {
      try {
        console.log("📝 Recibido en backend:", req.body);

        // ✅ Sanitizar datos
        const sanitizedData = {
          clave: req.body.clave?.trim(),
          descripcion: req.body.descripcion?.trim(),
          valor_p:
            req.body.valor_p !== undefined && req.body.valor_p !== null
              ? parseFloat(req.body.valor_p)
              : 0,
          es_pendiente: req.body.es_pendiente === true || req.body.es_pendiente === "true",
        };

        console.log("📝 Datos sanitizados:", sanitizedData);

        const data = await Clave.create(sanitizedData);

        // Auditoría de creación
        await logAuditoria({
          entidad: "Clave",
          id_entidad: data.id_clave,
          accion: "CREATE",
          hacia_estado: data.clave,
          usuario_id: req.userId || 0,
          detalle: { descripcion: data.descripcion, es_pendiente: data.es_pendiente, valor_p: data.valor_p },
          ip: getClientIp(req),
        });

        res.status(201).json({
          success: true,
          data,
          message: "Clave creada exitosamente",
        });
      } catch (error) {
        console.error(" Error detallado:", error);

        // ✅ Mostrar error específico de Sequelize
        if (error.name === "SequelizeValidationError") {
          const mensajes = error.errors?.map((err) => `${err.path}: ${err.message}`).join(". ");
          return next(apiErrors.badRequest(mensajes));
        }

        // ✅ Error de unique constraint
        if (error.name === "SequelizeUniqueConstraintError") {
          return next(apiErrors.badRequest("La clave ya existe"));
        }

        return next(error);
      }
    },
  ],

  /**
   * @desc    Actualizar registro (CON validación Zod parcial)
   * @route   PUT /api/tbClave/:id
   * @access  Public
   */
  update: [
    validate(updateClaveSchema, "body"),
    async (req, res, next) => {
      try {
        const { id } = req.params;

        const existing = await Clave.findByPk(id);
        if (!existing) {
          return next(apiErrors.notFound("Clave"));
        }

        // INC-13: Proteger claves del sistema (ABIERTO, RESUELTO, PEND)
        if (CLAVES_SISTEMA_PROTEGIDAS.includes(existing.clave)) {
          return next(
            apiErrors.badRequest(
              `No se puede modificar la clave del sistema "${existing.clave}".`,
            ),
          );
        }

        const [affectedRows] = await Clave.update(req.body, {
          where: { id_clave: id },
        });

        if (affectedRows === 0) {
          return next(apiErrors.notFound("Clave"));
        }

        const updatedData = await Clave.findByPk(id);

        // Auditoría de actualización
        await logAuditoria({
          entidad: "Clave",
          id_entidad: parseInt(id),
          accion: "UPDATE",
          desde_estado: existing.clave,
          hacia_estado: updatedData.clave,
          usuario_id: req.userId || 0,
          detalle: { cambios: Object.keys(req.body) },
          ip: getClientIp(req),
        });

        res.json({
          success: true,
          data: updatedData,
          message: "Clave actualizado exitosamente",
        });
      } catch (error) {
        if (error.name === "SequelizeValidationError") {
          const mensajes = error.errors?.map((err) => err.message).join(". ") || error.message;
          return next(apiErrors.badRequest(mensajes));
        }

        return next(error);
      }
    },
  ],

  /**
   * @desc    Eliminar registro
   * @route   DELETE /api/tbClave/:id
   * @access  Public
   */
  async delete(req, res, next) {
    try {
      const { id } = req.params;

      const existing = await Clave.findByPk(id);
      if (!existing) {
        return next(apiErrors.notFound("Clave"));
      }

      // INC-13: Proteger claves del sistema (ABIERTO, RESUELTO, PEND)
      if (CLAVES_SISTEMA_PROTEGIDAS.includes(existing.clave)) {
        return next(
          apiErrors.badRequest(
            `No se puede eliminar la clave del sistema "${existing.clave}".`,
          ),
        );
      }

      const affectedRows = await Clave.destroy({
        where: { id_clave: id },
      });

      if (affectedRows === 0) {
        return next(apiErrors.notFound("Clave"));
      }

      // Auditoría de eliminación
      await logAuditoria({
        entidad: "Clave",
        id_entidad: parseInt(id),
        accion: "DELETE",
        desde_estado: existing.clave,
        hacia_estado: null,
        usuario_id: req.userId || 0,
        detalle: { descripcion: existing.descripcion },
        ip: getClientIp(req),
      });

      res.json({
        success: true,
        message: "Clave eliminado exitosamente",
      });
    } catch (error) {
      return next(error);
    }
  },
};

module.exports = ClaveController;

