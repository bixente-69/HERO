/** Lógica pura para elegir y ordenar a quienes juegan. */

import { refrescarCatalogoDeMision } from './catalogo_vivo.js';

export const MOTIVOS = Object.freeze({
  sin_jugadores: 'sin_jugadores',
  repetido: 'repetido',
  base_repetida: 'base_repetida',
  muerto: 'muerto',
  no_disponible: 'no_disponible',
  no_encontrado: 'no_encontrado',
  fuera_de_reserva: 'fuera_de_reserva',
  heroe_desconocido: 'heroe_desconocido',
});
const YA_COPIADO = 'ya_copiado';
const COPIA_SIN_CAMPANA = 'copia_sin_campana';

const esTexto = (valor) => typeof valor === 'string' && valor.length > 0;
const copia = (valor) => structuredClone(valor);

export function claveDe(jugador) {
  if (jugador?.tipo === 'guardado' && esTexto(jugador.id)) return `g:${jugador.id}`;
  if (jugador?.tipo === 'copia' && esTexto(jugador.id)) return `c:${jugador.id}`;
  if (jugador?.tipo === 'nuevo' && esTexto(jugador.heroe_base)) return `n:${jugador.heroe_base}`;
  return null;
}

export function textoMotivo(motivo, datos = {}) {
  const nombre = esTexto(datos?.nombre) ? ` «${datos.nombre}»` : '';
  const textos = {
    [MOTIVOS.sin_jugadores]: 'Elige al menos un héroe para empezar.',
    [MOTIVOS.repetido]: `Ese héroe${nombre} ya está en la partida.`,
    [MOTIVOS.base_repetida]: `Ya juega un héroe de ese tipo${nombre}.`,
    [MOTIVOS.muerto]: `El héroe${nombre} está muerto y no puede jugar.`,
    [MOTIVOS.no_disponible]: `El héroe${nombre} no está disponible para jugar.`,
    [MOTIVOS.no_encontrado]: `No se ha encontrado ese héroe${nombre}.`,
    [MOTIVOS.fuera_de_reserva]: `El héroe${nombre} no está entre tus héroes disponibles.`,
    [MOTIVOS.heroe_desconocido]: `No se reconoce ese tipo de héroe${nombre}.`,
    [YA_COPIADO]: `El héroe${nombre} ya se copió a esta campaña.`,
    [COPIA_SIN_CAMPANA]: `Solo se puede copiar un héroe al jugar una campaña.`,
  };
  return textos[motivo] ?? 'No se puede añadir ese héroe a la partida.';
}

export function propuestaInicial(heroesPeticion, guardados) {
  const vistos = new Set();
  const bases = (Array.isArray(heroesPeticion) ? heroesPeticion : [])
    .filter((base) => esTexto(base) && !vistos.has(base) && vistos.add(base));
  const lista = Array.isArray(guardados) ? guardados : [];
  return bases.map((heroe_base) => {
    const guardado = lista.find((item) => item?.heroe_base === heroe_base && item?.estado === 'activo');
    return guardado
      ? { tipo: 'guardado', id: guardado.id, heroe_base, de_mision: true }
      : { tipo: 'nuevo', heroe_base, de_mision: true };
  });
}

/**
 * En una campaña se proponen los héroes que ya la juegan. Si la misión marca `plan.se_unen_heroes` (tras las pruebas en
 * solitario de «El Horror Congelado» llega el resto del grupo) se añaden, como nuevos, los que le faltan.
 */
export function sumarLosQueSeUnen(propuesta, paquete) {
  const pedidos = paquete?.peticion?.heroes;
  if (!paquete?.plan?.se_unen_heroes || !Array.isArray(pedidos)) return propuesta;
  const ya = new Set(propuesta.map((item) => item.heroe_base));
  const faltan = pedidos.filter((base) => !ya.has(base)).slice(0, Math.max(0, pedidos.length - propuesta.length));
  return [...propuesta, ...propuestaInicial(faltan, [])];
}

