// Acceso a la capa del usuario (DATOS/catalogo_usuario) y utilidades compartidas.
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, readdir, realpath, stat, unlink, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { renombrarConReintentos } from './renombrar_seguro.mjs';

const PATRON_CATALOGO_CON_ANTERIOR = /^catalogo_[a-z0-9_]+\.json(?:\.anterior)?$/iu;
const PATRON_IMAGENES_PROPIAS = /^imagenes_propias\.json(?:\.anterior)?$/iu;
const PATRON_MINIATURA = /^[0-9a-f]{12}\.(png|jpg|webp)$/iu;
const PATRON_CARTA = /^[0-9a-f]{12}\.png$/u;
const DIEZ_MINUTOS = 10 * 60 * 1000;

/** Resuelve y crea la carpeta de la capa del usuario dentro de carpetaApp. */
export async function obtenerCarpetaCapa(carpetaApp) {
  if (!carpetaApp) return null;
  const ruta = resolve(carpetaApp, 'catalogo_usuario');
  try {
    await mkdir(ruta, { recursive: true });
    return await realpath(ruta);
  } catch {
    return null;
  }
}

/** Lee el catálogo de la capa; devuelve null si no existe o está roto. */
export async function leerCapa(carpetaCapa, catalogo) {
  if (!carpetaCapa) return null;
  const ruta = join(carpetaCapa, `catalogo_${catalogo}.json`);
  try {
    const doc = JSON.parse(await readFile(ruta, 'utf8'));
    if (!doc || typeof doc !== 'object') return null;
    if (!Array.isArray(doc.entradas)) doc.entradas = [];
    return doc;
  } catch {
    return null;
  }
}

/** Escribe un texto en ruta de forma atómica (temporal en la misma carpeta + rename). */
export async function escribirAtomico(ruta, texto) {
  const tmp = `${ruta}.tmp`;
  await writeFile(tmp, texto, 'utf8');
  await renombrarConReintentos(tmp, ruta);
}

/** Copia el fichero actual a <ruta>.anterior de forma atómica (un nivel). */
export async function copiaAnterior(ruta) {
  try {
    const tmp = `${ruta}.anterior.tmp`;
    await copyFile(ruta, tmp);
    await renombrarConReintentos(tmp, `${ruta}.anterior`);
  } catch (e) {
    if (e?.code !== 'ENOENT') throw e;
  }
}

/** Guarda el documento de un catálogo de la capa con copia previa a .anterior. */
export async function guardarCapa(carpetaCapa, catalogo, doc) {
  const ruta = join(carpetaCapa, `catalogo_${catalogo}.json`);
  await copiaAnterior(ruta);
  await escribirAtomico(ruta, JSON.stringify(doc, null, 1) + '\n');
  return ruta;
}

/** Quita las claves que empiezan por '_' (marcas _capa/_expansion/_juegos y otras). */
export function limpiarEntrada(entrada) {
  const copia = {};
  for (const [clave, valor] of Object.entries(entrada)) {
    if (clave.startsWith('_')) continue;
    copia[clave] = valor;
  }
  return copia;
}

/** Expansión efectiva: expansion si es texto no vacío, si no origen. */
export function expansionEfectiva(entrada) {
  if (entrada && typeof entrada.expansion === 'string' && entrada.expansion.trim() !== '') {
    return entrada.expansion;
  }
  return entrada && typeof entrada.origen === 'string' ? entrada.origen : '';
}

/** Juegos efectivos: juegos si es lista no vacía, si no ['deshero','herodes']. */
export function juegosEfectivos(entrada) {
  if (entrada && Array.isArray(entrada.juegos) && entrada.juegos.length > 0) return entrada.juegos;
  return ['deshero', 'herodes'];
}

/** Hash SHA-256 en hex de un buffer. */
export function hashSha256(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}

/** Ruta relativa de una miniatura a partir de su hash y extensión. */
export function rutaMiniaturaRelativa(hash, extension) {
  return `miniaturas/usuario/${hash.slice(0, 12)}.${extension}`;
}

/** Recorre un documento JSON y añade al conjunto el nombre base de cada cadena de ruta. */
function recogerCitas(nodo, citadas) {
  if (typeof nodo === 'string') {
    const nombre = nodo.split(/[\\/]/u).pop();
    if (nombre) citadas.add(nombre);
    return;
  }
  if (Array.isArray(nodo)) {
    for (const elemento of nodo) recogerCitas(elemento, citadas);
    return;
  }
  if (nodo && typeof nodo === 'object') {
    for (const valor of Object.values(nodo)) recogerCitas(valor, citadas);
  }
}

/** Borra miniaturas y cartas huérfanas (no citadas por la capa, imagenes_propias ni sus .anterior, +10 min). */
export async function recogerMiniaturas(carpetaCapa) {
  const citadas = new Set();
  let nombresCapa = [];
  try {
    nombresCapa = await readdir(carpetaCapa);
  } catch { /* sin capa */ }
  for (const nombre of nombresCapa) {
    if (!PATRON_CATALOGO_CON_ANTERIOR.test(nombre) && !PATRON_IMAGENES_PROPIAS.test(nombre)) continue;
    try {
      const texto = (await readFile(join(carpetaCapa, nombre), 'utf8')).replace(/^\uFEFF/u, '');
      recogerCitas(JSON.parse(texto), citadas);
    } catch { /* fichero roto: se ignora */ }
  }
  async function recoger(dir, patron) {
    let ficheros;
    try { ficheros = await readdir(dir, { withFileTypes: true }); } catch { return; }
    const ahora = Date.now();
    for (const f of ficheros) {
      if (!f.isFile() || !patron.test(f.name) || citadas.has(f.name)) continue;
      try {
        const info = await stat(join(dir, f.name));
        if (ahora - info.mtimeMs > DIEZ_MINUTOS) await unlink(join(dir, f.name));
      } catch { /* ya no existe */ }
    }
  }
  await recoger(join(carpetaCapa, 'miniaturas', 'usuario'), PATRON_MINIATURA);
  await recoger(join(carpetaCapa, 'imagenes', 'cartas', 'usuario'), PATRON_CARTA);
  await recoger(join(carpetaCapa, 'imagenes', 'cartas', 'propias'), PATRON_MINIATURA);
}
