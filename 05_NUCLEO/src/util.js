/**
 * Funciones de utilidad para el núcleo DesHero.
 * Cumple la especificación de DISENO.md §0 y §2.
 */

const RE_ID_LOCAL = /^[a-z][a-z0-9_]*$/;

/**
 * Clona un valor o documento mediante serialización JSON.
 * Quien guarda/carga/emite nunca comparte referencias mutables.
 *
 * @param {*} x - Valor a clonar.
 * @returns {*} Copia profunda del valor.
 */
export function clonar(x) {
    if (x === undefined) {
        return undefined;
    }
    return JSON.parse(JSON.stringify(x));
}

/**
 * Determina si un valor es un objeto plano (no nulo, no array, sin prototipo personalizado).
 *
 * @param {*} x - Valor a comprobar.
 * @returns {boolean} Verdadero si es un objeto plano.
 */
export function esObjeto(x) {
    if (typeof x !== 'object' || x === null || Array.isArray(x)) {
        return false;
    }
    const proto = Object.getPrototypeOf(x);
    return proto === null || proto === Object.prototype;
}

/**
 * Compara dos valores o estructuras JSON en profundidad.
 * El orden de las claves en los objetos no importa, pero sí el orden de los elementos en arrays.
 * Los tipos [] y {} son distintos.
 *
 * @param {*} a - Primer valor.
 * @param {*} b - Segundo valor.
 * @returns {boolean} Verdadero si son estructuralmente idénticos.
 */
export function igualesProfundo(a, b) {
    if (a === b) {
        return true;
    }
    if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') {
        return false;
    }
    const aEsArray = Array.isArray(a);
    const bEsArray = Array.isArray(b);
    if (aEsArray !== bEsArray) {
        return false;
    }
    if (aEsArray) {
        if (a.length !== b.length) {
            return false;
        }
        for (let i = 0; i < a.length; i++) {
            if (!igualesProfundo(a[i], b[i])) {
                return false;
            }
        }
        return true;
    }
    const clavesA = Object.keys(a);
    const clavesB = Object.keys(b);
    if (clavesA.length !== clavesB.length) {
        return false;
    }
    for (const clave of clavesA) {
        if (!Object.prototype.hasOwnProperty.call(b, clave)) {
            return false;
        }
        if (!igualesProfundo(a[clave], b[clave])) {
            return false;
        }
    }
    return true;
}

/**
 * Devuelve una copia profunda del valor con todas las claves de los objetos ordenadas alfabéticamente.
 *
 * @param {*} x - Valor o documento a ordenar.
 * @returns {*} Copia con claves ordenadas.
 */
export function ordenarClaves(x) {
    if (x === null || typeof x !== 'object') {
        return x;
    }
    if (Array.isArray(x)) {
        return x.map(item => ordenarClaves(item));
    }
    const clavesOrdenadas = Object.keys(x).sort();
    const resultado = {};
    for (const clave of clavesOrdenadas) {
        resultado[clave] = ordenarClaves(x[clave]);
    }
    return resultado;
}

/**
 * Comprueba si un valor es un identificador local válido (^[a-z][a-z0-9_]*$, longitud <= 64).
 * Rechaza cualquier valor que no sea cadena.
 *
 * @param {*} s - Valor a verificar.
 * @returns {boolean} Verdadero si es un identificador local válido.
 */
export function esIdLocal(s) {
    if (typeof s !== 'string') {
        return false;
    }
    if (s.length === 0 || s.length > 64) {
        return false;
    }
    return RE_ID_LOCAL.test(s);
}

/**
 * Resuelve una URL relativa frente a una URL base y devuelve la URL absoluta resultante como cadena.
 *
 * @param {string} url - URL relativa o absoluta.
 * @param {string|URL} base - URL base de referencia.
 * @returns {string} URL absoluta resuelta (href).
 */
export function ruta(url, base) {
    return new URL(url, base).href;
}
