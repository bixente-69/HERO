// geometria/movimiento.js — evaluar rutas, casillas alcanzables y saltos de trampa
// Reglas de ESPECIFICACION_A3b §2 y DISENO §5. Puro; sin node:.

import {
  parseCasilla,
  casillasDePieza,
  vecina,
  ORDEN_DIRECCIONES,
  OPUESTA,
  compararCasillas,
} from '../nucleo/coordenadas.js';

import {
  infoGeometria,
  salaDe,
  puedePasar,
} from './geometria.js';
import { puedeAtravesar } from '../nucleo/estados.js';
import { entradaCatalogo } from '../nucleo/estado.js';
import { umbralesDe, umbralEntre, puedeCruzarUmbral } from './umbral.js';

// ── Trampas a la vista (11/12/2026, reglas de la casa) ───────────────────────────────────────────────────────────────
// · El alcance de un héroe SIGUE más allá de las trampas a la vista que se pueden saltar o esquivar (foso, lanza, dardo…):
//   cada casilla de trampa cuesta 1 como una normal. Al cruzarlas hay que tirar: 1 trampa = 1 dado, 2 seguidas = 1+2 = 3,
//   3 seguidas = 1+2+4 = 7… (`dadosPorTrampas`). Todos los dados deben sacar 3 o más. Las trampas de un tramo se cruzan en línea recta;
//   13/12/2026 (regla de la casa, foso en la esquina de un pasillo): el paso de SALIDA puede girar (no volver atrás) y caer en
//   cualquier casilla libre junto a la última trampa, como dice la regla del libro («hasta tres casillas posibles»).
// · Los monstruos ignoran las trampas, salvo los fosos (y los bloques caídos, que ya son casillas bloqueadas): los rodean.

/** Dados para saltar/esquivar o desactivar `n` trampas seguidas: 2^n − 1 (1, 3, 7, 15…). */
export function dadosPorTrampas(n) {
  return n > 0 ? (2 ** n) - 1 : 0;
}

export const PASA_SALTO = 3;
export const PASA_DESACTIVAR_HERRAMIENTAS = 3;
export const PASA_DESACTIVAR_INTUICION = 2;

export function todosLosDadosPasan(dados, pasaCon) {
  return (dados ?? []).every(
    (dado) => dado?.dado === 'movimiento' && Number(dado.resultado) >= pasaCon
  );
}

function entradaTrampa(estado, trampa) {
  return trampa?.ref == null ? null : entradaCatalogo(estado, trampa.ref);
}

/** Trampa que se ve en el tablero (descubierta, con ficha o ya disparada) y sigue activa. */
export function trampaALaVista(trampa) {
  return Boolean(trampa && trampa.pos && trampa.desactivada !== true
    && (trampa.descubierta === true || trampa.ficha === true || trampa.activada === true));
}

/**
 * R16 (24/12/2026, M13): bloque que en esta misión es un derrumbe del techo (`regla: 'derrumbe'`). No cierra el paso, no corta el
 * movimiento y no se salta: se pisa y se tira (nucleo/trampas.js).
 */
export function esDerrumbe(trampa) {
  return trampa?.regla === 'derrumbe';
}

/** A1b: true si la trampa espera a que un momento aún sin ocurrir la haga caer (efecto «caer_bloque» en su casilla).
 * Mientras espera no salta al pisarla, así que tampoco corta el movimiento ni hay que saltarla (24/12/2026, M12, casilla A1). */
export function trampaEnEspera(estado, trampa) {
  if (!trampa || trampa.desactivada === true || trampa.activada === true) return false;
  const hechos = estado?.mision?.momentos_hechos ?? [];
  return (estado?.mision?.momentos ?? []).some((m) => !hechos.includes(m?.id)
    && (m?.efectos ?? []).some((e) => e?.tipo === 'caer_bloque' && e.casilla === trampa.pos));
}

/** ¿Se puede saltar/esquivar esta trampa? (mismo criterio que perfilTrampa().saltable de nucleo/trampas.js) */
export function trampaSaltable(estado, trampa) {
  if (esDerrumbe(trampa)) return false;
  const entrada = entradaTrampa(estado, trampa);
  const texto = String(entrada?.saltable ?? '');
  if (/^no\b/i.test(texto)) return false;
  if (/despu[eé]s de activ/i.test(texto)) return true;
  return trampa?.activada !== true;
}

