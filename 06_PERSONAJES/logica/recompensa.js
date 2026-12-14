import { sinUndefined } from './comun.js';

/**
 * Sugiere una recompensa a partir del resumen de misión sin modificar el personaje (§9).
 * @param {object} personaje - Personaje para el que se sugiere la recompensa.
 * @param {object} resumenMision - Resumen de la misión con resultado, héroes y recompensa sugerida.
 * @returns {object} Recompensa con { oro, objetos, hechizos, notas?, reparto? }.
 */
export function sugerirRecompensa(personaje, resumenMision) {
  if (personaje?.estado === 'muerto') {
    return {
      oro: 0,
      objetos: [],
      hechizos: [],
      notas: 'personaje muerto',
    };
  }

  const rec = resumenMision?.recompensa_sugerida ?? {};
  let oro = Number.isInteger(rec.oro) && rec.oro >= 0 ? rec.oro : 0;
  const objetos = Array.isArray(rec.objetos) ? [...rec.objetos] : [];
  const hechizos = Array.isArray(rec.hechizos) ? [...rec.hechizos] : [];

  if (rec.reparto === 'equitativo') {
    // A1b: se divide entre los que cobran (rec.heroes); sin esa lista, entre los vivos como antes.
    const heroesVivos = Array.isArray(rec.heroes) && rec.heroes.length > 0 ? rec.heroes : resumenMision?.heroes_vivos;
    const n = Array.isArray(heroesVivos) ? heroesVivos.length : (Number.isInteger(heroesVivos) ? heroesVivos : 0);
    if (n >= 1) {
      oro = Math.floor(oro / n);
    }
  }

  return sinUndefined({
    oro,
    objetos,
    hechizos,
    notas: rec.notas,
    reparto: rec.reparto,
  });
}
