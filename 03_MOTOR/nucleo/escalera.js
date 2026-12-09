import { casillasDePieza } from './coordenadas.js';

export function heroeEnJuego(figura) {
  return figura?.bando === 'heroe'
    && figura.vivo !== false
    && figura.fuera !== 'salio';
}

export function casillasDeEscalera(estado) {
  const escalera = estado?.tablero?.escalera;
  return escalera ? casillasDePieza(escalera) : [];
}

export function enEscalera(estado, figura) {
  if (figura?.pos == null) return false;
  const casillas = new Set(casillasDeEscalera(estado));
  const ocupadas = casillasDePieza(figura);
  return ocupadas.length > 0 && ocupadas.every((casilla) => casillas.has(casilla));
}

export function enSalida(estado, figura) {
  return figura?.pos != null && estado?.tablero?.salida?.pos === figura.pos;
}

export function enDestinoDeSalida(estado, figura) {
  return enEscalera(estado, figura) || enSalida(estado, figura);
}

export function casillaLibreEnEscalera(estado, figura) {
  const casillas = casillasDeEscalera(estado);
  if (casillas.length === 0 || !figura) return null;
  const enEscaleraSet = new Set(casillas);
  const ocupadas = new Set();
  for (const otra of estado?.figuras ?? []) {
    if (!otra || otra.id === figura.id || otra.vivo === false || otra.pos == null) continue;
    for (const casilla of casillasDePieza(otra)) ocupadas.add(casilla);
  }
  return casillas.find((pos) => casillasDePieza({ ...figura, pos }).every(
    (casilla) => enEscaleraSet.has(casilla) && !ocupadas.has(casilla)
  )) ?? null;
}

export function casillaLibreDeEntrada(estado, figura) {
  const origen = estado?.tablero?.entrada?.pos;
  if (!origen || !figura) return null;
  const ocupadas = new Set((estado.figuras ?? []).filter((f) => f?.id !== figura.id && f?.vivo !== false && f?.pos).flatMap(casillasDePieza));
  return ocupadas.has(origen) ? null : origen;
}