export function validarJugadores(jugadores, contexto = {}) {
  if (!Array.isArray(jugadores) || jugadores.length === 0) {
    return { ok: false, errores: [{ puesto: -1, motivo: MOTIVOS.sin_jugadores, texto: textoMotivo(MOTIVOS.sin_jugadores) }] };
  }
  const guardados = Array.isArray(contexto.guardados) ? contexto.guardados : [];
  const heroesBase = new Set(Array.isArray(contexto.heroesBase) ? contexto.heroesBase : []);
  const claves = new Set();
  const bases = new Set();
  const campana = esTexto(contexto.campana) ? contexto.campana : null;
  const yaCopiados = new Set(Array.isArray(contexto.yaCopiados) ? contexto.yaCopiados : []);
  const errores = [];
  jugadores.forEach((jugador, puesto) => {
    const clave = claveDe(jugador);
    let motivo = null;
    let base = null;
    let nombre = jugador?.nombre;
    if (!clave) motivo = MOTIVOS.no_encontrado;
    else if (claves.has(clave)) motivo = MOTIVOS.repetido;
    else if (jugador.tipo === 'guardado' || jugador.tipo === 'copia') {
      const guardado = guardados.find((item) => item?.id === jugador.id);
      if (!guardado) motivo = MOTIVOS.no_encontrado;
      else {
        base = guardado.heroe_base;
        nombre = guardado.nombre ?? nombre;
        if (jugador.tipo === 'copia' && !campana) motivo = COPIA_SIN_CAMPANA;
        else if (jugador.tipo === 'guardado' && campana && guardado.origen !== `campana:${campana}`) motivo = MOTIVOS.fuera_de_reserva;
        else if (guardado.estado === 'muerto') motivo = MOTIVOS.muerto;
        else if (guardado.estado !== 'activo') motivo = MOTIVOS.no_disponible;
        else if (jugador.tipo === 'guardado' && !campana && guardado.origen && guardado.origen !== 'suelto') motivo = MOTIVOS.fuera_de_reserva;
        else if (jugador.tipo === 'copia' && guardado.origen && guardado.origen !== 'suelto') motivo = MOTIVOS.fuera_de_reserva;
        else if (jugador.tipo === 'copia' && yaCopiados.has(guardado.id)) motivo = YA_COPIADO;
        else if (bases.has(base)) motivo = MOTIVOS.base_repetida;
      }
    } else {
      base = jugador.heroe_base;
      if (!heroesBase.has(base)) motivo = MOTIVOS.heroe_desconocido;
      else if (bases.has(base)) motivo = MOTIVOS.base_repetida;
    }
    if (motivo) errores.push({ puesto, motivo, texto: textoMotivo(motivo, { nombre }) });
    claves.add(clave);
    if (base) bases.add(base);
  });
  return { ok: errores.length === 0, errores };
}

export function anadirJugador(jugadores, jugador, contexto) {
  const originales = Array.isArray(jugadores) ? copia(jugadores) : [];
  const ampliados = [...originales, copia(jugador)];
  const ultimo = validarJugadores(ampliados, contexto).errores.find((error) => error.puesto === ampliados.length - 1);
  return ultimo
    ? { jugadores: originales, rechazo: { motivo: ultimo.motivo, texto: ultimo.texto } }
    : { jugadores: ampliados, rechazo: null };
}

export function quitarJugador(jugadores, clave) {
  return (Array.isArray(jugadores) ? jugadores : []).filter((jugador) => claveDe(jugador) !== clave).map(copia);
}

export function moverJugador(jugadores, clave, indiceDestino) {
  const resultado = (Array.isArray(jugadores) ? jugadores : []).map(copia);
  const origen = resultado.findIndex((jugador) => claveDe(jugador) === clave);
  if (origen < 0 || resultado.length < 2) return resultado;
  const numero = Number.isFinite(Number(indiceDestino)) ? Math.trunc(Number(indiceDestino)) : 0;
  const destino = Math.max(0, Math.min(resultado.length - 1, numero));
  const [movido] = resultado.splice(origen, 1);
  resultado.splice(destino, 0, movido);
  return resultado;
}

