/**
 * Cartas contadas de las tiendas (regla de Bixente, 26/12/2026). Módulo puro.
 * Con `libro.cartas_contadas`, de cada carta hay las copias del mazo (`cantidad_en_caja`; sin número, 1) y no más. No hay contador:
 * quedan = copias + lo de serie de los héroes activos − lo que llevan. Así lo gastado y lo vendido vuelven a la tienda, y lo de un
 * caído también si nadie lo recoge. El equipo de serie va con la figura y no gasta carta.
 */
const entero = (n) => (Number.isInteger(n) && n > 0 ? n : 0);

export function copiasDe(entrada) {
  return Number.isInteger(entrada?.cantidad_en_caja) ? Math.max(0, entrada.cantidad_en_caja) : 1;
}

function activos(libro, personajes) {
  const ids = new Set((libro?.heroes ?? []).filter((h) => h?.estado === 'activo').map((h) => h.personaje ?? h.id));
  return (personajes ?? []).filter((p) => ids.has(p?.id));
}

function deSerie(personaje, catalogo) {
  return catalogo?.personajes?.[personaje?.heroe_base]?.equipo_inicial_ids
    ?? Object.keys(catalogo?.equipo ?? {}).filter((ref) => catalogo.equipo[ref]?.equipo_inicial_de?.includes(personaje?.heroe_base));
}

/** Cuántas quedan en la tienda; null = no se lleva la cuenta. */
export function quedan(libro, ref, catalogo, personajes) {
  if (libro?.cartas_contadas !== true) return null;
  let n = copiasDe(catalogo?.equipo?.[ref]);
  for (const pj of activos(libro, personajes)) {
    n += deSerie(pj, catalogo).filter((r) => r === ref).length;
    for (const p of pj.equipo ?? []) if (p?.ref === ref) n -= entero(p.cantidad) || 1;
    for (const h of pj.hechizos ?? []) if ((h?.ref ?? h) === ref) n -= 1;
  }
  return Math.max(0, n);
}

/** ¿Hay cartas para esta cesta? Lo que se vende en la misma cesta también cuenta. */
export function comprobarExistencias(libro, cesta, catalogo, personajes) {
  for (const [ref, n] of Object.entries(cesta?.compras ?? {})) {
    const hay = quedan(libro, ref, catalogo, personajes);
    if (hay !== null && entero(n) > hay + entero(cesta?.ventas?.[ref])) return { ok: false, motivo: 'sin_existencias', ref, quedan: hay };
  }
  return { ok: true };
}
