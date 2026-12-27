import { figuraPorId } from '../nucleo/estado.js';
import { cerrojoDeSalida, enCasillaDeSalida, enDestinoDeSalida, selloDeSalida } from '../nucleo/escalera.js';
import { puedeSalirDirecto } from '../nucleo/salida_directa.js';
import { terminarTurnoHeroe } from '../nucleo/turno.js';

export const tipo = 'salir_de_la_partida';
export const tanda = 'A3i';

function figuraActiva(estado, actor) {
  const id = actor === 'jugador' ? estado?.turno?.actor : actor;
  return figuraPorId(estado, id);
}

export function aplicar(ctx, accion) {
  if (ctx.estado.turno?.fase !== 'heroes') ctx.rechazar('fuera_de_fase');
  const figura = figuraActiva(ctx.estado, accion.actor);
  if (!figura || ctx.estado.turno.actor !== figura.id) ctx.rechazar('no_es_su_turno');
  if (figura.bando !== 'heroe') ctx.rechazar('no_permitido_a_figura');
  if (figura.vivo === false) ctx.rechazar('figura_muerta');
  // 23/12/2026 (R11): desde la escalera o la salida, siempre; desde lejos, con el objetivo cumplido y un camino sin peligro.
  if (!enDestinoDeSalida(ctx.estado, figura) && !puedeSalirDirecto(ctx.estado, figura)) {
    // 27/12/2026: ante la puerta sellada se dice por qué (hay que vencer antes a su guardián).
    const sello = enCasillaDeSalida(ctx.estado, figura) ? selloDeSalida(ctx.estado) : null;
    if (sello) ctx.rechazar('puerta_sellada', sello.motivo);
    if (enCasillaDeSalida(ctx.estado, figura) && cerrojoDeSalida(ctx.estado)) ctx.rechazar('puerta_sellada', 'La puerta de salida está cerrada: antes hay que abrirla.');
    ctx.rechazar('fuera_de_alcance');
  }

  const cobra = ctx.estado.mision?.objetivo?.cumplido === true;
  figura.fuera = 'salio';
  figura.cobra = cobra;
  figura.pos = null;
  ctx.emitir({ tipo: 'heroe_sale', heroe: figura.id, cobra });
  terminarTurnoHeroe(ctx, figura, 'salida');
}

export function plantillas(estado, actor) {
  if (estado?.turno?.fase !== 'heroes') return [];
  const figura = figuraActiva(estado, actor);
  if (!figura || estado.turno.actor !== figura.id || figura.bando !== 'heroe' || figura.vivo === false || figura.pos == null) return [];
  return [{ tipo, actor }];
}

export function objetivos() {
  return [];
}
