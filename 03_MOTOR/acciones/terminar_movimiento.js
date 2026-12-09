import {
  comprobarBando,
  obtenerFiguraActor,
} from '../nucleo/comprobaciones.js';
import { comprobarTurnoDeFigura } from '../nucleo/turno.js';

export const tipo = 'terminar_movimiento';
export const tanda = 'A3b';

export function aplicar(ctx, accion) {
  const figura = obtenerFiguraActor(ctx);
  comprobarBando(ctx, figura, ['heroe', 'aliado']);
  comprobarTurnoDeFigura(ctx, figura);
  if (ctx.estado.turno.movimiento.estado === 'terminado') {
    ctx.rechazar('movimiento_terminado');
  }

  ctx.estado.turno.movimiento.restante = 0;
  ctx.estado.turno.movimiento.estado = 'terminado';
  ctx.emitir({
    tipo: 'movimiento_detenido',
    actor: accion.actor,
    en: figura.pos,
    motivo: 'otro',
  });
}

export function plantillas(estado, actor) {
  return estado?.turno?.actor === actor ? [{ tipo, actor }] : [];
}

export function objetivos(estado, actor) {
  return [];
}
