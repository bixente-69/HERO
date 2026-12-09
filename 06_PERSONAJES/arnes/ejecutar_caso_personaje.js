import { aplicarOp } from '../logica/operaciones.js';

function clonar(valor) {
  return valor === undefined ? undefined : structuredClone(valor);
}

function congelarProfundo(valor) {
  if (valor !== null && typeof valor === 'object' && !Object.isFrozen(valor)) {
    for (const clave of Object.keys(valor)) congelarProfundo(valor[clave]);
    Object.freeze(valor);
  }
  return valor;
}

function igualProfundo(a, b) {
  if (Object.is(a, b)) return true;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const clavesA = Object.keys(a);
  const clavesB = Object.keys(b);
  return clavesA.length === clavesB.length && clavesA.every((clave) => Object.hasOwn(b, clave) && igualProfundo(a[clave], b[clave]));
}

function incluyeParcial(real, esperado) {
  if (esperado === null || typeof esperado !== 'object' || Array.isArray(esperado)) return igualProfundo(real, esperado);
  if (real === null || typeof real !== 'object' || Array.isArray(real)) return false;
  return Object.keys(esperado).every((clave) => Object.hasOwn(real, clave) && incluyeParcial(real[clave], esperado[clave]));
}

function obtenerRuta(origen, ruta) {
  let actual = origen;
  for (const tramo of String(ruta).split('.')) {
    const coincidencia = /^([^\[]+)((?:\[[^\]]+\])*)$/.exec(tramo);
    if (!coincidencia || actual == null) return undefined;
    actual = actual[coincidencia[1]];
    for (const selector of coincidencia[2].matchAll(/\[([^\]]+)\]/g)) {
      if (!Array.isArray(actual)) return undefined;
      const contenido = selector[1];
      if (/^\d+$/.test(contenido)) actual = actual[Number(contenido)];
      else {
        const separador = contenido.indexOf('=');
        if (separador < 1) return undefined;
        const campo = contenido.slice(0, separador);
        const valor = contenido.slice(separador + 1);
        actual = actual.find((elemento) => String(elemento?.[campo]) === valor);
      }
    }
  }
  return actual;
}

function representa(valor) {
  if (valor === undefined) return 'undefined';
  try { return JSON.stringify(valor); } catch { return String(valor); }
}

function comprobarAsercion(personaje, asercion) {
  const actual = obtenerRuta(personaje, asercion.ruta);
  const op = asercion.op ?? 'igual';
  const valor = asercion.valor;
  if (actual === undefined && op !== 'no_existe') return `La ruta ${asercion.ruta} no existe`;
  let cumple;
  switch (op) {
    case 'igual': cumple = igualProfundo(actual, valor); break;
    case 'distinto': cumple = !igualProfundo(actual, valor); break;
    case 'existe': cumple = actual !== undefined; break;
    case 'no_existe': cumple = actual === undefined; break;
    case 'mayor_que': cumple = actual > valor; break;
    case 'menor_que': cumple = actual < valor; break;
    case 'mayor_igual': cumple = actual >= valor; break;
    case 'menor_igual': cumple = actual <= valor; break;
    case 'longitud': cumple = actual != null && typeof actual.length === 'number' && actual.length === valor; break;
    case 'contiene':
    case 'no_contiene': {
      let contiene = false;
      if (Array.isArray(actual)) {
        contiene = actual.some((elemento) => valor !== null && typeof valor === 'object' && !Array.isArray(valor)
          ? incluyeParcial(elemento, valor) : igualProfundo(elemento, valor));
      } else if (typeof actual === 'string' && typeof valor === 'string') contiene = actual.includes(valor);
      cumple = op === 'contiene' ? contiene : !contiene;
      break;
    }
    default: return `Operador desconocido en ${asercion.ruta}: ${op}`;
  }
  return cumple ? null : `Aserción incumplida en ${asercion.ruta}: ${op} ${representa(valor)}; actual ${representa(actual)}`;
}

function resultado(clasificacion, diferencias = []) {
  return { ok: clasificacion === 'ok', clasificacion, diferencias };
}

export function ejecutarCasoPersonaje(caso, catalogo = {}, opciones = {}) {
  if (caso?.ambito !== 'personaje') return resultado('fuera_de_ambito');
  const entrada = clonar(caso?.dado?.personaje);
  const personaje = congelarProfundo(clonar(entrada));
  const catalogoUsado = caso?.dado && Object.hasOwn(caso.dado, 'catalogo') ? caso.dado.catalogo : catalogo;
  let salida;
  try {
    salida = aplicarOp(personaje, clonar(caso.cuando), catalogoUsado, { fecha: '2026-11-12', ...(opciones.contexto ?? {}) });
  } catch (error) {
    return resultado('fallo', [error?.message ? String(error.message) : String(error)]);
  }

  const diferencias = [];
  const eventos = Array.isArray(salida?.eventos) ? salida.eventos : [];
  const rechazo = eventos.length === 1 && eventos[0]?.tipo === 'accion_rechazada';
  const esperado = caso.entonces ?? {};
  const resultadoReal = rechazo ? 'rechazada' : 'aceptada';
  if (resultadoReal !== esperado.resultado) diferencias.push(`Resultado esperado ${esperado.resultado}, obtenido ${resultadoReal}`);
  if (esperado.resultado === 'rechazada') {
    const motivo = rechazo ? eventos[0]?.motivo : undefined;
    if (motivo !== esperado.motivo) diferencias.push(`Motivo esperado ${representa(esperado.motivo)}, obtenido ${representa(motivo)}`);
  }
  if (!rechazo && eventos.length === 0) diferencias.push('La acción fue aceptada pero no emitió eventos');

  let desde = 0;
  for (const eventoEsperado of esperado.eventos ?? []) {
    let hallado = -1;
    for (let i = desde; i < eventos.length; i += 1) {
      if (incluyeParcial(eventos[i], eventoEsperado)) { hallado = i; break; }
    }
    if (hallado < 0) diferencias.push(`No se encontró en orden el evento esperado ${representa(eventoEsperado)}`);
    else desde = hallado + 1;
  }
  for (const tipo of esperado.sin_eventos ?? []) {
    if (eventos.some((evento) => evento?.tipo === tipo)) diferencias.push(`Apareció el evento prohibido ${tipo}`);
  }
  for (const asercion of esperado.personaje ?? []) {
    const diferencia = comprobarAsercion(salida?.personaje, asercion);
    if (diferencia) diferencias.push(diferencia);
  }
  if (rechazo && !igualProfundo(salida?.personaje, entrada)) diferencias.push('Una acción rechazada modificó el personaje');
  return diferencias.length === 0 ? resultado('ok') : resultado('fallo', diferencias);
}
