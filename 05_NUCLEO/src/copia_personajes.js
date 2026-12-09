/**
 * Copia de los héroes en disco (28/11/2026).
 *
 * Los héroes viven en el navegador (IndexedDB). Si la app tiene una carpeta de verdad
 * (servidor local «D:\DESHERO APP» o una carpeta elegida con permiso), cada héroe se copia
 * también a `personajes/` y, al arrancar, se recuperan desde allí los que falten.
 *
 * Reglas para no perder ni pisar nada:
 *  - Al arrancar NUNCA se sobrescribe un héroe que ya exista en el navegador: el del navegador manda.
 *  - Los que están en disco y faltan en el navegador se añaden.
 *  - Los que están en el navegador y faltan (o difieren) en disco se escriben en disco.
 *  - Al arrancar no se borra nada. Solo se borra el fichero cuando el usuario borra el héroe en la app.
 *  - Sin carpeta real (GitHub Pages, carpeta sin elegir o «dentro de la app») no hace nada:
 *    la app sigue funcionando solo con el navegador, como antes.
 */

const CLASE = 'personajes';

const fechaDe = (texto) => (typeof texto === 'string' && /^\d{4}-\d{2}-\d{2}/.test(texto) ? texto.slice(0, 10) : null);

/** Sobre de fichero igual al de «Exportar» de la hoja (deshero_personaje_archivo). */
export function sobreDePersonaje(personaje) {
  return {
    formato: 'deshero_personaje_archivo',
    version: personaje?.version ?? 1,
    exportado: fechaDe(personaje?.modificado) ?? fechaDe(personaje?.creado),
    personaje: structuredClone(personaje),
  };
}

/** Saca el héroe de un fichero (sobre de exportar o héroe suelto). */
export function personajeDeTexto(texto) {
  try {
    const doc = typeof texto === 'string' ? JSON.parse(texto) : texto;
    const p = doc?.formato === 'deshero_personaje_archivo' ? doc.personaje : doc;
    return p && typeof p === 'object' && typeof p.id === 'string' && p.id ? p : null;
  } catch {
    return null;
  }
}

const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * @param {object} opciones
 * @param {object} opciones.almacen - almacén del núcleo (guardar/cargar/listar/borrar).
 * @param {() => object|null} opciones.ficheros - devuelve la fachada de ficheros (puede no existir aún).
 * @param {(texto: string) => string} [opciones.nombreDe] - nombre legible del héroe para el fichero.
 * @param {(codigo: string, mensaje: string, detalle?: object) => void} [opciones.avisar]
 * @returns {{ almacen: object, sincronizar: () => Promise<object>, esperar: () => Promise<void> }}
 */
export function crearCopiaPersonajes({ almacen, ficheros, nombreDe = (p) => p?.nombre || p?.id, avisar = () => {} }) {
  const ficheroDeId = new Map();
  let cola = Promise.resolve();
  let avisado = false;

  const enCola = (tarea) => {
    cola = cola.then(tarea).catch((error) => {
      if (!avisado) {
        avisado = true;
        avisar('copia_personajes_fallida', 'No se pudo copiar un héroe a la carpeta de la app; sigue guardado en este navegador.',
          { error: error?.message ?? String(error) });
      }
    });
    return cola;
  };

  async function carpetaReal() {
    const f = typeof ficheros === 'function' ? ficheros() : ficheros;
    if (!f || typeof f.estado !== 'function') return null;
    try {
      const est = await f.estado();
      if (est?.modo === 'servidor') return f;
      if (est?.modo === 'disco' && est?.permiso === 'concedido') return f;
    } catch { /* sin carpeta: solo navegador */ }
    return null;
  }

  async function escribir(f, personaje) {
    const anterior = ficheroDeId.get(personaje.id);
    const res = await f.guardar(CLASE, {
      nombre: nombreDe(personaje),
      id: personaje.id,
      texto: JSON.stringify(sobreDePersonaje(personaje), null, 2),
      fecha: fechaDe(personaje.creado) ?? undefined,
    });
    const nuevo = res?.fichero;
    if (nuevo) {
      ficheroDeId.set(personaje.id, nuevo);
      // Si cambió el nombre del héroe, el fichero viejo sobra (es el mismo héroe).
      if (anterior && anterior !== nuevo) { try { await f.borrar(CLASE, anterior); } catch { /* no pasa nada */ } }
    }
  }

  const envuelto = {
    ...almacen,
    async guardar(coleccion, id, doc) {
      const r = await almacen.guardar(coleccion, id, doc);
      if (coleccion === CLASE && doc && typeof doc === 'object') {
        const copia = structuredClone({ ...doc, id: doc.id ?? id });
        enCola(async () => { const f = await carpetaReal(); if (f) await escribir(f, copia); });
      }
      return r;
    },
    async borrar(coleccion, id) {
      const r = await almacen.borrar(coleccion, id);
      if (coleccion === CLASE) {
        enCola(async () => {
          const f = await carpetaReal();
          const fichero = ficheroDeId.get(id);
          if (f && fichero) { await f.borrar(CLASE, fichero); ficheroDeId.delete(id); }
        });
      }
      return r;
    },
  };

  async function sincronizar() {
    const resultado = { activa: false, recuperados: [], copiados: [] };
    const f = await carpetaReal();
    if (!f) return resultado;
    resultado.activa = true;

    // 1. Lo que hay en disco (si un héroe sale en dos ficheros, vale el más reciente).
    const enDisco = new Map();
    const lista = (await f.listar(CLASE)) ?? [];
    for (const entrada of lista) {
      const fichero = typeof entrada === 'string' ? entrada : entrada?.fichero;
      if (!fichero) continue;
      let p = null;
      try { p = personajeDeTexto(await f.leer(CLASE, fichero)); } catch { p = null; }
      if (!p) continue;
      const previo = enDisco.get(p.id);
      if (!previo || String(p.modificado ?? '') >= String(previo.p.modificado ?? '')) enDisco.set(p.id, { p, fichero });
    }
    for (const [id, { fichero }] of enDisco) ficheroDeId.set(id, fichero);

    // 2. Disco → navegador: solo los que faltan (nunca se pisa uno existente).
    const locales = new Set((await almacen.listar(CLASE)) ?? []);
    for (const [id, { p }] of enDisco) {
      if (locales.has(id)) continue;
      await almacen.guardar(CLASE, id, p);
      resultado.recuperados.push(id);
    }

    // 3. Navegador → disco: los que faltan o han cambiado.
    for (const id of locales) {
      const p = await almacen.cargar(CLASE, id);
      if (!p) continue;
      if (enDisco.has(id) && igual(enDisco.get(id).p, p)) continue;
      await enCola(() => escribir(f, p));
      resultado.copiados.push(id);
    }
    return resultado;
  }

  return { almacen: envuelto, sincronizar, esperar: () => cola };
}
