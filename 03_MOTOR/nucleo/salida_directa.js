// nucleo/salida_directa.js — salir de la partida sin tirar más dados (23/12/2026, regla de la casa R11).
// Con el objetivo principal cumplido, un héroe puede salir desde donde esté si de verdad podría llegar andando sin sufrir daño:
//  · hay un camino de casillas descubiertas y puertas abiertas hasta la escalera o la salida, ya descubiertas;
//  · en ese camino no hay trampas activas, ni a la vista NI OCULTAS (si hay otro camino limpio, vale), ni casillas de sucesos que
//    dañan, trasladan o traen monstruos;
//  · no queda ningún monstruo descubierto vivo en todo el tablero.
// Es individual: los demás siguen jugando. Fuera: misiones de huir, las que traen refuerzos cada turno de Zargon y las que lo digan
// con `plan.salida_directa: false`. Nunca se dice por qué no se puede: delataría las trampas ocultas.
import { casillasDePieza, parseCasilla, vecina, ORDEN_DIRECCIONES } from './coordenadas.js';
import { infoGeometria, puedePasar, salaDe, casillasDeSala } from '../geometria/geometria.js';
import { estaRevelada } from '../geometria/niebla.js';
import { umbralesDe, umbralEntre, puedeCruzarUmbral } from '../geometria/umbral.js';
import { casillasDeEscalera, cerrojoDeSalida, enCasillaDeSalida, enSalida, salidaCerrada, selloDeSalida, tiradaDeCerrojo } from './escalera.js';
import { accionBloqueadaPorDominio, estaDominada, estaInactiva } from './estados.js';

const EFECTOS_PELIGROSOS = new Set(['dano', 'teletransporte', 'refuerzos', 'avance', 'caer_bloque', 'requisar_equipo']);

function* todosLosEfectos(efectos) {
  for (const e of efectos ?? []) {
    if (!e) continue;
    yield e;
    for (const fila of e.tabla ?? []) yield* todosLosEfectos(fila?.efectos);
  }
}

const tieneEfecto = (momento, tipos) => [...todosLosEfectos(momento?.efectos)].some((e) => tipos.has(e.tipo));

/** La misión no admite la salida directa: huir es el reto, llegan refuerzos sin parar o lo dice ella misma. */
export function misionSinSalidaDirecta(estado) {
  const mision = estado?.mision ?? {};
  if (mision.salida_directa === false || mision.objetivo?.tipo === 'huir') return true;
  return (mision.momentos ?? []).some((m) => m?.cuando?.tipo === 'turno_zargon' && m.repite === true
    && tieneEfecto(m, new Set(['refuerzos'])));
}

/** Casillas donde aún puede pasar algo malo al pisarlas o quedarse en ellas. */
function casillasDeSucesos(estado) {
  const hechos = new Set(estado.mision?.momentos_hechos ?? []);
  const geom = estado.datos?.geometria;
  const res = new Set();
  for (const m of estado.mision?.momentos ?? []) {
    const cuando = m?.cuando ?? {};
    if (cuando.tipo !== 'llegar' && cuando.tipo !== 'fin_turno_en') continue;
    if (m.repite !== true && hechos.has(m.id)) continue;
    if (cuando.salvo_tras && hechos.has(cuando.salvo_tras)) continue;
    if (!tieneEfecto(m, EFECTOS_PELIGROSOS)) continue;
    for (const c of cuando.casillas ?? []) {
      res.add(c);
      const sala = cuando.sala === true && geom ? salaDe(geom, c) : null;
      if (sala != null) for (const otra of casillasDeSala(geom, sala)) res.add(otra);
    }
  }
  return res;
}

/** Puertas-umbral que ahora llevan a la escalera sin tirar (M10, tras limpiar el castillo). */
function umbralesALaEscalera(estado) {
  const hechos = new Set(estado.mision?.momentos_hechos ?? []);
  const res = new Set();
  for (const m of estado.mision?.momentos ?? []) {
    const cuando = m?.cuando ?? {};
    if (cuando.tipo !== 'puerta' || cuando.al_cruzar !== true) continue;
    if (!cuando.tras || !hechos.has(cuando.tras)) continue;
    if (!(m.efectos ?? []).some((e) => e?.tipo === 'teletransporte' && e.a === 'escalera')) continue;
    for (const d of cuando.cualquiera_de ?? (cuando.puerta ? [cuando.puerta] : [])) res.add(`${d.at}|${d.borde}`);
  }
  return res;
}

