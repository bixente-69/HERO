/**
 * Módulo de carga y validación de esquemas JSON para el núcleo DesHero.
 * Cumple la especificación de DISENO.md §0 y §3.
 */

import { ErrorNucleo, CODIGOS } from './errores.js';

/**
 * Extrae el nombre de fichero de una referencia $ref o nombre de esquema, descartando el fragmento #.
 *
 * @param {string} ref - Referencia de esquema (p. ej. 'comun.schema.json#/$defs/id_local').
 * @returns {string|null} Nombre del fichero o null si no contiene fichero.
 */
function extraerFichero(ref) {
    if (typeof ref !== 'string') {
        return null;
    }
    const [fichero] = ref.split('#');
    return fichero && fichero.length > 0 ? fichero : null;
}

/**
 * Recorre un objeto de esquema a cualquier profundidad para encontrar todos los ficheros referenciados mediante $ref.
 *
 * @param {*} nodo - Nodo del esquema o fragmento a explorar.
 * @param {Set<string>} refs - Conjunto donde se acumulan los nombres de ficheros referenciados.
 * @param {Set<object>} visitados - Conjunto de nodos ya visitados para evitar ciclos.
 * @returns {Set<string>} Conjunto de nombres de ficheros referenciados.
 */
function buscarReferencias(nodo, refs = new Set(), visitados = new Set()) {
    if (!nodo || typeof nodo !== 'object') {
        return refs;
    }
    if (visitados.has(nodo)) {
        return refs;
    }
    visitados.add(nodo);

    if (Array.isArray(nodo)) {
        for (const item of nodo) {
            buscarReferencias(item, refs, visitados);
        }
        return refs;
    }

    if (typeof nodo.$ref === 'string') {
        const fichero = extraerFichero(nodo.$ref);
        if (fichero) {
            refs.add(fichero);
        }
    }

    for (const valor of Object.values(nodo)) {
        buscarReferencias(valor, refs, visitados);
    }

    return refs;
}

/**
 * Crea el gestor de esquemas del núcleo.
 *
 * @param {object} opciones - Parámetros de configuración.
 * @param {Function} opciones.leer - Función asíncrona leer(url: string) -> Promise<objeto|cadena JSON>.
 * @param {string|URL} opciones.base - URL base (cadena que acaba en '/') de la carpeta de esquemas.
 * @param {Function} opciones.validarFn - Función de validación validar(esquema, instancia, {cargarFichero}).
 * @returns {Promise<object>} Objeto gestor de esquemas con métodos precargar, validar, obtener y cargados.
 */
