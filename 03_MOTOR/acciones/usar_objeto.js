import {
  comprobarBando,
  obtenerFiguraActor,
} from '../nucleo/comprobaciones.js';
import { comprobarTurnoDeFigura, consumirAccion } from '../nucleo/turno.js';
import { aplicarEfectos, resolverEntrada } from '../nucleo/efectos.js';
import { MOTIVO_BOTIN, botinImpideAtacar, sonOfensivos } from '../nucleo/botin.js';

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

  if (botinImpideAtacar(ctx.estado, figura) && sonOfensivos(resuelta.efectos, accion.parametros?.modo)) ctx.rechazar(MOTIVO_BOTIN);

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

export function plantillas(estado, actor) {
  const figura = (estado?.figuras ?? []).find((f) => f && f.id === actor);
  if (!figura || !Array.isArray(figura.equipo)) return [];
  const plantillasLista = [];
  for (const it of figura.equipo) {
    const ref = typeof it === 'string' ? it : (it?.ref ?? it?.id);
    if (ref) {
      plantillasLista.push({ tipo, actor, objeto: ref });
    }
  }
  return plantillasLista;
}

export function objetivos(estado, accion) {
  return (estado?.figuras ?? [])
    .filter((f) => f && f.vivo !== false)
    .map((f) => f.id);
}
