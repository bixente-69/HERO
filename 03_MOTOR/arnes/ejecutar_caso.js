import { aplicar } from '../nucleo/nucleo.js';
import { clonar, igualProfundo, normalizarEstado, obtenerRuta } from '../nucleo/estado.js';
import '../acciones/index.js';

function congelarProfundo(valor) {
  if (valor !== null && typeof valor === 'object' && !Object.isFrozen(valor)) {
    for (const clave of Object.keys(valor)) congelarProfundo(valor[clave]);
    Object.freeze(valor);
  }
  return valor;
}

function incluyeParcial(real, esperado) {
  if (esperado === null || typeof esperado !== 'object' || Array.isArray(esperado)) return igualProfundo(real, esperado);
  if (real === null || typeof real !== 'object' || Array.isArray(real)) return false;
  return Object.keys(esperado).every((clave) => Object.prototype.hasOwnProperty.call(real, clave)
    && incluyeParcial(real[clave], esperado[clave]));
}

function representa(valor) {
  if (valor === undefined) return 'undefined';
  try { return JSON.stringify(valor); } catch { return String(valor); }
}

function comprobarAsercion(estado, asercion) {
  const actual = obtenerRuta(estado, asercion.ruta);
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

function resultadoBase(clasificacion, diferencias = []) {
  return { ok: clasificacion === 'ok', clasificacion, diferencias };
}

export function ejecutarCaso(caso, catalogos = {}, opciones = {}) {
  if (caso?.ambito !== 'partida') return resultadoBase('fuera_de_ambito');
  const acciones = Array.isArray(caso.cuando) ? caso.cuando : [caso.cuando];
  if (acciones.some((accion) => accion?.tipo === 'elegir' || accion?.tipo === 'aportar_tirada') && caso?.dado?.pendiente == null) {
    return resultadoBase('bloqueado_por_hueco', ['La acción requiere un pendiente en el estado inicial y el caso no lo aporta']);
  }
  const estadoPreparado = clonar(caso.dado);
  if (estadoPreparado && typeof estadoPreparado === 'object') {
    if (estadoPreparado.datos == null || typeof estadoPreparado.datos !== 'object') estadoPreparado.datos = {};
    if (estadoPreparado.datos.geometria == null && opciones.board != null) estadoPreparado.datos.geometria = clonar(opciones.board);
    if (estadoPreparado.datos.catalogo == null) estadoPreparado.datos.catalogo = clonar(catalogos);
  }
  if (estadoPreparado?.datos?.geometria == null) return resultadoBase('fallo', ['No hay geometría disponible en el caso ni en las opciones']);

  const estadoInicial = clonar(estadoPreparado);
  let estado = congelarProfundo(clonar(estadoPreparado));
  const eventos = [];
  let eventosUltima = [];
  try {
    for (const accion of acciones) {
      const salida = aplicar(estado, congelarProfundo(clonar(accion)));
      estado = salida.estado;
      eventosUltima = salida.eventos;
      eventos.push(...salida.eventos);
    }
  } catch (err) {
    const mensaje = err?.message ? String(err.message) : String(err);
    if (err?.name === 'AccionNoImplementada' || err?.name === 'ResolutorNoImplementado') return resultadoBase('pendiente_de_tanda', [mensaje]);
    return resultadoBase('fallo', [mensaje]);
  }

  const diferencias = [];
  const rechazoUltimo = eventosUltima.length === 1 && eventosUltima[0]?.tipo === 'accion_rechazada';
  const resultadoReal = rechazoUltimo ? 'rechazada' : 'aceptada';
  const esperado = caso.entonces ?? {};
  if (resultadoReal !== esperado.resultado) diferencias.push(`Resultado esperado ${esperado.resultado}, obtenido ${resultadoReal}`);
  if (esperado.resultado === 'rechazada') {
    const motivoReal = rechazoUltimo ? eventosUltima[0]?.motivo : undefined;
    if (motivoReal !== esperado.motivo) diferencias.push(`Motivo esperado ${representa(esperado.motivo)}, obtenido ${representa(motivoReal)}`);
  }
  if (!rechazoUltimo && eventosUltima.length === 0) diferencias.push('La última acción fue aceptada pero no emitió eventos');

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
  for (const asercion of esperado.estado ?? []) {
    const diferencia = comprobarAsercion(estado, asercion);
    if (diferencia) diferencias.push(diferencia);
  }
  if (acciones.length === 1 && rechazoUltimo && !igualProfundo(estado, normalizarEstado(estadoInicial))) diferencias.push('Una acción rechazada modificó el estado');
  return diferencias.length === 0 ? resultadoBase('ok') : resultadoBase('fallo', diferencias);
}
