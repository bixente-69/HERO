#!/usr/bin/env node
/**
 * Validador de JSON Schema (subconjunto de draft 2020-12)
 * Node 24 - Módulo ES, sin dependencias npm
 */

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

export class EsquemaNoSoportado extends Error {
    constructor(mensaje) {
        super(mensaje);
        this.name = "EsquemaNoSoportado";
    }
}

const PALABRAS_CLAVE_SOPORTADAS = new Set([
    // Aserciones y aplicadores
    "type",
    "enum",
    "const",
    "properties",
    "required",
    "additionalProperties",
    "patternProperties",
    "propertyNames",
    "minProperties",
    "maxProperties",
    "dependentRequired",
    "items",
    "prefixItems",
    "minItems",
    "maxItems",
    "uniqueItems",
    "minimum",
    "maximum",
    "exclusiveMinimum",
    "exclusiveMaximum",
    "minLength",
    "maxLength",
    "pattern",
    "oneOf",
    "anyOf",
    "allOf",
    "not",
    "if",
    "then",
    "else",
    "$ref",
    "$defs",
    // Anotaciones ignoradas
    "$schema",
    "$id",
    "$comment",
    "title",
    "description",
    "examples",
    "default",
    "deprecated",
    "format",
]);

const MAPA_NOMBRES_TIPOS = {
    null: "null",
    boolean: "booleano",
    integer: "entero",
    number: "número",
    string: "cadena",
    array: "array",
    object: "objeto",
};

