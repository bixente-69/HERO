// 06_PERSONAJES · ataque_ficha.js
// R13 (23/12/2026): la carta de Galaden da 2 dados con el arco y 1 con «enemigos adyacentes (daga)». Con el arco en la mano, la ficha
// enseña las dos cifras; antes ponía solo «2» y de cerca se tiraban otros. Lógica pura, sin DOM.

import { buscarEntrada } from './catalogo.js';
import { claseAdmite } from './equipo.js';
import { cifraDeArma } from './recalcular.js';

const deDistancia = (e) => e?.alcance === 'distancia' || e?.no_adyacente === true;
const esArma = (e) => e?.categoria === 'arma' || e?.slot === 'arma';

/**
 * Texto del ataque para la ficha, o null si basta con el número.
 * @param {object} porModalidad cifras de la carta { distancia, cuerpo_a_cuerpo }
 * @param {string|null} enMano arma empuñada
 * @param {string[]} llevadas armas que lleva y puede usar; de cerca se usa la primera por orden de id, igual que al atacar
 * @param {(ref: string) => object|null} buscar entrada del catálogo
 */
export function textoAtaqueFicha(porModalidad, enMano, llevadas, buscar) {
  const lejos = porModalidad?.distancia;
  const carta = porModalidad?.cuerpo_a_cuerpo;
  if (!Number.isInteger(lejos) || !Number.isInteger(carta) || !enMano) return null;
  const arma = buscar(enMano);
  if (!arma || !esArma(arma) || !deDistancia(arma) || cifraDeArma(arma) !== null) return null;
  const otra = llevadas.filter((ref) => ref !== enMano).sort().map(buscar)
    .find((e) => e && esArma(e) && !deDistancia(e) && cifraDeArma(e) > 0);
  const cerca = otra ? cifraDeArma(otra) : carta;
  return `${lejos} a distancia · ${cerca} cuerpo a cuerpo`;
}

/** Lo mismo, a partir de la hoja del personaje: cuenta el arma de distancia que lleva puesta. */
export function textoAtaquePersonaje(personaje, catalogo) {
  const equipo = Array.isArray(personaje?.equipo) ? personaje.equipo : [];
  const buscar = (ref) => buscarEntrada(catalogo, ref);
  const carac = personaje?.caracteristicas;
  const porModalidad = carac?.actuales?.ataque_por_modalidad ?? carac?.base?.ataque_por_modalidad;
  if (!porModalidad) return null;
  const enMano = equipo.find((o) => {
    const e = o?.equipado === true ? buscar(o.ref) : null;
    return e && deDistancia(e) && cifraDeArma(e) === null;
  })?.ref ?? null;
  const llevadas = equipo.map((o) => o?.ref).filter((ref) => ref && claseAdmite(personaje, ref, catalogo));
  return textoAtaqueFicha(porModalidad, enMano, llevadas, buscar);
}
