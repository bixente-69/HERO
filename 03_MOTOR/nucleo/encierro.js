// nucleo/encierro.js — héroe encerrado sin salida (09/12/2026, regla del usuario).
// Si un héroe empieza su turno en una zona sin ningún camino a la entrada, la salida o la escalera
// (contando puertas cerradas y puertas secretas, aunque no estén halladas: se pueden abrir o buscar),
// empieza una cuenta atrás: tiene 3 turnos para salir. Si al empezar el cuarto sigue encerrado, muere de hambre.
// Se cuenta en un estado sin entrada de catálogo { ref: 'encerrado', restante } (como 'atrapada').

import { casillasDePieza, parseCasilla, nombreCasilla } from './coordenadas.js';
import { infoGeometria, puedePasar } from '../geometria/geometria.js';
import { casillasDeEscalera } from './escalera.js';
import { morir } from './muerte.js';
import { avisoDeRecoger } from './caidos.js';

export const REF_ENCERRADO = 'encerrado';
export const TURNOS_PARA_SALIR = 3;
export const IMAGEN_HAMBRE = 'escena.general.hambre'; // necesita imagen (09/12/2026); sin ella se ve la de mazmorra

function destinosDeSalida(estado) {
  const destinos = new Set();
  const tablero = estado?.tablero ?? {};
  if (tablero.entrada?.pos) destinos.add(tablero.entrada.pos);
  if (tablero.salida?.pos) destinos.add(tablero.salida.pos);
  for (const cas of casillasDeEscalera(estado)) destinos.add(cas);
  // Si la misión se gana peleando (jefe o limpiar), quien aún puede llegar a su objetivo no está perdido:
  // un bloque que cae a su espalda no le impide ganar. Sin entrada ni salida la regla sigue sin aplicarse.
  if (destinos.size > 0) {
    const objetivo = estado?.mision?.objetivo ?? {};
    const pendientes = objetivo.tipo === 'limpiar' ? new Set(objetivo.monstruos ?? []) : null;
    for (const f of estado?.figuras ?? []) {
      if (!f?.pos || f.vivo === false) continue;
      if ((objetivo.tipo === 'matar_jefe' && f.jefe === true) || pendientes?.has(f.id)) {
        for (const cas of casillasDePieza(f)) destinos.add(cas);
      }
    }
  }
  return destinos;
}

/** Destinos de todos los traslados de unos efectos, incluidos los que dependen de una tirada (`azar.tabla`). */
function destinosDeTraslado(efectos, salida = []) {
  for (const e of efectos ?? []) {
    if (e?.tipo === 'teletransporte' && e.a) salida.push(e.a);
    for (const fila of e?.tabla ?? []) destinosDeTraslado(fila.efectos, salida);
  }
  return salida;
}

/** Las casillas que disparan un suceso: las que se pisan, o los dos lados de la puerta que se cruza. */
function casillasDisparo(cuando) {
  const casillas = [...(cuando?.casillas ?? [])];
  for (const puerta of [cuando?.puerta, ...(cuando?.cualquiera_de ?? [])]) {
    const p = puerta?.at ? parseCasilla(puerta.at) : null;
    if (!p) continue;
    const [dc, dr] = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] }[puerta.borde] ?? [0, 0];
    casillas.push(puerta.at);
    if (p.c + dc >= 1 && p.r + dr >= 1) casillas.push(nombreCasilla(p.c + dc, p.r + dr));
  }
  return casillas;
}

/** Casilla -> destinos de los sucesos de traslado que aún pueden usarse (túneles, toboganes, trampillas, portales). */
function trasladosDisponibles(estado) {
  const mapa = new Map();
  const hechos = new Set(estado?.mision?.momentos_hechos ?? []);
  for (const m of estado?.mision?.momentos ?? []) {
    if (!m.repite && hechos.has(m.id)) continue;
    const destinos = destinosDeTraslado(m.efectos);
    if (destinos.length === 0) continue;
    for (const cas of casillasDisparo(m.cuando)) mapa.set(cas, [...(mapa.get(cas) ?? []), ...destinos]);
  }
  return mapa;
}

