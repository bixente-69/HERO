// Imágenes propias de fichas (A10c): lectura/escritura de imagenes_propias.json y función pura de unión.
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { copiaAnterior, escribirAtomico } from './basedatos_capa.mjs';

export const FORMATO_IMAGENES_PROPIAS = 'deshero_imagenes_propias';
export const VERSION_IMAGENES_PROPIAS = 1;
export const FICHERO_IMAGENES_PROPIAS = 'imagenes_propias.json';

const CAMPOS_CARTA_QUITAR = ['carta_cifras', 'carta_coincide', 'carta_discrepancias', 'carta_nota', 'carta_fuente'];
const CATALOGOS_CARTA_ANVERSO = new Set(['enemigos', 'personajes']);

function esObjetoPlano(valor) {
  return Boolean(valor) && typeof valor === 'object' && !Array.isArray(valor);
}

/** Devuelve un documento vacío válido de imagenes_propias.json. */
export function documentoVacioImagenes() {
  return {
    _meta: { formato: FORMATO_IMAGENES_PROPIAS, version: VERSION_IMAGENES_PROPIAS },
    entradas: {},
  };
}

/** Lee imagenes_propias.json de la capa; devuelve null si no existe o está roto. */
export async function leerImagenesPropias(carpetaCapa) {
  if (!carpetaCapa) return null;
  const ruta = join(carpetaCapa, FICHERO_IMAGENES_PROPIAS);
  try {
    const doc = JSON.parse(await readFile(ruta, 'utf8'));
    if (!esObjetoPlano(doc) || !esObjetoPlano(doc.entradas)) return null;
    return {
      _meta: { formato: FORMATO_IMAGENES_PROPIAS, version: VERSION_IMAGENES_PROPIAS },
      entradas: doc.entradas,
    };
  } catch {
    return null;
  }
}

/** Devuelve el mapa { [id]: propia } de un catálogo, o null si no hay entradas con imagen propia. */
export async function leerImagenesCatalogo(carpetaCapa, catalogo) {
  const doc = await leerImagenesPropias(carpetaCapa);
  if (!doc) return null;
  const cat = doc.entradas[catalogo];
  if (!esObjetoPlano(cat)) return null;
  const tieneAlguna = Object.values(cat).some(
    (v) => esObjetoPlano(v) && ((typeof v.miniatura === 'string' && v.miniatura !== '') || (typeof v.carta === 'string' && v.carta !== '')),
  );
  return tieneAlguna ? cat : null;
}

/**
 * Guarda imagenes_propias.json de forma atómica con copia previa en .anterior.
 * Si antes del primer cambio no existía el fichero, deja un documento vacío en .anterior para permitir deshacer.
 */
export async function guardarImagenesPropias(carpetaCapa, doc) {
  const ruta = join(carpetaCapa, FICHERO_IMAGENES_PROPIAS);
  if (existsSync(ruta)) {
    await copiaAnterior(ruta);
  } else {
    await escribirAtomico(`${ruta}.anterior`, JSON.stringify(documentoVacioImagenes(), null, 1) + '\n');
  }
  const normalizado = {
    _meta: { formato: FORMATO_IMAGENES_PROPIAS, version: VERSION_IMAGENES_PROPIAS },
    entradas: esObjetoPlano(doc?.entradas) ? doc.entradas : {},
  };
  await escribirAtomico(ruta, JSON.stringify(normalizado, null, 1) + '\n');
  return ruta;
}

/** Indica si una imagen propia ('miniatura' o 'carta') se aplica sobre la entrada. */
function seAplicaCampo(entrada, propia, campo, esCapa) {
  if (!esObjetoPlano(propia)) return false;
  const ruta = propia[campo];
  if (typeof ruta !== 'string' || ruta === '') return false;
  if (!esCapa) return true;
  const claveSobre = `${campo}_sobre`;
  if (!Object.hasOwn(propia, claveSobre)) return false;
  const actual = typeof entrada[campo] === 'string' ? entrada[campo] : null;
  return actual === propia[claveSobre];
}

/**
 * Función pura de la unión (A10c §2): aplica las imágenes propias aplicables sin mutar la entrada.
 * Si conMetadatos es true y se aplicó al menos una imagen, añade _propias y _original.
 */
export function aplicarImagenesEntrada(entrada, propia, { catalogo = '', esCapa = false, conMetadatos = false } = {}) {
  if (!esObjetoPlano(entrada)) return entrada;
  const aplicaMiniatura = seAplicaCampo(entrada, propia, 'miniatura', esCapa);
  const aplicaCarta = seAplicaCampo(entrada, propia, 'carta', esCapa);
  if (!aplicaMiniatura && !aplicaCarta) return entrada;

  const salida = { ...entrada };
  const propias = {};
  const original = {};
  const guardarOriginal = (clave) => {
    if (!Object.hasOwn(original, clave)) {
      original[clave] = Object.hasOwn(entrada, clave) ? entrada[clave] : null;
    }
  };

  if (aplicaMiniatura) {
    const ruta = propia.miniatura;
    propias.miniatura = ruta;
    guardarOriginal('miniatura');
    salida.miniatura = ruta;
    guardarOriginal('miniatura_estado');
    salida.miniatura_estado = 'adaptada';
    if (Object.hasOwn(entrada, 'miniatura_receta')) {
      guardarOriginal('miniatura_receta');
      delete salida.miniatura_receta;
    }
    if (esObjetoPlano(entrada.imagenes) && typeof entrada.imagenes.arte === 'string' && entrada.imagenes.arte !== '') {
      guardarOriginal('imagenes');
      salida.imagenes = { ...salida.imagenes, arte: ruta };
    }
  }

  if (aplicaCarta) {
    const ruta = propia.carta;
    propias.carta = ruta;
    guardarOriginal('carta');
    salida.carta = ruta;
    guardarOriginal('carta_estado');
    salida.carta_estado = 'fan';
    for (const campo of CAMPOS_CARTA_QUITAR) {
      if (Object.hasOwn(entrada, campo)) {
        guardarOriginal(campo);
        delete salida[campo];
      }
    }
    if (CATALOGOS_CARTA_ANVERSO.has(catalogo)) {
      guardarOriginal('imagenes');
      salida.imagenes = {
        ...(esObjetoPlano(salida.imagenes) ? salida.imagenes : {}),
        carta_anverso: ruta,
      };
    }
  }

  if (conMetadatos) {
    salida._propias = propias;
    salida._original = original;
  }
  return salida;
}
