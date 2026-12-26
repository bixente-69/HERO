/**
 * 12_CAMPANAS/logica/index.js
 * Punto de entrada de la lógica pura de 12_CAMPANAS (A8g).
 * Reexporta todas las funciones y constantes de los módulos de lógica.
 */

export * from './constantes.js';
export * from './catalogo_campanas.js';
export * from './libro.js';
export * from './fin_mision.js';
export * from './pueblo.js';
export * from './taberna.js';
export { copiasDe, quedan, comprobarExistencias } from './existencias.js';
export { listarTiendas, puedeUsar, vendibles, cestaVacia, cambiarCompra, cambiarVenta, cestaEstaVacia, vaciarCesta, calcularCesta, simularCesta, aplicarCesta } from './tiendas.js';
export * from './avance.js';
export * from './archivo.js';
