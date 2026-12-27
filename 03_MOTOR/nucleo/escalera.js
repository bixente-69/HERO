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

/** La puerta del borde por la que se sale (`tablero.salida`), o null. */
export function puertaDeSalida(estado) {
  const salida = estado?.tablero?.salida;
  if (!salida) return null;
  return (estado.tablero.puertas ?? []).find((p) => p && p.pos === salida.pos && p.borde === salida.borde) ?? null;
}

/** El sello que cierra ahora la puerta de salida (hay que vencer antes a su guardián), o null. */
export function selloDeSalida(estado) {
  return puertaDeSalida(estado)?.sello ?? null;
}

/** Está en la casilla de la puerta de salida, sellada o no: solo para la retirada (`abandonar_mision`) y para dar el motivo. */
export function enCasillaDeSalida(estado, figura) {
  return figura?.pos != null && estado?.tablero?.salida?.pos === figura.pos;
}

/** Está en la puerta de salida y se puede salir por ella: con la puerta sellada no cuenta, ni para salir ni para ganar (27/12/2026). */
export function enSalida(estado, figura) {
  return enCasillaDeSalida(estado, figura) && !selloDeSalida(estado);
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
