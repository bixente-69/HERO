const MENSAJE_SIN_SERVIDOR =
  'Generar solo funciona en el ordenador donde abres DesHero con el doble clic. ' +
  'Aquí puedes jugar las misiones que ya tengas.';

// Error estructurado devuelto por las llamadas a la API de generación.
export class ErrorGenerar extends Error {
  constructor({ codigo = 'error_api', mensaje = 'No se pudo completar la operación.', campo, estado } = {}) {
    super(mensaje);
    this.name = 'ErrorGenerar';
    this.codigo = codigo;
    this.mensaje = mensaje;
    this.campo = campo;
    this.estado = estado;
  }
}

// Crea el cliente HTTP para comunicarse con la API de generación en el servidor local.
export function crearCliente({ fetchFn = globalThis.fetch, base = '', tiempoMs = 120000 } = {}) {
  // Realiza una petición HTTP con límite de tiempo y control de errores del servidor.
  async function pedir(ruta, init = {}, tolerarSinServidor = false) {
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    const temporizador = ctrl ? setTimeout(() => ctrl.abort(), tiempoMs) : null;

    try {
      const url = `${base}/api/generar/${ruta}`;
      const opciones = {
        ...init,
        signal: ctrl?.signal
      };
      const respuesta = await fetchFn(url, opciones);
      const tipo = respuesta.headers?.get?.('content-type') || '';

      if (!tipo.toLowerCase().includes('application/json')) {
        throw new Error('respuesta_no_json');
      }

      const cuerpo = await respuesta.json();
      if (!respuesta.ok) {
        throw new ErrorGenerar({
          codigo: cuerpo?.error,
          mensaje: cuerpo?.mensaje,
          campo: cuerpo?.campo,
          estado: respuesta.status
        });
      }

      return cuerpo;
    } catch (error) {
      if (error instanceof ErrorGenerar && !(tolerarSinServidor && error.estado === 404)) {
        throw error;
      }
      if (tolerarSinServidor) {
        return {
          disponible: false,
          motivo: 'sin_servidor',
          mensaje: MENSAJE_SIN_SERVIDOR
        };
      }
      if (error instanceof ErrorGenerar) {
        throw error;
      }
      throw new ErrorGenerar({
        codigo: 'sin_servidor',
        mensaje: MENSAJE_SIN_SERVIDOR,
        estado: 0
      });
    } finally {
      if (temporizador) {
        clearTimeout(temporizador);
      }
    }
  }

  // Envía una petición POST con formato JSON y la cabecera x-deshero requerida.
  function post(ruta, cuerpo) {
    return pedir(ruta, {
      method: 'POST',
      headers: {
        'x-deshero': '1',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(cuerpo)
    });
  }

  // Consulta el estado de la API tolerando entornos sin servidor local.
  function estado() {
    return pedir('estado', {}, true);
  }

  // Obtiene el catálogo de opciones vivas para la generación de misiones.
  function opciones() {
    return pedir('opciones');
  }

  // Solicita la generación de una misión con los parámetros indicados.
  function generar(peticion) {
    return post('mision', peticion);
  }

  // Guarda en disco la misión generada a partir del ticket temporal.
  function guardar({ ticket, nombre_corto } = {}) {
    const cuerpo = {
      ticket,
      ...(nombre_corto ? { nombre_corto } : {})
    };
    return post('guardar', cuerpo);
  }

  // Valida que el identificador sea una cadena de 16 caracteres hexadecimales.
  function validarIdHex16(id) {
    if (typeof id !== 'string' || !/^[0-9a-fA-F]{16}$/.test(id)) {
      throw new ErrorGenerar({
        codigo: 'trabajo_desconocido',
        mensaje: 'El identificador de trabajo debe ser de 16 caracteres hexadecimales.',
        campo: 'id',
        estado: 404
      });
    }
  }

  // Solicita al servidor el inicio de la generación de una campaña en segundo plano.
  async function campana(peticion) {
    return post('campana', peticion);
  }

  // Consulta el estado, progreso y resultado de un trabajo en segundo plano.
  async function trabajo(id) {
    validarIdHex16(id);
    return pedir(`trabajo/${id}`);
  }

  // Cancela un trabajo en segundo plano en ejecución en el servidor local.
  async function cancelar(id) {
    validarIdHex16(id);
    return post(`trabajo/${id}/cancelar`, {});
  }

  // Guarda en disco la campaña generada a partir de su ticket temporal.
  async function guardarCampana({ ticket, nombre_corto } = {}) {
    const cuerpo = {
      ticket,
      ...(nombre_corto ? { nombre_corto } : {})
    };
    return post('campana/guardar', cuerpo);
  }

  return {
    estado,
    opciones,
    generar,
    guardar,
    campana,
    trabajo,
    cancelar,
    guardarCampana
  };
}
