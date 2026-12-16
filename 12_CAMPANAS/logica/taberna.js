/**
 * 12_CAMPANAS/logica/taberna.js
 * Taberna entre misiones: qué héroes siguen en la campaña y cuál queda libre.
 * Lógica pura, sin DOM. Los héroes caídos no siguen (muerte definitiva, decisión 124);
 * el hueco se cubre al empezar la siguiente misión, eligiendo en «Quién juega» (07_JUGAR).
 */

const ESTADO_CAIDO = 'caido';
const ESTADO_ACTIVO = 'activo';
const ESTADO_RETIRADO = 'retirado';

/**
 * @param {object} libro - Libro de campaña ({ heroes: [{ personaje, estado, caida, retiro }] }).
 * @param {object[]} personajes - Documentos de personajes (para el nombre).
 * @returns {{ heroes: object[], caidos: number, hayHueco: boolean, texto: string }}
 */
export function resumenTaberna(libro, personajes = []) {
  const lista = Array.isArray(personajes) ? personajes : [];
  const heroes = (Array.isArray(libro?.heroes) ? libro.heroes : []).map((h) => {
    const pj = lista.find((p) => p?.id === h.personaje);
    const nombre = typeof pj?.nombre === 'string' && pj.nombre ? pj.nombre : h.personaje;
    if (h.estado === ESTADO_CAIDO) {
      const donde = h.caida?.titulo ? ` en «${h.caida.titulo}»` : '';
      return {
        id: h.personaje,
        nombre,
        estado: ESTADO_CAIDO,
        texto: `${nombre} cayó${donde} y no puede seguir.`,
      };
    }
    if (h.estado === ESTADO_RETIRADO) {
      const tras = Number.isFinite(h.retiro?.mision) ? ` tras la misión ${h.retiro.mision}` : '';
      return {
        id: h.personaje,
        nombre,
        estado: ESTADO_RETIRADO,
        texto: `${nombre} se retiró de la campaña${tras}.`,
      };
    }
    return {
      id: h.personaje,
      nombre,
      estado: ESTADO_ACTIVO,
      texto: `${nombre} sigue en la campaña.`,
    };
  });
  const caidos = heroes.filter((h) => h.estado === ESTADO_CAIDO).length;
  return {
    heroes,
    caidos,
    hayHueco: caidos > 0,
    texto: caidos > 0
      ? 'Hay un hueco en el grupo: al empezar la siguiente misión elige un héroe nuevo o guardado.'
      : 'El grupo está completo.',
  };
}
