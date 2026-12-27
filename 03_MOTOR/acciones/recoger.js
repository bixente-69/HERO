import {
  comprobarBando,
  obtenerFiguraActor,
} from '../nucleo/comprobaciones.js';
import { comprobarTurnoDeFigura } from '../nucleo/turno.js';
import { anotarObjetoHallado } from '../nucleo/hallazgos.js';

export const tipo = 'recoger';
export const tanda = 'A3d';

export function aplicar(ctx, accion) {
  const figura = obtenerFiguraActor(ctx);
  comprobarBando(ctx, figura, ['heroe', 'aliado']);
  comprobarTurnoDeFigura(ctx, figura);

  const desdeSolicitado = accion.desde;
  // 26/12/2026 (R21): las cosas de un héroe caído se recogen con «Buscar tesoro» (nucleo/caidos.js), no gratis.
  if (desdeSolicitado === 'figura_muerta' || accion.de != null) ctx.rechazar('no_disponible_ahora');

  if (desdeSolicitado === 'cofre' || desdeSolicitado === 'carta') {
    const objId = accion.objeto;
    if (!objId || typeof objId !== 'string') {
      ctx.rechazar('objetivo_invalido');
    }
    if (!Array.isArray(figura.equipo)) figura.equipo = [];
    figura.equipo.push({ ref: objId, equipado: false });
    anotarObjetoHallado(figura, objId);
    ctx.emitir({
      tipo: 'objeto_recogido',
      actor: figura.id,
      objeto: objId,
      desde: desdeSolicitado,
    });
    return;
  }

  // Por defecto: desde el suelo
  const pos = accion.pos ?? figura.pos;
  const objetosSuelo = ctx.estado.tablero?.objetos_suelo ?? [];
  let indice = -1;
  if (accion.objeto) {
    indice = objetosSuelo.findIndex((o) => (
      (o.ref === accion.objeto || o.id === accion.objeto)
      && (o.pos == null || o.pos === pos)
    ));
  } else {
    indice = objetosSuelo.findIndex((o) => o.pos === pos);
  }

  if (indice < 0) ctx.rechazar('objeto_no_poseido');

  const objItem = objetosSuelo.splice(indice, 1)[0];
  const objRef = objItem.ref ?? objItem.id;
  if (!Array.isArray(figura.equipo)) figura.equipo = [];
  figura.equipo.push({ ref: objRef, equipado: false });
  anotarObjetoHallado(figura, objRef);
  ctx.emitir({
    tipo: 'objeto_recogido',
    actor: figura.id,
    objeto: objRef,
    desde: 'suelo',
  });
}

export function plantillas(estado, actor) {
  const figura = (estado?.figuras ?? []).find((f) => f && f.id === actor);
  if (!figura) return [];
  const plantillasLista = [];
  for (const obj of estado?.tablero?.objetos_suelo ?? []) {
    if (obj.pos === figura.pos) {
      plantillasLista.push({ tipo, actor, objeto: obj.ref ?? obj.id, desde: 'suelo' });
    }
  }
  return plantillasLista;
}

export function objetivos(estado, accion) {
  return [];
}
