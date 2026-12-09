import {
  comprobarBando,
  esActorEspecial,
  obtenerFiguraActor,
} from '../nucleo/comprobaciones.js';
import { elementoPorRef, figuraPorId } from '../nucleo/estado.js';
import { comprobarTurnoDeFigura } from '../nucleo/turno.js';
import { medioDesactivacion } from './desactivar_trampa.js';

export const tipo = 'declarar_desactivacion';
export const tanda = 'A3b';

export function aplicar(ctx, accion) {
  if (esActorEspecial(accion.actor)) ctx.rechazar('no_permitido_a_figura');
  const figura = obtenerFiguraActor(ctx);
  comprobarBando(ctx, figura, ['heroe', 'aliado']);
  comprobarTurnoDeFigura(ctx, figura);

  const trampa = elementoPorRef(ctx.estado.tablero.trampas, accion.trampa);
  if (!trampa) ctx.rechazar('no_encontrado');
  if (trampa.descubierta !== true) ctx.rechazar('trampa_no_descubierta');
  if (medioDesactivacion(ctx.estado, figura) == null) ctx.rechazar('sin_herramientas');
  if (ctx.estado.turno.movimiento.estado !== 'sin_empezar') {
    ctx.rechazar('declaracion_requerida');
  }

  ctx.estado.turno.declaraciones = ctx.estado.turno.declaraciones.filter(
    (declaracion) => !(
      declaracion?.tipo === 'desactivacion'
      && declaracion.objetivo === trampa.id
    )
  );
  ctx.estado.turno.declaraciones.push({
    tipo: 'desactivacion',
    objetivo: trampa.id,
  });
  ctx.emitir({
    tipo: 'declaracion_registrada',
    actor: figura.id,
    declaracion: 'desactivacion',
    objetivo: trampa.id,
  });
}

function actorElegible(estado, actor) {
  const figura = figuraPorId(estado, actor);
  return figura != null
    && figura.vivo !== false
    && figura.pos != null
    && figura.bando === 'heroe'
    && estado?.turno?.fase === 'heroes'
    && estado?.turno?.actor === actor;
}

export function plantillas(estado, actor) {
  if (!actorElegible(estado, actor)) return [];
  return (estado?.tablero?.trampas ?? [])
    .filter((trampa) => trampa?.descubierta === true)
    .map((trampa) => ({ tipo, actor, trampa: trampa.id }));
}

export function objetivos(estado, accion) {
  const actor = typeof accion === 'string' ? accion : accion?.actor;
  if (!actorElegible(estado, actor)) return [];
  const figura = figuraPorId(estado, actor);
  if (medioDesactivacion(estado, figura) == null) return [];
  return (estado?.tablero?.trampas ?? [])
    .filter((trampa) => trampa?.descubierta === true)
    .map((trampa) => trampa.id);
}
