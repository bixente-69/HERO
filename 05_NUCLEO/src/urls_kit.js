function segmento(valor) {
    return encodeURIComponent(String(valor ?? '').replace(/\.png$/i, ''));
}

export function marca(ruta) {
    return String(ruta ?? '').replaceAll('\\', '/').replace(/^\/+/, '');
}

export function miniatura(id) {
    return `/HERO/catalogos/miniaturas/${segmento(id)}.png`;
}

export function icono(nombre) {
    return `/HERO/generador/icons/${segmento(nombre)}.png`;
}

export const urlsKit = Object.freeze({ marca, miniatura, icono });
