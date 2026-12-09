// Vistas sencillas de estado: cargando y sin servidor / error.
import { el } from './dom.js';
import { TX } from './textos.js';

export function vistaCargando(doc) {
  const nodo = el(doc, 'p', { class: 'bd-aviso', role: 'status', 'data-basedatos': 'cargando', texto: TX.cargando });
  return { nodo, actualizar() {} };
}

// Franja en llano cuando no hay servidor, no hay Python o algo falló.
export function vistaAviso(doc) {
  const texto = el(doc, 'p', { class: 'bd-franja', role: 'alert', 'data-basedatos': 'aviso' });
  const nodo = el(doc, 'div', { class: 'bd-pantalla' }, texto);
  return {
    nodo,
    actualizar(estado) {
      if (estado.disponible === false) texto.textContent = TX.sinServidor;
      else if (/python/iu.test(String(estado.error ?? ''))) texto.textContent = TX.sinPython;
      else texto.textContent = estado.error || TX.errorGeneral;
    },
  };
}
