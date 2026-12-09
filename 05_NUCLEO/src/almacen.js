import { ErrorNucleo, CODIGOS } from './errores.js';
import { clonar, esObjeto } from './util.js';

const CODIGO_AVISO = 'almacenamiento_no_persistente';

export const COLECCIONES = {
    partidas: { almacen: 'datos' },
    paquetes: { almacen: 'datos' },
    ajustes: { almacen: 'datos' },
    campanas: { almacen: 'datos' },
    personajes: { almacen: 'personajes' }
};

export const ALMACENES = {
    datos: { bd: 'deshero_datos', version: 2 },
    personajes: { bd: 'deshero_personajes', version: 1 }
};

export async function crearAlmacen({ idb, colecciones, almacenes, avisar }) {
    const coleccionesConfig = { ...(colecciones ?? COLECCIONES) };
    const definiciones = Object.entries(almacenes ?? ALMACENES);
    const nombresColecciones = Object.keys(coleccionesConfig);
    const estados = new Map(definiciones.map(([nombre, config]) => [nombre, {
        nombre,
        config,
        memoria: new Map(),
        db: null,
        modo: 'memoria',
        avisado: false
    }]));

    const estadoDeColeccion = nombre => estados.get(coleccionesConfig[nombre]?.almacen);
    for (const nombre of nombresColecciones) {
        const estado = estadoDeColeccion(nombre);
        if (estado && !estado.memoria.has(nombre)) estado.memoria.set(nombre, new Map());
    }

    const notificar = (estado, motivo) => {
        if (estado.avisado) return;
        estado.avisado = true;
        avisar?.(CODIGO_AVISO,
            `El almacén «${estado.nombre}» no puede guardar de forma permanente; se usará memoria.`,
            { almacen: estado.nombre });
    };

    const pasarAMemoria = (estado, motivo) => {
        try { estado.db?.close(); } catch { /* El cierre es de mejor esfuerzo. */ }
        estado.db = null;
        estado.modo = 'memoria';
        notificar(estado, motivo);
    };

    if (idb && typeof idb.open === 'function') {
        await Promise.all([...estados.values()].map(async estado => {
            const stores = nombresColecciones.filter(nombre => coleccionesConfig[nombre].almacen === estado.nombre);
            try {
                const versionMinima = (estado.config.bd === 'deshero_datos' || stores.includes('campanas')) ? 2 : 1;
                const version = Math.max(estado.config.version ?? 1, versionMinima);
                estado.db = await abrir(idb, estado.config.bd, stores, version);
                estado.modo = 'indexeddb';
            } catch (error) {
                pasarAMemoria(estado, 'apertura');
            }
        }));
    } else {
        for (const estado of estados.values()) notificar(estado, 'no_disponible');
    }

    function comprobarColeccion(coleccion) {
        if (!Object.prototype.hasOwnProperty.call(coleccionesConfig, coleccion) || !estadoDeColeccion(coleccion)) {
            throw new ErrorNucleo(CODIGOS.coleccion_desconocida,
                `La colección «${String(coleccion)}» no está definida.`);
        }
    }

    function comprobarId(id) {
        if (typeof id !== 'string' || id.length === 0) {
            throw new ErrorNucleo(CODIGOS.id_invalido, 'El identificador debe ser una cadena no vacía.');
        }
    }

    function copiarDocumento(doc) {
        if (!esObjeto(doc) || !esValorJson(doc)) {
            throw new ErrorNucleo(CODIGOS.documento_no_serializable,
                'El documento debe ser un objeto JSON serializable.');
        }
        try {
            const texto = JSON.stringify(doc);
            if (texto === undefined) throw new TypeError('sin representación JSON');
            return JSON.parse(texto);
        } catch (error) {
            throw new ErrorNucleo(CODIGOS.documento_no_serializable,
                'El documento no es un objeto JSON serializable.');
        }
    }

    async function leerPersistente(estado, coleccion, operacion, valor) {
        if (estado.modo !== 'indexeddb') return valor;
        try {
            return await transaccion(estado.db, coleccion, 'readonly', operacion);
        } catch (error) {
            pasarAMemoria(estado, 'lectura');
            return valor;
        }
    }

    async function escribirPersistente(estado, coleccion, operacion) {
        if (estado.modo !== 'indexeddb') return;
        try {
            await transaccion(estado.db, coleccion, 'readwrite', operacion);
        } catch (error) {
            pasarAMemoria(estado, 'escritura');
        }
    }

    return {
        async guardar(coleccion, id, doc) {
            comprobarColeccion(coleccion);
            comprobarId(id);
            const copia = copiarDocumento(doc);
            const estado = estadoDeColeccion(coleccion);
            estado.memoria.get(coleccion).set(id, copia);
            await escribirPersistente(estado, coleccion, store => store.put(clonar(copia), id));
        },

        async cargar(coleccion, id) {
            comprobarColeccion(coleccion);
            comprobarId(id);
            const estado = estadoDeColeccion(coleccion);
            const cache = estado.memoria.get(coleccion);
            if (cache.has(id)) return clonar(cache.get(id));
            const valor = await leerPersistente(estado, coleccion, store => store.get(id), undefined);
            if (valor === undefined) return null;
            const copia = copiarDocumento(valor);
            cache.set(id, copia);
            return clonar(copia);
        },

        async listar(coleccion) {
            comprobarColeccion(coleccion);
            const estado = estadoDeColeccion(coleccion);
            const cache = estado.memoria.get(coleccion);
            const persistentes = await leerPersistente(estado, coleccion, store => store.getAllKeys(), []);
            return [...new Set([...cache.keys(), ...(persistentes ?? [])])].sort();
        },

        async borrar(coleccion, id) {
            comprobarColeccion(coleccion);
            comprobarId(id);
            const estado = estadoDeColeccion(coleccion);
            const cache = estado.memoria.get(coleccion);
            let existia = cache.has(id);
            if (!existia) {
                const valor = await leerPersistente(estado, coleccion, store => store.get(id), undefined);
                existia = valor !== undefined;
            }
            cache.delete(id);
            await escribirPersistente(estado, coleccion, store => store.delete(id));
            return existia;
        },

        async vaciar(coleccion, opciones) {
            comprobarColeccion(coleccion);
            if (coleccion === 'personajes' && opciones?.permitirPersonajes !== true) {
                throw new ErrorNucleo(CODIGOS.personajes_protegidos,
                    'La colección «personajes» está protegida; hay que permitir su borrado expresamente.');
            }
            const ids = await this.listar(coleccion);
            const estado = estadoDeColeccion(coleccion);
            estado.memoria.get(coleccion).clear();
            await escribirPersistente(estado, coleccion, store => store.clear());
            return ids.length;
        },

        modo(nombreAlmacen) {
            if (nombreAlmacen !== undefined) return estados.get(nombreAlmacen)?.modo ?? 'memoria';
            return [...estados.values()].every(estado => estado.modo === 'indexeddb') ? 'indexeddb' : 'memoria';
        },

        colecciones() {
            return [...nombresColecciones].sort();
        },

        cerrar() {
            for (const estado of estados.values()) {
                try { estado.db?.close(); } catch { /* Cerrar es idempotente para el consumidor. */ }
                estado.db = null;
            }
        }
    };
}

