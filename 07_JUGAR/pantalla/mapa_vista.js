/**
 * 07_JUGAR/pantalla/mapa_vista.js
 * Vista del mapa de juego: tablero real de HeroQuest (rejilla HTML+CSS Grid),
 * muros exactos, niebla semitransparente, zoom continuo, gestos táctiles y visor.
 * Sin DOM global, sin red, sin node:, sin innerHTML, sin querySelector.
 */

import { t, textoMotivo } from './textos.js';
import { NOMBRES_SUELO } from '../controlador/suelos.js';
import { esCartaPropia, esDibujoPropio } from '../../05_NUCLEO/src/imagenes_propias.js';

/** Lo que tapan en el móvil la ventana de juego sin agrandar (abajo) y los botones de zoom (a la derecha), en px. */
const TAPADO_MOVIL = Object.freeze({ abajo: 120, derecha: 64 });

const RE_CASILLA = /^([A-Z])([1-9][0-9]?)$/;

/**
 * Hash numérico estable para calcular matices y colores deterministas.
 * @param {string} str
 * @returns {number}
 */
export function hashString(str) {
  let hash = 0;
  if (!str || typeof str !== 'string') return 0;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) - hash) + str.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

function nombreCatalogoFigura(f, opciones, opcionesExtra) {
  if (!f?.ref) return null;
  const ctrl = opcionesExtra?.controlador ?? opciones?.controlador;
  if (typeof ctrl?.entrada === 'function') {
    const nom = ctrl.entrada(f.ref)?.nombre;
    if (nom) return nom;
  }
  if (typeof opciones?.entrada === 'function') {
    const nom = opciones.entrada(f.ref)?.nombre;
    if (nom) return nom;
  }
  return null;
}

function nombreElementoMapa(controlador, item) {
  if (item?.nombre) return item.nombre;
  if (item?.ref && typeof controlador?.entrada === 'function') {
    const ent = controlador.entrada(item.ref);
    if (ent?.nombre) return ent.nombre;
  }
  return '';
}

/**
 * Crea el respaldo gráfico para una figura sin imagen válida (.figura-respaldo).
 * @param {object} doc - Documento DOM mínimo.
 * @param {object} f - Datos de la figura.
 * @param {object} [opciones={}] - Opciones con posible acceso al catálogo.
 * @returns {object} Nodo con clase .figura-respaldo
 */
export function crearRespaldoFigura(doc, f, opciones = {}) {
  const cont = doc.createElement('div');
  const bandoClase = f?.bando ? `bando-${f.bando}` : 'bando-heroe';
  cont.className = `figura-respaldo ${bandoClase}`;
  const hVal = hashString(f?.ref || f?.id);
  const hueDeg = hVal % 360;
  cont.setAttribute('style', `--respaldo-hue: ${hueDeg}deg;`);

  const letrasSpan = doc.createElement('span');
  letrasSpan.setAttribute('data-valor', 'respaldo-letras');
  letrasSpan.className = 'respaldo-letras';
  const nombre = f?.nombre || nombreCatalogoFigura(f, opciones) || '?';
  const palabras = nombre.trim().split(/\s+/);
  let letras = '';
  if (palabras.length >= 2) {
    letras = (palabras[0].charAt(0) + palabras[1].charAt(0)).toUpperCase();
  } else {
    letras = nombre.slice(0, 2).toUpperCase();
  }
  letrasSpan.textContent = letras;
  if (letras.length === 1) {
    letrasSpan.setAttribute('data-letras', '1');
    letrasSpan.classList.add('letras-1');
    cont.setAttribute('data-letras', '1');
  } else {
    letrasSpan.setAttribute('data-letras', '2');
    letrasSpan.classList.add('letras-2');
    cont.setAttribute('data-letras', '2');
  }
  cont.append(letrasSpan);

  const selloSpan = doc.createElement('span');
  selloSpan.setAttribute('data-valor', 'respaldo-sello');
  selloSpan.className = 'respaldo-sello';
  const sello = f?.bando === 'heroe' ? '🛡' : (f?.bando === 'aliado' ? '⚔' : '💀');
  selloSpan.textContent = sello;
  cont.append(selloSpan);

  return cont;
}

/**
 * Crea el gráfico de una figura (imagen con fallback a respaldo o respaldo directo).
 * Establece data-miniatura="imagen|respaldo" en el contenedor proporcionado.
 * Usa exactamente la misma función y los mismos datos del modelo (f.miniatura, f.miniatura_estado).
 * @param {object} doc - Documento DOM mínimo.
 * @param {object} f - Datos de la figura del modelo (id, ref, nombre, bando, miniatura, miniatura_estado, etc.).
 * @param {object} opciones - { urlMiniatura, ... }
 * @param {object} [opcionesExtra] - { claseImg, contenedor }
 * @returns {object} Nodo DOM (<img> o elemento .figura-respaldo).
 */
export function crearGraficoFigura(doc, f, opciones = {}, opcionesExtra = {}) {
  const tieneMiniaturaValida = Boolean(f && f.miniatura_estado !== 'pendiente' && f.miniatura);
  let url = null;
  if (tieneMiniaturaValida && typeof opciones?.urlMiniatura === 'function') {
    url = opciones.urlMiniatura(f.miniatura);
  }

  const contenedor = opcionesExtra?.contenedor || null;
  const claseImg = opcionesExtra?.claseImg || 'figura-img';
  const opcRespaldo = opcionesExtra?.controlador ? { ...opciones, controlador: opcionesExtra.controlador } : opciones;

  if (url) {
    if (contenedor && typeof contenedor.setAttribute === 'function') {
      contenedor.setAttribute('data-miniatura', 'imagen');
    }
    const img = doc.createElement('img');
    img.className = claseImg;
    img.setAttribute('src', url);
    img.setAttribute('alt', f?.nombre || nombreCatalogoFigura(f, opciones, opcionesExtra) || t('figura_sin_nombre', {}, 'Figura sin nombre'));
    img.addEventListener('error', () => {
      if (contenedor && typeof contenedor.setAttribute === 'function') {
        contenedor.setAttribute('data-miniatura', 'respaldo');
      }
      const respaldo = crearRespaldoFigura(doc, f, opcRespaldo);
      if (contenedor) {
        if (typeof contenedor.replaceChildren === 'function') {
          const otrosHijos = Array.from(contenedor.children || []).filter((c) => c !== img); // HTMLCollection no tiene .filter (fallo real al fallar una imagen)
          contenedor.replaceChildren(respaldo, ...otrosHijos);
        } else {
          if (typeof img.remove === 'function') img.remove();
          contenedor.append(respaldo);
        }
      } else if (typeof img.replaceWith === 'function') {
        img.replaceWith(respaldo);
      } else if (img.parentNode && typeof img.parentNode.replaceChild === 'function') {
        img.parentNode.replaceChild(respaldo, img);
      }
    });
    return img;
  }

  if (contenedor && typeof contenedor.setAttribute === 'function') {
    contenedor.setAttribute('data-miniatura', 'respaldo');
  }
  return crearRespaldoFigura(doc, f, opcRespaldo);
}

/**
 * Formatea una referencia con guiones bajos a texto legible con primera letra mayúscula.
 * @param {string} ref
 * @returns {string}
 */
function formatoRefLegible(ref) {
  if (!ref || typeof ref !== 'string') return '';
  const conEspacios = ref.replace(/_/g, ' ');
  return conEspacios.charAt(0).toUpperCase() + conEspacios.slice(1);
}

function urlDibujoPropio(item, opciones) {
  if (!item || item.miniatura_estado === 'pendiente' || !esDibujoPropio(item.miniatura)) return null;
  return typeof opciones?.urlMiniatura === 'function' ? opciones.urlMiniatura(item.miniatura) : null;
}

/**
 * Parsea una posición (p. ej. 'K10') a { col, fila }.
 * @param {string} pos
 * @returns {{col: number, fila: number}|null}
 */
export function parseCoord(pos) {
  if (typeof pos !== 'string') return null;
  const m = RE_CASILLA.exec(pos);
  if (!m) return null;
  return { col: m[1].charCodeAt(0) - 64, fila: Number(m[2]) };
}

/**
 * Calcula el rectángulo envolvente (en coordenadas y píxeles) para una lista de posiciones.
 * Función pura exportada para centrado y enfoque óptimo del mapa sobre figuras relevantes.
 * @param {Array<string|object>} posiciones - Lista de casillas (p. ej. ['A1', 'C4']) u objetos con pos/col/fila.
 * @param {object} [opciones] - { celda: number }
 * @returns {object|null} Rectángulo con bounds y centro, o null si no hay posiciones válidas.
 */
export function rectanguloDeEnfoque(posiciones, opciones = {}) {
  const celda = Number(opciones.celda ?? opciones.celdaPx ?? 48) || 48;
  if (!Array.isArray(posiciones) || posiciones.length === 0) {
    return null;
  }
  const coords = [];
  for (const item of posiciones) {
    if (!item) continue;
    let c = null;
    if (typeof item === 'string') {
      c = parseCoord(item);
    } else if (typeof item === 'object') {
      if (typeof item.col === 'number' && typeof item.fila === 'number') {
        c = { col: item.col, fila: item.fila };
      } else if (item.pos) {
        c = parseCoord(item.pos);
      }
    }
    if (c) coords.push(c);
  }
  if (coords.length === 0) return null;

  let minCol = Infinity;
  let maxCol = -Infinity;
  let minFila = Infinity;
  let maxFila = -Infinity;

  for (const c of coords) {
    if (c.col < minCol) minCol = c.col;
    if (c.col > maxCol) maxCol = c.col;
    if (c.fila < minFila) minFila = c.fila;
    if (c.fila > maxFila) maxFila = c.fila;
  }

  const celdasAncho = maxCol - minCol + 1;
  const celdasAlto = maxFila - minFila + 1;

  const left = (minCol - 1) * celda;
  const top = (minFila - 1) * celda;
  const right = maxCol * celda;
  const bottom = maxFila * celda;
  const ancho = right - left;
  const alto = bottom - top;

  const centroX = (left + right) / 2;
  const centroY = (top + bottom) / 2;

  return {
    minCol,
    maxCol,
    minFila,
    maxFila,
    celdasAncho,
    celdasAlto,
    x: left,
    y: top,
    left,
    top,
    right,
    bottom,
    ancho,
    alto,
    centroX,
    centroY,
  };
}

/**
 * Dibuja la zona del mapa de juego.
 * @param {object} doc - Documento DOM mínimo.
 * @param {object} params - Configuración y callbacks.
 * @returns {object} Nodo data-zona="mapa"
 */
