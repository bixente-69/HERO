// arma_inicial.js — Campo misión 2 (29/11/2026): héroes creados cuando el catálogo aún no daba su arma inicial (el Bárbaro sin Espada Ancha).
// Módulo PURO, sin DOM ni motor. Un héroe SIN NINGÚN arma recibe la(s) que el catálogo marca como iniciales de su héroe base
// (`equipo_inicial_de`), empuñando la primera. No toca a quien ya tenga un arma (aunque sea otra) ni inventa armas: catálogo abierto.

const refDe = (item) => (typeof item === 'string' ? item : item?.ref ?? item?.id ?? null);

function esArma(entrada) {
  return entrada?.categoria === 'arma' || entrada?.tipo === 'arma';
}

/** Refs de armas iniciales del héroe base según el catálogo de equipo ({id: entrada}), en orden de id. */
export function armasInicialesDe(base, catalogoEquipo) {
  if (!base || !catalogoEquipo || typeof catalogoEquipo !== 'object') return [];
  return Object.entries(catalogoEquipo)
    .filter(([, e]) => esArma(e) && Array.isArray(e.equipo_inicial_de) && e.equipo_inicial_de.includes(base))
    .map(([id]) => id)
    .sort();
}

function sinArma(equipo, arma, catalogoEquipo, catalogoPartida) {
  if (arma) return false;
  return !(equipo ?? []).some((item) => {
    const ref = refDe(item);
    return esArma(catalogoEquipo?.[ref]) || esArma(catalogoPartida?.[ref]);
  });
}

/**
 * Arma a las figuras-héroe sin arma. `estados`: lista de estados de partida (p. ej. estado_inicial y estado, para que la
 * repetición del registro siga cuadrando). Copia en cada estado la entrada de catálogo del arma si la partida no la llevaba.
 * Devuelve [{ figura, arma }] con lo cambiado (vacío si nada).
 */
export function armarFigurasSinArma(estados, catalogoEquipo) {
  const cambios = [];
  for (const estado of estados ?? []) {
    if (!estado || !Array.isArray(estado.figuras)) continue;
    const equipoPartida = estado.datos?.catalogo?.equipo ?? {};
    for (const figura of estado.figuras) {
      if (!figura || figura.bando !== 'heroe' || !figura.ref) continue;
      // Reglas de misión (13/12/2026): a un héroe con el equipo requisado (M06, Grak) no se le da arma; si una versión anterior
      // se la dio al continuar, se le quita (solo lo que añadió este arreglo: {ref, equipado} de sus armas iniciales).
      if (figura.requisado) {
        if (figura.arma) {
          const iniciales = armasInicialesDe(figura.ref, catalogoEquipo);
          const anadidaAqui = (item) => item && typeof item === 'object' && iniciales.includes(item.ref)
            && Object.keys(item).every((k) => k === 'ref' || k === 'equipado');
          figura.equipo = (Array.isArray(figura.equipo) ? figura.equipo : []).filter((item) => !anadidaAqui(item));
          figura.arma = null;
          if (!cambios.some((c) => c.figura === figura.id)) cambios.push({ figura: figura.id, arma: null });
        }
        continue;
      }
      if (!sinArma(figura.equipo, figura.arma, catalogoEquipo, equipoPartida)) continue;
      const iniciales = armasInicialesDe(figura.ref, catalogoEquipo);
      if (iniciales.length === 0) continue;
      figura.equipo = Array.isArray(figura.equipo) ? figura.equipo : [];
      iniciales.forEach((ref, i) => figura.equipo.push({ ref, equipado: i === 0 }));
      figura.arma = iniciales[0];
      if (estado.datos) {
        estado.datos.catalogo ??= {};
        estado.datos.catalogo.equipo ??= {};
        for (const ref of iniciales) estado.datos.catalogo.equipo[ref] ??= structuredClone(catalogoEquipo[ref]);
      }
      if (!cambios.some((c) => c.figura === figura.id)) cambios.push({ figura: figura.id, arma: iniciales[0] });
    }
  }
  return cambios;
}

/** Igual para un documento de personaje (`heroe_base`, `equipo`): devuelve true si lo ha cambiado. */
export function armarPersonajeSinArma(personaje, catalogoEquipo, { fecha } = {}) {
  if (!personaje || !personaje.heroe_base) return false;
  if (!sinArma(personaje.equipo, null, catalogoEquipo, null)) return false;
  const iniciales = armasInicialesDe(personaje.heroe_base, catalogoEquipo);
  if (iniciales.length === 0) return false;
  personaje.equipo = Array.isArray(personaje.equipo) ? personaje.equipo : [];
  iniciales.forEach((ref, i) => personaje.equipo.push({ ref, equipado: i === 0, origen: 'inicial' }));
  if (Array.isArray(personaje.historial)) personaje.historial.push({ ...(fecha ? { fecha } : {}), tipo: 'fijar_equipo' });
  if (fecha) personaje.modificado = fecha;
  return true;
}
