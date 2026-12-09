/**
 * Calcula la operación inversa de una entrada de historial para deshacerla (§11).
 * @param {object} entradaHistorial - Entrada del historial del personaje.
 * @returns {object|null} Operación que revierte la acción o null si no es reversible.
 */
export function inversaDe(entradaHistorial) {
  if (!entradaHistorial || typeof entradaHistorial !== 'object') return null;

  const { tipo, campo, antes, despues } = entradaHistorial;

  if (tipo === 'ajustar') {
    if (typeof campo !== 'string' || !Number.isInteger(antes) || !Number.isInteger(despues)) return null;
    if (antes === despues) return null;
    return {
      tipo: 'ajustar',
      campo,
      delta: antes - despues,
      motivo: 'deshacer',
    };
  }

  if (tipo === 'ajustar_oro') {
    if (!Number.isInteger(antes) || !Number.isInteger(despues)) return null;
    if (antes === despues) return null;
    return {
      tipo: 'ajustar_oro',
      delta: antes - despues,
      motivo: 'deshacer',
    };
  }

  if (tipo === 'equipar') {
    if (typeof campo !== 'string' || typeof antes !== 'boolean') return null;
    return {
      tipo: 'equipar',
      objeto: campo,
      equipado: antes,
    };
  }

  return null;
}
