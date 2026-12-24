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
import { bloqueCaidoDe, perfilTrampa } from '../nucleo/trampas.js';
import {
  comprobarTurnoDeFigura,
  tirarOPedir,
} from '../nucleo/turno.js';
import { puedePasar } from '../geometria/geometria.js';
import {
  dadosPorTrampas,
  trampaALaVista,
  PASA_DESACTIVAR_HERRAMIENTAS,
  PASA_DESACTIVAR_INTUICION,
  todosLosDadosPasan,
} from '../geometria/movimiento.js';
import { vecina } from '../nucleo/coordenadas.js';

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

/**
 * 11/12/2026 (reglas de la casa): desactivar se hace PARADO DELANTE de la trampa (casilla contigua, o encima si ya estaba) y gasta
 * la acción. Si hay varias trampas a la vista seguidas en esa dirección, se desactivan todas a la vez con 2^n − 1 dados
 * (2 seguidas = 3 dados). Hay que pasar todos: 3 o más con herramientas, 2 o más por intuición del Enano.
 * Si falla NO hace daño ni dispara nada: se puede volver a intentar con otra acción.
 */
export function resolverDesactivacion(ctx, figura, contexto, dados) {
  const trampa = elementoPorRef(ctx.estado.tablero.trampas, contexto.trampa);
  if (!trampa) ctx.rechazar('no_encontrado');
  const pasaCon = contexto.con === 'herramientas'
    ? PASA_DESACTIVAR_HERRAMIENTAS
    : PASA_DESACTIVAR_INTUICION;
  const exito = todosLosDadosPasan(dados, pasaCon);
  ctx.emitir({
    tipo: 'desactivacion_resuelta',
    actor: figura.id,
    trampa: trampa.id,
    exito,
    con: contexto.con,
    pasa_con: pasaCon,
  });
  if (!exito) return;
  const ids = Array.isArray(contexto.trampas) && contexto.trampas.length > 0 ? contexto.trampas : [trampa.id];
  for (const id of ids) {
    const t = elementoPorRef(ctx.estado.tablero.trampas, id);
    if (!t) continue;
    t.desactivada = true;
    ctx.emitir({ tipo: 'trampa_desactivada', trampa: t.id, actor: figura.id, con: contexto.con });
    ctx.emitir({ tipo: 'trampa_eliminada', trampa: t.id, pos: t.pos });
    quitarTrampa(ctx, t);
  }
}

function direccionEntre(desde, hacia) {
  const a = parseCasilla(desde);
  const b = parseCasilla(hacia);
  if (!a || !b) return null;
  if (b.c > a.c) return 'E';
  if (b.c < a.c) return 'W';
  if (b.r > a.r) return 'S';
  if (b.r < a.r) return 'N';
  return null;
}

/** Trampas desactivables a la vista seguidas, empezando por `trampa`, en la dirección figura → trampa. */
export function tramoADesactivar(estado, figura, trampa) {
  const ids = [trampa.id];
  if (figura?.pos === trampa.pos) return ids;
  const dir = direccionEntre(figura.pos, trampa.pos);
  let casilla = trampa.pos;
  for (;;) {
    const sig = vecina(casilla, dir);
    if (!sig || !puedePasar(estado, casilla, sig, { figuras: false }).permitido) break;
    const otra = (estado?.tablero?.trampas ?? []).find((t) => t?.pos === sig && trampaALaVista(t));
    if (!otra || otra.mueble != null || otra.activada === true) break;
    if (!perfilTrampa(entradaCatalogo(estado, otra.ref), otra).desactivable) break;
    ids.push(otra.id);
    casilla = sig;
  }
  return ids;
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
  const perfil = perfilTrampa(ctx.catalogo(trampa.ref), trampa);
  if (!perfil.desactivable || trampa.activada === true || trampa.desactivada === true) {
    ctx.rechazar('trampa_no_desactivable');
  }
  if (ctx.estado.turno.accion_usada) ctx.rechazar('accion_ya_usada');

  const mueble = muebleDeTrampa(ctx.estado, trampa);
  let tramo = [trampa.id];
  if (mueble) {
    if (!figuraContiguaAMueble(figura, mueble)) ctx.rechazar('no_adyacente');
  } else if (figura.pos !== trampa.pos) {
    if (!sonContiguas(figura.pos, trampa.pos)) ctx.rechazar('no_adyacente');
    const paso = puedePasar(ctx.estado, figura.pos, trampa.pos, { figuras: false });
    if (!paso.permitido) ctx.rechazar('camino_bloqueado');
    tramo = tramoADesactivar(ctx.estado, figura, trampa);
  }

  // Desactivar es la acción del turno, pero no da el movimiento por terminado (MOV-03): si sale bien, se puede seguir moviendo.
  ctx.estado.turno.accion_usada = true;
  ctx.estado.turno.accion = tipo;
  const contexto = { trampa: trampa.id, con: conMedio };
  if (tramo.length > 1) contexto.trampas = tramo;
  const resultado = tirarOPedir(ctx, {
    actor: figura.id,
    para: 'desactivacion',
    dados: { movimiento: dadosPorTrampas(tramo.length) },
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
      const perfil = perfilTrampa(entradaCatalogo(estado, trampa.ref), trampa);
      return trampa?.descubierta === true
        && trampa.activada !== true
        && trampa.desactivada !== true
        && perfil.desactivable;
    })
    .map((trampa) => trampa.id);
}
