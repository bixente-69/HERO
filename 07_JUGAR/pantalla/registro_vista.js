/**
 * 07_JUGAR/pantalla/registro_vista.js
 * Vista del registro de acciones y eventos de la partida.
 * Sin DOM global, sin red, sin node:.
 */

import { t, frase, frasesActuales } from './textos.js';

export const ACCIONES_MIRADA_AUTOMATICA = [
  'mover',
  'abrir_puerta',
  'abrir_puerta_secreta',
  'cerrar_puerta',
  'saltar_trampa',
  'desactivar_trampa',
  'aportar_tirada',
  'elegir',
];

/**
 * Determina si la entrada i del registro corresponde a una mirada automática del controlador.
 * Regla: tipo 'mirar' sin dirección ni hacia, cuya entrada anterior es una acción de la lista
 * {mover, abrir_puerta, abrir_puerta_secreta, cerrar_puerta, saltar_trampa, desactivar_trampa, aportar_tirada, elegir}.
 * @param {Array} registro - Lista de entradas del registro.
 * @param {number} i - Índice de la entrada a evaluar.
 * @returns {boolean}
 */
export function esMiradaAutomatica(registro, i) {
  if (registro && !Array.isArray(registro) && typeof registro === 'object') {
    const entrada = registro;
    const anterior = i;
    if (!anterior || typeof anterior !== 'object') return false;
    const tipo = entrada.tipo ?? entrada.accion?.tipo;
    if (tipo !== 'mirar') return false;
    const direccion = entrada.direccion ?? entrada.accion?.direccion;
    const hacia = entrada.hacia ?? entrada.accion?.hacia;
    if (Boolean(direccion) || Boolean(hacia)) return false;
    const tipoAnterior = anterior.tipo ?? anterior.accion?.tipo;
    if (!tipoAnterior) return false;
    return ACCIONES_MIRADA_AUTOMATICA.includes(tipoAnterior);
  }

  if (!Array.isArray(registro) || registro.length === 0) {
    return false;
  }
  const idx = typeof i === 'number' ? i : registro.length - 1;
  if (idx <= 0 || idx >= registro.length) {
    return false;
  }
  const entrada = registro[idx];
  if (!entrada) return false;

  const tipo = entrada.tipo ?? entrada.accion?.tipo;
  if (tipo !== 'mirar') return false;

  const direccion = entrada.direccion ?? entrada.accion?.direccion;
  const hacia = entrada.hacia ?? entrada.accion?.hacia;
  if (Boolean(direccion) || Boolean(hacia)) return false;

  const anterior = registro[idx - 1];
  if (!anterior) return false;

  const tipoAnterior = anterior.tipo ?? anterior.accion?.tipo;
  if (!tipoAnterior) return false;

  return ACCIONES_MIRADA_AUTOMATICA.includes(tipoAnterior);
}

function tieneTexto(valor) {
  return typeof valor === 'string' && valor.trim() !== '';
}

function esBusquedaSalaVacia(ev) {
  return ev?.tipo === 'busqueda_realizada'
    && Array.isArray(ev?.hallazgos) && ev.hallazgos.length === 0
    && Boolean(ev?.zona)
    && (ev.que === 'trampas' || ev.que === 'puertas_secretas' || ev.que === 'puertas secretas');
}

function esMomentoConTitulo(ev) {
  const tipo = ev?.tipo ?? ev?.evento;
  return tipo === 'momento' && tieneTexto(ev?.titulo);
}

/**
 * Comprueba si un evento es visible para el jugador.
 * Omite eventos ocultos (según la lista ocultos de frases.json) y eventos desconocidos.
 * @param {object} ev - Evento a evaluar.
 * @returns {boolean}
 */
export function esEventoVisible(ev) {
  if (!ev) return false;
  const tipo = ev.tipo ?? ev.evento ?? (typeof ev === 'string' ? ev : null);
  if (!tipo || typeof tipo !== 'string') return false;

  // 27/12/2026: un momento sin título ni texto no es visible ni deja línea o bloque.
  if (tipo === 'momento' && !tieneTexto(ev.titulo) && !tieneTexto(ev.texto)) return false;

  const frases = frasesActuales();
  const ocultos = Array.isArray(frases?.ocultos) ? frases.ocultos : [];
  if (ocultos.includes(tipo)) return false;

  const eventos = frases?.eventos;
  if (!eventos || typeof eventos !== 'object') return false;
  return Object.prototype.hasOwnProperty.call(eventos, tipo);
}

