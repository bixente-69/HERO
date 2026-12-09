/**
 * kv_idb.js - Almacén clave-valor sobre IndexedDB con respaldo en memoria.
 * Diseñado para DesHero (A8e).
 *
 * Base única: deshero_ficheros (versión 1).
 * Almacenes de objetos: 'ficheros' y 'ajustes'.
 */

function crearKvMemoria(alAvisar, mensaje) {
  if (mensaje && typeof alAvisar === 'function') {
    alAvisar(mensaje);
  }
  const mapa = new Map();
  return {
    async claves(prefijo = '') {
      const p = prefijo || '';
      return [...mapa.keys()]
        .filter(k => typeof k === 'string' && k.startsWith(p))
        .sort();
    },
    async leer(clave) {
      if (!mapa.has(clave)) return null;
      return mapa.get(clave);
    },
    async escribir(clave, valor) {
      mapa.set(clave, valor);
    },
    async borrar(clave) {
      mapa.delete(clave);
    }
  };
}

function abrirDb(idb, base) {
  return new Promise((resolve, reject) => {
    let peticion;
    try {
      peticion = idb.open(base, 1);
    } catch (err) {
      reject(err);
      return;
    }
    let terminado = false;
    const fallar = error => {
      if (terminado) return;
      terminado = true;
      reject(error ?? new Error(`No se pudo abrir la base IndexedDB «${base}»`));
    };

    peticion.onupgradeneeded = () => {
      try {
        const db = peticion.result;
        if (!db.objectStoreNames.contains('ficheros')) {
          db.createObjectStore('ficheros');
        }
        if (!db.objectStoreNames.contains('ajustes')) {
          db.createObjectStore('ajustes');
        }
      } catch (err) {
        fallar(err);
      }
    };

    peticion.onsuccess = () => {
      if (terminado) {
        try { peticion.result?.close(); } catch {}
        return;
      }
      terminado = true;
      resolve(peticion.result);
    };

    peticion.onerror = () => fallar(peticion.error);
    peticion.onblocked = () => fallar(new Error(`Apertura bloqueada en IndexedDB «${base}»`));
  });
}

function transaccion(db, almacen, modo, accion) {
  return new Promise((resolve, reject) => {
    let tx;
    let peticion;
    let resultado;
    let peticionTerminada = false;
    let txTerminada = false;
    let finalizado = false;

    const fallar = error => {
      if (finalizado) return;
      finalizado = true;
      reject(error ?? new Error(`Error en transacción sobre «${almacen}»`));
    };

    const completar = () => {
      if (!finalizado && peticionTerminada && txTerminada) {
        finalizado = true;
        resolve(resultado);
      }
    };

    try {
      tx = db.transaction([almacen], modo);
      tx.oncomplete = () => {
        txTerminada = true;
        completar();
      };
      tx.onerror = () => fallar(tx.error);
      tx.onabort = () => fallar(tx.error);

      const store = tx.objectStore(almacen);
      peticion = accion(store);
      peticion.onsuccess = () => {
        resultado = peticion.result;
        peticionTerminada = true;
        completar();
      };
      peticion.onerror = () => fallar(peticion.error);
    } catch (err) {
      fallar(err);
    }
  });
}

export async function abrirKv(idb, { base = 'deshero_ficheros', almacen = 'ficheros', alAvisar } = {}) {
  let db = null;
  let modo = 'indexeddb';
  const mapaMemoria = new Map();

  function pasarAMemoria(mensaje) {
    if (modo === 'memoria') return;
    modo = 'memoria';
    try { db?.close(); } catch {}
    db = null;
    if (typeof alAvisar === 'function') {
      alAvisar(mensaje);
    }
  }

  if (!idb || typeof idb.open !== 'function') {
    return crearKvMemoria(alAvisar, 'IndexedDB no está disponible en este entorno; se usará almacenamiento en memoria.');
  }

  try {
    db = await abrirDb(idb, base);
  } catch (error) {
    return crearKvMemoria(alAvisar, `No se pudo abrir IndexedDB («${base}»); se usará memoria: ${error?.message || error}`);
  }

  return {
    async claves(prefijo = '') {
      const p = prefijo || '';
      if (modo === 'memoria') {
        return [...mapaMemoria.keys()]
          .filter(k => typeof k === 'string' && k.startsWith(p))
          .sort();
      }
      try {
        const keys = await transaccion(db, almacen, 'readonly', store => store.getAllKeys());
        return (keys ?? [])
          .filter(k => typeof k === 'string' && k.startsWith(p))
          .sort();
      } catch (error) {
        pasarAMemoria(`Fallo al listar claves en «${almacen}»: ${error?.message || error}`);
        return [...mapaMemoria.keys()]
          .filter(k => typeof k === 'string' && k.startsWith(p))
          .sort();
      }
    },

    async leer(clave) {
      if (modo === 'memoria') {
        if (!mapaMemoria.has(clave)) return null;
        return mapaMemoria.get(clave);
      }
      try {
        const resultado = await transaccion(db, almacen, 'readonly', store => store.get(clave));
        return resultado === undefined ? null : resultado;
      } catch (error) {
        pasarAMemoria(`Fallo al leer «${clave}» en «${almacen}»: ${error?.message || error}`);
        return mapaMemoria.has(clave) ? mapaMemoria.get(clave) : null;
      }
    },

    async escribir(clave, valor) {
      mapaMemoria.set(clave, valor);
      if (modo === 'memoria') return;
      try {
        await transaccion(db, almacen, 'readwrite', store => store.put(valor, clave));
      } catch (error) {
        pasarAMemoria(`Fallo al escribir «${clave}» en «${almacen}»: ${error?.message || error}`);
      }
    },

    async borrar(clave) {
      mapaMemoria.delete(clave);
      if (modo === 'memoria') return;
      try {
        await transaccion(db, almacen, 'readwrite', store => store.delete(clave));
      } catch (error) {
        pasarAMemoria(`Fallo al borrar «${clave}» en «${almacen}»: ${error?.message || error}`);
      }
    }
  };
}
