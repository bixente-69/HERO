// Niebla de guerra y colocacion de piezas. Puro; sin dependencias de Node.

import {
  casillasDePieza,
  compararCasillas,
  nombreCasilla,
  parseRango,
} from '../nucleo/coordenadas.js';
import { bordePuerta, casillasDeSala, salaDe } from './geometria.js';

function compararTexto(a, b) {
  const aa = String(a);
  const bb = String(b);
  return aa < bb ? -1 : aa > bb ? 1 : 0;
}

/** Expande rangos (tambien rectangulares) y devuelve casillas unicas en orden canonico. */
export function expandirRangos(rangos) {
  const unicas = new Set();
  for (const rango of rangos ?? []) {
    const p = parseRango(rango);
    if (!p) continue;
    for (let c = p.c1; c <= p.c2; c++) {
      for (let r = p.r1; r <= p.r2; r++) {
        unicas.add(nombreCasilla(c, r));
      }
    }
  }
  return [...unicas].sort(compararCasillas);
}

/** Compacta casillas unicas en rangos verticales, por columna y fila. */
export function compactarRangos(casillas) {
  const ordenadas = expandirRangos(casillas);
  const rangos = [];
  let inicio = null;
  let anterior = null;

  for (const casilla of ordenadas) {
    const actual = parseRango(casilla);
    if (!actual) continue;
    if (
      anterior &&
      actual.c1 === anterior.c1 &&
      actual.r1 === anterior.r1 + 1
    ) {
      anterior = actual;
      continue;
    }
    if (inicio) {
      const a = nombreCasilla(inicio.c1, inicio.r1);
      const b = nombreCasilla(anterior.c1, anterior.r1);
      rangos.push(a === b ? a : `${a}:${b}`);
    }
    inicio = actual;
    anterior = actual;
  }

  if (inicio) {
    const a = nombreCasilla(inicio.c1, inicio.r1);
    const b = nombreCasilla(anterior.c1, anterior.r1);
    rangos.push(a === b ? a : `${a}:${b}`);
  }
  return rangos;
}

/** Todas las casillas reveladas, sin duplicados y en orden por columna/fila. */
export function casillasReveladas(estado) {
  const geom = estado?.datos?.geometria;
  const unicas = new Set(expandirRangos(estado?.tablero?.reveladas?.casillas ?? []));
  if (geom) {
    for (const habitacion of estado?.tablero?.reveladas?.habitaciones ?? []) {
      for (const casilla of casillasDeSala(geom, habitacion)) unicas.add(casilla);
    }
  }
  return [...unicas].sort(compararCasillas);
}

/** Indica si una casilla esta revelada por su sala o por un rango suelto. */
export function estaRevelada(estado, casilla) {
  const geom = estado?.datos?.geometria;
  const habitacion = geom ? salaDe(geom, casilla) : null;
  if (
    habitacion &&
    (estado?.tablero?.reveladas?.habitaciones ?? []).includes(habitacion)
  ) {
    return true;
  }
  return expandirRangos(estado?.tablero?.reveladas?.casillas ?? []).includes(casilla);
}

function eventoPieza(clase, pieza) {
  if (pieza?.id == null) return null;
  const ev = {
    tipo: 'elemento_colocado',
    clase,
    id: pieza.id,
    pos: pieza.pos,
    motivo: 'revelado',
  };
  if (clase !== 'puerta' && pieza.ref != null) ev.ref = pieza.ref;
  if (clase !== 'puerta' && pieza.w != null) ev.w = pieza.w;
  if (clase !== 'puerta' && pieza.h != null) ev.h = pieza.h;
  return ev;
}

function tocaNuevas(pieza, nuevas) {
  return casillasDePieza(pieza).some((casilla) => nuevas.has(casilla));
}

