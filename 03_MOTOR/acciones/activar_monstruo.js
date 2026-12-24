// activar_monstruo.js — Manejador para activar un monstruo individual (A3c §6).

import { figuraPorId } from '../nucleo/estado.js';
import { ordenActivacion } from '../nucleo/zargon_ia.js';
import { activarMonstruo } from '../nucleo/zargon.js';
import { estaDominada } from '../nucleo/estados.js';

export const tipo = 'activar_monstruo';
export const tanda = 'A3c';

export function aplicar(ctx, accion) {
  if (accion.actor !== 'zargon') {
    ctx.rechazar('no_permitido_a_figura');
  }

  if (ctx.estado.turno.fase !== 'zargon') {
    ctx.rechazar('fuera_de_fase');
  }

  if (ctx.estado.turno.actor !== 'zargon' && ctx.estado.turno.actor !== accion.monstruo) {
    ctx.rechazar('no_es_su_turno');
  }

  const monstruo = figuraPorId(ctx.estado, accion.monstruo);
  if (!monstruo) {
    ctx.rechazar('no_encontrado');
  }

  const dominada = estaDominada(ctx.estado, monstruo);
  if (monstruo.bando === 'aliado' && !dominada) {
    ctx.rechazar('no_permitido_a_figura');
  }

  if (
    (monstruo.bando !== 'monstruo' && !dominada) ||
    monstruo.vivo === false ||
    !monstruo.pos ||
    monstruo.oculto === true
  ) {
    ctx.rechazar('objetivo_invalido');
  }

  if (ctx.estado.turno.monstruos_activados?.includes(accion.monstruo)) {
    ctx.rechazar('duplicado');
  }

  return activarMonstruo(ctx, accion.monstruo, { plan: accion.plan, modo: 'uno' });
}

export function plantillas(estado, actor) {
  if (actor !== 'zargon') return [];
  if (estado?.fin != null || estado?.pendiente != null) return [];
  if (['ganada', 'perdida', 'abandonada'].includes(estado?.mision?.estado)) return [];
  if (estado?.turno?.fase !== 'zargon' || estado?.turno?.actor !== 'zargon') return [];

  return ordenActivacion(estado).map((id) => ({
    tipo,
    actor: 'zargon',
    monstruo: id,
  }));
}

export function objetivos(estado, accion) {
  const actor = typeof accion === 'string' ? accion : (accion?.actor ?? 'zargon');
  if (actor !== 'zargon') return [];
  if (estado?.fin != null || estado?.pendiente != null) return [];
  if (['ganada', 'perdida', 'abandonada'].includes(estado?.mision?.estado)) return [];
  if (estado?.turno?.fase !== 'zargon') return [];

  return ordenActivacion(estado);
}
