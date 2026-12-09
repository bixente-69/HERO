import { ErrorNucleo, CODIGOS } from './errores.js';
import { clonar, esObjeto } from './util.js';

export async function crearAjustes({ almacen, validar, esquema, defecto, avisar }) {
    let actuales = clonar(defecto);
    const oyentes = new Set();
    const esquemaInterfaz = clonar(esquema);
    esquemaInterfaz.properties ??= {};
    for (const [clave, valor] of Object.entries(defecto ?? {})) {
        if (esquemaInterfaz.properties[clave]) continue;
        const tipo = typeof valor;
        if (tipo === 'boolean' || tipo === 'string') {
            esquemaInterfaz.properties[clave] = { type: tipo };
        } else if (tipo === 'number' && Number.isInteger(valor)) {
            esquemaInterfaz.properties[clave] = { type: 'integer' };
        }
    }

    try {
        const guardados = await almacen.cargar('ajustes', 'principal');
        if (esObjeto(guardados)) {
            actuales = { ...actuales, ...clonar(guardados) };
        }
    } catch (error) {
        avisar?.(
            'ajustes_no_disponibles',
            'No se pudieron leer los ajustes guardados; se usarán los valores por defecto',
            { causa: String(error?.message ?? error) }
        );
    }

    function obtener() {
        return clonar(actuales);
    }

    async function fijar(clave, valor) {
        const siguientes = { ...actuales, [clave]: clonar(valor) };
        const errores = validar(esquema, siguientes);
        if (errores.length > 0) {
            throw new ErrorNucleo(
                CODIGOS.ajuste_invalido,
                `El ajuste "${String(clave)}" no es válido`,
                { clave, errores: clonar(errores) }
            );
        }

        await almacen.guardar('ajustes', 'principal', siguientes);
        actuales = clonar(siguientes);
        for (const oyente of Array.from(oyentes)) {
            if (oyentes.has(oyente)) {
                oyente(clonar(actuales));
            }
        }
        return obtener();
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

    return {
        obtener,
        fijar,
        escuchar,
        esquema: () => clonar(esquemaInterfaz)
    };
}
