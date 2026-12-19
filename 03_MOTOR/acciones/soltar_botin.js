// soltar_botin.js — El héroe suelta la carga que lleva (el oro de Ollar, M10). Es gratis: vuelve a la mina y se ofrece a quien entre.
import { comprobarBando, obtenerFiguraActor } from '../nucleo/comprobaciones.js';
import { comprobarTurnoDeFigura } from '../nucleo/turno.js';
import { figuraPorId } from '../nucleo/estado.js';
import { resolverBotin, soltarBotin } from '../nucleo/botin.js';

export const tipo = 'soltar_botin';
export const tanda = 'M10';

export function aplicar(ctx) {
  const figura = obtenerFiguraActor(ctx);
  comprobarBando(ctx, figura, ['heroe']);
  comprobarTurnoDeFigura(ctx, figura);
  if (!figura.botin) ctx.rechazar('objeto_no_poseido');
  soltarBotin(ctx, figura, 'soltado');
}

export function plantillas(estado, actor) {
  const figura = figuraPorId(estado, actor);
  if (!figura?.botin || figura.vivo === false || !figura.pos) return [];
  if (estado.turno?.fase !== 'heroes' || estado.turno?.actor !== actor) return [];
  return [{ tipo, actor }];
}

export function objetivos() {
  return [];
}

export const resolutores = { botin: resolverBotin };
