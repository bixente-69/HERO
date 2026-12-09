import { clonar } from './util.js';
import { validarPersonaje } from './validacion.js';

export const VERSION_PERSONAJE = 1;
export const MIGRACIONES = {};

/**
 * Exporta un personaje al formato de archivo de DesHero (§8).
 * @param {object} personaje - Personaje a exportar (o resultado de importar).
 * @param {object} [opciones={}] - Opciones de exportación ({ fecha, app }).
 * @returns {object} Archivo exportado según deshero_personaje_archivo.
 */
export function exportar(personaje, { fecha, app } = {}) {
  const p = (personaje && typeof personaje === 'object' && personaje.personaje && personaje.formato !== 'deshero_personaje')
    ? personaje.personaje
    : personaje;

  const exportadoRaw = fecha ?? p?.modificado ?? p?.creado;
  const exportado = typeof exportadoRaw === 'string' && exportadoRaw.length >= 10
    ? exportadoRaw.slice(0, 10)
    : exportadoRaw;

  const resultado = {
    formato: 'deshero_personaje_archivo',
    version: p?.version ?? VERSION_PERSONAJE,
    exportado,
  };

  if (app !== undefined) {
    resultado.app = app;
  }

  resultado.personaje = clonar(p);
  return resultado;
}

/**
 * Migra un personaje paso a paso hasta versionActual usando la tabla de migraciones (§8).
 * @param {object} personaje - Personaje a migrar.
 * @param {object} [opciones={}] - versionActual y tabla de migraciones.
 * @returns {object} Personaje migrado.
 */
export function migrarPersonaje(personaje, { versionActual = VERSION_PERSONAJE, migraciones = MIGRACIONES } = {}) {
  if (!personaje || typeof personaje !== 'object' || Array.isArray(personaje)) {
    throw new Error('personaje_invalido');
  }
  if (!Number.isInteger(personaje.version) || personaje.version < 1) {
    throw new Error('version_no_soportada');
  }
  if (personaje.version > versionActual) {
    throw new Error('version_no_soportada');
  }

  let actual = clonar(personaje);
  let v = actual.version;
  while (v < versionActual) {
    const fnMigrar = migraciones?.[v];
    if (typeof fnMigrar !== 'function') {
      throw new Error('version_no_soportada');
    }
    const siguiente = fnMigrar(clonar(actual));
    if (!siguiente || typeof siguiente !== 'object' || siguiente.version !== v + 1) {
      throw new Error('version_no_soportada');
    }
    actual = siguiente;
    v = actual.version;
  }
  return actual;
}

function rechazoImportar(motivo) {
  return {
    personaje: null,
    eventos: [{
      tipo: 'accion_rechazada',
      accion: 'importar',
      actor: 'jugador',
      motivo,
    }],
  };
}

/**
 * Importa un archivo de personaje con validación y migraciones (§8).
 * @param {object|string} archivo - Objeto archivo o cadena JSON.
 * @param {object} [opciones={}] - versionActual y tabla de migraciones.
 * @returns {object} { personaje, eventos, migrado, version_origen, version_destino } o rechazo.
 */
export function importar(archivo, { versionActual = VERSION_PERSONAJE, migraciones = MIGRACIONES } = {}) {
  let doc = archivo;
  if (typeof doc === 'string') {
    try {
      doc = JSON.parse(doc);
    } catch {
      return rechazoImportar('personaje_invalido');
    }
  }

  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) {
    return rechazoImportar('personaje_invalido');
  }
  if (doc.formato !== 'deshero_personaje_archivo' || !doc.personaje || typeof doc.personaje !== 'object' || Array.isArray(doc.personaje)) {
    return rechazoImportar('personaje_invalido');
  }

  const verArchivo = doc.version;
  const verPersonaje = doc.personaje.version;

  if (!Number.isInteger(verArchivo) || verArchivo < 1 || !Number.isInteger(verPersonaje) || verPersonaje < 1) {
    return rechazoImportar('version_no_soportada');
  }
  if (verArchivo !== verPersonaje) {
    return rechazoImportar('personaje_invalido');
  }
  if (verArchivo > versionActual) {
    return rechazoImportar('version_no_soportada');
  }

  let personajeMigrado;
  try {
    personajeMigrado = migrarPersonaje(doc.personaje, { versionActual, migraciones });
  } catch (error) {
    const motivo = error.message === 'version_no_soportada' ? 'version_no_soportada' : 'personaje_invalido';
    return rechazoImportar(motivo);
  }

  const errores = validarPersonaje(personajeMigrado);
  if (errores.length > 0) {
    return rechazoImportar('personaje_invalido');
  }

  const versionOrigen = verArchivo;
  const versionDestino = versionActual;
  const migrado = versionOrigen < versionDestino;

  return {
    personaje: clonar(personajeMigrado),
    eventos: [{
      tipo: 'personaje_importado',
      personaje: personajeMigrado.id,
      version_origen: versionOrigen,
      version_destino: versionDestino,
      migrado,
    }],
    migrado,
    version_origen: versionOrigen,
    version_destino: versionDestino,
  };
}
