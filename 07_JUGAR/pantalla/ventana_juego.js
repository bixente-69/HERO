/**
 * 07_JUGAR/pantalla/ventana_juego.js
 * A8o · la «ventanita de juego» del modo mesa: UNA sola ventana que se puede MOVER por encima del plano,
 * AGRANDAR a conveniencia (tirador de la esquina: ancho y alto; el contenido se AJUSTA al tamaño, no crece)
 * y que lleva pestañas pequeñas (Turno · Héroe · Registro · Objetivo), de modo que todas las opciones
 * caben dentro en DOS filas y nada obliga a salir del tablero. Sin dependencias, sin innerHTML.
 *
 * Ganchos (ver PANTALLA.md §A8o):
 *   [data-zona="ventana-juego"][data-pestana="turno|heroe|registro|objetivo"][data-posicion="libre"?][data-tamano="propio"?]
 *   [data-vj="asa"]  [data-vj="centrar"]  [data-vj="redimensionar"]  [data-vj-pestana="<id>"]  [data-vj-panel="<id>"][data-activo]
 */

export const PASO_TECLADO = 24;
export const ANCHO_BASE = 460; // ancho de arranque (px): a este ancho todo cabe en dos filas
export const ANCHO_MAXIMO = 900;
export const ANCHO_CONTENIDO = 560; // a partir de este ancho el contenido de las pestañas se ve a tamaño normal
export const ESCALA_MINIMA = 0.82; // a anchos menores se encoge hasta esto para que quepa más sin hacer scroll
const ANCHO_MINIMO = 300;
const ALTO_CUERPO_MINIMO = 120;
const ALTO_MINIMO_VISIBLE = 96; // lo mínimo de alto que siempre debe quedar a la vista (la fila de pestañas)
const MARGEN = 6;

function acotar(valor, min, max) {
  return Math.min(Math.max(valor, min), max);
}

/**
 * Mantiene la ventana dentro de la pantalla: nunca se sale por los lados ni se esconde por abajo.
 * @param {{x:number,y:number}} pos esquina superior izquierda deseada
 * @param {{ancho:number,alto:number}} pantalla tamaño de la pantalla
 * @param {{ancho:number,alto:number}} ventana tamaño de la ventana
 */
export function limitarPosicion(pos, pantalla, ventana) {
  const vw = Number(pantalla?.ancho) || 0;
  const vh = Number(pantalla?.alto) || 0;
  const w = Number(ventana?.ancho) || 0;
  const h = Number(ventana?.alto) || 0;
  const maxX = Math.max(0, vw - w);
  const maxY = Math.max(0, vh - Math.min(h, ALTO_MINIMO_VISIBLE));
  return {
    x: Math.round(acotar(Number(pos?.x) || 0, 0, maxX)),
    y: Math.round(acotar(Number(pos?.y) || 0, 0, maxY)),
  };
}

/**
 * Decide por dónde se ancla la ventana: si está en la mitad de abajo de la pantalla se ancla por su borde
 * inferior (al abrir un panel crece HACIA ARRIBA, donde hay sitio); si está arriba, por el borde superior (crece hacia abajo).
 * @param {{x:number,y:number}} pos esquina superior izquierda
 * @returns {{x:number,y:number}|{x:number,abajo:number}}
 */
export function anclarPosicion(pos, pantalla, ventana) {
  const vh = Number(pantalla?.alto) || 0;
  const h = Number(ventana?.alto) || 0;
  const y = Number(pos?.y) || 0;
  const x = Math.round(Number(pos?.x) || 0);
  if (vh > 0 && y + h / 2 > vh / 2) return { x, abajo: Math.max(0, Math.round(vh - (y + h))) };
  return { x, y: Math.round(y) };
}

/**
 * Escala del contenido de las pestañas y de los paneles (Héroe, Registro, Objetivo, menú de Acción, hoja de Atacar…)
 * para un ancho de ventana: tamaño normal (1) desde 560 px; más estrecha, se encoge hasta 0,82 para que quepa
 * más sin hacer scroll. NO escala la fila de pestañas ni la barra Mover · Acción · Terminar (ya son compactas).
 */
export function escalaPara(ancho) {
  const a = Number(ancho) || 0;
  return Math.round(acotar(a / ANCHO_CONTENIDO, ESCALA_MINIMA, 1) * 100) / 100;
}

/**
 * Acota el tamaño elegido: ancho entre 300 px y lo que quepa (hasta 900 px); alto del cuerpo
 * (lo que se ve de la pestaña abierta) entre 120 px y la pantalla. `alto` null = el de siempre.
 */