export function monstruoDescubiertoVivo(estado) {
  return (estado?.figuras ?? []).some((f) => f?.bando === 'monstruo' && f.vivo !== false && f.oculto !== true && f.pos != null);
}

/** ¿Hay camino limpio desde la figura hasta la escalera o la salida? */
export function hayCaminoSeguro(estado, figura) {
  const geom = estado?.datos?.geometria;
  if (!figura?.pos || !geom) return false;
  const info = infoGeometria(geom);
  const salida = salidaCerrada(estado) ? null : estado.tablero?.salida?.pos; // sellada o por abrir no es una salida
  const destinos = new Set([...casillasDeEscalera(estado), ...(salida ? [salida] : [])].filter((c) => estaRevelada(estado, c)));
  if (destinos.size === 0) return false;

  const prohibidas = casillasDeSucesos(estado);
  for (const t of estado.tablero?.trampas ?? []) if (t?.pos && t.desactivada !== true) for (const c of casillasDePieza(t)) prohibidas.add(c);

  const umbrales = umbralesDe(estado);
  const aEscalera = umbrales.size > 0 ? umbralesALaEscalera(estado) : new Set();
  const cruza = puedeCruzarUmbral(estado, figura);

  const vistas = new Set([figura.pos]);
  const cola = [figura.pos];
  while (cola.length > 0) {
    const actual = cola.shift();
    if (destinos.has(actual)) return true;
    for (const dir of ORDEN_DIRECCIONES) {
      const sig = vecina(actual, dir);
      if (!sig || vistas.has(sig)) continue;
      const umbral = umbrales.size > 0 ? umbralEntre(umbrales, actual, sig) : null;
      if (umbral) {
        // Un umbral al azar no es un camino seguro; el que lleva a la escalera, sí.
        if (cruza && umbral.estado === 'abierta' && aEscalera.has(`${umbral.pos}|${umbral.borde}`)) return true;
        continue;
      }
      const p = parseCasilla(sig);
      if (!p || !info.dentroDelTablero(p) || prohibidas.has(sig) || !estaRevelada(estado, sig)) continue;
      if (!puedePasar(estado, actual, sig, { figuras: false }).permitido) continue;
      vistas.add(sig);
      cola.push(sig);
    }
  }
  return false;
}

/** ¿Puede este héroe salir ahora mismo sin llegar andando a la salida? */
export function puedeSalirDirecto(estado, figura) {
  if (estado?.mision?.estado !== 'en_curso' || estado.mision.objetivo?.cumplido !== true) return false;
  if (figura?.bando !== 'heroe' || figura.vivo === false || !figura.pos) return false;
  if (misionSinSalidaDirecta(estado)) return false;
  if (monstruoDescubiertoVivo(estado)) return false;
  if ((estado.mision.avances ?? []).some((a) => a?.terminado !== true)) return false;
  if (estaInactiva(estado, figura) || estaDominada(estado, figura) || (figura.estados ?? []).some((e) => e?.ref === 'atrapada')) return false;
  return hayCaminoSeguro(estado, figura);
}

/**
 * ¿Hay que preguntar al héroe del turno si sale por la puerta de salida? { heroe, cobra } o null. No cambia el estado.
 * Si antes hay que abrirla con una tirada, trae además `abrir`: { puerta, dados, cifra, valor }, y la pregunta es si lo intenta.
 */
export function preguntaDeSalida(estado) {
  if (estado?.mision?.estado !== 'en_curso' || estado.fin != null) return null;
  if (estado.turno?.fase !== 'heroes' || estado.pendiente != null) return null;
  const actorId = estado.turno.actor;
  if (!actorId) return null;
  const figura = (estado.figuras ?? []).find((f) => f?.id === actorId);
  if (!figura || figura.bando !== 'heroe' || figura.vivo === false) return null;
  const cerrojo = cerrojoDeSalida(estado);
  if (cerrojo && !selloDeSalida(estado) && enCasillaDeSalida(estado, figura)) {
    if (estaInactiva(estado, figura) || accionBloqueadaPorDominio(estado, figura, 'abrir_puerta')) return null;
    return { heroe: figura.id, cobra: estado.mision.objetivo?.cumplido === true, abrir: { puerta: cerrojo.id, ...tiradaDeCerrojo(cerrojo, figura) } };
  }
  if (!enSalida(estado, figura)) return null; // sellada tampoco pregunta
  if (accionBloqueadaPorDominio(estado, figura, 'salir_de_la_partida')) return null;
  return { heroe: figura.id, cobra: estado.mision.objetivo?.cumplido === true };
}
