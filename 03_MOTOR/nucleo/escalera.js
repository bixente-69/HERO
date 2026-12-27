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

/** La puerta de salida que aún hay que abrir con una tirada (Kellar 9, la Puerta Oriental), o null si no la pide o ya está abierta. */
export function cerrojoDeSalida(estado) {
  const puerta = puertaDeSalida(estado);
  return puerta?.prueba && puerta.estado !== 'abierta' ? puerta : null;
}

/** Por la puerta de salida no se puede salir todavía: está sellada o hay que abrirla con una tirada. */
export function salidaCerrada(estado) {
  return Boolean(selloDeSalida(estado) || cerrojoDeSalida(estado));
}

/** Lo que tira esa figura para abrir una puerta de salida con cerrojo y lo que tiene que sacar como mucho: su cifra de ahora mismo. */
export function tiradaDeCerrojo(puerta, figura) {
  const { prueba } = puerta;
  return {
    dados: prueba.dados_por_heroe?.[figura.ref ?? figura.id] ?? prueba.dados_rojos ?? 2,
    cifra: prueba.cifra === 'mente' ? 'mente' : 'cuerpo',
    valor: Math.max(0, (prueba.cifra === 'mente' ? figura.pm : figura.pc) ?? 0),
  };
}

/** Está en la casilla de la puerta de salida, sellada o no: solo para la retirada (`abandonar_mision`) y para dar el motivo. */
export function enCasillaDeSalida(estado, figura) {
  return figura?.pos != null && estado?.tablero?.salida?.pos === figura.pos;
}

/** Está en la puerta de salida y se puede salir por ella: con la puerta sellada o por abrir no cuenta, ni para salir ni para ganar (27/12/2026). */
export function enSalida(estado, figura) {
  return enCasillaDeSalida(estado, figura) && !salidaCerrada(estado);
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
