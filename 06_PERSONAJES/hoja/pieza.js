import { crearControlador } from './controlador.js';
import { montarHoja } from './hoja.js';

export const area = 'personajes';
let controlador = null;
let funcionUrlImagen = urlImagen;
let apiFicheros = null;

async function leerPorFetch(url) {
  const respuesta = await fetch(url);
  if (!respuesta.ok) throw new Error(`No se pudo cargar el catálogo (${respuesta.status}).`);
  return respuesta.json();
}

export function urlImagen(ruta) {
  if (typeof ruta !== 'string' || ruta.length === 0) return null;
  if (ruta.includes('..') || ruta.includes('\\')) return null;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(ruta)) return null;
  const limpia = ruta.replace(/^\/+/, '');
  if (limpia.length === 0) return null;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(limpia)) return null;
  return `D:/Git/HERO/catalogos/${limpia}`;
}

export async function iniciar(api, opciones = {}) {
  funcionUrlImagen = typeof opciones.urlImagen === 'function' ? opciones.urlImagen : urlImagen;
  apiFicheros = api?.ficheros ?? opciones?.ficheros ?? null;
  let catalogo = null;
  try { catalogo = await api.proveedor?.('catalogos', 1)?.catalogoExtracto?.(); } catch { catalogo = null; }
  if (!catalogo) {
    try { catalogo = await (opciones.leer ?? leerPorFetch)(new URL('../datos/catalogo_extracto.json', import.meta.url).href); }
    catch { catalogo = {}; }
  }
  if (!catalogo || typeof catalogo !== 'object' || Array.isArray(catalogo)) catalogo = {};
  const apiConFicheros = (api && !api.ficheros && apiFicheros) ? { ...api, ficheros: apiFicheros } : api;
  controlador = await crearControlador({ api: apiConFicheros, catalogo, hoy: opciones.hoy, enMision: opciones.enMision });
}

export function montar(raiz, ctx) {
  const url = typeof ctx?.urlImagen === 'function' ? ctx.urlImagen : funcionUrlImagen;
  const ficheros = ctx?.ficheros ?? apiFicheros;
  if (controlador) return montarHoja(raiz, { controlador, ctx, urlImagen: url, ficheros });
  const parrafo = raiz.ownerDocument.createElement('p');
  parrafo.textContent = 'La hoja no está iniciada.';
  raiz.append(parrafo);
  return { desmontar() { raiz.replaceChildren(); } };
}

export function controladorActual() { return controlador; }
