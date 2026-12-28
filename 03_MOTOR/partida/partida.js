import { aplicar } from '../nucleo/nucleo.js';
import { clonar, igualProfundo, normalizarEstado } from '../nucleo/estado.js';

function fueRechazada(eventos) {
  return eventos.length === 1 && eventos[0]?.tipo === 'accion_rechazada';
}

/**
 * A8t (23/11/2026): «versión de compatibilidad» de la repetición de partidas. Deshacer repite el registro entero desde `estado_inicial`
 * con las reglas ACTUALES; si un arreglo del motor cambia lo que ya estaba jugado (p. ej. el bloque movedizo que antes no bloqueaba),
 * una partida guardada antes ya no se puede repetir («la acción N del registro fue rechazada al repetirla»). SUBE este número cuando un
 * arreglo pueda causar eso: `verificarRepeticion` comprobará una vez las partidas con un sello menor y, si no se repiten, las «rebasa».
 */
// 2 (campo misión 4, 01/12/2026): «Buscar tesoro» junto a un arcón de una misión de transporte lo coge; al repetir una partida vieja,
// una búsqueda antigua en la sala de los arcones cogería uno que entonces no se cogió: esas partidas se rebasan.
// 3 (R21, 26/12/2026): las cosas de un héroe caído ya no se recogen con `recoger`: esa acción, en un registro viejo, se rechazaría.
// 4 (R23, 26/12/2026): un disparo antiguo a través de un enemigo o a medio cuerpo, al repetirse, tiraría un dado menos: esas partidas se rebasan.
// 5 (27/12/2026): con «Tablero y tiro yo» un suceso pide sus dados y quien lleva el oro de Ollar solo se mueve: un registro viejo no se repite igual.
// 6 (27/12/2026): por la puerta de salida sellada no se sale ni se gana; quien ya salió así en una partida guardada no podría repetirse.
// 7 (R25, 27/12/2026): un héroe sin arma tira 1 dado; un ataque antiguo sin arma, al repetirse, tiraría menos: esas partidas se rebasan.
// 8 (27/12/2026): la puerta de salida de Kellar 9 hay que abrirla con una tirada; quien ya salió por ella sin tirar no podría repetirse.
// 9 (28/12/2026): los sucesos del turno de Zargon saltan una sola vez por turno (la bola de Kellar 3 rodaba tres veces); un registro viejo no se repite igual.
// 10 (28/12/2026): el Monje sin arma tira 2 dados y no 1; un ataque antiguo suyo sin arma, al repetirse, tiraría uno más.
export const COMPAT_REPETICION = 10;

export function crearPartida(estado, ids = {}) {
  const inicial = normalizarEstado(estado);
  const partida = {
    formato: 'deshero_partida',
    version: 1,
    id: ids.partida ?? 'partida',
    paquete_id: ids.paquete ?? 'paquete',
    estado_inicial: clonar(inicial),
    registro: [],
    estado: clonar(inicial),
    repeticion_compat: COMPAT_REPETICION,
  };
  if (ids.personajes !== undefined) partida.personajes = clonar(ids.personajes);
  return partida;
}

// A8s (23/11/2026): dados nuevos tras deshacer. Cada entrada del registro recuerda en qué punto de la secuencia de dados (`rng.contador`)
// se aplicó su acción (`rng_antes`); al repetir la partida se vuelve a fijar ese punto, así que lo ya jugado se reproduce idéntico, pero
// `deshacer` ya no hace retroceder la secuencia: repetir la jugada deshecha saca dados DISTINTOS.
function contadorDeDados(estado) {
  const c = estado?.rng?.contador;
  return typeof c === 'number' && Number.isFinite(c) ? c : null;
}

function conContadorFijado(estado, contador) {
  if (contador === null || contadorDeDados(estado) === contador || !estado?.rng) return estado;
  const copia = clonar(estado);
  copia.rng.contador = contador;
  return copia;
}

/**
 * `opciones.rng_antes`: fija el punto de la secuencia de dados donde se aplica la acción (lo usa «rehacer» para repetir EXACTAMENTE
 * lo que se había visto antes de deshacer).
 */
export function aplicarEnPartida(partida, accion, opciones = {}) {
  if (accion?.tipo === 'deshacer') {
    if (accion.actor === 'jugador') return deshacer(partida);
    const rechazo = aplicar(partida.estado, accion);
    return { partida: clonar(partida), eventos: clonar(rechazo.eventos) };
  }

  const fijado = typeof opciones?.rng_antes === 'number' ? opciones.rng_antes : null;
  const estadoEntrada = conContadorFijado(partida.estado, fijado);
  const rngAntes = contadorDeDados(estadoEntrada);
  const resultado = aplicar(estadoEntrada, accion);
  if (fueRechazada(resultado.eventos)) {
    return { partida: clonar(partida), eventos: clonar(resultado.eventos) };
  }

  const copia = clonar(partida);
  const entrada = {
    n: copia.registro.length + 1,
    accion: clonar(accion),
    eventos: clonar(resultado.eventos),
  };
  if (rngAntes !== null) entrada.rng_antes = rngAntes;
  if (accion.tipo === 'corregir') entrada.manual = true;
  copia.registro.push(entrada);
  copia.estado = clonar(resultado.estado);
  return { partida: copia, eventos: clonar(resultado.eventos) };
}

