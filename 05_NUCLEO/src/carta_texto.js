import { semillaDe } from './carta_generada.js';
import { esDibujoPropio } from './imagenes_propias.js';

const texto = (valor) => valor == null ? '' : String(valor);
const etiqueta = (valor) => { const s = texto(valor).replaceAll('_', ' '); return s ? s[0].toUpperCase() + s.slice(1) : ''; };
function crear(doc, tag, clase, atributos = {}) { const n = doc.createElement(tag); if (clase) n.className = clase; for (const [k, v] of Object.entries(atributos)) if (v != null) n.setAttribute(k, String(v)); return n; }

export function modeloCartaTexto(entrada = {}, catalogo) {
  const tipo = catalogo === 'hechizos' ? 'hechizo' : catalogo === 'equipo' ? 'equipo' : '';
  const id = texto(entrada.id); const nombre = texto(entrada.nombre ?? entrada.id);
  const ruta = entrada.miniatura_estado === 'pendiente' ? null : (entrada.miniatura || entrada.imagenes?.miniatura || null);
  const valorEtiqueta = tipo === 'hechizo' ? entrada.grupo : (entrada.etiqueta_carta || entrada.categoria);
  return { id, nombre, tipo, texto: texto(tipo === 'hechizo' ? entrada.efecto : entrada.texto_carta), ventana: { ruta, estado: ruta ? texto(entrada.miniatura_estado) : null, etiqueta: etiqueta(valorEtiqueta) }, semilla: semillaDe(id) };
}

function manchas(doc, semilla) {
  const capa = crear(doc, 'span', 'ct-manchas', { 'aria-hidden': 'true' }); let x = semilla >>> 0;
  for (let i = 0; i < 18; i += 1) { x = (Math.imul(x, 1664525) + 1013904223) >>> 0; const izq = 3 + (x % 940) / 10; x = (Math.imul(x, 1664525) + 1013904223) >>> 0; const arr = 2 + (x % 960) / 10; const tam = 0.3 + ((x >>> 8) % 8) / 10; capa.append(crear(doc, 'i', '', { style: `left:${izq}%;top:${arr}%;width:${tam}%;height:${tam * 0.72}%` })); }
  return capa;
}

export function dibujarCartaTexto(doc, modelo, opciones = {}) {
  const m = modelo || modeloCartaTexto();
  const carta = crear(doc, 'div', 'carta-texto', { 'data-carta': 'generada', 'data-carta-tipo': m.tipo, 'data-id': m.id, role: 'img', 'aria-label': `Carta de ${m.nombre}`, style: 'container-type:inline-size' });
  carta.append(manchas(doc, m.semilla)); const pergamino = crear(doc, 'div', 'ct-pergamino');
  const titulo = crear(doc, 'strong', 'ct-titulo', { 'data-ct': 'titulo', style: `font-size:${Math.max(4.6, Math.min(8.5, 8.5 * 18 / Math.max(18, m.nombre.length)))}cqw` }); titulo.textContent = m.nombre;
  const ventana = crear(doc, 'div', 'ct-ventana', { 'data-ct': 'ventana' }); let url = null;
  try { url = m.ventana?.ruta ? opciones.urlMiniatura?.(m.ventana.ruta) : null; } catch { url = null; }
  const esPropia = esDibujoPropio(m.ventana?.ruta);
  // Dibujo ENTERO de la carta original (opciones.arte = su dirección, ya resuelta): llena la ventana. Si el dibujo es propio, manda el dibujo propio en color; si no, la miniatura cuadrada se enseña entera dentro de la ventana.
  if (opciones.arte && !esPropia && !String(opciones.arte).toLowerCase().includes('pendiente')) ventana.append(crear(doc, 'img', 'ct-ventana-img ct-ventana-arte', { 'data-miniatura': 'imagen', 'data-arte': 'completo', src: opciones.arte, alt: m.nombre }));
  else if (url && !String(url).toLowerCase().includes('pendiente')) ventana.append(crear(doc, 'img', esPropia ? 'ct-ventana-img ct-ventana-propia' : 'ct-ventana-img', { 'data-miniatura': 'imagen', ...(esPropia ? { 'data-miniatura-propia': 'si' } : {}), src: url, alt: m.nombre }));
  else { const respaldo = crear(doc, 'span', 'ct-ventana-etiqueta', { 'data-miniatura': 'respaldo' }); respaldo.textContent = m.ventana?.etiqueta || ''; ventana.append(respaldo); }
  const cuerpo = crear(doc, 'div', 'ct-texto', { 'data-ct': 'texto' }); cuerpo.textContent = m.texto; const longitud = m.texto.length;
  // Tamaño del texto (cqw = % del ancho de la carta): 6 como las cartas originales y, si el texto es largo, el que cabe en el hueco
  // (medido en un navegador con los 99 hechizos y los 79 objetos reales: el área que ocupa el texto es proporcional a su longitud).
  const tamano = Math.max(3, Math.min(6, Math.sqrt(4400 / Math.max(1, longitud))));
  cuerpo.setAttribute('style', `font-size:${Math.round(tamano * 100) / 100}cqw`);
  pergamino.append(titulo, ventana, cuerpo); carta.append(pergamino); return carta;
}
