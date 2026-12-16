/**
 * 12_CAMPANAS/logica/libro.js
 * Gestión del libro de campaña (A8g).
 * Módulo ES puro, sin DOM, sin reloj, sin dependencias de Node.
 */

import { slug } from '../../06_PERSONAJES/index.js';
import {
  PREFIJO_ID,
  FORMATO_LIBRO,
  VERSION_LIBRO,
  ESTADOS,
  FASES,
  ESTADOS_HEROE,
  ESTADOS_MISION,
  RESULTADOS_MISION,
  TEXTOS_HISTORIAL,
} from './constantes.js';

const ID_LIBRO_RE = /^cl_[a-z0-9_]+$/;
const FECHA_RE = /^[0-9]{4}-[0-9]{2}-[0-9]{2}(T[0-9:.]+Z?)?$/;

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
 * Formatea una fecha AAAA-MM-DD a DD/MM/AAAA.
 * @param {string|Date} fecha - Fecha a formatear.
 * @returns {string} Fecha en formato DD/MM/AAAA.
 */
export function formatearFechaEspanola(fecha) {
  if (typeof fecha === 'string') {
    const match = fecha.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match) return `${match[3]}/${match[2]}/${match[1]}`;
  }
  if (fecha instanceof Date && !Number.isNaN(fecha.getTime())) {
    const d = String(fecha.getDate()).padStart(2, '0');
    const m = String(fecha.getMonth() + 1).padStart(2, '0');
    const y = fecha.getFullYear();
    return `${d}/${m}/${y}`;
  }
  return String(fecha ?? '');
}

/**
 * Genera un identificador único de libro cl_<slug>_<n> (§3 y §5).
 * @param {string} slugCampana - Identificador o slug de la campaña.
 * @param {Array|Set} existentes - Identificadores ya utilizados.
 * @returns {string} Nuevo identificador de libro.
 */
export function idNuevoLibro(slugCampana, existentes = []) {
  const ocupados = new Set(
    (Array.isArray(existentes) ? existentes : Array.from(existentes ?? []))
      .map((x) => (typeof x === 'string' ? x : x?.id))
      .filter(Boolean)
  );
  const s = slug(slugCampana);
  let n = 1;
  while (
    ocupados.has(`${PREFIJO_ID}${s}_${n}`) ||
    ocupados.has(`${PREFIJO_ID}${s}_${String(n).padStart(2, '0')}`)
  ) {
    n += 1;
  }
  return `${PREFIJO_ID}${s}_${n}`;
}

/**
 * Crea un libro nuevo para una campaña (§5).
 * @param {object} params - { campana, nombre, fecha, existentes }.
 * @returns {object} { ok: true, libro } o { ok: false, motivo, texto }.
 */
export function crearLibro({ campana, nombre, fecha, existentes = [] } = {}) {
  if (!campana || typeof campana !== 'object' || Array.isArray(campana)) {
    throw new TypeError('El argumento campana debe ser un objeto');
  }
  if (typeof fecha !== 'string' || !fecha.trim()) {
    throw new TypeError('El argumento fecha es obligatorio y debe ser una cadena');
  }
  if (!campana.id || !campana.titulo || !Array.isArray(campana.misiones)) {
    return {
      ok: false,
      motivo: 'campana_invalida',
      texto: 'La campaña no contiene la estructura requerida.',
    };
  }

  const id = idNuevoLibro(campana.id, existentes);
  const nombreLibro = (typeof nombre === 'string' && nombre.trim().length > 0)
    ? nombre.trim()
    : `${campana.titulo} · ${formatearFechaEspanola(fecha)}`;

  const misiones = campana.misiones.map((m) => ({
    orden: m.orden,
    estado: ESTADOS_MISION.PENDIENTE,
    intentos: 0,
    resultado: null,
    fecha: null,
    partida: null,
    participantes: [],
    premios: {},
    anotada: false,
  }));

  const libro = {
    formato: FORMATO_LIBRO,
    version: VERSION_LIBRO,
    id,
    nombre: nombreLibro,
    campana_id: campana.id,
    creado: fecha,
    modificado: fecha,
    estado: 'en_curso',
    actual: 1,
    fase: 'listo',
    heroes: [],
    misiones,
    pistas: [],
    resultado_pendiente: null,
    historial: [
      {
        fecha,
        tipo: 'crear',
        nota: TEXTOS_HISTORIAL.crear,
      },
    ],
  };

  return { ok: true, libro };
}

/**
 * Valida un documento de libro de campaña deshero_campana_libro v1 (§3 y §5).
 * @param {object} doc - Documento a validar.
 * @returns {string[]} Lista de defectos (vacía si es válido).
 */
