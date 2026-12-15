import { SIN_NOMBRE } from '../pantalla/textos.js';

// Suma las unidades de todas las entradas del catálogo que aporta una expansión.
function sumarPiezasDeEntradas(entradas) {
  if (!entradas || typeof entradas !== 'object') {
    return 0;
  }
  return Object.values(entradas).reduce((acumulado, n) => acumulado + (Number(n) || 0), 0);
}

// Devuelve los chips de las expansiones con su total de piezas y si están marcadas en la selección.
export function chipsDeExpansiones(opciones, seleccion = []) {
  const lista = Array.isArray(opciones?.expansiones) ? opciones.expansiones : [];
  const marcadas = new Set(Array.isArray(seleccion) ? seleccion : []);

  return lista.map((exp) => ({
    id: exp.id,
    nombre: exp.nombre || SIN_NOMBRE,
    piezas: sumarPiezasDeEntradas(exp.entradas),
    marcada: marcadas.has(exp.id)
  }));
}

// Conmuta la presencia de una expansión en la selección conservando el orden de las opciones.
export function alternarExpansion(arg1, arg2, arg3) {
  const tieneOpcionesPrimero = arg1 && typeof arg1 === 'object' && Array.isArray(arg1.expansiones);
  const opciones = tieneOpcionesPrimero ? arg1 : arg3;
  const seleccion = tieneOpcionesPrimero ? arg2 : arg1;
  const id = tieneOpcionesPrimero ? arg3 : arg2;

  const listaActual = Array.isArray(seleccion) ? [...seleccion] : [];
  const estaba = listaActual.includes(id);
  const nuevaLista = estaba
    ? listaActual.filter((item) => item !== id)
    : (id !== undefined && id !== null && id !== '' ? [...listaActual, id] : listaActual);

  if (Array.isArray(opciones?.expansiones) && opciones.expansiones.length > 0) {
    const conjunto = new Set(nuevaLista);
    return opciones.expansiones
      .map((exp) => exp.id)
      .filter((expId) => conjunto.has(expId));
  }

  return nuevaLista;
}

// Calcula cuántas expansiones hay marcadas, el total disponible y las piezas que aportan por catálogo.
export function resumenSeleccion(opciones, seleccion = []) {
  const listaOpciones = Array.isArray(opciones?.expansiones) ? opciones.expansiones : [];
  const sel = Array.isArray(seleccion) ? seleccion : [];
  const marcadas = new Set(sel);

  const piezasPorCatalogo = {};
  for (const exp of listaOpciones) {
    if (exp?.entradas && typeof exp.entradas === 'object') {
      for (const catalogo of Object.keys(exp.entradas)) {
        if (!(catalogo in piezasPorCatalogo)) {
          piezasPorCatalogo[catalogo] = 0;
        }
      }
    }
  }

  for (const exp of listaOpciones) {
    if (marcadas.has(exp.id) && exp?.entradas && typeof exp.entradas === 'object') {
      for (const [catalogo, cantidad] of Object.entries(exp.entradas)) {
        piezasPorCatalogo[catalogo] = (piezasPorCatalogo[catalogo] ?? 0) + (Number(cantidad) || 0);
      }
    }
  }

  return {
    cuantas: sel.length,
    total: listaOpciones.length,
    piezasPorCatalogo
  };
}

// Comprueba si con la selección actual algún catálogo se queda sin ninguna pieza (solo si hay selección).
export function avisoPocasPiezas(opciones, seleccion = []) {
  const sel = Array.isArray(seleccion) ? seleccion : [];
  if (sel.length === 0) {
    return null;
  }

  const resumen = resumenSeleccion(opciones, sel);
  const catalogosCero = Object.keys(resumen.piezasPorCatalogo).filter(
    (cat) => resumen.piezasPorCatalogo[cat] === 0
  );

  if (catalogosCero.length === 0) {
    return null;
  }

  return { catalogos: catalogosCero };
}

// Comprueba que todos los identificadores de expansión elegidos existan en el catálogo de opciones.
export function expansionesValidas(opciones, seleccion = []) {
  if (seleccion === null || seleccion === undefined) {
    return true;
  }
  if (!Array.isArray(seleccion)) {
    return false;
  }
  if (seleccion.length === 0) {
    return true;
  }

  const idsExistentes = new Set((opciones?.expansiones ?? []).map((exp) => exp.id));
  return seleccion.every((id) => idsExistentes.has(id));
}
