const ESTADOS = new Set(['listo', 'provisional', 'pendiente']);

function nombreValido(nombre) {
    return typeof nombre === 'string'
        && nombre.length > 0
        && !nombre.includes('__proto__')
        && !nombre.includes('constructor');
}

export function crearGraficos({ leer, base } = {}) {
    const baseGraficos = new URL(base ?? new URL('../graficos/', import.meta.url));
    const leerJson = typeof leer === 'function'
        ? leer
        : async (url) => {
            const respuesta = await fetch(url);
            if (!respuesta.ok) {
                throw new Error(`HTTP ${respuesta.status} al leer ${url}`);
            }
            return respuesta.json();
        };

    let carga = null;
    let entradas = null;

    function cargar() {
        if (carga) return carga;

        carga = Promise.resolve()
            .then(() => leerJson(new URL('graficos.json', baseGraficos).href))
            .then((manifiesto) => {
                if (!manifiesto || manifiesto.formato !== 'deshero_graficos'
                    || !manifiesto.grupos || typeof manifiesto.grupos !== 'object') {
                    return;
                }

                const recogidas = Object.create(null);
                for (const grupo of Object.values(manifiesto.grupos)) {
                    if (!grupo || typeof grupo !== 'object'
                        || typeof grupo.carpeta !== 'string'
                        || !grupo.entradas || typeof grupo.entradas !== 'object') {
                        continue;
                    }
                    for (const nombre of Object.keys(grupo.entradas)) {
                        if (!nombreValido(nombre)) continue;
                        const entrada = grupo.entradas[nombre];
                        if (!entrada || typeof entrada !== 'object') continue;
                        recogidas[nombre] = { carpeta: grupo.carpeta, entrada };
                    }
                }
                entradas = recogidas;
            })
            .catch(() => {
                entradas = null;
            });

        return carga;
    }

    function estado(nombre) {
        if (!nombreValido(nombre) || !entradas
            || !Object.prototype.hasOwnProperty.call(entradas, nombre)) {
            return null;
        }
        const valor = entradas[nombre].entrada.estado;
        return ESTADOS.has(valor) ? valor : null;
    }

    function grafico(nombre) {
        try {
            const valorEstado = estado(nombre);
            if (valorEstado !== 'listo' && valorEstado !== 'provisional') return null;
            const { carpeta, entrada } = entradas[nombre];
            if (typeof entrada.archivo !== 'string' || entrada.archivo.length === 0) return null;
            const carpetaUrl = new URL(`${carpeta.replace(/\/+$/, '')}/`, baseGraficos);
            return new URL(entrada.archivo, carpetaUrl).href;
        } catch {
            return null;
        }
    }

    function nombres() {
        return entradas ? Object.keys(entradas).sort() : [];
    }

    return { cargar, grafico, estado, nombres };
}
