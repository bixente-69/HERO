/**
 * nombres.js - Gestión de nombres de fichero y slug para DesHero (A8e).
 * Módulo ES puro, sin dependencias, sin Node, sin DOM.
 */

export const PREFIJO = 'deshero';
export const CLASES = ['misiones', 'personajes', 'partidas', 'campanas'];
export const FORMATO_DE_CLASE = {
  misiones: 'deshero_paquete',
  personajes: 'deshero_personaje',
  partidas: 'deshero_partida',
  campanas: 'deshero_campana_archivo'
};

/**
 * Genera un slug normalizado en minúsculas sin acentos ni caracteres especiales.
 * Si excede max, trunca en el último guion para no cortar palabras (si no hay guion en max).
 */
export function slug(texto, max = 40) {
  let s = String(texto ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  if (s.length > max) {
    const siguiente = s[max];
    let sub = s.slice(0, max);
    if (siguiente !== '-' && sub.includes('-')) {
      const ultimoGuion = sub.lastIndexOf('-');
      sub = sub.slice(0, ultimoGuion);
    }
    s = sub.replace(/-+$/, '');
  }

  return s || 'sin-nombre';
}

/**
 * Devuelve la fecha en formato AAAA-MM-DD usando siempre componentes locales.
 * Acepta Date, número (timestamp) o string que empiece por AAAA-MM-DD.
 * Lanza RangeError ante valores inválidos.
 */
export function fechaDia(valor) {
  if (valor instanceof Date) {
    if (Number.isNaN(valor.getTime())) {
      throw new RangeError('Fecha inválida');
    }
    const anio = valor.getFullYear();
    if (anio < 1 || anio > 9999) {
      throw new RangeError('Año fuera de rango');
    }
    const mes = String(valor.getMonth() + 1).padStart(2, '0');
    const dia = String(valor.getDate()).padStart(2, '0');
    return `${String(anio).padStart(4, '0')}-${mes}-${dia}`;
  }

  if (typeof valor === 'number') {
    const d = new Date(valor);
    if (Number.isNaN(d.getTime())) {
      throw new RangeError('Fecha inválida');
    }
    const anio = d.getFullYear();
    if (anio < 1 || anio > 9999) {
      throw new RangeError('Año fuera de rango');
    }
    const mes = String(d.getMonth() + 1).padStart(2, '0');
    const dia = String(d.getDate()).padStart(2, '0');
    return `${String(anio).padStart(4, '0')}-${mes}-${dia}`;
  }

  if (typeof valor === 'string') {
    const match = valor.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!match) {
      throw new RangeError('Formato de fecha inválido');
    }
    const anio = Number(match[1]);
    const mes = Number(match[2]);
    const dia = Number(match[3]);

    const d = new Date(Date.UTC(anio, mes - 1, dia));
    if (anio < 100) d.setUTCFullYear(anio);
    if (
      d.getUTCFullYear() !== anio ||
      d.getUTCMonth() !== mes - 1 ||
      d.getUTCDate() !== dia
    ) {
      throw new RangeError('Fecha de calendario inválida');
    }
    return valor.slice(0, 10);
  }

  throw new RangeError('Tipo de fecha no admitido');
}

/**
 * Construye el nombre de archivo canónico: deshero-<slug>-<AAAA-MM-DD>[-<n>].json.
 * Lanza RangeError si n no es un entero >= 1.
 */
export function nombreFichero(nombre, fecha, n = 1) {
  if (!Number.isInteger(n) || n < 1) {
    throw new RangeError('El parámetro n debe ser un entero mayor o igual a 1');
  }
  const s = slug(nombre);
  const f = fechaDia(fecha);
  const sufijo = n >= 2 ? `-${n}` : '';
  return `${PREFIJO}-${s}-${f}${sufijo}.json`;
}

