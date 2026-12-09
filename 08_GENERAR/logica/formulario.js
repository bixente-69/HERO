import { expansionesValidas } from './expansiones.js';

// Selecciona aleatoriamente un elemento de una lista usando la función de azar inyectada.
function elegir(lista, azar) {
  if (!lista || lista.length === 0) {
    return null;
  }
  const indice = Math.min(lista.length - 1, Math.floor(azar() * lista.length));
  return lista[indice];
}

// Extrae el identificador de una entidad que puede ser un objeto con id o una cadena directa.
function idDe(elemento) {
  if (typeof elemento === 'string') {
    return elemento;
  }
  return elemento?.id;
}

// Crea un conjunto Set con los identificadores de una lista de elementos.
function obtenerConjuntoIds(lista) {
  return new Set((lista ?? []).map(idDe));
}

// Obtiene la lista o valor inicial predeterminado para el formulario.
export function valoresPorDefecto(opciones, azar = Math.random) {
  return {
    heroes: [...(opciones?.heroes?.por_defecto ?? [])],
    tipo: idDe(opciones?.tipos?.[0]) ?? '',
    tema: idDe(opciones?.temas?.[0]) ?? '',
    dificultad: idDe(opciones?.dificultades?.[0]) ?? '',
    semilla: '',
    expansiones: []
  };
}

// Genera una combinación aleatoria válida para la modalidad Sorpréndeme.
export function valoresAlAzar(opciones, azar = Math.random) {
  const disponibles = [...(opciones?.heroes?.disponibles ?? [])];
  const objetivo = Math.min(opciones?.heroes?.por_defecto?.length ?? 4, disponibles.length);
  const heroes = [];

  while (heroes.length < objetivo && disponibles.length > 0) {
    const indice = Math.min(disponibles.length - 1, Math.floor(azar() * disponibles.length));
    const elemento = disponibles.splice(indice, 1)[0];
    heroes.push(idDe(elemento));
  }

  return {
    heroes,
    tipo: idDe(elegir(opciones?.tipos, azar)) ?? '',
    tema: idDe(elegir(opciones?.temas, azar)) ?? '',
    dificultad: idDe(elegir(opciones?.dificultades, azar)) ?? '',
    semilla: '',
    expansiones: []
  };
}

// Convierte un texto a número entero de semilla válido si cumple el rango de 32 bits con signo positivo.
export function semillaDeTexto(t) {
  if (t === '' || t === null || t === undefined) {
    return null;
  }
  const s = String(t).trim();
  if (!/^\d+$/.test(s)) {
    return null;
  }
  const n = Number(s);
  if (!Number.isInteger(n) || n < 0 || n > 2147483647) {
    return null;
  }
  return n;
}

// Valida los valores del formulario según las restricciones del catálogo de opciones.
export function validar(valores, opciones) {
  const errores = {};

  const conjuntoTipos = obtenerConjuntoIds(opciones?.tipos);
  if (!conjuntoTipos.has(valores?.tipo)) {
    errores.tipo = 'Elige qué hay que hacer.';
  }

  const conjuntoTemas = obtenerConjuntoIds(opciones?.temas);
  if (!conjuntoTemas.has(valores?.tema)) {
    errores.tema = 'Elige un ambiente.';
  }

  const conjuntoDificultades = obtenerConjuntoIds(opciones?.dificultades);
  if (!conjuntoDificultades.has(valores?.dificultad)) {
    errores.dificultad = 'Elige la dificultad.';
  }

  const disponibles = obtenerConjuntoIds(opciones?.heroes?.disponibles);
  const heroesElegidos = Array.isArray(valores?.heroes) ? valores.heroes : [];
  const minHeroes = opciones?.heroes?.min ?? 1;
  const maxHeroes = opciones?.heroes?.max ?? disponibles.size;
  const sugeridoMax = opciones?.heroes?.sugerido_max;
  const tieneSugeridoMax = sugeridoMax !== undefined && sugeridoMax !== null;

  const cantidadInvalida = heroesElegidos.length < minHeroes;
  const hayDuplicados = new Set(heroesElegidos).size !== heroesElegidos.length;
  const noDisponibles = heroesElegidos.some((id) => !disponibles.has(id));

  if (cantidadInvalida || hayDuplicados || noDisponibles) {
    errores.heroes = 'Elige una cantidad válida de héroes distintos.';
  } else if (tieneSugeridoMax && heroesElegidos.length > opciones.heroes.sugerido_max) {
    errores.heroes = `Para una mesa son demasiados héroes (máximo ${opciones.heroes.sugerido_max}).`;
  } else if (heroesElegidos.length > maxHeroes) {
    errores.heroes = 'Elige una cantidad válida de héroes distintos.';
  }

  const textoSemilla = String(valores?.semilla ?? '').trim();
  if (textoSemilla && semillaDeTexto(valores?.semilla) === null) {
    errores.semilla = 'El código debe ser un número entero entre 0 y 2147483647.';
  }

  if (valores?.expansiones !== undefined && valores?.expansiones !== null) {
    if (!expansionesValidas(opciones, valores.expansiones)) {
      errores.expansiones = 'Elige solo expansiones disponibles.';
    }
  }

  return {
    ok: Object.keys(errores).length === 0,
    errores
  };
}

// Construye el cuerpo JSON de la petición de generación a partir de los valores del formulario.
export function peticionDe(valores) {
  const peticion = {
    tipo: valores.tipo,
    heroes: [...valores.heroes],
    tema: valores.tema,
    dificultad: valores.dificultad
  };

  const semilla = semillaDeTexto(valores.semilla);
  if (semilla !== null) {
    peticion.semilla = semilla;
  }

  if (Array.isArray(valores?.expansiones) && valores.expansiones.length > 0) {
    peticion.expansiones = [...valores.expansiones];
  }

  const clavesAdicionales = ['mapa', 'estilo', 'jefe', 'protagonista'];
  for (const clave of clavesAdicionales) {
    if (valores[clave]) {
      peticion[clave] = valores[clave];
    }
  }

  return peticion;
}
