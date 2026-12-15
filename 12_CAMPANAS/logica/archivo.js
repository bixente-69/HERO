/**
 * 12_CAMPANAS/logica/archivo.js
 * Exportación, importación y nombrado de archivos de campaña (A8g).
 * Módulo ES puro, sin DOM, sin reloj, sin dependencias de Node.
 */

import { validarPersonaje } from '../../06_PERSONAJES/index.js';
import { slug } from '../../06_PERSONAJES/index.js';
import {
  FORMATO_ARCHIVO,
  VERSION_ARCHIVO,
  ESTADOS_MISION,
} from './constantes.js';
import { validarLibro } from './libro.js';

function slugFichero(texto, max = 40) {
  let s = String(texto ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  if (s.length > max) {
    let sub = s.slice(0, max);
    if (s[max] !== '-' && sub.includes('-')) {
      sub = sub.slice(0, sub.lastIndexOf('-'));
    }
    s = sub.replace(/-+$/, '');
  }
  return s || 'campana';
}

function normalizarFecha(fecha) {
  if (typeof fecha === 'string') {
    const match = fecha.match(/^(\d{4}-\d{2}-\d{2})/);
    if (match) return match[1];
  }
  if (fecha instanceof Date && !Number.isNaN(fecha.getTime())) {
    const a = fecha.getFullYear();
    const m = String(fecha.getMonth() + 1).padStart(2, '0');
    const d = String(fecha.getDate()).padStart(2, '0');
    return `${a}-${m}-${d}`;
  }
  throw new RangeError('Formato de fecha no válido para nombre de archivo');
}

/**
 * Genera el nombre de fichero canónico deshero-campana-<nombre>-<AAAA-MM-DD>[-<n>].json (§3 y §5).
 * @param {object} libro - Libro de campaña.
 * @param {string|Date} fecha - Fecha para el fichero.
 * @param {Array|Set} [ocupados=[]] - Lista de nombres de archivo ya existentes.
 * @returns {string} Nombre de archivo libre.
 */
export function nombreFicheroCampana(libro, fecha, ocupados = []) {
  const base = libro?.nombre || libro?.campana_id || 'campana';
  const s = slugFichero(base);
  const f = normalizarFecha(fecha);
  const ocupadosSet = new Set(
    (Array.isArray(ocupados) ? ocupados : Array.from(ocupados ?? []))
      .filter((x) => typeof x === 'string')
      .map((x) => x.toLowerCase())
  );

  let n = 1;
  while (true) {
    const sufijo = n >= 2 ? `-${n}` : '';
    const candidato = `deshero-campana-${s}-${f}${sufijo}.json`;
    if (!ocupadosSet.has(candidato.toLowerCase())) {
      return candidato;
    }
    n += 1;
  }
}

/**
 * Exporta una campaña completa al formato de archivo deshero_campana_archivo v1 (§3 y §5).
 * Solo incluye los personajes con origen 'campana:' + libro.id.
 * @param {object} params - { libro, personajes, fecha }.
 * @returns {object} Documento de archivo de campaña.
 */
export function exportarCampana({ libro, personajes = [], fecha } = {}) {
  if (!libro || typeof libro !== 'object') throw new TypeError('libro debe ser un objeto');
  const defectosLibro = validarLibro(libro);
  if (defectosLibro.length > 0) {
    throw new Error(`libro inválido: ${defectosLibro.join(', ')}`);
  }

  const prefijo = `campana:${libro.id}`;
  const filtrados = (Array.isArray(personajes) ? personajes : []).filter(
    (p) => p && typeof p === 'object' && p.origen === prefijo
  );

  const fechaGuardada = typeof fecha === 'string' && fecha.length >= 10
    ? fecha.slice(0, 10)
    : libro.modificado ?? libro.creado;

  const misionesHechas = (libro.misiones ?? []).filter((m) => m.estado === ESTADOS_MISION.HECHA).length;

  return {
    formato: FORMATO_ARCHIVO,
    version: VERSION_ARCHIVO,
    id: libro.id,
    nombre: libro.nombre,
    guardada: fechaGuardada,
    resumen: {
      campana: libro.campana_id,
      mision_actual: libro.actual,
      misiones_hechas: misionesHechas,
      heroes: filtrados.map((p) => p.nombre || 'Héroe sin nombre'),
    },
    libro: structuredClone(libro),
    personajes: structuredClone(filtrados),
  };
}

/**
 * Importa un archivo de campaña deshero_campana_archivo v1 validando integridad y orígenes (§3 y §5).
 * @param {object|string} sobre - Contenido del archivo o JSON string.
 * @returns {object} { ok: true, libro, personajes } o { ok: false, motivo, texto }.
 */
export function importarCampana(sobre) {
  let doc = sobre;
  if (typeof doc === 'string') {
    try {
      doc = JSON.parse(doc);
    } catch {
      return {
        ok: false,
        motivo: 'json_invalido',
        texto: 'El contenido del archivo no es un JSON válido.',
      };
    }
  }

  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) {
    return {
      ok: false,
      motivo: 'documento_invalido',
      texto: 'El archivo no contiene un objeto válido.',
    };
  }

  if (doc.formato !== FORMATO_ARCHIVO) {
    return {
      ok: false,
      motivo: 'formato_invalido',
      texto: 'El formato del archivo no es válido.',
    };
  }

  if (doc.version !== VERSION_ARCHIVO) {
    return {
      ok: false,
      motivo: 'version_no_soportada',
      texto: 'La versión del archivo no es compatible.',
    };
  }

  if (typeof doc.id !== 'string' || !doc.id.trim() || !doc.id.startsWith('cl_')) {
    return {
      ok: false,
      motivo: 'id_invalido',
      texto: 'El archivo no contiene un identificador válido.',
    };
  }

  if (!doc.libro || typeof doc.libro !== 'object' || Array.isArray(doc.libro) || doc.libro.id !== doc.id) {
    return {
      ok: false,
      motivo: 'libro_invalido',
      texto: 'El libro de campaña en el archivo no coincide con el identificador del archivo.',
    };
  }

  const slugCampana = slug(doc.libro.campana_id);
  if (!doc.id.startsWith(`cl_${slugCampana}_`)) {
    return {
      ok: false,
      motivo: 'libro_invalido',
      texto: 'El libro de campaña en el archivo no coincide con la campaña del identificador.',
    };
  }

  const defectosLibro = validarLibro(doc.libro);
  if (defectosLibro.length > 0) {
    return {
      ok: false,
      motivo: 'libro_invalido',
      texto: 'El libro de campaña contiene datos no válidos.',
    };
  }

  if (doc.resumen && typeof doc.resumen === 'object') {
    if (typeof doc.resumen.campana === 'string' && doc.resumen.campana.length > 0 && doc.resumen.campana !== doc.libro.campana_id) {
      return {
        ok: false,
        motivo: 'libro_invalido',
        texto: 'La campaña del resumen no coincide con el libro.',
      };
    }
  }

  if (!Array.isArray(doc.personajes)) {
    return {
      ok: false,
      motivo: 'personajes_invalidos',
      texto: 'El archivo debe contener una lista de personajes.',
    };
  }

  const prefijoEsperado = `campana:${doc.libro.id}`;
  const heroesLibroSet = new Set((doc.libro.heroes ?? []).map((h) => h.personaje));
  const personajesDocSet = new Set();

  for (const p of doc.personajes) {
    if (!p || typeof p !== 'object' || Array.isArray(p)) {
      return {
        ok: false,
        motivo: 'personaje_invalido',
        texto: 'Uno de los personajes del archivo contiene datos no válidos.',
      };
    }
    const defectosPj = validarPersonaje(p);
    if (defectosPj.length > 0) {
      return {
        ok: false,
        motivo: 'personaje_invalido',
        texto: 'Uno de los personajes del archivo contiene datos no válidos.',
      };
    }
    if (p.origen !== prefijoEsperado) {
      return {
        ok: false,
        motivo: 'origen_invalido',
        texto: 'Uno o más personajes no tienen el origen asignado a esta campaña.',
      };
    }
    if (!heroesLibroSet.has(p.id)) {
      return {
        ok: false,
        motivo: 'personaje_ajeno',
        texto: 'El archivo contiene personajes que no pertenecen a esta campaña.',
      };
    }
    personajesDocSet.add(p.id);
  }

  for (const h of doc.libro.heroes ?? []) {
    if (!personajesDocSet.has(h.personaje)) {
      return {
        ok: false,
        motivo: 'personajes_incompletos',
        texto: 'Faltan personajes de la campaña en el archivo.',
      };
    }
  }

  return {
    ok: true,
    libro: structuredClone(doc.libro),
    personajes: structuredClone(doc.personajes),
  };
}