function esValorJson(valor, vistos = new Set()) {
    if (valor === null || typeof valor === 'string' || typeof valor === 'boolean') return true;
    if (typeof valor === 'number') return Number.isFinite(valor);
    if (typeof valor !== 'object' || vistos.has(valor)) return false;
    if (!Array.isArray(valor) && !esObjeto(valor)) return false;
    vistos.add(valor);
    const valido = (Array.isArray(valor) ? valor : Object.values(valor))
        .every(elemento => esValorJson(elemento, vistos));
    vistos.delete(valor);
    return valido;
}

function abrir(idb, nombre, colecciones, version = 1, reintento = 0) {
    return new Promise((resolve, reject) => {
        let peticion;
        try { peticion = idb.open(nombre, version); } catch (error) { reject(error); return; }
        let terminado = false;
        const fallar = error => {
            if (terminado) return;
            terminado = true;
            reject(error ?? new Error('No se pudo abrir IndexedDB.'));
        };
        peticion.onupgradeneeded = (evento) => {
            try {
                const db = peticion.result ?? evento?.target?.result;
                for (const coleccion of colecciones) {
                    const tiene = typeof db?.objectStoreNames?.contains === 'function'
                        ? db.objectStoreNames.contains(coleccion)
                        : (typeof db?.objectStoreNames?.includes === 'function'
                            ? db.objectStoreNames.includes(coleccion)
                            : false);
                    if (!tiene && typeof db?.createObjectStore === 'function') {
                        db.createObjectStore(coleccion);
                    }
                }
            } catch (error) { fallar(error); }
        };
        peticion.onsuccess = (evento) => {
            const db = peticion.result ?? evento?.target?.result;
            if (terminado) { try { db?.close(); } catch {} return; }
            if (db) {
                db.onversionchange = () => { try { db.close(); } catch {} };
            }

            const faltan = colecciones.filter(coleccion => {
                const tiene = typeof db?.objectStoreNames?.contains === 'function'
                    ? db.objectStoreNames.contains(coleccion)
                    : (typeof db?.objectStoreNames?.includes === 'function'
                        ? db.objectStoreNames.includes(coleccion)
                        : false);
                return !tiene;
            });

            if (faltan.length > 0) {
                let creadas = true;
                for (const coleccion of faltan) {
                    try {
                        if (typeof db?.createObjectStore === 'function') {
                            db.createObjectStore(coleccion);
                        } else {
                            creadas = false;
                            break;
                        }
                    } catch {
                        creadas = false;
                        break;
                    }
                }
                if (creadas) {
                    terminado = true;
                    resolve(db);
                    return;
                }

                if (reintento < 2) {
                    terminado = true;
                    try { db?.close(); } catch {}
                    const versionActual = typeof db?.version === 'number' ? db.version : version;
                    const nuevaVersion = Math.max(version, versionActual) + 1;
                    abrir(idb, nombre, colecciones, nuevaVersion, reintento + 1).then(resolve, fallar);
                    return;
                }
            }

            terminado = true;
            resolve(db);
        };
        peticion.onerror = () => fallar(peticion.error);
        peticion.onblocked = () => fallar(new Error('La apertura de IndexedDB está bloqueada.'));
    });
}

function transaccion(db, coleccion, modo, ejecutar) {
    return new Promise((resolve, reject) => {
        let tx;
        let peticion;
        let resultado;
        let peticionTerminada = false;
        let txTerminada = false;
        let resuelta = false;
        const fallar = error => {
            if (resuelta) return;
            resuelta = true;
            reject(error ?? new Error('Falló una operación de IndexedDB.'));
        };
        const completar = () => {
            if (!resuelta && peticionTerminada && txTerminada) {
                resuelta = true;
                resolve(resultado);
            }
        };
        try {
            tx = db.transaction([coleccion], modo);
            tx.oncomplete = () => { txTerminada = true; completar(); };
            tx.onerror = () => fallar(tx.error);
            tx.onabort = () => fallar(tx.error);
            peticion = ejecutar(tx.objectStore(coleccion));
            peticion.onsuccess = (evento) => {
                resultado = peticion.result !== undefined ? peticion.result : evento?.target?.result;
                peticionTerminada = true;
                completar();
            };
            peticion.onerror = () => fallar(peticion.error);
        } catch (error) { fallar(error); }
    });
}
