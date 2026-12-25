import {
  comprobarBando,
  obtenerFiguraActor,
} from '../nucleo/comprobaciones.js';
import { comprobarTurnoDeFigura, consumirAccion } from '../nucleo/turno.js';
import { aplicarEfectos, esCartaPocion, resolverEntrada } from '../nucleo/efectos.js';
import { figuraPorId } from '../nucleo/estado.js';
import { estaDominada, estaInactiva } from '../nucleo/estados.js';
import { soloTrasDefensa } from '../nucleo/tonico.js';
import { motivoDeObjetivo } from '../nucleo/objetos_nuevos.js';

export const tipo = 'usar_objeto';
export const tanda = 'A3d';

export function aplicar(ctx, accion) {
  const figura = obtenerFiguraActor(ctx);
  comprobarBando(ctx, figura, ['heroe', 'aliado']);
  if (figura.requisado) ctx.rechazar('equipo_requisado');
  comprobarTurnoDeFigura(ctx, figura);

  const objetoId = accion.objeto;
  if (!objetoId || typeof objetoId !== 'string') {
    ctx.rechazar('objetivo_invalido');
  }

  const equipoLista = Array.isArray(figura.equipo) ? figura.equipo : [];
  const indiceItem = equipoLista.findIndex((it) => (
    (typeof it === 'string' ? it : (it?.ref ?? it?.id)) === objetoId
  ));
  if (indiceItem < 0) {
    ctx.rechazar('objeto_no_poseido');
  }

  const itemObj = equipoLista[indiceItem];
  if (typeof itemObj === 'object' && typeof itemObj.cantidad === 'number' && itemObj.cantidad <= 0) {
    ctx.rechazar('objeto_no_poseido');
  }

  const resuelta = resolverEntrada(ctx.estado.datos?.catalogo ?? {}, objetoId);
  if (!resuelta) {
    ctx.rechazar('objetivo_invalido');
  }
  if (soloTrasDefensa(ctx.estado, objetoId)) ctx.rechazar('fuera_de_fase'); // el Tónico se ofrece solo, tras la defensa
  if (resuelta.entrada?.categoria === 'pergamino') ctx.rechazar('objetivo_invalido'); // un pergamino se lee (lanzar_hechizo), no se «usa»

  // R19: los frascos nuevos van a UN objetivo y se comprueba antes de gastar nada.
  const regla = reglaDirigida(ctx.estado, objetoId);
  if (regla) {
    if (estaInactiva(ctx.estado, figura) || estaDominada(ctx.estado, figura)) ctx.rechazar('no_permitido_a_figura');
    const pedidos = accion.objetivos ?? (accion.objetivo ? [accion.objetivo] : (regla.tipo === 'lanzador' ? [figura.id] : []));
    if (!Array.isArray(pedidos) || pedidos.length !== 1) ctx.rechazar('objetivo_invalido');
    const pedido = pedidos[0];
    const motivo = motivoDeObjetivo(ctx.estado, figura, objetoId, regla, figuraPorId(ctx.estado, typeof pedido === 'string' ? pedido : pedido?.id));
    if (motivo) ctx.rechazar(motivo);
  }

  const gastaAccion = resuelta.gasta_accion !== false;
  if (gastaAccion) {
    if (ctx.estado.turno?.accion_usada) {
      ctx.rechazar('accion_ya_usada');
    }
    consumirAccion(ctx, 'usar_objeto');
  }

  const sePierde = (
    resuelta.entrada?.se_pierde_al_usar === true
    || resuelta.entrada?.uso === 'una_vez'
  );
  if (sePierde) {
    if (typeof itemObj === 'object' && typeof itemObj.cantidad === 'number' && itemObj.cantidad > 1) {
      itemObj.cantidad -= 1;
    } else {
      figura.equipo.splice(indiceItem, 1);
    }
  }
  if ('equipado' in figura) {
    delete figura.equipado;
  }

  const objetivosIds = Array.isArray(accion.objetivos)
    ? accion.objetivos
    : (accion.objetivo ? [accion.objetivo] : [figura.id]);

  aplicarEfectos(ctx, {
    origenId: objetoId,
    lanzador: figura.id,
    objetivos: objetivosIds,
    parametros: accion.parametros,
    contexto: { origen: 'objeto', origenId: objetoId },
  });

  if (ctx.eventos.length === 0) {
    ctx.emitir({
      tipo: 'efecto_aplicado',
      sobre: objetivosIds[0] ?? figura.id,
      efecto: objetoId,
      origen: objetoId,
      valores: { manual: true },
    });
  }
}

/** Regla de objetivo de un objeto dirigido, o null si es de los de siempre (que no comprueban nada). */
function reglaDirigida(estado, id) {
  const regla = estado?.datos?.catalogo?.efectos_motor?.[id]?.objetivos;
  return regla?.dirigido === true ? regla : null;
}

export function plantillas(estado, actor) {
  const figura = (estado?.figuras ?? []).find((f) => f && f.id === actor);
  if (!figura || !Array.isArray(figura.equipo)) return [];
  const plantillasLista = [];
  for (const it of figura.equipo) {
    const ref = typeof it === 'string' ? it : (it?.ref ?? it?.id);
    // la poción del mazo se bebe gratis y el pergamino se lee: ninguno se «usa»
    if (ref && !esCartaPocion(estado.datos?.catalogo, ref) && resolverEntrada(estado.datos?.catalogo ?? {}, ref)?.entrada?.categoria !== 'pergamino'
      && !soloTrasDefensa(estado, ref)) {
      plantillasLista.push({ tipo, actor, objeto: ref });
    }
  }
  return plantillasLista;
}

export function objetivos(estado, accion) {
  const regla = reglaDirigida(estado, accion?.objeto);
  if (regla) {
    const figura = figuraPorId(estado, accion.actor);
    return (estado?.figuras ?? []).filter((f) => f && motivoDeObjetivo(estado, figura, accion.objeto, regla, f) == null).map((f) => f.id);
  }
  return (estado?.figuras ?? [])
    .filter((f) => f && f.vivo !== false)
    .map((f) => f.id);
}
