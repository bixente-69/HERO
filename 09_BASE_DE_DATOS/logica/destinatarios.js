// Regla declarativa única para decidir quién suele poder usar una pieza.
export function destinatariosDe(entrada = {}, regla = {}) {
  if (Array.isArray(entrada?.destinatarios) && entrada.destinatarios.length > 0) {
    return [...entrada.destinatarios];
  }
  const segun = typeof regla?.segun === 'string' ? regla.segun : '';
  const clave = segun ? entrada?.[segun] : undefined;
  const porValor = clave !== undefined && clave !== null ? regla?.valores?.[clave] : undefined;
  if (Array.isArray(porValor) && porValor.length > 0) return [...porValor];
  return Array.isArray(regla?.resto) ? [...regla.resto] : [];
}

export function destinatariosSonHabituales(entrada = {}) {
  return !Array.isArray(entrada?.destinatarios) || entrada.destinatarios.length === 0;
}