export function validarLibro(doc) {
  const defectos = [];
  if (!esObjeto(doc)) {
    return ['libro: debe ser un objeto'];
  }
  if (doc.formato !== FORMATO_LIBRO) {
    defectos.push(`libro.formato: debe ser '${FORMATO_LIBRO}'`);
  }
  if (doc.version !== VERSION_LIBRO) {
    defectos.push(`libro.version: debe ser ${VERSION_LIBRO}`);
  }
  if (!esTextoNoVacio(doc.id) || !ID_LIBRO_RE.test(doc.id)) {
    defectos.push('libro.id: identificador no válido (debe cumplir ^cl_[a-z0-9_]+$)');
  }
  if (!esTextoNoVacio(doc.nombre)) {
    defectos.push('libro.nombre: texto obligatorio');
  }
  if (!esTextoNoVacio(doc.campana_id)) {
    defectos.push('libro.campana_id: texto obligatorio');
  } else if (typeof doc.id === 'string') {
    const slugCampana = slug(doc.campana_id);
    if (!doc.id.startsWith(`cl_${slugCampana}_`)) {
      defectos.push('libro.id: identificador no corresponde con la campaña');
    }
  }
  if (typeof doc.creado !== 'string' || !FECHA_RE.test(doc.creado)) {
    defectos.push('libro.creado: fecha no válida');
  }
  if (typeof doc.modificado !== 'string' || !FECHA_RE.test(doc.modificado)) {
    defectos.push('libro.modificado: fecha no válida');
  }
  if (!ESTADOS.includes(doc.estado)) {
    defectos.push('libro.estado: estado no válido');
  }

  const numMisiones = Array.isArray(doc.misiones) ? doc.misiones.length : 0;
  if (!Number.isInteger(doc.actual) || doc.actual < 1 || (numMisiones > 0 ? doc.actual > numMisiones : true)) {
    defectos.push('libro.actual: debe ser entero entre 1 y el número de misiones del libro');
  }

  if (!FASES.includes(doc.fase)) {
    defectos.push('libro.fase: fase no válida');
  }

  // Validación de heroes
  if (!Array.isArray(doc.heroes)) {
    defectos.push('libro.heroes: debe ser una lista');
  } else {
    const heroesVistos = new Set();
    doc.heroes.forEach((h, i) => {
      const ruta = `libro.heroes[${i}]`;
      if (!esObjeto(h)) {
        defectos.push(`${ruta}: debe ser un objeto`);
        return;
      }
      if (!esTextoNoVacio(h.personaje)) {
        defectos.push(`${ruta}.personaje: identificador obligatorio`);
      } else if (heroesVistos.has(h.personaje)) {
        defectos.push(`${ruta}.personaje: personaje repetido '${h.personaje}'`);
      } else {
        heroesVistos.add(h.personaje);
      }
      if (!esEnteroMin(h.entrada, 1)) {
        defectos.push(`${ruta}.entrada: debe ser entero mayor o igual a 1`);
      }
      if (h.copiado_de !== null && typeof h.copiado_de !== 'string') {
        defectos.push(`${ruta}.copiado_de: debe ser una cadena de texto`);
      }
      if (!['activo', 'caido', 'retirado'].includes(h.estado)) {
        defectos.push(`${ruta}.estado: debe ser 'activo', 'caido' o 'retirado'`);
      }
      if (h.caida !== null && h.caida !== undefined) {
        if (!esObjeto(h.caida)) {
          defectos.push(`${ruta}.caida: debe ser un objeto válido`);
        } else {
          if (!esEnteroMin(h.caida.mision, 1)) {
            defectos.push(`${ruta}.caida.mision: debe ser entero mayor o igual a 1`);
          }
          if (typeof h.caida.titulo !== 'string') {
            defectos.push(`${ruta}.caida.titulo: debe ser cadena`);
          }
        }
      }
      if (h.retiro !== null && h.retiro !== undefined) {
        if (!esObjeto(h.retiro)) {
          defectos.push(`${ruta}.retiro: debe ser un objeto válido`);
        } else {
          if (h.retiro.mision !== null && h.retiro.mision !== undefined && !esEnteroMin(h.retiro.mision, 1)) {
            defectos.push(`${ruta}.retiro.mision: debe ser entero mayor o igual a 1`);
          }
          if (h.retiro.fecha !== null && h.retiro.fecha !== undefined && (typeof h.retiro.fecha !== 'string' || !FECHA_RE.test(h.retiro.fecha))) {
            defectos.push(`${ruta}.retiro.fecha: fecha no válida`);
          }
        }
      }
    });
  }

  // Validación de misiones
  if (!Array.isArray(doc.misiones)) {
    defectos.push('libro.misiones: debe ser una lista');
  } else if (doc.misiones.length === 0) {
    defectos.push('libro.misiones: debe tener al menos una misión');
  } else {
    const ordenesVistos = new Set();
    doc.misiones.forEach((m, i) => {
      const ruta = `libro.misiones[${i}]`;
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
      if (!['pendiente', 'hecha'].includes(m.estado)) {
        defectos.push(`${ruta}.estado: debe ser 'pendiente' o 'hecha'`);
      }
      if (!esEnteroMin(m.intentos, 0)) {
        defectos.push(`${ruta}.intentos: debe ser entero no negativo`);
      }
      if (m.resultado !== null && !Object.values(RESULTADOS_MISION).includes(m.resultado)) {
        defectos.push(`${ruta}.resultado: resultado no válido`);
      }
      if (m.fecha !== null && m.fecha !== undefined && (typeof m.fecha !== 'string' || !FECHA_RE.test(m.fecha))) {
        defectos.push(`${ruta}.fecha: formato de fecha no válido`);
      }
      if (m.partida !== null && m.partida !== undefined && typeof m.partida !== 'string') {
        defectos.push(`${ruta}.partida: debe ser una cadena de texto`);
      }
      if (!Array.isArray(m.participantes) || !m.participantes.every((p) => typeof p === 'string')) {
        defectos.push(`${ruta}.participantes: debe ser lista de identificadores`);
      }
      if (!esObjeto(m.premios)) {
        defectos.push(`${ruta}.premios: debe ser un objeto`);
      }
      if (typeof m.anotada !== 'boolean') {
        defectos.push(`${ruta}.anotada: debe ser booleano`);
      }
    });
  }

  // Validación de pistas
  if (!Array.isArray(doc.pistas) || !doc.pistas.every((p) => typeof p === 'string')) {
    defectos.push('libro.pistas: debe ser lista de cadenas');
  }

  // Validación de resultado_pendiente
  if (!Object.hasOwn(doc, 'resultado_pendiente') || (doc.resultado_pendiente !== null && !esObjeto(doc.resultado_pendiente))) {
    defectos.push('libro.resultado_pendiente: debe ser un objeto válido');
  }

  // Validación de historial
  if (!Array.isArray(doc.historial)) {
    defectos.push('libro.historial: debe ser una lista');
  } else {
    doc.historial.forEach((h, i) => {
      const ruta = `libro.historial[${i}]`;
      if (!esObjeto(h)) {
        defectos.push(`${ruta}: debe ser un objeto`);
        return;
      }
      if (typeof h.fecha !== 'string' || !FECHA_RE.test(h.fecha)) {
        defectos.push(`${ruta}.fecha: fecha no válida`);
      }
      if (!esTextoNoVacio(h.tipo)) {
        defectos.push(`${ruta}.tipo: texto obligatorio`);
      }
      if (Object.hasOwn(h, 'mision') && h.mision !== null && h.mision !== undefined && !Number.isInteger(h.mision)) {
        defectos.push(`${ruta}.mision: debe ser un número entero`);
      }
      if (typeof h.nota !== 'string') {
        defectos.push(`${ruta}.nota: debe ser cadena`);
      }
    });
  }

  return defectos;
}

