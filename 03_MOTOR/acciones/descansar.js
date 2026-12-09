import {
  comprobarBando,
  obtenerFiguraActor,
} from '../nucleo/comprobaciones.js';
import {
  comprobarTurnoDeFigura,
  consumirAccion,
  PM_POR_DESCANSO,
  terminarTurnoHeroe,
} from '../nucleo/turno.js';

export const tipo = 'descansar';
export const tanda = 'A3b';

export function aplicar(ctx, accion) {
  const figura = obtenerFiguraActor(ctx);
  comprobarBando(ctx, figura, ['heroe', 'aliado']);
  comprobarTurnoDeFigura(ctx, figura);
  if (ctx.estado.turno.accion_usada) ctx.rechazar('accion_ya_usada');
  if (ctx.estado.turno.movimiento.estado !== 'sin_empezar') {
    ctx.rechazar('movimiento_terminado');
  }

  const pmAntes = figura.pm ?? 0;
  const pmMax = figura.pm_max ?? pmAntes;
  const pmDespues = Math.min(pmMax, pmAntes + PM_POR_DESCANSO);
  figura.pm = pmDespues;
  const delta = pmDespues - pmAntes;
  if (delta > 0) {
    ctx.emitir({
      tipo: 'pm_cambiados',
      figura: figura.id,
      delta,
      pm_antes: pmAntes,
      pm_despues: pmDespues,
      motivo: 'descanso',
    });
  }

  consumirAccion(ctx, tipo);
  ctx.estado.turno.movimiento.restante = 0;
  ctx.estado.turno.movimiento.estado = 'terminado';
  terminarTurnoHeroe(ctx, figura, 'voluntario');
}

export function plantillas(estado, actor) {
  const figura = estado?.figuras?.find((candidata) => candidata?.id === actor);
  if (
    !figura
    || figura.vivo === false
    || figura.pos == null
    || figura.bando !== 'heroe'
    || estado?.turno?.fase !== 'heroes'
    || estado?.turno?.actor !== actor
    || estado.turno.accion_usada
    || estado.turno.movimiento?.estado !== 'sin_empezar'
  ) {
    return [];
  }
  return [{ tipo, actor }];
}

export function objetivos(estado, actor) {
  return [];
}
