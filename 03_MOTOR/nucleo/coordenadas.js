// coordenadas.js — casillas «K10» <-> (col, fila). Sin dependencias. Escrito por Claude (A3a); no se toca desde las piezas.
// Columna A-Z = 1-26, fila 1-99 (la geometría del tablero fija los límites reales).

const RE_CASILLA = /^([A-Z])([1-9][0-9]?)$/;
const RE_RANGO = /^([A-Z][1-9][0-9]?)(?::([A-Z][1-9][0-9]?))?$/;

/** 'K10' -> {c: 11, r: 10}; devuelve null si no es una casilla válida. */
export function parseCasilla(casilla) {
  if (typeof casilla !== 'string') return null;
  const m = RE_CASILLA.exec(casilla);
  if (!m) return null;
  return { c: m[1].charCodeAt(0) - 64, r: Number(m[2]) };
}

/** (11, 10) -> 'K10'. Lanza si queda fuera de A1..Z99. */
export function nombreCasilla(c, r) {
  if (!Number.isInteger(c) || !Number.isInteger(r) || c < 1 || c > 26 || r < 1 || r > 99) {
    throw new RangeError(`casilla fuera de rango: (${c}, ${r})`);
  }
  return String.fromCharCode(64 + c) + String(r);
}

/** 'G2:I4' -> {c1, r1, c2, r2}; 'G2' -> rectángulo de una casilla; null si es inválido o está invertido. */
export function parseRango(rango) {
  if (typeof rango !== 'string') return null;
  const m = RE_RANGO.exec(rango);
  if (!m) return null;
  const a = parseCasilla(m[1]);
  const b = parseCasilla(m[2] ?? m[1]);
  if (a.c > b.c || a.r > b.r) return null;
  return { c1: a.c, r1: a.r, c2: b.c, r2: b.r };
}

/** Todas las casillas (nombres) de un rectángulo, por filas (de arriba a abajo) y luego por columnas. */
export function casillasDeRectangulo(c, r, w = 1, h = 1) {
  const res = [];
  for (let y = r; y < r + h; y++) for (let x = c; x < c + w; x++) res.push(nombreCasilla(x, y));
  return res;
}

/** Casillas que ocupa una pieza {pos, w?, h?} (w y h por defecto 1). */
export function casillasDePieza(pieza) {
  const p = parseCasilla(pieza.pos);
  if (!p) return [];
  return casillasDeRectangulo(p.c, p.r, pieza.w ?? 1, pieza.h ?? 1);
}

/** Vector de cada dirección (N = fila-1, S = fila+1, E = col+1, W = col-1). */
export const DIRECCIONES = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };
export const ORDEN_DIRECCIONES = ['N', 'E', 'S', 'W'];
export const OPUESTA = { N: 'S', S: 'N', E: 'W', W: 'E' };

/** Vecina de una casilla en una dirección, o null si sale de A1..Z99. */
export function vecina(casilla, direccion) {
  const p = parseCasilla(casilla);
  const d = DIRECCIONES[direccion];
  if (!p || !d) return null;
  const c = p.c + d[0];
  const r = p.r + d[1];
  if (c < 1 || c > 26 || r < 1 || r > 99) return null;
  return nombreCasilla(c, r);
}

/** Compara dos casillas: por columna y luego por fila (orden estable para listas de casillas). */
export function compararCasillas(a, b) {
  const pa = parseCasilla(a);
  const pb = parseCasilla(b);
  return pa.c - pb.c || pa.r - pb.r;
}
