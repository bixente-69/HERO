/**
 * 08_GENERAR/pantalla/campana_guardando_vista.js
 * Fase de espera mientras se guarda la campaña (A9b1).
 * Módulo ES puro, sin dependencias externas.
 */

import { TX } from './textos.js';

/**
 * Dibuja la fase de guardado de la campaña.
 * @param {Element} raiz - Contenedor raíz donde se monta la vista.
 * @param {object} estado - Estado del controlador ({ fase: 'campana_guardando', modo, opciones, valores, generacion, resumen }).
 * @param {object} controlador - Controlador de generación.
 * @param {object} [ctx] - Contexto de la aplicación.
 */
export function dibujarCampanaGuardando(raiz, estado, controlador, ctx) {
  const doc = raiz?.ownerDocument ?? globalThis.document;

  const contenedor = doc.createElement('div');
  contenedor.setAttribute('data-generar', 'fase');
  contenedor.setAttribute('data-fase', 'campana_guardando');
  contenedor.setAttribute('data-valor', 'campana_guardando');
  contenedor.classList.add('generar-pantalla', 'generar-guardando-contenedor');

  const bloque = doc.createElement('div');
  bloque.setAttribute('data-generar', 'campana-guardando');
  bloque.setAttribute('aria-live', 'polite');
  bloque.classList.add('generar-aviso-guardando');

  const texto = doc.createElement('p');
  texto.setAttribute('data-generar', 'guardando');
  texto.textContent = TX.campanaGuardando.aviso;

  bloque.append(texto);
  contenedor.append(bloque);
  raiz.replaceChildren(contenedor);
}
