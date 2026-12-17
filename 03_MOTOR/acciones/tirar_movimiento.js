import {
  comprobarBando,
  obtenerFiguraActor,
} from '../nucleo/comprobaciones.js';
import { figuraPorId } from '../nucleo/estado.js';
import { comprobarTurnoDeFigura, tirarOPedir } from '../nucleo/turno.js';
import { estaInactiva, valorEfectivo } from '../nucleo/estados.js';
import { dadosConCarga } from '../nucleo/carga.js';
import { casillasExtraDeEquipo } from '../nucleo/equipo_pasivo.js';

export const tipo = 'tirar_movimiento';
export const tanda = 'A3b';

const DADOS_MOVIMIENTO_POR_DEFECTO = 2;

function resolverMovimiento(ctx, actor, dados) {
  const casillas = dados
    .filter((item) => item.dado === 'movimiento')
    .reduce((total, item) => total + Number(item.resultado), 0)
    // 16/12/2026: objetos que añaden casillas al movimiento (Raquetas de Nieve de Velocidad, Brazales de la Naturaleza: +2).
    + casillasExtraDeEquipo(ctx.estado, figuraPorId(ctx.estado, actor));
  ctx.estado.turno.movimiento = {
    total: casillas,
    restante: casillas,
    casillas_gastadas: 0,
    estado: 'sin_empezar',
  };
  ctx.emitir({ tipo: 'movimiento_asignado', actor, casillas });
}

export function aplicar(ctx, accion) {
  const figura = obtenerFiguraActor(ctx);
  comprobarBando(ctx, figura, ['heroe', 'aliado']);
  comprobarTurnoDeFigura(ctx, figura);

  if (estaInactiva(ctx.estado, figura)) {
    ctx.rechazar('no_permitido_a_figura');
  }

  const movimiento = ctx.estado.turno.movimiento;
  if (movimiento.total !== null || movimiento.estado !== 'sin_empezar') {
    ctx.rechazar('movimiento_terminado');
  }

  const base = figura.movimiento_dados ?? DADOS_MOVIMIENTO_POR_DEFECTO;
  const dadosEfectivos = Math.max(
    0,
    Math.trunc(valorEfectivo(ctx.estado, figura, 'movimiento_dados', base))
  );
  // Campo misión 4: quien lleva una pieza de la misión (arcón) tira como mucho los dados que diga el transporte (1 dado rojo).
  const conCarga = dadosConCarga(ctx.estado, figura);
  const dadosTirar = conCarga === null ? dadosEfectivos : Math.min(dadosEfectivos, conCarga);
  const resultado = tirarOPedir(ctx, {
    actor: figura.id,
    para: 'movimiento',
    dados: { movimiento: dadosTirar },
    aportadas: accion.tiradas,
  });
  if (resultado) resolverMovimiento(ctx, figura.id, resultado.dados);
}

function resolverPendiente(ctx, { pendiente, accion, dados }) {
  resolverMovimiento(ctx, pendiente.actor, dados);
}

export const resolutores = { movimiento: resolverPendiente };

export function plantillas(estado, actor) {
  const figura = figuraPorId(estado, actor);
  if (!figura || estaInactiva(estado, figura)) {
    return [];
  }
  const movimiento = estado?.turno?.movimiento;
  if (
    estado?.turno?.actor !== actor
    || movimiento?.total !== null
    || movimiento?.estado !== 'sin_empezar'
  ) {
    return [];
  }
  return [{ tipo, actor }];
}

export function objetivos(estado, actor) {
  return [];
}
