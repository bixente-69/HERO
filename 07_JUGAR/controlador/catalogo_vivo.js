/** Refresca el catálogo congelado de una misión con el catálogo vivo. */

import { tieneImagenPropia } from '../../05_NUCLEO/src/imagenes_propias.js';

const esObjetoSimple = (valor) =>
  valor !== null && typeof valor === 'object' && !Array.isArray(valor) && Object.prototype.toString.call(valor) === '[object Object]';

const copiaProfunda = (valor) => structuredClone(valor);

// Las cinco cifras de una ficha de combate. Una figura sin cifras en el catálogo recibe del generador una ficha DISEÑADA para la misión
// (`_ficha_propia: true`); si el catálogo vivo sigue sin cifras completas esa ficha se conserva (si no, la figura se quedaría sin estadísticas).
const CLAVES_DE_FICHA = ['movimiento', 'ataque', 'defensa', 'cuerpo', 'mente'];
const fichaCompleta = (stats, claves) => esObjetoSimple(stats) && claves.every((k) => stats[k] !== null && stats[k] !== undefined);

export function refrescarCatalogoDeMision(catalogoMision, catalogoVivo, { respetar = ['efectos_motor', 'habilidades_motor'], clavesDeFicha = CLAVES_DE_FICHA } = {}) {
  // Regla 4: catalogoMision no es objeto simple → devuelve {}
  if (!esObjetoSimple(catalogoMision)) return {};

  // Regla 4: catalogoVivo no es objeto simple → devuelve copia profunda de catalogoMision
  if (!esObjetoSimple(catalogoVivo)) return copiaProfunda(catalogoMision);

  const resultado = {};
  const clavesMision = Object.keys(catalogoMision);

  for (const catalogo of clavesMision) {
    const entradaMision = catalogoMision[catalogo];

    // Regla 3: valor no es objeto simple → copiar tal cual
    if (!esObjetoSimple(entradaMision)) {
      resultado[catalogo] = copiaProfunda(entradaMision);
      continue;
    }

    // Regla 1: catálogo en respetar o vivo no tiene ese catálogo como objeto simple
    const entradaViva = catalogoVivo[catalogo];
    if (respetar.includes(catalogo) || !esObjetoSimple(entradaViva)) {
      resultado[catalogo] = copiaProfunda(entradaMision);
      continue;
    }

    // Regla 1: fusionar por id, la viva manda
    const idsMision = Object.keys(entradaMision);
    const catalogoResultado = {};

    for (const id of idsMision) {
      const entradaMisionId = entradaMision[id];
      const entradaVivaId = entradaViva[id];

      if (esObjetoSimple(entradaVivaId)) {
        // La viva manda: copia profunda de la entrada viva entera
        const nueva = copiaProfunda(entradaVivaId);
        // ...salvo la ficha diseñada por el generador cuando el vivo aún no tiene cifras completas
        if (esObjetoSimple(entradaMisionId) && entradaMisionId._ficha_propia === true && !fichaCompleta(entradaVivaId.stats, clavesDeFicha)) {
          nueva.stats = copiaProfunda(entradaMisionId.stats);
          nueva._ficha_propia = true;
        }
        catalogoResultado[id] = nueva;
      } else {
        // Conserva copia profunda de la entrada de la misión
        catalogoResultado[id] = copiaProfunda(entradaMisionId);
      }
    }

    resultado[catalogo] = catalogoResultado;
  }

  return resultado;
}

const CLAVES_IMAGEN_PROPIA = ['miniatura', 'miniatura_estado', 'miniatura_receta', 'carta', 'carta_estado', 'imagenes'];

function valorIgual(a, b) {
  if (Object.is(a, b)) return true;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) {
    return a.length === b.length && a.every((v, i) => valorIgual(v, b[i]));
  }
  const clavesA = Object.keys(a);
  const clavesB = Object.keys(b);
  return clavesA.length === clavesB.length
    && clavesA.every((k) => Object.hasOwn(b, k) && valorIgual(a[k], b[k]));
}

/**
 * Actualiza en sitio las claves de imagen de `catalogoCopia` con las de `catalogoVivo`
 * cuando alguna de las dos entradas lleva una imagen propia.
 */
export function ponerImagenesVivas(catalogoCopia, catalogoVivo, { respetar = ['efectos_motor', 'habilidades_motor'] } = {}) {
  if (!esObjetoSimple(catalogoCopia) || !esObjetoSimple(catalogoVivo)) return false;
  let cambio = false;

  for (const catalogo of Object.keys(catalogoCopia)) {
    if (Array.isArray(respetar) && respetar.includes(catalogo)) continue;
    const copiaCat = catalogoCopia[catalogo];
    const vivaCat = catalogoVivo[catalogo];
    if (!esObjetoSimple(copiaCat) || !esObjetoSimple(vivaCat)) continue;

    for (const id of Object.keys(copiaCat)) {
      const entradaCopia = copiaCat[id];
      const entradaViva = vivaCat[id];
      if (!esObjetoSimple(entradaCopia) || !esObjetoSimple(entradaViva)) continue;
      if (!tieneImagenPropia(entradaViva) && !tieneImagenPropia(entradaCopia)) continue;

      for (const clave of CLAVES_IMAGEN_PROPIA) {
        const tieneViva = Object.hasOwn(entradaViva, clave) && entradaViva[clave] !== undefined;
        const tieneCopia = Object.hasOwn(entradaCopia, clave);
        if (tieneViva) {
          if (!tieneCopia || !valorIgual(entradaCopia[clave], entradaViva[clave])) {
            entradaCopia[clave] = copiaProfunda(entradaViva[clave]);
            cambio = true;
          }
        } else if (tieneCopia) {
          delete entradaCopia[clave];
          cambio = true;
        }
      }
    }
  }

  return cambio;
}
