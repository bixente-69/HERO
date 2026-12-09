// geometria/geometria.js — paredes, bordes, salas, paso, ocupaciones y BFS de alcance
// Reglas de DISENO §5. Puro; solo importa nucleo/coordenadas.js.

import {
  parseCasilla,
  nombreCasilla,
  casillasDePieza,
  vecina,
  DIRECCIONES,
  ORDEN_DIRECCIONES,
  compararCasillas,
} from '../nucleo/coordenadas.js';

const INFO_CACHE = new WeakMap();

/**
 * Calcula y cachea la información estática de una geometría (dimensiones, paredes, salas, pasillos).
 */
export function infoGeometria(geom) {
  if (!geom || typeof geom !== 'object') {
    throw new TypeError('geom debe ser un objeto');
  }
  let info = INFO_CACHE.get(geom);
  if (!info) {
    info = calcularInfoGeometria(geom);
    INFO_CACHE.set(geom, info);
  }
  return info;
}

function calcularInfoGeometria(geom) {
  const cols = geom.cols ?? geom.width ?? geom.cell_type?.[0]?.length ?? 26;
  const rows = geom.rows ?? geom.height ?? geom.cell_type?.length ?? 19;

  const hw = new Set();
  for (const [c, r] of geom.hwalls ?? []) {
    hw.add(c * 1000 + r);
  }

  const vw = new Set();
  for (const [c, r] of geom.vwalls ?? []) {
    vw.add(c * 1000 + r);
  }

  function dentroDelTablero(casilla) {
    const p = typeof casilla === 'string' ? parseCasilla(casilla) : casilla;
    if (!p) return false;
    return p.c >= 1 && p.c <= cols && p.r >= 1 && p.r <= rows;
  }

  function esPasillo(casilla) {
    const p = typeof casilla === 'string' ? parseCasilla(casilla) : casilla;
    if (!p || !dentroDelTablero(p)) return false;
    if (!geom.cell_type) return false;
    return geom.cell_type[p.r - 1]?.[p.c - 1] === 'C';
  }

  function hayParedCoords(c1, r1, c2, r2) {
    const dc = c2 - c1;
    const dr = r2 - r1;
    if (Math.abs(dc) + Math.abs(dr) !== 1) return false;

    const cMin = Math.min(c1, c2);
    const cMax = Math.max(c1, c2);
    const rMin = Math.min(r1, r2);
    const rMax = Math.max(r1, r2);

    if (c1 === c2) {
      // Borde horizontal
      if (rMin === 0 || rMax === 1) return true;
      if (rMax === rows + 1 || rMin === rows) return true;
      return hw.has(c1 * 1000 + rMax);
    } else {
      // Borde vertical
      if (cMin === 0 || cMax === 1) return true;
      if (cMax === cols + 1 || cMin === cols) return true;
      return vw.has(cMax * 1000 + r1);
    }
  }

  // Agrupar casillas 'R' en componentes conexos ortogonales sin pared
  const salaPorCasilla = new Map();
  const casillasPorSala = new Map();
  for (const room of geom.rooms ?? []) {
    casillasPorSala.set(room.id, []);
  }

  if (geom.cell_type) {
    const visitado = new Uint8Array((cols + 1) * (rows + 1));
    for (let r = 1; r <= rows; r++) {
      for (let c = 1; c <= cols; c++) {
        if (geom.cell_type[r - 1]?.[c - 1] === 'R' && !visitado[r * (cols + 1) + c]) {
          const comp = [];
          const q = [{ c, r }];
          visitado[r * (cols + 1) + c] = 1;

          while (q.length > 0) {
            const cur = q.shift();
            comp.push(cur);

            for (const d of ORDEN_DIRECCIONES) {
              const [dc, dr] = DIRECCIONES[d];
              const nc = cur.c + dc;
              const nr = cur.r + dr;
              if (nc >= 1 && nc <= cols && nr >= 1 && nr <= rows) {
                if (geom.cell_type[nr - 1]?.[nc - 1] === 'R' && !visitado[nr * (cols + 1) + nc]) {
                  if (!hayParedCoords(cur.c, cur.r, nc, nr)) {
                    visitado[nr * (cols + 1) + nc] = 1;
                    q.push({ c: nc, r: nr });
                  }
                }
              }
            }
          }

          // Identificar sala según el rectángulo de rooms que contiene más casillas del componente
          let mejorSala = null;
          let maxCount = -1;
          for (const room of geom.rooms ?? []) {
            const c1 = room.c1 ?? room.x1;
            const r1 = room.r1 ?? room.y1;
            const c2 = room.c2 ?? room.x2;
            const r2 = room.r2 ?? room.y2;
            let count = 0;
            for (const cell of comp) {
              if (cell.c >= c1 && cell.c <= c2 && cell.r >= r1 && cell.r <= r2) {
                count++;
              }
            }
            if (count > maxCount) {
              maxCount = count;
              mejorSala = room.id;
            }
          }

          if (mejorSala) {
            for (const cell of comp) {
              const name = nombreCasilla(cell.c, cell.r);
              salaPorCasilla.set(name, mejorSala);
              if (!casillasPorSala.has(mejorSala)) {
                casillasPorSala.set(mejorSala, []);
              }
              casillasPorSala.get(mejorSala).push(name);
            }
          }
        }
      }
    }
  }

  // Ordenar cada sala por columna y luego fila
  for (const list of casillasPorSala.values()) {
    list.sort(compararCasillas);
  }

  function salaDeCasilla(casilla) {
    const p = typeof casilla === 'string' ? parseCasilla(casilla) : casilla;
    if (!p || !dentroDelTablero(p)) return null;
    const name = typeof casilla === 'string' ? casilla : nombreCasilla(p.c, p.r);
    return salaPorCasilla.get(name) ?? null;
  }

  function casillasDeSalaFn(idSala) {
    const list = casillasPorSala.get(idSala);
    return list ? [...list] : [];
  }

  const listaDeCasillasDeSala = {};
  for (const [id, list] of casillasPorSala.entries()) {
    listaDeCasillasDeSala[id] = [...list];
  }

  return {
    cols,
    rows,
    hw,
    vw,
    dentroDelTablero,
    esPasillo,
    salaDeCasilla,
    casillasDeSala: casillasDeSalaFn,
    listaDeCasillasDeSala,
    hayParedCoords,
  };
}

