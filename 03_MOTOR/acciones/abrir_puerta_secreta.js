import { aplicarApertura, puertasAbribles } from './abrir_puerta.js';

export const tipo = 'abrir_puerta_secreta';
export const tanda = 'A3a';

export function aplicar(ctx, accion) {
  aplicarApertura(ctx, accion, true);
}

export function plantillas(estado, actor) {
  return puertasAbribles(estado, actor, true).map((puerta) => ({
    tipo,
    actor,
    puerta: puerta.id,
  }));
}

export function objetivos(estado, accion) {
  const actor = typeof accion === 'string' ? accion : accion?.actor;
  return puertasAbribles(estado, actor, true).map((puerta) => puerta.id);
}
