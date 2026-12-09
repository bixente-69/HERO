/**
 * 07_JUGAR/controlador/transporte.js — campo misión 4 (01/12/2026).
 * Una partida empezada antes de que la misión dijera qué piezas hay que llevar (los arcones del Príncipe Magnus) no trae
 * `objetivo.transporte`. Al continuar se completa desde el paquete de la misión (el de la campaña, más nuevo, o el guardado),
 * en el estado inicial y en el actual para que la repetición del registro (deshacer) siga cuadrando. Módulo puro.
 */

/** Devuelve el `transporte` del objetivo de un paquete de misión, o null. */
export function transporteDePaquete(paquete) {
  const t = paquete?.plan?.objetivo?.transporte;
  return t && typeof t === 'object' && t.pieza ? t : null;
}

/**
 * Añade `transporte` al objetivo principal de los estados dados si les falta. Devuelve true si cambió algo.
 * Ajusta también el progreso guardado (0/N) para que coincida con lo que calcula el motor al repetir el registro.
 */
export function completarTransporte(estados, transporte) {
  if (!transporte) return false;
  let cambio = false;
  for (const estado of estados) {
    const objetivo = estado?.mision?.objetivo;
    if (!objetivo || objetivo.transporte) continue;
    objetivo.transporte = structuredClone(transporte);
    if (objetivo.progreso && Number.isInteger(transporte.cantidad)) {
      objetivo.progreso = { hecho: 0, total: transporte.cantidad };
    }
    cambio = true;
  }
  return cambio;
}
