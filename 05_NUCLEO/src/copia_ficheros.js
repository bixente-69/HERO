/**
 * Copia de los ficheros de la carpeta de la app en el navegador (12-13/12/2026).
 *
 * Las misiones y las partidas viven en la carpeta del servidor local («D:\DESHERO APP»). El service worker no
 * guarda /api/ a propósito, así que sin servidor «Partida nueva» y «Continuar» se quedaban vacíos.
 * Este módulo envuelve listar/leer de la carpeta para las clases indicadas:
 *  - cada vez que la carpeta responde, guarda la lista y una copia de cada fichero en el almacén interno;
 *  - si la carpeta no responde, sirve la última lista y las últimas copias;
 *  - si nunca se leyó, falla igual que antes (no inventa nada).
 * Las claves van con el prefijo `copia/<clase>/` (distinto de la carpeta interna `<clase>/`).
 */

const CLASES_POR_DEFECTO = ['misiones', 'partidas'];
const LISTA = '__lista';
const prefijoDe = (clase) => `copia/${clase}/`;

export function crearCopiaFicheros({ kv, listar, leer, clases = CLASES_POR_DEFECTO, alAvisar = () => {} }) {
  const copiadas = new Set(clases);

  async function guardarDoc(clase, fichero, texto) {
    await kv.escribir(prefijoDe(clase) + fichero, JSON.stringify({ texto, guardado: Date.now() }));
  }

  async function leerDoc(clase, fichero) {
    const bruto = await kv.leer(prefijoDe(clase) + fichero);
    if (bruto == null) return null;
    try { return JSON.parse(bruto)?.texto ?? null; } catch { return null; }
  }

  async function listarCopia(clase) {
    const bruto = await kv.leer(prefijoDe(clase) + LISTA);
    if (bruto == null) return null;
    try { const lista = JSON.parse(bruto); return Array.isArray(lista) ? lista : null; } catch { return null; }
  }

  // Tras una lista buena: copia cada fichero y quita las copias de los que ya no están.
  async function sincronizar(clase, entradas) {
    const nombres = new Set(entradas.map((e) => e?.fichero).filter(Boolean));
    for (const nombre of nombres) {
      try { await leerCarpeta(clase, nombre); } catch { /* un fichero ilegible no impide copiar los demás */ }
    }
    const prefijo = prefijoDe(clase);
    for (const llave of await kv.claves(prefijo)) {
      const resto = llave.slice(prefijo.length);
      if (resto !== LISTA && !nombres.has(resto)) await kv.borrar(llave);
    }
  }

  async function listarCarpeta(clase) {
    if (!copiadas.has(clase)) return listar(clase);
    let entradas;
    try {
      entradas = await listar(clase);
    } catch (error) {
      const copia = await listarCopia(clase);
      if (copia) return copia;
      throw error;
    }
    try {
      await kv.escribir(prefijoDe(clase) + LISTA, JSON.stringify(entradas));
      await sincronizar(clase, entradas);
    } catch (error) {
      alAvisar(error);
    }
    return entradas;
  }

  async function leerCarpeta(clase, fichero) {
    if (!copiadas.has(clase)) return leer(clase, fichero);
    try {
      const texto = await leer(clase, fichero);
      try { await guardarDoc(clase, fichero, texto); } catch (error) { alAvisar(error); }
      return texto;
    } catch (error) {
      const copia = await leerDoc(clase, fichero);
      if (copia != null) return copia;
      throw error;
    }
  }

  return { listar: listarCarpeta, leer: leerCarpeta };
}
