// Ayudas al pasar el ratón (A10b-3, decisiones 143-144): pone el `title` (el cuadrito que sale al pasar el ratón) a todo lo que se puede pulsar.
// Los TEXTOS no están aquí: viven en un fichero de datos de cada pieza (`<pieza>/datos/ayudas.json`, declarado en `modulos.json`).
// Formato del fichero: { "formato": "deshero_ayudas", "version": 1, "por_accion": {clave: frase}, "por_prefijo": {inicio: frase}, "por_texto": {texto del botón: frase} }
//   · por_accion  → el valor de `data-accion` del botón;
//   · por_prefijo → el principio de un `data-accion` que lleva algo variable detrás (p. ej. «elegir-»);
//   · por_texto   → el texto que se ve en el botón, en minúsculas y sin símbolos de los extremos (para lo que no tiene `data-accion`);
//   · por_atributo → un atributo que el elemento lleva: «data-generar-expansion» (cualquier valor) o «data-campo=tipo» (ese valor exacto); gana el que lleva valor;
//   · por_rol / por_etiqueta → lo último que se prueba: el `role` del elemento (p. ej. «tab») o su etiqueta en minúsculas (p. ej. «summary»).
// La «acción» es el `data-accion` del botón o, en Base de datos, su `data-basedatos`.
// Nunca pisa un `title` que ya tenga el elemento. Sin dependencias: recorre el árbol a mano (funciona igual en el navegador y en las pruebas).

const ETIQUETAS_PULSABLES = new Set(['BUTTON', 'A', 'SUMMARY', 'SELECT', 'TEXTAREA', 'INPUT']);
const ROLES_PULSABLES = new Set(['button', 'tab', 'menuitem', 'checkbox', 'switch', 'link', 'radio']);
const TIPOS_INPUT_SIN_AYUDA = new Set(['hidden']);
const ATRIBUTOS_ACCION = ['data-accion', 'data-basedatos'];

