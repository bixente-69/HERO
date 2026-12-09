/**
 * 08_GENERAR/pantalla/campana_elegir_vista.js
 * Vista para elegir el modo de campaña (guiada o aleatoria) en Generar (A9b1).
 * Módulo ES puro, sin dependencias externas.
 */

import { TX } from './textos.js';

/**
 * Obtiene la frase descriptiva para un modo de campaña a partir de las opciones o textos por defecto.
 * @param {object} opciones - Objeto de opciones de configuración.
 * @param {string} modoId - Identificador del modo ('guiada' | 'aleatoria').
 * @param {string} fraseDefecto - Frase de respaldo si no figura en opciones.
 * @returns {string}
 */
function obtenerFraseModo(opciones, modoId, fraseDefecto) {
  const modos = opciones?.campana?.modos;
  if (Array.isArray(modos)) {
    const hallado = modos.find((m) => m?.id === modoId);
    if (hallado?.frase) return hallado.frase;
  } else if (modos && typeof modos === 'object') {
    if (modos[modoId]) return modos[modoId];
  }
  return fraseDefecto;
}

/**
 * Dibuja la pantalla de elección de modo de campaña.
 * @param {Element} raiz - Contenedor raíz donde se monta la vista.
 * @param {object} estado - Estado actual del controlador ({ fase: 'campana_elegir', opciones }).
 * @param {object} controlador - Controlador de generación.
 * @param {object} [ctx] - Contexto de la aplicación.
 */
export function dibujarCampanaElegir(raiz, estado, controlador, ctx) {
  const doc = raiz?.ownerDocument ?? globalThis.document;
  const opciones = estado?.opciones ?? {};

  const contenedor = doc.createElement('div');
  contenedor.setAttribute('data-generar', 'fase');
  contenedor.setAttribute('data-fase', 'campana_elegir');
  contenedor.setAttribute('data-valor', 'campana_elegir');
  contenedor.classList.add('generar-pantalla', 'generar-campana-elegir-pantalla');

  // Cabecera
  const cabecera = doc.createElement('header');
  cabecera.classList.add('generar-cabecera');

  const titulo = doc.createElement('h1');
  titulo.classList.add('generar-titulo-pantalla');
  titulo.textContent = TX.campanaElegir.titulo;

  const subtitulo = doc.createElement('p');
  subtitulo.classList.add('generar-subtitulo-pantalla');
  subtitulo.textContent = TX.campanaElegir.subtitulo;

  cabecera.append(titulo, subtitulo);

  // Bloque con las opciones de elección
  const bloqueElegir = doc.createElement('div');
  bloqueElegir.setAttribute('data-generar', 'campana-elegir');
  bloqueElegir.classList.add('generar-tarjetas-rejilla');

  // 1. Tarjeta Campaña Guiada
  const btnGuiada = doc.createElement('button');
  btnGuiada.type = 'button';
  btnGuiada.setAttribute('data-generar', 'boton');
  btnGuiada.setAttribute('data-accion', 'campana-guiada');
  btnGuiada.classList.add('generar-tarjeta', 'generar-tarjeta-activa');

  const tituloGuiada = doc.createElement('h2');
  tituloGuiada.classList.add('generar-tarjeta-titulo');
  tituloGuiada.textContent = TX.campanaElegir.guiadaTitulo;

  const descGuiada = doc.createElement('p');
  descGuiada.classList.add('generar-tarjeta-desc');
  descGuiada.textContent = obtenerFraseModo(opciones, 'guiada', TX.campanaElegir.guiadaDesc);

  btnGuiada.append(tituloGuiada, descGuiada);
  btnGuiada.addEventListener('click', () => {
    controlador?.abrirCampanaGuiada?.();
  });

  // 2. Tarjeta Campaña Aleatoria
  const btnAleatoria = doc.createElement('button');
  btnAleatoria.type = 'button';
  btnAleatoria.setAttribute('data-generar', 'boton');
  btnAleatoria.setAttribute('data-accion', 'campana-aleatoria');
  btnAleatoria.classList.add('generar-tarjeta', 'generar-tarjeta-activa');

  const tituloAleatoria = doc.createElement('h2');
  tituloAleatoria.classList.add('generar-tarjeta-titulo');
  tituloAleatoria.textContent = TX.campanaElegir.aleatoriaTitulo;

  const descAleatoria = doc.createElement('p');
  descAleatoria.classList.add('generar-tarjeta-desc');
  descAleatoria.textContent = obtenerFraseModo(opciones, 'aleatoria', TX.campanaElegir.aleatoriaDesc);

  btnAleatoria.append(tituloAleatoria, descAleatoria);
  btnAleatoria.addEventListener('click', () => {
    controlador?.abrirCampanaAleatoria?.();
  });

  bloqueElegir.append(btnGuiada, btnAleatoria);

  // Barra de acciones inferiores (botón volver)
  const filaBotones = doc.createElement('div');
  filaBotones.classList.add('generar-botones-fila');

  const btnVolver = doc.createElement('button');
  btnVolver.type = 'button';
  btnVolver.setAttribute('data-generar', 'boton');
  btnVolver.setAttribute('data-accion', 'volver');
  btnVolver.classList.add('generar-boton', 'generar-boton-texto');
  btnVolver.textContent = TX.comun.volver;
  btnVolver.addEventListener('click', () => {
    controlador?.volver?.();
  });

  filaBotones.append(btnVolver);

  contenedor.append(cabecera, bloqueElegir, filaBotones);
  raiz.replaceChildren(contenedor);
}
