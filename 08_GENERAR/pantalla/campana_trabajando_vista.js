/**
 * 08_GENERAR/pantalla/campana_trabajando_vista.js
 * Pantalla de progreso durante el montaje de una campaña (A9b1).
 * Actualiza en el lugar para preservar el foco del botón Cancelar.
 * Módulo ES puro, sin dependencias externas.
 */

import { TX } from './textos.js';

/**
 * Busca un descendiente por atributo y valor, compatible con navegadores y dom_minimo.
 * @param {Element} nodo - Nodo raíz donde buscar.
 * @param {string} attr - Nombre del atributo.
 * @param {string} valor - Valor buscado.
 * @returns {Element|null}
 */
function buscarDescendiente(nodo, attr, valor) {
  if (!nodo) return null;
  if (typeof nodo.querySelector === 'function') {
    try {
      const el = nodo.querySelector(`[${attr}="${valor}"]`);
      if (el) return el;
    } catch (_) {}
  }
  if (nodo.getAttribute?.(attr) === String(valor)) return nodo;
  for (const hijo of nodo.children ?? []) {
    const hallado = buscarDescendiente(hijo, attr, valor);
    if (hallado) return hallado;
  }
  return null;
}

/**
 * Dibuja o actualiza la fase de trabajo de montaje de la campaña.
 * @param {Element} raiz - Contenedor raíz donde se monta la vista.
 * @param {object} estado - Estado del controlador ({ fase: 'campana_trabajando', trabajo, cancelando }).
 * @param {object} controlador - Controlador de generación.
 * @param {object} [ctx] - Contexto de la aplicación.
 */
export function dibujarCampanaTrabajando(raiz, estado, controlador, ctx) {
  const doc = raiz?.ownerDocument ?? globalThis.document;
  const trabajo = estado?.trabajo ?? {};
  const hecho = Number(trabajo?.progreso?.hecho ?? 0);
  const total = Number(trabajo?.progreso?.total ?? 1);
  const textoProgreso = trabajo?.progreso?.texto || TX.campanaTrabajando.progresoPorDefecto;
  const segundos = Number(trabajo?.segundos ?? 0);
  const cancelando = Boolean(estado?.cancelando);

  // Si ya existe la estructura montada, actualizamos sus propiedades sin recrear el DOM
  const bloqueExistente = buscarDescendiente(raiz, 'data-generar', 'campana-trabajando');
  if (bloqueExistente) {
    const barra = buscarDescendiente(bloqueExistente, 'data-generar', 'barra');
    if (barra) {
      barra.setAttribute('aria-valuenow', String(hecho));
      barra.setAttribute('aria-valuemax', String(total));
      const relleno =
        barra.querySelector?.('.generar-barra-relleno') ||
        barra.children?.find?.((c) => c.classList?.contains?.('generar-barra-relleno')) ||
        barra.children?.[0];
      if (relleno) {
        const pct = total > 0 ? Math.min(100, Math.max(0, Math.round((hecho / total) * 100))) : 0;
        relleno.style ??= {};
        relleno.style.width = `${pct}%`;
      }
      const cuenta =
        barra.querySelector?.('.generar-barra-cuenta') ||
        barra.children?.find?.((c) => c.classList?.contains?.('generar-barra-cuenta')) ||
        barra.children?.[1];
      if (cuenta) {
        cuenta.textContent = `${hecho}/${total}`;
      }
    }

    const elProgresoTexto = buscarDescendiente(bloqueExistente, 'data-generar', 'progreso-texto');
    if (elProgresoTexto) {
      elProgresoTexto.textContent = textoProgreso;
    }

    const elSegundos = buscarDescendiente(bloqueExistente, 'data-generar', 'segundos');
    if (elSegundos) {
      elSegundos.textContent = TX.campanaTrabajando.segundos(segundos);
    }

    const btnCancelar = buscarDescendiente(bloqueExistente, 'data-accion', 'cancelar-campana');
    if (btnCancelar) {
      btnCancelar.textContent = cancelando ? TX.campanaTrabajando.cancelando : TX.campanaTrabajando.botonCancelar;
      if (cancelando) {
        btnCancelar.setAttribute('aria-disabled', 'true');
        btnCancelar.disabled = true;
      } else {
        btnCancelar.removeAttribute('aria-disabled');
        btnCancelar.disabled = false;
      }
    }
    return;
  }

  // Primera construcción del DOM
  const contenedor = doc.createElement('div');
  contenedor.setAttribute('data-generar', 'fase');
  contenedor.setAttribute('data-fase', 'campana_trabajando');
  contenedor.setAttribute('data-valor', 'campana_trabajando');
  contenedor.classList.add('generar-pantalla', 'generar-trabajando-contenedor');

  const bloque = doc.createElement('div');
  bloque.setAttribute('data-generar', 'campana-trabajando');
  bloque.setAttribute('aria-live', 'polite');
  bloque.classList.add('generar-trabajando-bloque');

  // Título
  const titulo = doc.createElement('h1');
  titulo.classList.add('generar-titulo-pantalla');
  titulo.textContent = TX.campanaTrabajando.titulo;

  // Barra de progreso
  const barra = doc.createElement('div');
  barra.setAttribute('data-generar', 'barra');
  barra.setAttribute('role', 'progressbar');
  barra.setAttribute('aria-valuenow', String(hecho));
  barra.setAttribute('aria-valuemin', '0');
  barra.setAttribute('aria-valuemax', String(total));
  barra.setAttribute('aria-label', TX.campanaTrabajando.barraAriaLabel);
  barra.classList.add('generar-barra-progreso');

  const relleno = doc.createElement('div');
  relleno.classList.add('generar-barra-relleno');
  const pct = total > 0 ? Math.min(100, Math.max(0, Math.round((hecho / total) * 100))) : 0;
  relleno.style ??= {};
  relleno.style.width = `${pct}%`;

  const cuenta = doc.createElement('span');
  cuenta.classList.add('generar-barra-cuenta');
  cuenta.textContent = `${hecho}/${total}`;

  barra.append(relleno, cuenta);

  // Texto explicativo del paso actual
  const elProgresoTexto = doc.createElement('p');
  elProgresoTexto.setAttribute('data-generar', 'progreso-texto');
  elProgresoTexto.classList.add('generar-progreso-texto');
  elProgresoTexto.textContent = textoProgreso;

  // Segundos transcurridos
  const elSegundos = doc.createElement('p');
  elSegundos.setAttribute('data-generar', 'segundos');
  elSegundos.classList.add('generar-progreso-segundos');
  elSegundos.textContent = TX.campanaTrabajando.segundos(segundos);

  // Botón Cancelar
  const btnCancelar = doc.createElement('button');
  btnCancelar.type = 'button';
  btnCancelar.setAttribute('data-generar', 'boton');
  btnCancelar.setAttribute('data-accion', 'cancelar-campana');
  btnCancelar.classList.add('generar-boton', 'generar-boton-secundario');
  btnCancelar.textContent = cancelando ? TX.campanaTrabajando.cancelando : TX.campanaTrabajando.botonCancelar;

  if (cancelando) {
    btnCancelar.setAttribute('aria-disabled', 'true');
    btnCancelar.disabled = true;
  }

  btnCancelar.addEventListener('click', () => {
    controlador?.cancelar?.();
  });

  bloque.append(titulo, barra, elProgresoTexto, elSegundos, btnCancelar);
  contenedor.append(bloque);
  raiz.replaceChildren(contenedor);
}
