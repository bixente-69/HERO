import {
  comprobarBando,
  esActorEspecial,
  obtenerFiguraActor,
} from '../nucleo/comprobaciones.js';
import { elementoPorRef, entradaCatalogo, figuraPorId } from '../nucleo/estado.js';
import { parseCasilla } from '../nucleo/coordenadas.js';
import { activarTrampa, entrarEnCasilla, perfilTrampa } from '../nucleo/trampas.js';
import {
  COSTE_SALTO,
  comprobarMovimientoNoTerminado,
  comprobarTurnoDeFigura,
  gastarMovimiento,
  tirarOPedir,
} from '../nucleo/turno.js';
import { destinosSalto, PASA_SALTO, todosLosDadosPasan } from '../geometria/movimiento.js';
import { gastarGuardados } from '../nucleo/estados.js';
import { resolverSaltoEnRuta } from './mover.js';

// 11/12/2026 (reglas de la casa): el salto ya NO es una acción aparte. Se salta/esquiva MOVIENDO a una casilla al otro lado de
// la trampa (ver mover.js, resolverSaltoEnRuta): cuesta 1 casilla por trampa y se tiran 2^n − 1 dados. Esta acción se conserva
// solo para partidas guardadas y casos antiguos; ya no se ofrece (plantillas y objetivos vacíos).

export const tipo = 'saltar_trampa';
export const tanda = 'A3b';

function esHeroeOAliado(figura) {
  return figura?.bando === 'heroe' || figura?.bando === 'aliado';
}

function esContigua(figura, trampa) {
  const a = parseCasilla(figura?.pos);
  const b = parseCasilla(trampa?.pos);
  return a != null && b != null && Math.abs(a.c - b.c) + Math.abs(a.r - b.r) === 1;
}

function comprobarSaltable(ctx, trampa) {
  const perfil = perfilTrampa(ctx.catalogo(trampa.ref), trampa);
  if (
    perfil.saltable === 'no'
    || (perfil.saltable === 'antes_de_activar' && trampa.activada === true)
  ) {
    ctx.rechazar('trampa_no_saltable');
  }
}

export function resolverSalto(ctx, figura, contexto, dados) {
  const trampa = elementoPorRef(ctx.estado.tablero.trampas, contexto.trampa);
  if (!trampa) ctx.rechazar('no_encontrado');
  const fallo = !todosLosDadosPasan(dados, PASA_SALTO);
  gastarMovimiento(ctx, COSTE_SALTO);
  figura.en_foso = false;
  if (fallo) figura.pos = trampa.pos;
  else figura.pos = contexto.destino;
  ctx.emitir({
    tipo: 'salto_resuelto',
    actor: figura.id,
    trampa: trampa.id,
    exito: !fallo,
    destino: contexto.destino,
    casillas_gastadas: COSTE_SALTO,
    pasa_con: PASA_SALTO,
  });

  if (esHeroeOAliado(figura)) {
    gastarGuardados(ctx, figura);
  }

  if (fallo) {
    activarTrampa(ctx, figura, trampa, { causa: 'salto_fallido' });
  } else {
    entrarEnCasilla(ctx, figura, contexto.destino, { causa: 'entrada' });
  }
}

export function aplicar(ctx, accion) {
  if (esActorEspecial(accion.actor)) ctx.rechazar('no_permitido_a_figura');
  const figura = obtenerFiguraActor(ctx);
  comprobarBando(ctx, figura, ['heroe', 'aliado']);
  comprobarTurnoDeFigura(ctx, figura);

  const trampa = elementoPorRef(ctx.estado.tablero.trampas, accion.trampa);
  if (!trampa) ctx.rechazar('no_encontrado');
  if (trampa.descubierta !== true) ctx.rechazar('trampa_no_descubierta');
  comprobarSaltable(ctx, trampa);
  comprobarMovimientoNoTerminado(ctx);
  if (ctx.estado.turno.movimiento.restante < COSTE_SALTO) {
    ctx.rechazar('requisitos_salto');
  }
  if (parseCasilla(accion.destino) == null) ctx.rechazar('objetivo_invalido');
  if (!esContigua(figura, trampa)) ctx.rechazar('no_adyacente');
  const destinos = destinosSalto(ctx.estado, figura.id, trampa.id);
  if (!destinos.includes(accion.destino)) ctx.rechazar('requisitos_salto');

  const contexto = { trampa: trampa.id, destino: accion.destino };
  const resultado = tirarOPedir(ctx, {
    actor: figura.id,
    para: 'salto',
    dados: { movimiento: 1 },
    aportadas: accion.tiradas,
    contexto,
  });
  if (resultado) resolverSalto(ctx, figura, contexto, resultado.dados);
}

function resolverPendiente(ctx, { pendiente, dados }) {
  const figura = figuraPorId(ctx.estado, pendiente.actor);
  if (!figura) ctx.rechazar('no_encontrado');
  if (pendiente.contexto?.en_ruta === true) {
    resolverSaltoEnRuta(ctx, figura, pendiente.contexto, dados);
    return;
  }
  resolverSalto(ctx, figura, pendiente.contexto ?? {}, dados);
}

export const resolutores = { salto: resolverPendiente };

function actorElegible(estado, actor) {
  const figura = figuraPorId(estado, actor);
  return figura != null
    && figura.vivo !== false
    && figura.pos != null
    && esHeroeOAliado(figura)
    && estado?.turno?.fase === 'heroes'
    && estado?.turno?.actor === actor;
}

export function plantillas(estado, actor) {
  return [];
}

export function plantillasAntiguas(estado, actor) {
  if (!actorElegible(estado, actor)) return [];
  const resultado = [];
  for (const trampa of estado?.tablero?.trampas ?? []) {
    if (trampa?.descubierta !== true) continue;
    for (const destino of destinosSalto(estado, actor, trampa.id)) {
      resultado.push({ tipo, actor, trampa: trampa.id, destino });
    }
  }
  return resultado;
}

export function objetivos(estado, accion) {
  return [];
}

export function objetivosAntiguos(estado, accion) {
  const actor = typeof accion === 'string' ? accion : accion?.actor;
  if (!actorElegible(estado, actor)) return [];
  return (estado?.tablero?.trampas ?? [])
    .filter((trampa) => {
      if (trampa?.descubierta !== true) return false;
      const perfil = perfilTrampa(entradaCatalogo(estado, trampa.ref), trampa);
      if (perfil.saltable === 'no') return false;
      if (perfil.saltable === 'antes_de_activar' && trampa.activada === true) return false;
      return destinosSalto(estado, actor, trampa.id).length > 0;
    })
    .map((trampa) => trampa.id);
}
