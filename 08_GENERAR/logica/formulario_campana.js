import { semillaDeTexto } from './formulario.js';
import { expansionesValidas } from './expansiones.js';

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

// Obtiene los valores predeterminados para el formulario de campaña según el modo elegido.
export function valoresCampana(opciones, modo = 'guiada', azar = Math.random) {
  const minMisiones = opciones?.campana?.misiones?.min;
  const maxMisiones = opciones?.campana?.misiones?.max;
  let misionesPorDefecto = opciones?.campana?.misiones?.por_defecto ?? minMisiones ?? 5;
  if (minMisiones !== undefined && misionesPorDefecto < minMisiones) {
    misionesPorDefecto = minMisiones;
  }
  if (maxMisiones !== undefined && misionesPorDefecto > maxMisiones) {
    misionesPorDefecto = maxMisiones;
  }

  const heroesPorDefecto = opciones?.heroes?.por_defecto ?? [];
  const primerTema = idDe(opciones?.temas?.[0]) ?? '';
  const primeraDificultad = idDe(opciones?.dificultades?.[0]) ?? '';

  return {
    misiones: misionesPorDefecto,
    heroes: [...heroesPorDefecto],
    tema: primerTema,
    dificultad: primeraDificultad,
    semilla: '',
    nombre: '',
    expansiones: []
  };
}

// Valida los valores del formulario de campaña según los límites y catálogos vivos de opciones.
export function validarCampana(valores, opciones, modo = 'guiada') {
  const errores = {};

  const minMisiones = opciones?.campana?.misiones?.min ?? 3;
  const maxMisiones = opciones?.campana?.misiones?.max ?? 8;
  const misionesNum = valores?.misiones;

  if (!Number.isInteger(misionesNum) || misionesNum < minMisiones || misionesNum > maxMisiones) {
    errores.misiones = `El número de misiones debe ser un entero entre ${minMisiones} y ${maxMisiones}.`;
  }

  if (modo === 'guiada') {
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
    } else if (tieneSugeridoMax && heroesElegidos.length > sugeridoMax) {
      errores.heroes = `Para una mesa son demasiados héroes (máximo ${sugeridoMax}).`;
    } else if (heroesElegidos.length > maxHeroes) {
      errores.heroes = 'Elige una cantidad válida de héroes distintos.';
    }
  }

  const textoSemilla = String(valores?.semilla ?? '').trim();
  if (textoSemilla && semillaDeTexto(valores?.semilla) === null) {
    errores.semilla = 'El código debe ser un número entero entre 0 y 2147483647.';
  }

  const nombreTexto = typeof valores?.nombre === 'string' ? valores.nombre.trim() : '';
  if (nombreTexto.length > 60) {
    errores.nombre = 'El nombre no puede tener más de 60 caracteres.';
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

// Construye el cuerpo JSON para la petición de generación de campaña según el modo.
export function peticionCampana(valores, modo = 'guiada') {
  const peticion = {
    modo,
    misiones: valores?.misiones
  };

  const semilla = semillaDeTexto(valores?.semilla);
  if (semilla !== null) {
    peticion.semilla = semilla;
  }

  if (Array.isArray(valores?.expansiones) && valores.expansiones.length > 0) {
    peticion.expansiones = [...valores.expansiones];
  }

  if (modo === 'guiada') {
    peticion.heroes = [...(valores?.heroes ?? [])];
    peticion.tema = valores?.tema;
    peticion.dificultad = valores?.dificultad;
  }

  return peticion;
}