export function limitarTamano(tam, pantalla) {
  const vw = Number(pantalla?.ancho) || 0;
  const vh = Number(pantalla?.alto) || 0;
  const maxAncho = Math.max(0, Math.min(vw - 2 * MARGEN, ANCHO_MAXIMO));
  const minAncho = Math.min(ANCHO_MINIMO, maxAncho);
  const ancho = Math.round(acotar(Number(tam?.ancho) || ANCHO_BASE, minAncho, maxAncho));
  const alto = tam?.alto == null
    ? null
    : Math.round(acotar(Number(tam.alto) || 0, ALTO_CUERPO_MINIMO, Math.max(ALTO_CUERPO_MINIMO, vh - 2 * MARGEN - 60)));
  return { ancho, alto };
}

function construirEstilo(pos, tam, altoPantalla) {
  const partes = [];
  if (pos) {
    partes.push(`left:${pos.x}px`);
    if (pos.abajo != null) partes.push(`bottom:${pos.abajo}px`, 'top:auto'); else partes.push(`top:${pos.y}px`, 'bottom:auto');
    partes.push('right:auto', 'transform:none');
    // sitio que queda en la dirección en la que crece (hacia arriba si está anclada por abajo)
    if (altoPantalla > 0) partes.push(`--vj-espacio:${Math.max(120, Math.round(altoPantalla - (pos.abajo != null ? pos.abajo + 120 : pos.y + 110)))}px`);
  }
  if (tam) {
    partes.push(`--vj-ancho:${tam.ancho}px`, `--vj-escala:${escalaPara(tam.ancho)}`);
    if (tam.alto != null) partes.push(`--vj-cuerpo-alto:${tam.alto}px`);
  }
  return partes.length > 0 ? `${partes.join(';')};` : '';
}

function tamanoPantalla(doc) {
  const v = doc?.defaultView;
  return { ancho: v?.innerWidth ?? 0, alto: v?.innerHeight ?? 0 };
}

/**
 * @param {Document} doc
 * @param {object} p
 * @param {Array<{id:string,titulo:string,nodo:object|null,marca?:string}>} p.paneles pestañas, en orden
 * @param {string} p.activa id de la pestaña abierta
 * @param {{x:number,y:number}|null} p.posicion posición elegida por el jugador (null = la de fábrica)
 * @param {{ancho:number,alto:number|null}|null} p.tamano tamaño elegido por el jugador (null = el de fábrica)
 * @param {(id:string)=>void} p.onPestana
 * @param {(pos:{x:number,y:number}|null)=>void} p.onPosicion
 * @param {(tam:{ancho:number,alto:number|null}|null)=>void} p.onTamano
 * @returns {object} nodo data-zona="ventana-juego"
 */
