import { ErrorNucleo, CODIGOS } from './errores.js';
import { clonar } from './util.js';

export function crearMigraciones() {
    const tabla = new Map();

    function registrar(formato, desdeVersion, fn) {
        if (!tabla.has(formato)) tabla.set(formato, new Map());
        tabla.get(formato).set(desdeVersion, fn);
    }

    function migrar(documento, formato, versionActual) {
        const origen = documento?.version;
        if (!Number.isInteger(origen) || origen < 1 || !Number.isInteger(versionActual) ||
            versionActual < 1 || origen > versionActual) {
            throw new ErrorNucleo(CODIGOS.version_no_soportada,
                `La versión ${String(origen)} del formato "${formato}" no está soportada`);
        }

        let resultado = clonar(documento);
        for (let version = origen; version < versionActual; version += 1) {
            const paso = tabla.get(formato)?.get(version);
            if (typeof paso !== 'function') {
                throw new ErrorNucleo(CODIGOS.version_no_soportada,
                    `Falta la migración de "${formato}" de la versión ${version} a la ${version + 1}`);
            }
            try {
                resultado = paso(clonar(resultado));
            } catch (causa) {
                if (causa instanceof ErrorNucleo) throw causa;
                throw new ErrorNucleo(CODIGOS.version_no_soportada,
                    `Falló la migración de "${formato}" de la versión ${version} a la ${version + 1}`,
                    { causa: String(causa?.message ?? causa) });
            }
            if (!resultado || resultado.version !== version + 1) {
                throw new ErrorNucleo(CODIGOS.version_no_soportada,
                    `La migración de "${formato}" debe producir la versión ${version + 1}`);
            }
            resultado = clonar(resultado);
        }
        return { documento: resultado, migrado: origen !== versionActual,
            version_origen: origen, version_destino: versionActual };
    }

    function pasos(formato) {
        return Array.from(tabla.get(formato)?.keys() ?? []).sort((a, b) => a - b);
    }

    return { registrar, migrar, pasos };
}
