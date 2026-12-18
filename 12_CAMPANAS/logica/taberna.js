/**
 * 12_CAMPANAS/logica/taberna.js
 * Taberna entre misiones: qué héroes siguen en la campaña y cuál queda libre.
 * Lógica pura, sin DOM. Los héroes caídos no siguen (muerte definitiva, decisión 124);
 * el hueco se cubre al empezar la siguiente misión, eligiendo en «Quién juega» (07_JUGAR).
 */

import { nombreObjeto } from './nombre_objeto.js';

const ESTADO_CAIDO = 'caido';
const ESTADO_ACTIVO = 'activo';
const ESTADO_RETIRADO = 'retirado';

const nombrePieza = (pieza, catalogo) => nombreObjeto(pieza?.ref, catalogo);

function nombreLegible(codigo) {
  const original = String(codigo ?? '').trim();
  const limpio = original
    .replace(/^(pj_|heroe_)/, '')
    .replace(/_\d+$/, '')
    .replace(/[_-]+/g, ' ')
    .trim();
  // Un fragmento de una sola letra no permite deducir un nombre: en ese caso
  // es menos engañoso conservar el identificador que inventar uno.
  if (!/[\p{L}\p{N}]{2}/u.test(limpio.replace(/\s+/g, ''))) return original || 'Héroe';
  return limpio
    ? limpio.replace(/\b\p{L}/gu, (letra) => letra.toLocaleUpperCase('es'))
    : 'Héroe';
}

function nombreDeHeroe(heroeLibro, personaje, catalogo) {
  if (typeof personaje?.nombre === 'string' && personaje.nombre.trim()) return personaje.nombre.trim();
  const codigo = heroeLibro?.personaje ?? heroeLibro?.id ?? personaje?.id ?? '';
  const sinPrefijo = String(codigo).replace(/^(pj_|heroe_)/, '');
  const sinNumero = sinPrefijo.replace(/_\d+$/, '');
  const candidatos = [personaje?.heroe_base, heroeLibro?.heroe_base, sinPrefijo, sinNumero]
    .filter((base, indice, lista) => typeof base === 'string' && base && lista.indexOf(base) === indice);
  for (const base of candidatos) {
    const nombre = catalogo?.personajes?.[base]?.nombre;
    if (typeof nombre === 'string' && nombre.trim()) return nombre.trim();
  }
  return nombreLegible(codigo);
}

export function fichaTaberna(heroeLibro = {}, personaje = {}, catalogo = {}) {
  const equipo = Array.isArray(personaje?.equipo) ? personaje.equipo : [];
  const conCantidad = (pieza) => { const nombre = nombrePieza(pieza, catalogo); const n = Number.isFinite(pieza?.cantidad) ? pieza.cantidad : 1; return n > 1 ? `${nombre} ×${n}` : nombre; };
  return {
    lleva: equipo.filter((p) => p?.equipado === true).map(conCantidad),
    guarda: equipo.filter((p) => p?.equipado !== true).map(conCantidad),
    historia: (Array.isArray(personaje?.misiones_hechas) ? personaje.misiones_hechas : []).map((m) => ({ mision: m?.mision, resultado: m?.resultado, oro: m?.oro_ganado ?? 0 })),
    caida: heroeLibro?.estado === ESTADO_CAIDO ? { mision: heroeLibro?.caida?.mision, titulo: heroeLibro?.caida?.titulo } : null,
  };
}

/**
 * @param {object} libro - Libro de campaña ({ heroes: [{ personaje, estado, caida, retiro }] }).
 * @param {object[]} personajes - Documentos de personajes (para el nombre).
 * @returns {{ heroes: object[], caidos: number, hayHueco: boolean, texto: string }}
 */
export function resumenTaberna(libro, personajes = [], catalogo = {}) {
  const lista = Array.isArray(personajes) ? personajes : [];
  const prioridad = { [ESTADO_ACTIVO]: 0, [ESTADO_RETIRADO]: 1, [ESTADO_CAIDO]: 2 };
  const heroesLibro = Array.isArray(libro?.heroes) ? libro.heroes : [];
  const heroes = heroesLibro.map((h, indice) => {
    const pj = lista.find((p) => p?.id === h.personaje);
    const nombre = nombreDeHeroe(h, pj, catalogo);
    if (h.estado === ESTADO_CAIDO) {
      const donde = h.caida?.titulo ? ` en «${h.caida.titulo}»` : '';
      return {
        id: h.personaje,
        nombre,
        estado: ESTADO_CAIDO,
        texto: `${nombre} cayó${donde} y no puede seguir.`,
        indice,
      };
    }
    if (h.estado === ESTADO_RETIRADO) {
      const tras = Number.isFinite(h.retiro?.mision) ? ` tras la misión ${h.retiro.mision}` : '';
      return {
        id: h.personaje,
        nombre,
        estado: ESTADO_RETIRADO,
        texto: `${nombre} se retiró de la campaña${tras}.`,
        indice,
      };
    }
    return {
      id: h.personaje,
      nombre,
      estado: ESTADO_ACTIVO,
      texto: `${nombre} sigue en la campaña.`,
      indice,
    };
  });
  // Los resúmenes compactos heredados conservan la posición de los dos
  // integrantes. En una taberna completa agrupamos vivos, retirados y caídos.
  if (heroes.length > 2 || heroes.some((h) => h.estado === ESTADO_RETIRADO)) {
    heroes.sort((a, b) => (prioridad[a.estado] ?? 3) - (prioridad[b.estado] ?? 3) || a.indice - b.indice);
  }
  const heroesPublicos = heroes.map(({ indice: _indice, ...heroe }) => heroe);
  const caidos = heroesPublicos.filter((h) => h.estado === ESTADO_CAIDO).length;
  return {
    heroes: heroesPublicos,
    caidos,
    hayHueco: caidos > 0,
    texto: caidos > 0
      ? 'Hay un hueco en el grupo: al empezar la siguiente misión elige un héroe nuevo o guardado.'
      : 'El grupo está completo.',
  };
}
