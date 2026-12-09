import { ErrorNucleo } from './errores.js';
import { clonar } from './util.js';

export function crearPartida({ almacen, bus, validar, ajustes, proveedor, ahora, nuevoId, dev = false, avisar = () => {} }) {
    let actual = null;
    let paqueteActual = null;
    const personajesActuales = new Map();
    let cola = Promise.resolve();

    const error = (codigo, mensaje, detalle) => new ErrorNucleo(codigo, mensaje, detalle);
    const comprobar = (ref, documento, codigo, mensaje) => {
        const errores = validar(ref, documento);
        if (errores.length) throw error(codigo, mensaje, { errores });
    };
    const obtenerMotor = () => {
        const motor = proveedor('motor', 1);
        if (!motor) throw error('sin_motor', 'No hay un motor de juego disponible.');
        return motor;
    };
    const falloMotor = (causa) => {
        const texto = causa instanceof Error ? causa.message : String(causa);
        const fallo = error('motor_fallo', `El motor de juego ha fallado: ${texto}`, { causa: texto });
        try { bus.emitir('error_de_pieza', { pieza: 'motor', mensaje: fallo.message, detalle: texto }); }
        catch (errorBus) { avisar('motor_fallo', fallo.message, { causa: texto, error_bus: String(errorBus?.message ?? errorBus) }); }
        return fallo;
    };

    async function nueva(paquete, personajes, { semilla } = {}) {
        comprobar('paquete_mision.schema.json', paquete, 'paquete_invalido', `El paquete ${paquete?.id ?? '(sin id)'} no es válido.`);
        for (const personaje of personajes) {
            comprobar('personaje.schema.json', personaje, 'personaje_invalido', `El personaje ${personaje?.id ?? '(sin id)'} no es válido.`);
        }
        const motor = obtenerMotor();
        const id = nuevoId();
        const ids = personajes.map(personaje => personaje.id);
        let estado;
        let creada;
        try {
            const datos = { paquete: clonar(paquete), personajes: clonar(personajes), ajustes: clonar(ajustes.obtener()) };
            if (semilla !== undefined) datos.semilla = semilla;
            estado = await motor.nuevaPartida(datos);
            creada = await motor.crearPartida(estado, { id, paquete_id: paquete.id, personajes: ids });
        } catch (causa) {
            throw falloMotor(causa);
        }
        const instanteCreacion = creada.creada ?? ahora();
        const partida = {
            ...clonar(creada), formato: 'deshero_partida', version: 1, id,
            paquete_id: paquete.id, personajes: clonar(ids), creada: instanteCreacion, modificada: ahora()
        };
        await almacen.guardar('partidas', id, partida);
        await almacen.guardar('paquetes', paquete.id, paquete);
        actual = clonar(partida);
        paqueteActual = clonar(paquete);
        personajesActuales.clear();
        for (const personaje of personajes) personajesActuales.set(personaje.id, clonar(personaje));
        bus.emitir('partida_guardada', partida);
        bus.emitir('estado_cambiado', partida.estado);
        return clonar(partida.estado);
    }

    async function ejecutarSolicitud(accion) {
        if (!actual) throw error('sin_partida', 'No hay ninguna partida abierta.');
        if (dev) comprobar('accion.schema.json', accion, 'accion_invalida', `La acción ${accion?.tipo ?? '(sin tipo)'} no es válida.`);
        const motor = obtenerMotor();
        let resultado;
        try { resultado = await motor.aplicarEnPartida(clonar(actual), clonar(accion)); }
        catch (causa) { throw falloMotor(causa); }
        const nuevaPartida = clonar(resultado.partida);
        const eventos = clonar(resultado.eventos);
        nuevaPartida.modificada = ahora();
        await almacen.guardar('partidas', actual.id, nuevaPartida);
        actual = nuevaPartida;
        bus.emitir('partida_guardada', nuevaPartida);
        bus.emitir('eventos_emitidos', eventos);
        bus.emitir('estado_cambiado', nuevaPartida.estado);
        return clonar(eventos);
    }

    function solicitar(accion) {
        const solicitud = cola.then(() => ejecutarSolicitud(accion));
        cola = solicitud.catch(() => undefined);
        return solicitud;
    }

    async function abrir(id) {
        const partida = await almacen.cargar('partidas', id);
        if (!partida) throw error('no_encontrado', `No se encontró la partida ${id}.`, { id });
        const paquete = await almacen.cargar('paquetes', partida.paquete_id);
        if (!paquete) throw error('paquete_no_encontrado', `No se encontró el paquete ${partida.paquete_id} de la partida ${id}.`, { id: partida.paquete_id });
        const cargados = await Promise.all(partida.personajes.map(personajeId => almacen.cargar('personajes', personajeId)));
        actual = clonar(partida);
        paqueteActual = clonar(paquete);
        personajesActuales.clear();
        cargados.filter(Boolean).forEach(personaje => personajesActuales.set(personaje.id, clonar(personaje)));
        bus.emitir('estado_cambiado', actual.estado);
        return clonar(actual.estado);
    }

    return {
        nueva, solicitar, abrir,
        actual: () => clonar(actual),
        estado: () => clonar(actual?.estado ?? null),
        paquete: () => clonar(paqueteActual),
        personaje: id => clonar(personajesActuales.get(id) ?? null),
        fijarPaquete(paquete) { paqueteActual = clonar(paquete); },
        fijarPersonaje(personaje) {
            if (actual?.personajes.includes(personaje.id)) personajesActuales.set(personaje.id, clonar(personaje));
        },
        cerrar() { actual = null; paqueteActual = null; personajesActuales.clear(); }
    };
}
