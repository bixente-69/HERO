import { TEXTOS } from '../pantalla/textos.js';

// Mensajes amigables para los códigos de error estándar devueltos por la API de base de datos.
const MENSAJES_ERROR = {
  sin_servidor: TEXTOS.sinServidor,
  entrada_no_valida: 'Los datos de la figura no son válidos.',
  ya_existe: 'Ya existe una figura con ese identificador.',
  no_existe: 'La figura que intentas modificar no existe.',
  solo_lo_tuyo: TEXTOS.errorSoloTuyo,
  catalogo_solo_lectura: TEXTOS.errorCatalogoLectura,
  nada_que_deshacer: TEXTOS.nadaQueDeshacer,
  falta_confirmacion: 'Falta la confirmación de borrado.',
  tipo_no_permitido: 'Formato de imagen no permitido (solo PNG, JPG o WebP).',
  imagen_invalida: 'La imagen supera los límites de tamaño o dimensiones.',
  ocupado: 'El servidor está ocupado con otra tarea; espera unos segundos.',
  plazo: 'El servidor tardó demasiado en responder.',
  sin_edge: TEXTOS.errorSinNavegador,
  edge_fallo: TEXTOS.errorCrearPdf,
  html_grande: TEXTOS.errorPdfGrande,
  enlace_externo: TEXTOS.errorEnlaceExterno,
  html_con_script: TEXTOS.errorContenidoPdf,
  html_vacio: TEXTOS.errorPdfVacio,
  miniatura_tipo_no_permitido: TEXTOS.imagenNoValida,
  miniatura_corrupta: TEXTOS.imagenNoValida,
  miniatura_grande: TEXTOS.imagenGrande,
  sin_imagen_propia: 'Esta ficha ya está mostrando su imagen original.',
  error_api: TEXTOS.errorGeneral
};

const MENSAJES_IMAGEN = {
  cabecera_requerida: 'No se pudo completar el cambio desde aquí.',
  catalogo_desconocido: 'No se encontró esta colección de fichas.',
  catalogo_solo_lectura: TEXTOS.errorCatalogoLectura,
  id_no_valido: 'No se pudo reconocer esta ficha.',
  entrada_desconocida: 'No se encontró esta ficha.',
  tipo_no_valido: 'No se pudo saber si es el dibujo o la carta.',
  miniatura_tipo_no_permitido: TEXTOS.imagenNoValida,
  miniatura_corrupta: TEXTOS.imagenNoValida,
  miniatura_grande: TEXTOS.imagenGrande,
  sin_imagen_propia: 'Esta ficha ya está mostrando su imagen original.',
  nada_que_deshacer: TEXTOS.nadaQueDeshacer,
  ocupado: 'Se está guardando otro cambio ahora mismo; espera unos segundos.',
  plazo: 'Tardó demasiado en responder. Inténtalo de nuevo.',
  sin_servidor: TEXTOS.sinServidor,
  error_api: TEXTOS.errorGeneral,
  error_interno: TEXTOS.errorGeneral
};

// Error estructurado devuelto por las llamadas a la API de base de datos.
export class ErrorBaseDatos extends Error {
  constructor({ codigo = 'error_api', mensaje = 'No se pudo completar la operación.', estado = 0, errores = [] } = {}) {
    super(mensaje);
    this.name = 'ErrorBaseDatos';
    this.codigo = codigo;
    this.mensaje = mensaje;
    this.estado = estado;
    this.errores = Array.isArray(errores) ? errores : [];
  }
}

export function urlPdf(nombre, base = '') {
  return `${base}/api/basedatos/cartas/pdf/${encodeURIComponent(String(nombre ?? ''))}`;
}