/** Foso (ficha física que no es bloque): los monstruos no pueden pisarlo. */
function esFoso(estado, trampa) {
  const entrada = entradaTrampa(estado, trampa);
  return entrada?.ficha_fisica === true
    && !/bloquead/i.test(String(entrada?.queda_en_tablero ?? ''));
}

/** Trampilla con un pasadizo que aún lleva a otra casilla (Luna M6 y M7, Maga M1): se puede volver a pisar aunque ya se haya abierto. */
export function esPasadizo(estado, trampa) {
  const hechos = estado?.mision?.momentos_hechos ?? [];
  return trampa?.ref === 'trampa_trampillas' && (estado?.mision?.momentos ?? []).some((m) => m?.cuando?.tipo === 'llegar'
    && (m.cuando.casillas ?? []).includes(trampa.pos) && (m.efectos ?? []).some((e) => e?.tipo === 'teletransporte')
    && (m.repite === true || !hechos.includes(m.id)) && (!m.cuando.tras || hechos.includes(m.cuando.tras)));
}

/** Casillas de foso a la vista que un monstruo debe rodear. */
export function casillasFosoParaMonstruos(estado) {
  const fosos = new Set();
  for (const t of estado?.tablero?.trampas ?? []) {
    if (trampaALaVista(t) && esFoso(estado, t)) fosos.add(t.pos);
  }
  return fosos;
}

function direccionPaso(desde, hacia) {
  const a = parseCasilla(desde);
  const b = parseCasilla(hacia);
  if (!a || !b) return null;
  if (b.c > a.c) return 'E';
  if (b.c < a.c) return 'W';
  if (b.r > a.r) return 'S';
  if (b.r < a.r) return 'N';
  return null;
}

/**
 * Tramos de trampas a la vista que una ruta de héroe cruza (sin terminar en ellas).
 * Devuelve [{ inicio, fin, trampas:[ids], dados }] (índices en la ruta: inicio = primera trampa, fin = primera casilla tras el tramo)
 * o { error } si un tramo no se puede saltar, no va en línea recta o la salida vuelve atrás (la salida sí puede girar).
 */
export function tramosDeSalto(estado, figura, ruta) {
  const porCasilla = new Map();
  for (const t of estado?.tablero?.trampas ?? []) {
    if (trampaALaVista(t) && !esDerrumbe(t) && !trampaEnEspera(estado, t) && !porCasilla.has(t.pos)) porCasilla.set(t.pos, t);
  }
  const tramos = [];
  let i = 0;
  while (i < ruta.length - 1) {
    if (!porCasilla.has(ruta[i])) { i += 1; continue; }
    const inicio = i;
    const trampas = [];
    while (i < ruta.length - 1 && porCasilla.has(ruta[i])) {
      const t = porCasilla.get(ruta[i]);
      if (!trampaSaltable(estado, t)) return { error: 'trampa_no_saltable' };
      trampas.push(t.id);
      i += 1;
    }
    const antes = inicio === 0 ? figura.pos : ruta[inicio - 1];
    const dir = direccionPaso(antes, ruta[inicio]);
    for (let k = inicio; k <= i; k++) {
      const previa = k === 0 ? figura.pos : ruta[k - 1];
      const paso = direccionPaso(previa, ruta[k]);
      // Las trampas, en línea recta; el paso de salida (k === i) puede girar, pero no volver atrás.
      if (k < i ? paso !== dir : (paso == null || paso === OPUESTA[dir])) return { error: 'requisitos_salto' };
    }
    tramos.push({ inicio, fin: i, trampas, dados: dadosPorTrampas(trampas.length) });
  }
  return { tramos };
}

function pasoPermitidoPorEstado(paso, atravesar) {
  if (paso.permitido) return true;
  if (paso.motivo === 'pared' && atravesar.paredes) return true;
  if (paso.motivo === 'casilla_bloqueada' && atravesar.paredes) return true;
  // 09/12/2026: una puerta (cerrada o secreta sin hallar) es parte de la pared: «A través de la Roca» también la cruza.
  if (paso.motivo === 'puerta_cerrada' && atravesar.paredes) return true;
  return false;
}

