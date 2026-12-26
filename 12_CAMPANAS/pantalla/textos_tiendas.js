/**
 * @file textos_tiendas.js
 * Textos en castellano llano para las tiendas de DesHero.
 */

function monedas(n) {
  const cantidad = Math.abs(n);
  return cantidad === 1 ? `${n} moneda` : `${n} monedas`;
}

function unirLista(lista) {
  if (!Array.isArray(lista) || lista.length === 0) return '';
  if (lista.length === 1) return lista[0];
  const resto = lista.slice(0, -1).join(', ');
  const ultimo = lista[lista.length - 1];
  const nexo = /^h?i(?!e)/i.test(ultimo.trim()) ? 'e' : 'y';
  return `${resto} ${nexo} ${ultimo}`;
}

export const TXT_TIENDAS = {
  // Cabeceras
  titulo: 'Las tiendas del pueblo',
  subtitulo: 'Compra y vende equipo con el oro de cada héroe antes de la siguiente misión.',
  quienCompra: '¿Quién compra?',
  oro: 'Oro',
  irTiendas: 'Ir al pueblo: tiendas',
  sinHeroes: 'No hay héroes disponibles para comprar ahora mismo.',
  cargando: 'Cargando…',

  // Catálogo
  abrirTienda: (nombre) => (nombre ? `Abrir ${nombre}` : 'Abrir tienda'),
  tienda: (nombre) => (nombre ? `Tienda: ${nombre}` : 'Tienda'),
  precio: (n) => monedas(typeof n === 'number' ? n : 0),
  anadir: 'Añadir a la cesta',
  quitar: 'Quitar de la cesta',
  enLaCesta: (n) => `${n ?? 0} en la cesta`,
  noPuedeUsar: (heroe, articulo) => `${heroe || 'El héroe'} no puede usar ${articulo || 'este objeto'}.`,
  cartasContadas: 'Jugamos con cartas físicas: la tienda solo vende las que tenemos',
  quedan: (n) => (n > 0 ? (n === 1 ? 'Queda 1' : `Quedan ${n}`) : 'No quedan cartas'),
  sinArticulos: 'La tienda no tiene nada hoy.',

  // Vender
  vender: 'Lo que llevas: vender',
  vacioVender: 'No llevas nada que se pueda vender.',
  tienes: (n) => `Tienes ${n ?? 0}`,
  verMas: 'ver más ▾',
  verMenos: 'ver menos ▴',
  puesto: 'Puesto',
  seVendePor: (n) => `Te dan ${monedas(typeof n === 'number' ? n : 0)}`,
  anadirVenta: 'Vender',
  quitarVenta: 'No vender',
  deshacerVenta: 'Deshacer',
  deshacerVentaTitulo: 'Devolver a tu inventario',

  // Cesta
  cesta: 'Tu cesta',
  cestaVacia: 'La cesta está vacía.',
  articulosEnCesta: (n) => Number(n) === 1 ? '1 artículo' : `${Number(n) || 0} artículos`,
  verCesta: 'Ver la cesta',
  lineaCompra: (articulo, cantidad, total) => {
    const valor = typeof total === 'number' ? Math.abs(total) : String(total).replace(/^[-−+]/, '');
    return `${articulo} ×${cantidad} · −${valor}`;
  },
  lineaVenta: (articulo, cantidad, total) => {
    const valor = typeof total === 'number' ? Math.abs(total) : String(total).replace(/^[-−+]/, '');
    return `${articulo} ×${cantidad} · +${valor}`;
  },
  balance: (antes, despues) => `Oro ${antes ?? 0} → ${despues ?? 0}`,
  falta: (n) => {
    const cant = typeof n === 'number' ? n : 0;
    return Math.abs(cant) === 1 ? `Te falta ${monedas(cant)}.` : `Te faltan ${monedas(cant)}.`;
  },
  sobra: (n) => {
    const cant = typeof n === 'number' ? n : 0;
    return Math.abs(cant) === 1 ? `Te quedaría ${monedas(cant)}.` : `Te quedarían ${monedas(cant)}.`;
  },
  confirmar: 'Confirmar',
  vaciar: 'Vaciar la cesta',
  confirmando: 'Un momento…',

  // Cifras
  cifras: {
    ataque: 'Ataque',
    defensa: 'Defensa',
    movimiento: 'Movimiento',
    pc: 'Cuerpo',
    pm: 'Mente',
  },
  cifrasTitulo: 'Así cambia tu carta',
  sube: (nombre, antes, despues) => `${nombre} sube de ${antes ?? 0} a ${despues ?? 0}`,
  baja: (nombre, antes, despues) => `${nombre} baja de ${antes ?? 0} a ${despues ?? 0}`,
  sinCambios: 'Tu carta no cambia.',

  // Inventario
  inventario: 'Lo que tiene',
  ayudaInventario: 'Lo que lleve puesto es lo que usará al salir a la próxima misión',
  guardandoEquipo: 'Un momento…',
  errorEquipo: 'No se pudo cambiar el equipo.',

  // Avisos
  hecho: (compras, ventas, oroFinal) => {
    const listaCompras = Array.isArray(compras) ? compras.filter(Boolean) : [];
    const listaVentas = Array.isArray(ventas) ? ventas.filter(Boolean) : [];

    let parteAccion = '';
    if (listaCompras.length > 0 && listaVentas.length > 0) {
      parteAccion = `Compraste ${unirLista(listaCompras)}, y vendiste ${unirLista(listaVentas)}.`;
    } else if (listaCompras.length > 0) {
      parteAccion = `Compraste ${unirLista(listaCompras)}.`;
    } else if (listaVentas.length > 0) {
      parteAccion = `Vendiste ${unirLista(listaVentas)}.`;
    } else {
      parteAccion = 'No compraste ni vendiste nada.';
    }

    const fraseOro = typeof oroFinal === 'number'
      ? (Math.abs(oroFinal) === 1 ? `Te queda ${monedas(oroFinal)}.` : `Te quedan ${monedas(oroFinal)}.`)
      : '';

    return fraseOro ? `${parteAccion} ${fraseOro}` : parteAccion;
  },
  error: (texto) => (texto ? `Ha ocurrido un error: ${texto}` : 'Ha ocurrido un error.'),
  sinMision: 'Con una misión en juego no se puede comprar.',
};
