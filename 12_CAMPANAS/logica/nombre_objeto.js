/**
 * Nombre de jugador de un objeto que lleva un héroe (P3, 16/12/2026): se busca en el equipo y, si no está,
 * en tesoros y mobiliario; si no aparece en ningún catálogo, el código legible con mayúscula («Cosa rara x»).
 */
export function nombreObjeto(ref, catalogo) {
  for (const parte of ['equipo', 'mobiliario_tesoros_elementos']) {
    const nombre = catalogo?.[parte]?.[ref]?.nombre;
    if (typeof nombre === 'string' && nombre.trim()) return nombre;
  }
  const limpio = String(ref ?? '').replace(/^tesoro_/, '').replace(/[_-]+/g, ' ').trim();
  return limpio ? limpio.charAt(0).toUpperCase() + limpio.slice(1) : 'Objeto';
}
