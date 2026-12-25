/**
 * 18/12/2026 (R7, regla de la casa: «Actualizar al continuar»).
 * Una partida guardada lleva una copia del catálogo de cuando se empezó. Al cambiar una regla de un objeto o habilidad,
 * esa partida seguía con la regla vieja mientras la ficha del héroe ya enseñaba la nueva (Catalizador arcano a distancia y
 * gratis, Ráfaga Arcana de 3 casillas al primer enemigo sin gastar la acción, en partidas empezadas antes de la 0.33.0).
 * Aquí se ponen al día SOLO las entradas de la lista: las vivas (catálogo de la app + capa del motor) sustituyen a las
 * guardadas, igual que en una partida nueva (fusionarCatalogo). Lógica pura, sin DOM.
 */

import { fusionarCatalogo } from './catalogo.js';

// Entradas cuya regla cambió después de que hubiera partidas guardadas. Al cambiar otra regla, añadir aquí su id.
export const REGLAS_AL_DIA = Object.freeze(['catalizador_arcano', 'rafaga_arcana',
  'hechizo_miedo', 'hechizo_dominacion', 'hechizo_invocar_muertos_vivientes', 'pocion_heroica_luna']);

// 25/12/2026: reglas que no existían cuando se guardó la partida. Se añaden si la partida tiene esa carta en su catálogo.
export const REGLAS_NUEVAS = Object.freeze(['tesoro_pocion_curativa', 'tesoro_pocion_fuerza',
  'tesoro_pocion_defensa', 'tesoro_pocion_heroica', 'pocion_curativa',
  'pocion_elfica_curacion', 'tesoro_pocion_calidez_horror', 'tesoro_pocion_resistencia_magica_horror']);

const esObjeto = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

function igual(a, b) {
  if (Object.is(a, b)) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) return a.length === b.length && a.every((v, i) => igual(v, b[i]));
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => Object.hasOwn(b, k) && igual(a[k], b[k]));
}

/**
 * Pone al día, en sitio, las entradas `ids` de `catalogo` (el de estado.datos.catalogo de una partida guardada).
 * Solo toca entradas que la partida ya tenga (no añade objetos ni habilidades nuevos) y añade las REGLAS_NUEVAS de sus cartas.
 * @returns {string[]} ids que han cambiado (vacío si no había nada que cambiar).
 */
export function ponerReglasAlDia(catalogo, solapamiento, catalogoVivo, ids = REGLAS_AL_DIA) {
  if (!esObjeto(catalogo)) return [];
  const cambiadas = new Set();
  const equipoGuardado = esObjeto(catalogo.equipo) ? catalogo.equipo : {};
  const efectosGuardados = esObjeto(catalogo.efectos_motor) ? catalogo.efectos_motor : {};
  const equipoVivo = esObjeto(catalogoVivo?.equipo) ? catalogoVivo.equipo : {};

  // Mismo cálculo que una partida nueva: entrada de equipo viva (o la guardada si la app no la tiene) + capa del motor.
  const base = { equipo: {} };
  for (const id of ids) {
    if (!Object.hasOwn(equipoGuardado, id)) continue;
    base.equipo[id] = structuredClone(esObjeto(equipoVivo[id]) ? equipoVivo[id] : equipoGuardado[id]);
  }
  const fresco = fusionarCatalogo(base, solapamiento);

  for (const id of ids) {
    if (Object.hasOwn(equipoGuardado, id) && esObjeto(fresco.equipo?.[id]) && !igual(equipoGuardado[id], fresco.equipo[id])) {
      equipoGuardado[id] = structuredClone(fresco.equipo[id]);
      cambiadas.add(id);
    }
    if (Object.hasOwn(efectosGuardados, id) && esObjeto(fresco.efectos_motor?.[id]) && !igual(efectosGuardados[id], fresco.efectos_motor[id])) {
      efectosGuardados[id] = structuredClone(fresco.efectos_motor[id]);
      cambiadas.add(id);
    }
  }
  for (const id of REGLAS_NUEVAS) {
    const laTiene = Object.entries(catalogo).some(([seccion, v]) => seccion !== 'efectos_motor' && esObjeto(v) && Object.hasOwn(v, id));
    if (!laTiene || Object.hasOwn(efectosGuardados, id) || !esObjeto(fresco.efectos_motor?.[id])) continue;
    if (!esObjeto(catalogo.efectos_motor)) catalogo.efectos_motor = efectosGuardados;
    efectosGuardados[id] = structuredClone(fresco.efectos_motor[id]);
    cambiadas.add(id);
  }
  return [...cambiadas];
}
