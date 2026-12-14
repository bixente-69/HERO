import { clonar } from '../nucleo/estado.js';
import { repartirOroHallado } from '../nucleo/hallazgos.js';

export const tipo = 'cerrar_mision';
export const tanda = 'A3c';
export const exento = { fin: true };

export function aplicar(ctx, accion) {
  if (accion.actor !== 'sistema' && accion.actor !== 'jugador') {
    ctx.rechazar('no_permitido_a_figura');
  }

  if (ctx.estado.fin == null) {
    ctx.rechazar('fuera_de_fase');
  }

  if (ctx.estado.fin.cerrada === true) {
    ctx.rechazar('duplicado');
  }

  const modoReparto = accion.reparto_oro ?? 'cada_uno';
  if (modoReparto !== 'cada_uno' && modoReparto !== 'equitativo') {
    ctx.rechazar('valor_fuera_de_rango');
  }

  const resultado = ctx.estado.fin.resultado;
  let oro;
  let objetos;
  let notas;
  let recompensa_pendiente = false;

  if (resultado === 'victoria') {
    const datosRec = ctx.estado.datos?.recompensa;
    if (datosRec && typeof datosRec === 'object') {
      if (typeof datosRec.oro === 'number' && datosRec.oro > 0) {
        oro = datosRec.oro;
      }
      if (Array.isArray(datosRec.objetos) && datosRec.objetos.length > 0) {
        objetos = clonar(datosRec.objetos);
      }
      if (typeof datosRec.notas === 'string' && datosRec.notas.length > 0) {
        notas = datosRec.notas;
      }
      recompensa_pendiente = oro !== undefined || objetos !== undefined;
    }
  } else {
    // Derrota y abandono: sin oro ni objetos (notas opcional)
    const datosRec = ctx.estado.datos?.recompensa;
    if (datosRec && typeof datosRec.notas === 'string' && datosRec.notas.length > 0) {
      notas = datosRec.notas;
    }
  }

  const reparto = repartirOroHallado(ctx.estado, modoReparto);

  const recompensaSugerida = {
    reparto: 'libre',
    heroes: resultado === 'victoria' && Array.isArray(ctx.estado.fin.cobran)
      ? clonar(ctx.estado.fin.cobran)
      : [],
  };
  if (oro !== undefined) recompensaSugerida.oro = oro;
  if (objetos !== undefined) recompensaSugerida.objetos = objetos;
  if (notas !== undefined) recompensaSugerida.notas = notas;

  // A1b: la paga «a repartir» del libro (datos.recompensa.reparto) se divide entre los que cobran.
  if (ctx.estado.datos?.recompensa?.reparto === 'a_repartir') recompensaSugerida.reparto = 'equitativo';

  recompensaSugerida.reparto_oro = modoReparto;
  recompensaSugerida.por_heroe = clonar(reparto.por_heroe);

  ctx.estado.fin.reparto_oro = modoReparto;
  ctx.estado.fin.cerrada = true;
  ctx.estado.fin.recompensa_sugerida = clonar(recompensaSugerida);

  ctx.emitir({
    tipo: 'mision_cerrada',
    resultado,
    recompensa_pendiente,
  });

  ctx.emitir({
    tipo: 'recompensa_sugerida',
    ...clonar(recompensaSugerida),
  });
}

export function plantillas(estado, actor) {
  if (actor !== 'sistema' && actor !== 'jugador') return [];
  if (estado?.fin == null || estado?.fin?.cerrada === true) return [];
  return [{ tipo: 'cerrar_mision', actor }];
}

export function objetivos() {
  return [];
}
