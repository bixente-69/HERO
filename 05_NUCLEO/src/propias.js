/**
 * Fachada del almacén de campañas propias para el cliente web (A9b1 §3c, A9b2 §3).
 * Módulo ES puro, sin dependencias externas; nunca lanza por caída de servidor o red en disponible/indice.
 */

const PATRON_ID = /^[a-z0-9_]{1,120}$/u;
const PATRON_RUTA = /^propias\/([a-z0-9_]{1,120})\/(campana\.json|mision_\d\d\.json)$/u;

const MENSAJE_SIN_SERVIDOR =
  'Generar solo funciona en el ordenador donde abres DesHero con el doble clic. ' +
  'Aquí puedes jugar las misiones que ya tengas.';

/**
 * Error estructurado devuelto por las operaciones del almacén de campañas propias y redacción.
 */
export class ErrorGenerar extends Error {
  constructor({ codigo = 'error_api', mensaje = 'No se pudo completar la operación.', campo, estado, problemas } = {}) {
    super(mensaje);
    this.name = 'ErrorGenerar';
    this.codigo = codigo;
    this.mensaje = mensaje;
    this.campo = campo;
    this.estado = estado;
    if (problemas) {
      this.problemas = problemas;
    }
  }
}

/**
 * Crea la fachada de acceso a campañas propias del usuario y redacción de textos.
 * @param {object} [opciones] - Opciones de configuración.
 * @param {Function} [opciones.fetchFn=globalThis.fetch] - Función de petición HTTP.
 * @param {string} [opciones.base=''] - Ruta o URL base del servidor.
 * @returns {object} Instancia con métodos de campañas propias y redacción.
 */
