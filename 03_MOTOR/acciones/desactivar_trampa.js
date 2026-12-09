import {
  comprobarBando,
  esActorEspecial,
  obtenerFiguraActor,
} from '../nucleo/comprobaciones.js';
import { casillasDePieza, parseCasilla } from '../nucleo/coordenadas.js';
import {
  elementoPorRef,
  entradaCatalogo,
  figuraPorId,
} from '../nucleo/estado.js';
import { activarTrampa, bloqueCaidoDe, entrarEnCasilla, perfilTrampa } from '../nucleo/trampas.js';
import {
  comprobarMovimientoNoTerminado,
  comprobarTurnoDeFigura,
  gastarMovimiento,
  tirarOPedir,
} from '../nucleo/turno.js';
import { puedePasar } from '../geometria/geometria.js';
import { costeCasilla } from '../geometria/movimiento.js';

export const tipo = 'desactivar_trampa';
export const tanda = 'A3b';

function referenciaEquipo(item) {
  return typeof item === 'string' ? item : item?.ref ?? item?.id;
}

function tieneHerramientas(estado, figura) {
  for (const item of figura?.equipo ?? []) {
    const entrada = entradaCatalogo(estado, referenciaEquipo(item));
    if ((entrada?.efectos ?? []).some(
      (efecto) => typeof efecto === 'string' && efecto.startsWith('desactivar_trampas')
    )) {
      return true;
    }
  }
  return false;
}

function tieneIntuicion(estado, figura) {
  const entrada = entradaCatalogo(estado, figura?.ref);
  const habilidades = [];
  if (entrada?.habilidad != null) habilidades.push(entrada.habilidad);
  if (Array.isArray(entrada?.habilidades)) habilidades.push(...entrada.habilidades);
  else if (entrada?.habilidades != null) habilidades.push(entrada.habilidades);
  return habilidades.some((habilidad) => {
    const texto = typeof habilidad === 'string'
      ? habilidad
      : `${habilidad?.nombre ?? ''} ${habilidad?.texto ?? ''}`;
    return /desactiva/i.test(texto) && /sin herramientas/i.test(texto);
  });
}

export function medioDesactivacion(estado, figura) {
  if (tieneHerramientas(estado, figura)) return 'herramientas';
  if (tieneIntuicion(estado, figura)) return 'intuicion';
  return null;
}

function muebleDeTrampa(estado, trampa) {
  const muebles = estado?.tablero?.muebles ?? [];
  if (trampa.mueble != null) {
    const indicado = elementoPorRef(muebles, trampa.mueble);
    if (indicado) return indicado;
  }
  return muebles.find((mueble) => casillasDePieza(mueble).includes(trampa.pos)) ?? null;
}

function sonContiguas(a, b) {
  const pa = parseCasilla(a);
  const pb = parseCasilla(b);
  return pa != null && pb != null && Math.abs(pa.c - pb.c) + Math.abs(pa.r - pb.r) === 1;
}

function figuraContiguaAMueble(figura, mueble) {
  return casillasDePieza(mueble).some((casilla) => sonContiguas(figura.pos, casilla));
}

function quitarTrampa(ctx, trampa) {
  const indice = ctx.estado.tablero.trampas.findIndex((item) => item?.id === trampa.id);
  if (indice >= 0) ctx.estado.tablero.trampas.splice(indice, 1);
  for (const mueble of ctx.estado.tablero.muebles ?? []) {
    if (
      mueble.trampa === trampa.id
      || mueble.trampa === trampa.ref
      || (trampa.mueble != null && mueble.id === trampa.mueble)
    ) {
      delete mueble.trampa;
    }
  }
}

export function resolverDesactivacion(ctx, figura, contexto, dados) {
  const trampa = elementoPorRef(ctx.estado.tablero.trampas, contexto.trampa);
  if (!trampa) ctx.rechazar('no_encontrado');
  const resultado = (dados ?? []).find((dado) => dado?.dado === 'combate')?.resultado;
  const exito = contexto.con === 'herramientas'
    ? resultado !== 'calavera'
    : resultado !== 'escudo_negro';
  ctx.emitir({
    tipo: 'desactivacion_resuelta',
    actor: figura.id,
    trampa: trampa.id,
    exito,
    con: contexto.con,
  });
  if (exito) {
    trampa.desactivada = true;
    ctx.emitir({
      tipo: 'trampa_desactivada',
      trampa: trampa.id,
      actor: figura.id,
      con: contexto.con,
    });
    ctx.emitir({ tipo: 'trampa_eliminada', trampa: trampa.id, pos: trampa.pos });
    quitarTrampa(ctx, trampa);
  } else {
    activarTrampa(ctx, figura, trampa, { causa: 'desactivacion_fallida' });
  }
}

/**
 * REGLA DE LA CASA (usuario, 23/11/2026, decisión 111): un bloque movedizo ya caído se puede DESPEJAR con la acción «desactivar» de quien
 * sabe desactivar trampas (el Enano por intuición, o cualquiera con herramientas). Elecciones por defecto, PENDIENTES DE CONFIRMAR por el
 * usuario: gasta la acción del turno, hay que estar junto al bloque (lado con lado, sin pared ni puerta cerrada de por medio), no hay
 * tirada (no puede fallar) y la casilla queda libre del todo (la trampa desaparece, no vuelve a saltar).
 */
