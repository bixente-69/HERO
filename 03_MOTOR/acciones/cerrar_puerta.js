import { esActorEspecial } from '../nucleo/comprobaciones.js';
import { elementoPorRef, figuraPorId } from '../nucleo/estado.js';

export const tipo = 'cerrar_puerta';
export const tanda = 'A3a';

export function aplicar(ctx, accion) {
  if (!esActorEspecial(accion.actor) && !figuraPorId(ctx.estado, accion.actor)) {
    ctx.rechazar('no_encontrado');
  }
  const puerta = elementoPorRef(ctx.estado.tablero.puertas, accion.puerta);
  if (!puerta) ctx.rechazar('no_encontrado');
  ctx.rechazar('puerta_no_cerrable');
}

export function plantillas() {
  return [];
}

export function objetivos() {
  return [];
}
