// pasar_botin.js — El héroe pasa la carga que lleva (el oro de Ollar, M10) a un héroe contiguo. Es gratis: el oro no vuelve a la mina.
import { comprobarBando, obtenerFiguraActor } from '../nucleo/comprobaciones.js';
import { comprobarTurnoDeFigura } from '../nucleo/turno.js';
import { figuraPorId } from '../nucleo/estado.js';
import { pasarBotin, receptoresDeBotin } from '../nucleo/botin.js';

export const tipo = 'pasar_botin';
export const tanda = 'M10';

export function aplicar(ctx, accion) {
  const figura = obtenerFiguraActor(ctx);
  comprobarBando(ctx, figura, ['heroe']);
  comprobarTurnoDeFigura(ctx, figura);
  if (!figura.botin) ctx.rechazar('objeto_no_poseido');
  const receptores = receptoresDeBotin(ctx.estado, figura);
  if (receptores.length === 0) ctx.rechazar('botin_nadie_al_lado');
  if (!receptores.includes(accion.a)) ctx.rechazar('objetivo_invalido');
  pasarBotin(ctx, figura, figuraPorId(ctx.estado, accion.a));
}

export function plantillas(estado, actor) {
  const figura = figuraPorId(estado, actor);
  if (!figura?.botin || figura.vivo === false || !figura.pos) return [];
  if (estado.turno?.fase !== 'heroes' || estado.turno?.actor !== actor) return [];
  return [{ tipo, actor }];
}

export function objetivos(estado, accion) {
  return receptoresDeBotin(estado, figuraPorId(estado, typeof accion === 'string' ? accion : accion?.actor));
}