/**
 * Devuelve los identificadores de los héroes activos en el orden del libro (§5).
 * @param {object} libro - Libro de campaña.
 * @returns {string[]} Lista de IDs de personajes activos.
 */
export function heroesActivos(libro) {
  if (!libro || !Array.isArray(libro.heroes)) return [];
  return libro.heroes
    .filter((h) => h.estado === ESTADOS_HEROE.ACTIVO)
    .map((h) => h.personaje);
}

export function heroeSinEstrenar(libro, personajeId) {
  if (!Array.isArray(libro?.heroes) || !libro.heroes.some((h) => h?.personaje === personajeId)) return false;
  return !(libro.misiones ?? []).some((m) => m?.anotada === true && (m.participantes ?? []).includes(personajeId));
}

export function tomarFoto(libro, { mision, personajes = [], fecha } = {}) {
  if (!libro || typeof libro !== 'object') throw new TypeError('libro debe ser un objeto');
  const copiaLibro = structuredClone(libro);
  delete copiaLibro.fotos;
  const anteriores = (Array.isArray(libro.fotos) ? libro.fotos : [])
    .filter((foto) => Number.isInteger(foto?.mision) && foto.mision < mision)
    .map((foto) => structuredClone(foto));
  return {
    ...structuredClone(libro),
    fotos: [...anteriores, {
      mision,
      fecha,
      libro: copiaLibro,
      personajes: structuredClone(Array.isArray(personajes) ? personajes : []),
    }],
  };
}