function procesarRegistroParaVista(registro) {
  if (!Array.isArray(registro) || registro.length === 0) return [];

  const resultado = [];
  for (let i = 0; i < registro.length; i++) {
    const entrada = registro[i];
    if (!entrada) continue;

    const visibles = (entrada.eventos ?? []).filter((ev) => esEventoVisible(ev));
    // 27/12/2026: si en la misma entrada sigue un momento con título, la búsqueda en sala marca copia con descubre_algo.
    const eventosDibujables = visibles.map((ev, j) => (
      esBusquedaSalaVacia(ev) && visibles.slice(j + 1).some(esMomentoConTitulo)
        ? { ...ev, descubre_algo: true }
        : ev
    ));

    if (esMiradaAutomatica(registro, i)) {
      if (resultado.length > 0) {
        resultado[resultado.length - 1].eventos.push(...eventosDibujables);
      }
    } else {
      resultado.push({
        n: entrada.n,
        accion: entrada.accion,
        tipo: entrada.tipo,
        entrada,
        eventos: [...eventosDibujables],
      });
    }
  }
  return resultado;
}

/**
 * Dibuja la zona de registro de eventos.
 * @param {object} doc - Documento DOM mínimo.
 * @param {object} params - Configuración y datos.
 * @returns {object} Nodo data-zona="registro"
 */
export function dibujarZonaRegistro(doc, {
  registro = [],
  registroPlegado = false,
  controlador,
  resolverNombre,
  onPlegar,
}) {
  const cont = doc.createElement('div');
  cont.setAttribute('data-zona', 'registro');

  const cab = doc.createElement('div');
  cab.className = 'registro-cabecera';

  const tit = doc.createElement('h3');
  tit.textContent = t('registro', {}, 'Registro');
  cab.append(tit);

  const btnPlegar = doc.createElement('button');
  btnPlegar.setAttribute('data-accion', 'plegar-registro');
  btnPlegar.textContent = registroPlegado ? 'Desplegar' : 'Plegar';
  btnPlegar.addEventListener('click', () => {
    if (typeof onPlegar === 'function') {
      onPlegar();
    }
  });
  cab.append(btnPlegar);
  cont.append(cab);

  const fnResolver = typeof resolverNombre === 'function'
    ? resolverNombre
    : (ref) => (typeof controlador?.nombre === 'function' ? controlador.nombre(ref) : ref);

  const entradasProcesadas = procesarRegistroParaVista(registro);
  const bloquesConEventos = entradasProcesadas.filter((item) => item.eventos.length > 0);

  // Zona último: las frases de la última acción que tenga algo visible
  const zonaUltimo = doc.createElement('div');
  zonaUltimo.setAttribute('data-zona', 'ultimo');
  zonaUltimo.className = 'registro-ultimo';

  if (bloquesConEventos.length > 0) {
    const ultAccion = bloquesConEventos[bloquesConEventos.length - 1];
    for (const ev of ultAccion?.eventos ?? []) {
      const p = doc.createElement('p');
      p.textContent = frase(ev, fnResolver);
      zonaUltimo.append(p);
    }
  }
  cont.append(zonaUltimo);

  // Lista de eventos si no está plegado
  if (!registroPlegado) {
    if (bloquesConEventos.length === 0) {
      const vacio = doc.createElement('p');
      vacio.className = 'registro-vacio';
      vacio.textContent = t('sin_eventos', {}, 'Sin eventos');
      cont.append(vacio);
    } else {
      const listaReg = doc.createElement('div');
      listaReg.className = 'registro-entradas';

      const ultimos30 = bloquesConEventos.slice(-30).reverse();
      for (const item of ultimos30) {
        const bloque = doc.createElement('div');
        if (item.n !== undefined) {
          bloque.setAttribute('data-n', String(item.n));
        }
        bloque.className = 'registro-entrada';

        for (const ev of item.eventos) {
          const p = doc.createElement('p');
          p.textContent = frase(ev, fnResolver);
          bloque.append(p);
        }

        listaReg.append(bloque);
      }
      cont.append(listaReg);
    }
  }

  return cont;
}

/**
 * Dibuja la franja de lo último que ha pasado en la partida (H34).
 * Devuelve un nodo data-zona="franja-ultimo" con UNA línea (texto del último suceso visible,
 * con data-n; si aún no hay nada: «Aún no ha pasado nada.») y un botón data-accion="abrir-registro"
 * con el texto «Registro» que llama a onAbrir().
 * @param {object} doc - Documento DOM mínimo.
 * @param {object} params - { registro = [], resolverNombre, onAbrir }
 * @returns {object} Nodo data-zona="franja-ultimo"
 */
