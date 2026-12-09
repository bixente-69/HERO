import { ErrorNucleo, CODIGOS } from './errores.js';
import { clonar, esObjeto } from './util.js';

export function crearArchivos({ almacen, validar, formatos, migraciones, ahora, appNombre }) {
    const porColeccion = new Map(Object.entries(formatos).map(([formato, datos]) => [datos.coleccion, [formato, datos]]));

    function fallo(codigo, mensaje, detalle) { throw new ErrorNucleo(codigo, mensaje, detalle); }
    function comprobar(ref, documento, nombre) {
        let errores;
        try {
            errores = validar(ref, documento);
        } catch (causa) {
            if (causa instanceof ErrorNucleo) throw causa;
            fallo(CODIGOS.documento_invalido, `No se pudo validar el documento "${nombre}"`,
                { causa: String(causa?.message ?? causa) });
        }
        if (!Array.isArray(errores) || errores.length) fallo(CODIGOS.documento_invalido,
            `El documento "${nombre}" no cumple su esquema`, { errores });
    }
    function configuracion(formato) {
        const datos = formatos[formato];
        if (!datos) fallo(CODIGOS.formato_desconocido,
            `El formato "${String(formato)}" es desconocido`);
        return datos;
    }
    function migrar(documento, formato) {
        const datos = configuracion(formato);
        return migraciones.migrar(clonar(documento), formato, datos.version_actual);
    }

    async function exportar(coleccion, id) {
        const entrada = porColeccion.get(coleccion);
        if (!entrada) fallo(CODIGOS.coleccion_no_exportable,
            `La colección "${coleccion}" no se puede exportar`);
        const [formato, datos] = entrada;
        const documento = await almacen.cargar(coleccion, id);
        if (documento === null) fallo(CODIGOS.no_encontrado,
            `No existe "${id}" en la colección "${coleccion}"`);
        comprobar(datos.esquema, documento, id);
        let salida = documento;
        if (datos.archivo) {
            salida = { formato: datos.archivo, version: documento.version,
                exportado: ahora().slice(0, 10), app: appNombre, personaje: documento };
            comprobar(datos.esquema_archivo, salida, id);
        }
        return new Blob([JSON.stringify(salida, null, 2)], { type: 'application/json' });
    }

    async function leer(archivo) {
        let valor = archivo;
        try {
            if (valor && typeof valor.text === 'function') valor = await valor.text();
            if (typeof valor === 'string') valor = JSON.parse(valor);
            // Un JSON compuesto (incluidos los arrays) es legible. Que represente
            // uno de nuestros formatos se decide después, con su código de error
            // específico, en vez de confundir formato inválido con JSON ilegible.
            if (typeof valor !== 'object' || valor === null) {
                throw new TypeError('no es un objeto JSON');
            }
            return clonar(valor);
        } catch (causa) {
            fallo(CODIGOS.archivo_ilegible, 'El archivo no contiene un objeto JSON legible',
                { causa: String(causa?.message ?? causa) });
        }
    }

    async function importarDetallado(archivo) {
        const entrada = await leer(archivo);
        let formato = entrada?.formato;
        let documento = entrada;
        let datos = formatos[formato];
        let esArchivo = false;
        // El discriminador de un documento interno solamente es fiable junto a
        // su versión. Un objeto parcial como { formato: 'deshero_partida' } no
        // llega a migraciones: todavía no identifica un formato importable.
        if (datos && !Object.prototype.hasOwnProperty.call(entrada, 'version')) {
            fallo(CODIGOS.formato_desconocido,
                `El formato "${String(formato)}" es desconocido`);
        }
        if (!datos) {
            // No comparar un discriminador ausente con `config.archivo` ausente:
            // `undefined === undefined` hacía que {} se reconociera por accidente
            // como el primer formato que no usa sobre de archivo.
            const hallado = typeof formato === 'string'
                ? Object.entries(formatos).find(([, config]) =>
                    typeof config.archivo === 'string' && config.archivo === formato)
                : undefined;
            if (!hallado) configuracion(formato);
            [formato, datos] = hallado;
            esArchivo = true;
            if (!Number.isInteger(entrada.version) || entrada.version < 1 ||
                entrada.version > datos.version_actual) {
                fallo(CODIGOS.version_no_soportada,
                    `La versión ${String(entrada.version)} del formato "${formato}" no está soportada`);
            }
            if (!esObjeto(entrada.personaje) || entrada.version !== entrada.personaje.version) {
                fallo(CODIGOS.documento_invalido,
                    'La versión del archivo de personaje no coincide con la del personaje');
            }
            documento = entrada.personaje;
        }
        const resultado = migrar(documento, formato);
        if (esArchivo) {
            const sobre = { ...entrada, version: resultado.documento.version,
                personaje: resultado.documento };
            comprobar(datos.esquema_archivo, sobre, formato);
        } else {
            comprobar(datos.esquema, resultado.documento, formato);
        }
        return { coleccion: datos.coleccion, id: resultado.documento.id, formato,
            documento: clonar(resultado.documento), migrado: resultado.migrado,
            version_origen: resultado.version_origen, version_destino: resultado.version_destino };
    }

    async function importar(archivo) {
        return (await importarDetallado(archivo)).documento;
    }

    async function importarYGuardar(archivo, { sobrescribir = false } = {}) {
        const resultado = await importarDetallado(archivo);
        if (!sobrescribir && await almacen.cargar(resultado.coleccion, resultado.id) !== null) {
            fallo(CODIGOS.duplicado,
                `Ya existe "${resultado.id}" en la colección "${resultado.coleccion}"`);
        }
        await almacen.guardar(resultado.coleccion, resultado.id, resultado.documento);
        return { ...resultado, documento: clonar(resultado.documento) };
    }

    return { exportar, importar, importarDetallado, importarYGuardar, migrar };
}