export function dibujarVentanaJuego(doc, { paneles = [], activa = 'turno', posicion = null, tamano = null, onPestana, onPosicion, onTamano } = {}) {
  const lista = paneles.filter((p) => p && p.nodo);
  const ids = lista.map((p) => p.id);
  const abierta = ids.includes(activa) ? activa : (ids[0] ?? 'turno');

  let pos = posicion ? { ...posicion } : null; // {x, y} anclada por arriba o {x, abajo} anclada por abajo
  let tam = tamano ? { ancho: tamano.ancho, alto: tamano.alto ?? null } : null;

  const ventana = doc.createElement('div');
  ventana.setAttribute('data-zona', 'ventana-juego');
  ventana.setAttribute('data-pestana', abierta);
  ventana.className = 'ventana-juego';

  // contenido que se escala (zoom) al agrandar la ventana
  const escala = doc.createElement('div');
  escala.className = 'vj-escala';

  // --- fila 1: asa para arrastrar · pestañas pequeñas · volver a su sitio
  const fila = doc.createElement('div');
  fila.className = 'vj-cabecera';

  const asa = doc.createElement('button');
  asa.setAttribute('type', 'button');
  asa.setAttribute('data-vj', 'asa');
  asa.className = 'vj-asa';
  asa.setAttribute('aria-label', 'Mover la ventana de juego');
  asa.setAttribute('title', 'Arrastra para mover la ventana');
  asa.textContent = '⠿';
  fila.append(asa);

  const pestanas = doc.createElement('div');
  pestanas.className = 'vj-pestanas';
  pestanas.setAttribute('role', 'tablist');
  for (const p of lista) {
    const b = doc.createElement('button');
    b.setAttribute('type', 'button');
    b.setAttribute('role', 'tab');
    b.setAttribute('data-vj-pestana', p.id);
    b.setAttribute('aria-selected', p.id === abierta ? 'true' : 'false');
    b.className = 'vj-pestana';
    b.textContent = p.marca ? `${p.titulo} ${p.marca}` : p.titulo;
    b.addEventListener('click', () => {
      // tocar la pestaña abierta (que no sea la del turno) la cierra y vuelve al turno
      const destino = p.id === ventana.getAttribute('data-pestana') && p.id !== ids[0] ? ids[0] : p.id;
      abrirPestana(destino);
      if (typeof onPestana === 'function') onPestana(destino);
    });
    pestanas.append(b);
  }
  fila.append(pestanas);

  const btnCentrar = doc.createElement('button');
  btnCentrar.setAttribute('type', 'button');
  btnCentrar.setAttribute('data-vj', 'centrar');
  btnCentrar.className = 'vj-centrar';
  btnCentrar.setAttribute('aria-label', 'Volver a poner la ventana en su sitio y a su tamaño');
  btnCentrar.setAttribute('title', 'Volver a poner la ventana en su sitio y a su tamaño');
  btnCentrar.textContent = '⤓';
  btnCentrar.addEventListener('click', () => {
    pos = null;
    tam = null;
    pintar();
    if (typeof onPosicion === 'function') onPosicion(null);
    if (typeof onTamano === 'function') onTamano(null);
  });
  fila.append(btnCentrar);
  escala.append(fila);

  // --- fila 2 y siguientes: el panel de la pestaña abierta (todos en el DOM; solo se ve el activo)
  const cuerpo = doc.createElement('div');
  cuerpo.className = 'vj-cuerpo';
  for (const p of lista) {
    const panel = doc.createElement('div');
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('data-vj-panel', p.id);
    panel.setAttribute('data-activo', p.id === abierta ? 'true' : 'false');
    panel.className = 'vj-panel';
    panel.append(p.nodo);
    cuerpo.append(panel);
  }
  escala.append(cuerpo);
  ventana.append(escala);

  // cambiar de pestaña es cosa de la ventana: se hace al instante, sin redibujar el tablero
  function abrirPestana(id) {
    ventana.setAttribute('data-pestana', id);
    for (const boton of pestanas.children) {
      boton.setAttribute('aria-selected', boton.getAttribute('data-vj-pestana') === id ? 'true' : 'false');
    }
    for (const panel of cuerpo.children) {
      panel.setAttribute('data-activo', panel.getAttribute('data-vj-panel') === id ? 'true' : 'false');
    }
  }

  // --- tirador de la esquina
  const tirador = doc.createElement('button');
  tirador.setAttribute('type', 'button');
  tirador.setAttribute('data-vj', 'redimensionar');
  tirador.className = 'vj-redim';
  tirador.setAttribute('aria-label', 'Cambiar el tamaño de la ventana de juego');
  tirador.setAttribute('title', 'Arrastra para agrandar o encoger la ventana');
  ventana.append(tirador);

  function pintar() {
    const estilo = construirEstilo(pos, tam, tamanoPantalla(doc).alto);
    if (estilo) ventana.setAttribute('style', estilo); else ventana.removeAttribute('style');
    if (pos) ventana.setAttribute('data-posicion', 'libre'); else ventana.removeAttribute('data-posicion');
    if (tam) ventana.setAttribute('data-tamano', 'propio'); else ventana.removeAttribute('data-tamano');
    btnCentrar.hidden = !(pos || tam);
  }
  pintar();

  function medir() {
    const caja = typeof ventana.getBoundingClientRect === 'function' ? ventana.getBoundingClientRect() : null;
    return caja && caja.width ? caja : null;
  }

  // --- arrastrar (ratón, dedo o flechas del teclado desde el asa)
  function mover(deseada, caja) {
    pos = limitarPosicion(deseada, tamanoPantalla(doc), { ancho: caja.width, alto: caja.height });
    pintar();
  }
  // tras mover o agrandar, se ancla por abajo o por arriba según en qué mitad de la pantalla quede
  function anclar() {
    const c = medir();
    if (!c || !pos) return;
    const arriba = pos.abajo != null ? { x: pos.x, y: c.top } : pos;
    pos = anclarPosicion(arriba, tamanoPantalla(doc), { alto: c.height });
    pintar();
  }
  asa.addEventListener('pointerdown', (e) => {
    if (e?.button != null && e.button !== 0) return;
    const caja = medir();
    if (!caja) return;
    const dx = e.clientX - caja.left;
    const dy = e.clientY - caja.top;
    ventana.setAttribute('data-moviendo', 'true');
    if (typeof e.preventDefault === 'function') e.preventDefault();
    const alMover = (ev) => mover({ x: ev.clientX - dx, y: ev.clientY - dy }, caja);
    const alSoltar = () => {
      doc.removeEventListener('pointermove', alMover);
      doc.removeEventListener('pointerup', alSoltar);
      doc.removeEventListener('pointercancel', alSoltar);
      ventana.removeAttribute('data-moviendo');
      anclar();
      if (pos && typeof onPosicion === 'function') onPosicion(pos);
    };
    doc.addEventListener('pointermove', alMover);
    doc.addEventListener('pointerup', alSoltar);
    doc.addEventListener('pointercancel', alSoltar);
  });
  asa.addEventListener('keydown', (e) => {
    const delta = { ArrowLeft: [-PASO_TECLADO, 0], ArrowRight: [PASO_TECLADO, 0], ArrowUp: [0, -PASO_TECLADO], ArrowDown: [0, PASO_TECLADO] }[e?.key];
    if (!delta) return;
    const caja = medir();
    if (!caja) return;
    if (typeof e.preventDefault === 'function') e.preventDefault();
    mover({ x: caja.left + delta[0], y: caja.top + delta[1] }, caja);
    anclar();
    if (pos && typeof onPosicion === 'function') onPosicion(pos);
  });

  // --- agrandar / encoger (tirador de la esquina de abajo a la derecha; el borde de arriba a la izquierda no se mueve)
  function altoCuerpoDeFabrica(pantalla) {
    return Math.round(acotar(0.38 * pantalla.alto, 160, 360)); // el mismo que el de fábrica del CSS
  }
  function aplicarTamano(nuevo, pantalla) {
    tam = limitarTamano(nuevo, pantalla);
    pintar();
    // al crecer no debe salirse por la derecha ni por abajo: se corre la ventana lo justo
    const c = medir();
    if (c && pos) {
      const corrida = limitarPosicion({ x: Math.min(pos.x, pantalla.ancho - c.width), y: Math.min(pos.y, pantalla.alto - c.height) }, pantalla, { ancho: c.width, alto: c.height });
      if (corrida.x !== pos.x || corrida.y !== pos.y) {
        pos = corrida;
        pintar();
      }
    }
  }
  function pasarAPosicionLibre(caja, pantalla) {
    // mientras se agranda, el borde de arriba a la izquierda no se mueve: se ancla por arriba
    if (!pos || pos.abajo != null) pos = limitarPosicion({ x: caja.left, y: caja.top }, pantalla, { ancho: caja.width, alto: caja.height });
    pintar();
  }
  tirador.addEventListener('pointerdown', (e) => {
    if (e?.button != null && e.button !== 0) return;
    const caja = medir();
    if (!caja) return;
    const pantalla = tamanoPantalla(doc);
    pasarAPosicionLibre(caja, pantalla);
    const anchoIni = caja.width;
    const altoIni = tam?.alto ?? altoCuerpoDeFabrica(pantalla);
    const x0 = e.clientX;
    const y0 = e.clientY;
    ventana.setAttribute('data-redimensionando', 'true');
    if (typeof e.preventDefault === 'function') e.preventDefault();
    const alMover = (ev) => aplicarTamano({ ancho: anchoIni + (ev.clientX - x0), alto: altoIni + (ev.clientY - y0) }, pantalla);
    const alSoltar = () => {
      doc.removeEventListener('pointermove', alMover);
      doc.removeEventListener('pointerup', alSoltar);
      doc.removeEventListener('pointercancel', alSoltar);
      ventana.removeAttribute('data-redimensionando');
      anclar();
      if (typeof onTamano === 'function') onTamano(tam);
      if (pos && typeof onPosicion === 'function') onPosicion(pos);
    };
    doc.addEventListener('pointermove', alMover);
    doc.addEventListener('pointerup', alSoltar);
    doc.addEventListener('pointercancel', alSoltar);
  });
  tirador.addEventListener('keydown', (e) => {
    const delta = { ArrowLeft: [-PASO_TECLADO, 0], ArrowRight: [PASO_TECLADO, 0], ArrowUp: [0, -PASO_TECLADO], ArrowDown: [0, PASO_TECLADO] }[e?.key];
    if (!delta) return;
    const caja = medir();
    if (!caja) return;
    if (typeof e.preventDefault === 'function') e.preventDefault();
    const pantalla = tamanoPantalla(doc);
    pasarAPosicionLibre(caja, pantalla);
    aplicarTamano({ ancho: caja.width + delta[0], alto: (tam?.alto ?? altoCuerpoDeFabrica(pantalla)) + delta[1] }, pantalla);
    anclar();
    if (typeof onTamano === 'function') onTamano(tam);
    if (pos && typeof onPosicion === 'function') onPosicion(pos);
  });

  return ventana;
}
