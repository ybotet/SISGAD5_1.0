"use strict";

/**
 * Migration: add CHECK constraint on tb_queja.estado to restrict values to 7 valid states
 * Valid states: Abierta, Probada, Pendiente, Asignada, Resuelta, Cerrada, Completada
 */
module.exports = {
  up: async (queryInterface, Sequelize) => {
    try {
      // First, check if the constraint already exists
      const [results] = await queryInterface.sequelize.query(`
        SELECT conname
        FROM pg_constraint
        WHERE conname = 'tb_queja_estado_check'
        AND conrelid = 'tb_queja'::regclass;
      `);

      if (results.length === 0) {
        // Add the CHECK constraint
        await queryInterface.sequelize.query(`
          ALTER TABLE tb_queja
          ADD CONSTRAINT tb_queja_estado_check
          CHECK (estado IN ('Abierta', 'Probada', 'Pendiente', 'Asignada', 'Resuelta', 'Cerrada', 'Completada'));
        `);
        console.log("✅ CHECK constraint tb_queja_estado_check añadido a tb_queja.estado");
      } else {
        console.log("✅ CHECK constraint tb_queja_estado_check ya existe");
      }
    } catch (error) {
      console.warn("⚠️ No se pudo añadir CHECK constraint tb_queja_estado_check:", error.message);
    }
  },

  down: async (queryInterface, Sequelize) => {
    try {
      await queryInterface.sequelize.query(`
        ALTER TABLE tb_queja
        DROP CONSTRAINT IF EXISTS tb_queja_estado_check;
      `);
      console.log("✅ Rollback completado: CHECK constraint tb_queja_estado_check removido");
    } catch (error) {
      console.warn("⚠️ No se pudo remover CHECK constraint:", error.message);
    }
  },
};