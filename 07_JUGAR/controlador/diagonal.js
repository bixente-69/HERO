/**
 * 07_JUGAR/controlador/diagonal.js
 * Enemigos que tocan al actor SOLO por una esquina (A8o, 22/11/2026).
 *
 * Regla del reglamento (DESHERO RULES, «Algunas Armas te permiten atacar en diagonal… la mayoría no»): quien lleva un arma
 * normal solo golpea a quien tiene pegado por un lado (arriba, abajo, izquierda o derecha). Un enemigo en diagonal NO se puede
 * atacar; hay que moverse a una casilla contigua. La pantalla lo explica en vez de decir «no hay ningún enemigo al alcance».
 *
 * Módulo puro: sin DOM, sin reloj, sin dependencias salvo la geometría de `mapa.js`.
 */

import { parseCasilla, casillasDePieza } from './mapa.js';

function celdasDe(figura) {
  return casillasDePieza(figura).map(parseCasilla).filter(Boolean);
}

/**
 * Monstruos vivos y visibles (los mismos que dibuja el mapa) que están en diagonal al actor y NO pegados por un lado.
 * @param {object} estado Estado de la partida.
 * @param {string} actorId Id del héroe o aliado.
 * @returns {Array<object>} Figuras del estado (sin copiar), ordenadas por id.
 */
export function enemigosEnDiagonal(estado, actorId) {
  const figuras = Array.isArray(estado?.figuras) ? estado.figuras : [];
  const actor = figuras.find((f) => f?.id === actorId);
  if (!actor || actor.vivo === false || actor.pos == null || actor.bando === 'monstruo') return [];
  const mias = celdasDe(actor);
  if (mias.length === 0) return [];

  const resultado = [];
  for (const f of figuras) {
    if (!f || f.id === actor.id || f.bando !== 'monstruo' || f.vivo === false || f.pos == null || f.oculto === true) continue;
    const suyas = celdasDe(f);
    let porLado = false;
    let porEsquina = false;
    for (const a of mias) {
      for (const b of suyas) {
        const dc = Math.abs(a.c - b.c);
        const dr = Math.abs(a.r - b.r);
        if (dc + dr === 1) porLado = true;
        else if (dc === 1 && dr === 1) porEsquina = true;
      }
    }
    if (porEsquina && !porLado) resultado.push(f);
  }
  return resultado.sort((x, y) => String(x.id).localeCompare(String(y.id)));
}