/** Casillas de roca o bloqueadas: se pueden cruzar con «A través de la Roca», pero terminar ahí deja al héroe atrapado. */
function casillasDeRoca(estado) {
  const roca = new Set();
  for (const cb of estado?.tablero?.casillas_bloqueadas ?? []) {
    for (const cas of casillasDePieza(cb)) roca.add(cas);
  }
  return roca;
}

function metodoContraFigura(atravesar, ocupante) {
  if (ocupante?.bando !== 'monstruo') return null;
  if (atravesar.metodo === 'roca') return 'roca';
  if (atravesar.metodo === 'niebla' && atravesar.monstruos) return 'niebla';
  return null;
}

/**
 * Coste de atravesar una casilla (punto de extensión; sin recargos hoy).
 */
export function costeCasilla(estado, figura, casilla) {
  return 1;
}

/**
 * Grupo de una figura según su bando:
 * - heroe y aliado -> 'heroe'
 * - monstruo -> 'monstruo'
 * - pnj -> 'pnj' (bloquea a todos)
 */
export function grupoDe(figura) {
  const bando = typeof figura === 'string' ? figura : figura?.bando;
  if (bando === 'heroe' || bando === 'aliado') return 'heroe';
  if (bando === 'monstruo') return 'monstruo';
  if (bando === 'pnj') return 'pnj';
  return null;
}

/**
 * Valida estáticamente una ruta propuesta para una figura.
 * Orden de comprobaciones:
 * 1. ruta_invalida
 * 2. paso bloqueado: entrada_sin_puerta si destino es sala y origen no es de la misma sala, si no camino_bloqueado
 * 3. figuras vivas con pos: intermediate traversable if same group (not pnj), final casilla_ocupada
 */
