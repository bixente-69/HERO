/**
 * Decisiones 95 y 102: gestión de estados "siguiente_movimiento" guardados.
 * Un efecto con duración "siguiente_movimiento" (Ráfaga, A través de la Roca, Niebla, pócimas de velocidad
 * y destreza…) que recibe un héroe o aliado queda SIEMPRE guardado (guardado: true) hasta que se mueva de
 * verdad («la próxima vez que se mueva», lectura literal): no caduca al acabar el turno ni al terminar el
 * movimiento, lo reciba antes o después de moverse. Lo gasta `gastarGuardados` (mover o saltar) o el fin de la misión.
 * Los efectos `siguiente_turno`, `{turnos:n}`, etc. no cambian.
 */

export function debeGuardarse(estado, figura, duracion) {
  if (duracion !== 'siguiente_movimiento') return false;
  return Boolean(figura) && (figura.bando === 'heroe' || figura.bando === 'aliado');
}