/** Devuelve el id de sala o null (si es pasillo o fuera del tablero). */
export function salaDe(geom, casilla) {
  return infoGeometria(geom).salaDeCasilla(casilla);
}

/** Devuelve el array de casillas de una sala ordenado por columna y luego fila. */
export function casillasDeSala(geom, idSala) {
  return infoGeometria(geom).casillasDeSala(idSala);
}

/** Devuelve {a, b} casillas que une la puerta (b es null si sale del tablero o no hay borde). */
export function bordePuerta(puerta) {
  if (!puerta || !puerta.pos) return { a: null, b: null };
  const a = puerta.pos;
  if (!puerta.borde) return { a, b: null };
  const b = vecina(a, puerta.borde);
  return { a, b: b ?? null };
}

/** Devuelve la casilla del otro lado de la puerta respecto a `casilla`, o null. */
export function ladoOpuesto(puerta, casilla) {
  const { a, b } = bordePuerta(puerta);
  if (casilla === a) return b;
  if (casilla === b) return a;
  return null;
}

/** True si hay pared en el borde compartido entre a y b (contiguas), incluidas paredes exteriores. */
export function hayParedEntre(geom, a, b) {
  const pa = typeof a === 'string' ? parseCasilla(a) : a;
  const pb = typeof b === 'string' ? parseCasilla(b) : b;
  if (!pa || !pb) return false;
  return infoGeometria(geom).hayParedCoords(pa.c, pa.r, pb.c, pb.r);
}

/**
 * Lista de {x1, y1, x2, y2, tipo: 'pared'|'puerta_cerrada'} con todos los segmentos unitarios bloqueantes.
 */