export function evaluarRuta(estado, idFigura, ruta, opciones = {}) {
  // 1. ruta_invalida
  if (!Array.isArray(ruta) || ruta.length === 0) {
    return { ok: false, motivo: 'ruta_invalida' };
  }

  const geom = estado?.datos?.geometria;
  const info = geom ? infoGeometria(geom) : null;

  for (let i = 0; i < ruta.length; i++) {
    const cas = ruta[i];
    if (typeof cas !== 'string') {
      return { ok: false, motivo: 'ruta_invalida' };
    }
    const p = parseCasilla(cas);
    if (!p) {
      return { ok: false, motivo: 'ruta_invalida' };
    }
    if (info && !info.dentroDelTablero(p)) {
      return { ok: false, motivo: 'ruta_invalida' };
    }
  }

  const figuras = estado?.figuras ?? [];
  const figura = figuras.find((f) => f && f.id === idFigura);
  if (!figura || !figura.pos) {
    return { ok: false, motivo: 'ruta_invalida' };
  }
  const atravesar = puedeAtravesar(estado, figura);

  const pOrig = parseCasilla(figura.pos);
  if (!pOrig || (info && !info.dentroDelTablero(pOrig))) {
    return { ok: false, motivo: 'ruta_invalida' };
  }

  for (let i = 0; i < ruta.length; i++) {
    const desde = i === 0 ? figura.pos : ruta[i - 1];
    const hacia = ruta[i];
    const pd = parseCasilla(desde);
    const ph = parseCasilla(hacia);
    const dc = Math.abs(ph.c - pd.c);
    const dr = Math.abs(ph.r - pd.r);
    if (dc + dr !== 1) {
      return { ok: false, motivo: 'ruta_invalida' };
    }
  }

  // 09/12/2026: con «A través de la Roca» no se deja terminar dentro de la roca (quedaría atrapado para siempre).
  const ultimoEsUmbral = ruta.length > 0 && umbralEntre(umbralesDe(estado), ruta.length > 1 ? ruta[ruta.length - 2] : figura.pos, ruta[ruta.length - 1]) != null;
  if (atravesar.paredes && !ultimoEsUmbral && casillasDeRoca(estado).has(ruta[ruta.length - 1])) {
    return { ok: false, motivo: 'camino_bloqueado' };
  }

  // 11/12/2026: los monstruos rodean los fosos a la vista.
  const fosos = figura.bando === 'monstruo' ? casillasFosoParaMonstruos(estado) : new Set();
  if (ruta.some((cas) => fosos.has(cas))) {
    return { ok: false, motivo: 'camino_bloqueado' };
  }

  // 2 & 3. Recorrer paso a paso
  const casillasResultado = [];
  let costeTotal = 0;
  // 18/12/2026 (M10): un umbral solo lo cruzan héroes/aliados, uno por turno, y es el último paso de la ruta.
  const umbrales = umbralesDe(estado);

  for (let i = 0; i < ruta.length; i++) {
    const desde = i === 0 ? figura.pos : ruta[i - 1];
    const hacia = ruta[i];

    // 18/12/2026 (M10): cruzar una puerta-umbral abierta es el último paso de la ruta y cuesta 1 casilla. Al otro lado suele
    // haber roca: la figura no llega a pisarla, porque el umbral la traslada (mover se queda delante y anuncia el cruce).
    const umbral = umbrales.size > 0 ? umbralEntre(umbrales, desde, hacia) : null;
    if (umbral) {
      if (!puedeCruzarUmbral(estado, figura) || i !== ruta.length - 1 || umbral.estado !== 'abierta') {
        return { ok: false, motivo: 'camino_bloqueado' };
      }
      casillasResultado.push({ pos: hacia, atraviesa: [], umbral: umbral.id });
      costeTotal += 1;
      continue;
    }

    // 2. Paso por paredes, puertas, muebles, casillas bloqueadas
    const paso = puedePasar(estado, desde, hacia, { figuras: false });
    if (!pasoPermitidoPorEstado(paso, atravesar)) {
      if (paso.motivo === 'pared') {
        // Una pared sin puerta: entrar en una sala por ahí es «entrada_sin_puerta»; una puerta cerrada o secreta es solo un camino bloqueado.
        const salaDestino = salaDe(geom, hacia);
        const salaOrigen = salaDe(geom, desde);
        if (salaDestino !== null && salaOrigen !== salaDestino) {
          return { ok: false, motivo: 'entrada_sin_puerta' };
        }
        return { ok: false, motivo: 'camino_bloqueado' };
      }
      if (paso.motivo === 'puerta_cerrada') {
        return { ok: false, motivo: 'camino_bloqueado' };
      }
      if (paso.motivo === 'casilla_bloqueada' || paso.motivo === 'mueble') {
        return { ok: false, motivo: 'camino_bloqueado' };
      }
      return { ok: false, motivo: 'ruta_invalida' };
    }

    // 3. Figuras vivas en 'hacia'
    const figurasOcupantes = [];
    for (const f of figuras) {
      if (f.id === idFigura) continue;
      if (f.vivo === false || !f.pos) continue;
      if (casillasDePieza(f).includes(hacia)) {
        figurasOcupantes.push(f);
      }
    }

    const esPasoFinal = i === ruta.length - 1;
    const atraviesaPaso = [];
    const metodosAtravesar = {};

    if (!esPasoFinal) {
      if (figurasOcupantes.length > 0) {
        const miGrupo = grupoDe(figura);
        if (miGrupo === null || miGrupo === 'pnj') {
          return { ok: false, motivo: 'camino_bloqueado' };
        }
        for (const f of figurasOcupantes) {
          const suGrupo = grupoDe(f);
          const metodo = metodoContraFigura(atravesar, f);
          if ((suGrupo === 'pnj' || suGrupo !== miGrupo) && metodo == null) {
            return { ok: false, motivo: 'camino_bloqueado' };
          }
          if (metodo != null) metodosAtravesar[f.id] = metodo;
        }
        for (const f of figurasOcupantes) {
          atraviesaPaso.push(f.id);
        }
      }
    } else {
      if (figurasOcupantes.length > 0) {
        return { ok: false, motivo: 'casilla_ocupada' };
      }
    }

    const resultadoPaso = {
      pos: hacia,
      atraviesa: atraviesaPaso,
    };
    if (Object.keys(metodosAtravesar).length > 0) {
      resultadoPaso.metodosAtravesar = metodosAtravesar;
    }
    casillasResultado.push(resultadoPaso);
    costeTotal += costeCasilla(estado, figura, hacia);
  }

  return {
    ok: true,
    coste: costeTotal,
    casillas: casillasResultado,
  };
}