export function dibujarFranjaUltimo(doc, {
  registro = [],
  resolverNombre,
  onAbrir,
} = {}) {
  const cont = doc.createElement('div');
  cont.setAttribute('data-zona', 'franja-ultimo');
  cont.className = 'franja-ultimo';

  const fnResolver = typeof resolverNombre === 'function'
    ? resolverNombre
    : (ref) => ref;

  const entradasProcesadas = procesarRegistroParaVista(registro);
  const bloquesConEventos = entradasProcesadas.filter((item) => item.eventos.length > 0);

  const linea = doc.createElement('p');
  linea.className = 'franja-ultimo-texto';

  if (bloquesConEventos.length > 0) {
    const ultBloque = bloquesConEventos[bloquesConEventos.length - 1];
    const ultEvento = ultBloque.eventos[ultBloque.eventos.length - 1];
    const nVal = ultEvento?.n !== undefined ? ultEvento.n : ultBloque.n;
    if (nVal !== undefined) {
      linea.setAttribute('data-n', String(nVal));
    }
    linea.textContent = frase(ultEvento, fnResolver);
  } else {
    linea.textContent = 'Aún no ha pasado nada.';
  }
  cont.append(linea);

  const btn = doc.createElement('button');
  btn.setAttribute('data-accion', 'abrir-registro');
  btn.textContent = 'Registro';
  btn.addEventListener('click', () => {
    if (typeof onAbrir === 'function') {
      onAbrir();
    }
  });
  cont.append(btn);

  hacerFranjaMovible(doc, cont);

  return cont;
}

/* ==========================================================================
   Franja del último suceso MOVIBLE (mesa de juego)
   - Se arrastra desde el asa ⠿ (ratón, dedo o flechas del teclado); doble clic en el asa la devuelve a su sitio.
   - La posición elegida se recuerda entre partidas.
   - Se aparta sola cuando debajo queda lo que se está jugando (héroe en turno, casillas a las que puede ir,
     objetivos elegibles…) y vuelve a su sitio cuando deja de estorbar.
   Solo actúa cuando la franja flota sobre el tablero (modo mesa); en la vista normal no cambia nada.
   ========================================================================== */
const CLAVE_POS_FRANJA = 'hero.franjaUltimo.posicion';
const SEL_JUEGO_DEBAJO = [
  '[data-activa="true"]',
  '[data-seleccionado="true"]',
  '[data-alcanzable="true"]',
  '[data-elegible="true"]',
  '[data-ruta="true"]',
  '[data-ruta-destino="true"]',
  '[data-camino-elegido="true"]',
  '[data-objetivo]',
].join(', ');
const MARGEN_FRANJA = 8;
let posFranjaGuardada; // undefined = aún sin leer; null = en su sitio de fábrica
let franjaViva = null;
let vigilanciaPuesta = false;
let comprobacionPendiente = false;
let respetarSoltada = false; // la acaba de dejar el jugador: no se aparta hasta que cambie lo que hay en juego
let firmaAlSoltar = '';

function leerPosFranja(win) {
  if (posFranjaGuardada !== undefined) return posFranjaGuardada;
  posFranjaGuardada = null;
  try {
    const txt = win?.localStorage?.getItem(CLAVE_POS_FRANJA);
    const p = txt ? JSON.parse(txt) : null;
    if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) posFranjaGuardada = { x: p.x, y: p.y };
  } catch { /* sin almacenamiento: se queda en su sitio */ }
  return posFranjaGuardada;
}

function guardarPosFranja(win, pos) {
  posFranjaGuardada = pos;
  try {
    if (pos) win?.localStorage?.setItem(CLAVE_POS_FRANJA, JSON.stringify(pos));
    else win?.localStorage?.removeItem(CLAVE_POS_FRANJA);
  } catch { /* nada */ }
}

function franjaFlota(cont, win) {
  if (!cont?.isConnected || typeof win?.getComputedStyle !== 'function') return false;
  const cs = win.getComputedStyle(cont);
  return cs.display !== 'none' && (cs.position === 'absolute' || cs.position === 'fixed');
}

