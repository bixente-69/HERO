import { expansionEfectiva, juegosEfectivos } from './etiquetas.js';

// Normaliza un texto convirtiéndolo a minúsculas y eliminando signos diacríticos o acentos.
export function normalizar(texto) {
  return String(texto ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/gu, '')
    .toLowerCase()
    .trim();
}

// Comprueba si el texto de búsqueda coincide con el identificador, nombre o alias de la entrada.
function coincideTexto(entrada, busquedaNorm) {
  if (!busquedaNorm) return true;
  if (normalizar(entrada?.id).includes(busquedaNorm)) return true;
  if (normalizar(entrada?.nombre).includes(busquedaNorm)) return true;
  if (Array.isArray(entrada?.alias)) {
    return entrada.alias.some((a) => normalizar(a).includes(busquedaNorm));
  }
  if (typeof entrada?.alias === 'string') {
    return normalizar(entrada.alias).includes(busquedaNorm);
  }
  return false;
}

// Filtra una lista de entradas de catálogo según criterios de texto, expansión, juego y capa.
export function filtrarEntradas(entradas, { texto = '', expansion = '', juego = '', capa = 'todo' } = {}) {
  if (!Array.isArray(entradas)) return [];
  const busqueda = normalizar(texto);
  const expFiltro = typeof expansion === 'string' ? expansion.trim() : '';
  const jgFiltro = typeof juego === 'string' ? juego.trim() : '';
  const capaFiltro = typeof capa === 'string' ? capa.trim().toLowerCase() : 'todo';

  return entradas.filter((entrada) => {
    if (!coincideTexto(entrada, busqueda)) {
      return false;
    }
    if (expFiltro && expFiltro !== 'todo' && expFiltro !== 'todas' && expFiltro !== '*') {
      if (expansionEfectiva(entrada) !== expFiltro) {
        return false;
      }
    }
    if (jgFiltro && jgFiltro !== 'todo' && jgFiltro !== 'todos' && jgFiltro !== 'ambos' && jgFiltro !== '*') {
      const juegos = juegosEfectivos(entrada);
      if (!juegos.includes(jgFiltro)) {
        return false;
      }
    }
    if (capaFiltro === 'kit') {
      const c = entrada?._capa || 'kit';
      if (c !== 'kit') return false;
    } else if (capaFiltro === 'usuario') {
      if (entrada?._capa !== 'usuario') return false;
    }
    return true;
  });
}

// Calcula el recuento agregado de entradas agrupado por expansión, juego y procedencia (kit o usuario).
export function resumenFiltros(entradas) {
  const lista = Array.isArray(entradas) ? entradas : [];
  let kit = 0;
  let usuario = 0;
  const expansionesMap = new Map();
  const juegos = { deshero: 0, herodes: 0 };

  for (const entrada of lista) {
    if (entrada?._capa === 'usuario') {
      usuario++;
    } else {
      kit++;
    }
    const exp = expansionEfectiva(entrada) || 'sin_expansion';
    expansionesMap.set(exp, (expansionesMap.get(exp) ?? 0) + 1);

    for (const j of juegosEfectivos(entrada)) {
      juegos[j] = (juegos[j] ?? 0) + 1;
    }
  }

  const expansiones = Array.from(expansionesMap.entries())
    .map(([id, n]) => ({ id, n }))
    .sort((a, b) => a.id.localeCompare(b.id));

  return {
    total: lista.length,
    kit,
    usuario,
    expansiones,
    juegos,
    capas: { kit, usuario }
  };
}