/**
 * BFS de casillas alcanzables según movimiento restante o límite.
 */
export function casillasAlcanzables(estado, idFigura, opciones = {}) {
  const figuras = estado?.figuras ?? [];
  const figura = figuras.find((f) => f && f.id === idFigura);
  if (!figura || figura.vivo === false || !figura.pos) {
    return { casillas: [] };
  }

  let limite = 0;
  if (typeof opciones?.limite === 'number') {
    limite = opciones.limite;
  } else if (estado?.turno?.actor === idFigura && typeof estado?.turno?.movimiento?.restante === 'number') {
    limite = estado.turno.movimiento.restante;
  }

  if (limite <= 0) {
    return { casillas: [] };
  }

  const orig = figura.pos;
  const miGrupo = grupoDe(figura);
  const esHeroeAliado = figura.bando === 'heroe' || figura.bando === 'aliado';
  const atravesar = puedeAtravesar(estado, figura);

  // Trampas A LA VISTA (descubiertas, con ficha o ya disparadas), solo para héroes/aliados.
  // Campo misión 4 (30/11/2026): una trampa OCULTA no corta el alcance ni se anuncia; `mover` la dispara al pisarla.
  // 11/12/2026: las trampas a la vista que se pueden saltar/esquivar ya NO cortan el alcance: se cruzan en línea recta
  // (cuestan 1 casilla cada una; 13/12/2026: al salir se puede girar) y la casilla de destino lleva `salto` con los dados que habrá que tirar.
  const trampaPorCasilla = new Map();
  const derrumbes = new Map(); // R16: a la vista, no cortan la ruta; a igual distancia se prefiere la que pisa menos
  if (esHeroeAliado) {
    for (const t of estado?.tablero?.trampas ?? []) {
      if (esDerrumbe(t)) {
        if (trampaALaVista(t)) derrumbes.set(t.pos, t);
        continue;
      }
      if (trampaALaVista(t) && !trampaEnEspera(estado, t) && !trampaPorCasilla.has(t.pos)) trampaPorCasilla.set(t.pos, t);
    }
  }
  const fosos = figura.bando === 'monstruo' ? casillasFosoParaMonstruos(estado) : new Set();

  // Precomputar casillas ocupadas por otras figuras vivas
  const ocupacionFiguras = new Map();
  for (const f of figuras) {
    if (f.id === idFigura) continue;
    if (f.vivo === false || !f.pos) continue;
    const suGrupo = grupoDe(f);
    const atravesableNormal = miGrupo !== null
      && miGrupo !== 'pnj'
      && suGrupo !== 'pnj'
      && suGrupo === miGrupo;
    const atravesable = atravesableNormal || metodoContraFigura(atravesar, f) != null;
    for (const cas of casillasDePieza(f)) {
      const prev = ocupacionFiguras.get(cas);
      if (!prev) {
        ocupacionFiguras.set(cas, { atravesable });
      } else {
        if (!atravesable) prev.atravesable = false;
      }
    }
  }

  const roca = atravesar.paredes ? casillasDeRoca(estado) : new Set();
  // 18/12/2026 (M10): tras cruzar un umbral no se sigue (salta); los monstruos y quien ya cruzó uno este turno no lo cruzan.
  const umbrales = umbralesDe(estado);
  const cruzaUmbrales = umbrales.size > 0 && puedeCruzarUmbral(estado, figura);

  // Búsqueda por (coste, dados): a igual coste se prefiere la ruta con menos dados de salto.
  // Estado: casilla + (si está sobre un tramo de trampas) dirección y largo del tramo.
  const clave = (pos, tramo) => (tramo ? `${pos}|${tramo.dir}|${tramo.trampas.length}` : pos);
  const mejor = new Map();
  const cola = [{ pos: orig, coste: 0, dados: 0, prio: 0, ruta: [], cruza: false, tramo: null, saltos: [], pisa: 0 }];
  mejor.set(clave(orig, null), 0);
  const porPos = new Map();

  while (cola.length > 0) {
    let iMin = 0;
    for (let k = 1; k < cola.length; k++) {
      const a = cola[k];
      const b = cola[iMin];
      if (a.coste < b.coste || (a.coste === b.coste && a.prio < b.prio)) iMin = k;
    }
    const cur = cola.splice(iMin, 1)[0];
    if (cur.item && !porPos.has(cur.pos)) porPos.set(cur.pos, cur.item);
    if (cur.coste >= limite || cur.terminal) continue;

    for (const dir of ORDEN_DIRECCIONES) {
      const sig = vecina(cur.pos, dir);
      if (!sig) continue;
      // Sobre un tramo de trampas: se sigue recto; girar solo para SALIR a una casilla sin trampa (13/12/2026), nunca atrás.
      if (cur.tramo && dir !== cur.tramo.dir && (dir === OPUESTA[cur.tramo.dir] || trampaPorCasilla.has(sig))) continue;
      if (sig === orig) continue;
      if (fosos.has(sig)) continue;

      // 18/12/2026 (M10): una puerta-umbral abierta se ofrece como destino (cruzarla = saltar) y ahí acaba esa ruta.
      const umbral = umbrales.size > 0 ? umbralEntre(umbrales, cur.pos, sig) : null;
      if (umbral) {
        // Hay que poder pararse delante de la puerta: si ahí hay un compañero (o roca), no se cruza desde ahí.
        if (!cruzaUmbrales || cur.tramo || umbral.estado !== 'abierta' || cur.cruza
          || (cur.pos !== orig && (ocupacionFiguras.has(cur.pos) || roca.has(cur.pos)))) continue;
        const k = `${sig}|umbral`;
        const previo = mejor.get(k);
        if (previo !== undefined && previo <= (cur.coste + 1) * 10000 + cur.dados + cur.pisa) continue;
        mejor.set(k, (cur.coste + 1) * 10000 + cur.dados + cur.pisa);
        const ruta = [...cur.ruta, sig];
        const item = { pos: sig, coste: cur.coste + 1, ruta, umbral: umbral.id };
        if (cur.saltos.length > 0) item.salto = { dados: cur.dados, tramos: [...cur.saltos] };
        if (cur.pisa > 0) item.derrumbes = cur.pisa;
        cola.push({ pos: sig, coste: cur.coste + 1, dados: cur.dados, prio: cur.dados + cur.pisa, ruta, cruza: cur.cruza, tramo: null, saltos: cur.saltos, pisa: cur.pisa, item, terminal: true });
        continue;
      }

      const paso = puedePasar(estado, cur.pos, sig, { figuras: false });
      if (!pasoPermitidoPorEstado(paso, atravesar)) continue;

      const ocup = ocupacionFiguras.get(sig);
      if (ocup && !ocup.atravesable) continue;

      const nuevoCoste = cur.coste + 1;
      const nuevaRuta = [...cur.ruta, sig];
      const cruza = cur.cruza || !paso.permitido;
      const trampa = trampaPorCasilla.get(sig);
      const pisa = cur.pisa + (derrumbes.has(sig) ? 1 : 0);

      // Al salir de un tramo de trampas, se cierra (se suman sus dados).
      let saltos = cur.saltos;
      let dados = cur.dados;
      if (cur.tramo && !trampa) {
        const n = dadosPorTrampas(cur.tramo.trampas.length);
        saltos = [...saltos, { trampas: [...cur.tramo.trampas], dados: n }];
        dados += n;
      }

      let tramo = null;
      let seExpande = true;
      if (trampa) {
        if (trampaSaltable(estado, trampa)) {
          tramo = { dir, trampas: [...(cur.tramo?.trampas ?? []), trampa.id] };
        } else {
          seExpande = false; // trampa que no se salta: terminal, como siempre
        }
      }

      const k = clave(sig, tramo);
      const previo = mejor.get(k);
      if (previo !== undefined && previo <= nuevoCoste * 10000 + dados + pisa) continue;
      mejor.set(k, nuevoCoste * 10000 + dados + pisa);

      // Destino posible (no ocupado por compañero ni roca); se guarda el mejor por casilla al sacarlo de la cola.
      let item = null;
      // 15/12/2026 (decisión 160): en un foso ya abierto no se para nadie; solo se cruza saltando.
      const fosoAbierto = Boolean(trampa) && (trampa.activada === true || trampa.ficha === true) && esFoso(estado, trampa) && !esPasadizo(estado, trampa);
      if (!ocup && !roca.has(sig) && !fosoAbierto) {
        item = { pos: sig, coste: nuevoCoste, ruta: nuevaRuta };
        if (trampa) item.trampa = trampa.id;
        if (pisa > 0) item.derrumbes = pisa;
        // Si termina SOBRE una trampa de un tramo, los dados son los de las anteriores del tramo.
        const saltosItem = [...saltos];
        if (tramo && tramo.trampas.length > 1) {
          const previas = tramo.trampas.slice(0, -1);
          saltosItem.push({ trampas: previas, dados: dadosPorTrampas(previas.length) });
        }
        if (saltosItem.length > 0) {
          item.salto = {
            dados: saltosItem.reduce((s, x) => s + x.dados, 0),
            tramos: saltosItem,
          };
        }
        if (cruza) item.atraviesa_pared = true;
      }

      cola.push({
        pos: sig, coste: nuevoCoste, dados, prio: dados + pisa + (tramo ? dadosPorTrampas(tramo.trampas.length - 1) : 0), ruta: nuevaRuta, cruza, tramo, saltos, pisa, item, terminal: !seExpande,
      });
    }
  }

  const resultado = [...porPos.values()];
  resultado.sort((a, b) => a.coste - b.coste || compararCasillas(a.pos, b.pos));
  return { casillas: resultado };
}