/**
 * true si la figura no tiene ningún camino (sin hechizos) hasta la entrada, la salida o la escalera.
 * Las figuras y los muebles no cuentan como encierro (se rodean o se apartan); sí las paredes y la roca.
 * Sin entrada, salida ni escalera en la misión nunca se considera encerrada.
 */
export function estaEncerrada(estado, figura) {
  if (!figura?.pos) return false;
  const destinos = destinosDeSalida(estado);
  if (destinos.size === 0) return false;
  const geom = estado?.datos?.geometria;
  const info = geom ? infoGeometria(geom) : null;
  const inicio = casillasDePieza(figura);
  if (inicio.some((cas) => destinos.has(cas))) return false;
  const vistos = new Set(inicio);
  const cola = [...inicio];
  const traslados = trasladosDisponibles(estado);
  while (cola.length > 0) {
    const actual = cola.shift();
    // Un túnel, tobogán o trampilla también es un camino: quien puede usarlo no está encerrado.
    for (const sig of traslados.get(actual) ?? []) {
      if (destinos.has(sig)) return false;
      if (!vistos.has(sig)) {
        vistos.add(sig);
        cola.push(sig);
      }
    }
    const p = parseCasilla(actual);
    if (!p) continue;
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nc = p.c + dc;
      const nr = p.r + dr;
      if (nc < 1 || nr < 1 || (info && !info.dentroDelTablero({ c: nc, r: nr }))) continue;
      const sig = nombreCasilla(nc, nr);
      if (vistos.has(sig)) continue;
      const paso = puedePasar(estado, actual, sig, { figuras: false });
      if (!(paso.permitido || paso.motivo === 'puerta_cerrada' || paso.motivo === 'mueble')) continue;
      if (destinos.has(sig)) return false;
      vistos.add(sig);
      cola.push(sig);
    }
  }
  return true;
}

/** Al empezar el turno de un héroe o aliado. Devuelve true si ha muerto de hambre. */
export function comprobarEncierro(ctx, figura) {
  if (!figura || figura.vivo === false || !figura.pos) return false;
  if (figura.bando !== 'heroe' && figura.bando !== 'aliado') return false;
  if (!Array.isArray(figura.estados)) figura.estados = [];
  const indice = figura.estados.findIndex((e) => e?.ref === REF_ENCERRADO);

  if (!estaEncerrada(ctx.estado, figura)) {
    if (indice >= 0) {
      figura.estados.splice(indice, 1);
      ctx.emitir({ tipo: 'efecto_terminado', sobre: figura.id, efecto: REF_ENCERRADO });
    }
    return false;
  }

  let restante;
  if (indice < 0) {
    restante = TURNOS_PARA_SALIR;
    figura.estados.push({ ref: REF_ENCERRADO, restante });
  } else {
    const previo = Number.isInteger(figura.estados[indice].restante) ? figura.estados[indice].restante : TURNOS_PARA_SALIR;
    restante = Math.max(0, previo - 1);
    figura.estados[indice].restante = restante;
  }

  if (restante <= 0) {
    figura.estados = figura.estados.filter((e) => e?.ref !== REF_ENCERRADO);
    ctx.emitir({
      tipo: 'momento',
      id: `hambre_${figura.id}`,
      titulo: 'Muerto de hambre',
      texto: 'Sin agua, sin comida y sin salida, las fuerzas se apagan entre la piedra. Solo las arañas velarán sus huesos.',
      mesa: ['El héroe muere de hambre: tumbad su figura.', avisoDeRecoger(ctx, { ...figura, vivo: false })].filter(Boolean).join(' '),
      imagen: IMAGEN_HAMBRE,
      efectos: [],
      dados: [],
    });
    morir(ctx, figura, 'hambre', { escena: false });
    return true;
  }

  const turnos = restante === 1 ? 'Es tu ÚLTIMO turno' : `Te quedan ${restante} turnos`;
  ctx.emitir({
    tipo: 'momento',
    id: `encerrado_${figura.id}_${restante}`,
    titulo: '¡Encerrado sin salida!',
    texto: `No hay ningún camino hacia la salida: ni puertas ni pasadizos. ${turnos} para escapar antes de morir de hambre.`,
    mesa: `${turnos}: buscad puertas secretas o usad un hechizo para salir.`,
    imagen: 'escena.general.mazmorra',
    efectos: [],
    dados: [],
  });
  return false;
}
