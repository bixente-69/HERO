import { ErrorNucleo } from './errores.js';
import { resolverModulo } from './manifiesto.js';

function causa(error) {
    return error?.message ?? String(error);
}

function crearError(codigo, mensaje, pieza, detalle) {
    const error = new ErrorNucleo(codigo, mensaje, detalle);
    error.pieza = pieza.id;
    return error;
}

function registro(error) {
    const resultado = { codigo: error.codigo, mensaje: error.message, pieza: error.pieza };
    if (error.detalle !== undefined) resultado.detalle = error.detalle;
    return resultado;
}

export async function cargarPiezas({ plan, manifiesto, baseUrl, importar, firmas = {}, crearApi, alError, modulos = new Map() }) {
    void manifiesto;
    const errores = [];
    const porId = new Map(plan.piezas.map(pieza => [pieza.id, pieza]));

    function anotar(pieza, error, notificar = true) {
        pieza.estado = 'fallida';
        pieza.error = registro(error);
        errores.push(pieza.error);
        if (notificar) {
            try { alError?.(pieza, error); } catch { /* El informador no bloquea la carga. */ }
        }
    }

    function urlDe(pieza) {
        const ruta = String(pieza.ruta).replace(/\/+$/, '');
        const entrada = String(pieza.punto_entrada ?? 'index.js').replace(/^\/+/, '');
        return new URL(`${ruta}/${entrada}`, baseUrl).href;
    }

    async function cargar(pieza) {
        let url;
        let exports;
        try {
            url = urlDe(pieza);
            exports = await importar(url);
        } catch (error) {
            const detalle = { url: url ?? (() => { try { return urlDe(pieza); } catch { return String(baseUrl); } })(), causa: causa(error) };
            anotar(pieza, crearError('pieza_no_carga',
                `No se pudo cargar la pieza «${pieza.id}»: ${detalle.causa}.`, pieza, detalle));
            return false;
        }

        for (const cumple of pieza.cumple) {
            const esperadas = firmas[`${cumple.contrato}@${cumple.version}`];
            if (!Array.isArray(esperadas)) continue;
            const faltan = esperadas.filter(nombre => exports?.[nombre] === undefined);
            if (faltan.length > 0) {
                anotar(pieza, crearError('contrato_incumplido',
                    `La pieza «${pieza.id}» incumple ${cumple.contrato}@${cumple.version}: faltan ${faltan.join(', ')}.`,
                    pieza, { contrato: cumple.contrato, version: cumple.version, faltan }));
                return false;
            }
        }

        if (typeof exports?.iniciar === 'function') {
            let api;
            try {
                api = crearApi(pieza);
                await exports.iniciar(api);
            } catch (error) {
                try { api?.soltar?.(); } catch { /* La limpieza tampoco bloquea. */ }
                anotar(pieza, crearError('pieza_no_inicia',
                    `La pieza «${pieza.id}» no pudo iniciarse: ${causa(error)}.`, pieza, { causa: causa(error) }));
                return false;
            }
        }
        modulos.set(pieza.id, exports);
        pieza.estado = 'cargada';
        delete pieza.error;
        return true;
    }

    async function retroceder(sustituto) {
        if (!sustituto.sustituye) return;
        const original = porId.get(sustituto.sustituye);
        if (!original || original.estado !== 'sustituida' || original.sustituidaPor !== sustituto.id) return;
        original.estado = 'pendiente';
        delete original.sustituidaPor;
        await cargar(original);
    }

    for (const id of plan.orden) {
        const pieza = porId.get(id);
        if (!pieza || pieza.estado !== 'pendiente') continue;
        const dependenciaFallida = pieza.depende_de.find(idDependencia => {
            const efectiva = resolverModulo(plan.piezas, idDependencia);
            return !efectiva || efectiva.estado === 'fallida';
        });
        if (dependenciaFallida !== undefined) {
            anotar(pieza, crearError('dependencia_fallida',
                `La pieza «${pieza.id}» no se carga porque falló su dependencia «${dependenciaFallida}».`,
                pieza, { dependencia: dependenciaFallida }), false);
            await retroceder(pieza);
            continue;
        }
        if (!await cargar(pieza)) await retroceder(pieza);
    }
    return { modulos, errores };
}