// Crea el cliente HTTP para comunicarse con la API de base de datos en el servidor local.
export function crearCliente({ fetchFn = globalThis.fetch, base = '', tiempoMs = 30000 } = {}) {
  // Realiza una petición HTTP con control de tiempo, cabeceras y traducción de errores del servidor.
  async function pedir(ruta, init = {}, tolerarSinServidor = false) {
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    const temporizador = ctrl ? setTimeout(() => ctrl.abort(), tiempoMs) : null;

    try {
      const rutaNorm = ruta.startsWith('/') ? ruta : (ruta ? `/${ruta}` : '');
      const url = `${base}/api/basedatos${rutaNorm}`;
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
        const codigo = cuerpo?.error || cuerpo?.codigo || 'error_api';
        const mensaje = cuerpo?.mensaje || MENSAJES_ERROR[codigo] || TEXTOS.errorGeneral;
        throw new ErrorBaseDatos({
          codigo,
          mensaje,
          estado: respuesta.status,
          errores: cuerpo?.errores || []
        });
      }

      return cuerpo;
    } catch (error) {
      if (error instanceof ErrorBaseDatos && !(tolerarSinServidor && error.estado === 404)) {
        throw error;
      }
      if (tolerarSinServidor) {
        return {
          disponible: false,
          motivo: 'sin_servidor',
          mensaje: TEXTOS.sinServidor
        };
      }
      if (error instanceof ErrorBaseDatos) {
        throw error;
      }
      throw new ErrorBaseDatos({
        codigo: 'sin_servidor',
        mensaje: TEXTOS.sinServidor,
        estado: 0,
        errores: []
      });
    } finally {
      if (temporizador) {
        clearTimeout(temporizador);
      }
    }
  }

  // Realiza una petición POST enviando datos JSON y la cabecera x-deshero requerida.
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

  // El navegador sin ventana puede necesitar más tiempo que las operaciones normales.
  async function imprimirCartas({ html, nombre } = {}) {
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    const temporizador = ctrl ? setTimeout(() => ctrl.abort(), 80000) : null;
    try {
      const respuesta = await fetchFn(`${base}/api/basedatos/cartas/pdf`, {
        method: 'POST',
        headers: { 'x-deshero': '1', 'Content-Type': 'application/json' },
        body: JSON.stringify({ html, nombre }),
        signal: ctrl?.signal
      });
      const cuerpo = await respuesta.json();
      if (!respuesta.ok) {
        const codigo = cuerpo?.error || cuerpo?.codigo || 'error_api';
        throw new ErrorBaseDatos({ codigo, mensaje: MENSAJES_ERROR[codigo] || TEXTOS.errorGeneral, estado: respuesta.status });
      }
      return cuerpo;
    } catch (error) {
      if (error instanceof ErrorBaseDatos) throw error;
      const plazo = error?.name === 'AbortError';
      throw new ErrorBaseDatos({ codigo: plazo ? 'plazo' : 'sin_servidor', mensaje: plazo ? TEXTOS.errorPlazoPdf : TEXTOS.sinServidor });
    } finally {
      if (temporizador) clearTimeout(temporizador);
    }
  }

  async function guardarImagenCarta({ html, nombre, congelar } = {}) {
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    const temporizador = ctrl ? setTimeout(() => ctrl.abort(), 80000) : null;
    try {
      const respuesta = await fetchFn(`${base}/api/basedatos/cartas/imagen`, {
        method: 'POST',
        headers: { 'x-deshero': '1', 'Content-Type': 'application/json' },
        body: JSON.stringify({ html, nombre, congelar }),
        signal: ctrl?.signal
      });
      const cuerpo = await respuesta.json();
      if (!respuesta.ok) {
        const codigo = cuerpo?.error || cuerpo?.codigo || 'error_api';
        throw new ErrorBaseDatos({ codigo, mensaje: MENSAJES_ERROR[codigo] || TEXTOS.errorGeneral, estado: respuesta.status });
      }
      return cuerpo;
    } catch (error) {
      if (error instanceof ErrorBaseDatos) throw error;
      const plazo = error?.name === 'AbortError';
      throw new ErrorBaseDatos({ codigo: plazo ? 'plazo' : 'sin_servidor', mensaje: plazo ? TEXTOS.errorPlazoImagen : TEXTOS.sinServidor });
    } finally {
      if (temporizador) clearTimeout(temporizador);
    }
  }

  // Comprueba la disponibilidad del servidor de base de datos sin lanzar excepciones en caso de fallo.
  function estado() {
    return pedir('', {}, true);
  }

  // Obtiene el listado completo de catálogos y sus metadatos declarativos.
  function catalogos() {
    return pedir('');
  }

  // Lee solo los datos declarativos que la lista resumida del servidor no necesita reenviar.
  async function metaCatalogo(cat) {
    const respuesta = await fetchFn(`${base}/catalogos/catalogo_${encodeURIComponent(cat)}.json`);
    if (!respuesta?.ok) return null;
    const cuerpo = await respuesta.json();
    return cuerpo?._meta ?? null;
  }

  // Obtiene las entradas de un catálogo específico con opción de filtrar por la capa del usuario.
  function entradas(cat, { capa } = {}) {
    const query = capa ? `?capa=${encodeURIComponent(capa)}` : '';
    return pedir(`/${encodeURIComponent(cat)}${query}`);
  }

  // Valida una entrada contra el validador oficial del servidor sin guardarla en disco.
  function validar(cat, { entrada, modo = 'nueva' } = {}) {
    return post(`/${encodeURIComponent(cat)}/validar`, { entrada, modo });
  }

  // Valida y guarda atómicamente una entrada en la capa del usuario en el servidor local.
  function guardar(cat, { entrada, modo = 'nueva' } = {}) {
    return post(`/${encodeURIComponent(cat)}`, { entrada, modo });
  }

  // Restaura el catálogo a la versión previa existente antes de la última operación de escritura.
  function deshacer(cat) {
    return post(`/${encodeURIComponent(cat)}/deshacer`, {});
  }

  // Elimina una entrada de la capa de usuario requiriendo confirmación explícita del identificador.
  function borrar(cat, id) {
    return pedir(`/${encodeURIComponent(cat)}/${encodeURIComponent(id)}?confirmar=${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: {
        'x-deshero': '1'
      }
    });
  }

  // Sube una imagen cruda de miniatura para almacenarla y obtener su ruta referenciable.
  function subirMiniatura(cuerpo, tipoMime = 'image/png') {
    return pedir('/miniatura', {
      method: 'POST',
      headers: {
        'x-deshero': '1',
        'Content-Type': tipoMime
      },
      body: cuerpo
    });
  }

  // Traduce errores técnicos de las rutas de imágenes propias a frases de jugador.
  async function traducirErrorImagen(promesa) {
    try {
      return await promesa;
    } catch (error) {
      if (error instanceof ErrorBaseDatos) {
        const mensaje = MENSAJES_IMAGEN[error.codigo] || error.mensaje || TEXTOS.errorGeneral;
        throw new ErrorBaseDatos({
          codigo: error.codigo,
          mensaje,
          estado: error.estado,
          errores: error.errores
        });
      }
      throw error;
    }
  }

  // Sube una imagen propia (dibujo o carta) para una ficha concreta sin tocar los catálogos del juego.
  function subirImagen(cat, id, tipo, cuerpo, mime = 'image/png') {
    const tipoMime = mime || cuerpo?.type || 'image/png';
    return traducirErrorImagen(pedir(`/${encodeURIComponent(cat)}/${encodeURIComponent(id)}/imagen?tipo=${encodeURIComponent(tipo)}`, {
      method: 'POST',
      headers: {
        'x-deshero': '1',
        'Content-Type': tipoMime
      },
      body: cuerpo
    }));
  }

  // Quita la imagen propia de una ficha y vuelve a mostrar la original.
  function quitarImagen(cat, id, tipo) {
    return traducirErrorImagen(pedir(`/${encodeURIComponent(cat)}/${encodeURIComponent(id)}/imagen?tipo=${encodeURIComponent(tipo)}`, {
      method: 'DELETE',
      headers: {
        'x-deshero': '1'
      }
    }));
  }

  // Deshace el último cambio hecho sobre imágenes propias.
  function deshacerImagenes() {
    return traducirErrorImagen(post('/imagenes/deshacer', {}));
  }

  return {
    estado,
    catalogos,
    metaCatalogo,
    entradas,
    validar,
    guardar,
    deshacer,
    borrar,
    subirMiniatura,
    subirImagen,
    quitarImagen,
    deshacerImagenes,
    imprimirCartas,
    guardarImagenCarta,
    urlPdf: (nombre) => urlPdf(nombre, base),
    urlImagen: (nombre) => `${base}/api/basedatos/cartas/imagen/${encodeURIComponent(String(nombre ?? ''))}`
  };
}