/**
 * Analiza un nombre de fichero deshero-<slug>-<AAAA-MM-DD>[-<n>].json de forma insensible a mayúsculas.
 * Devuelve { slug, fecha, n } o null si no se ajusta al formato.
 */
export function analizarNombre(fichero) {
  if (typeof fichero !== 'string') return null;

  const match = fichero.match(
    /^deshero-([a-z0-9]+(?:-[a-z0-9]+)*)-(\d{4}-\d{2}-\d{2})(?:-(\d+))?\.json$/i
  );
  if (!match) return null;

  const slugEncontrado = match[1].toLowerCase();
  const fecha = match[2];

  let n = 1;
  if (match[3] !== undefined) {
    if (!/^[1-9]\d*$/.test(match[3])) return null;
    n = parseInt(match[3], 10);
  }

  try {
    fechaDia(fecha);
  } catch {
    return null;
  }

  return { slug: slugEncontrado, fecha, n };
}

/**
 * Busca el primer nombre de fichero libre comparando sin distinguir mayúsculas
 * contra el iterable de ocupados.
 */
export function primerNombreLibre(nombre, fecha, ocupados) {
  const conjunto = new Set();
  if (ocupados != null && typeof ocupados[Symbol.iterator] === 'function') {
    for (const item of ocupados) {
      if (typeof item === 'string') {
        conjunto.add(item.toLowerCase());
      }
    }
  }

  let n = 1;
  while (true) {
    const candidato = nombreFichero(nombre, fecha, n);
    if (!conjunto.has(candidato.toLowerCase())) {
      return candidato;
    }
    n++;
  }
}

/**
 * Comprueba si un valor es una cadena no vacía y no formada solo por espacios.
 */
function esTextoNoVacio(v) {
  return typeof v === 'string' && v.trim().length > 0;
}

/**
 * Comprueba si un identificador es válido (texto no vacío o número).
 */
function esIdValido(v) {
  return (
    (typeof v === 'string' || typeof v === 'number') &&
    String(v).trim().length > 0
  );
}

/**
 * Obtiene el texto legible según la clase y documento para slug y vista de usuario.
 * Lanza TypeError si la clase es desconocida.
 */
export function nombreLegible(clase, documento) {
  if (!CLASES.includes(clase)) {
    throw new TypeError(`Clase desconocida: ${clase}`);
  }

  const doc = documento ?? {};

  if (clase === 'misiones') {
    if (esTextoNoVacio(doc.titulo)) return doc.titulo;
    if (esTextoNoVacio(doc.quest?.title)) return doc.quest.title;
    if (esIdValido(doc.id)) return String(doc.id).replace(/_/g, ' ');
    return 'sin nombre';
  }

  if (clase === 'personajes') {
    if (esTextoNoVacio(doc.nombre)) return doc.nombre;
    if (esTextoNoVacio(doc.personaje?.nombre)) return doc.personaje.nombre;
    const id = doc.id ?? doc.personaje?.id;
    if (esIdValido(id)) return String(id);
    return 'sin nombre';
  }

  if (clase === 'partidas') {
    if (esTextoNoVacio(doc.titulo)) return doc.titulo;
    if (esTextoNoVacio(doc.mision?.titulo)) return doc.mision.titulo;
    if (esIdValido(doc.mision?.id)) return String(doc.mision.id).replace(/_/g, ' ');
    if (esIdValido(doc.id)) return String(doc.id).replace(/_/g, ' ');
    return 'sin nombre';
  }

  if (clase === 'campanas') {
    if (esTextoNoVacio(doc.nombre)) return doc.nombre;
    if (esTextoNoVacio(doc.libro?.nombre)) return doc.libro.nombre;
    if (esIdValido(doc.id)) return String(doc.id).replace(/_/g, ' ');
    if (esIdValido(doc.libro?.id)) return String(doc.libro.id).replace(/_/g, ' ');
    return 'sin nombre';
  }

  return 'sin nombre';
}