export function volverAFoto(libro, mision, { fecha } = {}) {
  const fotos = Array.isArray(libro?.fotos) ? libro.fotos : [];
  const foto = fotos.find((item) => item?.mision === mision);
  if (!foto) return { ok: false, motivo: 'sin_foto', texto: 'Esa misión no tiene foto guardada.' };
  const restaurado = structuredClone(foto.libro);
  restaurado.fotos = fotos.filter((item) => item?.mision <= mision).map((item) => structuredClone(item));
  restaurado.modificado = fecha;
  restaurado.historial = [...(Array.isArray(restaurado.historial) ? restaurado.historial : []), {
    fecha,
    tipo: 'vuelta_a_mision',
    mision,
    nota: `Vuelta al inicio de la misión ${mision}.`,
  }];
  return { ok: true, libro: restaurado };
}

/**
 * Registra héroes en el libro de campaña de forma idempotente (§5).
 * @param {object} libro - Libro de campaña.
 * @param {object[]} listaHeroes - Lista de { personaje, copiado_de }.
 * @param {object} [opciones={}] - { entrada }.
 * @returns {object} { ok: true, libro: nuevoLibro }.
 */
export function registrarHeroes(libro, listaHeroes = [], { entrada } = {}) {
  if (!libro || typeof libro !== 'object') throw new TypeError('libro debe ser un objeto');
  if (!Array.isArray(listaHeroes)) throw new TypeError('listaHeroes debe ser una lista');

  const nuevoLibro = structuredClone(libro);
  const ordenEntrada = Number.isInteger(entrada) && entrada >= 1 ? entrada : nuevoLibro.actual;
  const existentes = new Set(nuevoLibro.heroes.map((h) => h.personaje));

  for (const item of listaHeroes) {
    const id = typeof item === 'string' ? item : item?.personaje ?? item?.id;
    if (!id || typeof id !== 'string') continue;
    if (existentes.has(id)) continue;

    const copiadoDe = (typeof item === 'object' && item !== null && typeof item.copiado_de === 'string')
      ? item.copiado_de
      : null;

    nuevoLibro.heroes.push({
      personaje: id,
      entrada: ordenEntrada,
      copiado_de: copiadoDe,
      estado: ESTADOS_HEROE.ACTIVO,
      caida: null,
    });
    existentes.add(id);
  }

  return { ok: true, libro: nuevoLibro };
}

/**
 * Reconcilia los personajes de la campaña con el libro (§5).
 * Añade personajes que falten con origen campana:<libro.id> y marca caídos si su estado es muerto.
 * @param {object} libro - Libro de campaña.
 * @param {object[]} personajes - Lista de documentos de personajes.
 * @returns {object} { ok: true, libro: nuevoLibro }.
 */
export function reconciliar(libro, personajes = []) {
  if (!libro || typeof libro !== 'object') throw new TypeError('libro debe ser un objeto');
  if (!Array.isArray(personajes)) throw new TypeError('personajes debe ser una lista');

  const nuevoLibro = structuredClone(libro);
  const prefijoOrigen = `campana:${nuevoLibro.id}`;
  const mapaHeroes = new Map(nuevoLibro.heroes.map((h) => [h.personaje, h]));

  for (const p of personajes) {
    if (!p || typeof p !== 'object' || p.origen !== prefijoOrigen) continue;

    const existente = mapaHeroes.get(p.id);
    if (!existente) {
      const muerto = p.estado === 'muerto';
      const entradaHeroe = {
        personaje: p.id,
        entrada: nuevoLibro.actual,
        copiado_de: null,
        estado: muerto ? ESTADOS_HEROE.CAIDO : ESTADOS_HEROE.ACTIVO,
        caida: null,
      };
      nuevoLibro.heroes.push(entradaHeroe);
      mapaHeroes.set(p.id, entradaHeroe);
    } else if (p.estado === 'muerto' && existente.estado !== ESTADOS_HEROE.CAIDO) {
      existente.estado = ESTADOS_HEROE.CAIDO;
      existente.caida = existente.caida ?? null;
    }
  }

  return { ok: true, libro: nuevoLibro };
}

/**
 * Marca una misión como lanzada en el libro (§5).
 * Exige fase: 'listo', estado: 'en_curso' y orden === libro.actual.
 * @param {object} libro - Libro de campaña.
 * @param {object} params - { orden, partida, fecha }.
 * @returns {object} { ok: true, libro: nuevoLibro } o { ok: false, motivo, texto }.
 */
