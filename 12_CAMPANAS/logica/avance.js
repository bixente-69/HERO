/**
 * 12_CAMPANAS/logica/avance.js
 * Consultas de avance y estado de la campaña (A8g).
 * Módulo ES puro, sin DOM, sin reloj, sin dependencias de Node.
 */

import {
  ESTADOS,
  FASES,
  ESTADOS_HEROE,
  ESTADOS_MISION,
} from './constantes.js';

/**
 * Devuelve el orden de la siguiente misión pendiente o null si no hay ninguna (§5).
 * @param {object} libro - Libro de campaña.
 * @returns {number|null} Orden de la siguiente misión o null.
 */
export function siguienteMision(libro) {
  if (!libro || typeof libro !== 'object') return null;
  if (libro.estado === 'terminada') return null;
  const pendientes = (libro.misiones ?? []).filter((m) => m.estado === ESTADOS_MISION.PENDIENTE);
  if (pendientes.length === 0) return null;

  const actualPendiente = pendientes.find((m) => m.orden === libro.actual);
  if (actualPendiente) return actualPendiente.orden;
  return pendientes[0].orden;
}

/**
 * Determina si la campaña está en condiciones de lanzar la misión actual (§5).
 * Exige fase: 'listo' y estado: 'en_curso'.
 * @param {object} libro - Libro de campaña.
 * @returns {boolean} true si se puede lanzar.
 */
export function puedeLanzar(libro) {
  if (!libro || typeof libro !== 'object') return false;
  return libro.fase === 'listo' && libro.estado === 'en_curso';
}

/**
 * Construye el resumen de la campaña para la lista de campañas en curso (§5).
 * @param {object} libro - Libro de campaña.
 * @param {object} [campana] - Documento de campaña original.
 * @param {object[]} [personajes] - Documentos de personajes para resolver nombres legibles.
 * @returns {object} { titulo, nombre, mision_actual, total, hechas, heroes, texto }.
 */
export function resumenDeCampana(libro, campana = {}, personajes = []) {
  if (!libro || typeof libro !== 'object') {
    throw new TypeError('libro debe ser un objeto');
  }
  const total = Number.isInteger(libro.misiones?.length)
    ? libro.misiones.length
    : (Number.isInteger(campana?.misiones?.length) ? campana.misiones.length : 0);
  const hechas = Array.isArray(libro.misiones)
    ? libro.misiones.filter((m) => m && m.estado === ESTADOS_MISION.HECHA).length
    : 0;
  const titulo = (typeof campana?.titulo === 'string' && campana.titulo.trim().length > 0)
    ? campana.titulo.trim()
    : ((typeof libro.campana_id === 'string' && libro.campana_id.trim().length > 0) ? libro.campana_id.trim() : 'Campaña');
  const nombre = (typeof libro.nombre === 'string' && libro.nombre.trim().length > 0)
    ? libro.nombre.trim()
    : titulo;
  const misionActual = Number.isInteger(libro.actual) && libro.actual >= 1 ? libro.actual : 1;

  const mapaPjs = new Map(
    (Array.isArray(personajes) ? personajes : [])
      .filter((p) => p && typeof p === 'object' && typeof p.id === 'string')
      .map((p) => [p.id, typeof p.nombre === 'string' && p.nombre.trim().length > 0 ? p.nombre.trim() : p.id])
  );

  const heroes = (Array.isArray(libro.heroes) ? libro.heroes : [])
    .filter((h) => h && h.estado === ESTADOS_HEROE.ACTIVO && typeof h.personaje === 'string')
    .map((h) => mapaPjs.get(h.personaje) ?? h.personaje)
    .filter((nom) => typeof nom === 'string' && nom.trim().length > 0);

  let texto;
  if (libro.estado === 'terminada') {
    texto = `Campaña completada (${hechas} de ${total} misiones)`;
  } else {
    texto = `Misión ${misionActual} de ${total} · ${hechas} completadas`;
  }

  return {
    titulo,
    nombre,
    mision_actual: misionActual,
    total,
    hechas,
    heroes,
    texto,
  };
}
