import {
  comprobarBando,
  esActorEspecial,
  obtenerFiguraActor,
} from '../nucleo/comprobaciones.js';
import { figuraPorId } from '../nucleo/estado.js';
import {
  comprobarTurnoDeFigura,
  terminarTurnoHeroe,
  terminarTurnoZargon,
} from '../nucleo/turno.js';

export const tipo = 'terminar_turno';
export const tanda = 'A3b';

export function aplicar(ctx, accion) {
  const turno = ctx.estado.turno;
  if (accion.actor === 'zargon' || accion.actor === 'jugador') {
    const figuraActiva = figuraPorId(ctx.estado, turno.actor);
    if (turno.fase === 'heroes' && figuraActiva) {
      terminarTurnoHeroe(ctx, figuraActiva, 'voluntario');
      return;
    }
    if (turno.fase === 'zargon' && turno.actor === 'zargon') {
      terminarTurnoZargon(ctx);
      return;
    }
    ctx.rechazar('fuera_de_fase');
  }

  if (esActorEspecial(accion.actor)) ctx.rechazar('no_permitido_a_figura');
  const figura = obtenerFiguraActor(ctx);
  if (figura.bando === 'monstruo') {
    if (turno.actor !== figura.id) ctx.rechazar('no_es_su_turno');
    if (turno.fase !== 'zargon') ctx.rechazar('fuera_de_fase');
    if (!Array.isArray(turno.monstruos_activados)) turno.monstruos_activados = [];
    if (!turno.monstruos_activados.includes(figura.id)) {
      turno.monstruos_activados.push(figura.id);
    }
    turno.actor = 'zargon';
    ctx.emitir({
      tipo: 'movimiento_detenido',
      actor: figura.id,
      en: figura.pos,
      motivo: 'otro',
    });
    return;
  }
  comprobarBando(ctx, figura, ['heroe', 'aliado']);
  comprobarTurnoDeFigura(ctx, figura);
  terminarTurnoHeroe(ctx, figura, 'voluntario');
}

export function plantillas(estado, actor) {
  return estado?.turno?.actor === actor ? [{ tipo, actor }] : [];
}

export function objetivos(estado, actor) {
  return [];
}
