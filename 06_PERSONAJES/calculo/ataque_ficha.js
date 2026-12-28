// 06_PERSONAJES · ataque_ficha.js — Lo que lleva puesto y los dados de ataque que da. Lógica pura, sin DOM.
// R13 (23/12/2026): la ficha enseña las dos cifras, a distancia y de cerca. R14 (23/12/2026): cada una sale del arma puesta en su
// hueco, con las partes que la forman, y son los dados que se tiran en la partida (03_MOTOR/nucleo/equipo.js, `dadosDeEquipo`).

import { dadosDeCercaQueDa, dadosSinArma, esDeUsoPermanente, esHuecoDeArma, huecoDe, nombreSinArma, piezasPuestas } from '../../05_NUCLEO/src/huecos.js';
import { esEntero } from '../logica/util.js';
import { buscarEntrada } from './catalogo.js';

// 16/12/2026: un artefacto que es un arma («Arma: … tiras 3 Dados de Ataque», Espada de Rey) escribe su cifra en `bonus.ataque_dados`
// (o `bonus.dados_ataque`). Esa cifra es el TOTAL del arma, como la de una espada de la tienda: no se suma a la carta.
export function cifraDeArma(entrada) {
  if (!entrada) return null;
  if (entrada.categoria === 'arma' && esEntero(entrada.ataque_dados)) return entrada.ataque_dados;
  if (esEntero(entrada.ataque_dados) && entrada.categoria !== 'armadura') return entrada.ataque_dados;
  if (esEntero(entrada.bonus?.ataque_dados)) return entrada.bonus.ataque_dados;
  if (esEntero(entrada.bonus?.dados_ataque)) return entrada.bonus.dados_ataque;
  return null;
}

/** Cifra que la carta del héroe da para ese alcance, o null si no la trae. */
function cartaPara(personaje, hueco) {
  const base = personaje?.caracteristicas?.base ?? {};
  const porModalidad = base.ataque_por_modalidad ?? personaje?.caracteristicas?.actuales?.ataque_por_modalidad;
  const suya = porModalidad?.[hueco === 'lejos' ? 'distancia' : 'cuerpo_a_cuerpo'];
  if (esEntero(suya)) return suya;
  return hueco === 'lejos' ? null : (esEntero(base.ataque_dados) ? base.ataque_dados : 0);
}

/** Dados del arma en manos de este héroe, sin escudos ni ajustes. La inicial ya está contada en su carta. */
export function dadosDelArma(personaje, entrada, hueco) {
  const base = personaje?.caracteristicas?.base ?? {};
  const deCarta = esEntero(base.ataque_dados) ? base.ataque_dados : 0;
  const cifra = cifraDeArma(entrada);
  if (cifra > 0) return Array.isArray(entrada.equipo_inicial_de) && entrada.equipo_inicial_de.includes(personaje?.heroe_base) ? deCarta : cifra;
  return cartaPara(personaje, hueco) ?? deCarta;
}

const defensaDe = (e) => (esEntero(e?.defensa_dados) ? e.defensa_dados : (esEntero(e?.bonus?.defensa_dados) ? e.bonus.defensa_dados : 0));

/** Con qué se queda al ordenar un hueco que tenía varios puestos: los dados de ataque del arma, los de defensa de lo demás. */
export function dadosParaOrdenar(personaje) {
  return (entrada, ref) => {
    const hueco = huecoDe(entrada, ref);
    return esHuecoDeArma(hueco) ? dadosDelArma(personaje, entrada, hueco) : defensaDe(entrada);
  };
}

/**
 * Lo puesto que cuenta: { objetos: [{ ref, entrada, hueco, sitio }], mejorArma }. `mejorArma` es el arma en la mano: la de serie del
 * héroe si está puesta; si no, la de más dados.
 */
export function efectosEquipo(personaje, catalogo) {
  const objetos = piezasPuestas(personaje?.equipo, (ref) => buscarEntrada(catalogo, ref))
    .filter(({ entrada, hueco }) => esHuecoDeArma(hueco) || esDeUsoPermanente(entrada))
    .map(({ ref, entrada, hueco, sitio }) => ({ ref, entrada, hueco, sitio }));
  let mejorArma = null;
  let mejorAtaque = -Infinity;
  for (const { ref, entrada, hueco } of objetos) {
    if (!esHuecoDeArma(hueco)) continue;
    const deSerie = entrada.de_serie === true && entrada.equipo_inicial_de?.includes(personaje?.heroe_base);
    const dados = deSerie ? Infinity : dadosDelArma(personaje, entrada, hueco);
    if (dados > mejorAtaque) { mejorAtaque = dados; mejorArma = ref; }
  }
  return { objetos, mejorArma };
}

