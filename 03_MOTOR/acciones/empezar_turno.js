import { figuraPorId } from '../nucleo/estado.js';
import { empezarTurnoDe, esAliadoDeMision, ordenEfectivo } from '../nucleo/turno.js';

export const tipo = 'empezar_turno';
export const tanda = 'A3b';

function turnoSinEmpezar(turno) {
  return turno.actor == null
    || turno.jugaron.includes(turno.actor)
    || (
      turno.movimiento.estado === 'sin_empezar'
      && turno.movimiento.total === null
      && !turno.accion_usada
      && (!turno.declaraciones || turno.declaraciones.length === 0)
    );
}

function heroesElegibles(estado, actor) {
  if (actor !== 'jugador' || estado?.turno?.fase !== 'heroes') return [];
  if (!turnoSinEmpezar(estado.turno)) return [];
  const orden = ordenEfectivo(estado);
  return orden
    .map((id) => figuraPorId(estado, id))
    .filter((figura) => (
      figura
      && (figura.bando === 'heroe' || esAliadoDeMision(figura))
      && figura.vivo !== false
      && (figura.pos != null || (figura.bando === 'heroe' && figura.fuera === 'espera'))
      && figura.fuera !== 'salio'
      && figura.oculto !== true
      && !estado.turno.jugaron.includes(figura.id)
    ));
}

export function aplicar(ctx, accion) {
  if (accion.actor !== 'jugador') ctx.rechazar('no_permitido_a_figura');
  if (ctx.estado.turno.fase !== 'heroes') ctx.rechazar('fuera_de_fase');

  const heroe = figuraPorId(ctx.estado, accion.heroe);
  if (!heroe) ctx.rechazar('no_encontrado');
  if (heroe.vivo === false) ctx.rechazar('figura_muerta');
  if (heroe.fuera === 'salio' || (heroe.pos == null && heroe.fuera !== 'espera')) {
    ctx.rechazar('objetivo_invalido');
  }
  if (
    !ordenEfectivo(ctx.estado).includes(heroe.id)
    || ctx.estado.turno.jugaron.includes(heroe.id)
    || heroe.oculto === true
    || (heroe.bando !== 'heroe' && !esAliadoDeMision(heroe))
  ) {
    ctx.rechazar('objetivo_invalido');
  }
  if (!turnoSinEmpezar(ctx.estado.turno)) {
    ctx.rechazar('no_es_su_turno', 'turno en curso');
  }

  empezarTurnoDe(ctx, heroe.id);
}

export function plantillas(estado, actor) {
  return heroesElegibles(estado, actor).map((heroe) => ({
    tipo,
    actor,
    heroe: heroe.id,
  }));
}

export function objetivos(estado, accion) {
  const actor = typeof accion === 'string' ? accion : accion?.actor;
  return heroesElegibles(estado, actor).map((heroe) => heroe.id);
}