export function crearPropias({ fetchFn = globalThis.fetch, base = '' } = {}) {
  const baseLimpia = String(base ?? '').replace(/\/+$/, '');
  const baseApi = baseLimpia.endsWith('/api/propias')
    ? baseLimpia
    : (baseLimpia ? `${baseLimpia}/api/propias` : '/api/propias');

  /**
   * Construye la URL completa hacia la API de campañas propias.
   */
  function url(relativa = '') {
    if (!relativa) return baseApi;
    const ruta = relativa.startsWith('/') ? relativa : `/${relativa}`;
    return `${baseApi}${ruta}`;
  }

  /**
   * Comprueba si el servidor local de campañas propias está disponible.
   * Sin servidor (404, HTML, fallo de red) devuelve false sin lanzar excepciones.
   * @returns {Promise<boolean>}
   */
  async function disponible() {
    if (typeof fetchFn !== 'function') return false;
    try {
      const resp = await fetchFn(url(), {
        method: 'GET',
        headers: { 'X-DesHero': '1' },
      });
      if (!resp || !resp.ok) return false;
      const tipo = String(resp.headers?.get?.('content-type') ?? '');
      if (tipo && !tipo.includes('application/json')) return false;
      const datos = await resp.json();
      return Boolean(datos?.disponible);
    } catch {
      return false;
    }
  }

  /**
   * Obtiene la lista de campañas propias disponibles en el servidor local.
   * Sin servidor devuelve un array vacío sin lanzar excepciones.
   * @returns {Promise<Array<object>>}
   */
  async function indice() {
    if (typeof fetchFn !== 'function') return [];
    try {
      const resp = await fetchFn(url(), {
        method: 'GET',
        headers: { 'X-DesHero': '1' },
      });
      if (!resp || !resp.ok) return [];
      const tipo = String(resp.headers?.get?.('content-type') ?? '');
      if (tipo && !tipo.includes('application/json')) return [];
      const datos = await resp.json();
      if (!datos?.disponible || !Array.isArray(datos?.campanas)) return [];
      return datos.campanas;
    } catch {
      return [];
    }
  }

  /**
   * Lee el documento campana.json o mision_NN.json de una campaña propia.
   * Solo acepta rutas con formato 'propias/<id>/campana.json' o 'propias/<id>/mision_NN.json'.
   * @param {string} ruta - Ruta solicitada.
   * @returns {Promise<object>} Documento JSON obtenido.
   */
  async function leer(ruta) {
    if (typeof ruta !== 'string') {
      throw new Error('La ruta debe ser una cadena de texto.');
    }
    const limpia = ruta.replace(/^\/+/, '');
    const match = limpia.match(PATRON_RUTA);
    if (!match) {
      throw new Error(`Ruta de campaña propia no válida: «${ruta}».`);
    }
    const [, id, fichero] = match;
    if (typeof fetchFn !== 'function') {
      throw new Error('No hay función fetch disponible.');
    }
    let resp;
    try {
      resp = await fetchFn(url(`${encodeURIComponent(id)}/${encodeURIComponent(fichero)}`), {
        method: 'GET',
        headers: { 'X-DesHero': '1' },
      });
    } catch (err) {
      throw new Error(`No se pudo conectar con el servidor: ${err?.message ?? err}`);
    }
    if (!resp || !resp.ok) {
      let mensajeError = `HTTP ${resp?.status ?? 'error'}`;
      try {
        const errorJson = await resp.json();
        if (errorJson?.mensaje) mensajeError = errorJson.mensaje;
      } catch {}
      throw new Error(`Error al leer «${ruta}»: ${mensajeError}`);
    }
    try {
      return await resp.json();
    } catch {
      throw new Error(`El fichero «${ruta}» no contiene JSON válido.`);
    }
  }

  /**
   * Borra una campaña propia identificada por su ID en el servidor local.
   * Valida estrictamente el ID antes de enviar la petición.
   * @param {string} id - Identificador de la campaña a borrar.
   * @returns {Promise<object>} Resultado con { ok: true, ... }.
   */
  async function borrar(id) {
    if (typeof id !== 'string' || !PATRON_ID.test(id)) {
      throw new Error(`Identificador de campaña no válido: «${id}».`);
    }
    if (typeof fetchFn !== 'function') {
      throw new Error('No hay función fetch disponible.');
    }
    let resp;
    try {
      resp = await fetchFn(url(encodeURIComponent(id)), {
        method: 'DELETE',
        headers: { 'X-DesHero': '1' },
      });
    } catch (err) {
      throw new Error(`No se pudo conectar con el servidor: ${err?.message ?? err}`);
    }
    if (!resp || !resp.ok) {
      let mensajeError = `HTTP ${resp?.status ?? 'error'}`;
      try {
        const errorJson = await resp.json();
        if (errorJson?.mensaje) mensajeError = errorJson.mensaje;
      } catch {}
      throw new Error(`Error al borrar la campaña «${id}»: ${mensajeError}`);
    }
    let datos;
    try {
      datos = await resp.json();
    } catch {
      datos = {};
    }
    return { ok: true, ...datos };
  }

  /**
   * Obtiene el informe de redacción de una campaña propia (§3.1).
   * @param {string} id - Identificador de la campaña.
   * @returns {Promise<object>} Informe de redacción con guía, pendientes y avisos.
   */
  async function redaccion(id) {
    if (typeof id !== 'string' || !PATRON_ID.test(id)) {
      throw new Error(`Identificador de campaña no válido: «${id}».`);
    }
    if (typeof fetchFn !== 'function') {
      throw new ErrorGenerar({ codigo: 'sin_servidor', mensaje: MENSAJE_SIN_SERVIDOR, estado: 0 });
    }
    let resp;
    try {
      resp = await fetchFn(url(`${encodeURIComponent(id)}/redaccion`), {
        method: 'GET',
        headers: { 'X-DesHero': '1' },
      });
    } catch (err) {
      throw new ErrorGenerar({ codigo: 'sin_servidor', mensaje: MENSAJE_SIN_SERVIDOR, estado: 0 });
    }
    if (!resp || !resp.ok) {
      let errorJson = null;
      try { errorJson = await resp.json(); } catch {}
      throw new ErrorGenerar({
        codigo: errorJson?.error ?? 'error_api',
        mensaje: errorJson?.mensaje ?? `HTTP ${resp?.status ?? 'error'}`,
        campo: errorJson?.campo,
        estado: resp?.status ?? 500,
      });
    }
    try {
      return await resp.json();
    } catch {
      throw new ErrorGenerar({ codigo: 'documento_invalido', mensaje: 'Respuesta no válida.', estado: resp.status });
    }
  }

  /**
   * Valida un texto pegado contra la herramienta de redacción sin escribir en disco (§3.2).
   * @param {string} id - Identificador de la campaña.
   * @param {string} texto - Texto pegado en formato JSON.
   * @returns {Promise<object>} Resultado con { ok, problemas, avisos, cambios, iguales }.
   */
  async function validarTextos(id, texto) {
    if (typeof id !== 'string' || !PATRON_ID.test(id)) {
      throw new Error(`Identificador de campaña no válido: «${id}».`);
    }
    if (typeof texto !== 'string') {
      throw new Error('El texto debe ser una cadena de texto.');
    }
    if (typeof fetchFn !== 'function') {
      throw new ErrorGenerar({ codigo: 'sin_servidor', mensaje: MENSAJE_SIN_SERVIDOR, estado: 0 });
    }
    let resp;
    try {
      resp = await fetchFn(url(`${encodeURIComponent(id)}/textos/validar`), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-deshero': '1',
        },
        body: JSON.stringify({ texto }),
      });
    } catch (err) {
      throw new ErrorGenerar({ codigo: 'sin_servidor', mensaje: MENSAJE_SIN_SERVIDOR, estado: 0 });
    }
    if (!resp || !resp.ok) {
      let errorJson = null;
      try { errorJson = await resp.json(); } catch {}
      throw new ErrorGenerar({
        codigo: errorJson?.error ?? 'error_api',
        mensaje: errorJson?.mensaje ?? `HTTP ${resp?.status ?? 'error'}`,
        campo: errorJson?.campo,
        estado: resp?.status ?? 500,
      });
    }
    try {
      return await resp.json();
    } catch {
      throw new ErrorGenerar({ codigo: 'documento_invalido', mensaje: 'Respuesta no válida.', estado: resp.status });
    }
  }

  /**
   * Aplica un texto pegado reconstruyendo la campaña atómicamente (§3.3).
   * @param {string} id - Identificador de la campaña.
   * @param {string} texto - Texto pegado en formato JSON.
   * @returns {Promise<object>} Resultado con { aplicado: true, cambios, iguales, avisos, fichero, hay_anterior }.
   */
  async function aplicarTextos(id, texto) {
    if (typeof id !== 'string' || !PATRON_ID.test(id)) {
      throw new Error(`Identificador de campaña no válido: «${id}».`);
    }
    if (typeof texto !== 'string') {
      throw new Error('El texto debe ser una cadena de texto.');
    }
    if (typeof fetchFn !== 'function') {
      throw new ErrorGenerar({ codigo: 'sin_servidor', mensaje: MENSAJE_SIN_SERVIDOR, estado: 0 });
    }
    let resp;
    try {
      resp = await fetchFn(url(`${encodeURIComponent(id)}/textos`), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-deshero': '1',
        },
        body: JSON.stringify({ texto }),
      });
    } catch (err) {
      throw new ErrorGenerar({ codigo: 'sin_servidor', mensaje: MENSAJE_SIN_SERVIDOR, estado: 0 });
    }
    if (!resp || !resp.ok) {
      let errorJson = null;
      try { errorJson = await resp.json(); } catch {}
      throw new ErrorGenerar({
        codigo: errorJson?.error ?? 'error_api',
        mensaje: errorJson?.mensaje ?? `HTTP ${resp?.status ?? 'error'}`,
        campo: errorJson?.campo,
        estado: resp?.status ?? 500,
        problemas: errorJson?.problemas,
      });
    }
    try {
      return await resp.json();
    } catch {
      throw new ErrorGenerar({ codigo: 'documento_invalido', mensaje: 'Respuesta no válida.', estado: resp.status });
    }
  }

  /**
   * Restaura la versión anterior de los textos de la campaña si existe (§3.4).
   * @param {string} id - Identificador de la campaña.
   * @returns {Promise<object>} Resultado con { deshecho: true, hay_anterior: false }.
   */
  async function deshacerTextos(id) {
    if (typeof id !== 'string' || !PATRON_ID.test(id)) {
      throw new Error(`Identificador de campaña no válido: «${id}».`);
    }
    if (typeof fetchFn !== 'function') {
      throw new ErrorGenerar({ codigo: 'sin_servidor', mensaje: MENSAJE_SIN_SERVIDOR, estado: 0 });
    }
    let resp;
    try {
      resp = await fetchFn(url(`${encodeURIComponent(id)}/textos/deshacer`), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-deshero': '1',
        },
        body: JSON.stringify({}),
      });
    } catch (err) {
      throw new ErrorGenerar({ codigo: 'sin_servidor', mensaje: MENSAJE_SIN_SERVIDOR, estado: 0 });
    }
    if (!resp || !resp.ok) {
      let errorJson = null;
      try { errorJson = await resp.json(); } catch {}
      throw new ErrorGenerar({
        codigo: errorJson?.error ?? 'error_api',
        mensaje: errorJson?.mensaje ?? `HTTP ${resp?.status ?? 'error'}`,
        campo: errorJson?.campo,
        estado: resp?.status ?? 500,
      });
    }
    try {
      return await resp.json();
    } catch {
      throw new ErrorGenerar({ codigo: 'documento_invalido', mensaje: 'Respuesta no válida.', estado: resp.status });
    }
  }

  /**
   * Visualiza o guarda el libro de campaña en formato HTML o PDF (§3.5).
   * @param {string} id - Identificador de la campaña.
   * @param {object} opcionesLibro - { formato: 'html' | 'pdf', accion: 'ver' | 'guardar' }.
   * @param {object} [opcionesEjecucion] - Opciones de control como señal AbortSignal.
   * @returns {Promise<string|object>} Texto HTML si formato='html' y accion='ver'; JSON con { fichero, bytes, formato } si accion='guardar'.
   */
  async function libro(id, { formato, accion } = {}, { senal } = {}) {
    if (typeof id !== 'string' || !PATRON_ID.test(id)) {
      throw new Error(`Identificador de campaña no válido: «${id}».`);
    }
    if (typeof fetchFn !== 'function') {
      throw new ErrorGenerar({ codigo: 'sin_servidor', mensaje: MENSAJE_SIN_SERVIDOR, estado: 0 });
    }
    let resp;
    try {
      resp = await fetchFn(url(`${encodeURIComponent(id)}/libro`), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-deshero': '1',
        },
        body: JSON.stringify({ formato, accion }),
        signal: senal,
      });
    } catch (err) {
      if (senal?.aborted || err?.name === 'AbortError') {
        throw err;
      }
      throw new ErrorGenerar({ codigo: 'sin_servidor', mensaje: MENSAJE_SIN_SERVIDOR, estado: 0 });
    }
    if (!resp || !resp.ok) {
      let errorJson = null;
      try { errorJson = await resp.json(); } catch {}
      throw new ErrorGenerar({
        codigo: errorJson?.error ?? 'error_api',
        mensaje: errorJson?.mensaje ?? `HTTP ${resp?.status ?? 'error'}`,
        campo: errorJson?.campo,
        estado: resp?.status ?? 500,
      });
    }
    if (formato === 'html' && accion === 'ver') {
      return await resp.text();
    }
    try {
      return await resp.json();
    } catch {
      throw new ErrorGenerar({ codigo: 'documento_invalido', mensaje: 'Respuesta no válida.', estado: resp.status });
    }
  }

  return {
    disponible,
    indice,
    leer,
    borrar,
    redaccion,
    validarTextos,
    aplicarTextos,
    deshacerTextos,
    libro,
  };
}