/** Texto de un botón tal como se busca en `por_texto`: minúsculas, sin espacios dobles y sin símbolos al principio ni al final («‹ Volver» → «volver»). */
export function normalizarTexto(texto) {
    const limpio = String(texto ?? '')
        .normalize('NFC')
        .replace(/[​-‏⁠﻿]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase();
    return limpio.replace(/^[^\p{L}\p{N}]+/u, '').replace(/[^\p{L}\p{N}]+$/u, '');
}

/** Prepara el contenido de un fichero de ayudas para buscar rápido. Devuelve null si no vale. */
export function prepararTabla(datos) {
    if (!datos || typeof datos !== 'object' || Array.isArray(datos)) return null;
    const mapa = (objeto, clave = (k) => k) => {
        const salida = new Map();
        if (objeto && typeof objeto === 'object' && !Array.isArray(objeto)) {
            for (const [k, v] of Object.entries(objeto)) {
                if (typeof v === 'string' && v.trim()) salida.set(clave(k), v.trim());
            }
        }
        return salida;
    };
    const prefijos = [...mapa(datos.por_prefijo)].sort((a, b) => b[0].length - a[0].length); // el más largo primero
    return {
        porAccion: mapa(datos.por_accion),
        porTexto: mapa(datos.por_texto, normalizarTexto),
        porAtributo: [...mapa(datos.por_atributo)].map(([clave, frase]) => {
            const i = clave.indexOf('=');
            return i < 0 ? { nombre: clave, valor: null, frase } : { nombre: clave.slice(0, i), valor: clave.slice(i + 1), frase };
        }).sort((a, b) => (b.valor !== null) - (a.valor !== null)), // primero los que piden un valor concreto
        porRol: mapa(datos.por_rol, (k) => k.toLowerCase()),
        porEtiqueta: mapa(datos.por_etiqueta, (k) => k.toLowerCase()),
        prefijos
    };
}

export function esPulsable(nodo) {
    if (!nodo || typeof nodo.getAttribute !== 'function') return false;
    const etiqueta = String(nodo.tagName ?? '').toUpperCase();
    if (etiqueta === 'INPUT' && TIPOS_INPUT_SIN_AYUDA.has(String(nodo.getAttribute('type') ?? nodo.type ?? '').toLowerCase())) return false;
    if (etiqueta === 'A' && nodo.getAttribute('href') === null && nodo.getAttribute('role') === null) return false;
    if (ETIQUETAS_PULSABLES.has(etiqueta)) return true;
    return ROLES_PULSABLES.has(String(nodo.getAttribute('role') ?? '').toLowerCase());
}

/** La frase de ayuda que le toca a un elemento, o null. No mira si ya tiene `title`. */
export function buscarAyuda(nodo, tabla) {
    if (!tabla || !nodo) return null;
    const accion = ATRIBUTOS_ACCION.map((atributo) => nodo.getAttribute(atributo)).find(Boolean);
    if (accion) {
        const exacta = tabla.porAccion.get(accion);
        if (exacta) return exacta;
        for (const [inicio, frase] of tabla.prefijos) if (accion.startsWith(inicio)) return frase;
    }
    for (const { nombre, valor, frase } of tabla.porAtributo) {
        const actual = nodo.getAttribute(nombre);
        if (actual !== null && (valor === null || actual === valor)) return frase;
    }
    const visible = normalizarTexto(nodo.textContent);
    if (visible && tabla.porTexto.has(visible)) return tabla.porTexto.get(visible);
    const etiqueta = normalizarTexto(nodo.getAttribute('aria-label'));
    if (etiqueta && tabla.porTexto.has(etiqueta)) return tabla.porTexto.get(etiqueta);
    const rol = String(nodo.getAttribute('role') ?? '').toLowerCase();
    if (rol && tabla.porRol.has(rol)) return tabla.porRol.get(rol);
    const tag = String(nodo.tagName ?? '').toLowerCase();
    if (tag && tabla.porEtiqueta.has(tag)) return tabla.porEtiqueta.get(tag);
    return null;
}

function poner(nodo, tabla) {
    if (!esPulsable(nodo)) return 0;
    const actual = nodo.getAttribute('title');
    if (actual !== null && String(actual).trim() !== '') return 0;
    const frase = buscarAyuda(nodo, tabla);
    if (!frase) return 0;
    nodo.setAttribute('title', frase);
    return 1;
}

/** Recorre `raiz` y todo lo que cuelga de ella. Devuelve cuántas ayudas puso. `tabla` = lo que devuelve prepararTabla. */
export function aplicarAyudas(raiz, tabla) {
    if (!raiz || !tabla) return 0;
    let puestas = poner(raiz, tabla);
    for (const hijo of Array.from(raiz.children ?? [])) puestas += aplicarAyudas(hijo, tabla);
    return puestas;
}

/**
 * Pone las ayudas ahora y sigue poniéndolas en lo que se dibuje después (la pantalla se repinta muchas veces).
 * `opciones.MutationObserver`: para las pruebas. Devuelve { parar() }.
 */
export function vigilarAyudas(raiz, datos, opciones = {}) {
    const tabla = datos && datos.porAccion instanceof Map ? datos : prepararTabla(datos);
    if (!raiz || !tabla) return { parar() {}, aplicar: () => 0 };
    aplicarAyudas(raiz, tabla);
    const Observador = opciones.MutationObserver ?? globalThis.MutationObserver;
    if (typeof Observador !== 'function') return { parar() {}, aplicar: () => aplicarAyudas(raiz, tabla) };
    const observador = new Observador((cambios) => {
        for (const cambio of cambios) {
            for (const nuevo of Array.from(cambio.addedNodes ?? [])) {
                if (nuevo && typeof nuevo.getAttribute === 'function') aplicarAyudas(nuevo, tabla);
            }
            // Un botón cuyo texto se cambia en sitio (textContent) no «añade» el botón, sino su texto.
            const objetivo = cambio.target?.nodeType === 3 ? cambio.target.parentNode : cambio.target;
            if (objetivo && objetivo !== raiz && typeof objetivo.getAttribute === 'function') poner(objetivo, tabla);
        }
    });
    observador.observe(raiz, { childList: true, subtree: true, characterData: true });
    return {
        parar() { observador.disconnect(); },
        aplicar: () => aplicarAyudas(raiz, tabla)
    };
}