function limitarFranja(p, caja, win) {
  const ancho = win.innerWidth || 0;
  const alto = win.innerHeight || 0;
  return {
    x: Math.round(Math.min(Math.max(p.x, 0), Math.max(0, ancho - caja.width))),
    y: Math.round(Math.min(Math.max(p.y, 0), Math.max(0, alto - caja.height))),
  };
}

function ponerFranjaEn(cont, p) {
  if (p) {
    cont.setAttribute('data-posicion', 'libre');
    cont.style.left = `${p.x}px`;
    cont.style.top = `${p.y}px`;
  } else {
    cont.removeAttribute('data-posicion');
    cont.style.left = '';
    cont.style.top = '';
  }
}

function seSolapan(a, b) {
  return a.left < b.right + MARGEN_FRANJA && a.right + MARGEN_FRANJA > b.left
    && a.top < b.bottom + MARGEN_FRANJA && a.bottom + MARGEN_FRANJA > b.top;
}

/** Cuántas cosas quedarían debajo de la franja si estuviera en «caja». */
function cosasDebajo(caja, rects) {
  let n = 0;
  for (const r of rects) if (seSolapan(caja, r)) n += 1;
  return n;
}

function rectsDelJuego(doc, win) {
  const raiz = doc.querySelector('[data-jugar="raiz"]');
  if (!raiz) return [];
  const marco = raiz.querySelector('.mapa-visor')?.getBoundingClientRect?.();
  const rects = [];
  for (const el of raiz.querySelectorAll(SEL_JUEGO_DEBAJO)) {
    if (!el.closest?.('.mapa-visor')) continue; // solo lo que está sobre el tablero
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    // lo que está fuera de la parte visible del plano no cuenta
    if (marco && (r.right < marco.left || r.left > marco.right || r.bottom < marco.top || r.top > marco.bottom)) continue;
    if (r.bottom < 0 || r.top > (win.innerHeight || 0)) continue;
    rects.push(r);
  }
  return rects;
}

function firmaDe(cont, rects) {
  const texto = cont.querySelector?.('.franja-ultimo-texto')?.textContent ?? '';
  return `${texto}|${rects.map((r) => `${Math.round(r.left)},${Math.round(r.top)}`).join(';')}`;
}

function soltadaPorElJugador(doc, cont) {
  respetarSoltada = true;
  firmaAlSoltar = firmaDe(cont, rectsDelJuego(doc, doc.defaultView));
}

/** Coloca la franja: en la posición del jugador (o la de fábrica) salvo que tape el juego; entonces se aparta. */
function colocarFranja(doc, cont) {
  const win = doc.defaultView;
  if (!franjaFlota(cont, win)) return;
  if (cont.getAttribute('data-moviendo') === 'true') return;
  const juego = rectsDelJuego(doc, win);
  if (respetarSoltada) {
    if (firmaDe(cont, juego) === firmaAlSoltar) return;
    respetarSoltada = false; // ha pasado algo en la partida (o se ha movido el plano)
  }
  ponerFranjaEn(cont, leerPosFranja(win));
  cont.removeAttribute('data-apartada');
  const caja = cont.getBoundingClientRect();
  if (!caja.width) return;
  const tapadas = cosasDebajo(caja, juego);
  if (tapadas === 0) return;

  // Sitios de repuesto: esquinas del plano (debajo de la barra de arriba) y centro de arriba
  const arriba = caja.top;
  const ancho = win.innerWidth || 0;
  const alto = win.innerHeight || 0;
  const candidatos = [
    { x: ancho - caja.width - MARGEN_FRANJA, y: arriba },
    { x: MARGEN_FRANJA, y: alto - caja.height - MARGEN_FRANJA },
    { x: ancho - caja.width - MARGEN_FRANJA, y: alto - caja.height - MARGEN_FRANJA },
    { x: (ancho - caja.width) / 2, y: alto - caja.height - MARGEN_FRANJA },
    { x: MARGEN_FRANJA, y: arriba },
  ];
  // que tampoco caiga encima de la ventana de juego (turno, acciones…), los avisos o una elección pendiente
  const estorbos = [...doc.querySelectorAll('[data-jugar="raiz"] .ventana-juego, [data-jugar="raiz"] [data-zona="avisos"], [data-jugar="raiz"] > [data-zona="eleccion"]')]
    .map((e) => e.getBoundingClientRect()).filter((r) => r.width && r.height);
  let mejor = null;
  let mejorPuntos = Infinity;
  for (const c of candidatos) {
    const p = limitarFranja(c, caja, win);
    const r = { left: p.x, top: p.y, right: p.x + caja.width, bottom: p.y + caja.height };
    const puntos = cosasDebajo(r, juego) * 10 + cosasDebajo(r, estorbos) * 25;
    if (puntos < mejorPuntos) { mejor = p; mejorPuntos = puntos; }
    if (puntos === 0) break;
  }
  if (mejor && mejorPuntos < tapadas * 10) {
    ponerFranjaEn(cont, mejor);
    cont.setAttribute('data-apartada', 'true');
  }
}

