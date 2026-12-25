// Vínculo protector (R19, 25/12/2026): el siguiente daño que reciba el compañero se reparte con quien leyó el pergamino.
// Si es impar, el punto de más es para el lanzador. La parte del lanzador se apunta en `turno.dano_vinculo` y se aplica al
// acabar la acción (nucleo.js): así no puede haber dos héroes a 0 preguntando a la vez cómo se salvan.
import { estadoCon } from './objetos_nuevos.js';
import { danoAnulado } from './inmunidad.js';
import { quitarEstado } from './estados.js';
import { tratarDanoRecibido } from './muerte.js';

const CLAVE = 'vinculo_protector';

function lanzadorDisponible(estado, id) {
  const f = (estado.figuras ?? []).find((x) => x?.id === id);
  return f && f.vivo !== false && f.pos && (f.pc ?? 0) > 0 ? f : null;
}

/** Devuelve el daño que se queda `figura`; el resto queda apuntado para el lanzador del vínculo. */
export function repartirVinculo(ctx, figura, cantidad) {
  if (!(cantidad > 0) || (figura?.bando !== 'heroe' && figura?.bando !== 'aliado')) return cantidad;
  const activo = estadoCon(ctx.estado, figura, CLAVE);
  if (!activo) return cantidad;
  const lanzador = lanzadorDisponible(ctx.estado, activo.lanzador);
  quitarEstado(ctx, figura, activo.ref);
  if (!lanzador) return cantidad;
  const suyo = Math.floor(cantidad / 2);
  const turno = ctx.estado.turno;
  turno.dano_vinculo = [...(turno.dano_vinculo ?? []), { figura: lanzador.id, cantidad: cantidad - suyo, fuente: activo.ref }];
  return suyo;
}

/** Aplica las partes apuntadas. Si una deja a un héroe a 0 y puede salvarse, las demás esperan a que se resuelva. */
export function aplicarDanoVinculo(ctx) {
  const turno = ctx.estado.turno;
  while (Array.isArray(turno?.dano_vinculo) && ctx.estado.pendiente == null && ctx.estado.fin == null) {
    const parte = turno.dano_vinculo.shift();
    if (turno.dano_vinculo.length === 0) delete turno.dano_vinculo;
    const figura = lanzadorDisponible(ctx.estado, parte?.figura);
    if (!figura) continue;
    const anulado = danoAnulado(ctx.estado, figura, {});
    if (anulado) {
      ctx.emitir({ tipo: 'dano_anulado', figura: figura.id, cantidad: parte.cantidad, motivo: anulado, fuente: parte.fuente });
      continue;
    }
    const antes = figura.pc;
    figura.pc = Math.max(0, antes - parte.cantidad);
    ctx.emitir({
      tipo: 'dano_infligido', figura: figura.id, cantidad: antes - figura.pc, origen: 'hechizo', fuente: parte.fuente,
      pc_antes: antes, pc_despues: figura.pc,
    });
    tratarDanoRecibido(ctx, figura, { origen: 'hechizo' });
  }
}

/** El vínculo dura hasta que empieza el turno siguiente de quien lo lanzó. */
export function acabarVinculosDe(ctx, lanzadorId) {
  for (const figura of ctx.estado.figuras ?? []) {
    const activo = estadoCon(ctx.estado, figura, CLAVE);
    if (activo?.lanzador === lanzadorId) quitarEstado(ctx, figura, activo.ref);
  }
}
