// geometria/movimiento.js — evaluar rutas, casillas alcanzables y saltos de trampa
// Reglas de ESPECIFICACION_A3b §2 y DISENO §5. Puro; sin node:.

import {
  parseCasilla,
  casillasDePieza,
  vecina,
  ORDEN_DIRECCIONES,
  compararCasillas,
} from '../nucleo/coordenadas.js';

import {
  infoGeometria,
  salaDe,
  puedePasar,
} from './geometria.js';
import { puedeAtravesar } from '../nucleo/estados.js';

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
  if (atravesar.paredes && casillasDeRoca(estado).has(ruta[ruta.length - 1])) {
    return { ok: false, motivo: 'camino_bloqueado' };
  }

  // 2 & 3. Recorrer paso a paso
  const casillasResultado = [];
  let costeTotal = 0;

  for (let i = 0; i < ruta.length; i++) {
    const desde = i === 0 ? figura.pos : ruta[i - 1];
    const hacia = ruta[i];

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

  // Trampas activas y A LA VISTA (descubiertas, con ficha o ya disparadas), solo para héroes/aliados.
  // Campo misión 4 (30/11/2026): una trampa OCULTA no corta el alcance ni se anuncia; el héroe puede planear una ruta
  // que la cruce y `mover` la dispara al pisarla (primeraTrampaActiva), deteniéndolo ahí.
  const trampaPorCasilla = new Map();
  if (esHeroeAliado) {
    for (const t of estado?.tablero?.trampas ?? []) {
      const aLaVista = t?.descubierta === true || t?.ficha === true || t?.activada === true;
      if (t && t.pos && t.desactivada !== true && aLaVista) {
        if (!trampaPorCasilla.has(t.pos)) {
          trampaPorCasilla.set(t.pos, t.id);
        }
      }
    }
  }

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

  const visitados = new Map();
  visitados.set(orig, { coste: 0, ruta: [] });

  const cola = [{ pos: orig, coste: 0, ruta: [], cruza: false }];
  const resultado = [];

  while (cola.length > 0) {
    const cur = cola.shift();
    if (cur.coste >= limite) continue;

    for (const dir of ORDEN_DIRECCIONES) {
      const sig = vecina(cur.pos, dir);
      if (!sig) continue;
      if (sig === orig) continue;

      const paso = puedePasar(estado, cur.pos, sig, { figuras: false });
      if (!pasoPermitidoPorEstado(paso, atravesar)) continue;

      const ocup = ocupacionFiguras.get(sig);
      if (ocup && !ocup.atravesable) {
        continue;
      }

      if (visitados.has(sig)) continue;

      const nuevoCoste = cur.coste + 1;
      const nuevaRuta = [...cur.ruta, sig];
      const cruza = cur.cruza || !paso.permitido;
      visitados.set(sig, { coste: nuevoCoste, ruta: nuevaRuta });

      const trampaId = trampaPorCasilla.get(sig);

      // Si no está ocupada por figura compañera (ni es roca), se puede terminar en ella
      if (!ocup && !roca.has(sig)) {
        const item = {
          pos: sig,
          coste: nuevoCoste,
          ruta: nuevaRuta,
        };
        if (trampaId !== undefined) {
          item.trampa = trampaId;
        }
        // 09/12/2026: casilla a la que se llega atravesando pared/roca (la pantalla la muestra aunque esté por descubrir)
        if (cruza) item.atraviesa_pared = true;
        resultado.push(item);
      }

      // Si tiene trampa activa, es terminal (no se sigue expandiendo desde ella)
      if (trampaId !== undefined) {
        continue;
      }

      if (nuevoCoste < limite) {
        cola.push({ pos: sig, coste: nuevoCoste, ruta: nuevaRuta, cruza });
      }
    }
  }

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
