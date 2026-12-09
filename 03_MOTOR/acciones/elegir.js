// elegir.js — Manejador genérico para resoluciones de opciones pendientes (A3a).

import { comprobarPartidaTerminada, comprobarHayPendiente } from '../nucleo/comprobaciones.js';
import { obtenerResolutor } from '../nucleo/nucleo.js';
import { ResolutorNoImplementado } from '../nucleo/errores.js';

export const tipo = 'elegir';
export const tanda = 'A3a';
export const exento = { pendiente: true }; // el núcleo no exige «sin pendiente» a este manejador (es el que lo resuelve)

export function aplicar(ctx, accion) {
  // 1. Partida terminada
  comprobarPartidaTerminada(ctx);

  // 2. Pendiente de tipo 'eleccion' y actor correcto
  comprobarHayPendiente(ctx, 'eleccion');

  const pendiente = ctx.estado.pendiente;
  const opcion = accion.opcion;

  // 3. Comprobar opciones si están definidas en el pendiente
  if (pendiente.opciones && Array.isArray(pendiente.opciones)) {
    const valida = pendiente.opciones.some((opt) =>
      typeof opt === 'string' ? opt === opcion : opt?.id === opcion
    );
    if (!valida) {
      ctx.rechazar('objetivo_invalido', `Opción '${opcion}' no es válida`);
    }
  }

  // 4. Limpiar pendiente
  ctx.estado.pendiente = null;

  // 5. Reanudar con resolutor
  const resolutor = obtenerResolutor(pendiente.para);
  if (!resolutor) {
    throw new ResolutorNoImplementado(pendiente.para);
  }
  resolutor(ctx, { pendiente, accion });
}
