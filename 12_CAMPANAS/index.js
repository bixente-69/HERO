/**
 * 12_CAMPANAS/index.js
 * Punto de entrada de la pieza campanas@1 (A8g).
 * El núcleo invoca iniciar(api) y, al abrir el área campanas, montar(raiz, ctx).
 */

import { crearControladorCampanas } from './controlador/campanas.js';
import { dibujar } from './pantalla/vistas.js';
import { urlsKit } from '../05_NUCLEO/src/urls_kit.js';

export const area = 'campanas';

let controlador = null;
let apiPieza = null;

async function leerPorFetch(url) {
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`HTTP ${resp.status} al leer ${url}`);
  const texto = await resp.text();
  try {
    return JSON.parse(texto);
  } catch {
    return texto;
  }
}

/**
 * Inicia la pieza de campañas y registra controladores, proveedores y escuchas.
 * @param {object} api - API inyectada por el núcleo.
 * @param {object} [opciones={}] - Opciones de prueba: { almacen, ficheros, bus, leer, catalogo, ahora, personajesApi }.
 */
export async function iniciar(api, opciones = {}) {
  apiPieza = api;

  let catalogo = opciones.catalogo;
  if (!catalogo) {
    try {
      catalogo = await api?.proveedor?.('catalogos', 1)?.catalogoExtracto?.();
    } catch (_) {}
  }
  if (!catalogo) {
    try {
      const rutaCatalogo = new URL('../06_PERSONAJES/datos/catalogo_extracto.json', import.meta.url).href;
      catalogo = await (opciones.leer ?? leerPorFetch)(rutaCatalogo);
    } catch (_) {
      catalogo = {};
    }
  }

  controlador = crearControladorCampanas({
    almacen: opciones.almacen ?? api?.almacen,
    ficheros: opciones.ficheros ?? api?.ficheros,
    bus: opciones.bus ?? api?.bus,
    leer: opciones.leer ?? leerPorFetch,
    catalogo,
    ahora: opciones.ahora,
    personajesApi: opciones.personajesApi,
    propias: opciones.propias ?? api?.propias,
  });

  const proveedor = {
    paqueteDeMision: (libroId, orden) => controlador?.paqueteDeMision(libroId, orden),
    libro: (libroId) => controlador?.libro(libroId),
    personajesDeCampana: (libroId) => controlador?.personajesDeCampana(libroId),
  };

  if (typeof api?.registrarProveedor === 'function') {
    api.registrarProveedor('campanas', 1, proveedor);
  }
  if (typeof api?.proveedor === 'function') {
    try {
      api.proveedor('campanas', 1, proveedor);
    } catch (_) {}
  }

  const bus = opciones.bus ?? api?.bus;
  if (bus && typeof bus.escuchar === 'function') {
    bus.escuchar('campana_heroes_unidos', async (payload) => {
      try {
        if (!payload?.libro) return;
        await controlador?.fotografiar(payload.libro, payload.mision);
        await controlador?.registrarHeroes(payload.libro, payload.heroes, { entrada: payload.mision });
        await controlador?.marcarLanzada(payload.libro, { orden: payload.mision, partida: payload.partida });
      } catch (_) {}
    });

    bus.escuchar('campana_mision_cerrada', async (payload) => {
      try {
        if (!payload?.libro) return;
        await controlador?.recibirResultado(payload);
      } catch (_) {}
    });
  }
}

/**
 * Monta la interfaz de campañas en el elemento raíz según ctx.parametros().sub.
 * @param {Element|object} raiz - Contenedor DOM donde montar la vista.
 * @param {object} ctx - Contexto de navegación de la pieza.
 * @returns {{ desmontar: Function }}
 */