export function dibujarZonaMapa(doc, {
  mapa,
  sit,
  vista = { celda: 'todo', scrollLeft: 0, scrollTop: 0, centrarEn: null },
  posActiva = null,
  reveladasPrevias = null,
  modoSeleccion = null,
  figuraSeleccionadaDetalle = null,
  verCartaDetalle = false,
  opciones = {},
  controlador,
  avisoMover = null,
  onLimpiarAvisoMover,
  onVista,
  onCentrado,
  onCeldaClick,
  onFiguraClick,
  onVerCarta,
  seguirEn = null,
  onSeguido,
  onPuertaClick,
  onSalirMover,
  onConfirmarMover,
  onCerrarDetalle,
  alternarPantallaNavegador = null, // A8o: en modo mesa, el ⛶ pone toda la pantalla (no solo el mapa) a pantalla completa
  enPantallaNavegador = false,
  suelos = null, // C1: Map casilla → tipo de suelo especial (ver suelos.js)
  losetas = null, // C1: Map casilla → trozo de loseta del libro { clave, url, x, y, ancho, alto }
} = {}) {
  const contMapa = doc.createElement('div');
  contMapa.setAttribute('data-zona', 'mapa');
  contMapa.className = 'mapa-zona';

  if (!mapa) {
    return contMapa;
  }

  const columnas = mapa.columnas ?? 26;
  const filas = mapa.filas ?? 19;

  // 1. Marco del mapa
  const marco = doc.createElement('div');
  marco.className = 'mapa-marco';

  // 2. Contenedor desplazable (visor)
  const visor = doc.createElement('div');
  visor.setAttribute('data-valor', 'visor');
  visor.className = 'mapa-visor';
  visor.scrollLeft = typeof vista?.scrollLeft === 'number' ? Math.round(vista.scrollLeft) : 0;
  visor.scrollTop = typeof vista?.scrollTop === 'number' ? Math.round(vista.scrollTop) : 0;

  // 3. Rejilla
  const rejilla = doc.createElement('div');
  rejilla.setAttribute('data-valor', 'rejilla');
  rejilla.className = 'mapa-rejilla';

  const estiloTodo = `--celda: round(down, min(calc((100cqw - 16px) / ${columnas}), calc((100cqh - 16px) / ${filas})), 1px); grid-template-columns: repeat(${columnas}, var(--celda)); grid-template-rows: repeat(${filas}, var(--celda));`;

  // (declarada ANTES de su primer uso: si no, «Cannot access 'raf' before initialization»)
  const raf = typeof requestAnimationFrame === 'function'
    ? requestAnimationFrame
    : (typeof doc?.defaultView?.requestAnimationFrame === 'function'
      ? doc.defaultView.requestAnimationFrame
      : null);

  let celdaActual = vista?.celda ?? 'todo';

  // A8o: mientras el centrado o la restauración del desplazamiento están pendientes, un evento «scroll» transitorio
  // (el visor recién montado todavía sin su contenido a medida) NO debe pisar la posición guardada con (0, 0).
  let restauracionPendiente = Boolean(vista?.centrarEn) || Boolean(seguirEn) || (vista?.scrollLeft ?? 0) > 0 || (vista?.scrollTop ?? 0) > 0;

  function alinearPixelExacto() {
    if (!doc?.defaultView || typeof rejilla?.getBoundingClientRect !== 'function') return;
    const celda = rejilla.children?.[0];
    if (!celda || typeof celda.getBoundingClientRect !== 'function') return;

    rejilla.style.left = '0px';
    rejilla.style.top = '0px';

    const r = celda.getBoundingClientRect();
    const dpr = doc.defaultView.devicePixelRatio || 1;
    const paso = 1 / dpr;

    const targetLeft = Math.round(r.left / paso) * paso;
    const targetTop = Math.round(r.top / paso) * paso;

    const diffX = r.left - targetLeft;
    const diffY = r.top - targetTop;

    if (Math.abs(diffX) > 0.005) {
      rejilla.style.left = `${-diffX}px`;
    }
    if (Math.abs(diffY) > 0.005) {
      rejilla.style.top = `${-diffY}px`;
    }
    if (visor) {
      if (typeof visor.scrollLeft === 'number') visor.scrollLeft = Math.round(visor.scrollLeft);
      if (typeof visor.scrollTop === 'number') visor.scrollTop = Math.round(visor.scrollTop);
    }
  }

  function programarAlineacion() {
    if (raf) {
      raf(alinearPixelExacto);
    }
  }

  function getAjustePx() {
    const w = visor?.clientWidth;
    const h = visor?.clientHeight;
    if (typeof w === 'number' && w > 0 && typeof h === 'number' && h > 0) {
      const wUtil = Math.max(0, w - 16);
      const hUtil = Math.max(0, h - 16);
      return Math.max(1, Math.floor(Math.min(wUtil / columnas, hUtil / filas)));
    }
    return 40; // Sin layout (doble de DOM), base de partida es 40 px
  }

  function actualizarClaseCeldaPequena(px) {
    const esPequena = px === 'todo' || (typeof px === 'number' && px < 24);
    if (rejilla.classList) {
      if (esPequena) {
        rejilla.classList.add('celda-pequena');
      } else {
        rejilla.classList.remove('celda-pequena');
      }
    }
  }

  function fijarEstiloCelda(px) {
    const pxEntero = Math.round(px);
    rejilla.setAttribute(
      'style',
      `--celda: ${pxEntero}px; grid-template-columns: repeat(${columnas}, var(--celda)); grid-template-rows: repeat(${filas}, var(--celda));`
    );
    rejilla.setAttribute('data-celda', `${pxEntero}px`);
    actualizarClaseCeldaPequena(pxEntero);
    programarAlineacion();
  }

  function fijarEstiloTodo() {
    rejilla.setAttribute('style', estiloTodo);
    rejilla.setAttribute('data-celda', 'todo');
    actualizarClaseCeldaPequena('todo');
    programarAlineacion();
  }

  if (typeof celdaActual === 'number') {
    celdaActual = Math.round(celdaActual);
    fijarEstiloCelda(celdaActual);
  } else {
    celdaActual = 'todo';
    fijarEstiloTodo();
  }

  function notificarVista() {
    if (typeof onVista === 'function') {
      onVista({
        celda: celdaActual,
        scrollLeft: Math.round(visor?.scrollLeft ?? 0),
        scrollTop: Math.round(visor?.scrollTop ?? 0),
        leyenda: Boolean(vista?.leyenda),
        pantallaCompleta: Boolean(vista?.pantallaCompleta),
      });
    }
  }

  function centrarEnPos(pos, celdaPx) {
    if (!pos) return;
    const coord = parseCoord(pos);
    if (!coord) return;
    if (coord.col < 1 || coord.col > columnas || coord.fila < 1 || coord.fila > filas) return;

    const px = typeof celdaPx === 'number'
      ? Math.round(celdaPx)
      : (celdaActual === 'todo' ? getAjustePx() : Math.round(Number(celdaActual) || 40));
    const cellCenterX = (coord.col - 0.5) * px;
    const cellCenterY = (coord.fila - 0.5) * px;

    const vw = visor?.clientWidth;
    const vh = visor?.clientHeight;
    if (typeof vw === 'number' && vw > 0 && typeof vh === 'number' && vh > 0) {
      visor.scrollLeft = Math.max(0, Math.round(cellCenterX - vw / 2));
      visor.scrollTop = Math.max(0, Math.round(cellCenterY - vh / 2));
    } else {
      visor.scrollLeft = Math.max(0, Math.round(cellCenterX - 150));
      visor.scrollTop = Math.max(0, Math.round(cellCenterY - 150));
    }
  }

  function ajustarSeguimiento(pos) {
    if (!pos) return;
    const coord = parseCoord(pos);
    if (!coord) return;
    if (coord.col < 1 || coord.col > columnas || coord.fila < 1 || coord.fila > filas) return;
    if (celdaActual === 'todo') return;

    const px = typeof celdaActual === 'number'
      ? Math.round(celdaActual)
      : (Number(celdaActual) || 40);
    const heroLeft = (coord.col - 1) * px;
    const heroRight = coord.col * px;
    const heroTop = (coord.fila - 1) * px;
    const heroBottom = coord.fila * px;

    const vw = visor?.clientWidth;
    const vh = visor?.clientHeight;
    // 27/12/2026: en el móvil la ventana de juego y los botones tapan dos lados: el héroe que anda no se queda debajo.
    const anchoVisor = typeof vw === 'number' && vw > 0 ? vw : 375;
    const tapado = anchoVisor < 720 && visor?.closest?.('[data-mesa="true"]') ? TAPADO_MOVIL : { abajo: 0, derecha: 0 };
    const vwVal = Math.max(px, anchoVisor - tapado.derecha);
    const vhVal = Math.max(px, (typeof vh === 'number' && vh > 0 ? vh : 500) - tapado.abajo);

    let sl = visor?.scrollLeft ?? 0;
    let st = visor?.scrollTop ?? 0;

    // Margen de 1 casilla = px
    const minL = heroLeft - px;
    const maxR = heroRight + px;
    const minT = heroTop - px;
    const maxB = heroBottom + px;

    if (sl > minL) {
      sl = minL;
    } else if (sl + vwVal < maxR) {
      sl = maxR - vwVal;
    }

    if (st > minT) {
      st = minT;
    } else if (st + vhVal < maxB) {
      st = maxB - vhVal;
    }

    if (visor) {
      visor.scrollLeft = Math.max(0, Math.round(sl));
      visor.scrollTop = Math.max(0, Math.round(st));
    }
  }

  function hacerZoomMas() {
    const base = celdaActual === 'todo' ? getAjustePx() : (Number(celdaActual) || 40);
    const nueva = Math.min(96, Math.max(base + 1, Math.round(base * 1.25)));
    aplicarZoomContinuo(nueva, null, null);
  }

  function hacerZoomMenos() {
    if (celdaActual === 'todo') {
      return;
    }
    const base = Number(celdaActual) || 40;
    const nueva = Math.max(1, Math.min(base - 1, Math.round(base / 1.25)));
    aplicarZoomContinuo(nueva, null, null);
  }

  function hacerZoomTodo() {
    celdaActual = 'todo';
    fijarEstiloTodo();
    if (visor) {
      visor.scrollLeft = 0;
      visor.scrollTop = 0;
    }
    notificarVista();
  }

  function hacerCentrar() {
    if (celdaActual === 'todo' || (typeof celdaActual === 'number' && celdaActual < 36)) {
      celdaActual = 48;
      fijarEstiloCelda(48);
    }
    if (posActiva) {
      centrarEnPos(posActiva, celdaActual);
    }
    notificarVista();
  }

  function aplicarZoomContinuo(nuevaPx, clientX, clientY) {
    const ajuste = getAjustePx();
    const redondeada = Math.round(nuevaPx);
    if (redondeada <= ajuste) {
      celdaActual = 'todo';
      fijarEstiloTodo();
      if (visor) {
        visor.scrollLeft = 0;
        visor.scrollTop = 0;
      }
      notificarVista();
      return;
    }
    const clamped = Math.min(96, Math.max(ajuste, redondeada));
    const celdaVieja = celdaActual === 'todo' ? ajuste : (Number(celdaActual) || 40);

    const rect = typeof visor?.getBoundingClientRect === 'function' ? visor.getBoundingClientRect() : null;
    let visorX, visorY;
    if (clientX != null && clientY != null && rect) {
      visorX = clientX - rect.left;
      visorY = clientY - rect.top;
    } else {
      visorX = visor?.clientWidth ? visor.clientWidth / 2 : 150;
      visorY = visor?.clientHeight ? visor.clientHeight / 2 : 150;
    }

    const sLeft = visor?.scrollLeft ?? 0;
    const sTop = visor?.scrollTop ?? 0;

    const boardX = sLeft + visorX;
    const boardY = sTop + visorY;

    celdaActual = clamped;
    fijarEstiloCelda(celdaActual);

    const newBoardX = (boardX / (celdaVieja || 1)) * celdaActual;
    const newBoardY = (boardY / (celdaVieja || 1)) * celdaActual;

    if (visor) {
      visor.scrollLeft = Math.max(0, Math.round(newBoardX - visorX));
      visor.scrollTop = Math.max(0, Math.round(newBoardY - visorY));
    }
    notificarVista();
  }

  // 4. Muros exactos según geometría de board.json
  const murosPorCoord = new Map();
  function agregarMuro(c, r, clase) {
    const k = `${c},${r}`;
    if (!murosPorCoord.has(k)) murosPorCoord.set(k, new Set());
    murosPorCoord.get(k).add(clase);
  }

  const geom = mapa.geometria ?? {};
  for (const [c, r] of geom.muros_h ?? []) {
    if (r <= filas) {
      agregarMuro(c, r, 'muro-n');
    } else if (r === filas + 1) {
      agregarMuro(c, filas, 'muro-s');
    }
  }

  for (const [c, r] of geom.muros_v ?? []) {
    if (c <= columnas) {
      agregarMuro(c, r, 'muro-w');
    } else if (c === columnas + 1) {
      agregarMuro(columnas, r, 'muro-e');
    }
  }

  // Opciones de movimiento alcanzable (A8l: solo casillas ya descubiertas)
  const casillasModeloMap = new Map();
  for (const c of mapa.casillas ?? []) {
    if (c && c.pos) {
      casillasModeloMap.set(c.pos, c);
    }
  }

  const alcanzablesMap = new Map();
  if (modoSeleccion && modoSeleccion.parametro?.campo === 'ruta') {
    for (const opt of modoSeleccion.parametro.opciones ?? []) {
      if (opt && opt.pos) {
        const cModel = casillasModeloMap.get(opt.pos);
        const visionCasilla = cModel?.vision ?? (cModel?.estado === 'oculta' ? 'por_descubrir' : 'descubierto');
        // 09/12/2026: con «A través de la Roca» se enseñan también las casillas tras el muro (aún por descubrir)
        if (visionCasilla === 'por_descubrir' && opt.atraviesa_pared !== true) {
          continue;
        }
        alcanzablesMap.set(opt.pos, opt);
      }
    }
  }

  // A8o (22/11/2026): casillas alcanzables PEGADAS por un lado a un enemigo. Con un arma normal solo se golpea a quien se tiene
  // arriba, abajo, a izquierda o a derecha; quedarse en diagonal dejaba al héroe sin poder atacar (Kehli, «La Prueba»).
  const juntoAEnemigo = new Set();
  if (alcanzablesMap.size > 0 && !sit?.turno?.accion_usada) {
    const celdasEnemigas = new Set();
    for (const f of mapa.figuras ?? []) {
      if (f.bando !== 'monstruo') continue;
      const origen = parseCoord(f.pos);
      if (!origen) continue;
      const ancho = f.w ?? f.ancho ?? 1;
      const alto = f.h ?? f.alto ?? 1;
      for (let fila = origen.fila; fila < origen.fila + alto; fila++) {
        for (let col = origen.col; col < origen.col + ancho; col++) celdasEnemigas.add(`${col},${fila}`);
      }
    }
    if (celdasEnemigas.size > 0) {
      for (const pos of alcanzablesMap.keys()) {
        const p = parseCoord(pos);
        if (!p) continue;
        if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dc, dr]) => celdasEnemigas.has(`${p.col + dc},${p.fila + dr}`))) {
          juntoAEnemigo.add(pos);
        }
      }
    }
  }

  const opcionDestinoPrevio = (modoSeleccion?.destinoPrevio && alcanzablesMap.has(modoSeleccion.destinoPrevio))
    ? alcanzablesMap.get(modoSeleccion.destinoPrevio)
    : null;
  const rutaDestinoPrevio = opcionDestinoPrevio?.ruta ?? [];

  // Opciones de elección por casilla
  const casillasEleccionSet = new Set();
  if (sit?.pendiente?.tipo === 'eleccion') {
    for (const opt of sit.pendiente.opciones ?? []) {
      if (opt && opt.es_casilla) {
        casillasEleccionSet.add(opt.id);
      }
    }
  }

  // Opciones de parámetro por casilla
  const casillasParametroSet = new Set();
  if (modoSeleccion && modoSeleccion.parametro?.campo !== 'ruta') {
    for (const opt of modoSeleccion.parametro.opciones ?? []) {
      if (typeof opt === 'string' && RE_CASILLA.test(opt)) {
        casillasParametroSet.add(opt);
      }
    }
  }

  // A3f P2: Análisis de ataque para marcado de objetivos y casillas rayo
  const actorActivo = sit?.turno?.actor ?? sit?.actor ?? null;
  const esModoAtaque = Boolean(modoSeleccion && modoSeleccion.plantilla?.tipo === 'atacar');
  // A3g: elegir el objetivo de un hechizo o una habilidad TOCÁNDOLO en el mapa, como en un ataque a distancia
  const esModoUso = Boolean(modoSeleccion && modoSeleccion.plantilla?.tipo === 'uso');
  let analisisAtq = null;
  if (esModoAtaque && typeof controlador?.analisisAtaque === 'function') {
    try {
      analisisAtq = controlador.analisisAtaque({
        actor: actorActivo,
        arma: modoSeleccion.plantilla?.arma,
        modalidad: modoSeleccion.plantilla?.modalidad,
      });
    } catch (_) {}
  }

  // Casillas rayo de distancia y enfoque del mapa para la hoja de Atacar
  const casillasCaminoRayo = new Set();
  const casillasCaminoElegido = new Set();
  if (esModoAtaque || esModoUso) {
    if (analisisAtq?.objetivos) {
      for (const obj of analisisAtq.objetivos) {
        if (obj && obj.ok && Array.isArray(obj.camino)) {
          for (const posC of obj.camino) {
            casillasCaminoRayo.add(posC);
          }
        }
      }
    }

    if (modoSeleccion?.uso?.trayectos) {
      const trayectos = modoSeleccion.uso.trayectos;
      const idObjElegido = modoSeleccion.plantilla?.objetivo;
      for (const [idObj, camino] of Object.entries(trayectos)) {
        if (Array.isArray(camino)) {
          for (const posC of camino) {
            casillasCaminoRayo.add(posC);
          }
        }
      }
      if (idObjElegido && Array.isArray(trayectos[idObjElegido])) {
        for (const posC of trayectos[idObjElegido]) {
          casillasCaminoElegido.add(posC);
        }
      }
    }

    // A3f P2 R2: Al entrar en Atacar, el mapa debe desplazarse (scroll/centrado) para que el atacante
    // y TODOS los objetivos marcados queden dentro de la parte visible que NO tapa la hoja compacta (36vh)
    const fAtacante = (mapa.figuras ?? []).find((f) => f.id === actorActivo);
    const posAtacante = fAtacante?.pos ?? posActiva;

    const posicionesObjetivos = [];
    // A3g: con un objetivo ya elegido el plano se centra en la jugada (atacante + ese objetivo), no en todos los posibles
    const idObjetivoElegido = modoSeleccion?.plantilla?.objetivo ?? null;
    if (idObjetivoElegido) {
      const fElegido = (mapa.figuras ?? []).find((f) => f.id === idObjetivoElegido);
      if (fElegido?.pos) posicionesObjetivos.push(fElegido.pos);
    }
    if (posicionesObjetivos.length === 0 && analisisAtq?.objetivos) {
      for (const obj of analisisAtq.objetivos) {
        if (obj && obj.ok) {
          if (obj.hacia) {
            posicionesObjetivos.push(obj.hacia);
          } else {
            const fObj = (mapa.figuras ?? []).find((f) => f.id === obj.id);
            if (fObj?.pos) posicionesObjetivos.push(fObj.pos);
          }
        }
      }
    }
    if (posicionesObjetivos.length === 0 && modoSeleccion?.parametro?.opciones) {
      for (const optId of modoSeleccion.parametro.opciones) {
        const fObj = (mapa.figuras ?? []).find((f) => f.id === optId);
        if (fObj?.pos) posicionesObjetivos.push(fObj.pos);
      }
    }

    const posicionesAEnfocar = [posAtacante, ...posicionesObjetivos].filter(Boolean);

    // A3g: el plano se recoloca SOLO al entrar o cuando cambia lo elegido (arma, modalidad, objetivo); en el resto de repintados
    // se respeta lo que el jugador haya arrastrado o ampliado (antes saltaba de nuevo en cada toque)
    const claveEnfoque = [
      actorActivo,
      modoSeleccion?.plantilla?.tipo,
      modoSeleccion?.plantilla?.arma,
      modoSeleccion?.plantilla?.modalidad,
      idObjetivoElegido,
      (modoSeleccion?.parametro?.opciones ?? []).join(','),
    ].join('|');
    const yaEnfocado = Boolean(vista && vista.enfoqueClave === claveEnfoque);
    if (vista) vista.enfoqueClave = claveEnfoque;

    if (!yaEnfocado && (celdaActual === 'todo' || (typeof celdaActual === 'number' && celdaActual < 36))) {
      celdaActual = 48;
      fijarEstiloCelda(48);
    }
    const pxEnfoque = typeof celdaActual === 'number' ? celdaActual : 48;

    const rect = rectanguloDeEnfoque(posicionesAEnfocar, { celda: pxEnfoque });
    if (rect && visor && !yaEnfocado) {
      const vwVal = typeof visor.clientWidth === 'number' && visor.clientWidth > 0 ? visor.clientWidth : 375;
      const vhVal = typeof visor.clientHeight === 'number' && visor.clientHeight > 0 ? visor.clientHeight : 500;
      // La hoja de Atacar ocupa hasta 36vh de la ventana; se deja ese margen inferior
      const altoHoja = Math.round(vhVal * 0.36);
      const vhVisible = Math.max(80, vhVal - altoHoja);

      let sl = rect.centroX - vwVal / 2;
      let st = rect.centroY - vhVisible / 2;

      const minL = rect.left - pxEnfoque;
      const maxR = rect.right + pxEnfoque;
      const minT = rect.top - pxEnfoque;
      const maxB = rect.bottom + pxEnfoque;

      if (sl > minL) sl = minL;
      if (sl + vwVal < maxR) sl = maxR - vwVal;
      if (st > minT) st = minT;
      if (st + vhVisible < maxB) st = maxB - vhVisible;

      visor.scrollLeft = Math.max(0, Math.round(sl));
      visor.scrollTop = Math.max(0, Math.round(st));
    }

    contMapa.setAttribute('data-mapa-enfocado', 'true');
    if (typeof visor?.setAttribute === 'function') {
      visor.setAttribute('data-mapa-enfocado', 'true');
    }
  } else {
    if (vista) vista.enfoqueClave = null;
    contMapa.removeAttribute('data-mapa-enfocado');
    if (typeof visor?.removeAttribute === 'function') {
      visor.removeAttribute('data-mapa-enfocado');
    }
  }

  // 5. Celdas del tablero
  let urlRocaCalculada = false;
  let urlRoca = null;
  function obtenerUrlRoca() {
    if (!urlRocaCalculada) {
      urlRocaCalculada = true;
      const clave = opciones?.estiloTablero?.iconos_fijos?.bloqueada ?? 'bloqueada';
      if (typeof opciones?.urlIcono === 'function') {
        urlRoca = opciones.urlIcono(clave) || null;
      }
      if (!urlRoca && typeof opciones?.urlMiniatura === 'function') {
        urlRoca = opciones.urlMiniatura('miniaturas/casilla_bloqueada.png') || null;
      }
    }
    return urlRoca;
  }

  let mapaTexturasRocaCalculado = false;
  let mapaTexturasRoca = null;
  function obtenerMapaTexturasRoca() {
    if (!mapaTexturasRocaCalculado) {
      mapaTexturasRocaCalculado = true;
      const casillasRoca = (mapa.casillas ?? []).filter((c) => c && c.estado === 'roca');
      if (casillasRoca.length === 0) {
        return null;
      }

      const variantes = [];
      if (typeof opciones?.urlGrafico === 'function') {
        for (let k = 1; k <= 9; k++) {
          try {
            const url = opciones.urlGrafico(`roca.${k}`);
            if (url != null && String(url).trim() !== '') {
              variantes.push({ k, url: String(url) });
            }
          } catch (_) {
            // un fallo cuenta como null
          }
        }
      }

      if (variantes.length === 0) {
        return null;
      }

      variantes.sort((a, b) => a.k - b.k);
      const nVariantes = variantes.length;
      mapaTexturasRoca = new Map();

      // Agrupar en rocas (componentes conexos por adyacencia ortogonal usando col y fila)
      const mapaPorCoord = new Map();
      for (const c of casillasRoca) {
        const col = typeof c.col === 'number' ? c.col : (parseCoord(c.pos)?.col ?? 0);
        const fila = typeof c.fila === 'number' ? c.fila : (parseCoord(c.pos)?.fila ?? 0);
        mapaPorCoord.set(`${col},${fila}`, { celda: c, col, fila });
      }

      const visitados = new Set();
      for (const [claveCoord, datos] of mapaPorCoord) {
        if (visitados.has(claveCoord)) continue;

        const componente = [];
        const cola = [datos];
        visitados.add(claveCoord);

        while (cola.length > 0) {
          const actual = cola.shift();
          componente.push(actual);

          const vecinas = [
            [actual.col, actual.fila - 1],
            [actual.col, actual.fila + 1],
            [actual.col - 1, actual.fila],
            [actual.col + 1, actual.fila],
          ];

          for (const [vc, vf] of vecinas) {
            const vClave = `${vc},${vf}`;
            if (mapaPorCoord.has(vClave) && !visitados.has(vClave)) {
              visitados.add(vClave);
              cola.push(mapaPorCoord.get(vClave));
            }
          }
        }

        // Ancla: celda con menor fila y, a igualdad, menor col
        let ancla = componente[0];
        for (let i = 1; i < componente.length; i++) {
          const item = componente[i];
          if (item.fila < ancla.fila || (item.fila === ancla.fila && item.col < ancla.col)) {
            ancla = item;
          }
        }

        const indice = ((ancla.col * 7 + ancla.fila * 13) % nVariantes + nVariantes) % nVariantes;
        const varianteElegida = variantes[indice];

        for (const item of componente) {
          mapaTexturasRoca.set(`${item.col},${item.fila}`, varianteElegida);
        }
      }
    }
    return mapaTexturasRoca;
  }

  for (const c of mapa.casillas ?? []) {
    const celda = doc.createElement('div');
    celda.setAttribute('data-pos', c.pos);
    celda.setAttribute('data-estado', c.estado ?? 'oculta');
    celda.setAttribute('data-vision', c.vision ?? (c.estado === 'oculta' ? 'por_descubrir' : 'descubierto'));
    if (c.tipo) {
      celda.setAttribute('data-tipo', c.tipo);
    }
    celda.className = 'mapa-celda';
    celda.setAttribute('style', `grid-column: ${c.col}; grid-row: ${c.fila};`);

    // C1: el suelo especial se ve cuando la casilla ya está descubierta (como al poner su ficha en la mesa).
    const tipoSuelo = suelos?.get(c.pos);
    if (tipoSuelo && c.estado !== 'roca' && c.estado !== 'oculta' && c.vision !== 'por_descubrir') {
      celda.setAttribute('data-suelo', tipoSuelo);
      // C1: si el libro trae la loseta, se pinta su trozo; si no (o falta la imagen), queda la textura del CSS.
      const loseta = losetas?.get(c.pos);
      if (loseta?.url) {
        const trozo = (n, total) => (total > 1 ? Math.round((n / (total - 1)) * 10000) / 100 : 0);
        celda.setAttribute('data-loseta', loseta.clave);
        celda.setAttribute('style', `${celda.getAttribute('style')} background-image: url("${String(loseta.url).replaceAll('"', '%22')}"); background-size: ${loseta.ancho * 100}% ${loseta.alto * 100}%; background-position: ${trozo(loseta.x, loseta.ancho)}% ${trozo(loseta.y, loseta.alto)}%; background-repeat: no-repeat;`);
      }
    }

    if (c.estado === 'roca') {
      const mapaTexturas = obtenerMapaTexturasRoca();
      const colNum = typeof c.col === 'number' ? c.col : (parseCoord(c.pos)?.col ?? 0);
      const filaNum = typeof c.fila === 'number' ? c.fila : (parseCoord(c.pos)?.fila ?? 0);
      const varianteTex = mapaTexturas ? mapaTexturas.get(`${colNum},${filaNum}`) : null;

      if (varianteTex) {
        celda.setAttribute('data-textura', String(varianteTex.k));
        celda.setAttribute('data-miniatura', 'textura');
        const ax = 50 * (((colNum % 3) + 3) % 3);
        const ay = 50 * (((filaNum % 3) + 3) % 3);
        const urlEscapada = String(varianteTex.url).replaceAll('"', '%22');
        const estiloPrevio = celda.getAttribute('style') ?? '';
        celda.setAttribute(
          'style',
          `${estiloPrevio} background-image: url("${urlEscapada}"); background-size: 300% 300%; background-position: ${ax}% ${ay}%; background-repeat: no-repeat;`
        );
      } else {
        const urlR = obtenerUrlRoca();
        if (urlR) {
          celda.setAttribute('data-miniatura', 'imagen');
          const img = doc.createElement('img');
          img.className = 'roca-img';
          img.setAttribute('class', 'roca-img');
          img.setAttribute('src', urlR);
          img.setAttribute('alt', '');
          img.setAttribute('draggable', 'false');
          img.draggable = false;
          img.addEventListener('error', () => {
            celda.setAttribute('data-miniatura', 'respaldo');
            if (typeof celda.replaceChildren === 'function') {
              const otrosHijos = Array.from(celda.children || []).filter((h) => h !== img);
              celda.replaceChildren(...otrosHijos);
            } else if (typeof img.remove === 'function') {
              img.remove();
            } else if (img.parentNode && typeof img.parentNode.removeChild === 'function') {
              img.parentNode.removeChild(img);
            }
          });
          if (typeof celda.prepend === 'function') {
            celda.prepend(img);
          } else {
            celda.append(img);
          }
        }
      }
    }

    if (casillasCaminoRayo.has(c.pos)) {
      celda.setAttribute('data-rayo', 'true');
      celda.classList.add('camino-rayo');
    }
    if (casillasCaminoElegido.has(c.pos)) {
      celda.setAttribute('data-camino-elegido', 'true');
    }

    // Muros exactos
    const k = `${c.col},${c.fila}`;
    const clasesMuro = murosPorCoord.get(k);
    if (clasesMuro) {
      for (const cm of clasesMuro) {
        celda.classList.add(cm);
      }
    }

    // Niebla retirada recientemente
    if (c.estado === 'revelada' && reveladasPrevias && !reveladasPrevias.has(c.pos)) {
      celda.setAttribute('data-nueva', 'true');
    }

    // Casilla alcanzable por movimiento o en la ruta de vista previa
    const optAlcanzable = alcanzablesMap.get(c.pos);
    const esAlcanzable = Boolean(optAlcanzable);
    const pasoIdxRuta = rutaDestinoPrevio.indexOf(c.pos);
    const esEnRuta = Boolean(opcionDestinoPrevio && pasoIdxRuta >= 0);

    if (esAlcanzable || esEnRuta) {
      if (esAlcanzable) {
        celda.setAttribute('data-alcanzable', 'true');
        if (optAlcanzable?.atraviesa_pared === true) celda.setAttribute('data-atraviesa-pared', 'true');
        const spanCoste = doc.createElement('span');
        spanCoste.className = 'coste-movimiento';
        spanCoste.textContent = String(optAlcanzable?.coste ?? 1);
        celda.append(spanCoste);
        if (juntoAEnemigo.has(c.pos)) {
          celda.setAttribute('data-junto-enemigo', 'true');
          const marca = doc.createElement('span');
          marca.className = 'marca-junto-enemigo';
          marca.setAttribute('data-valor', 'junto-enemigo');
          marca.setAttribute('title', t('marca_junto_enemigo', {}, 'Junto a un enemigo (por un lado, no en diagonal)'));
          marca.textContent = '⚔';
          celda.append(marca);
        }
      }

      // Si hay vista previa de ruta
      if (opcionDestinoPrevio) {
        if (pasoIdxRuta >= 0) {
          celda.setAttribute('data-ruta', 'true');
          celda.setAttribute('data-paso', String(pasoIdxRuta + 1));
        }
        if (c.pos === modoSeleccion.destinoPrevio) {
          celda.setAttribute('data-ruta-destino', 'true');
          if (opcionDestinoPrevio.trampa) {
            celda.setAttribute('data-trampa-terminal', 'true');
          }
        }
      }

      if (esAlcanzable) {
        celda.addEventListener('click', () => {
          if (typeof onCeldaClick === 'function') {
            onCeldaClick(c.pos, 'mover');
          }
        });
      } else if (modoSeleccion?.plantilla?.tipo === 'mover') {
        celda.addEventListener('click', () => {
          if (typeof onCeldaClick === 'function') {
            onCeldaClick(c.pos, 'no_alcanzable');
          }
        });
      }
    } else if (casillasEleccionSet.has(c.pos)) {
      celda.setAttribute('data-elegible', 'true');
      celda.addEventListener('click', () => {
        if (typeof onCeldaClick === 'function') {
          onCeldaClick(c.pos, 'eleccion');
        }
      });
    } else if (casillasParametroSet.has(c.pos)) {
      celda.setAttribute('data-elegible', 'true');
      if (modoSeleccion?.plantilla?.objetivo === c.pos) celda.setAttribute('data-elegida', 'true');
      celda.addEventListener('click', () => {
        if (typeof onCeldaClick === 'function') {
          onCeldaClick(c.pos, 'parametro');
        }
      });
    } else if (modoSeleccion?.plantilla?.tipo === 'mover') {
      celda.addEventListener('click', () => {
        if (typeof onCeldaClick === 'function') {
          onCeldaClick(c.pos, 'no_alcanzable');
        }
      });
    }

    rejilla.append(celda);
  }

  // 6. Elementos de la partida (solo los entregados por el modelo)

  // 6.1 Puertas visibles
  for (const p of mapa.puertas ?? []) {
    if (!p.visible) continue;
    const coord = parseCoord(p.pos);
    if (!coord) continue;

    const elPuerta = doc.createElement('div');
    elPuerta.setAttribute('data-puerta', String(p.id));
    elPuerta.setAttribute('data-estado', String(p.estado ?? 'cerrada'));
    const bordeUpper = String(p.borde ?? 'N').toUpperCase();
    const bordeLower = bordeUpper.toLowerCase();
    elPuerta.setAttribute('data-borde', bordeUpper);
    if (p.secreta === true) elPuerta.setAttribute('data-secreta', 'true');
    elPuerta.className = `elemento-mapa puerta borde-${bordeLower}`;
    elPuerta.setAttribute('style', `grid-column: ${coord.col}; grid-row: ${coord.fila};`);

    const nombreIconoPuerta = (p.estado === 'secreta' || p.secreta === true) ? 'puerta_secreta' : 'puerta';
    const urlPuerta = typeof opciones?.urlIcono === 'function' ? opciones.urlIcono(nombreIconoPuerta) : null;
    if (urlPuerta) {
      elPuerta.setAttribute('data-miniatura', 'icono');
      const img = doc.createElement('img');
      img.className = 'puerta-img';
      img.setAttribute('src', urlPuerta);
      img.setAttribute('alt', 'Puerta');
      elPuerta.append(img);
    } else {
      elPuerta.setAttribute('data-miniatura', 'respaldo');
    }

    elPuerta.addEventListener('click', () => {
      if (typeof onPuertaClick === 'function') {
        onPuertaClick(p.id, p.estado);
      }
    });

    rejilla.append(elPuerta);
  }

  // 6.2 Escalera
  if (mapa.escalera && mapa.escalera.pos) {
    const coord = parseCoord(mapa.escalera.pos);
    if (coord) {
      const elEsc = doc.createElement('div');
      elEsc.setAttribute('data-escalera', String(mapa.escalera.id ?? 'escalera'));
      elEsc.className = 'elemento-mapa escalera';

      const w = mapa.escalera.w ?? 1;
      const h = mapa.escalera.h ?? 1;
      const colSpan = w > 1 ? ` / span ${w}` : '';
      const rowSpan = h > 1 ? ` / span ${h}` : '';
      elEsc.setAttribute('style', `grid-column: ${coord.col}${colSpan}; grid-row: ${coord.fila}${rowSpan};`);

      const urlEsc = typeof opciones?.urlIcono === 'function' ? opciones.urlIcono('escalera') : null;
      if (urlEsc) {
        elEsc.setAttribute('data-miniatura', 'icono');
        const img = doc.createElement('img');
        img.className = 'escalera-img';
        img.setAttribute('src', urlEsc);
        img.setAttribute('alt', mapa.escalera.nombre ?? 'Escalera');
        elEsc.append(img);
      } else {
        elEsc.setAttribute('data-miniatura', 'respaldo');
        const lbl = doc.createElement('span');
        lbl.className = 'escalera-icono';
        lbl.textContent = '🪜';
        elEsc.append(lbl);
      }

      rejilla.append(elEsc);
    }
  }

  // C1: puertas narrativas del borde. Se anclan a la casilla y el borde
  // indicado, sin inventar una ruta ni confundirlas con la escalera.
  for (const [tipo, marca] of [['entrada', mapa.entrada], ['salida', mapa.salida]]) {
    if (!marca?.pos) continue;
    const coord = parseCoord(marca.pos);
    if (!coord) continue;
    const nodo = doc.createElement('div');
    nodo.className = `elemento-mapa puerta-mision puerta-mision-${tipo}`;
    nodo.setAttribute(`data-${tipo}`, marca.pos);
    nodo.setAttribute('data-borde', String(marca.borde ?? ''));
    nodo.setAttribute('aria-label', tipo === 'entrada' ? 'Entrada de la misión' : 'Salida de la misión');
    nodo.textContent = tipo === 'entrada' ? 'ENTRADA' : 'SALIDA';
    nodo.style.gridColumn = String(coord.col);
    nodo.style.gridRow = String(coord.fila);
    rejilla.append(nodo);
  }

  for (const peligro of mapa.peligros ?? []) {
    const coord = parseCoord(peligro.pos);
    if (!coord) continue;
    const nodo = doc.createElement('div');
    nodo.className = 'elemento-mapa peligro-rodante';
    nodo.setAttribute('data-peligro', String(peligro.id));
    nodo.setAttribute('data-pos', peligro.pos);
    nodo.setAttribute('aria-label', peligro.parada ? 'Gran bola de piedra: tapa el paso' : 'Gran bola de piedra');
    nodo.setAttribute('title', peligro.parada ? 'La gran bola de piedra se quedó aquí: no se puede pasar' : 'La gran bola de piedra está aquí');
    if (peligro.parada) nodo.classList.add('parada');
    let urlBola = null; try { urlBola = opciones?.urlGrafico?.('escena.kellar.bola') ?? null; } catch (_) {}
    if (urlBola) { nodo.classList.add('con-imagen'); nodo.style.backgroundImage = `url("${String(urlBola).replace(/["\\]/g, '\\$&')}")`; }
    nodo.style.gridColumn = String(coord.col);
    nodo.style.gridRow = String(coord.fila);
    rejilla.append(nodo);
  }

  // 6.3 Muebles revelados
  for (const m of mapa.muebles ?? []) {
    const coord = parseCoord(m.pos);
    if (!coord) continue;

    const elMueble = doc.createElement('div');
    elMueble.setAttribute('data-mueble', String(m.id ?? m.ref ?? 'mueble'));
    if (m.ref) {
      elMueble.setAttribute('data-ref', String(m.ref));
    }
    elMueble.className = 'elemento-mapa mueble';

    const w = m.w ?? 1;
    const h = m.h ?? 1;
    const rotables = opciones?.estiloTablero?.rotables ?? [];
    if (h > w && Array.isArray(rotables) && rotables.includes(m.ref)) {
      elMueble.classList.add('girado');
    }

    const colSpan = w > 1 ? ` / span ${w}` : '';
    const rowSpan = h > 1 ? ` / span ${h}` : '';
    elMueble.setAttribute('style', `grid-column: ${coord.col}${colSpan}; grid-row: ${coord.fila}${rowSpan};`);

    let urlMueble = urlDibujoPropio(m, opciones);
    let tipoMinMueble = urlMueble ? 'imagen' : null;
    if (!urlMueble && m.ref && typeof opciones?.urlIcono === 'function') {
      urlMueble = opciones.urlIcono(m.ref);
      if (urlMueble) tipoMinMueble = 'icono';
    }
    if (!urlMueble && m.miniatura_estado !== 'pendiente' && m.miniatura && typeof opciones?.urlMiniatura === 'function') {
      urlMueble = opciones.urlMiniatura(m.miniatura);
      if (urlMueble) tipoMinMueble = 'imagen';
    }

    const nomMueble = nombreElementoMapa(controlador, m);
    if (urlMueble) {
      elMueble.setAttribute('data-miniatura', tipoMinMueble || 'icono');
      const img = doc.createElement('img');
      img.className = 'mueble-img';
      img.setAttribute('src', urlMueble);
      img.setAttribute('alt', nomMueble || t('mueble_sin_nombre', {}, 'Mueble'));
      img.addEventListener('error', () => {
        elMueble.setAttribute('data-miniatura', 'respaldo');
        const lbl = doc.createElement('span');
        lbl.className = 'mueble-nombre';
        lbl.textContent = nomMueble;
        if (typeof elMueble.replaceChildren === 'function') {
          elMueble.replaceChildren(lbl);
        } else {
          if (typeof img.remove === 'function') img.remove();
          elMueble.append(lbl);
        }
      });
      elMueble.append(img);
    } else {
      elMueble.setAttribute('data-miniatura', 'respaldo');
      const lbl = doc.createElement('span');
      lbl.className = 'mueble-nombre';
      lbl.textContent = nomMueble;
      elMueble.append(lbl);
    }

    rejilla.append(elMueble);
  }

  // 6.4 Trampas descubiertas o con ficha
  for (const tr of mapa.trampas ?? []) {
    const coord = parseCoord(tr.pos);
    if (!coord) continue;
    // A8r: un bloque caído ya es roca del tablero (o una casilla bloqueada): su aviso ⚠ no debe asomar por debajo
    if (tr.activada && (
      (mapa.bloqueadas ?? []).some((b) => b.pos === tr.pos)
      || (mapa.casillas ?? []).some((c) => c && c.pos === tr.pos && c.estado === 'roca')
    )) continue;

    const elTrampa = doc.createElement('div');
    elTrampa.setAttribute('data-trampa', String(tr.id ?? tr.ref ?? 'trampa'));
    if (tr.ref) {
      elTrampa.setAttribute('data-ref', String(tr.ref));
    }
    elTrampa.className = 'elemento-mapa trampa';

    if (tr.activada) elTrampa.classList.add('activada');
    if (tr.desactivada) elTrampa.classList.add('desactivada');
    if (tr.ficha) elTrampa.classList.add('ficha');
    // Campo misión 3 (30/11/2026): una trampa disparada o con ficha (foso abierto) bajo una figura quedaba tapada por ella;
    // se dibuja entonces como distintivo en una esquina, por encima de la figura, para que todos la vean.
    if ((tr.activada || tr.ficha) && (mapa.figuras ?? []).some((f) => f && f.pos === tr.pos && f.vivo !== false)) {
      elTrampa.classList.add('bajo-figura');
    }

    elTrampa.setAttribute('style', `grid-column: ${coord.col}; grid-row: ${coord.fila};`);

    let urlTrampa = urlDibujoPropio(tr, opciones);
    let tipoMinTrampa = urlTrampa ? 'imagen' : null;
    if (!urlTrampa && tr.ref && typeof opciones?.urlIcono === 'function') {
      urlTrampa = opciones.urlIcono(tr.ref);
      if (urlTrampa) tipoMinTrampa = 'icono';
    }
    const nomTrampa = nombreElementoMapa(controlador, tr);
    if (urlTrampa) {
      elTrampa.setAttribute('data-miniatura', tipoMinTrampa || 'icono');
      const img = doc.createElement('img');
      img.className = 'trampa-img';
      img.setAttribute('src', urlTrampa);
      img.setAttribute('alt', nomTrampa || t('trampa_sin_nombre', {}, 'Trampa'));
      img.addEventListener('error', () => {
        elTrampa.setAttribute('data-miniatura', 'respaldo');
        const lbl = doc.createElement('span');
        lbl.className = 'trampa-simbolo';
        lbl.textContent = '⚠';
        if (typeof elTrampa.replaceChildren === 'function') {
          elTrampa.replaceChildren(lbl);
        } else {
          if (typeof img.remove === 'function') img.remove();
          elTrampa.append(lbl);
        }
      });
      elTrampa.append(img);
    } else {
      elTrampa.setAttribute('data-miniatura', 'respaldo');
      const lbl = doc.createElement('span');
      lbl.className = 'trampa-simbolo';
      lbl.textContent = '⚠';
      elTrampa.append(lbl);
    }

    rejilla.append(elTrampa);
  }

  // 6.4 Cuerpos de héroes caídos con sus cosas (R21). Con una figura encima, distintivo en la esquina, como los fosos.
  for (const c of mapa.caidos ?? []) {
    const coord = parseCoord(c.pos);
    if (!coord) continue;
    const elCaido = doc.createElement('div');
    elCaido.setAttribute('data-caido', String(c.id));
    elCaido.className = 'elemento-mapa caido';
    if ((mapa.figuras ?? []).some((f) => f && f.pos === c.pos)) elCaido.classList.add('bajo-figura');
    elCaido.setAttribute('style', `grid-column: ${coord.col}; grid-row: ${coord.fila};`);
    const nombre = controlador?.figura?.(c.id)?.nombre ?? 'un héroe';
    elCaido.setAttribute('role', 'img');
    elCaido.setAttribute('aria-label', t('caido_en_mapa', { nombre }, `Las cosas de ${nombre}`));
    elCaido.setAttribute('title', t('caido_en_mapa', { nombre }, `Las cosas de ${nombre}`));
    const calavera = doc.createElement('span');
    calavera.className = 'caido-simbolo';
    calavera.setAttribute('aria-hidden', 'true');
    calavera.textContent = '☠';
    elCaido.append(calavera);
    rejilla.append(elCaido);
  }

  // 6.5 Casillas bloqueadas (reveladas y no roca)
  for (const b of mapa.bloqueadas ?? []) {
    const coord = parseCoord(b.pos);
    if (!coord) continue;

    const elBloq = doc.createElement('div');
    elBloq.setAttribute('data-bloqueada', String(b.id ?? 'bloqueada'));
    if (b.ref) {
      elBloq.setAttribute('data-ref', String(b.ref));
    }
    elBloq.className = 'elemento-mapa bloqueada';

    const w = b.w ?? 1;
    const h = b.h ?? 1;
    if (h > w) {
      elBloq.classList.add('girado');
    }

    const colSpan = w > 1 ? ` / span ${w}` : '';
    const rowSpan = h > 1 ? ` / span ${h}` : '';
    elBloq.setAttribute('style', `grid-column: ${coord.col}${colSpan}; grid-row: ${coord.fila}${rowSpan};`);

    let urlBloq = urlDibujoPropio(b, opciones);
    let tipoMinBloq = urlBloq ? 'imagen' : null;
    const claveFija = (w * h > 1 || w > 1 || h > 1)
      ? (opciones?.estiloTablero?.iconos_fijos?.bloqueada_doble ?? 'bloqueada_doble')
      : (opciones?.estiloTablero?.iconos_fijos?.bloqueada ?? 'bloqueada');
    if (!urlBloq && typeof opciones?.urlIcono === 'function') {
      urlBloq = opciones.urlIcono(claveFija);
      if (urlBloq) tipoMinBloq = 'icono';
    }
    if (!urlBloq && b.ref && typeof opciones?.urlIcono === 'function') {
      urlBloq = opciones.urlIcono(b.ref);
      if (urlBloq) tipoMinBloq = 'icono';
    }
    if (!urlBloq && b.miniatura_estado !== 'pendiente' && b.miniatura && typeof opciones?.urlMiniatura === 'function') {
      urlBloq = opciones.urlMiniatura(b.miniatura);
      if (urlBloq) tipoMinBloq = 'imagen';
    }

    const nomBloq = nombreElementoMapa(controlador, b);
    if (urlBloq) {
      elBloq.setAttribute('data-miniatura', tipoMinBloq || 'icono');
      const img = doc.createElement('img');
      img.className = 'bloqueada-img';
      img.setAttribute('src', urlBloq);
      img.setAttribute('alt', nomBloq || t('bloqueo_sin_nombre', {}, 'Bloqueo'));
      img.addEventListener('error', () => {
        elBloq.setAttribute('data-miniatura', 'respaldo');
        const lbl = doc.createElement('span');
        lbl.className = 'bloqueada-nombre';
        lbl.textContent = nomBloq;
        if (typeof elBloq.replaceChildren === 'function') {
          elBloq.replaceChildren(lbl);
        } else {
          if (typeof img.remove === 'function') img.remove();
          elBloq.append(lbl);
        }
      });
      elBloq.append(img);
    } else {
      elBloq.setAttribute('data-miniatura', 'respaldo');
      const lbl = doc.createElement('span');
      lbl.className = 'bloqueada-nombre';
      lbl.textContent = nomBloq;
      elBloq.append(lbl);
    }

    rejilla.append(elBloq);
  }

  // 6.6 Figuras
  for (const f of mapa.figuras ?? []) {
    const coord = parseCoord(f.pos);
    if (!coord) continue;

    const elFig = doc.createElement('div');
    elFig.setAttribute('data-figura', String(f.id));
    elFig.setAttribute('data-bando', String(f.bando ?? 'heroe'));
    elFig.setAttribute('data-pc', String(f.pc ?? 0));
    elFig.className = `elemento-mapa figura bando-${f.bando ?? 'heroe'}`;

    if (f.id === actorActivo) {
      elFig.setAttribute('data-activa', 'true');
    }

    // Campo misión 4 (01/12/2026): quien lleva un arcón lo muestra en una esquina de su ficha.
    if (f.carga) {
      elFig.setAttribute('data-carga', String(f.carga.ref ?? f.carga.id));
      elFig.classList.add('con-carga');
      const marca = doc.createElement('span');
      marca.className = 'figura-carga';
      marca.setAttribute('data-valor', 'carga');
      const urlCarga = (f.carga.ref && typeof opciones?.urlIcono === 'function') ? opciones.urlIcono(f.carga.ref) : null;
      if (urlCarga) {
        const imgC = doc.createElement('img');
        imgC.setAttribute('src', urlCarga);
        imgC.setAttribute('alt', '');
        marca.append(imgC);
      } else {
        marca.textContent = '▣';
      }
      const dadosCarga = f.carga.dados ?? 1;
      marca.setAttribute('title', `Lleva la carga de la misión: se mueve con ${dadosCarga === 1 ? '1 dado rojo' : `${dadosCarga} dados rojos`}`);
      elFig.append(marca);
    }

    // M10 (19/12/2026): quien carga el oro de la mina lleva una moneda en la esquina de su ficha.
    if (f.botin) {
      elFig.setAttribute('data-botin', String(f.botin.id));
      elFig.classList.add('con-carga');
      const moneda = doc.createElement('span');
      moneda.className = 'figura-botin';
      moneda.setAttribute('data-valor', 'botin');
      moneda.setAttribute('role', 'img');
      moneda.setAttribute('aria-label', f.botin.marca);
      moneda.setAttribute('title', f.botin.marca);
      elFig.append(moneda);
    }

    const w = f.w ?? f.ancho ?? 1;
    const h = f.h ?? f.alto ?? 1;
    const colSpan = w > 1 ? ` / span ${w}` : '';
    const rowSpan = h > 1 ? ` / span ${h}` : '';
    elFig.setAttribute('style', `grid-column: ${coord.col}${colSpan}; grid-row: ${coord.fila}${rowSpan};`);

    if (w !== h) {
      elFig.classList.add('figura-capsula');
      elFig.setAttribute('data-multicasilla', 'true');
    }

    let esElegible = false;
    let objAtaqueInfo = null;

    const bloqueadoUso = (modoSeleccion?.uso?.bloqueados ?? []).find((b) => b && b.id === f.id);

    if (bloqueadoUso) {
      esElegible = false;
      elFig.setAttribute('data-objetivo', 'invalido');
      elFig.setAttribute('data-atenuado', 'true');
      elFig.classList.add('objetivo-atenuado');
      const fraseMotivo = bloqueadoUso.texto || '';
      elFig.setAttribute('title', fraseMotivo);
      const spanMotivo = doc.createElement('span');
      spanMotivo.className = 'motivo-ataque';
      spanMotivo.setAttribute('data-valor', 'motivo');
      spanMotivo.textContent = fraseMotivo;
      elFig.append(spanMotivo);
    } else if (esModoAtaque && analisisAtq) {
      objAtaqueInfo = (analisisAtq.objetivos ?? []).find((o) => o.id === f.id);
      if (objAtaqueInfo) {
        if (objAtaqueInfo.ok) {
          esElegible = true;
          elFig.setAttribute('data-elegible', 'true');
          elFig.setAttribute('data-objetivo', 'valido');
          const mod = objAtaqueInfo.modalidad || modoSeleccion.plantilla?.modalidad || 'cuerpo_a_cuerpo';
          elFig.setAttribute('data-modalidad', mod);
          if (mod === 'diagonal') {
            elFig.setAttribute('data-marcado', 'naranja');
            elFig.classList.add('objetivo-naranja', 'modalidad-diagonal');
            const indFlecha = doc.createElement('span');
            indFlecha.className = 'indicador-flecha';
            indFlecha.setAttribute('data-icono', 'flecha');
            indFlecha.setAttribute('aria-label', t('modo_diagonal', {}, 'Diagonal'));
            indFlecha.textContent = '↗';
            elFig.append(indFlecha);
          } else if (mod === 'distancia' || mod === 'arrojada') {
            elFig.setAttribute('data-marcado', 'rayo');
            elFig.setAttribute('data-rayo', 'true');
            elFig.classList.add('objetivo-distancia', 'modalidad-distancia');
            const indRayo = doc.createElement('span');
            indRayo.className = 'indicador-rayo';
            indRayo.setAttribute('data-icono', 'rayo');
            indRayo.setAttribute('aria-label', t('modo_distancia', {}, 'Distancia'));
            indRayo.textContent = '⚡';
            elFig.append(indRayo);
          } else {
            elFig.setAttribute('data-marcado', 'rojo');
            elFig.classList.add('objetivo-rojo', 'modalidad-cuerpo_a_cuerpo');
          }
        } else {
          esElegible = false;
          elFig.setAttribute('data-objetivo', 'invalido');
          elFig.setAttribute('data-atenuado', 'true');
          elFig.classList.add('objetivo-atenuado');
          const fraseMotivo = textoMotivo(objAtaqueInfo.motivo);
          elFig.setAttribute('title', fraseMotivo);
          const spanMotivo = doc.createElement('span');
          spanMotivo.className = 'motivo-ataque';
          spanMotivo.setAttribute('data-valor', 'motivo');
          spanMotivo.textContent = fraseMotivo;
          elFig.append(spanMotivo);
        }
      }
    } else if (modoSeleccion && modoSeleccion.parametro?.campo !== 'ruta') {
      const opcionesSel = modoSeleccion.parametro.opciones ?? [];
      if (opcionesSel.includes(f.id)) {
        esElegible = true;
        elFig.setAttribute('data-elegible', 'true');
        if (esModoUso) {
          // enemigos en rojo, aliados en verde (curar, proteger…)
          const marca = modoSeleccion.plantilla?.marcado === 'verde' ? 'verde' : 'rojo';
          elFig.setAttribute('data-objetivo', 'valido');
          elFig.setAttribute('data-marcado', marca);
          elFig.classList.add(marca === 'verde' ? 'objetivo-verde' : 'objetivo-rojo');
          const trayectoObj = modoSeleccion.uso?.trayectos?.[f.id];
          if (Array.isArray(trayectoObj) && trayectoObj.length >= 2) {
            elFig.setAttribute('data-rayo', 'true');
          }
        }
      }
    }

    if (modoSeleccion && (modoSeleccion.plantilla?.tipo === 'atacar' || modoSeleccion.plantilla?.tipo === 'uso') && modoSeleccion.plantilla.objetivo === f.id) {
      elFig.setAttribute('data-seleccionado', 'true');
      elFig.classList.add('seleccionado');
    }

    const spanEtiq = doc.createElement('span');
    spanEtiq.className = 'ficha-etiqueta';
    spanEtiq.textContent = f.etiqueta ?? f.id;

    const graficoFig = crearGraficoFigura(doc, f, opciones, {
      contenedor: elFig,
      claseImg: 'figura-img',
      controlador,
    });
    elFig.append(graficoFig);
    elFig.append(spanEtiq);

    elFig.addEventListener('click', () => {
      if (typeof onFiguraClick === 'function') {
        onFiguraClick(f.id, esElegible);
      }
    });

    rejilla.append(elFig);
  }

  visor.append(rejilla);

  // 7. Gestos e interacciones sobre el visor (rueda, arrastre, pellizco)
  if (savedScrollLeftApplied(visor, vista?.scrollLeft, vista?.scrollTop)) {
    // scroll aplicado
  }

  visor.addEventListener('scroll', () => {
    if (restauracionPendiente) return;
    notificarVista();
  });

  // Manejo de punteros para arrastre y pellizco
  const punterosActivos = new Map();
  let arrastrando = false;
  let inicioArrastreX = 0;
  let inicioArrastreY = 0;
  let inicioScrollLeft = 0;
  let inicioScrollTop = 0;
  let anularSiguienteClick = false;

  let distanciaPellizcoInicial = 0;
  let celdaPellizcoInicial = 40;
  let centroPellizco = { x: 0, y: 0 };

  visor.addEventListener('pointerdown', (e) => {
    punterosActivos.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (punterosActivos.size === 1) {
      arrastrando = false;
      inicioArrastreX = e.clientX;
      inicioArrastreY = e.clientY;
      inicioScrollLeft = visor.scrollLeft ?? 0;
      inicioScrollTop = visor.scrollTop ?? 0;
    } else if (punterosActivos.size === 2) {
      const pts = Array.from(punterosActivos.values());
      distanciaPellizcoInicial = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      celdaPellizcoInicial = celdaActual === 'todo' ? getAjustePx() : (Number(celdaActual) || 40);
      centroPellizco = {
        x: (pts[0].x + pts[1].x) / 2,
        y: (pts[0].y + pts[1].y) / 2,
      };
    }
  });

  visor.addEventListener('pointermove', (e) => {
    if (!punterosActivos.has(e.pointerId)) return;
    punterosActivos.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (punterosActivos.size === 1) {
      const dx = e.clientX - inicioArrastreX;
      const dy = e.clientY - inicioArrastreY;
      const dist = Math.hypot(dx, dy);

      if (!arrastrando && dist > 6) {
        arrastrando = true;
        anularSiguienteClick = true;
        if (typeof visor.setPointerCapture === 'function') {
          try {
            visor.setPointerCapture(e.pointerId);
          } catch {}
        }
      }

      if (arrastrando) {
        visor.scrollLeft = Math.max(0, Math.round(inicioScrollLeft - dx));
        visor.scrollTop = Math.max(0, Math.round(inicioScrollTop - dy));
      }
    } else if (punterosActivos.size === 2) {
      anularSiguienteClick = true;
      const pts = Array.from(punterosActivos.values());
      const distActual = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      if (distanciaPellizcoInicial > 0 && distActual > 0) {
        const factor = distActual / distanciaPellizcoInicial;
        const nuevaPx = Math.round(celdaPellizcoInicial * factor);
        aplicarZoomContinuo(nuevaPx, centroPellizco.x, centroPellizco.y);
      }
    }
  });

  function finalizarPuntero(e) {
    if (punterosActivos.has(e.pointerId)) {
      if (typeof visor.releasePointerCapture === 'function') {
        try {
          visor.releasePointerCapture(e.pointerId);
        } catch {}
      }
      punterosActivos.delete(e.pointerId);
    }
    if (punterosActivos.size === 0) {
      if (arrastrando) {
        arrastrando = false;
        notificarVista();
      }
    }
  }

  visor.addEventListener('pointerup', finalizarPuntero);
  visor.addEventListener('pointercancel', finalizarPuntero);

  visor.addEventListener('click', (e) => {
    if (anularSiguienteClick) {
      if (typeof e.stopPropagation === 'function') e.stopPropagation();
      if (typeof e.preventDefault === 'function') e.preventDefault();
      anularSiguienteClick = false;
    }
  }, true);

  visor.addEventListener('wheel', (e) => {
    if (typeof e.preventDefault === 'function') {
      e.preventDefault();
    }
    const deltaY = e.deltaY ?? 0;
    if (!deltaY) return;
    const factor = Math.exp(-deltaY * 0.0015);
    const basePx = celdaActual === 'todo' ? getAjustePx() : (Number(celdaActual) || 40);
    let nuevaPx = Math.round(basePx * factor);
    if (nuevaPx === basePx) {
      nuevaPx = deltaY > 0 ? basePx - 1 : basePx + 1;
    }
    const cx = e.clientX ?? 0;
    const cy = e.clientY ?? 0;
    aplicarZoomContinuo(nuevaPx, cx, cy);
  }, { passive: false });

  // 8. Barra de herramientas (zoom y centrar) DENTRO del marco (columna vertical compacta con símbolos)
  const barraHerramientas = doc.createElement('div');
  barraHerramientas.className = 'mapa-herramientas';

  const txtZoomMas = t('zoom_mas', {}, 'Zoom +');
  const btnZoomMas = doc.createElement('button');
  btnZoomMas.setAttribute('data-accion', 'zoom-mas');
  btnZoomMas.setAttribute('type', 'button');
  btnZoomMas.setAttribute('aria-label', txtZoomMas);
  btnZoomMas.setAttribute('title', txtZoomMas);
  btnZoomMas.textContent = '＋';
  btnZoomMas.addEventListener('click', () => {
    hacerZoomMas();
  });
  barraHerramientas.append(btnZoomMas);

  const txtZoomMenos = t('zoom_menos', {}, 'Zoom -');
  const btnZoomMenos = doc.createElement('button');
  btnZoomMenos.setAttribute('data-accion', 'zoom-menos');
  btnZoomMenos.setAttribute('type', 'button');
  btnZoomMenos.setAttribute('aria-label', txtZoomMenos);
  btnZoomMenos.setAttribute('title', txtZoomMenos);
  btnZoomMenos.textContent = '－';
  btnZoomMenos.addEventListener('click', () => {
    hacerZoomMenos();
  });
  barraHerramientas.append(btnZoomMenos);

  const txtZoomTodo = t('ver_todo', {}, 'Ver todo');
  const btnZoomTodo = doc.createElement('button');
  btnZoomTodo.setAttribute('data-accion', 'zoom-todo');
  btnZoomTodo.setAttribute('type', 'button');
  btnZoomTodo.setAttribute('aria-label', txtZoomTodo);
  btnZoomTodo.setAttribute('title', txtZoomTodo);
  btnZoomTodo.textContent = '⤢';
  btnZoomTodo.addEventListener('click', () => {
    hacerZoomTodo();
  });
  barraHerramientas.append(btnZoomTodo);

  const txtCentrar = t('centrar', {}, 'Centrar');
  const btnCentrar = doc.createElement('button');
  btnCentrar.setAttribute('data-accion', 'centrar');
  btnCentrar.setAttribute('type', 'button');
  btnCentrar.setAttribute('aria-label', txtCentrar);
  btnCentrar.setAttribute('title', txtCentrar);
  btnCentrar.textContent = '◎';
  btnCentrar.addEventListener('click', () => {
    hacerCentrar();
  });
  barraHerramientas.append(btnCentrar);

  // 5.º botón: Leyenda
  const txtLeyenda = t('leyenda', {}, 'Leyenda');
  const btnLeyenda = doc.createElement('button');
  btnLeyenda.setAttribute('data-accion', 'leyenda');
  btnLeyenda.setAttribute('type', 'button');
  btnLeyenda.setAttribute('aria-label', txtLeyenda);
  btnLeyenda.setAttribute('title', txtLeyenda);
  btnLeyenda.setAttribute('aria-expanded', vista?.leyenda ? 'true' : 'false');
  btnLeyenda.textContent = '?';
  btnLeyenda.addEventListener('click', () => {
    toggleLeyenda();
  });
  barraHerramientas.append(btnLeyenda);

  // 6.º botón: Pantalla completa
  const txtPantallaCompleta = t('pantalla_completa', {}, 'Pantalla completa');
  const txtSalirPantallaCompleta = t('salir_pantalla_completa', {}, 'Salir de pantalla completa');
  const btnPantallaCompleta = doc.createElement('button');
  btnPantallaCompleta.setAttribute('data-accion', 'pantalla-completa');
  btnPantallaCompleta.setAttribute('type', 'button');
  const modoNavegador = typeof alternarPantallaNavegador === 'function';
  const esPantallaCompletaInicial = modoNavegador ? Boolean(enPantallaNavegador) : Boolean(vista?.pantallaCompleta);
  btnPantallaCompleta.setAttribute('aria-pressed', esPantallaCompletaInicial ? 'true' : 'false');
  btnPantallaCompleta.setAttribute(
    'aria-label',
    esPantallaCompletaInicial ? txtSalirPantallaCompleta : txtPantallaCompleta
  );
  btnPantallaCompleta.setAttribute(
    'title',
    esPantallaCompletaInicial ? txtSalirPantallaCompleta : txtPantallaCompleta
  );
  btnPantallaCompleta.textContent = '⛶';
  btnPantallaCompleta.addEventListener('click', () => {
    togglePantallaCompleta();
  });
  barraHerramientas.append(btnPantallaCompleta);

  function estaPosVisibleEnVisor(pos, celdaPx) {
    if (!pos) return false;
    if (celdaActual === 'todo') return true;
    const coord = parseCoord(pos);
    if (!coord) return false;
    const px = typeof celdaPx === 'number' ? Math.round(celdaPx) : (Number(celdaActual) || 40);
    const cellLeft = (coord.col - 1) * px;
    const cellRight = coord.col * px;
    const cellTop = (coord.fila - 1) * px;
    const cellBottom = coord.fila * px;
    const sl = visor?.scrollLeft ?? 0;
    const st = visor?.scrollTop ?? 0;
    const vw = visor?.clientWidth ?? 0;
    const vh = visor?.clientHeight ?? 0;
    if (vw <= 0 || vh <= 0) return true;
    return cellRight >= sl && cellLeft <= sl + vw && cellBottom >= st && cellTop <= st + vh;
  }

  function togglePantallaCompleta() {
    if (modoNavegador) {
      alternarPantallaNavegador();
      return;
    }
    const nuevo = !Boolean(vista?.pantallaCompleta);
    if (vista) vista.pantallaCompleta = nuevo;
    aplicarModoPantallaCompleta(nuevo);
    notificarVista();
  }

  function onKeyDown(e) {
    if (marco.isConnected === false && (typeof doc?.contains !== 'function' || !doc.contains(marco))) {
      removeEscapeListener();
      return;
    }
    if (e?.key === 'Escape' || e?.code === 'Escape' || e?.keyCode === 27) {
      if (Boolean(vista?.pantallaCompleta)) {
        if (typeof e?.preventDefault === 'function') e.preventDefault();
        togglePantallaCompleta();
      }
    }
  }

  function attachEscapeListener() {
    if (typeof doc?.addEventListener === 'function') {
      doc.addEventListener('keydown', onKeyDown);
    }
    if (typeof doc?.defaultView?.addEventListener === 'function' && doc.defaultView !== doc) {
      doc.defaultView.addEventListener('keydown', onKeyDown);
    }
    if (vista) {
      vista._cleanupEscape = removeEscapeListener;
    }
  }

  function removeEscapeListener() {
    if (typeof doc?.removeEventListener === 'function') {
      doc.removeEventListener('keydown', onKeyDown);
    }
    if (typeof doc?.defaultView?.removeEventListener === 'function' && doc.defaultView !== doc) {
      doc.defaultView.removeEventListener('keydown', onKeyDown);
    }
    if (vista && vista._cleanupEscape === removeEscapeListener) {
      vista._cleanupEscape = null;
    }
  }

  function aplicarModoPantallaCompleta(activo) {
    const posEstabaVisible = posActiva ? estaPosVisibleEnVisor(posActiva, celdaActual) : false;
    if (activo) {
      marco.classList.add('pantalla-completa');
      marco.setAttribute('data-pantalla-completa', 'true');
      contMapa.setAttribute('data-pantalla-completa', 'true');
      btnPantallaCompleta.setAttribute('aria-pressed', 'true');
      btnPantallaCompleta.setAttribute('aria-label', txtSalirPantallaCompleta);
      btnPantallaCompleta.setAttribute('title', txtSalirPantallaCompleta);
      attachEscapeListener();
    } else {
      marco.classList.remove('pantalla-completa');
      marco.removeAttribute('data-pantalla-completa');
      contMapa.removeAttribute('data-pantalla-completa');
      btnPantallaCompleta.setAttribute('aria-pressed', 'false');
      btnPantallaCompleta.setAttribute('aria-label', txtPantallaCompleta);
      btnPantallaCompleta.setAttribute('title', txtPantallaCompleta);
      removeEscapeListener();
    }

    if (posActiva && posEstabaVisible) {
      centrarEnPos(posActiva, celdaActual);
      if (raf) {
        raf(() => {
          centrarEnPos(posActiva, celdaActual);
          programarAlineacion();
        });
      }
    } else {
      programarAlineacion();
    }
  }

  if (typeof vista?._cleanupEscape === 'function') {
    vista._cleanupEscape();
    vista._cleanupEscape = null;
  }
  if (esPantallaCompletaInicial && !modoNavegador) {
    aplicarModoPantallaCompleta(true);
  }

  contMapa.desmontar = () => {
    removeEscapeListener();
  };

  // 8.1 Panel flotante de Leyenda DENTRO del marco
  const panelLeyenda = doc.createElement('div');
  panelLeyenda.setAttribute('data-valor', 'leyenda');
  panelLeyenda.className = 'mapa-leyenda';

  const leyendaInicialAbierta = Boolean(vista?.leyenda);
  panelLeyenda.hidden = !leyendaInicialAbierta;
  if (!leyendaInicialAbierta) {
    panelLeyenda.setAttribute('hidden', '');
  }

  function toggleLeyenda() {
    const estaOculto = panelLeyenda.hidden || panelLeyenda.getAttribute('hidden') != null;
    if (estaOculto) {
      abrirLeyenda();
    } else {
      cerrarLeyenda();
    }
  }

  function abrirLeyenda() {
    panelLeyenda.hidden = false;
    panelLeyenda.removeAttribute('hidden');
    btnLeyenda.setAttribute('aria-expanded', 'true');
    if (vista) vista.leyenda = true;
    notificarVista();
  }

  function cerrarLeyenda() {
    panelLeyenda.hidden = true;
    panelLeyenda.setAttribute('hidden', '');
    btnLeyenda.setAttribute('aria-expanded', 'false');
    if (vista) vista.leyenda = false;
    notificarVista();
  }

  const cabLeyenda = doc.createElement('div');
  cabLeyenda.className = 'mapa-leyenda-cabecera';

  const titLeyenda = doc.createElement('span');
  titLeyenda.className = 'mapa-leyenda-titulo';
  titLeyenda.textContent = txtLeyenda;
  cabLeyenda.append(titLeyenda);

  const btnCerrarLeyenda = doc.createElement('button');
  btnCerrarLeyenda.setAttribute('type', 'button');
  btnCerrarLeyenda.setAttribute('data-accion', 'cerrar-leyenda');
  const txtCerrarLeyenda = t('cerrar_leyenda', {}, 'Cerrar leyenda');
  btnCerrarLeyenda.setAttribute('aria-label', txtCerrarLeyenda);
  btnCerrarLeyenda.setAttribute('title', txtCerrarLeyenda);
  btnCerrarLeyenda.className = 'mapa-leyenda-cerrar';
  btnCerrarLeyenda.textContent = '✕';
  btnCerrarLeyenda.addEventListener('click', () => {
    cerrarLeyenda();
  });
  cabLeyenda.append(btnCerrarLeyenda);
  panelLeyenda.append(cabLeyenda);

  const listaLeyenda = doc.createElement('div');
  listaLeyenda.className = 'mapa-leyenda-lista';

  function agregarItemLeyenda(ref, texto, tipoVisual, paramVisual, estiloMuestra) {
    const item = doc.createElement('div');
    item.setAttribute('data-leyenda-item', 'true');
    item.setAttribute('data-ref', ref);
    item.className = 'mapa-leyenda-item';

    if (tipoVisual === 'icono' && paramVisual) {
      const img = doc.createElement('img');
      img.className = 'leyenda-icono';
      img.setAttribute('src', paramVisual);
      img.setAttribute('alt', texto);
      item.append(img);
    } else if (tipoVisual === 'muestra') {
      const spanMuestra = doc.createElement('span');
      spanMuestra.className = `leyenda-muestra ${paramVisual || ''}`;
      if (estiloMuestra) {
        spanMuestra.setAttribute('style', estiloMuestra);
      }
      item.append(spanMuestra);
    } else if (tipoVisual === 'simbolo') {
      const spanSimb = doc.createElement('span');
      spanSimb.className = 'leyenda-muestra';
      spanSimb.textContent = paramVisual || '';
      item.append(spanSimb);
    } else {
      const spanMuestra = doc.createElement('span');
      spanMuestra.className = 'leyenda-muestra';
      item.append(spanMuestra);
    }

    const spanTexto = doc.createElement('span');
    spanTexto.className = 'leyenda-texto';
    spanTexto.textContent = texto;
    item.append(spanTexto);

    listaLeyenda.append(item);
  }

  // Elementos de la leyenda deducidos solo de lo dibujado (cero fugas)
  const haySala = (mapa.casillas ?? []).some((c) => c.estado === 'revelada' && c.tipo === 'sala');
  if (haySala) {
    agregarItemLeyenda('suelo_sala', t('suelo_sala', {}, 'Suelo de sala'), 'muestra', 'muestra-sala');
  }

  const hayPasillo = (mapa.casillas ?? []).some((c) => c.estado === 'revelada' && c.tipo === 'pasillo');
  if (hayPasillo) {
    agregarItemLeyenda('suelo_pasillo', t('suelo_pasillo', {}, 'Suelo de pasillo'), 'muestra', 'muestra-pasillo');
  }

  // C1: solo los suelos especiales que ya se ven en el mapa.
  const suelosPintados = new Set((mapa.casillas ?? [])
    .filter((c) => c.estado !== 'roca' && c.estado !== 'oculta' && c.vision !== 'por_descubrir')
    .map((c) => suelos?.get(c.pos))
    .filter(Boolean));
  for (const tipo of Object.keys(NOMBRES_SUELO)) {
    if (!suelosPintados.has(tipo)) continue;
    const url = [...(losetas ?? [])].find(([pos, l]) => l?.url && suelos?.get(pos) === tipo)?.[1].url;
    agregarItemLeyenda(`suelo_${tipo}`, NOMBRES_SUELO[tipo], 'muestra', `muestra-suelo-${tipo}`,
      url ? `background-image: url("${String(url).replaceAll('"', '%22')}"); background-size: cover; background-position: center;` : undefined);
  }

  const hayRoca = (mapa.casillas ?? []).some((c) => c.estado === 'roca');
  if (hayRoca) {
    // La muestra de la leyenda enseña la misma textura que el mapa (la de la primera roca dibujada); sin textura, el color de siempre.
    const texturasRocaLeyenda = obtenerMapaTexturasRoca();
    const texturaLeyenda = texturasRocaLeyenda && texturasRocaLeyenda.size > 0 ? texturasRocaLeyenda.values().next().value : null;
    const estiloRocaLeyenda = texturaLeyenda
      ? `background-image: url("${String(texturaLeyenda.url).replaceAll('"', '%22')}"); background-size: 300% 300%; background-position: 50% 50%; background-repeat: no-repeat;`
      : null;
    agregarItemLeyenda('roca', t('roca', {}, 'Roca'), 'muestra', 'muestra-roca', estiloRocaLeyenda);
  }

  const hayVisionPorDescubrir = (mapa.casillas ?? []).some((c) => (c.vision ?? (c.estado === 'oculta' ? 'por_descubrir' : 'descubierto')) === 'por_descubrir');
  if (hayVisionPorDescubrir) {
    agregarItemLeyenda('vision_por_descubrir', t('vision_por_descubrir', {}, 'Por descubrir'), 'muestra', 'muestra-vision-por-descubrir');
  }

  const hayVisionDescubierto = (mapa.casillas ?? []).some((c) => (c.vision ?? (c.estado === 'oculta' ? 'por_descubrir' : 'descubierto')) === 'descubierto');
  if (hayVisionDescubierto) {
    agregarItemLeyenda('vision_descubierto', t('vision_descubierto', {}, 'Descubierto'), 'muestra', 'muestra-vision-descubierto');
  }

  const hayPuerta = (mapa.puertas ?? []).some((p) => p.visible && p.estado !== 'secreta' && p.secreta !== true);
  if (hayPuerta) {
    const urlP = typeof opciones?.urlIcono === 'function' ? opciones.urlIcono('puerta') : null;
    agregarItemLeyenda('puerta', t('puerta', {}, 'Puerta'), urlP ? 'icono' : 'simbolo', urlP || '🚪');
  }

  const hayPuertaSecreta = (mapa.puertas ?? []).some((p) => p.visible && (p.estado === 'secreta' || p.secreta === true));
  if (hayPuertaSecreta) {
    const urlPS = typeof opciones?.urlIcono === 'function' ? opciones.urlIcono('puerta_secreta') : null;
    agregarItemLeyenda('puerta_secreta', t('puerta_secreta', {}, 'Puerta secreta'), urlPS ? 'icono' : 'simbolo', urlPS || '🚪');
  }

  if (mapa.escalera && mapa.escalera.pos) {
    const urlEsc = typeof opciones?.urlIcono === 'function' ? opciones.urlIcono('escalera') : null;
    agregarItemLeyenda('escalera', t('escalera', {}, 'Escalera'), urlEsc ? 'icono' : 'simbolo', urlEsc || '🪜');
  }
  if (mapa.entrada?.pos) agregarItemLeyenda('entrada', 'Entrada', 'simbolo', '⇥');
  if (mapa.salida?.pos) agregarItemLeyenda('salida', 'Salida', 'simbolo', '⇤');
  if (mapa.peligros?.length) agregarItemLeyenda('peligro', 'Bola de piedra', 'simbolo', '●');

  const mueblesVistos = new Set();
  for (const m of mapa.muebles ?? []) {
    const ref = m.ref || m.id;
    if (!ref || mueblesVistos.has(ref)) continue;
    mueblesVistos.add(ref);
    const nom = m.nombre || formatoRefLegible(ref);
    let urlM = urlDibujoPropio(m, opciones);
    if (!urlM && typeof opciones?.urlIcono === 'function') urlM = opciones.urlIcono(ref);
    if (!urlM && m.miniatura_estado !== 'pendiente' && m.miniatura && typeof opciones?.urlMiniatura === 'function') {
      urlM = opciones.urlMiniatura(m.miniatura);
    }
    agregarItemLeyenda(ref, nom, urlM ? 'icono' : 'simbolo', urlM || '🪑');
  }

  const trampasVistas = new Set();
  for (const tr of mapa.trampas ?? []) {
    const ref = tr.ref || tr.id;
    if (!ref || trampasVistas.has(ref)) continue;
    trampasVistas.add(ref);
    const nom = tr.nombre || formatoRefLegible(ref);
    let urlTr = urlDibujoPropio(tr, opciones);
    if (!urlTr && typeof opciones?.urlIcono === 'function') urlTr = opciones.urlIcono(ref);
    agregarItemLeyenda(ref, nom, urlTr ? 'icono' : 'simbolo', urlTr || '⚠');
  }

  const bloqueadasVistas = new Set();
  for (const b of mapa.bloqueadas ?? []) {
    const ref = b.ref || 'bloqueada';
    if (bloqueadasVistas.has(ref)) continue;
    bloqueadasVistas.add(ref);
    const nom = b.nombre || formatoRefLegible(ref);
    let urlB = urlDibujoPropio(b, opciones);
    if (!urlB && typeof opciones?.urlIcono === 'function') urlB = opciones.urlIcono(ref);
    if (!urlB && b.miniatura_estado !== 'pendiente' && b.miniatura && typeof opciones?.urlMiniatura === 'function') {
      urlB = opciones.urlMiniatura(b.miniatura);
    }
    agregarItemLeyenda(ref, nom, urlB ? 'icono' : 'simbolo', urlB || '🧱');
  }

  const hayHeroes = (mapa.figuras ?? []).some((f) => f.bando === 'heroe');
  if (hayHeroes) {
    agregarItemLeyenda('heroe', t('heroe', {}, 'Héroe'), 'muestra', 'muestra-heroe');
  }

  const hayMonstruos = (mapa.figuras ?? []).some((f) => f.bando === 'monstruo');
  if (hayMonstruos) {
    agregarItemLeyenda('monstruo', t('monstruo', {}, 'Monstruo'), 'muestra', 'muestra-monstruo');
  }

  const hayAliados = (mapa.figuras ?? []).some((f) => f.bando === 'aliado');
  if (hayAliados) {
    agregarItemLeyenda('aliado', t('aliado', {}, 'Aliado'), 'muestra', 'muestra-aliado');
  }

  panelLeyenda.append(listaLeyenda);

  // Chip de movimiento dentro de .mapa-marco
  const movTurno = sit?.turno?.movimiento;
  const esFaseHeroes = sit?.fase === 'heroes';
  const esHeroeActivo = Boolean(actorActivo && (mapa.figuras ?? []).some((f) => (f.bando === 'heroe' || f.bando === 'aliado') && f.id === actorActivo));
  const tieneMovimientoVisible = esFaseHeroes && esHeroeActivo && (movTurno?.estado !== 'sin_empezar' || movTurno?.total != null);

  if (tieneMovimientoVisible) {
    const chipMov = doc.createElement('div');
    chipMov.setAttribute('data-valor', 'movimiento');
    chipMov.className = 'mapa-chip-movimiento';

    const restanteMov = movTurno?.restante ?? 0;
    const totalMov = movTurno?.total ?? 0;

    const spanTxt = doc.createElement('span');
    spanTxt.className = 'chip-movimiento-texto';

    const spanRestante = doc.createElement('span');
    spanRestante.setAttribute('data-valor', 'movimiento-restante');
    spanRestante.textContent = String(restanteMov);

    if (restanteMov <= 0 && movTurno?.estado !== 'sin_empezar') {
      spanTxt.textContent = t('sin_movimiento', {}, 'Sin movimiento') + ' (';
      spanTxt.append(spanRestante);
      spanTxt.append(doc.createTextNode(` / ${totalMov})`));
    } else {
      spanTxt.textContent = t('movimiento', {}, 'Movimiento') + ': ';
      spanTxt.append(spanRestante);
      spanTxt.append(doc.createTextNode(` de ${totalMov}`));
    }
    chipMov.append(spanTxt);

    const esModoMover = modoSeleccion?.plantilla?.tipo === 'mover';
    if (esModoMover) {
      const opcionDestino = (modoSeleccion.destinoPrevio && alcanzablesMap.has(modoSeleccion.destinoPrevio))
        ? alcanzablesMap.get(modoSeleccion.destinoPrevio)
        : null;

      if (opcionDestino?.trampa) {
        const spanAvisoTrampa = doc.createElement('span');
        spanAvisoTrampa.className = 'chip-aviso-trampa';
        spanAvisoTrampa.textContent = t('mover_trampa_aviso', {}, '¡Atención! Casilla con trampa');
        chipMov.append(spanAvisoTrampa);
      }
      // 24/12/2026 (R16, M13): la ruta pisa derrumbes que ya se ven
      if (opcionDestino?.derrumbes > 0) {
        const spanDerrumbe = doc.createElement('span');
        spanDerrumbe.className = 'chip-aviso-trampa';
        spanDerrumbe.setAttribute('data-valor', 'aviso-derrumbe');
        spanDerrumbe.textContent = t('mover_derrumbe_aviso', { n: opcionDestino.derrumbes }, `Pasas por ${opcionDestino.derrumbes} derrumbe(s): 1 dado rojo en cada uno, con 4 o más pierdes 1 de Cuerpo (con Yelmo, solo con 6)`);
        chipMov.append(spanDerrumbe);
      }
      // 11/12/2026: destino al otro lado de trampas a la vista: avisa de la tirada de salto/esquive
      if (opcionDestino?.salto?.dados > 0) {
        const spanAvisoSalto = doc.createElement('span');
        spanAvisoSalto.className = 'chip-aviso-trampa';
        spanAvisoSalto.setAttribute('data-valor', 'aviso-salto');
        const nSalto = opcionDestino.salto.dados;
        spanAvisoSalto.textContent = t('mover_salto_aviso', { n: nSalto }, `Hay que saltar la trampa: ${nSalto} dado(s) de 6 caras (3 o más)`);
        chipMov.append(spanAvisoSalto);
      }

      if (modoSeleccion.destinoPrevio && opcionDestino) {
        const btnConfirmar = doc.createElement('button');
        btnConfirmar.setAttribute('type', 'button');
        btnConfirmar.setAttribute('data-accion', 'confirmar-mover');
        const costeN = opcionDestino?.coste ?? 1;
        btnConfirmar.textContent = t('ir_aqui', { n: costeN }, `Ir aquí · ${costeN}`);
        btnConfirmar.addEventListener('click', () => {
          if (typeof onConfirmarMover === 'function') {
            onConfirmarMover(modoSeleccion.destinoPrevio);
          }
        });
        chipMov.append(btnConfirmar);
      }

      const btnSalirMover = doc.createElement('button');
      btnSalirMover.setAttribute('type', 'button');
      btnSalirMover.setAttribute('data-accion', 'salir-mover');
      const txtSalirMover = t('salir_mover', {}, 'Salir de modo mover');
      btnSalirMover.setAttribute('aria-label', txtSalirMover);
      btnSalirMover.setAttribute('title', txtSalirMover);
      btnSalirMover.textContent = '✕';
      btnSalirMover.addEventListener('click', () => {
        if (typeof onSalirMover === 'function') {
          onSalirMover();
        }
      });
      chipMov.append(btnSalirMover);
    }

    marco.append(chipMov);
  }

  // Aviso de casilla no alcanzable en modo mover (H30 / A8m)
  const elAvisoMover = doc.createElement('div');
  elAvisoMover.setAttribute('data-zona', 'aviso-mover');
  elAvisoMover.setAttribute('role', 'status');
  elAvisoMover.setAttribute('aria-live', 'polite');
  elAvisoMover.className = 'mapa-aviso-mover';

  if (avisoMover) {
    elAvisoMover.hidden = false;
    elAvisoMover.removeAttribute('hidden');
    const textoAviso = typeof avisoMover === 'object'
      ? (avisoMover.mensaje ?? avisoMover.texto ?? '')
      : String(avisoMover);
    elAvisoMover.textContent = textoAviso;
    if (typeof avisoMover === 'object' && avisoMover.tipo) {
      elAvisoMover.setAttribute('data-motivo', avisoMover.tipo);
    }
    elAvisoMover.addEventListener('click', () => {
      if (typeof onLimpiarAvisoMover === 'function') {
        onLimpiarAvisoMover();
      }
    });
  } else {
    elAvisoMover.hidden = true;
    elAvisoMover.setAttribute('hidden', '');
    elAvisoMover.textContent = '';
  }
  marco.append(elAvisoMover);

  // 10. Zona de detalle de figura seleccionada (DENTRO del marco)
  if (figuraSeleccionadaDetalle) {
    // Usar la figura del modelo del mapa que ya tiene miniatura y miniatura_estado resueltos del catálogo
    const fModelo = (mapa?.figuras ?? []).find((fig) => fig.id === figuraSeleccionadaDetalle);
    const fRaw = typeof controlador?.figura === 'function' ? controlador.figura(figuraSeleccionadaDetalle) : null;
    let fDet = fModelo;
    if (!fDet && fRaw) {
      let min = fRaw.miniatura ?? null;
      let minEst = fRaw.miniatura_estado ?? null;
      let nom = fRaw.nombre || null;
      if (fRaw.ref && typeof controlador?.entrada === 'function') {
        const ent = controlador.entrada(fRaw.ref);
        if (ent) {
          if (ent.miniatura_estado !== 'pendiente' && esDibujoPropio(ent.miniatura)) {
            min = ent.miniatura;
            minEst = ent.miniatura_estado ?? null;
          } else {
            if (!min) min = ent.miniatura ?? null;
            if (!minEst) minEst = ent.miniatura_estado ?? null;
          }
          if (!fRaw.nombre && ent.nombre) nom = ent.nombre;
        }
      }
      fDet = {
        ...fRaw,
        nombre: nom || (fRaw.ref && typeof controlador?.nombre === 'function' ? controlador.nombre(fRaw.ref) : null) || t('figura_sin_nombre', {}, 'Figura sin nombre'),
        miniatura: min,
        miniatura_estado: minEst,
      };
    }

    if (fDet) {
      const contDetalle = doc.createElement('div');
      contDetalle.setAttribute('data-zona', 'detalle');
      contDetalle.className = 'mapa-detalle';

      const cabDetalle = doc.createElement('div');
      cabDetalle.className = 'detalle-cabecera';

      // Miniatura o respaldo (56 px) usando EXACTAMENTE la misma función y los mismos datos del modelo
      const contMin = doc.createElement('div');
      contMin.setAttribute('data-valor', 'detalle-miniatura');
      contMin.className = 'detalle-miniatura';

      const graficoDet = crearGraficoFigura(doc, fDet, opciones, {
        contenedor: contMin,
        claseImg: 'detalle-miniatura-img',
        controlador,
      });
      contMin.append(graficoDet);
      cabDetalle.append(contMin);

      const infoDetalle = doc.createElement('div');
      infoDetalle.className = 'detalle-info';

      const h4 = doc.createElement('h4');
      const nomDet = fDet.nombre
        || (fDet.ref && typeof controlador?.entrada === 'function' ? controlador.entrada(fDet.ref)?.nombre : null)
        || (fDet.ref && typeof controlador?.nombre === 'function' ? controlador.nombre(fDet.ref) : null)
        || t('figura_sin_nombre', {}, 'Figura sin nombre');
      h4.textContent = nomDet;
      infoDetalle.append(h4);

      const pBando = doc.createElement('p');
      pBando.className = 'detalle-bando';
      const txtBando = t(fDet.bando ?? 'heroe', {}, fDet.bando ?? 'heroe');
      pBando.textContent = `${txtBando} · PC: ${fDet.pc} / ${fDet.pc_max ?? fDet.pc}`;
      infoDetalle.append(pBando);

      // Stats ataque / defensa / movimiento
      let atq = '-', def = '-', mov = '-';
      if (fDet.bando === 'heroe' && typeof controlador?.hoja === 'function') {
        const h = controlador.hoja(fDet.id);
        if (h?.dados) {
          atq = h.dados.ataque ?? '-';
          def = h.dados.defensa ?? '-';
          mov = h.dados.movimiento ?? '-';
        }
      } else if (fDet.ref && typeof controlador?.entrada === 'function') {
        const ent = controlador.entrada(fDet.ref);
        if (ent?.stats) {
          atq = ent.stats.ataque ?? '-';
          def = ent.stats.defensa ?? '-';
          mov = ent.stats.movimiento ?? '-';
        }
      }
      const contStats = doc.createElement('div');
      contStats.className = 'detalle-stats';

      const tagAtq = doc.createElement('span');
      tagAtq.className = 'detalle-stat-chip';
      tagAtq.setAttribute('data-stat', 'ataque');
      tagAtq.textContent = `${t('ataque', {}, 'Ataque')}: ${atq}`;
      contStats.append(tagAtq);

      const tagDef = doc.createElement('span');
      tagDef.className = 'detalle-stat-chip';
      tagDef.setAttribute('data-stat', 'defensa');
      tagDef.textContent = `${t('defensa', {}, 'Defensa')}: ${def}`;
      contStats.append(tagDef);

      const tagMov = doc.createElement('span');
      tagMov.className = 'detalle-stat-chip';
      tagMov.setAttribute('data-stat', 'movimiento');
      tagMov.textContent = `${t('movimiento', {}, 'Movimiento')}: ${mov}`;
      contStats.append(tagMov);

      infoDetalle.append(contStats);

      cabDetalle.append(infoDetalle);

      // Botón cerrar-detalle
      const btnCerrar = doc.createElement('button');
      btnCerrar.setAttribute('type', 'button');
      btnCerrar.setAttribute('data-accion', 'cerrar-detalle');
      const txtCerrarDetalle = t('cerrar_detalle', {}, 'Cerrar detalle');
      btnCerrar.setAttribute('aria-label', txtCerrarDetalle);
      btnCerrar.setAttribute('title', txtCerrarDetalle);
      btnCerrar.className = 'detalle-cerrar';
      btnCerrar.textContent = '✕';
      btnCerrar.addEventListener('click', () => {
        if (typeof onCerrarDetalle === 'function') {
          onCerrarDetalle();
        }
      });
      cabDetalle.append(btnCerrar);

      contDetalle.append(cabDetalle);

      // Botón «Ver carta»
      const ent = fDet.ref && typeof controlador?.entrada === 'function' ? controlador.entrada(fDet.ref) : null;
      if (ent) {
        const btnVerCarta = doc.createElement('button');
        btnVerCarta.setAttribute('type', 'button');
        btnVerCarta.setAttribute('data-accion', 'ver-carta');
        btnVerCarta.textContent = t('ver_carta', {}, 'Ver carta');
        btnVerCarta.addEventListener('click', () => {
          if (typeof onVerCarta === 'function') {
            onVerCarta();
          }
        });
        contDetalle.append(btnVerCarta);

        if (verCartaDetalle) {
          const imgCarta = ent.imagenes?.carta_anverso || (esCartaPropia(ent.carta) ? ent.carta : null) || ent.imagenes?.arte || ent.arte;
          const urlCarta = (imgCarta && typeof opciones?.urlMiniatura === 'function') ? opciones.urlMiniatura(imgCarta) : null;
          if (urlCarta) {
            const divCarta = doc.createElement('div');
            divCarta.className = 'detalle-carta-contenedor';
            const imgEl = doc.createElement('img');
            imgEl.className = 'detalle-carta-img';
            imgEl.setAttribute('src', urlCarta);
            imgEl.setAttribute('alt', `Carta de ${nomDet}`);
            divCarta.append(imgEl);
            contDetalle.append(divCarta);
          } else {
            const pSinCarta = doc.createElement('p');
            pSinCarta.className = 'sin-carta-aviso';
            pSinCarta.textContent = t('sin_imagen_carta', {}, 'Sin imagen de carta');
            contDetalle.append(pSinCarta);
          }
        }
      }

      marco.append(contDetalle);
    }
  }

  marco.append(visor);
  marco.append(barraHerramientas);
  marco.append(panelLeyenda);
  contMapa.append(marco);

  // 9. Aplicar centrado inicial solicitado
  if (vista?.centrarEn) {
    let intentos = 0;
    const ejecutarCentrado = () => {
      if (visor?.isConnected === false) {
        return;
      }
      if (typeof visor?.clientWidth === 'number' && visor.clientWidth === 0 && intentos < 10) {
        intentos++;
        if (raf) {
          raf(ejecutarCentrado);
          return;
        }
      }
      centrarEnPos(vista.centrarEn, celdaActual);
      restauracionPendiente = false;
      notificarVista();
      if (typeof onCentrado === 'function') {
        onCentrado();
      }
    };

    if (raf) {
      raf(ejecutarCentrado);
    } else {
      ejecutarCentrado();
    }
  } else if ((vista?.scrollLeft ?? 0) > 0 || (vista?.scrollTop ?? 0) > 0) {
    let intentosScroll = 0;
    const restaurarScroll = () => {
      if (visor?.isConnected === false) return;
      if (typeof visor?.clientWidth === 'number' && visor.clientWidth === 0 && intentosScroll < 10) {
        intentosScroll++;
        if (raf) {
          raf(restaurarScroll);
          return;
        }
      }
      if (vista.scrollLeft != null && visor) visor.scrollLeft = Math.round(vista.scrollLeft);
      if (vista.scrollTop != null && visor) visor.scrollTop = Math.round(vista.scrollTop);
      restauracionPendiente = false;
      programarAlineacion();
    };

    if (raf) {
      raf(restaurarScroll);
    } else {
      restaurarScroll();
    }
  }

  // 9.1 Seguir al héroe tras el paso si se solicitó
  if (seguirEn) {
    let intentosSeguir = 0;
    const ejecutarSeguimiento = () => {
      if (visor?.isConnected === false) return;
      if (typeof visor?.clientWidth === 'number' && visor.clientWidth === 0 && intentosSeguir < 10) {
        intentosSeguir++;
        if (raf) {
          raf(ejecutarSeguimiento);
          return;
        }
      }
      ajustarSeguimiento(seguirEn);
      restauracionPendiente = false;
      notificarVista();
      if (typeof onSeguido === 'function') {
        onSeguido();
      }
    };

    if (raf) {
      raf(ejecutarSeguimiento);
    } else {
      ejecutarSeguimiento();
    }
  }

  programarAlineacion();

  return contMapa;
}

function savedScrollLeftApplied(visor, sLeft, sTop) {
  if (sLeft != null && visor) visor.scrollLeft = Math.round(sLeft);
  if (sTop != null && visor) visor.scrollTop = Math.round(sTop);
  return true;
}
