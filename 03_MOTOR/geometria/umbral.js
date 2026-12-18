// 18/12/2026 (M10 «El Castillo Misterioso», opción elegida): las puertas-umbral trasladan al CRUZARLAS, no al abrirlas.
// Una puerta es «umbral» si algún momento de la misión la tiene con `cuando: { tipo: 'puerta', al_cruzar: true }`.
// Reglas: solo héroes y aliados pueden cruzarla (los monstruos no); cruzarla es lo último de esa ruta (luego viene el salto);
// y cada uno cruza un solo umbral por turno (como dice el libro).
import { bordePuerta } from './geometria.js';

const claveBorde = (a, b) => `${a}|${b}`;

function descriptoresAlCruzar(estado) {
  const salida = [];
  for (const momento of estado?.mision?.momentos ?? []) {
    const cuando = momento?.cuando;
    if (cuando?.tipo !== 'puerta' || cuando.al_cruzar !== true) continue;
    for (const d of cuando.cualquiera_de ?? (cuando.puerta ? [cuando.puerta] : [])) salida.push(d);
  }
  return salida;
}

/** Mapa «desde|hacia» → puerta-umbral, en los dos sentidos. Vacío si la misión no tiene umbrales. */
export function umbralesDe(estado) {
  const mapa = new Map();
  const descriptores = descriptoresAlCruzar(estado);
  if (descriptores.length === 0) return mapa;
  for (const puerta of estado?.tablero?.puertas ?? []) {
    if (!descriptores.some((d) => d?.at === puerta.pos && d?.borde === puerta.borde)) continue;
    const { a, b } = bordePuerta(puerta);
    if (!a || !b) continue;
    mapa.set(claveBorde(a, b), puerta);
    mapa.set(claveBorde(b, a), puerta);
  }
  return mapa;
}

export function umbralEntre(umbrales, desde, hacia) {
  return umbrales.get(claveBorde(desde, hacia)) ?? null;
}

/** ¿Puede esta figura cruzar un umbral ahora? Héroes y aliados, y solo uno por turno. */
export function puedeCruzarUmbral(estado, figura) {
  if (!figura || (figura.bando !== 'heroe' && figura.bando !== 'aliado')) return false;
  if (estado?.turno?.actor === figura.id && estado?.turno?.movimiento?.umbral_cruzado === true) return false;
  return true;
}

/** Índice del paso de la ruta que cruza un umbral (-1 si ninguno), con la puerta. */
export function cruceDeUmbral(estado, origen, ruta) {
  const umbrales = umbralesDe(estado);
  if (umbrales.size === 0 || !Array.isArray(ruta)) return { indice: -1, puerta: null };
  for (let i = 0; i < ruta.length; i++) {
    const puerta = umbralEntre(umbrales, i === 0 ? origen : ruta[i - 1], ruta[i]);
    if (puerta) return { indice: i, puerta };
  }
  return { indice: -1, puerta: null };
}