function baseLegible(base) {
  return esTexto(base) ? base.replace(/[_-]+/g, ' ').replace(/^./, (letra) => letra.toUpperCase()) : 'Héroe';
}

export function paraOrdenDeMesa(jugadores, nombreDe) {
  return (Array.isArray(jugadores) ? jugadores : []).map((jugador) => ({
    id: claveDe(jugador),
    nombre: (typeof nombreDe === 'function' ? nombreDe(copia(jugador)) : null)
      || jugador?.nombre || baseLegible(jugador?.heroe_base),
    ref: esTexto(jugador?.heroe_base) ? jugador.heroe_base : null,
  }));
}

const refsDe = (valor) => (Array.isArray(valor) ? valor : [])
  .map((item) => typeof item === 'string' ? item : item?.ref)
  .filter(esTexto);

export function completarCatalogo(paquete, catalogoApp, personajesElegidos) {
  const resultado = copia(paquete);
  if (!catalogoApp) return resultado;
  // A10b (decisión 137): la partida NUEVA lee los datos ACTUALES del catálogo (con lo que el usuario editó en «Base de datos»); la misión
  // trae una copia congelada de cuando se generó y solo conserva la suya para lo que el catálogo vivo ya no tenga.
  if (resultado.catalogo && typeof resultado.catalogo === 'object') {
    resultado.catalogo = refrescarCatalogoDeMision(resultado.catalogo, catalogoApp);
  }
  const elegidos = Array.isArray(personajesElegidos) ? personajesElegidos : [];
  const bases = [...new Set(elegidos.map((pj) => pj?.heroe_base).filter(esTexto))];
  resultado.catalogo ??= {};
  resultado.catalogo.personajes ??= {};
  resultado.catalogo.equipo ??= {};
  resultado.catalogo.hechizos ??= {};
  resultado.miniaturas ??= {};
  resultado.plan ??= {};
  resultado.plan.app ??= {};
  resultado.plan.app.heroes ??= {};

  for (const base of bases) {
    const heroe = catalogoApp.personajes?.[base];
    if (!heroe) continue;
    const personaje = elegidos.find((pj) => pj?.heroe_base === base);
    resultado.catalogo.personajes[base] ??= copia(heroe);
    const equipo = refsDe(personaje?.equipo);
    const propios = refsDe(personaje?.hechizos);
    const lanzables = Object.entries(catalogoApp.hechizos ?? {})
      .filter(([, hechizo]) => Array.isArray(hechizo?.lanzadores)
        ? hechizo.lanzadores.includes(base)
        : typeof hechizo?.lanzadores === 'string' && hechizo.lanzadores.includes(base))
      .map(([ref]) => ref);
    const hechizos = [...new Set([...lanzables, ...propios])];
    for (const ref of [...equipo, ...propios]) if (catalogoApp.equipo?.[ref] !== undefined) resultado.catalogo.equipo[ref] ??= copia(catalogoApp.equipo[ref]);
    // 13/12/2026: los tesoros que el héroe lleva de misiones anteriores (pociones, artefactos) viajan con él a la misión nueva.
    for (const ref of equipo) {
      const tesoro = catalogoApp.mobiliario_tesoros_elementos?.[ref];
      if (catalogoApp.equipo?.[ref] === undefined && tesoro !== undefined) {
        resultado.catalogo.mobiliario_tesoros_elementos ??= {};
        resultado.catalogo.mobiliario_tesoros_elementos[ref] ??= copia(tesoro);
      }
    }
    for (const ref of hechizos) if (catalogoApp.hechizos?.[ref] !== undefined) resultado.catalogo.hechizos[ref] ??= copia(catalogoApp.hechizos[ref]);
    if (!(base in resultado.miniaturas) && heroe.miniatura_estado !== 'pendiente' && esTexto(heroe.miniatura)) {
      resultado.miniaturas[base] = heroe.miniatura;
    }
    resultado.plan.app.heroes[base] ??= { equipo: [...equipo], hechizos: [...hechizos] };
  }
  return resultado;
}
