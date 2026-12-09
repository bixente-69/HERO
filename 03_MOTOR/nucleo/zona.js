import { compararCasillas } from './coordenadas.js';
import { elementoPorRef } from './estado.js';
import { bordePuerta, casillasDeSala, salaDe } from '../geometria/geometria.js';
import { casillasVisibles, lineaDeVision } from '../geometria/vision.js';

/**
 * Calcula la zona de búsqueda para una figura según ESPECIFICACION_A3b §7:
 * - Si está en sala: todas las casillas de esa sala (casillasDeSala).
 * - Si está en pasillo: casillas de pasillo con línea de visión desde la figura
 *   (casillasVisibles con ignorarFiguras: true, más su propia casilla).
 * Devuelve { sala: id|null, casillas: [casillas ordenadas por columna y fila] }.
 */
export function zonaDeBusqueda(estado, figura) {
  const geom = estado?.datos?.geometria;
  if (!geom || !figura?.pos) {
    return { sala: null, casillas: [] };
  }

  const idSala = salaDe(geom, figura.pos);
  if (idSala !== null) {
    const casillas = casillasDeSala(geom, idSala);
    return {
      sala: idSala,
      casillas: [...casillas].sort(compararCasillas),
    };
  }

  // Ninguna figura tapa el tramo de pasillo que se registra (campo 30/11/2026: Galaden en F10 escondía a Brynn,
  // en D10, el foso de G10). Los monstruos ya no tapaban (MAPA-24); un compañero tampoco debe. Paredes, puertas
  // cerradas, muebles y casillas bloqueadas siguen cortando la vista.
  const visibles = casillasVisibles(estado, figura.pos, { ignorarFiguras: true });
  const conjunto = new Set(visibles.filter((c) => salaDe(geom, c) === null));
  conjunto.add(figura.pos);

  return {
    sala: null,
    casillas: [...conjunto].sort(compararCasillas),
  };
}

/**
 * Determina si una trampa o puerta se encuentra en la zona de búsqueda:
 * - Trampas: por su posición (pos).
 * - Puertas: por su posición (pos) o por la casilla del lado opuesto de su borde.
 */
export function enZona(zona, estado, elemento) {
  if (!zona || !Array.isArray(zona.casillas) || !elemento) {
    return false;
  }

  let elem = elemento;
  if (typeof elemento === 'string' && estado?.tablero) {
    elem = elementoPorRef(estado.tablero.trampas, elemento)
        ?? elementoPorRef(estado.tablero.puertas, elemento)
        ?? elemento;
  }
  if (typeof elem !== 'object' || elem === null) {
    return false;
  }

  const casillas = new Set(zona.casillas);
  if (elem.pos && casillas.has(elem.pos)) {
    return true;
  }

  if (elem.borde) {
    const { b } = bordePuerta(elem);
    if (b && casillas.has(b)) {
      return true;
    }
  }

  return false;
}

/**
 * Devuelve los ids de figuras con bando 'monstruo', vivas, con posición,
 * no ocultas y con línea de visión directa desde la figura observadora.
 */
export function monstruosALaVista(estado, figura) {
  if (!figura?.pos) {
    return [];
  }

  const figuras = estado?.figuras ?? [];
  const encontrados = [];

  for (const candidata of figuras) {
    if (!candidata || candidata.id === figura.id) continue;
    if (candidata.bando !== 'monstruo') continue;
    if (candidata.vivo === false) continue;
    if (candidata.pos == null) continue;
    if (candidata.oculto === true) continue;

    const los = lineaDeVision(estado, figura.pos, candidata.pos);
    if (los.visible) {
      encontrados.push(candidata.id);
    }
  }

  return encontrados;
}
