import { entero } from '../logica/util.js';

export function buscarEntrada(catalogo, id) {
  if (!catalogo || typeof catalogo !== 'object') return null;
  const halladas = Object.keys(catalogo).sort()
    .filter((nombre) => nombre !== 'efectos_motor')
    .map((nombre) => catalogo[nombre])
    .filter((grupo) => grupo && typeof grupo === 'object' && Object.hasOwn(grupo, id))
    .map((grupo) => grupo[id]);
  const motor = catalogo.efectos_motor?.[id];
  if (halladas.length === 0) return motor ?? null;
  const fusion = { ...halladas[0] };
  if (!motor || typeof motor !== 'object') return fusion;
  const resultado = { ...motor, ...fusion };
  const efectos = [...(Array.isArray(motor.efectos) ? motor.efectos : []), ...(Array.isArray(fusion.efectos) ? fusion.efectos : [])];
  if (efectos.length > 0) resultado.efectos = efectos.filter((e, i, a) => a.findIndex((o) => JSON.stringify(o) === JSON.stringify(e)) === i);
  return resultado;
}

/**
 * 13/12/2026 (Melar): lo que un héroe puede llevar en su hoja. Además del equipo de las tiendas (`equipo`), los tesoros
 * que se encuentran jugando y se guardan en la mochila (pociones de las cartas de tesoro, la poción del laboratorio,
 * artefactos como el Talismán): están en `mobiliario_tesoros_elementos` y no se colocan en el mapa. Antes la hoja solo
 * aceptaba `equipo` y «Anotar en el libro» fallaba en cuanto alguien había encontrado algo.
 */
export function objetoLlevable(catalogo, id) {
  const deTienda = catalogo?.equipo?.[id];
  if (deTienda) return deTienda;
  const tesoro = catalogo?.mobiliario_tesoros_elementos?.[id];
  return tesoro && tesoro.colocable_en_mapa === false ? tesoro : null;
}

export function esPermanente(entrada) {
  return Boolean(entrada)
    && entrada.categoria !== 'pocion'
    && entrada.categoria !== 'reactivo'
    && (entrada.uso === undefined || entrada.uso === null || entrada.uso === 'permanente');
}

export function varianteDeCarta(entradaPersonaje, sistema) {
  const variantes = Array.isArray(entradaPersonaje?.stats) ? entradaPersonaje.stats : [];
  const vigente = entradaPersonaje?.stats_vigentes;
  return (vigente === undefined ? null : variantes.find((v) => v?.fuente === vigente))
    ?? variantes.find((v) => v?.sistema === sistema)
    ?? variantes[0]
    ?? null;
}

export function cifrasDeCarta(entradaPersonaje, sistema) {
  const variante = varianteDeCarta(entradaPersonaje, sistema);
  if (!variante) return {};
  const cifras = {
    pc_max: entero(variante?.pc),
    pm_max: entero(variante?.pm),
    ataque_dados: entero(variante?.ataque),
    defensa_dados: entero(variante?.defensa),
  };
  if (variante?.ataque_por_modalidad && typeof variante.ataque_por_modalidad === 'object') {
    cifras.ataque_por_modalidad = { ...variante.ataque_por_modalidad };
  }
  if (typeof variante?.movimiento === 'string') {
    const movimiento = variante.movimiento.match(/(\d+)\s*dados/i)
      ?? variante.movimiento.match(/(\d+)\s*d6/i);
    if (movimiento) cifras.movimiento_dados = Number.parseInt(movimiento[1], 10);
  }
  return Object.fromEntries(Object.entries(cifras).filter(([, valor]) => valor !== null));
}
