import { ErrorNucleo, CODIGOS } from './errores.js';
import { clonar } from './util.js';

export function crearBus({ mensajes, validar, dev = false }) {
    const nombres = Object.keys(mensajes);
    const suscripciones = new Map(nombres.map(nombre => [nombre, []]));

    function exigirNombre(nombre) {
        if (!Object.prototype.hasOwnProperty.call(mensajes, nombre)) {
            throw new ErrorNucleo(
                CODIGOS.mensaje_desconocido,
                `El mensaje «${String(nombre)}» no está registrado.`
            );
        }
    }

    function escuchar(nombre, fn, etiqueta) {
        exigirNombre(nombre);
        const registro = { fn, etiqueta, activo: true };
        suscripciones.get(nombre).push(registro);

        return function desuscribir() {
            registro.activo = false;
        };
    }

    function emitir(nombre, payload) {
        exigirNombre(nombre);

        if (dev) {
            const errores = validar(mensajes[nombre], payload);
            if (errores.length > 0) {
                throw new ErrorNucleo(
                    CODIGOS.payload_invalido,
                    `El contenido del mensaje «${nombre}» no es válido.`,
                    { mensaje: nombre, errores }
                );
            }
        }

        const turno = [...suscripciones.get(nombre)];
        let entregados = 0;
        for (const registro of turno) {
            if (!registro.activo) {
                continue;
            }
            entregados += 1;
            try {
                registro.fn(clonar(payload));
            } catch (error) {
                if (nombre === 'error_de_pieza') {
                    console.error(error);
                } else {
                    emitir('error_de_pieza', {
                        pieza: registro.etiqueta || 'desconocida',
                        mensaje: String(error.message),
                        detalle: nombre
                    });
                }
            }
        }
        return entregados;
    }

    function oyentes(nombre) {
        exigirNombre(nombre);
        return suscripciones.get(nombre).filter(registro => registro.activo).length;
    }

    function paraPieza(idPieza) {
        const bajas = new Set();
        return {
            emitir,
            escuchar(nombre, fn) {
                let bajaBase;
                const baja = () => {
                    bajaBase();
                    bajas.delete(baja);
                };
                bajaBase = escuchar(nombre, fn, idPieza);
                bajas.add(baja);
                return baja;
            },
            soltarTodo() {
                for (const baja of [...bajas]) {
                    baja();
                }
            }
        };
    }

    return {
        nombres: () => [...nombres].sort(),
        emitir,
        escuchar,
        oyentes,
        paraPieza
    };
}
