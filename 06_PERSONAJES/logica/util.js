export function clonar(v) {
  if (v === undefined) return undefined;
  return JSON.parse(JSON.stringify(v));
}

export function igualProfundo(a, b) {
  if (Object.is(a, b)) return true;
  if (typeof a !== typeof b || a === null || b === null) return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b)
      && a.length === b.length
      && a.every((valor, i) => igualProfundo(valor, b[i]));
  }
  if (typeof a !== 'object') return false;
  const clavesA = Object.keys(a);
  const clavesB = Object.keys(b);
  return clavesA.length === clavesB.length
    && clavesA.every((clave) => Object.hasOwn(b, clave) && igualProfundo(a[clave], b[clave]));
}

export function esEntero(v) {
  return Number.isInteger(v);
}

export function slug(texto) {
  let resultado = String(texto ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/_+/g, '_')
    .slice(0, 64)
    .replace(/_+$/g, '');
  if (!resultado) return 'x';
  if (!/^[a-z]/.test(resultado)) resultado = `x_${resultado}`.slice(0, 64).replace(/_+$/g, '');
  return resultado;
}

export function entero(v) {
  if (Number.isInteger(v)) return v;
  if (typeof v !== 'string') return null;
  const coincidencia = v.match(/-?\d+/);
  return coincidencia ? Number.parseInt(coincidencia[0], 10) : null;
}
