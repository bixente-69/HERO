// ejecutar_zargon.js — Manejador para el turno automático completo de Zargon (A3c §6).

import { ordenActivacion } from '../nucleo/zargon_ia.js';
import { ejecutarZargon } from '../nucleo/zargon.js';

export const tipo = 'ejecutar_zargon';
export const tanda = 'A3c';

export function aplicar(ctx, accion) {
  if (accion.actor !== 'zargon' && accion.actor !== 'sistema') {
    ctx.rechazar('no_permitido_a_figura');
  }

  if (ctx.estado.turno.fase !== 'zargon') {
    ctx.rechazar('fuera_de_fase');
  }

  if (ctx.estado.turno.actor !== 'zargon') {
    ctx.rechazar('no_es_su_turno');
  }

  return ejecutarZargon(ctx);
}

export function plantillas(estado, actor) {
  if (actor !== 'zargon' && actor !== 'sistema') return [];
  if (estado?.fin != null || estado?.pendiente != null) return [];
  if (['ganada', 'perdida', 'abandonada'].includes(estado?.mision?.estado)) return [];
  if (estado?.turno?.fase !== 'zargon' || estado?.turno?.actor !== 'zargon') return [];

  return [{ tipo, actor }];
}

export function objetivos(estado, accion) {
  const actor = typeof accion === 'string' ? accion : (accion?.actor ?? 'zargon');
  if (actor !== 'zargon' && actor !== 'sistema') return [];
  if (estado?.fin != null || estado?.pendiente != null) return [];
  if (['ganada', 'perdida', 'abandonada'].includes(estado?.mision?.estado)) return [];
  if (estado?.turno?.fase !== 'zargon' || estado?.turno?.actor !== 'zargon') return [];

  return ordenActivacion(estado);
}
