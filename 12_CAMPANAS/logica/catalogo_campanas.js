/**
 * 12_CAMPANAS/logica/catalogo_campanas.js
 * Validación e inspección del catálogo e índice de campañas (A8g).
 * Módulo ES puro, sin DOM, sin reloj, sin dependencias de Node.
 */

import {
  FORMATO_CAMPANA,
  FORMATO_INDICE,
  VERSION_CAMPANA,
  VERSION_INDICE,
  GRUPOS_CAMPANA,
} from './constantes.js';

const ID_RE = /^[a-z0-9_]+$/;

function esObjeto(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function esTextoNoVacio(v) {
  return typeof v === 'string' && v.trim().length > 0;
}

function esEnteroMin(v, min = 0) {
  return Number.isInteger(v) && v >= min;
}

/**
 * Valida un documento de índice de campañas (§2).
 * @param {object} doc - Documento a validar.
 * @returns {string[]} Lista de defectos (vacía si es válido).
 */
export function validarIndice(doc) {
  const defectos = [];
  if (!esObjeto(doc)) {
    return ['indice: debe ser un objeto'];
  }
  if (doc.formato !== FORMATO_INDICE) {
    defectos.push(`indice.formato: debe ser '${FORMATO_INDICE}'`);
  }
  if (doc.version !== VERSION_INDICE) {
    defectos.push(`indice.version: debe ser ${VERSION_INDICE}`);
  }
  if (!Array.isArray(doc.campanas)) {
    defectos.push('indice.campanas: debe ser una lista');
    return defectos;
  }
  const idsVistos = new Set();
  doc.campanas.forEach((c, i) => {
    const ruta = `indice.campanas[${i}]`;
    if (!esObjeto(c)) {
      defectos.push(`${ruta}: debe ser un objeto`);
      return;
    }
    if (!esTextoNoVacio(c.id) || !ID_RE.test(c.id)) {
      defectos.push(`${ruta}.id: identificador no válido`);
    } else if (idsVistos.has(c.id)) {
      defectos.push(`${ruta}.id: identificador repetido '${c.id}'`);
    } else {
      idsVistos.add(c.id);
    }
    if (!esTextoNoVacio(c.titulo)) {
      defectos.push(`${ruta}.titulo: texto obligatorio`);
    }
    if (!GRUPOS_CAMPANA.includes(c.grupo)) {
      defectos.push(`${ruta}.grupo: grupo desconocido`);
    }
    if (typeof c.descripcion !== 'string') {
      defectos.push(`${ruta}.descripcion: debe ser cadena`);
    }
    if (!esEnteroMin(c.misiones, 1)) {
      defectos.push(`${ruta}.misiones: debe ser entero mayor o igual a 1`);
    }
    if (!Array.isArray(c.heroes_sugeridos) || !c.heroes_sugeridos.every((h) => typeof h === 'string')) {
      defectos.push(`${ruta}.heroes_sugeridos: debe ser lista de identificadores`);
    }
    if (typeof c.dificultad !== 'string') {
      defectos.push(`${ruta}.dificultad: debe ser cadena`);
    }
    if (!esTextoNoVacio(c.ruta)) {
      defectos.push(`${ruta}.ruta: debe ser ruta de texto no vacía`);
    }
  });
  return defectos;
}

/**
 * Valida un documento de campaña (§2).
 * @param {object} doc - Documento a validar.
 * @returns {string[]} Lista de defectos (vacía si es válido).
 */
export function validarCampana(doc) {
  const defectos = [];
  if (!esObjeto(doc)) {
    return ['campana: debe ser un objeto'];
  }
  if (doc.formato !== FORMATO_CAMPANA) {
    defectos.push(`campana.formato: debe ser '${FORMATO_CAMPANA}'`);
  }
  if (doc.version !== VERSION_CAMPANA) {
    defectos.push(`campana.version: debe ser ${VERSION_CAMPANA}`);
  }
  if (!esTextoNoVacio(doc.id) || !ID_RE.test(doc.id)) {
    defectos.push('campana.id: identificador no válido');
  }
  if (!esTextoNoVacio(doc.titulo)) {
    defectos.push('campana.titulo: texto obligatorio');
  }
  if (!GRUPOS_CAMPANA.includes(doc.grupo)) {
    defectos.push('campana.grupo: grupo desconocido');
  }
  // P3 (16/12/2026): nombre del pueblo donde descansan los héroes; opcional (sin él, «Weissbruck»)
  if (doc.pueblo !== undefined && !esTextoNoVacio(doc.pueblo)) {
    defectos.push('campana.pueblo: si está, debe ser un nombre');
  }
  for (const campo of ['descripcion', 'relato', 'epilogo', 'villano', 'dificultad']) {
    if (typeof doc[campo] !== 'string') {
      defectos.push(`campana.${campo}: debe ser cadena`);
    }
  }
  if (!Array.isArray(doc.heroes_sugeridos) || !doc.heroes_sugeridos.every((h) => typeof h === 'string')) {
    defectos.push('campana.heroes_sugeridos: debe ser lista de identificadores');
  }
  if (!Array.isArray(doc.misiones) || doc.misiones.length === 0) {
    defectos.push('campana.misiones: debe ser lista con al menos una misión');
    return defectos;
  }
  const ordenesVistos = new Set();
  const paquetesVistos = new Set();
  doc.misiones.forEach((m, i) => {
    const ruta = `campana.misiones[${i}]`;
    if (!esObjeto(m)) {
      defectos.push(`${ruta}: debe ser un objeto`);
      return;
    }
    if (!Number.isInteger(m.orden) || m.orden < 1) {
      defectos.push(`${ruta}.orden: debe ser entero mayor o igual a 1`);
    } else {
      if (ordenesVistos.has(m.orden)) {
        defectos.push(`${ruta}.orden: orden repetido ${m.orden}`);
      }
      if (m.orden !== i + 1) {
        defectos.push(`${ruta}.orden: debe ser consecutivo desde 1 (esperado ${i + 1})`);
      }
      ordenesVistos.add(m.orden);
    }
    if (!esTextoNoVacio(m.paquete)) {
      defectos.push(`${ruta}.paquete: texto obligatorio`);
    } else if (paquetesVistos.has(m.paquete)) {
      defectos.push(`${ruta}.paquete: paquete repetido '${m.paquete}'`);
    } else {
      paquetesVistos.add(m.paquete);
    }
    if (!esTextoNoVacio(m.paquete_id)) {
      defectos.push(`${ruta}.paquete_id: texto obligatorio`);
    }
    if (!esTextoNoVacio(m.titulo)) {
      defectos.push(`${ruta}.titulo: texto obligatorio`);
    }
    for (const campo of ['rol', 'tipo', 'lugar', 'resumen']) {
      if (typeof m[campo] !== 'string') {
        defectos.push(`${ruta}.${campo}: debe ser cadena`);
      }
    }
    if (!Array.isArray(m.arrastra_de) || !m.arrastra_de.every((x) => typeof x === 'string')) {
      defectos.push(`${ruta}.arrastra_de: debe ser lista de cadenas`);
    }
    if (!esObjeto(m.recompensa)) {
      defectos.push(`${ruta}.recompensa: debe ser un objeto`);
    } else {
      if (!esEnteroMin(m.recompensa.oro, 0)) {
        defectos.push(`${ruta}.recompensa.oro: debe ser entero no negativo`);
      }
      if (!Array.isArray(m.recompensa.objetos) || !m.recompensa.objetos.every((x) => typeof x === 'string')) {
        defectos.push(`${ruta}.recompensa.objetos: debe ser lista de cadenas`);
      }
      if (!Array.isArray(m.recompensa.arrastra) || !m.recompensa.arrastra.every((x) => typeof x === 'string')) {
        defectos.push(`${ruta}.recompensa.arrastra: debe ser lista de cadenas`);
      }
    }
  });
  return defectos;
}

/**
 * Lista las campañas disponibles según los grupos pedidos (§2 y §5).
 * @param {object} indice - Índice de campañas.
 * @param {object} [opciones={}] - Filtros ({ grupos }).
 * @returns {object[]} Lista de resúmenes de campañas en el orden del índice.
 */
export function listarCampanas(indice, { grupos } = {}) {
  if (!indice || !Array.isArray(indice.campanas)) return [];
  let lista = indice.campanas;
  if (grupos !== undefined && grupos !== null) {
    const filtro = Array.isArray(grupos)
      ? new Set(grupos)
      : (grupos instanceof Set ? grupos : new Set([grupos]));
    lista = lista.filter((c) => filtro.has(c.grupo));
  }
  return structuredClone(lista);
}

/**
 * Devuelve la misión con el orden solicitado de una campaña (§5).
 * @param {object} campana - Objeto de campaña.
 * @param {number} orden - Orden de la misión (1..n).
 * @returns {object|null} La misión o null si no existe.
 */
export function misionDe(campana, orden) {
  if (!campana || !Array.isArray(campana.misiones) || !Number.isInteger(orden)) return null;
  const m = campana.misiones.find((x) => x.orden === orden);
  return m ? structuredClone(m) : null;
}
