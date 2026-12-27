import { enCasillaDeSalida, enEscalera, heroeEnJuego } from '../nucleo/escalera.js';
import { terminarMision, comprobarFin } from '../nucleo/fin.js';
import { resolverRescate } from '../nucleo/muerte.js';
import { finalizarAtaque } from '../nucleo/combate.js';

export const tipo = 'abandonar_mision';
export const tanda = 'A3c';

function resolverSalvarHeroe(ctx, { pendiente, accion, dados }) {
  resolverRescate(ctx, { pendiente, accion, dados });
  if (ctx.estado.pendiente?.contexto?.rescate) return; // falta el dado de la cura: se sigue al aportarlo (mover.js)
  seguirTrasRescate(ctx, pendiente?.contexto);
}

/** Tras un rescate (o la muerte), sigue lo que se había parado: el turno de Zargon, si el golpe fue suyo. */
export function seguirTrasRescate(ctx, contexto) {
  comprobarFin(ctx);
  if (contexto?.continuar && ctx.estado.fin == null) {
    finalizarAtaque(ctx, { continuar: contexto.continuar });
  }
}

export const resolutores = { salvar_heroe: resolverSalvarHeroe };

export function aplicar(ctx, accion) {
  if (accion.actor !== 'jugador') {
    ctx.rechazar('no_permitido_a_figura');
  }

  if (ctx.estado.mision?.estado !== 'en_curso') {
    ctx.rechazar('fuera_de_fase');
  }

  const haySalida = ctx.estado.tablero?.escalera || ctx.estado.tablero?.salida;
  if (haySalida) {
    const enJuego = (ctx.estado.figuras ?? []).filter(heroeEnJuego);
    // La retirada vale también con la puerta de salida sellada: si no, no habría forma de dejar la misión (27/12/2026).
    const todosEnEscalera = enJuego.every((h) => h.fuera === 'espera' || enEscalera(ctx.estado, h) || enCasillaDeSalida(ctx.estado, h));
    if (!todosEnEscalera) {
      ctx.rechazar('fuera_de_alcance');
    }
  }

  terminarMision(ctx, 'abandono', 'retirada_voluntaria');
}

// A7-11: la plantilla se ofrece siempre que la misión esté en curso; si hay héroes fuera de la
// escalera `accionesPosibles` la devuelve deshabilitada con el motivo de `aplicar` (`fuera_de_alcance`).
export function plantillas(estado, actor) {
  if (actor !== 'jugador') return [];
  if (estado?.mision?.estado !== 'en_curso') return [];
  return [{ tipo: 'abandonar_mision', actor: 'jugador' }];
}

export function objetivos() {
  return [];
}