export function bordesBloqueantes(estado) {
  const geom = estado?.datos?.geometria;
  if (!geom) return [];
  const info = infoGeometria(geom);
  const cols = info.cols;
  const rows = info.rows;

  const segmentMap = new Map();

  function addHoriz(c, r) {
    const x1 = c - 1;
    const y1 = r - 1;
    const x2 = c;
    const y2 = r - 1;
    const key = `H,${x1},${y1}`;
    segmentMap.set(key, { x1, y1, x2, y2, tipo: 'pared' });
  }

  function addVert(c, r) {
    const x1 = c - 1;
    const y1 = r - 1;
    const x2 = c - 1;
    const y2 = r;
    const key = `V,${x1},${y1}`;
    segmentMap.set(key, { x1, y1, x2, y2, tipo: 'pared' });
  }

  for (const [c, r] of geom.hwalls ?? []) {
    addHoriz(c, r);
  }
  for (const [c, r] of geom.vwalls ?? []) {
    addVert(c, r);
  }

  // Paredes exteriores del tablero
  for (let c = 1; c <= cols; c++) {
    addHoriz(c, 1);
    addHoriz(c, rows + 1);
  }
  for (let r = 1; r <= rows; r++) {
    addVert(1, r);
    addVert(cols + 1, r);
  }

  // Puertas
  for (const p of estado?.tablero?.puertas ?? []) {
    if (!p.pos || !p.borde) continue;
    const pos = parseCasilla(p.pos);
    if (!pos) continue;

    let key = null;
    if (p.borde === 'N') key = `H,${pos.c - 1},${pos.r - 1}`;
    else if (p.borde === 'S') key = `H,${pos.c - 1},${pos.r}`;
    else if (p.borde === 'W') key = `V,${pos.c - 1},${pos.r - 1}`;
    else if (p.borde === 'E') key = `V,${pos.c},${pos.r - 1}`;

    if (key && segmentMap.has(key)) {
      if (p.estado === 'abierta') {
        segmentMap.delete(key);
      } else {
        segmentMap.get(key).tipo = 'puerta_cerrada';
      }
    }
  }

  return Array.from(segmentMap.values());
}

/**
 * Devuelve un Set con las casillas ocupadas según los tipos especificados.
 */
export function casillasOcupadas(estado, { tipos = ['muebles', 'casillas_bloqueadas', 'figuras'] } = {}) {
  const ocupadas = new Set();
  const tSet = new Set(tipos);

  if (tSet.has('muebles')) {
    for (const m of estado?.tablero?.muebles ?? []) {
      for (const cas of casillasDePieza(m)) ocupadas.add(cas);
    }
  }

  if (tSet.has('casillas_bloqueadas')) {
    for (const cb of estado?.tablero?.casillas_bloqueadas ?? []) {
      for (const cas of casillasDePieza(cb)) ocupadas.add(cas);
    }
  }

  if (tSet.has('figuras')) {
    for (const f of estado?.figuras ?? []) {
      if (f.vivo !== false && f.pos) {
        for (const cas of casillasDePieza(f)) ocupadas.add(cas);
      }
    }
  }

  return ocupadas;
}

/**
 * Comprueba si una figura puede pasar de `desde` a `hacia` contiguas.
 * Orden de comprobaciones: fuera_del_tablero, no_adyacente, borde, casilla_bloqueada, mueble, figura.
 */
export function puedePasar(estado, desde, hacia, opciones = {}) {
  const geom = estado?.datos?.geometria;
  const info = geom ? infoGeometria(geom) : null;

  // 1. fuera_del_tablero
  const ph = parseCasilla(hacia);
  if (!ph || (info && !info.dentroDelTablero(ph))) {
    return { permitido: false, motivo: 'fuera_del_tablero' };
  }

  // 2. no_adyacente
  const pd = parseCasilla(desde);
  if (!pd || Math.abs(ph.c - pd.c) + Math.abs(ph.r - pd.r) !== 1) {
    return { permitido: false, motivo: 'no_adyacente' };
  }

  // 3. borde
  let puertaEnBorde = null;
  for (const p of estado?.tablero?.puertas ?? []) {
    const { a, b } = bordePuerta(p);
    if ((a === desde && b === hacia) || (a === hacia && b === desde)) {
      puertaEnBorde = p;
      break;
    }
  }

  if (puertaEnBorde) {
    if (puertaEnBorde.estado !== 'abierta') {
      return { permitido: false, motivo: 'puerta_cerrada' };
    }
  } else if (geom && hayParedEntre(geom, desde, hacia)) {
    return { permitido: false, motivo: 'pared' };
  }

  // 4. casilla_bloqueada
  for (const cb of estado?.tablero?.casillas_bloqueadas ?? []) {
    if (casillasDePieza(cb).includes(hacia)) {
      return { permitido: false, motivo: 'casilla_bloqueada' };
    }
  }

  // 5. mueble
  for (const m of estado?.tablero?.muebles ?? []) {
    if (casillasDePieza(m).includes(hacia)) {
      return { permitido: false, motivo: 'mueble' };
    }
  }

  // 6. figura
  if (opciones.figuras === true) {
    for (const f of estado?.figuras ?? []) {
      if (opciones.figura && f.id === opciones.figura) continue;
      if (f.vivo === false || !f.pos) continue;
      if (casillasDePieza(f).includes(hacia)) {
        return { permitido: false, motivo: 'figura' };
      }
    }
  }

  return { permitido: true };
}