function programarComprobacion(doc) {
  if (comprobacionPendiente) return;
  const win = doc.defaultView;
  comprobacionPendiente = true;
  const hacer = () => {
    comprobacionPendiente = false;
    const viva = franjaViva?.isConnected ? franjaViva : doc.querySelector?.('[data-jugar="raiz"] [data-zona="franja-ultimo"]');
    if (viva) colocarFranja(doc, viva);
  };
  if (typeof win?.requestAnimationFrame === 'function') win.requestAnimationFrame(hacer);
  else setTimeout(hacer, 0);
  // la partida puede volver a dibujarse un poco después del clic: otra comprobación de seguridad
  setTimeout(() => { if (!comprobacionPendiente) hacer(); }, 300);
}

function vigilarFranja(doc) {
  if (vigilanciaPuesta) return;
  const win = doc.defaultView;
  if (!win || typeof doc.addEventListener !== 'function') return;
  vigilanciaPuesta = true;
  const avisar = () => programarComprobacion(doc);
  // el plano se desplaza, se acerca o se aleja sin volver a dibujarse: se comprueba de nuevo
  doc.addEventListener('scroll', avisar, true);
  doc.addEventListener('wheel', avisar, { passive: true, capture: true });
  doc.addEventListener('pointerup', avisar, true);
  doc.addEventListener('click', avisar, true);
  win.addEventListener?.('resize', avisar);
}

function hacerFranjaMovible(doc, cont) {
  const win = doc?.defaultView;
  if (!win || typeof cont?.prepend !== 'function') return;
  const asa = doc.createElement('span');
  asa.className = 'franja-asa';
  asa.textContent = '⠿';
  asa.setAttribute('role', 'button');
  asa.setAttribute('tabindex', '0');
  asa.setAttribute('title', 'Arrastra para mover este aviso. Doble clic: devolverlo a su sitio.');
  asa.setAttribute('aria-label', 'Mover el aviso del último suceso');
  cont.prepend(asa);

  asa.addEventListener('pointerdown', (e) => {
    if (e?.button != null && e.button !== 0) return;
    if (!franjaFlota(cont, win)) return;
    const caja = cont.getBoundingClientRect();
    const dx = e.clientX - caja.left;
    const dy = e.clientY - caja.top;
    cont.setAttribute('data-moviendo', 'true');
    cont.removeAttribute('data-apartada');
    ponerFranjaEn(cont, { x: caja.left, y: caja.top });
    e.preventDefault?.();
    const alMover = (ev) => ponerFranjaEn(cont, limitarFranja({ x: ev.clientX - dx, y: ev.clientY - dy }, caja, win));
    const alSoltar = () => {
      doc.removeEventListener('pointermove', alMover);
      doc.removeEventListener('pointerup', alSoltar);
      doc.removeEventListener('pointercancel', alSoltar);
      cont.removeAttribute('data-moviendo');
      const c = cont.getBoundingClientRect();
      guardarPosFranja(win, { x: Math.round(c.left), y: Math.round(c.top) });
      soltadaPorElJugador(doc, cont);
    };
    doc.addEventListener('pointermove', alMover);
    doc.addEventListener('pointerup', alSoltar);
    doc.addEventListener('pointercancel', alSoltar);
  });
  asa.addEventListener('dblclick', () => {
    guardarPosFranja(win, null);
    respetarSoltada = false;
    colocarFranja(doc, cont);
  });
  asa.addEventListener('keydown', (e) => {
    const d = { ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] }[e?.key];
    if (!d || !franjaFlota(cont, win)) return;
    e.preventDefault?.();
    const c = cont.getBoundingClientRect();
    const p = limitarFranja({ x: c.left + d[0], y: c.top + d[1] }, c, win);
    ponerFranjaEn(cont, p);
    cont.removeAttribute('data-apartada');
    guardarPosFranja(win, p);
    soltadaPorElJugador(doc, cont);
  });

  franjaViva = cont;
  vigilarFranja(doc);
  programarComprobacion(doc); // en cuanto esté en pantalla
}