/**
 * Ataque de la ficha, por alcance: { cerca: { base, total, partes: [{ texto, valor }] }, lejos: lo mismo o null }.
 * `lejos` es null si no lleva puesta un arma de distancia (un arma de cerca que se puede lanzar no cuenta aquí).
 * Siempre base + suma de partes = total, y total = los dados que se tiran. Sin arma de cerca, 1 dado; el Monje, 2 (R25).
 */
export function ataquesDeFicha(personaje, catalogo) {
  const { objetos } = efectosEquipo(personaje, catalogo);
  const ajuste = personaje?.caracteristicas?.ajustes?.ataque_dados;
  const para = (hueco) => {
    const arma = objetos.find((o) => o.hueco === hueco) ?? null;
    if (hueco === 'lejos' && !arma) return null;
    const conArma = arma ? dadosDelArma(personaje, arma.entrada, hueco) : dadosSinArma(personaje?.habilidades);
    const base = cartaPara(personaje, hueco) ?? conArma;
    const partes = [];
    let total = conArma;
    if (conArma !== base) partes.push({ texto: arma ? arma.entrada.nombre ?? arma.ref : nombreSinArma(personaje?.habilidades) ?? 'Sin arma', valor: conArma - base });
    // Un escudo pesado solo lastra armas de 2 dados o más (carta del Escudo Vikingo).
    if (conArma >= 2) {
      for (const { ref, entrada, hueco: h } of objetos) {
        if (esHuecoDeArma(h) || !esEntero(entrada.penalizacion_ataque_dados)) continue;
        const resta = Math.min(total - 1, Math.abs(entrada.penalizacion_ataque_dados));
        if (resta > 0) { partes.push({ texto: entrada.nombre ?? ref, valor: -resta }); total -= resta; }
      }
    }
    if (arma && hueco === 'cerca') {
      for (const { ref, entrada } of objetos) {
        const valor = dadosDeCercaQueDa(entrada);
        if (valor > 0) { partes.push({ texto: entrada.nombre ?? ref, valor }); total += valor; }
      }
    }
    if (esEntero(ajuste) && ajuste !== 0) {
      const valor = Math.max(-total, ajuste);
      if (valor !== 0) { partes.push({ texto: 'Ajuste manual', valor }); total += valor; }
    }
    return { base, total, partes };
  };
  return { cerca: para('cerca'), lejos: para('lejos') };
}

/**
 * La cifra única de ataque de una hoja guardada. Sin arma en la mano se cuenta de nuevo (28/12/2026): una hoja guardada antes de un cambio
 * de reglas (R25; el Monje, 2) traería la de antes, que era la de su carta. Cualquier otra cifra, con arma o sin catálogo, se respeta.
 */
export function ataqueGuardadoAlDia(personaje, catalogo) {
  const guardada = personaje?.caracteristicas?.actuales?.ataque_dados;
  const { ajustes = {} } = personaje?.caracteristicas ?? {};
  const deAntes = Math.max(0, (cartaPara(personaje, 'cerca') ?? 0) + (esEntero(ajustes.ataque_dados) ? ajustes.ataque_dados : 0));
  if (!esEntero(guardada) || guardada !== deAntes) return guardada;
  if (Object.keys(catalogo?.equipo ?? {}).length === 0 || efectosEquipo(personaje, catalogo).mejorArma) return guardada;
  return ataquesDeFicha(personaje, catalogo).cerca.total;
}

/** Texto del ataque para la ficha («3 a distancia · 2 cuerpo a cuerpo»), o null si sin arma de distancia basta con el número. */
export function textoAtaquePersonaje(personaje, catalogo) {
  const { cerca, lejos } = ataquesDeFicha(personaje, catalogo);
  return lejos ? `${lejos.total} a distancia · ${cerca.total} cuerpo a cuerpo` : null;
}
