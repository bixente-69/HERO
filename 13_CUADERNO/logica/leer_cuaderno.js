// Lee el cuaderno de juego (CUADERNO_DE_JUEGO.md) y lo convierte en datos para dibujarlo.
// Solo entiende el Markdown sencillo que usa el cuaderno: títulos (#, ##, ###), párrafos, listas (- y 1.),
// citas (>), tablas (| a | b |), **negrita**, *cursiva* o _cursiva_, `código` y [enlaces](#seccion).
// Comentarios HTML con significado:
//   <!-- cuaderno: actualizado AAAA-MM-DD · app X.Y.Z -->   (al principio: fecha y versión)
//   <!-- para: ambos | deshero | herodes -->                (justo debajo del título ## de una sección)
// No usa el DOM: devuelve objetos. Así se puede probar sin navegador.

export const JUEGOS = ['deshero', 'herodes'];

/** Convierte un título en un id estable para enlazar (#trampas, #los-heroes-de-deshero…). */
export function idDeTitulo(titulo) {
  return String(titulo ?? '')
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'seccion';
}

/** Trozos de una línea: [{t:'texto'|'negrita'|'cursiva'|'codigo'|'enlace', v, destino?}]. */
export function trozosEnLinea(texto) {
  const trozos = [];
  const patron = /(\*\*([^*]+)\*\*)|(`([^`]+)`)|(\[([^\]]+)\]\(([^)\s]+)\))|(\*([^*\s][^*]*)\*)|((?<![\p{L}\p{N}])_([^_]+)_(?![\p{L}\p{N}]))/gu;
  let ultimo = 0;
  for (const m of String(texto ?? '').matchAll(patron)) {
    if (m.index > ultimo) trozos.push({ t: 'texto', v: texto.slice(ultimo, m.index) });
    if (m[1]) trozos.push({ t: 'negrita', v: m[2] });
    else if (m[3]) trozos.push({ t: 'codigo', v: m[4] });
    else if (m[5]) trozos.push({ t: 'enlace', v: m[6], destino: m[7] });
    else if (m[8]) trozos.push({ t: 'cursiva', v: m[9] });
    else if (m[10]) trozos.push({ t: 'cursiva', v: m[11] });
    ultimo = m.index + m[0].length;
  }
  if (ultimo < String(texto ?? '').length) trozos.push({ t: 'texto', v: texto.slice(ultimo) });
  return trozos;
}

/** Texto plano de una lista de trozos (para buscar). */
function textoDe(trozos) {
  return trozos.map((x) => x.v).join('');
}

function celdas(linea) {
  return linea.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
}

/**
 * Lee el texto del cuaderno.
 * @returns {{ titulo, actualizado, version, intro: Array, secciones: Array<{id, titulo, para, bloques, texto}> }}
 */
export function leerCuaderno(textoMd) {
  const lineas = String(textoMd ?? '').replace(/\r\n?/g, '\n').split('\n');
  const resultado = { titulo: 'Cuaderno de juego', actualizado: null, version: null, intro: [], secciones: [] };
  let actual = null; // sección abierta
  let parrafo = [];
  let lista = null;
  let tabla = null;
  let cita = [];

  const destino = () => (actual ? actual.bloques : resultado.intro);
  const cerrar = () => {
    if (parrafo.length) { destino().push({ tipo: 'p', trozos: trozosEnLinea(parrafo.join(' ')) }); parrafo = []; }
    if (lista) { destino().push(lista); lista = null; }
    if (tabla) { destino().push(tabla); tabla = null; }
    if (cita.length) { destino().push({ tipo: 'cita', trozos: trozosEnLinea(cita.join(' ')) }); cita = []; }
  };

  for (const crudo of lineas) {
    const linea = crudo.replace(/\s+$/, '');
    const comentario = linea.trim().match(/^<!--\s*(.*?)\s*-->$/);
    if (comentario) {
      const dentro = comentario[1];
      const meta = dentro.match(/^cuaderno:\s*(.*)$/i);
      if (meta) {
        const fecha = meta[1].match(/actualizado\s+(\d{4}-\d{2}-\d{2})/i);
        const ver = meta[1].match(/app\s+(\d+\.\d+\.\d+)/i);
        if (fecha) resultado.actualizado = fecha[1];
        if (ver) resultado.version = ver[1];
      }
      const para = dentro.match(/^para:\s*([a-z]+)/i);
      if (para && actual) actual.para = para[1].toLowerCase();
      continue;
    }
    const titulo = linea.match(/^(#{1,3})\s+(.*)$/);
    if (titulo) {
      cerrar();
      const nivel = titulo[1].length;
      if (nivel === 1) resultado.titulo = titulo[2].trim();
      else if (nivel === 2) {
        actual = { id: idDeTitulo(titulo[2]), titulo: titulo[2].trim(), para: 'ambos', bloques: [] };
        resultado.secciones.push(actual);
      } else destino().push({ tipo: 'h3', trozos: trozosEnLinea(titulo[2].trim()) });
      continue;
    }
    if (!linea.trim()) { cerrar(); continue; }

    if (/^\s*\|/.test(linea)) {
      if (parrafo.length || lista || cita.length) cerrar();
      if (/^\s*\|[\s:|-]+\|\s*$/.test(linea)) continue; // la raya de debajo de la cabecera
      const fila = celdas(linea).map(trozosEnLinea);
      if (!tabla) tabla = { tipo: 'tabla', cabecera: fila, filas: [] };
      else tabla.filas.push(fila);
      continue;
    }
    const cuenta = linea.match(/^(\s*)(?:[-*]|(\d+)\.)\s+(.*)$/);
    if (cuenta) {
      if (parrafo.length || tabla || cita.length) cerrar();
      const ordenada = cuenta[2] !== undefined;
      const sangria = cuenta[1].length;
      if (lista && sangria >= 2 && lista.elementos.length) {
        const padre = lista.elementos[lista.elementos.length - 1];
        padre.sub ??= { tipo: ordenada ? 'ol' : 'ul', elementos: [] };
        padre.sub.elementos.push({ trozos: trozosEnLinea(cuenta[3]) });
        continue;
      }
      if (lista && lista.tipo !== (ordenada ? 'ol' : 'ul')) cerrar();
      lista ??= { tipo: ordenada ? 'ol' : 'ul', elementos: [] };
      lista.elementos.push({ trozos: trozosEnLinea(cuenta[3]) });
      continue;
    }
    const enCita = linea.match(/^\s*>\s?(.*)$/);
    if (enCita) {
      if (parrafo.length || lista || tabla) cerrar();
      cita.push(enCita[1]);
      continue;
    }
    if (lista && /^\s{2,}\S/.test(crudo)) {
      // continuación de un elemento de lista
      const ult = lista.elementos[lista.elementos.length - 1];
      ult.trozos.push({ t: 'texto', v: ' ' }, ...trozosEnLinea(linea.trim()));
      continue;
    }
    if (lista || tabla || cita.length) cerrar();
    parrafo.push(linea.trim());
  }
  cerrar();

  for (const s of resultado.secciones) s.texto = textoDeBloques(s.bloques, s.titulo);
  return resultado;
}

function textoDeBloques(bloques, titulo = '') {
  const partes = [titulo];
  for (const b of bloques) {
    if (b.trozos) partes.push(textoDe(b.trozos));
    if (b.elementos) for (const e of b.elementos) {
      partes.push(textoDe(e.trozos));
      if (e.sub) for (const s of e.sub.elementos) partes.push(textoDe(s.trozos));
    }
    if (b.tipo === 'tabla') for (const fila of [b.cabecera, ...b.filas]) partes.push(fila.map(textoDe).join(' '));
  }
  return partes.join('\n');
}

/** Quita acentos y pasa a minúsculas, para buscar sin que importen las tildes. */
export function normalizar(texto) {
  return String(texto ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/**
 * Secciones que se ven con un filtro de juego ('todo' | 'deshero' | 'herodes') y una búsqueda.
 * Una sección «ambos» vale para los dos juegos.
 */
export function seccionesVisibles(cuaderno, { juego = 'todo', buscar = '' } = {}) {
  const palabras = normalizar(buscar).split(/\s+/).filter(Boolean);
  return (cuaderno?.secciones ?? []).filter((s) => {
    if (juego !== 'todo' && s.para !== 'ambos' && s.para !== juego) return false;
    if (!palabras.length) return true;
    const texto = normalizar(s.texto);
    return palabras.every((p) => texto.includes(p));
  });
}

/** Fecha AAAA-MM-DD → DD/MM/AAAA. */
export function fechaLlana(iso) {
  const m = String(iso ?? '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}