function formatearPuntero(segmentos) {
    if (!segmentos || segmentos.length === 0) {
        return "/";
    }
    const escapados = segmentos.map(seg =>
        String(seg).replace(/~/g, "~0").replace(/\//g, "~1")
    );
    return "/" + escapados.join("/");
}

function esBooleano(val) {
    return typeof val === 'boolean';
}

function esEntero(val) {
    return typeof val === 'number' && Number.isInteger(val);
}

function esNumero(val) {
    return typeof val === 'number' && Number.isFinite(val);
}

function igualdadProfunda(a, b) {
    if (esBooleano(a) || esBooleano(b)) {
        return esBooleano(a) && esBooleano(b) && a === b;
    }
    if (esNumero(a) && esNumero(b)) {
        return a === b;
    }
    if (a === null || b === null) {
        return a === b;
    }
    if (typeof a !== typeof b) {
        return false;
    }
    if (typeof a === 'string') {
        return a === b;
    }
    if (Array.isArray(a) || Array.isArray(b)) {
        if (!Array.isArray(a) || !Array.isArray(b)) return false;
        if (a.length !== b.length) return false;
        for (let i = 0; i < a.length; i++) {
            if (!igualdadProfunda(a[i], b[i])) return false;
        }
        return true;
    }
    if (typeof a === 'object') {
        const keysA = Object.keys(a);
        const keysB = Object.keys(b);
        if (keysA.length !== keysB.length) return false;
        for (const k of keysA) {
            if (!Object.prototype.hasOwnProperty.call(b, k)) return false;
            if (!igualdadProfunda(a[k], b[k])) return false;
        }
        return true;
    }
    return a === b;
}

function longitudCadena(s) {
    return Array.from(s).length;
}

function nombreTipoInstancia(val) {
    if (val === null) return "null";
    if (esBooleano(val)) return "booleano";
    if (esEntero(val)) return "entero";
    if (esNumero(val)) return "número";
    if (typeof val === 'string') return "cadena";
    if (Array.isArray(val)) return "array";
    if (typeof val === 'object') return "objeto";
    return "desconocido";
}

function coincideTipo(val, tipoEsperado) {
    switch (tipoEsperado) {
        case "null":
            return val === null;
        case "boolean":
            return esBooleano(val);
        case "integer":
            return esEntero(val);
        case "number":
            return esNumero(val);
        case "string":
            return typeof val === 'string';
        case "array":
            return Array.isArray(val);
        case "object":
            return typeof val === 'object' && val !== null && !Array.isArray(val);
        default:
            throw new EsquemaNoSoportado(`Tipo no reconocido: '${tipoEsperado}'`);
    }
}

function verificarPalabrasClaveEsquema(esquema) {
    if (typeof esquema === 'boolean') {
        return;
    }
    if (typeof esquema !== 'object' || esquema === null || Array.isArray(esquema)) {
        throw new EsquemaNoSoportado(`Un esquema debe ser un objeto o booleano, se obtuvo: ${typeof esquema}`);
    }

    for (const k of Object.keys(esquema)) {
        if (!PALABRAS_CLAVE_SOPORTADAS.has(k)) {
            throw new EsquemaNoSoportado(`Palabra clave no soportada: '${k}'`);
        }
    }

    if ("$defs" in esquema) {
        const defs = esquema.$defs;
        if (typeof defs === 'object' && defs !== null && !Array.isArray(defs)) {
            for (const v of Object.values(defs)) {
                verificarPalabrasClaveEsquema(v);
            }
        } else {
            throw new EsquemaNoSoportado("$defs debe ser un objeto");
        }
    }

    if ("properties" in esquema) {
        const props = esquema.properties;
        if (typeof props === 'object' && props !== null && !Array.isArray(props)) {
            for (const v of Object.values(props)) {
                verificarPalabrasClaveEsquema(v);
            }
        } else {
            throw new EsquemaNoSoportado("properties debe ser un objeto");
        }
    }

    if ("patternProperties" in esquema) {
        const patProps = esquema.patternProperties;
        if (typeof patProps === 'object' && patProps !== null && !Array.isArray(patProps)) {
            for (const [pat, v] of Object.entries(patProps)) {
                try {
                    new RegExp(pat, 'u');
                } catch (e) {
                    throw new EsquemaNoSoportado(`Patrón no válido en patternProperties '${pat}': ${e.message}`);
                }
                verificarPalabrasClaveEsquema(v);
            }
        } else {
            throw new EsquemaNoSoportado("patternProperties debe ser un objeto");
        }
    }

    if ("additionalProperties" in esquema) {
        verificarPalabrasClaveEsquema(esquema.additionalProperties);
    }

    if ("propertyNames" in esquema) {
        verificarPalabrasClaveEsquema(esquema.propertyNames);
    }

    if ("items" in esquema) {
        verificarPalabrasClaveEsquema(esquema.items);
    }

    if ("prefixItems" in esquema) {
        const pitems = esquema.prefixItems;
        if (Array.isArray(pitems)) {
            for (const it of pitems) {
                verificarPalabrasClaveEsquema(it);
            }
        } else {
            throw new EsquemaNoSoportado("prefixItems debe ser una lista");
        }
    }

    for (const comb of ["allOf", "anyOf", "oneOf"]) {
        if (comb in esquema) {
            const combList = esquema[comb];
            if (Array.isArray(combList)) {
                for (const it of combList) {
                    verificarPalabrasClaveEsquema(it);
                }
            } else {
                throw new EsquemaNoSoportado(`${comb} debe ser una lista`);
            }
        }
    }

    for (const kw of ["not", "if", "then", "else"]) {
        if (kw in esquema) {
            verificarPalabrasClaveEsquema(esquema[kw]);
        }
    }

    if ("pattern" in esquema) {
        if (typeof esquema.pattern === 'string') {
            try {
                new RegExp(esquema.pattern, 'u');
            } catch (e) {
                throw new EsquemaNoSoportado(`Patrón no válido en pattern '${esquema.pattern}': ${e.message}`);
            }
        }
    }
}

function resolverPuntero(doc, fragmento) {
    if (fragmento === "" || fragmento === "#") {
        return doc;
    }
    if (fragmento.startsWith("#")) {
        fragmento = fragmento.slice(1);
    }
    if (fragmento === "" || fragmento === "/") {
        if (fragmento === "") return doc;
    }
    if (!fragmento.startsWith("/")) {
        throw new EsquemaNoSoportado(`Puntero JSON no válido: #${fragmento}`);
    }

    const tokens = fragmento.slice(1).split("/");
    let curr = doc;
    for (let tok of tokens) {
        try {
            tok = decodeURIComponent(tok);
        } catch (_) {}
        tok = tok.replace(/~1/g, "/").replace(/~0/g, "~");

        if (Array.isArray(curr)) {
            const idx = Number(tok);
            if (!Number.isInteger(idx) || String(idx) !== tok || idx < 0 || idx >= curr.length) {
                throw new EsquemaNoSoportado(`Índice fuera de rango o no válido '${tok}' en puntero JSON '${fragmento}'`);
            }
            curr = curr[idx];
        } else if (typeof curr === 'object' && curr !== null) {
            if (Object.prototype.hasOwnProperty.call(curr, tok)) {
                curr = curr[tok];
            } else {
                throw new EsquemaNoSoportado(`No se encontró la clave '${tok}' en el puntero JSON '${fragmento}'`);
            }
        } else {
            throw new EsquemaNoSoportado(`No se puede resolver '${tok}' en un valor no contenedor`);
        }
    }
    return curr;
}

class Validador {
    constructor(esquemaRaiz, cargarFichero = null) {
        verificarPalabrasClaveEsquema(esquemaRaiz);
        this.esquemaRaiz = esquemaRaiz;
        this.cargarFichero = cargarFichero;
        this.docCache = new Map();
        this.docCache.set("#", esquemaRaiz);
        this.refStack = new Set();
    }

    resolverRef(refStr, docActualId, docActual) {
        let filePart, fragment;
        if (refStr.includes("#")) {
            const parts = refStr.split("#");
            filePart = parts[0];
            fragment = "#" + parts.slice(1).join("#");
        } else {
            filePart = refStr;
            fragment = "#";
        }

        let targetDocId, targetDoc;
        if (filePart === "") {
            targetDocId = docActualId;
            targetDoc = docActual;
        } else {
            targetDocId = filePart;
            if (!this.docCache.has(targetDocId)) {
                if (typeof this.cargarFichero !== 'function') {
                    throw new EsquemaNoSoportado(`No se proporcionó cargador para resolver $ref externo: '${filePart}'`);
                }
                let contenido;
                try {
                    contenido = this.cargarFichero(filePart);
                } catch (e) {
                    throw new EsquemaNoSoportado(`Error al cargar fichero '${filePart}': ${e.message}`);
                }
                if (contenido === undefined || contenido === null) {
                    throw new EsquemaNoSoportado(`No se pudo cargar el fichero para $ref: '${filePart}'`);
                }
                if (typeof contenido === 'string') {
                    try {
                        contenido = JSON.parse(contenido);
                    } catch (e) {
                        throw new EsquemaNoSoportado(`JSON no válido en '${filePart}': ${e.message}`);
                    }
                }
                verificarPalabrasClaveEsquema(contenido);
                this.docCache.set(targetDocId, contenido);
            }
            targetDoc = this.docCache.get(targetDocId);
        }

        const subesquema = resolverPuntero(targetDoc, fragment);
        return { subesquema, targetDocId, targetDoc };
    }

    validarNodo(esquema, instancia, pathSegments, docId, docActual, errores) {
        if (esquema === true) {
            return;
        }
        if (esquema === false) {
            errores.push({
                ruta: formatearPuntero(pathSegments),
                palabra: "false",
                mensaje: "el subesquema booleano false no permite ningún valor"
            });
            return;
        }

        if (typeof esquema !== 'object' || esquema === null || Array.isArray(esquema)) {
            throw new EsquemaNoSoportado(`Tipo de esquema no válido: ${typeof esquema}`);
        }

        verificarPalabrasClaveEsquema(esquema);

        // 1. $ref (soporta propiedades hermanas según draft 2020-12)
        if ("$ref" in esquema) {
            const refStr = esquema.$ref;
            if (typeof refStr !== 'string') {
                throw new EsquemaNoSoportado("$ref debe ser una cadena");
            }
            const { subesquema, targetDocId, targetDoc } = this.resolverRef(refStr, docId, docActual);

            let fragment = "#";
            if (refStr.includes("#")) {
                fragment = "#" + refStr.split("#").slice(1).join("#");
            }
            const refKey = `${targetDocId}|${fragment}|${formatearPuntero(pathSegments)}`;
            if (this.refStack.has(refKey)) {
                throw new EsquemaNoSoportado(
                    `Ciclo infinito de $ref detectado sin avance: '${refStr}' en ruta '${formatearPuntero(pathSegments)}'`
                );
            }
            this.refStack.add(refKey);
            try {
                this.validarNodo(subesquema, instancia, pathSegments, targetDocId, targetDoc, errores);
            } finally {
                this.refStack.delete(refKey);
            }
        }

        // 2. type
        if ("type" in esquema) {
            const tipoProp = esquema.type;
            let valido = false;
            let esperadoStr = "";
            if (typeof tipoProp === 'string') {
                valido = coincideTipo(instancia, tipoProp);
                esperadoStr = MAPA_NOMBRES_TIPOS[tipoProp] || tipoProp;
            } else if (Array.isArray(tipoProp)) {
                valido = tipoProp.some(t => coincideTipo(instancia, t));
                esperadoStr = tipoProp.map(t => MAPA_NOMBRES_TIPOS[t] || t).join(" o ");
            } else {
                throw new EsquemaNoSoportado("type debe ser cadena o lista de cadenas");
            }

            if (!valido) {
                const obtStr = nombreTipoInstancia(instancia);
                errores.push({
                    ruta: formatearPuntero(pathSegments),
                    palabra: "type",
                    mensaje: `se esperaba ${esperadoStr} y llegó ${obtStr}`
                });
            }
        }

        // 3. const
        if ("const" in esquema) {
            if (!igualdadProfunda(instancia, esquema.const)) {
                errores.push({
                    ruta: formatearPuntero(pathSegments),
                    palabra: "const",
                    mensaje: "el valor no coincide con la constante esperada"
                });
            }
        }

        // 4. enum
        if ("enum" in esquema) {
            const enumList = esquema.enum;
            if (!Array.isArray(enumList)) {
                throw new EsquemaNoSoportado("enum debe ser una lista");
            }
            if (!enumList.some(it => igualdadProfunda(instancia, it))) {
                errores.push({
                    ruta: formatearPuntero(pathSegments),
                    palabra: "enum",
                    mensaje: "valor fuera de la lista permitida"
                });
            }
        }

        // 5. Números: minimum, maximum, exclusiveMinimum, exclusiveMaximum
        if (esNumero(instancia)) {
            if ("minimum" in esquema) {
                const minVal = esquema.minimum;
                if (instancia < minVal) {
                    errores.push({
                        ruta: formatearPuntero(pathSegments),
                        palabra: "minimum",
                        mensaje: `el valor ${instancia} es menor que el mínimo ${minVal}`
                    });
                }
            }
            if ("maximum" in esquema) {
                const maxVal = esquema.maximum;
                if (instancia > maxVal) {
                    errores.push({
                        ruta: formatearPuntero(pathSegments),
                        palabra: "maximum",
                        mensaje: `el valor ${instancia} es mayor que el máximo ${maxVal}`
                    });
                }
            }
            if ("exclusiveMinimum" in esquema) {
                const exMin = esquema.exclusiveMinimum;
                if (instancia <= exMin) {
                    errores.push({
                        ruta: formatearPuntero(pathSegments),
                        palabra: "exclusiveMinimum",
                        mensaje: `el valor ${instancia} es menor o igual que el mínimo exclusivo ${exMin}`
                    });
                }
            }
            if ("exclusiveMaximum" in esquema) {
                const exMax = esquema.exclusiveMaximum;
                if (instancia >= exMax) {
                    errores.push({
                        ruta: formatearPuntero(pathSegments),
                        palabra: "exclusiveMaximum",
                        mensaje: `el valor ${instancia} es mayor o igual que el máximo exclusivo ${exMax}`
                    });
                }
            }
        }

        // 6. Cadenas: minLength, maxLength, pattern
        if (typeof instancia === 'string') {
            const cLen = longitudCadena(instancia);
            if ("minLength" in esquema) {
                const minL = esquema.minLength;
                if (cLen < minL) {
                    errores.push({
                        ruta: formatearPuntero(pathSegments),
                        palabra: "minLength",
                        mensaje: `la longitud de la cadena es menor que ${minL}`
                    });
                }
            }
            if ("maxLength" in esquema) {
                const maxL = esquema.maxLength;
                if (cLen > maxL) {
                    errores.push({
                        ruta: formatearPuntero(pathSegments),
                        palabra: "maxLength",
                        mensaje: `la longitud de la cadena es mayor que ${maxL}`
                    });
                }
            }
            if ("pattern" in esquema) {
                const pat = esquema.pattern;
                let compiledRe;
                try {
                    compiledRe = new RegExp(pat, 'u');
                } catch (e) {
                    throw new EsquemaNoSoportado(`Expresión regular no válida '${pat}': ${e.message}`);
                }
                if (!compiledRe.test(instancia)) {
                    errores.push({
                        ruta: formatearPuntero(pathSegments),
                        palabra: "pattern",
                        mensaje: `no cumple el patrón ${pat}`
                    });
                }
            }
        }

        // 7. Arrays: minItems, maxItems, uniqueItems, prefixItems, items
        if (Array.isArray(instancia)) {
            const arrLen = instancia.length;
            if ("minItems" in esquema) {
                const minI = esquema.minItems;
                if (arrLen < minI) {
                    errores.push({
                        ruta: formatearPuntero(pathSegments),
                        palabra: "minItems",
                        mensaje: `el array tiene menos de ${minI} elementos`
                    });
                }
            }
            if ("maxItems" in esquema) {
                const maxI = esquema.maxItems;
                if (arrLen > maxI) {
                    errores.push({
                        ruta: formatearPuntero(pathSegments),
                        palabra: "maxItems",
                        mensaje: `el array tiene más de ${maxI} elementos`
                    });
                }
            }
            if (esquema.uniqueItems === true) {
                let tieneDuplicados = false;
                for (let i = 0; i < arrLen; i++) {
                    for (let j = i + 1; j < arrLen; j++) {
                        if (igualdadProfunda(instancia[i], instancia[j])) {
                            tieneDuplicados = true;
                            break;
                        }
                    }
                    if (tieneDuplicados) break;
                }
                if (tieneDuplicados) {
                    errores.push({
                        ruta: formatearPuntero(pathSegments),
                        palabra: "uniqueItems",
                        mensaje: "elementos duplicados en el array"
                    });
                }
            }

            let prefixCount = 0;
            if ("prefixItems" in esquema) {
                const prefixItems = esquema.prefixItems;
                if (!Array.isArray(prefixItems)) {
                    throw new EsquemaNoSoportado("prefixItems debe ser una lista");
                }
                prefixCount = prefixItems.length;
                const limit = Math.min(arrLen, prefixCount);
                for (let idx = 0; idx < limit; idx++) {
                    this.validarNodo(prefixItems[idx], instancia[idx], [...pathSegments, idx], docId, docActual, errores);
                }
            }

            if ("items" in esquema) {
                const itemsSchema = esquema.items;
                for (let idx = prefixCount; idx < arrLen; idx++) {
                    if (itemsSchema === false) {
                        errores.push({
                            ruta: formatearPuntero([...pathSegments, idx]),
                            palabra: "items",
                            mensaje: `elemento no permitido en el índice ${idx}`
                        });
                    } else {
                        this.validarNodo(itemsSchema, instancia[idx], [...pathSegments, idx], docId, docActual, errores);
                    }
                }
            }
        }

        // 8. Objetos: minProperties, maxProperties, required, dependentRequired,
        //             properties, patternProperties, additionalProperties, propertyNames
        if (typeof instancia === 'object' && instancia !== null && !Array.isArray(instancia)) {
            const keys = Object.keys(instancia);
            const objLen = keys.length;
            if ("minProperties" in esquema) {
                const minP = esquema.minProperties;
                if (objLen < minP) {
                    errores.push({
                        ruta: formatearPuntero(pathSegments),
                        palabra: "minProperties",
                        mensaje: `el objeto tiene menos de ${minP} propiedades`
                    });
                }
            }
            if ("maxProperties" in esquema) {
                const maxP = esquema.maxProperties;
                if (objLen > maxP) {
                    errores.push({
                        ruta: formatearPuntero(pathSegments),
                        palabra: "maxProperties",
                        mensaje: `el objeto tiene más de ${maxP} propiedades`
                    });
                }
            }

            if ("required" in esquema) {
                const reqList = esquema.required;
                if (!Array.isArray(reqList)) {
                    throw new EsquemaNoSoportado("required debe ser una lista");
                }
                for (const reqProp of reqList) {
                    if (!Object.prototype.hasOwnProperty.call(instancia, reqProp)) {
                        errores.push({
                            ruta: formatearPuntero(pathSegments),
                            palabra: "required",
                            mensaje: `falta la propiedad obligatoria "${reqProp}"`
                        });
                    }
                }
            }

            if ("dependentRequired" in esquema) {
                const depReq = esquema.dependentRequired;
                if (typeof depReq !== 'object' || depReq === null || Array.isArray(depReq)) {
                    throw new EsquemaNoSoportado("dependentRequired debe ser un objeto");
                }
                for (const [prop, reqDeps] of Object.entries(depReq)) {
                    if (Object.prototype.hasOwnProperty.call(instancia, prop)) {
                        if (!Array.isArray(reqDeps)) {
                            throw new EsquemaNoSoportado("el valor de dependentRequired debe ser una lista");
                        }
                        for (const dep of reqDeps) {
                            if (!Object.prototype.hasOwnProperty.call(instancia, dep)) {
                                errores.push({
                                    ruta: formatearPuntero(pathSegments),
                                    palabra: "dependentRequired",
                                    mensaje: `falta la propiedad obligatoria "${dep}" requerida por "${prop}"`
                                });
                            }
                        }
                    }
                }
            }

            const propSchemas = esquema.properties || {};
            if (typeof propSchemas !== 'object' || propSchemas === null || Array.isArray(propSchemas)) {
                throw new EsquemaNoSoportado("properties debe ser un objeto");
            }
            for (const [propName, propSub] of Object.entries(propSchemas)) {
                if (Object.prototype.hasOwnProperty.call(instancia, propName)) {
                    this.validarNodo(propSub, instancia[propName], [...pathSegments, propName], docId, docActual, errores);
                }
            }

            const patternPropSchemas = esquema.patternProperties || {};
            if (typeof patternPropSchemas !== 'object' || patternPropSchemas === null || Array.isArray(patternPropSchemas)) {
                throw new EsquemaNoSoportado("patternProperties debe ser un objeto");
            }

            const compiledPatterns = [];
            for (const [patStr, patSub] of Object.entries(patternPropSchemas)) {
                let cPat;
                try {
                    cPat = new RegExp(patStr, 'u');
                } catch (e) {
                    throw new EsquemaNoSoportado(`Patrón no válido en patternProperties '${patStr}': ${e.message}`);
                }
                compiledPatterns.push({ cPat, patSub });
            }

            for (const [k, val] of Object.entries(instancia)) {
                for (const { cPat, patSub } of compiledPatterns) {
                    if (cPat.test(k)) {
                        this.validarNodo(patSub, val, [...pathSegments, k], docId, docActual, errores);
                    }
                }
            }

            if ("additionalProperties" in esquema) {
                const addSchema = esquema.additionalProperties;
                for (const [k, val] of Object.entries(instancia)) {
                    if (Object.prototype.hasOwnProperty.call(propSchemas, k)) {
                        continue;
                    }
                    if (compiledPatterns.some(({ cPat }) => cPat.test(k))) {
                        continue;
                    }
                    if (addSchema === false) {
                        errores.push({
                            ruta: formatearPuntero([...pathSegments, k]),
                            palabra: "additionalProperties",
                            mensaje: `propiedad adicional no permitida "${k}"`
                        });
                    } else {
                        this.validarNodo(addSchema, val, [...pathSegments, k], docId, docActual, errores);
                    }
                }
            }

            if ("propertyNames" in esquema) {
                const pnSchema = esquema.propertyNames;
                for (const k of keys) {
                    if (pnSchema === false) {
                        errores.push({
                            ruta: formatearPuntero([...pathSegments, k]),
                            palabra: "propertyNames",
                            mensaje: `el nombre de propiedad "${k}" no es válido`
                        });
                    } else {
                        const subErrs = [];
                        this.validarNodo(pnSchema, k, [...pathSegments, k], docId, docActual, subErrs);
                        errores.push(...subErrs);
                    }
                }
            }
        }

        // 9. Aplicadores: allOf, anyOf, oneOf, not, if/then/else
        if ("allOf" in esquema) {
            const allList = esquema.allOf;
            if (!Array.isArray(allList)) {
                throw new EsquemaNoSoportado("allOf debe ser una lista");
            }
            for (const sub of allList) {
                this.validarNodo(sub, instancia, pathSegments, docId, docActual, errores);
            }
        }

        if ("anyOf" in esquema) {
            const anyList = esquema.anyOf;
            if (!Array.isArray(anyList)) {
                throw new EsquemaNoSoportado("anyOf debe ser una lista");
            }
            let anyValid = false;
            for (const sub of anyList) {
                const subErrs = [];
                this.validarNodo(sub, instancia, pathSegments, docId, docActual, subErrs);
                if (subErrs.length === 0) {
                    anyValid = true;
                    break;
                }
            }
            if (!anyValid) {
                errores.push({
                    ruta: formatearPuntero(pathSegments),
                    palabra: "anyOf",
                    mensaje: "el valor no coincide con ningún subesquema de anyOf"
                });
            }
        }

        if ("oneOf" in esquema) {
            const oneList = esquema.oneOf;
            if (!Array.isArray(oneList)) {
                throw new EsquemaNoSoportado("oneOf debe ser una lista");
            }
            let validCount = 0;
            for (const sub of oneList) {
                const subErrs = [];
                this.validarNodo(sub, instancia, pathSegments, docId, docActual, subErrs);
                if (subErrs.length === 0) {
                    validCount++;
                }
            }
            if (validCount !== 1) {
                errores.push({
                    ruta: formatearPuntero(pathSegments),
                    palabra: "oneOf",
                    mensaje: `el valor debe coincidir con exactamente un subesquema de oneOf (${validCount} coincidencias)`
                });
            }
        }

        if ("not" in esquema) {
            const subErrs = [];
            this.validarNodo(esquema.not, instancia, pathSegments, docId, docActual, subErrs);
            if (subErrs.length === 0) {
                errores.push({
                    ruta: formatearPuntero(pathSegments),
                    palabra: "not",
                    mensaje: "el valor coincide con el subesquema de not"
                });
            }
        }

        if ("if" in esquema) {
            const ifErrs = [];
            this.validarNodo(esquema.if, instancia, pathSegments, docId, docActual, ifErrs);
            if (ifErrs.length === 0) {
                if ("then" in esquema) {
                    this.validarNodo(esquema.then, instancia, pathSegments, docId, docActual, errores);
                }
            } else {
                if ("else" in esquema) {
                    this.validarNodo(esquema.else, instancia, pathSegments, docId, docActual, errores);
                }
            }
        }
    }

    validar(instancia) {
        const errores = [];
        this.refStack.clear();
        this.validarNodo(this.esquemaRaiz, instancia, [], "#", this.esquemaRaiz, errores);
        return errores;
    }
}

export function validar(esquema, instancia, options = {}) {
    let cargarFichero = null;
    if (typeof options === 'function') {
        cargarFichero = options;
    } else if (options && typeof options.cargarFichero === 'function') {
        cargarFichero = options.cargarFichero;
    }
    const validador = new Validador(esquema, cargarFichero);
    return validador.validar(instancia);
}

function main() {
    const args = process.argv.slice(2);
    let jsonOutput = false;
    const positional = [];
    for (const arg of args) {
        if (arg === '--json') {
            jsonOutput = true;
        } else if (arg.startsWith('-')) {
            process.stderr.write(`Opción desconocida: ${arg}\n`);
            process.exit(2);
        } else {
            positional.push(arg);
        }
    }

    if (positional.length !== 2) {
        process.stderr.write("Uso: node validar.mjs <esquema.json> <instancia.json> [--json]\n");
        process.exit(2);
    }

    const [esquemaPath, instanciaPath] = positional;

    let esquemaRaw;
    try {
        esquemaRaw = fs.readFileSync(esquemaPath, 'utf-8');
    } catch (e) {
        process.stderr.write(`Error al leer el fichero de esquema '${esquemaPath}': ${e.message}\n`);
        process.exit(2);
    }

    let esquema;
    try {
        esquema = JSON.parse(esquemaRaw);
    } catch (e) {
        process.stderr.write(`Error de sintaxis JSON en esquema '${esquemaPath}': ${e.message}\n`);
        process.exit(2);
    }

    let instanciaRaw;
    try {
        instanciaRaw = fs.readFileSync(instanciaPath, 'utf-8');
    } catch (e) {
        process.stderr.write(`Error al leer el fichero de instancia '${instanciaPath}': ${e.message}\n`);
        process.exit(2);
    }

    let instancia;
    try {
        instancia = JSON.parse(instanciaRaw);
    } catch (e) {
        process.stderr.write(`Error de sintaxis JSON en instancia '${instanciaPath}': ${e.message}\n`);
        process.exit(2);
    }

    const schemaDir = path.dirname(path.resolve(esquemaPath));

    function cargarFichero(nombre) {
        const targetPath = path.join(schemaDir, nombre);
        const content = fs.readFileSync(targetPath, 'utf-8');
        return JSON.parse(content);
    }

    let errores;
    try {
        errores = validar(esquema, instancia, { cargarFichero });
    } catch (e) {
        if (e instanceof EsquemaNoSoportado) {
            process.stderr.write(`Esquema no soportado: ${e.message}\n`);
            process.exit(2);
        }
        process.stderr.write(`Error al validar: ${e.message}\n`);
        process.exit(2);
    }

    if (errores && errores.length > 0) {
        if (jsonOutput) {
            console.log(JSON.stringify(errores));
        } else {
            for (const err of errores) {
                console.log(`${err.ruta}: ${err.mensaje}`);
            }
        }
        process.exit(1);
    } else {
        if (jsonOutput) {
            console.log("[]");
        }
        process.exit(0);
    }
}

// Ejecutar main si se invoca directamente desde línea de órdenes
if (process.argv[1]) {
    try {
        const thisFile = path.resolve(fileURLToPath(import.meta.url)).toLowerCase();
        const runFile = path.resolve(process.argv[1]).toLowerCase();
        if (thisFile === runFile) {
            main();
        }
    } catch (_) {}
}
