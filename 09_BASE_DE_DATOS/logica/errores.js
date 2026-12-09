import { TEXTOS } from '../pantalla/textos.js';

// Diccionario de correspondencias para traducir nombres técnicos de tipos a castellano llano.
const NOMBRES_TIPOS = {
  int: 'un número entero',
  str: 'un texto',
  bool: 'sí o no',
  list: 'una lista',
  num: 'un número',
  float: 'un número',
  dict: 'un grupo de datos',
  texto: 'un texto',
  null: 'nulo'
};

// Elimina rutas absolutas de disco en los mensajes para no exponer la estructura del servidor.
function limpiarRutasDisco(mensaje) {
  if (typeof mensaje !== 'string') return '';
  return mensaje
    .replace(/[a-zA-Z]:\\[^\s:,"']+/g, (m) => m.split('\\').pop())
    .replace(/\/(?:[^\s:,"']+\/)+([^\s:,"']+)/g, '$1')
    .trim();
}

// Localiza el descriptor de campo asociado a un error por coincidencia exacta o de prefijo.
function encontrarCampo(rutaError, campos) {
  if (!rutaError || !Array.isArray(campos)) return null;

  const exacto = campos.find((c) => c.ruta === rutaError);
  if (exacto) return exacto;

  const prefijoLista = rutaError.split('[')[0];
  const campoLista = campos.find((c) => c.ruta === prefijoLista);
  if (campoLista) return campoLista;

  const prefijoPunto = rutaError.split('.')[0];
  const campoPunto = campos.find((c) => c.ruta === prefijoPunto);
  if (campoPunto) return campoPunto;

  return null;
}

// Extrae la descripción en castellano llano del tipo esperado a partir del mensaje del validador.
function extraerTipoEsperado(mensaje) {
  if (typeof mensaje !== 'string') return '';
  const coincidencia = mensaje.match(/debe ser ([^y]+?)(?: y es|$)/i);
  if (!coincidencia) return '';
  const tiposRaw = coincidencia[1].trim().split('|');
  const traducidos = tiposRaw.map((t) => NOMBRES_TIPOS[t.trim()] || t.trim());
  return traducidos.join(' o ');
}

// Traduce un error estructurado del servidor a una frase amigable en castellano llano.
export function frase(error, campos = []) {
  if (!error || typeof error !== 'object') {
    return TEXTOS.errorGeneral;
  }

  const campoDesc = encontrarCampo(error.campo, campos);
  const nombreCampo = campoDesc?.etiqueta || error.campo || 'Este campo';
  const tipo = error.tipo || 'otro';

  switch (tipo) {
    case 'falta':
      return TEXTOS.errorFalta(nombreCampo);
    case 'tipo': {
      const esperado = extraerTipoEsperado(error.mensaje) || (campoDesc ? NOMBRES_TIPOS[campoDesc.tipo] : null) || 'del tipo adecuado';
      return TEXTOS.errorTipo(nombreCampo, esperado);
    }
    case 'valor':
      return TEXTOS.errorValor(nombreCampo);
    case 'vacio':
      return TEXTOS.errorVacio(nombreCampo);
    case 'referencia':
      return TEXTOS.errorReferencia(nombreCampo);
    case 'duplicado':
      return TEXTOS.errorDuplicado(nombreCampo);
    case 'fichero':
      return TEXTOS.errorFichero(nombreCampo);
    case 'id':
      return TEXTOS.errorId();
    case 'otro':
    default:
      if (error.mensaje) {
        return limpiarRutasDisco(error.mensaje);
      }
      return TEXTOS.errorGeneral;
  }
}

// Agrupa los errores del servidor asignándolos a sus campos correspondientes o a la sección general.
export function erroresPorCampo(errores, campos = []) {
  const resultado = {};
  const lista = Array.isArray(errores) ? errores : [];

  for (const err of lista) {
    if (!err || typeof err !== 'object') continue;
    const campoDesc = encontrarCampo(err.campo, campos);
    const clave = campoDesc ? campoDesc.ruta : 'general';

    if (!resultado[clave]) {
      resultado[clave] = [];
    }

    const mensajeFrase = frase(err, campos);
    resultado[clave].push({
      ...err,
      frase: mensajeFrase
    });
  }

  return resultado;
}

const ERRORES_IMPRESION = {
  sin_edge: TEXTOS.errorSinNavegador,
  edge_fallo: TEXTOS.errorCrearPdf,
  plazo: TEXTOS.errorPlazoPdf,
  ocupado: TEXTOS.errorOcupadoPdf,
  html_grande: TEXTOS.errorPdfGrande,
  enlace_externo: TEXTOS.errorEnlaceExterno,
  html_con_script: TEXTOS.errorContenidoPdf,
  html_vacio: TEXTOS.errorPdfVacio,
};

export function fraseErrorImpresion(error) {
  return ERRORES_IMPRESION[error?.codigo] ?? TEXTOS.errorGeneral;
}
