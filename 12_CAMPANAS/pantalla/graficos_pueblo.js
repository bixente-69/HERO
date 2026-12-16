export const NOMBRE_PUEBLO_POR_DEFECTO = 'Weissbruck';

export function variantesDe(base, urlGrafico) {
  if (typeof urlGrafico !== 'function') return [];
  const variantes = [];
  for (let numero = 1; numero <= 8; numero += 1) {
    const nombre = numero === 1 ? base : `${base}.${numero}`;
    const url = urlGrafico(nombre);
    if (url) variantes.push({ nombre, url });
  }
  return variantes;
}

export function elegirVariante(base, urlGrafico, aleatorio = Math.random) {
  const variantes = variantesDe(base, urlGrafico);
  if (!variantes.length) return null;
  const valor = typeof aleatorio === 'function' ? Number(aleatorio()) : 0;
  const indice = Math.min(variantes.length - 1, Math.max(0, Math.floor((Number.isFinite(valor) ? valor : 0) * variantes.length)));
  return variantes[indice];
}
