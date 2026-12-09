// comprobaciones.js — Validaciones y comprobaciones de reglas para DesHero (A3a).
// Cada función de comprobación rechaza lanzando ctx.rechazar(motivo, detalle?).

/**
 * Devuelve true si el id corresponde a un actor especial del sistema.
 */
export function esActorEspecial(id) {
  return id === 'zargon' || id === 'sistema' || id === 'jugador';
}

/**
 * Comprueba que la partida no haya terminado.
 * Rechaza con 'partida_terminada' si estado.fin != null o mision.estado es 'ganada', 'perdida' o 'abandonada'.
 */
export function comprobarPartidaTerminada(ctx) {
  const estado = ctx.estado;
  const misionEstado = estado?.mision?.estado;
  if (
    estado?.fin != null ||
    misionEstado === 'ganada' ||
    misionEstado === 'perdida' ||
    misionEstado === 'abandonada'
  ) {
    ctx.rechazar('partida_terminada', 'La partida o misión ya ha terminado');
  }
}

/**
 * Comprueba que no haya ninguna acción pendiente de resolución.
 * Rechaza con 'pendiente_sin_resolver' si estado.pendiente != null.
 */
export function comprobarPendiente(ctx) {
  if (ctx.estado?.pendiente != null) {
    ctx.rechazar('pendiente_sin_resolver', 'Hay una tirada o elección pendiente de resolver');
  }
}

/**
 * Comprueba que haya un pendiente del tipo solicitado ('tirada' o 'eleccion')
 * y que el actor de la acción sea el actor del pendiente.
 * Rechaza con 'nada_pendiente' si no hay pendiente o el tipo no coincide.
 * Rechaza con 'no_es_su_turno' si el actor no coincide.
 */
export function comprobarHayPendiente(ctx, tipo) {
  const pendiente = ctx.estado?.pendiente;
  if (pendiente == null || pendiente.tipo !== tipo) {
    ctx.rechazar('nada_pendiente', `No hay pendiente de tipo '${tipo}'`);
  }
  if (ctx.accion?.actor !== pendiente.actor) {
    ctx.rechazar('no_es_su_turno', `El pendiente corresponde a '${pendiente.actor}', no a '${ctx.accion?.actor}'`);
  }
}

/**
 * Busca la figura del actor (accion.actor) en ctx.estado.figuras.
 * Rechaza con 'no_encontrado' si no existe.
 * Rechaza con 'figura_muerta' si vivo === false o pos == null (fuera de fase de preparación).
 * Devuelve la figura encontrada dentro del estado de trabajo.
 */
export function obtenerFiguraActor(ctx) {
  const actorId = ctx.accion?.actor;
  const figura = ctx.estado?.figuras?.find((f) => f && f.id === actorId);
  if (!figura) {
    ctx.rechazar('no_encontrado', `Figura '${actorId}' no encontrada en el estado`);
  }

  const fase = ctx.estado?.turno?.fase;
  const estaMuerta = figura.vivo === false || (figura.pos == null && fase !== 'preparacion');
  if (estaMuerta) {
    ctx.rechazar('figura_muerta', `La figura '${actorId}' está muerta o no tiene posición`);
  }

  return figura;
}

/**
 * Comprueba que la figura pertenezca a uno de los bandos permitidos.
 * Rechaza con 'no_permitido_a_figura' si su bando no está en bandosPermitidos.
 */
export function comprobarBando(ctx, figura, bandosPermitidos) {
  if (!bandosPermitidos.includes(figura?.bando)) {
    ctx.rechazar('no_permitido_a_figura', `Bando '${figura?.bando}' no permitido`);
  }
}

/**
 * Comprueba que la figura actúe en su turno y fase adecuados:
 * - fase === 'heroes' (si no, 'fuera_de_fase')
 * - actor === figura.id (si no, 'no_es_su_turno')
 */
export function comprobarFaseYTurno(ctx, figura) {
  const turno = ctx.estado?.turno;
  if (turno?.fase !== 'heroes') {
    ctx.rechazar('fuera_de_fase', `Fase actual '${turno?.fase}', se requiere 'heroes'`);
  }
  if (turno?.actor !== figura?.id) {
    ctx.rechazar('no_es_su_turno', `Turno actual de '${turno?.actor}', no de '${figura?.id}'`);
  }
}

/**
 * Comprueba si el actor especial (zargon, sistema, jugador) está en la lista de permitidos.
 * Rechaza con 'no_permitido_a_figura' si no está permitido.
 */
export function comprobarActorEspecial(ctx, permitidos) {
  const actor = ctx.accion?.actor;
  if (!permitidos.includes(actor)) {
    ctx.rechazar('no_permitido_a_figura', `Actor especial '${actor}' no permitido para esta acción`);
  }
}
