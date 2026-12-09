/**
 * Utilidades puras para distinguir rutas de imágenes propias del usuario (A10c).
 */

/** Devuelve true si la ruta corresponde a una carta propia subida por el usuario. */
export function esCartaPropia(ruta) {
  return typeof ruta === 'string' && ruta.includes('imagenes/cartas/propias/');
}

/** Devuelve true si la ruta corresponde a un dibujo propio (miniatura de usuario). */
export function esDibujoPropio(ruta) {
  return typeof ruta === 'string' && ruta.includes('miniaturas/usuario/');
}

/** Devuelve true si la entrada lleva alguna imagen propia en dibujo, carta o arte. */
export function tieneImagenPropia(entrada) {
  if (!entrada || typeof entrada !== 'object') return false;
  return (
    esDibujoPropio(entrada.miniatura)
    || esCartaPropia(entrada.carta)
    || esCartaPropia(entrada.imagenes?.carta_anverso)
    || esDibujoPropio(entrada.imagenes?.arte)
    || esCartaPropia(entrada.imagenes?.arte)
  );
}
