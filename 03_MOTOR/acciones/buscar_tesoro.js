// buscar_tesoro.js — Acción de buscar tesoro en una habitación (A3d, W3).
// Módulos ES puros sin dependencias de Node. Todo JSON serializable.

import {
  comprobarBando,
  esActorEspecial,
  obtenerFiguraActor,
} from '../nucleo/comprobaciones.js';
import {
  comprobarTurnoDeFigura,
  consumirAccion,
  terminarTurnoHeroe,
} from '../nucleo/turno.js';
import {
  marcarTesoroEspecialObtenido,
  puedeBuscarTesoro,
  resolverCarta,
  resolverTesoroEspecial,
  robarCarta,
  tesoroEspecialDeSala,
  trampaDeMobiliarioEnZona,
} from '../nucleo/tesoro.js';
import { activarTrampa } from '../nucleo/trampas.js';
import { cogerPieza, piezaParaCoger } from '../nucleo/carga.js';
import { caidosAlAlcance, recogerDelCaido } from '../nucleo/caidos.js';
import { monstruosALaVista } from '../nucleo/zona.js';
import { salaDe } from '../geometria/geometria.js';
import { tesoroDeMomentoPendiente } from '../nucleo/momentos.js';

export const tipo = 'buscar_tesoro';
export const tanda = 'A3d';

export function busquedaProhibida(estado, figura, que) {
  if (!figura?.pos) return false;
  const geom = estado.datos?.geometria;
  const sala = salaDe(geom, figura.pos);
  if (sala == null) return false;
  return (estado.mision?.sin_busqueda ?? []).some((entrada) =>
    (entrada.que ?? ['tesoro']).includes(que)
    && (entrada.casillas ?? []).some((c) => salaDe(geom, c) === sala));
}

export function aplicar(ctx, accion) {
  if (esActorEspecial(accion.actor)) {
    ctx.rechazar('no_permitido_a_figura');
  }

  const figura = obtenerFiguraActor(ctx);
  comprobarBando(ctx, figura, ['heroe', 'aliado']);
  comprobarTurnoDeFigura(ctx, figura);

  // R21 (26/12/2026): con `de`, busca en el cuerpo de un héroe caído que tenga al lado. Ni carta, ni sala registrada, ni importa quién mire.
  if (accion.de != null) {
    if (ctx.estado.turno.accion_usada) ctx.rechazar('accion_ya_usada');
    const caido = caidosAlAlcance(ctx.estado, figura).find((f) => f.id === accion.de);
    if (!caido) ctx.rechazar('objetivo_invalido');
    consumirAccion(ctx, tipo);
    recogerDelCaido(ctx, figura, caido);
    return;
  }

  if (busquedaProhibida(ctx.estado, figura, 'tesoro')) ctx.rechazar('busqueda_prohibida');

  if (ctx.estado.turno.accion_usada) {
    ctx.rechazar('accion_ya_usada');
  }

  // La declaración previa es opcional: sin `declarada` vale; solo se rechaza una declaración explícitamente negada (ACC-C22).
  if (accion.declarada === false) {
    const declaraciones = ctx.estado.turno?.declaraciones;
    const previa = Array.isArray(declaraciones) && declaraciones.some((d) => d?.tipo === 'busqueda_tesoro' || d?.tipo === 'tesoro');
    if (!previa) ctx.rechazar('declaracion_requerida');
  }
  // Campo misión 4 (01/12/2026): en una misión de transporte, «Buscar tesoro» junto a una pieza (arcón) la coge en vez de robar
  // carta. Vale aunque el héroe ya hubiera buscado tesoro en esa sala y aunque la pieza quedara en un pasillo (portador muerto).
  const pieza = piezaParaCoger(ctx.estado, figura);
  if (pieza) {
    if (monstruosALaVista(ctx.estado, figura).length > 0) ctx.rechazar('monstruos_a_la_vista');
    consumirAccion(ctx, tipo);
    const geom = ctx.estado.datos?.geometria;
    const salaPieza = geom ? salaDe(geom, pieza.pos) : null;
    const evBusqueda = { tipo: 'busqueda_realizada', actor: accion.actor, que: 'tesoro' };
    if (salaPieza !== null) evBusqueda.zona = salaPieza;
    ctx.emitir(evBusqueda);
    cogerPieza(ctx, figura, pieza);
    return;
  }

  const check = puedeBuscarTesoro(ctx.estado, figura);
  if (!check.puede) {
    ctx.rechazar(check.motivo);
  }

  const idSala = check.sala;
  const zona = check.zona;
  const tesoroMomento = tesoroDeMomentoPendiente(ctx.estado, figura);

  consumirAccion(ctx, tipo);

  ctx.emitir({
    tipo: 'busqueda_realizada',
    actor: accion.actor,
    que: 'tesoro',
    zona: idSala,
  });

  ctx.emitir({
    tipo: 'sala_explorada',
    actor: accion.actor,
    busqueda: 'tesoro',
    habitacion: idSala,
  });

  ctx.estado.exploraciones = ctx.estado.exploraciones ?? [];
  ctx.estado.exploraciones.push({
    heroe: figura.id,
    habitacion: idSala,
    tipo: 'tesoro',
  });

  // Trampa de mobiliario o cofre en la zona
  const trampaMueble = trampaDeMobiliarioEnZona(ctx.estado, zona);
  if (trampaMueble && trampaMueble.desactivada !== true) {
    activarTrampa(ctx, figura, trampaMueble, { causa: 'busqueda_tesoro' });
    const evTerminado = ctx.eventos.find((e) => e.tipo === 'turno_heroe_terminado');
    if (evTerminado) {
      evTerminado.motivo = 'cofre_trampa';
    } else {
      terminarTurnoHeroe(ctx, figura, 'cofre_trampa');
    }
    return;
  }

  // El tesoro descrito por un momento sustituye tanto la carta como el tesoro de nota.
  if (tesoroMomento) return;

  // Tesoro especial de la sala
  const especial = tesoroEspecialDeSala(ctx.estado, idSala);
  if (especial !== null && especial !== undefined) {
    marcarTesoroEspecialObtenido(ctx.estado, idSala, accion.actor);
    resolverTesoroEspecial(ctx, accion.actor, idSala, especial);
    return;
  }

  // Robar carta del mazo de tesoro
  const cartaId = robarCarta(ctx, 'tesoro', accion.actor);
  resolverCarta(ctx, accion.actor, cartaId);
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
  const cuerpos = caidosAlAlcance(estado, figura).map((f) => ({ tipo, actor, declarada: true, de: f.id }));
  if (busquedaProhibida(estado, figura, 'tesoro')) return cuerpos;
  return [{ tipo, actor, declarada: true }, ...cuerpos];
}

export function objetivos(estado, accion) {
  return [];
}