export function montar(raiz, ctx) {
  const sub = ctx?.parametros?.()?.sub ?? '';
  const urlGrafico = typeof ctx?.urlGrafico === 'function'
    ? ctx.urlGrafico
    : ((nombre) => apiPieza?.graficos?.grafico?.(nombre) ?? null);
  const urlMiniatura = typeof ctx?.urlMiniatura === 'function'
    ? ctx.urlMiniatura
    : ((ref) => {
        if (!ref) return null;
        if (typeof ref === 'string' && (ref.startsWith('/') || ref.startsWith('http'))) return ref;
        const texto = String(ref).trim().replace(/^\/+/, '');
        if (!texto || texto.includes('..') || texto.includes('\\')) return null;
        if (/^(?:miniaturas|imagenes)\//i.test(texto)) return `/HERO/catalogos/${texto}`;
        const limpio = texto.replace(/\.png$/i, '');
        return urlsKit.miniatura(limpio);
      });

  let ctxVista = ctx;
  if (ctx && typeof ctx === 'object') {
    try {
      if (typeof ctx.urlGrafico !== 'function') ctx.urlGrafico = urlGrafico;
      if (typeof ctx.urlMiniatura !== 'function') ctx.urlMiniatura = urlMiniatura;
      ctxVista = ctx;
    } catch (_) {
      ctxVista = { ...ctx, urlGrafico, urlMiniatura };
    }
  } else {
    ctxVista = { urlGrafico, urlMiniatura };
  }

  // «‹ Volver» de la barra de la app (decisión 142): las pantallas de Campañas son rutas (la barra ya vuelve a la anterior); lo único que se
  // cierra «por dentro» son las preguntas de «¿borrar?», que la vista que las tiene abierta anuncia con `registrarPasoAtras`.
  let pasoAtrasVista = null;
  const registrarPasoAtras = (fn) => {
    pasoAtrasVista = fn;
    return () => { if (pasoAtrasVista === fn) pasoAtrasVista = null; };
  };
  try { ctxVista.registrarPasoAtras = registrarPasoAtras; } catch (_) { ctxVista = { ...ctxVista, registrarPasoAtras }; }
  const bajaVolver = ctx?.registrarVolver?.(() => {
    try { return pasoAtrasVista?.() === true; } catch (_) { return false; }
  });
  const montaje = dibujar(sub, raiz, ctxVista, controlador);
  if (montaje && typeof montaje.desmontar === 'function') {
    const desmontarVista = montaje.desmontar;
    montaje.desmontar = function desmontarConBaja(...args) {
      if (typeof bajaVolver === 'function') bajaVolver();
      return desmontarVista.apply(this, args);
    };
  }
  return montaje;
}

/**
 * Devuelve la instancia actual del controlador de campañas.
 * @returns {object|null}
 */
export function controladorActual() {
  return controlador;
}

// ---- Contrato de proveedor campanas@1 para 07_JUGAR ----
export async function paqueteDeMision(libroId, orden) {
  return controlador?.paqueteDeMision(libroId, orden);
}

export async function libro(libroId) {
  return controlador?.libro(libroId);
}

export async function personajesDeCampana(libroId) {
  return controlador?.personajesDeCampana(libroId);
}

export async function borrarPropia(id) {
  return controlador?.borrarPropia(id);
}

export async function reiniciarMision(libroId) {
  return controlador?.reiniciarMision(libroId);
}

// ---- Exportaciones del controlador y la lógica pura (A8g) ----
export { crearControladorCampanas, crearControladorCampanas as crearControlador } from './controlador/campanas.js';
export * from './logica/constantes.js';
export * from './logica/catalogo_campanas.js';
export {
  crearLibro,
  validarLibro,
  heroesActivos,
  registrarHeroes,
  reconciliar,
  marcarLanzada,
  deshacerLanzada,
  recibirResultado,
  idNuevoLibro,
  formatearFechaEspanola,
  heroeSinEstrenar,
  tomarFoto,
  volverAFoto,
} from './logica/libro.js';
export * from './logica/fin_mision.js';
export { pasarPorPueblo } from './logica/pueblo.js';
export * from './logica/avance.js';
export * from './logica/archivo.js';
export * from './logica/tiendas.js';
