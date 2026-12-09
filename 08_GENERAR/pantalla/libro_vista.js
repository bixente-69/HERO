/**
 * 08_GENERAR/pantalla/libro_vista.js
 * Pantalla del libro para leer e imprimir de la campaña (A9b2).
 * Módulo ES puro, sin dependencias externas.
 */

import { TX } from './textos.js';

// Ancho de una hoja A4 en píxeles CSS (96 ppp) y último manejador de redimensionado (para no acumularlos).
const ANCHO_A4_PX = 794;
let manejadorResize = null;

/**
 * Reduce el visor a escala cuando el marco es más estrecho que una hoja A4 (móvil), manteniendo la altura útil.
 * @param {HTMLElement} marco - contenedor del visor.
 * @param {HTMLIFrameElement} iframe - visor del libro.
 */
function ajustarEscalaVisor(marco, iframe) {
  const ancho = marco?.clientWidth;
  if (!Number.isFinite(ancho) || ancho <= 0 || ancho >= ANCHO_A4_PX) return;
  const k = ancho / ANCHO_A4_PX;
  const alto = Math.max(480, Math.round((globalThis.innerHeight ?? 800) * 0.65));
  iframe.style.width = `${ANCHO_A4_PX}px`;
  iframe.style.height = `${Math.round(alto / k)}px`;
  iframe.style.minHeight = '0';
  iframe.style.transformOrigin = '0 0';
  iframe.style.transform = `scale(${k})`;
  marco.style.height = `${alto}px`;
}

/**
 * Dibuja la fase de carga del libro de campaña.
 * @param {Element} raiz - Contenedor raíz donde se monta la vista.
 * @param {object} estado - Estado ({ fase: 'libro_cargando', id }).
 */
export function dibujarLibroCargando(raiz, estado) {
  const doc = raiz?.ownerDocument ?? globalThis.document;

  const contenedor = doc.createElement('div');
  contenedor.setAttribute('data-generar', 'fase');
  contenedor.setAttribute('data-fase', 'libro_cargando');
  contenedor.setAttribute('data-valor', 'libro_cargando');
  contenedor.classList.add('generar-pantalla', 'generar-cargando-contenedor');

  const mensaje = doc.createElement('p');
  mensaje.setAttribute('data-generar', 'cargando');
  mensaje.classList.add('generar-cargando');
  mensaje.textContent = TX.libro.cargando;

  contenedor.append(mensaje);
  raiz.replaceChildren(contenedor);
}

/**
 * Construye la botonera de acciones del libro (guardar html, hacer pdf/cancelar, volver).
 * @param {Document} doc - Documento DOM.
 * @param {object} estado - Estado actual del libro.
 * @param {object} controlador - Controlador de generación.
 * @returns {Element}
 */
function construirAccionesLibro(doc, estado, controlador) {
  const fila = doc.createElement('div');
  fila.classList.add('generar-botones-fila', 'generar-libro-acciones');

  const bloqueado = Boolean(estado?.cargando || estado?.haciendoPdf);

  // 1. Guardar copia en HTML
  const btnGuardarHtml = doc.createElement('button');
  btnGuardarHtml.type = 'button';
  btnGuardarHtml.setAttribute('data-generar', 'boton');
  btnGuardarHtml.setAttribute('data-accion', 'guardar-html');
  btnGuardarHtml.classList.add('generar-boton', 'generar-boton-principal');
  btnGuardarHtml.textContent = TX.libro.botonGuardarHtml;

  btnGuardarHtml.disabled = bloqueado;
  if (bloqueado) {
    btnGuardarHtml.setAttribute('aria-disabled', 'true');
  }

  btnGuardarHtml.addEventListener('click', () => {
    if (!btnGuardarHtml.disabled && !estado?.haciendoPdf) {
      controlador?.guardarLibro?.('html');
    }
  });

  // 2. Hacer PDF o Cancelar mientras se genera
  const btnPdf = doc.createElement('button');
  btnPdf.type = 'button';
  btnPdf.setAttribute('data-generar', 'boton');

  if (estado?.haciendoPdf) {
    btnPdf.setAttribute('data-accion', 'cancelar');
    btnPdf.classList.add('generar-boton', 'generar-boton-secundario');
    btnPdf.textContent = TX.libro.botonCancelarPdf;

    btnPdf.addEventListener('click', () => {
      controlador?.cancelar?.();
    });
  } else {
    btnPdf.setAttribute('data-accion', 'hacer-pdf');
    btnPdf.classList.add('generar-boton', 'generar-boton-secundario');
    btnPdf.textContent = TX.libro.botonHacerPdf;

    const pdfDeshabilitado = Boolean(estado?.cargando);
    btnPdf.disabled = pdfDeshabilitado;
    if (pdfDeshabilitado) {
      btnPdf.setAttribute('aria-disabled', 'true');
    }

    btnPdf.addEventListener('click', () => {
      if (!btnPdf.disabled) {
        controlador?.guardarLibro?.('pdf');
      }
    });
  }

  // 3. Volver
  const btnVolver = doc.createElement('button');
  btnVolver.type = 'button';
  btnVolver.setAttribute('data-generar', 'boton');
  btnVolver.setAttribute('data-accion', 'volver');
  btnVolver.classList.add('generar-boton', 'generar-boton-texto');
  btnVolver.textContent = TX.libro.botonVolver;

  if (estado?.haciendoPdf) {
    btnVolver.disabled = true;
    btnVolver.setAttribute('aria-disabled', 'true');
  }

  btnVolver.addEventListener('click', () => {
    if (!btnVolver.disabled) {
      controlador?.volver?.();
    }
  });

  fila.append(btnGuardarHtml, btnPdf, btnVolver);
  return fila;
}

