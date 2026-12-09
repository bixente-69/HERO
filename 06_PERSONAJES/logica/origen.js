export const ORIGEN_RE = /^(suelto|campana:[a-z0-9_]+)$/;

export function origenDe(personaje) {
  return personaje?.origen ?? 'suelto';
}

export function esDeReserva(personaje) {
  return origenDe(personaje) === 'suelto';
}
