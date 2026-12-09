import {
  comprobarBando,
  esActorEspecial,
  obtenerFiguraActor,
} from '../nucleo/comprobaciones.js';
import {
  comprobarTurnoDeFigura,
  consumirAccion,
} from '../nucleo/turno.js';
import { enZona, monstruosALaVista, zonaDeBusqueda } from '../nucleo/zona.js';

export const tipo = 'buscar_puertas_secretas';
export const tanda = 'A3b';

export function aplicar(ctx, accion) {
  if (esActorEspecial(accion.actor)) {
    ctx.rechazar('no_permitido_a_figura');
  }

  const figura = obtenerFiguraActor(ctx);
  comprobarBando(ctx, figura, ['heroe', 'aliado']);
  comprobarTurnoDeFigura(ctx, figura);

  if (ctx.estado.turno.accion_usada) {
    ctx.rechazar('accion_ya_usada');
  }

  const declaraciones = ctx.estado.turno?.declaraciones;
  const tieneDeclaracion =
    accion.declarada === true ||
    (Array.isArray(declaraciones) &&
      declaraciones.some((d) => d?.tipo === 'busqueda_puertas_secretas'));
  if (!tieneDeclaracion) {
    ctx.rechazar('declaracion_requerida');
  }

  const monstruos = monstruosALaVista(ctx.estado, figura);
  if (monstruos.length > 0) {
    ctx.rechazar('monstruos_a_la_vista');
  }

  const zona = zonaDeBusqueda(ctx.estado, figura);
  const puertas = ctx.estado.tablero?.puertas ?? [];
  const hallazgos = puertas.filter(
    (p) => p.estado === 'secreta' && !p.descubierta && enZona(zona, ctx.estado, p)
  );

  consumirAccion(ctx, tipo);

  const evBusqueda = {
    tipo: 'busqueda_realizada',
    actor: accion.actor,
    que: 'puertas_secretas',
    hallazgos: hallazgos.map((p) => p.id),
  };
  if (zona.sala != null) {
    evBusqueda.zona = zona.sala;
  }
  ctx.emitir(evBusqueda);

  for (const p of hallazgos) {
    ctx.emitir({
      tipo: 'puerta_secreta_descubierta',
      puerta: p.id,
      pos: p.pos,
      por: accion.actor,
    });
    p.descubierta = true;
  }
}

export function plantillas(estado, actor) {
  const turno = estado?.turno;
  if (!turno || turno.actor !== actor || turno.accion_usada) {
    return [];
  }
  const figura = estado?.figuras?.find((f) => f?.id === actor);
  if (
    !figura ||
    figura.vivo === false ||
    figura.pos == null ||
    figura.bando !== 'heroe' ||
    turno.fase !== 'heroes'
  ) {
    return [];
  }
  return [{ tipo, actor, declarada: true }];
}

export function objetivos(estado, accion) {
  return [];
}
