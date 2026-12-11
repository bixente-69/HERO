import { ErrorNucleo, CODIGOS } from './errores.js';
import { clonar } from './util.js';

function partesRuta(destino, sub) {
    const partes = [destino, sub]
        .filter((parte) => parte !== undefined && parte !== null)
        .flatMap((parte) => String(parte).split('/'))
        .map((parte) => parte.trim())
        .filter(Boolean);
    return {
        destino: partes[0] || 'inicio',
        sub: partes.length > 1 ? partes.slice(1).join('/') : null
    };
}

/** Lee y normaliza la ruta contenida en el hash de una ventana. */
export function leerHash(ventana) {
    const hash = String(ventana?.location?.hash ?? '').replace(/^#/, '');
    return partesRuta(hash, null);
}

/** Escribe una ruta normalizada en el hash de una ventana. */
export function fijarHash(ventana, destino, sub = null) {
    if (!ventana?.location) return;
    const ruta = partesRuta(destino, sub);
    const hash = `#${ruta.destino}${ruta.sub ? `/${ruta.sub}` : ''}`;
    if (ventana.location.hash !== hash) ventana.location.hash = hash;
}

function parametrosNormalizados(destino, parametros, subForzado) {
    const resultado = parametros && typeof parametros === 'object'
        ? clonar(parametros)
        : {};
    let sub = subForzado;
    if (sub === undefined) {
        sub = resultado.sub;
        if (sub === undefined && destino === 'jugar') sub = resultado.vista;
        if (sub === undefined && destino === 'juego') sub = resultado.id;
    }
    const ruta = partesRuta(destino, sub);
    delete resultado.sub;
    delete resultado.vista;
    delete resultado.id;
    if (ruta.sub !== null) {
        resultado.sub = ruta.sub;
        if (ruta.destino === 'jugar') resultado.vista = ruta.sub;
        if (ruta.destino === 'juego') resultado.id = ruta.sub;
    }
    return { destino: ruta.destino, parametros: resultado };
}

/** Navegación de áreas y pantallas del núcleo, sincronizada con el hash. */
export function crearNavegacion({ areas, pantallas = [], alCambiar, ventana = globalThis.window } = {}) {
    const areasDisponibles = [...(areas ?? [])];
    const pantallasDisponibles = [...pantallas];
    const disponibles = new Set([...areasDisponibles, ...pantallasDisponibles]);
    const oyentes = new Set();
    let estadoActual = null;

    // «Volver» (decisión 142): pila de pantallas por las que se ha pasado + manejadores de «un paso atrás» DENTRO de una pieza.
    const MAX_HISTORIAL = 30;
    const historial = [];
    const manejadoresVolver = [];
    let sinRegistro = false;

    // A8n3: mientras una pieza tenga una partida en curso, el «Atrás» del navegador NO la abandona.
    // La guardia vive aquí, donde se decide la ruta, y no solo en la pantalla: el navegador cambia el hash
    // al de la entrada anterior ANTES de avisar (hashchange) y la pantalla de la partida solo se repinta si
    // le toca montarse, así que la guardia en la vista dependía del orden de los eventos.
    const retenciones = new Set();

    function retenerAtras(fn) {
        if (typeof fn !== 'function') return () => {};
        retenciones.add(fn);
        return () => { retenciones.delete(fn); };
    }

    function hayQueRetener(destino, sub) {
        const enPartida = estadoActual?.area === 'jugar' && estadoActual.parametros?.sub === 'partida';
        if (!enPartida || (destino === 'jugar' && sub === 'partida')) return false;
        return [...retenciones].some((fn) => {
            try { return fn() === true; } catch { return false; }
        });
    }

    const claveDe = (estado) => `${estado.area}/${estado.parametros?.sub ?? ''}`;
    // La pantalla de la partida no se guarda: no se puede volver a ella sin una partida cargada.
    const registrable = (estado) => Boolean(estado) && !(estado.area === 'jugar' && String(estado.parametros?.sub ?? '').startsWith('partida'));

    function recordar(anterior, nuevo) {
        if (sinRegistro || !registrable(anterior) || claveDe(anterior) === claveDe(nuevo)) return;
        if (historial.at(-1)?.clave === claveDe(anterior)) return;
        historial.push({ clave: claveDe(anterior), area: anterior.area, sub: anterior.parametros?.sub ?? null });
        if (historial.length > MAX_HISTORIAL) historial.shift();
    }

    function registrarVolver(manejador) {
        if (typeof manejador !== 'function') return () => {};
        manejadoresVolver.push(manejador);
        return () => {
            const i = manejadoresVolver.indexOf(manejador);
            if (i >= 0) manejadoresVolver.splice(i, 1);
        };
    }

    function destinoDeVuelta() {
        const actual = estadoActual ? claveDe(estadoActual) : null;
        for (let i = historial.length - 1; i >= 0; i -= 1) {
            if (historial[i].clave !== actual && disponibles.has(historial[i].area)) return i;
        }
        return -1;
    }

    function puedeVolver() {
        return manejadoresVolver.length > 0 || destinoDeVuelta() >= 0;
    }

    /** Un paso atrás: primero lo que haya DENTRO de la pieza (el último manejador registrado que devuelva true), después la pantalla anterior. */
    function volver() {
        for (const manejador of [...manejadoresVolver].reverse()) {
            let manejado = false;
            try { manejado = manejador() === true; } catch { /* un manejador roto no impide volver */ }
            if (manejado) return true;
        }
        const i = destinoDeVuelta();
        if (i < 0) return false;
        const previo = historial[i];
        historial.length = i; // lo que quedaba por encima (iguales a la pantalla actual) ya no sirve
        sinRegistro = true;
        try { navegar(previo.area, previo.sub !== null ? { sub: previo.sub } : {}); } finally { sinRegistro = false; }
        return true;
    }

    function registrarArea(area) {
        if (typeof area === 'string' && area && !disponibles.has(area)) {
            areasDisponibles.push(area);
            disponibles.add(area);
        }
    }

    function comprobar(destino) {
        if (!disponibles.has(destino)) {
            throw new ErrorNucleo(
                CODIGOS.area_desconocida,
                `El área "${String(destino)}" no existe`,
                { area: destino }
            );
        }
    }

    function crearEstado(destino, parametros) {
        return {
            area: destino,
            parametros: clonar(parametros),
            esPantalla: pantallasDisponibles.includes(destino)
        };
    }

    function notificar() {
        const copia = clonar(estadoActual);
        alCambiar?.(clonar(copia));
        for (const oyente of Array.from(oyentes)) {
            if (oyentes.has(oyente)) oyente(clonar(copia));
        }
    }

    function navegar(destino, parametros, opciones) {
        const antes = sinRegistro;
        // `sinHistorial`: ir a una pantalla SIN apuntar la actual (lo usa «Volver» cuando no hay historia y sube a «juego»/«inicio»).
        if (opciones?.sinHistorial === true) sinRegistro = true;
        try { irA(destino, parametros); } finally { sinRegistro = antes; }
    }

    function irA(destino, parametros) {
        comprobar(destino);
        const normalizado = parametrosNormalizados(destino, parametros);
        if (normalizado.destino === 'jugar' && normalizado.parametros.sub === undefined) {
            Object.assign(normalizado.parametros, { sub: 'nueva', vista: 'nueva' });
        }
        comprobar(normalizado.destino);
        const nuevo = crearEstado(normalizado.destino, normalizado.parametros);
        recordar(estadoActual, nuevo);
        estadoActual = nuevo;
        fijarHash(ventana, normalizado.destino, normalizado.parametros.sub);
        notificar();
    }

    function sincronizarHash() {
        let { destino, sub } = leerHash(ventana);
        if (!disponibles.has(destino)) {
            destino = 'inicio';
            sub = null;
        } else if (destino === 'jugar' && sub !== 'nueva' && sub !== 'continuar' && sub !== 'partida'
            && !String(sub ?? '').startsWith('nueva/campana/') // A8g: «Partida nueva» en modo campaña
            && !String(sub ?? '').startsWith('nueva/mision/')) { // A9a: «Partida nueva» con una misión ya elegida (Guardar y jugar)
            sub = 'nueva';
        }
        comprobar(destino);
        const normalizado = parametrosNormalizados(destino, {}, sub);
        if (hayQueRetener(normalizado.destino, normalizado.parametros.sub)) {
            // Atrás desde la partida en curso: se queda en ella (la partida sigue en memoria).
            fijarHash(ventana, 'jugar', 'partida');
            return clonar(estadoActual);
        }
        const actualSub = estadoActual?.parametros?.sub ?? null;
        if (estadoActual?.area === normalizado.destino && actualSub === (normalizado.parametros.sub ?? null)) {
            fijarHash(ventana, normalizado.destino, normalizado.parametros.sub);
            return clonar(estadoActual);
        }
        const nuevo = crearEstado(normalizado.destino, normalizado.parametros);
        recordar(estadoActual, nuevo);
        estadoActual = nuevo;
        fijarHash(ventana, normalizado.destino, normalizado.parametros.sub);
        notificar();
        return clonar(estadoActual);
    }

    function fijarRuta(destino, sub = null) {
        comprobar(destino);
        if (destino === 'jugar' && sub === null) sub = 'nueva';
        const base = estadoActual?.area === destino ? estadoActual.parametros : {};
        const normalizado = parametrosNormalizados(destino, base, sub);
        estadoActual = crearEstado(normalizado.destino, normalizado.parametros);
        const ruta = `#${normalizado.destino}${normalizado.parametros.sub ? `/${normalizado.parametros.sub}` : ''}`;
        if (typeof ventana?.history?.replaceState === 'function') {
            ventana.history.replaceState(ventana.history.state ?? null, '', ruta);
        } else {
            fijarHash(ventana, normalizado.destino, normalizado.parametros.sub);
        }
        return clonar(estadoActual);
    }

    function consumirAviso() {
        if (!estadoActual?.parametros || !Object.prototype.hasOwnProperty.call(estadoActual.parametros, 'aviso')) return;
        delete estadoActual.parametros.aviso;
    }

    function escuchar(fn) {
        oyentes.add(fn);
        let activa = true;
        return () => {
            if (activa) {
                activa = false;
                oyentes.delete(fn);
            }
        };
    }

    const alCambiarHash = () => { sincronizarHash(); };
    ventana?.addEventListener?.('hashchange', alCambiarHash);

    return {
        areas: () => [...areasDisponibles],
        pantallas: () => [...pantallasDisponibles],
        actual: () => clonar(estadoActual),
        navegar,
        escuchar,
        sincronizarHash,
        fijarRuta,
        consumirAviso,
        registrarArea,
        volver,
        puedeVolver,
        registrarVolver,
        retenerAtras,
        cerrar() { ventana?.removeEventListener?.('hashchange', alCambiarHash); }
    };
}
