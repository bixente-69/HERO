import { tipoDeCarta, tamanoNombre, modeloCartaGenerada, dibujarCartaGenerada } from './carta_generada.js';
import { modeloCartaTexto, dibujarCartaTexto } from './carta_texto.js';
import { esCartaPropia, esDibujoPropio } from './imagenes_propias.js';

const CATALOGOS_TEXTO = new Set(['hechizos', 'equipo']);
const CATALOGOS_FIGURA = new Set(['enemigos', 'personajes']);
const seguro = (url) => { const s = url == null ? '' : String(url).trim(); return s && !/^(?:javascript|vbscript|data(?!:image\/)):/iu.test(s) && !/[\u0000-\u001f]/u.test(s) ? s : null; };
const esc = (s) => String(s ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
const formatoValido = (v) => Boolean(v) && typeof v === 'object' && [v.carta?.ancho_mm, v.carta?.alto_mm, v.sangrado_mm, v.hoja?.ancho_mm, v.hoja?.alto_mm, v.hoja?.columnas, v.hoja?.filas, v.hoja?.separacion_mm, v.marcas?.largo_mm, v.marcas?.distancia_mm, v.marcas?.grosor_mm, v.imagen?.ancho_px, v.imagen?.alto_px, v.limites?.copias_max, v.limites?.cartas_max].every((n) => Number.isFinite(n) && n >= 0) && v.carta.ancho_mm > 0 && v.carta.alto_mm > 0 && v.hoja.columnas > 0 && v.hoja.filas > 0 && v.limites.copias_max > 0 && v.limites.cartas_max > 0;
const mm = (n) => `${Number(Number(n).toFixed(3))}mm`;

function multiplicar(cartas, copias, max) {
  const salida = [];
  if (typeof copias === 'number' || copias == null) {
    const n = copias == null ? 1 : copias;
    if (!Number.isInteger(n) || n < 1 || n > max) throw new RangeError('Número de copias no permitido.');
    for (const carta of cartas) for (let i = 0; i < n; i += 1) salida.push(carta);
  } else {
    if (typeof copias !== 'object' || Array.isArray(copias)) throw new RangeError('Número de copias no permitido.');
    for (const carta of cartas) {
      const n = copias[carta?.id] ?? 1;
      if (!Number.isInteger(n) || n < 1 || n > max) throw new RangeError('Número de copias no permitido.');
      for (let i = 0; i < n; i += 1) salida.push(carta);
    }
  }
  return salida;
}

function estiloHoja(f, css) {
  const { hoja, marcas } = f;
  return `@page { size: ${mm(hoja.ancho_mm)} ${mm(hoja.alto_mm)}; margin: 0 } html,body{margin:0;padding:0;background:#fff}.cs-hoja{position:relative;width:${mm(hoja.ancho_mm)};height:${mm(hoja.alto_mm)};overflow:hidden;break-after:page;page-break-after:always}.cs-hoja:last-child{break-after:auto;page-break-after:auto}.cs-celda{position:absolute;overflow:hidden}.cs-celda>*{position:absolute;inset:0;width:100%;height:100%;aspect-ratio:auto;border-radius:0}.cs-celda img.carta-real{object-fit:fill}.cs-celda img.carta-propia{object-fit:contain;background:#0f0d13}.cs-marca{position:absolute;background:${marcas.color}}${css || ''}`;
}

function marcasDeCarta(x, y, w, h, datos) {
  const { largo_mm: l, distancia_mm: d, grosor_mm: g } = datos; const r = [];
  for (const [cx, cy, lado, vertical] of [[x,y,-1,-1],[x+w,y,1,-1],[x,y+h,-1,1],[x+w,y+h,1,1]]) {
    const hx = lado < 0 ? cx - d - l : cx + d; const vy = vertical < 0 ? cy - d - l : cy + d;
    r.push([hx, cy - g / 2, l, g], [cx - g / 2, vy, g, l]);
  }
  return r;
}

export function crearCartas({ leer, leerTexto, base } = {}) {
  const baseNucleo = new URL(base ?? new URL('../', import.meta.url));
  const leerJson = typeof leer === 'function' ? leer : async (url) => { const r = await fetch(url); if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); };
  const leerCss = typeof leerTexto === 'function' ? leerTexto : async (url) => { const r = await fetch(url); if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.text(); };
  let valorFormato = null; let carga = null; let indiceArte = null;
  // Dibujos ENTEROS de las cartas originales de hechizos y equipo (05_catalogos/imagenes/arte_cartas/indice.json). Si no está, las cartas usan su miniatura.
  const cargarArte = () => Promise.resolve().then(() => leerJson(new URL('D:/Git/HERO/catalogos/imagenes/arte_cartas/indice.json', baseNucleo).href))
    .then((d) => { indiceArte = d && d.formato === 'deshero_arte_cartas' && d.entradas && typeof d.entradas === 'object' ? d.entradas : null; }).catch(() => { indiceArte = null; });
  function cargar() { if (!carga) carga = Promise.resolve().then(() => leerJson(new URL('datos/cartas_formato.json', baseNucleo).href)).then((v) => { valorFormato = formatoValido(v) ? v : null; }).catch(() => { valorFormato = null; }).then(() => cargarArte()).then(() => valorFormato); return carga; }
  /** Ruta (relativa a los catálogos) del dibujo entero de un hechizo o de un objeto, o null si no se tiene. */
  function arteDe(catalogo, id) {
    const lista = (catalogo === 'hechizos' || catalogo === 'equipo') && indiceArte && Object.prototype.hasOwnProperty.call(indiceArte, catalogo) ? indiceArte[catalogo] : null;
    const e = lista && typeof id === 'string' && Object.prototype.hasOwnProperty.call(lista, id) ? lista[id] : null;
    return e && /^[a-z0-9_]+\.png$/u.test(e.archivo ?? '') ? `imagenes/arte_cartas/${e.archivo}` : null;
  }
  const formato = () => valorFormato;
  const cssDeCartas = () => Promise.all(['src/carta_generada.css', 'src/carta_texto.css'].map((ruta) => Promise.resolve(leerCss(new URL(ruta, baseNucleo).href)))).then((x) => x.join('\n'));

  function cartaDe(entrada = {}, { catalogo } = {}) {
    const id = entrada.id == null ? '' : String(entrada.id); const nombre = entrada.nombre ?? entrada.id ?? '';
    const variante = CATALOGOS_FIGURA.has(catalogo) ? 'figura' : (catalogo === 'hechizos' ? 'hechizo' : (catalogo === 'equipo' ? 'equipo' : 'otra'));
    const rutaPropia = esCartaPropia(entrada.carta) ? entrada.carta : (esCartaPropia(entrada.imagenes?.carta_anverso) ? entrada.imagenes.carta_anverso : null);
    if (rutaPropia) {
      return { clase: 'real', propia: true, variante, id, nombre, ruta: rutaPropia, modelo: CATALOGOS_TEXTO.has(catalogo) ? modeloCartaTexto(entrada, catalogo) : (CATALOGOS_FIGURA.has(catalogo) ? modeloCartaGenerada(entrada) : null), congelada: false };
    }
    if (!CATALOGOS_FIGURA.has(catalogo) && !CATALOGOS_TEXTO.has(catalogo)) return null;
    if (CATALOGOS_TEXTO.has(catalogo)) return { clase: 'generada', variante: catalogo === 'hechizos' ? 'hechizo' : 'equipo', id, nombre, ruta: null, modelo: modeloCartaTexto(entrada, catalogo) };
    const ruta = entrada.carta || entrada.imagenes?.carta_anverso || null;
    const real = ruta && entrada.carta_estado !== 'pendiente' && !String(ruta).toLowerCase().includes('pendiente');
    return { clase: real ? 'real' : 'generada', variante: 'figura', id, nombre, ruta: real ? ruta : null, modelo: modeloCartaGenerada(entrada), congelada: Boolean(real && entrada.carta_estado === 'generada') };
  }

  function dibujarCarta(doc, carta, opciones = {}) {
    const proporcion = opciones.formato?.carta ? `${opciones.formato.carta.ancho_mm} / ${opciones.formato.carta.alto_mm}` : null;
    if (carta.clase === 'real') {
      const esPropia = Boolean(carta.propia || esCartaPropia(carta.ruta));
      const n = doc.createElement('img'); n.className = esPropia ? 'carta-real carta-propia' : 'carta-real';
      const attrs = { 'data-carta': 'real', ...(esPropia ? { 'data-carta-propia': 'si' } : {}), 'data-carta-tipo': carta.variante, 'data-id': carta.id, src: seguro(opciones.urlCarta?.(carta.ruta) ?? carta.ruta) || '', alt: `Carta de ${carta.nombre}` };
      for (const [k,v] of Object.entries(attrs)) n.setAttribute(k, String(v));
      if (proporcion) n.setAttribute('style', `--carta-proporcion: ${proporcion}`); return n;
    }
    const n = carta.variante === 'figura' ? dibujarCartaGenerada(doc, carta.modelo, { ...opciones, urlMiniatura: (r) => seguro(opciones.urlMiniatura?.(r) ?? r), urlGrafico: (r) => seguro(opciones.urlGrafico?.(r)) }) : dibujarCartaTexto(doc, carta.modelo, { ...opciones, urlMiniatura: (r) => seguro(opciones.urlMiniatura?.(r) ?? r), arte: opciones.arte ?? (esDibujoPropio(carta.modelo?.ventana?.ruta) ? null : (() => { const r = arteDe(carta.variante === 'hechizo' ? 'hechizos' : 'equipo', carta.id); return r ? seguro(opciones.urlMiniatura?.(r) ?? r) : null; })()) });
    if (proporcion) n.setAttribute('style', `${n.getAttribute('style') || ''};--carta-proporcion: ${proporcion}`); return n;
  }

  function hojaDeCartas(cartas, opciones = {}) {
    const f = opciones.formato; if (!f || !Array.isArray(cartas) || cartas.length === 0) throw new RangeError('Faltan cartas o formato.');
    const todas = multiplicar(cartas, opciones.copias, f.limites.copias_max); if (todas.length > f.limites.cartas_max) throw new RangeError('Demasiadas cartas.');
    const capacidad = f.hoja.columnas * f.hoja.filas; const hojas = Math.ceil(todas.length / capacidad); const partes = [];
    const { ancho_mm:w, alto_mm:h } = f.carta, b = f.sangrado_mm, s = f.hoja.separacion_mm;
    const mx = (f.hoja.ancho_mm - f.hoja.columnas*w - (f.hoja.columnas-1)*s)/2; const my = (f.hoja.alto_mm - f.hoja.filas*h - (f.hoja.filas-1)*s)/2;
    for (let p = 0; p < hojas; p += 1) { const lote = todas.slice(p*capacidad,(p+1)*capacidad); const contenido = [];
      lote.forEach((c,k) => { const col=k%f.hoja.columnas, fila=Math.floor(k/f.hoja.columnas), x=mx+col*(w+s), y=my+fila*(h+s); const nodo=dibujarCarta(opciones.documento,c,{...opciones,formato:f}); contenido.push(`<div class="cs-celda" data-celda="${k}" data-carta-id="${esc(c.id)}" data-columna="${col}" data-fila="${fila}" style="left:${mm(x-b)};top:${mm(y-b)};width:${mm(w+2*b)};height:${mm(h+2*b)}">${nodo.outerHTML}</div>`); if(opciones.marcas!==false) for(const [a,z,an,al] of marcasDeCarta(x,y,w,h,f.marcas)) contenido.push(`<i class="cs-marca" style="left:${mm(a)};top:${mm(z)};width:${mm(an)};height:${mm(al)}"></i>`); });
      partes.push(`<section class="cs-hoja" data-hoja="${p+1}" data-cartas="${lote.length}">${contenido.join('')}</section>`); }
    const origen = seguro(opciones.origen); const baseTag = origen && /^https?:\/\//iu.test(origen) ? `<base href="${esc(origen.replace(/\/+$/u,''))}/">` : '';
    return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${esc(opciones.titulo || '')}</title>${baseTag}<style>${estiloHoja(f, opciones.css)}</style></head><body data-cartas-hoja="${hojas}">${partes.join('')}</body></html>`.replace(/\bon([a-z][a-z0-9_-]*)=/giu, 'on$1&#61;');
  }

  function paginaDeCarta(carta, opciones = {}) { const f=opciones.formato; if(!f) throw new RangeError('Falta el formato.'); const nodo=dibujarCarta(opciones.documento,carta,{...opciones,formato:f}); const origen=seguro(opciones.origen); const baseTag=origen && /^https?:\/\//iu.test(origen) ? `<base href="${esc(origen.replace(/\/+$/u,''))}/">` : ''; return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${esc(opciones.titulo || carta.nombre || '')}</title>${baseTag}<style>@page { size: ${f.imagen.ancho_px}px ${f.imagen.alto_px}px; margin: 0 } html,body{margin:0;width:${f.imagen.ancho_px}px;height:${f.imagen.alto_px}px;overflow:hidden}${opciones.css || ''}body>*{width:100%;height:100%;border-radius:0}img.carta-propia{object-fit:contain;background:#0f0d13}</style></head><body>${nodo.outerHTML}</body></html>`.replace(/\bon([a-z][a-z0-9_-]*)=/giu, 'on$1&#61;'); }
  return { cargar, formato, arteDe, cssDeCartas,tipoDeCarta, tamanoNombre, modeloCartaGenerada, dibujarCartaGenerada, modeloCartaTexto, dibujarCartaTexto, cartaDe, dibujarCarta, hojaDeCartas, paginaDeCarta };
}

export { tipoDeCarta, tamanoNombre, modeloCartaGenerada, dibujarCartaGenerada, modeloCartaTexto, dibujarCartaTexto };