export async function crearEsquemas({ leer, base, validarFn }) {
    if (typeof leer !== 'function') {
        throw new ErrorNucleo(
            CODIGOS.esquemas_no_disponibles,
            'Se requiere la función "leer" para crear el gestor de esquemas'
        );
    }

    const baseStr = base instanceof URL ? base.href : String(base || '');
    const baseNormalizada = baseStr.endsWith('/') ? baseStr : baseStr + '/';

    const cache = new Map();

    /**
     * Precarga una lista de esquemas y recorre recursivamente todos sus $ref externos.
     * Descarga cada fichero exactamente una vez, sin entrar en bucle.
     *
     * @param {string[]} nombres - Nombres de los ficheros o referencias a precargar.
     * @returns {Promise<void>}
     */
    async function precargar(nombres) {
        if (!nombres || !Array.isArray(nombres) || nombres.length === 0) {
            return;
        }

        const pendientes = [];
        const enCola = new Set();

        for (const nombre of nombres) {
            const fichero = extraerFichero(nombre);
            if (fichero && !cache.has(fichero) && !enCola.has(fichero)) {
                pendientes.push(fichero);
                enCola.add(fichero);
            }
        }

        while (pendientes.length > 0) {
            const fichero = pendientes.shift();
            if (cache.has(fichero)) {
                continue;
            }

            const url = new URL(fichero, baseNormalizada).href;
            let esquema;
            try {
                const raw = await leer(url);
                esquema = typeof raw === 'string' ? JSON.parse(raw) : raw;
            } catch (err) {
                throw new ErrorNucleo(
                    CODIGOS.esquemas_no_disponibles,
                    `No se pudo leer el esquema "${fichero}": ${err?.message || err}`,
                    { fichero, url, causa: String(err?.message || err) }
                );
            }

            if (!esquema || typeof esquema !== 'object') {
                throw new ErrorNucleo(
                    CODIGOS.esquemas_no_disponibles,
                    `El esquema "${fichero}" no es un objeto JSON válido`,
                    { fichero, url }
                );
            }

            cache.set(fichero, esquema);

            const refs = buscarReferencias(esquema);
            for (const refFichero of refs) {
                if (!cache.has(refFichero) && !enCola.has(refFichero)) {
                    pendientes.push(refFichero);
                    enCola.add(refFichero);
                }
            }
        }
    }

    /**
     * Valida de forma síncrona una instancia contra un esquema o referencia.
     *
     * @param {string|object} ref - Referencia de esquema ('x.schema.json' o con fragmento) o esquema inline.
     * @param {*} instancia - Documento o valor a validar.
     * @returns {Array<{ruta: string, mensaje: string}>} Lista de errores de validación ([] si es válido).
     */
    function validar(ref, instancia) {
        let errorCargador = null;
        const cargarFichero = (nombre) => {
            if (!cache.has(nombre)) {
                errorCargador = new ErrorNucleo(
                    CODIGOS.esquema_no_cargado,
                    `El esquema "${nombre}" no está precargado`,
                    { fichero: nombre }
                );
                throw errorCargador;
            }
            return cache.get(nombre);
        };

        let esquemaAValidar;
        if (typeof ref === 'string') {
            const fichero = extraerFichero(ref);
            if (fichero && !cache.has(fichero)) {
                throw new ErrorNucleo(
                    CODIGOS.esquema_no_cargado,
                    `El esquema "${fichero}" no está precargado`,
                    { fichero, ref }
                );
            }
            esquemaAValidar = { $ref: ref };
        } else if ((typeof ref === 'object' && ref !== null) || typeof ref === 'boolean') {
            esquemaAValidar = ref;
        } else {
            throw new ErrorNucleo(
                CODIGOS.esquema_no_soportado,
                `Tipo de esquema no válido: ${typeof ref}`,
                { ref }
            );
        }

        if (typeof validarFn !== 'function') {
            throw new ErrorNucleo(
                CODIGOS.esquema_no_soportado,
                'No se proporcionó una función de validación (validarFn)'
            );
        }

        try {
            const rawErrores = validarFn(esquemaAValidar, instancia, { cargarFichero });
            if (!Array.isArray(rawErrores)) {
                return [];
            }
            return rawErrores.map(e => ({ ruta: e.ruta, mensaje: e.mensaje }));
        } catch (err) {
            if (errorCargador) {
                throw errorCargador;
            }
            if (err?.name === 'ErrorNucleo') {
                throw err;
            }
            if (err?.name === 'EsquemaNoSoportado') {
                throw new ErrorNucleo(
                    CODIGOS.esquema_no_soportado,
                    `Esquema no soportado: ${err.message}`,
                    { causa: err.message }
                );
            }
            throw err;
        }
    }

    /**
     * Obtiene el documento completo del esquema a partir de su nombre o referencia (sin fragmento).
     *
     * @param {string} nombre - Nombre del esquema o referencia con fragmento.
     * @returns {object} El objeto del esquema precargado.
     * @throws {ErrorNucleo} Si el esquema no ha sido precargado (código 'esquema_no_cargado').
     */
    function obtener(nombre) {
        const fichero = extraerFichero(nombre) || nombre;
        if (!fichero || typeof fichero !== 'string' || !cache.has(fichero)) {
            throw new ErrorNucleo(
                CODIGOS.esquema_no_cargado,
                `El esquema "${nombre}" no está precargado`,
                { fichero: fichero || nombre, nombre }
            );
        }
        return cache.get(fichero);
    }

    /**
     * Devuelve una lista ordenada con los nombres de todos los ficheros de esquemas actualmente precargados.
     *
     * @returns {string[]} Lista ordenada de nombres de ficheros cargados.
     */
    function cargados() {
        return Array.from(cache.keys()).sort();
    }

    return {
        precargar,
        validar,
        obtener,
        cargados
    };
}
