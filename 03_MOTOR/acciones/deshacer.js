export const tipo = 'deshacer';
export const tanda = 'A3a';
export const exento = { pendiente: true, fin: true };

export function aplicar(ctx, accion) {
  if (accion.actor !== 'jugador') ctx.rechazar('no_permitido_a_figura');
  ctx.rechazar('no_hay_nada_que_deshacer');
}

export function plantillas() {
  return [];
}

export function objetivos() {
  return [];
}
