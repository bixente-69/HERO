import { hechizosDeGrupo } from '../../03_MOTOR/nucleo/hechizos.js';

function entradasDelCatalogo(catalogo) {
  const entradas = new Map();
  if (!catalogo || typeof catalogo !== 'object') return entradas;
  for (const [coleccionId, coleccion] of Object.entries(catalogo)) {
    if (coleccionId === 'efectos_motor' || !coleccion || typeof coleccion !== 'object' || Array.isArray(coleccion)) continue;
    for (const [ref, entrada] of Object.entries(coleccion)) {
      if (entrada && typeof entrada === 'object' && !Array.isArray(entrada) && !entradas.has(ref)) entradas.set(ref, entrada);
    }
  }
  return entradas;
}

function catalogoConIds(catalogo) {
  if (!catalogo || typeof catalogo !== 'object') return {};
  const copia = { ...catalogo };
  for (const [coleccionId, coleccion] of Object.entries(catalogo)) {
    if (coleccionId === 'efectos_motor' || !coleccion || typeof coleccion !== 'object' || Array.isArray(coleccion)) continue;
    copia[coleccionId] = Object.fromEntries(Object.entries(coleccion).map(([ref, entrada]) => [
      ref,
      entrada && typeof entrada === 'object' && !Array.isArray(entrada) && !entrada.id
        ? { id: ref, ...entrada }
        : entrada,
    ]));
  }
  return copia;
}

/** Convierte los hechizos de una hoja en la selección que entiende asignar_hechizos. */
export function magiaGuardada(personaje, catalogo, heroeRef) {
  if (!Array.isArray(personaje?.hechizos) || personaje.hechizos.length === 0) {
    return { grupos: [], hechizos: [] };
  }

  const refs = [];
  const vistos = new Set();
  for (const item of personaje.hechizos) {
    const ref = typeof item === 'string' ? item : item?.ref;
    if (typeof ref !== 'string' || ref.length === 0 || vistos.has(ref) || catalogo?.equipo?.[ref]?.se_aprende === true) continue;
    vistos.add(ref);
    refs.push(ref);
  }
  if (refs.length === 0) return { grupos: [], hechizos: [] };

  const entradas = entradasDelCatalogo(catalogo);
  const refPorEntrada = new Map([...entradas].map(([ref, entrada]) => [entrada, ref]));
  const catalogoNormalizado = catalogoConIds(catalogo);
  const gruposCandidatos = [];
  for (const item of personaje.hechizos) {
    const ref = typeof item === 'string' ? item : item?.ref;
    const grupo = item?.grupo ?? entradas.get(ref)?.grupo;
    if (typeof grupo === 'string' && grupo.length > 0 && !gruposCandidatos.includes(grupo)) gruposCandidatos.push(grupo);
  }

  const grupos = [];
  const refsDeGrupos = new Set();
  for (const grupo of gruposCandidatos) {
    const delGrupo = hechizosDeGrupo(catalogoNormalizado, grupo, heroeRef ?? personaje.heroe_base);
    const ids = delGrupo
      .map((entrada) => entrada?.id ?? refPorEntrada.get(entrada))
      .filter((ref) => typeof ref === 'string' && ref.length > 0);
    if (ids.length > 0 && ids.length === delGrupo.length && ids.every((ref) => vistos.has(ref))) {
      grupos.push(grupo);
      ids.forEach((ref) => refsDeGrupos.add(ref));
    }
  }

  return {
    grupos,
    hechizos: refs.filter((ref) => !refsDeGrupos.has(ref)),
  };
}
