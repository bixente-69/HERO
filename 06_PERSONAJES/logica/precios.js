export const FRACCION_VENTA = Object.freeze({ num: 1, den: 2 });

export function esVendible(entrada) {
  return entrada != null
    && Number.isInteger(entrada.coste_oro)
    && entrada.coste_oro >= 0
    && entrada.tienda != null;
}

/** Hechizos de tienda: se aprenden al comprarlos (van a `hechizos`, no a la mochila), así que ni se venden ni se pasan. */
export function seAprende(entrada) {
  return entrada?.se_aprende === true;
}

export function precioDeVenta(entrada) {
  if (!esVendible(entrada)) return null;
  const { num, den } = FRACCION_VENTA;
  return Math.floor((entrada.coste_oro * num + den - 1) / den);
}