/**
 * Dibuja la pantalla del libro para leer e imprimir.
 * @param {Element} raiz - Contenedor raíz donde se monta la vista.
 * @param {object} estado - Estado del controlador ({ fase: 'libro', id, titulo, html, cargando, haciendoPdf, guardado, avisoPdf }).
 * @param {object} controlador - Controlador de generación.
 * @param {object} [ctx] - Contexto de la aplicación.
 */
export function dibujarLibro(raiz, estado, controlador, ctx) {
  const doc = raiz?.ownerDocument ?? globalThis.document;

  const contenedor = doc.createElement('div');
  contenedor.setAttribute('data-generar', 'fase');
  contenedor.setAttribute('data-fase', 'libro');
  contenedor.setAttribute('data-valor', 'libro');
  contenedor.classList.add('generar-pantalla', 'generar-libro-contenedor');

  const libroBloque = doc.createElement('div');
  libroBloque.setAttribute('data-generar', 'libro');
  libroBloque.classList.add('generar-libro');

  // Cabecera
  const cabecera = doc.createElement('header');
  cabecera.classList.add('generar-cabecera');

  const titulo = doc.createElement('h1');
  titulo.setAttribute('data-generar', 'titulo');
  titulo.classList.add('generar-titulo-pantalla');
  titulo.textContent = estado?.titulo || TX.libro.titulo;

  const subtitulo = doc.createElement('p');
  subtitulo.classList.add('generar-subtitulo-pantalla');
  subtitulo.textContent = TX.libro.subtitulo;

  cabecera.append(titulo, subtitulo);
  libroBloque.append(cabecera);

  // Aviso específico de PDF si lo hay (por ejemplo sin Edge o advertencia)
  if (estado?.avisoPdf) {
    const avisoBloque = doc.createElement('div');
    avisoBloque.setAttribute('data-generar', 'aviso-pdf');
    avisoBloque.classList.add('generar-aviso-bloque', 'generar-aviso-pdf');

    const avisoTexto = doc.createElement('p');
    avisoTexto.classList.add('generar-aviso-texto');
    avisoTexto.textContent = estado.avisoPdf;

    avisoBloque.append(avisoTexto);
    libroBloque.append(avisoBloque);
  }

  // Confirmación de guardado si existe
  if (estado?.guardado) {
    const guardadoBloque = doc.createElement('div');
    guardadoBloque.setAttribute('data-generar', 'guardado');
    guardadoBloque.setAttribute('aria-live', 'polite');
    guardadoBloque.classList.add('generar-aviso-guardado');

    const guardadoTexto = doc.createElement('p');
    guardadoTexto.textContent = TX.libro.guardadoExito(
      estado.guardado.formato,
      estado.guardado.fichero
    );

    guardadoBloque.append(guardadoTexto);
    libroBloque.append(guardadoBloque);
  }

  // Progreso mientras genera el PDF
  if (estado?.haciendoPdf) {
    const progresoPdf = doc.createElement('div');
    progresoPdf.setAttribute('data-generar', 'progreso-pdf');
    progresoPdf.setAttribute('aria-live', 'polite');
    progresoPdf.classList.add('generar-aviso-bloque');

    const textoPdf = doc.createElement('p');
    textoPdf.classList.add('generar-aviso-texto');
    textoPdf.textContent = TX.libro.haciendoPdf;

    progresoPdf.append(textoPdf);
    libroBloque.append(progresoPdf);
  }

  // Visor del libro: iframe con sandbox="allow-scripts" title="..." sin allow-same-origin
  const marcoVisor = doc.createElement('div');
  marcoVisor.classList.add('generar-visor-marco');

  const iframe = doc.createElement('iframe');
  iframe.setAttribute('data-generar', 'visor');
  iframe.setAttribute('sandbox', 'allow-scripts');
  iframe.setAttribute('title', TX.libro.tituloVisor);
  iframe.title = TX.libro.tituloVisor;
  iframe.classList.add('generar-visor-iframe');

  if (typeof estado?.html === 'string') {
    iframe.setAttribute('srcdoc', estado.html);
    iframe.srcdoc = estado.html;
  }

  marcoVisor.append(iframe);
  libroBloque.append(marcoVisor);
  // En pantallas estrechas el libro (hoja A4) se reduce a escala para verse entero a lo ancho.
  const reajustar = () => ajustarEscalaVisor(marcoVisor, iframe);
  globalThis.requestAnimationFrame?.(reajustar);
  if (manejadorResize) globalThis.removeEventListener?.('resize', manejadorResize);
  manejadorResize = reajustar;
  globalThis.addEventListener?.('resize', manejadorResize);

  // Botones de acción inferiores
  libroBloque.append(construirAccionesLibro(doc, estado, controlador));

  contenedor.append(libroBloque);
  raiz.replaceChildren(contenedor);
}