function despejarBloque(ctx, figura, trampa, bloque, conMedio) {
  if (ctx.estado.turno.accion_usada) ctx.rechazar('accion_ya_usada');
  const junto = casillasDePieza(bloque).some((casilla) => (
    sonContiguas(figura.pos, casilla)
    && puedePasar(ctx.estado, figura.pos, casilla).motivo === 'casilla_bloqueada'
  ));
  if (!junto) ctx.rechazar('no_adyacente');

  ctx.estado.turno.accion_usada = true;
  ctx.estado.turno.accion = tipo;
  const bloqueadas = ctx.estado.tablero.casillas_bloqueadas;
  bloqueadas.splice(bloqueadas.indexOf(bloque), 1);
  ctx.emitir({
    tipo: 'bloque_despejado',
    actor: figura.id,
    trampa: trampa.id,
    pos: trampa.pos,
    con: conMedio,
  });
  ctx.emitir({ tipo: 'trampa_eliminada', trampa: trampa.id, pos: trampa.pos });
  quitarTrampa(ctx, trampa);
}

export function aplicar(ctx, accion) {
  if (esActorEspecial(accion.actor)) ctx.rechazar('no_permitido_a_figura');
  const figura = obtenerFiguraActor(ctx);
  comprobarBando(ctx, figura, ['heroe', 'aliado']);
  comprobarTurnoDeFigura(ctx, figura);

  const trampa = elementoPorRef(ctx.estado.tablero.trampas, accion.trampa);
  if (!trampa) ctx.rechazar('no_encontrado');
  if (trampa.descubierta !== true) ctx.rechazar('trampa_no_descubierta');
  const conMedio = medioDesactivacion(ctx.estado, figura);
  if (conMedio == null) ctx.rechazar('sin_herramientas');
  const bloque = bloqueCaidoDe(ctx.estado, trampa);
  if (bloque) {
    despejarBloque(ctx, figura, trampa, bloque, conMedio);
    return;
  }
  const perfil = perfilTrampa(ctx.catalogo(trampa.ref));
  if (!perfil.desactivable || trampa.activada === true || trampa.desactivada === true) {
    ctx.rechazar('trampa_no_desactivable');
  }
  if (ctx.estado.turno.accion_usada) ctx.rechazar('accion_ya_usada');

  const mueble = muebleDeTrampa(ctx.estado, trampa);
  let debeMover = false;
  let coste = 0;
  if (mueble) {
    if (!figuraContiguaAMueble(figura, mueble)) ctx.rechazar('no_adyacente');
  } else if (figura.pos !== trampa.pos) {
    if (!sonContiguas(figura.pos, trampa.pos)) ctx.rechazar('no_adyacente');
    comprobarMovimientoNoTerminado(ctx);
    coste = costeCasilla(ctx.estado, figura, trampa.pos);
    if (ctx.estado.turno.movimiento.restante < coste) ctx.rechazar('sin_movimiento');
    const paso = puedePasar(ctx.estado, figura.pos, trampa.pos, {
      figuras: true,
      figura: figura.id,
    });
    if (!paso.permitido) {
      if (paso.motivo === 'figura') ctx.rechazar('casilla_ocupada');
      ctx.rechazar('camino_bloqueado');
    }
    debeMover = true;
  }

  if (debeMover) {
    const desde = figura.pos;
    figura.pos = trampa.pos;
    if (figura.en_foso === true) figura.en_foso = false;
    gastarMovimiento(ctx, coste);
    ctx.emitir({
      tipo: 'figura_reubicada',
      figura: figura.id,
      desde,
      hasta: figura.pos,
      motivo: 'trampa',
    });
    entrarEnCasilla(ctx, figura, figura.pos, {
      causa: 'entrada',
      activarTrampas: false,
    });
  }

  // Desactivar es la acción del turno, pero se hace DENTRO del movimiento (se va a la casilla de la trampa y, si se logra, se sigue: MOV-03):
  // no da el movimiento por terminado como hacen las demás acciones (consumirAccion).
  ctx.estado.turno.accion_usada = true;
  ctx.estado.turno.accion = tipo;
  const contexto = { trampa: trampa.id, con: conMedio };
  const resultado = tirarOPedir(ctx, {
    actor: figura.id,
    para: 'desactivacion',
    dados: { combate: 1 },
    aportadas: accion.tiradas,
    contexto,
  });
  if (resultado) resolverDesactivacion(ctx, figura, contexto, resultado.dados);
}

function resolverPendiente(ctx, { pendiente, dados }) {
  const figura = figuraPorId(ctx.estado, pendiente.actor);
  if (!figura) ctx.rechazar('no_encontrado');
  resolverDesactivacion(ctx, figura, pendiente.contexto ?? {}, dados);
}

export const resolutores = { desactivacion: resolverPendiente };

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
    .filter((trampa) => {
      if (trampa?.descubierta === true && bloqueCaidoDe(estado, trampa)) return true;
      const perfil = perfilTrampa(entradaCatalogo(estado, trampa.ref));
      return trampa?.descubierta === true
        && trampa.activada !== true
        && trampa.desactivada !== true
        && perfil.desactivable;
    })
    .map((trampa) => trampa.id);
}
