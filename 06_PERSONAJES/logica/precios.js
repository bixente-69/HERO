export const FRACCION_VENTA = Object.freeze({ num: 1, den: 2 });

export function esVendible(entrada) {
  return entrada != null
    && Number.isInteger(entrada.coste_oro)
    && entrada.coste_oro >= 0
    && entrada.tienda != null;
}

export function precioDeVenta(entrada) {
  if (!esVendible(entrada)) return null;
  const { num, den } = FRACCION_VENTA;
  return Math.floor((entrada.coste_oro * num + den - 1) / den);
}