export function marcarLanzada(libro, { orden, partida, fecha } = {}) {
  if (!libro || typeof libro !== 'object') throw new TypeError('libro debe ser un objeto');
  if (libro.estado !== 'en_curso' || libro.fase !== 'listo' || orden !== libro.actual) {
    return {
      ok: false,
      motivo: 'fase_incorrecta',
      texto: 'No se puede lanzar la misión: la campaña no está en la fase adecuada.',
    };
  }

  const nuevoLibro = structuredClone(libro);
  const mision = nuevoLibro.misiones.find((m) => m.orden === orden);
  if (!mision) {
    return {
      ok: false,
      motivo: 'mision_no_encontrada',
      texto: 'La misión solicitada no existe en la campaña.',
    };
  }

  mision.partida = partida ?? null;
  nuevoLibro.fase = 'jugando';
  if (fecha) nuevoLibro.modificado = fecha;
  nuevoLibro.historial.push({
    fecha: fecha ?? nuevoLibro.modificado,
    tipo: 'mision_lanzada',
    mision: orden,
    nota: `${TEXTOS_HISTORIAL.mision_lanzada} ${orden}`,
  });

  return { ok: true, libro: nuevoLibro };
}

/**
 * Recibe el resultado de una misión emitida por 07_JUGAR (§5 y §6).
 * @param {object} libro - Libro de campaña.
 * @param {object} payload - Payload de campana_mision_cerrada.
 * @param {object} [opciones={}] - { fecha }.
 * @returns {object} { ok: true, libro: nuevoLibro } o { ok: false, motivo, texto }.
 */
export function recibirResultado(libro, payload, { fecha } = {}) {
  if (!libro || typeof libro !== 'object') throw new TypeError('libro debe ser un objeto');
  if (!payload || typeof payload !== 'object') throw new TypeError('payload debe ser un objeto');

  if (payload.libro !== libro.id) {
    return {
      ok: false,
      motivo: 'payload_de_otro_libro',
      texto: 'El resultado recibido pertenece a otra campaña diferente.',
    };
  }

  const mision = (libro.misiones ?? []).find((m) => m.orden === payload.mision);
  if (mision && mision.anotada && mision.partida === payload.partida) {
    return {
      ok: false,
      motivo: 'ya_anotada',
      texto: 'Esta partida ya ha sido anotada previamente en el libro.',
    };
  }

  if (libro.fase === 'por_anotar') {
    if (libro.resultado_pendiente?.partida === payload.partida) {
      return { ok: true, libro: structuredClone(libro) };
    }
    return {
      ok: false,
      motivo: 'fase_incorrecta',
      texto: 'Ya existe un resultado pendiente de anotar en el libro.',
    };
  }

  if (libro.fase !== 'jugando' && libro.fase !== 'listo') {
    return {
      ok: false,
      motivo: 'fase_incorrecta',
      texto: 'No se puede recibir un resultado en la fase actual del libro.',
    };
  }

  const nuevoLibro = structuredClone(libro);
  nuevoLibro.resultado_pendiente = structuredClone(payload);
  nuevoLibro.fase = 'por_anotar';
  if (fecha) nuevoLibro.modificado = fecha;

  return { ok: true, libro: nuevoLibro };
}

/**
 * Deshace «misión lanzada» cuando la partida de esa misión ya no existe (se borró o no llegó a empezar):
 * el libro vuelve a la fase `listo` para poder lanzarla de nuevo. Solo vale en la fase `jugando`.
 */
export function deshacerLanzada(libro, { fecha, motivo } = {}) {
  if (!libro || typeof libro !== 'object') throw new TypeError('libro debe ser un objeto');
  if (libro.estado !== 'en_curso' || libro.fase !== 'jugando') {
    return { ok: false, motivo: 'fase_incorrecta', texto: 'La misión no está en juego, no hay nada que deshacer.' };
  }
  const nuevoLibro = structuredClone(libro);
  const mision = nuevoLibro.misiones.find((m) => m.orden === nuevoLibro.actual);
  if (mision) mision.partida = null;
  nuevoLibro.fase = 'listo';
  if (fecha) nuevoLibro.modificado = fecha;
  nuevoLibro.historial.push({
    fecha: fecha ?? nuevoLibro.modificado,
    tipo: motivo === 'reinicio' ? 'mision_reiniciada' : 'mision_sin_partida',
    mision: nuevoLibro.actual,
    nota: motivo === 'reinicio'
      ? 'Misión reiniciada desde el libro.'
      : 'La partida de esta misión ya no existe: se puede lanzar de nuevo.',
  });
  return { ok: true, libro: nuevoLibro };
}