/**
 * Devuelve las casillas libres adyacentes a una trampa donde una figura contigua puede saltar.
 */
export function destinosSalto(estado, idFigura, idTrampa) {
  const figuras = estado?.figuras ?? [];
  const figura = figuras.find((f) => f && f.id === idFigura);
  if (!figura || figura.vivo === false || !figura.pos) {
    return [];
  }

  const trampas = estado?.tablero?.trampas ?? [];
  const trampa = trampas.find((t) => t && (t.id === idTrampa || t.ref === idTrampa));
  if (!trampa || !trampa.pos) {
    return [];
  }

  const geom = estado?.datos?.geometria;
  const info = geom ? infoGeometria(geom) : null;
  const pFig = parseCasilla(figura.pos);
  const pTr = parseCasilla(trampa.pos);
  if (!pFig || !pTr) return [];

  // Figura ortogonalmente contigua a la trampa
  if (Math.abs(pFig.c - pTr.c) + Math.abs(pFig.r - pTr.r) !== 1) {
    return [];
  }

  // Sin pared ni puerta cerrada entre figura y trampa
  const pasoHaciaTrampa = puedePasar(estado, figura.pos, trampa.pos, { figuras: false });
  if (pasoHaciaTrampa.motivo === 'pared' || pasoHaciaTrampa.motivo === 'puerta_cerrada') {
    return [];
  }

  const destinos = [];
  for (const dir of ORDEN_DIRECCIONES) {
    const vec = vecina(trampa.pos, dir);
    if (!vec) continue;
    if (info && !info.dentroDelTablero(vec)) continue;
    if (vec === figura.pos) continue;

    // Sin pared/puerta cerrada entre trampa y destino
    const pasoDesdeTrampa = puedePasar(estado, trampa.pos, vec, { figuras: false });
    if (pasoDesdeTrampa.motivo === 'pared' || pasoDesdeTrampa.motivo === 'puerta_cerrada') {
      continue;
    }

    // Ni mueble ni casilla bloqueada
    if (pasoDesdeTrampa.motivo === 'mueble' || pasoDesdeTrampa.motivo === 'casilla_bloqueada') {
      continue;
    }

    // Ni figura viva
    let ocupadaPorFigura = false;
    for (const f of figuras) {
      if (f.vivo === false || !f.pos) continue;
      if (casillasDePieza(f).includes(vec)) {
        ocupadaPorFigura = true;
        break;
      }
    }
    if (ocupadaPorFigura) continue;

    destinos.push(vec);
  }

  destinos.sort(compararCasillas);
  return destinos;
}