// `base`: nº de acciones del registro que ya NO se repiten porque `estado_inicial` es el estado justo después de ellas (partida «rebasada»,
// ver `verificarRepeticion`). Siguen en el registro como historial, pero no se pueden deshacer.
function baseDe(partida) {
  const total = partida.registro?.length ?? 0;
  const base = partida.base;
  return typeof base === 'number' && Number.isFinite(base) ? Math.max(0, Math.min(total, Math.trunc(base))) : 0;
}

export function repetir(partida, hasta) {
  const total = partida.registro?.length ?? 0;
  const base = baseDe(partida);
  const limite = hasta === undefined
    ? total
    : Math.max(base, Math.min(total, Number.isFinite(hasta) ? Math.trunc(hasta) : total));
  const copia = clonar(partida);
  copia.estado = normalizarEstado(partida.estado_inicial);
  copia.registro = clonar((partida.registro ?? []).slice(0, base));

  for (let indice = base; indice < limite; indice += 1) {
    const original = partida.registro[indice];
    const accion = clonar(original.accion);
    // las entradas con `rng_antes` vuelven a su punto de la secuencia de dados; las antiguas siguen la secuencia corrida
    const fijado = typeof original.rng_antes === 'number' ? original.rng_antes : null;
    const estadoEntrada = conContadorFijado(copia.estado, fijado);
    const rngAntes = contadorDeDados(estadoEntrada);
    const resultado = aplicar(estadoEntrada, accion);
    if (fueRechazada(resultado.eventos)) {
      throw new Error(`La acción ${indice + 1} del registro fue rechazada al repetirla`);
    }
    const entrada = {
      n: indice + 1,
      accion,
      eventos: clonar(resultado.eventos),
    };
    if (fijado !== null && rngAntes !== null) entrada.rng_antes = rngAntes;
    else if (rngAntes !== null && typeof original.rng_antes === 'number') entrada.rng_antes = original.rng_antes;
    if (accion.tipo === 'corregir') entrada.manual = true;
    copia.registro.push(entrada);
    copia.estado = clonar(resultado.estado);
  }
  return copia;
}

export function deshacer(partida) {
  const total = partida.registro?.length ?? 0;
  if (total <= baseDe(partida)) {
    return {
      partida: clonar(partida),
      eventos: [{
        tipo: 'accion_rechazada',
        accion: 'deshacer',
        actor: 'jugador',
        motivo: 'no_hay_nada_que_deshacer',
      }],
    };
  }
  const contadorActual = contadorDeDados(partida.estado);
  const nueva = repetir(partida, total - 1);
  // la secuencia de dados NO retrocede: la jugada que se repita sacará dados distintos (A8s)
  if (contadorActual !== null && nueva.estado?.rng && (contadorDeDados(nueva.estado) ?? 0) < contadorActual) {
    nueva.estado.rng.contador = contadorActual;
  }
  return {
    partida: nueva,
    eventos: [{ tipo: 'partida_deshecha', acciones_deshechas: 1 }],
  };
}

/**
 * A8t: al cargar una partida guardada, comprueba UNA vez (si su sello `repeticion_compat` es menor que el actual) que repetir su registro
 * desde `estado_inicial` da el estado guardado. Si no (rechaza una acción o da otro estado: partida jugada con un motor anterior, o con su
 * estado reparado a mano), la «rebasa»: `estado_inicial` pasa a ser el estado actual y `base` = nº de acciones ya jugadas, así que
 * deshacer sigue funcionando desde ahí (lo jugado antes queda en el registro como historial, pero ya no se puede deshacer).
 * Devuelve `{ partida, rebasada }` (la partida es una copia; la de entrada no se toca).
 */
export function verificarRepeticion(partida) {
  if (!partida || typeof partida !== 'object' || !partida.estado) return { partida, rebasada: false };
  if (typeof partida.repeticion_compat === 'number' && partida.repeticion_compat >= COMPAT_REPETICION) {
    return { partida, rebasada: false };
  }
  let reproduce = false;
  try {
    const repetida = repetir(partida);
    reproduce = igualProfundo(normalizarEstado(repetida.estado), normalizarEstado(partida.estado));
  } catch (_) {
    reproduce = false;
  }
  const copia = clonar(partida);
  if (!reproduce) {
    copia.estado_inicial = clonar(normalizarEstado(partida.estado));
    copia.base = copia.registro?.length ?? 0;
  }
  copia.repeticion_compat = COMPAT_REPETICION;
  return { partida: copia, rebasada: !reproduce };
}
