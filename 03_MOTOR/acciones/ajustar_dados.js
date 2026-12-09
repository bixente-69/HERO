// ajustar_dados.js — Manejador para cambiar el modo de dados de los héroes (A3h).

import { obtenerResolutor } from '../nucleo/nucleo.js';
import { ResolutorNoImplementado } from '../nucleo/errores.js';

export const tipo = 'ajustar_dados';
export const tanda = 'A3h';
// sin_eventos: pedir el modo que ya esta activo se acepta sin cambiar nada y sin emitir evento (contrato A3h 1)
export const exento = { pendiente: true, sin_eventos: true };

function misionTerminada(estado) {
  if (!estado) return false;
  if (estado.fin != null) return true;
  const misionEstado = estado.mision?.estado;
  if (
    misionEstado === 'ganada' ||
    misionEstado === 'perdida' ||
    misionEstado === 'abandonada'
  ) {
    return true;
  }
  if (misionEstado !== 'preparacion' && misionEstado !== 'en_curso') {
    return true;
  }
  return false;
}

export function aplicar(ctx, accion) {
  // 1. Partida terminada (el núcleo ya hace comprobarPartidaTerminada porque exento no incluye fin: true,
  // pero verificamos defensivamente cualquier estado fuera de preparacion / en_curso)
  if (misionTerminada(ctx.estado)) {
    ctx.rechazar('partida_terminada', 'La partida o misión ya ha terminado');
  }

  // 2. Comprobar actor: solo permitido a 'jugador' o 'zargon'
  if (accion.actor !== 'jugador' && accion.actor !== 'zargon') {
    ctx.rechazar('no_permitido_a_figura', `Actor '${accion.actor}' no autorizado para ajustar dados`);
  }

  // 3. Comprobar modo: debe ser 'mesa' o 'app'
  if (!accion.modo || (accion.modo !== 'mesa' && accion.modo !== 'app')) {
    ctx.rechazar('valor_fuera_de_rango', `Modo de dados inválido: ${accion.modo}`);
  }

  const modoNuevo = accion.modo;
  const modoActual = ctx.estado.ajustes?.dados_heroes ?? 'mesa';

  // Si se pide el mismo modo que ya está activo: no es un error, se acepta sin cambiar nada y sin evento
  if (modoNuevo === modoActual) {
    return;
  }

  // 4. Cambiar el ajuste
  if (!ctx.estado.ajustes) {
    ctx.estado.ajustes = {};
  }
  ctx.estado.ajustes.dados_heroes = modoNuevo;
  ctx.emitir({
    tipo: 'ajuste_cambiado',
    clave: 'dados_heroes',
    antes: modoActual,
    despues: modoNuevo,
  });

  // 5. Caso clave (decisión 57): si hay un pendiente de tirada esperando dados físicos de la mesa
  // y el modo nuevo es 'app', el motor tira él mismo esos dados con ctx.tirar y reanuda
  // con el resolutor de la misma forma que aportar_tirada.
  const pendiente = ctx.estado.pendiente;
  if (modoNuevo === 'app' && pendiente != null && pendiente.tipo === 'tirada') {
    const resTirada = ctx.tirar({
      actor: pendiente.actor,
      para: pendiente.para,
      dados: pendiente.dados,
    });

    // Limpiar pendiente
    ctx.estado.pendiente = null;

    // Reanudar con resolutor
    const resolutor = obtenerResolutor(pendiente.para);
    if (!resolutor) {
      throw new ResolutorNoImplementado(pendiente.para);
    }
    resolutor(ctx, { pendiente, accion, dados: resTirada.dados });
  }
}

export function plantillas(estado, actor) {
  if (actor !== 'jugador' && actor !== 'zargon') return [];
  if (misionTerminada(estado)) return [];

  const actual = estado?.ajustes?.dados_heroes ?? 'mesa';
  const contrario = actual === 'mesa' ? 'app' : 'mesa';

  return [{
    tipo,
    actor,
    modo: contrario,
  }];
}

export function objetivos(estado, accion) {
  return [];
}
