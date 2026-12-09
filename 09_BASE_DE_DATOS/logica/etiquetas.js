// Obtiene la expansión efectiva de una entrada priorizando el campo expansion sobre origen.
export function expansionEfectiva(entrada) {
  if (typeof entrada?.expansion === 'string' && entrada.expansion.trim() !== '') {
    return entrada.expansion;
  }
  return typeof entrada?.origen === 'string' ? entrada.origen : '';
}

// Devuelve una copia de la lista de juegos admitidos o la dupla predeterminada si viene vacía.
export function juegosEfectivos(entrada) {
  if (Array.isArray(entrada?.juegos) && entrada.juegos.length > 0) {
    return [...entrada.juegos];
  }
  return ['deshero', 'herodes'];
}

// Convierte un segmento textual sustituyendo guiones bajos por espacios y aplicando mayúscula inicial.
function capitalizarSegmento(texto) {
  const limpio = String(texto ?? '').replace(/_/g, ' ').trim();
  if (!limpio) return '';
  return limpio.charAt(0).toUpperCase() + limpio.slice(1);
}

// Devuelve el nombre legible de una expansión resolviendo nombres conocidos o formateando su identificador.
export function nombreDeExpansion(id, nombres = {}) {
  if (!id || typeof id !== 'string') return '';
  if (nombres && typeof nombres === 'object' && typeof nombres[id] === 'string' && nombres[id]) {
    return nombres[id];
  }
  if (id.includes(':')) {
    return id.split(':').map(capitalizarSegmento).filter(Boolean).join(': ');
  }
  return capitalizarSegmento(id);
}