function colocarPiezas(ctx, nuevas, anteriores) {
  for (const figura of ctx.estado.figuras ?? []) {
    if (
      (figura?.bando === 'monstruo' || figura?.bando === 'aliado') &&
      figura.oculto === true &&
      figura.en_espera !== true && // aún no ha aparecido: lo saca un suceso de la misión (efecto «despertar»)
      tocaNuevas(figura, nuevas)
    ) {
      figura.oculto = false;
      const ev = eventoPieza(figura.bando === 'aliado' ? 'aliado' : 'monstruo', figura);
      if (ev) ctx.emitir(ev);
    }
  }

  for (const mueble of ctx.estado.tablero?.muebles ?? []) {
    if (mueble.revelado !== true && tocaNuevas(mueble, nuevas)) {
      mueble.revelado = true;
      const ev = eventoPieza('mueble', mueble);
      if (ev) ctx.emitir(ev);
    }
  }

  for (const bloqueada of ctx.estado.tablero?.casillas_bloqueadas ?? []) {
    if (bloqueada.revelada !== true && tocaNuevas(bloqueada, nuevas)) {
      bloqueada.revelada = true;
      const ev = eventoPieza('casilla_bloqueada', bloqueada);
      if (ev) ctx.emitir(ev);
    }
  }

  for (const objeto of ctx.estado.tablero?.objetos_suelo ?? []) {
    const yaEstabaColocado = casillasDePieza(objeto).some((casilla) =>
      anteriores.has(casilla)
    );
    if (!yaEstabaColocado && tocaNuevas(objeto, nuevas)) {
      const ev = eventoPieza('objeto', objeto);
      if (ev) ctx.emitir(ev);
    }
  }

  for (const puerta of ctx.estado.tablero?.puertas ?? []) {
    if (
      puerta.descubierta !== true &&
      (puerta.estado === 'cerrada' || puerta.estado === 'abierta')
    ) {
      const { a, b } = bordePuerta(puerta);
      if ((a && nuevas.has(a)) || (b && nuevas.has(b))) {
        puerta.descubierta = true;
        const ev = eventoPieza('puerta', puerta);
        if (ev) ctx.emitir(ev);
      }
    }
  }
}

/**
 * Revela salas y/o casillas. Devuelve solo las casillas que no estaban reveladas.
 * Si la peticion no aporta ninguna casilla nueva, no modifica ni emite nada.
 */
export function revelar(ctx, { salas = [], casillas = [], por, motivo } = {}) {
  const estado = ctx.estado;
  const geom = estado?.datos?.geometria;
  const reveladas = estado.tablero.reveladas;
  const yaReveladas = new Set(casillasReveladas(estado));
  const habitacionesPrevias = new Set(reveladas.habitaciones ?? []);
  const habitacionesNuevas = [];
  const nuevasDeSala = new Set();

  for (const id of salas ?? []) {
    if (habitacionesPrevias.has(id) || habitacionesNuevas.includes(id)) continue;
    const nuevas = (geom ? casillasDeSala(geom, id) : []).filter(
      (casilla) => !yaReveladas.has(casilla)
    );
    if (nuevas.length === 0) continue;
    habitacionesNuevas.push(id);
    for (const casilla of nuevas) nuevasDeSala.add(casilla);
  }

  const nuevasSueltas = [];
  const vistasEnPeticion = new Set();
  for (const casilla of expandirRangos(casillas ?? [])) {
    if (vistasEnPeticion.has(casilla)) continue;
    vistasEnPeticion.add(casilla);
    if (yaReveladas.has(casilla) || nuevasDeSala.has(casilla)) continue;
    nuevasSueltas.push(casilla);
  }

  const todasNuevas = new Set([...nuevasDeSala, ...nuevasSueltas]);
  if (todasNuevas.size === 0) return [];

  reveladas.habitaciones = [
    ...(reveladas.habitaciones ?? []),
    ...habitacionesNuevas,
  ];

  const habitacionesFinales = new Set(reveladas.habitaciones);
  const sueltasFinales = [
    ...expandirRangos(reveladas.casillas ?? []),
    ...nuevasSueltas,
  ].filter((casilla) => {
    const habitacion = geom ? salaDe(geom, casilla) : null;
    return !habitacion || !habitacionesFinales.has(habitacion);
  });
  reveladas.casillas = compactarRangos(sueltasFinales);

  for (const habitacion of habitacionesNuevas) {
    const ev = { tipo: 'habitacion_revelada', habitacion, motivo };
    if (por != null) ev.por = por;
    ctx.emitir(ev);
  }

  const grupos = {};
  for (const casilla of nuevasSueltas) {
    const clave = (geom ? salaDe(geom, casilla) : null) ?? 'pasillo';
    if (!grupos[clave]) grupos[clave] = [];
    grupos[clave].push(casilla);
  }
  for (const habitacion of Object.keys(grupos).sort(compararTexto)) {
    const ev = {
      tipo: 'habitacion_revelada',
      habitacion,
      casillas: compactarRangos(grupos[habitacion]),
      motivo,
    };
    if (por != null) ev.por = por;
    ctx.emitir(ev);
  }

  colocarPiezas(ctx, todasNuevas, yaReveladas);

  const nuevasOrdenadas = [...todasNuevas].sort(compararCasillas);
  ctx.emitir({
    tipo: 'niebla_actualizada',
    reveladas: compactarRangos(nuevasOrdenadas),
  });
  return nuevasOrdenadas;
}
