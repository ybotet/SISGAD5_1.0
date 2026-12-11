/**
 * Tabla canónica de transiciones de estado de la queja (fuente única de verdad).
 *
 * Basada en la máquina de estados del documento:
 *   Abierta --crear_prueba--> Probada
 *   Probada --crear_asignación--> Asignada
 *   Probada --prueba_resolutiva--> Resuelta
 *   Pendiente --reprobar--> Probada
 *   Pendiente --reasignar--> Asignada
 *   Asignada --resolver_completado--> Resuelta
 *   Asignada --resolver_pendiente--> Pendiente
 *   Resuelta --cerrar--> Cerrada
 *   Cerrada --completar--> Completada
 *
 * NO existen: Probada → Pendiente, Pendiente → Pendiente, Asignada → Cerrada.
 */

const TRANSICIONES = {
  Abierta: ["Probada"],
  Probada: ["Asignada", "Resuelta"],
  Pendiente: ["Probada", "Asignada"],
  Asignada: ["Resuelta", "Pendiente"],
  Resuelta: ["Cerrada"],
  Cerrada: ["Completada"],
  Completada: [], // Terminal
};

/**
 * Valida si una transición de estado es permitida según la tabla canónica.
 * Lanza AppError si la transición no es válida.
 *
 * @param {string} estadoActual - Estado actual de la queja
 * @param {string} estadoDestino - Estado al que se intenta transicionar
 * @returns {boolean} true si la transición es válida
 */
function validateStateTransition(estadoActual, estadoDestino) {
  if (!TRANSICIONES[estadoActual]?.includes(estadoDestino)) {
    const AppError = require("../../shared/utils/AppError");
    throw new AppError(`Transición inválida: ${estadoActual} → ${estadoDestino}`, 400);
  }
  return true;
}

/**
 * Devuelve la lista de estados destino permitidos desde un estado origen.
 *
 * @param {string} estadoActual - Estado actual de la queja
 * @returns {string[]} Array de estados destino permitidos (vacío si estado terminal o desconocido)
 */
function getTransicionesPermitidas(estadoActual) {
  return TRANSICIONES[estadoActual] || [];
}

module.exports = {
  TRANSICIONES,
  validateStateTransition,
  getTransicionesPermitidas,
};