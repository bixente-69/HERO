// geometria/vision.js — lineaDeVision exacta, casillasVisibles, casillasDelSegmento, rayo, puertasVisibles
// Reglas de DISENO §5. Puro; solo importa nucleo/coordenadas.js y geometria/geometria.js.

import {
  parseCasilla,
  nombreCasilla,
  vecina,
} from '../nucleo/coordenadas.js';

import {
  infoGeometria,
  bordesBloqueantes,
} from './geometria.js';

const PRIORIDAD = {
  puerta_cerrada: 1,
  pared: 2,
  casilla_bloqueada: 3,
  mueble_alto: 4,
  figura: 5,
};

/**
 * Precalcula los tramos maximales y los rectángulos de obstáculos para acelerar comprobaciones repetidas.
 */
function precalcularContextoVision(estado, opciones = {}) {
  const bordes = bordesBloqueantes(estado);
  const horizPorY = new Map();
  const vertPorX = new Map();

  for (const b of bordes) {
    if (b.y1 === b.y2) {
      const y = b.y1;
      const xMin = Math.min(b.x1, b.x2);
      const xMax = Math.max(b.x1, b.x2);
      if (!horizPorY.has(y)) horizPorY.set(y, []);
      horizPorY.get(y).push({ x1: xMin, x2: xMax, tipo: b.tipo });
    } else if (b.x1 === b.x2) {
      const x = b.x1;
      const yMin = Math.min(b.y1, b.y2);
      const yMax = Math.max(b.y1, b.y2);
      if (!vertPorX.has(x)) vertPorX.set(x, []);
      vertPorX.get(x).push({ y1: yMin, y2: yMax, tipo: b.tipo });
    }
  }

  const tramosH = [];
  for (const [y, segs] of horizPorY.entries()) {
    segs.sort((a, b) => a.x1 - b.x1);
    let cur = null;
    for (const s of segs) {
      if (!cur) {
        cur = { y, xMin: s.x1, xMax: s.x2, segs: [s] };
      } else if (cur.xMax === s.x1) {
        cur.xMax = s.x2;
        cur.segs.push(s);
      } else {
        tramosH.push(cur);
        cur = { y, xMin: s.x1, xMax: s.x2, segs: [s] };
      }
    }
    if (cur) tramosH.push(cur);
  }

  const tramosV = [];
  for (const [x, segs] of vertPorX.entries()) {
    segs.sort((a, b) => a.y1 - b.y1);
    let cur = null;
    for (const s of segs) {
      if (!cur) {
        cur = { x, yMin: s.y1, yMax: s.y2, segs: [s] };
      } else if (cur.yMax === s.y1) {
        cur.yMax = s.y2;
        cur.segs.push(s);
      } else {
        tramosV.push(cur);
        cur = { x, yMin: s.y1, yMax: s.y2, segs: [s] };
      }
    }
    if (cur) tramosV.push(cur);
  }

  const obstaculos = [];

  // Casillas bloqueadas
  for (const cb of estado?.tablero?.casillas_bloqueadas ?? []) {
    const p = parseCasilla(cb.pos);
    if (!p) continue;
    obstaculos.push({
      tipo: 'casilla_bloqueada',
      c: p.c,
      r: p.r,
      w: cb.w ?? 1,
      h: cb.h ?? 1,
    });
  }

  // Muebles altos
  for (const m of estado?.tablero?.muebles ?? []) {
    const p = parseCasilla(m.pos);
    if (!p) continue;
    const altura = m.altura ?? 'alto';
    if (altura === 'bajo') continue;
    obstaculos.push({
      tipo: 'mueble_alto',
      c: p.c,
      r: p.r,
      w: m.w ?? 1,
      h: m.h ?? 1,
    });
  }

  // Figuras
  if (!opciones.ignorarFiguras) {
    for (const f of estado?.figuras ?? []) {
      if (f.vivo === false || !f.pos) continue;
      if (opciones.ignorarMonstruos && f.bando === 'monstruo') continue;
      const p = parseCasilla(f.pos);
      if (!p) continue;
      obstaculos.push({
        tipo: 'figura',
        c: p.c,
        r: p.r,
        w: f.w ?? 1,
        h: f.h ?? 1,
      });
    }
  }

  // Aristas unitarias bloqueantes (para la diagonal contigua): clave H,x,y (horizontal) o V,x,y (vertical).
  const unitarios = new Set();
  for (const b of bordes) {
    if (b.y1 === b.y2) unitarios.add(`H,${Math.min(b.x1, b.x2)},${b.y1}`);
    else if (b.x1 === b.x2) unitarios.add(`V,${b.x1},${Math.min(b.y1, b.y2)}`);
  }

  return { tramosH, tramosV, obstaculos, unitarios };
}

/** Clave de la arista que separa dos casillas contiguas por un lado (c1,r1)-(c2,r2). */
function claveBordeEntre(c1, r1, c2, r2) {
  if (r1 === r2) return `V,${Math.min(c1, c2)},${r1 - 1}`;
  return `H,${c1 - 1},${Math.min(r1, r2)}`;
}

/**
 * Línea de visión exacta centro a centro con aritmética entera en coordenadas dobladas.
 */
export function lineaDeVision(estado, desde, hacia, opciones = {}, ctx = null) {
  const geom = estado?.datos?.geometria;
  if (!geom) {
    return { visible: false, bloqueado_por: 'pared' };
  }
  const info = infoGeometria(geom);

  const p1 = parseCasilla(desde);
  const p2 = parseCasilla(hacia);
  if (!p1 || !p2 || !info.dentroDelTablero(p1) || !info.dentroDelTablero(p2)) {
    return { visible: false, bloqueado_por: 'pared' };
  }

  if (desde === hacia) {
    return { visible: true, bloqueado_por: 'ninguno' };
  }

  const contexto = ctx ?? precalcularContextoVision(estado, opciones);

  // Coordenadas dobladas de los centros (impares)
  const X1 = 2 * p1.c - 1;
  const Y1 = 2 * p1.r - 1;
  const X2 = 2 * p2.c - 1;
  const Y2 = 2 * p2.r - 1;

  const dX = X2 - X1;
  const dY = Y2 - Y1;

  const candidatos = [];

  // Diagonal CONTIGUA (A8l, 20/11/2026; el usuario corrigió así la decisión 75): se ve solo si alguno de los dos caminos de dos pasos
  // ortogonales (A = misma fila y columna del destino; B = misma columna y fila del destino) no tiene pared ni puerta cerrada.
  // Si los dos están tapados —la esquina de una sala vista desde el pasillo, un tabique recto— no hay visión, ni ataque, ni nada.
  if (Math.abs(p2.c - p1.c) === 1 && Math.abs(p2.r - p1.r) === 1) {
    const hay = (c1, r1, c2, r2) => contexto.unitarios.has(claveBordeEntre(c1, r1, c2, r2));
    const viaA = hay(p1.c, p1.r, p2.c, p1.r) || hay(p2.c, p1.r, p2.c, p2.r);
    const viaB = hay(p1.c, p1.r, p1.c, p2.r) || hay(p1.c, p2.r, p2.c, p2.r);
    if (viaA && viaB) candidatos.push({ num_t: 1, den_t: 2, tipo: 'pared' });
  }

  // Una visual que atraviesa el v�rtice interior de una esquina en L se corta
  // despu�s de la primera diagonal; la diagonal contigua se resuelve aparte por combate.
  if (Math.max(Math.abs(p2.c - p1.c), Math.abs(p2.r - p1.r)) > 1) {
    for (let c = Math.min(p1.c, p2.c); c < Math.max(p1.c, p2.c); c += 1) {
      for (let r = Math.min(p1.r, p2.r); r < Math.max(p1.r, p2.r); r += 1) {
        const vx = 2 * c; const vy = 2 * r;
        if ((vx - X1) * dY !== (vy - Y1) * dX) continue;
        const h = contexto.tramosH.some((t) => t.y === r && vx >= 2 * t.xMin && vx <= 2 * t.xMax);
        const v = contexto.tramosV.some((t) => t.x === c && vy >= 2 * t.yMin && vy <= 2 * t.yMax);
        if (!(h && v)) continue;
        // Decisión del usuario 15/12/2026: con `rozarEsquinas` (hechizos y lo que se descubre del mapa) la línea
        // que solo roza la PUNTA de una esquina por fuera, con todas sus paredes a un mismo lado, sí ve. Si hay
        // pared a los dos lados de la línea (meterse en una sala por su esquina) sigue bloqueada. Los disparos
        // no usan la opción: tras la esquina solo asoma medio cuerpo.
        if (opciones.rozarEsquinas) {
          const brazos = [];
          if (contexto.tramosV.some((t) => t.x === c && t.yMin <= r - 1 && t.yMax >= r)) brazos.push([0, -1]);
          if (contexto.tramosV.some((t) => t.x === c && t.yMin <= r && t.yMax >= r + 1)) brazos.push([0, 1]);
          if (contexto.tramosH.some((t) => t.y === r && t.xMin <= c - 1 && t.xMax >= c)) brazos.push([-1, 0]);
          if (contexto.tramosH.some((t) => t.y === r && t.xMin <= c && t.xMax >= c + 1)) brazos.push([1, 0]);
          const lados = new Set(brazos.map(([ax, ay]) => Math.sign(dX * ay - dY * ax)).filter((s) => s !== 0));
          if (lados.size < 2) continue;
        }
        candidatos.push({ num_t: Math.abs(vx - X1), den_t: Math.abs(dX), tipo: 'pared' });
      }
    }
  }

  // 1. Tramos horizontales (Y_t par)
  for (const tramo of contexto.tramosH) {
    const Y_t = 2 * tramo.y;
    if ((Y1 < Y_t && Y_t < Y2) || (Y2 < Y_t && Y_t < Y1)) {
      let num_t = Y_t - Y1;
      let den_t = dY;
      if (den_t < 0) {
        num_t = -num_t;
        den_t = -den_t;
      }

      let num_X = X1 * dY + (Y_t - Y1) * dX;
      let den_X = dY;
      if (den_X < 0) {
        num_X = -num_X;
        den_X = -den_X;
      }

      // El segmento corta el tramo si no es uno de sus dos extremos (desigualdades estrictas)
      if (num_X > 2 * tramo.xMin * den_X && num_X < 2 * tramo.xMax * den_X) {
        let tipo = 'pared';
        for (const s of tramo.segs) {
          if (num_X >= 2 * s.x1 * den_X && num_X <= 2 * s.x2 * den_X) {
            if (s.tipo === 'puerta_cerrada') {
              tipo = 'puerta_cerrada';
              break;
            }
          }
        }
        candidatos.push({ num_t, den_t, tipo });
      }
    }
  }

  // 2. Tramos verticales (X_t par)
  for (const tramo of contexto.tramosV) {
    const X_t = 2 * tramo.x;
    if ((X1 < X_t && X_t < X2) || (X2 < X_t && X_t < X1)) {
      let num_t = X_t - X1;
      let den_t = dX;
      if (den_t < 0) {
        num_t = -num_t;
        den_t = -den_t;
      }

      let num_Y = Y1 * dX + (X_t - X1) * dY;
      let den_Y = dX;
      if (den_Y < 0) {
        num_Y = -num_Y;
        den_Y = -den_Y;
      }

      if (num_Y > 2 * tramo.yMin * den_Y && num_Y < 2 * tramo.yMax * den_Y) {
        let tipo = 'pared';
        for (const s of tramo.segs) {
          if (num_Y >= 2 * s.y1 * den_Y && num_Y <= 2 * s.y2 * den_Y) {
            if (s.tipo === 'puerta_cerrada') {
              tipo = 'puerta_cerrada';
              break;
            }
          }
        }
        candidatos.push({ num_t, den_t, tipo });
      }
    }
  }

  // 3. Obstáculos de casilla (interior abierto)
  for (const obs of contexto.obstaculos) {
    // Si contiene la casilla origen o destino, no cuenta
    if (p1.c >= obs.c && p1.c < obs.c + obs.w && p1.r >= obs.r && p1.r < obs.r + obs.h) continue;
    if (p2.c >= obs.c && p2.c < obs.c + obs.w && p2.r >= obs.r && p2.r < obs.r + obs.h) continue;

    const X_min = 2 * (obs.c - 1);
    const X_max = 2 * (obs.c - 1 + obs.w);
    const Y_min = 2 * (obs.r - 1);
    const Y_max = 2 * (obs.r - 1 + obs.h);

    let enterX = null;
    let exitX = null;
    if (dX === 0) {
      if (X1 <= X_min || X1 >= X_max) continue;
    } else if (dX > 0) {
      enterX = { num: X_min - X1, den: dX };
      exitX = { num: X_max - X1, den: dX };
    } else {
      enterX = { num: X1 - X_max, den: -dX };
      exitX = { num: X1 - X_min, den: -dX };
    }

    let enterY = null;
    let exitY = null;
    if (dY === 0) {
      if (Y1 <= Y_min || Y1 >= Y_max) continue;
    } else if (dY > 0) {
      enterY = { num: Y_min - Y1, den: dY };
      exitY = { num: Y_max - Y1, den: dY };
    } else {
      enterY = { num: Y1 - Y_max, den: -dY };
      exitY = { num: Y1 - Y_min, den: -dY };
    }

    let tIn = null;
    if (!enterX) tIn = enterY;
    else if (!enterY) tIn = enterX;
    else {
      tIn = enterX.num * enterY.den >= enterY.num * enterX.den ? enterX : enterY;
    }

    let tOut = null;
    if (!exitX) tOut = exitY;
    else if (!exitY) tOut = exitX;
    else {
      tOut = exitX.num * exitY.den <= exitY.num * exitX.den ? exitX : exitY;
    }

    // Intersección con el interior abierto: max(0, tIn) < min(1, tOut)
    if (tIn && tOut && tIn.num * tOut.den >= tOut.num * tIn.den) continue;
    if (tIn && tIn.num >= tIn.den) continue;
    if (tOut && tOut.num <= 0) continue;

    let num_t = tIn ? tIn.num : 0;
    let den_t = tIn ? tIn.den : 1;
    if (num_t < 0) {
      num_t = 0;
      den_t = 1;
    }

    candidatos.push({ num_t, den_t, tipo: obs.tipo });
  }

  // Elegir primer obstáculo (menor t, desempate por prioridad)
  let primero = null;
  for (const c of candidatos) {
    if (!primero) {
      primero = c;
    } else {
      const v1 = c.num_t * primero.den_t;
      const v2 = primero.num_t * c.den_t;
      if (v1 < v2) {
        primero = c;
      } else if (v1 === v2) {
        if (PRIORIDAD[c.tipo] < PRIORIDAD[primero.tipo]) {
          primero = c;
        }
      }
    }
  }

  if (!primero) {
    return { visible: true, bloqueado_por: 'ninguno' };
  }
  return { visible: false, bloqueado_por: primero.tipo };
}

/**
 * Devuelve un array de casillas visibles desde `desde` ordenado por columna y luego fila.
 */
export function casillasVisibles(estado, desde, opciones = {}) {
  const geom = estado?.datos?.geometria;
  if (!geom) return [];
  const info = infoGeometria(geom);
  const pd = parseCasilla(desde);
  if (!pd || !info.dentroDelTablero(pd)) return [];

  const ctx = precalcularContextoVision(estado, opciones);
  const visibles = [];

  for (let c = 1; c <= info.cols; c++) {
    for (let r = 1; r <= info.rows; r++) {
      const pos = nombreCasilla(c, r);
      if (pos === desde) continue;
      const res = lineaDeVision(estado, desde, pos, opciones, ctx);
      if (res.visible) {
        visibles.push(pos);
      }
    }
  }

  return visibles;
}

/**
 * Casillas cuyo interior abierto atraviesa el segmento centro-centro (incluye desde y hacia),
 * ordenadas por t de entrada.
 */
export function casillasDelSegmento(desde, hacia) {
  const p1 = parseCasilla(desde);
  const p2 = parseCasilla(hacia);
  if (!p1 || !p2) return [];
  if (desde === hacia) return [desde];

  const X1 = 2 * p1.c - 1;
  const Y1 = 2 * p1.r - 1;
  const X2 = 2 * p2.c - 1;
  const Y2 = 2 * p2.r - 1;

  const dX = X2 - X1;
  const dY = Y2 - Y1;

  const minC = Math.min(p1.c, p2.c);
  const maxC = Math.max(p1.c, p2.c);
  const minR = Math.min(p1.r, p2.r);
  const maxR = Math.max(p1.r, p2.r);

  const atravesadas = [];

  for (let c = minC; c <= maxC; c++) {
    for (let r = minR; r <= maxR; r++) {
      const pos = nombreCasilla(c, r);
      if (pos === desde) {
        atravesadas.push({ pos, num_t: 0, den_t: 1 });
        continue;
      }

      const X_min = 2 * (c - 1);
      const X_max = 2 * c;
      const Y_min = 2 * (r - 1);
      const Y_max = 2 * r;

      let enterX = null;
      let exitX = null;
      if (dX === 0) {
        if (X1 <= X_min || X1 >= X_max) continue;
      } else if (dX > 0) {
        enterX = { num: X_min - X1, den: dX };
        exitX = { num: X_max - X1, den: dX };
      } else {
        enterX = { num: X1 - X_max, den: -dX };
        exitX = { num: X1 - X_min, den: -dX };
      }

      let enterY = null;
      let exitY = null;
      if (dY === 0) {
        if (Y1 <= Y_min || Y1 >= Y_max) continue;
      } else if (dY > 0) {
        enterY = { num: Y_min - Y1, den: dY };
        exitY = { num: Y_max - Y1, den: dY };
      } else {
        enterY = { num: Y1 - Y_max, den: -dY };
        exitY = { num: Y1 - Y_min, den: -dY };
      }

      let tIn = null;
      if (!enterX) tIn = enterY;
      else if (!enterY) tIn = enterX;
      else {
        tIn = enterX.num * enterY.den >= enterY.num * enterX.den ? enterX : enterY;
      }

      let tOut = null;
      if (!exitX) tOut = exitY;
      else if (!exitY) tOut = exitX;
      else {
        tOut = exitX.num * exitY.den <= exitY.num * exitX.den ? exitX : exitY;
      }

      if (tIn && tOut && tIn.num * tOut.den >= tOut.num * tIn.den) continue;
      if (tIn && tIn.num >= tIn.den) continue;
      if (tOut && tOut.num <= 0) continue;

      let num_t = tIn ? tIn.num : 0;
      let den_t = tIn ? tIn.den : 1;
      if (num_t < 0) {
        num_t = 0;
        den_t = 1;
      }

      atravesadas.push({ pos, num_t, den_t });
    }
  }

  atravesadas.sort((a, b) => a.num_t * b.den_t - b.num_t * a.den_t);
  return atravesadas.map(x => x.pos);
}

/**
 * Casillas de la fila/columna desde `desde` (sin ella) hasta el borde del tablero, en orden de lejanía.
 */
export function rayo(estado, desde, direccion) {
  const geom = estado?.datos?.geometria;
  if (!geom) return [];
  const info = infoGeometria(geom);
  if (!info.dentroDelTablero(desde)) return [];

  const res = [];
  let cur = vecina(desde, direccion);
  while (cur && info.dentroDelTablero(cur)) {
    res.push(cur);
    cur = vecina(cur, direccion);
  }
  return res;
}

/**
 * IDs de puertas visibles según DISENO §5.
 */
export function puertasVisibles(estado, desde, opciones = {}) {
  const puertas = estado?.tablero?.puertas ?? [];
  const pd = parseCasilla(desde);
  if (!pd) return [];
  const res = [];

  for (const p of puertas) {
    if (p.estado === 'secreta') continue;
    const a = p.pos;
    const b = vecina(p.pos, p.borde);
    const pa = parseCasilla(a);
    if (!pa) continue;

    let ladoCercano = a;
    if (b) {
      const pb = parseCasilla(b);
      if (pb) {
        const distA = (pa.c - pd.c) ** 2 + (pa.r - pd.r) ** 2;
        const distB = (pb.c - pd.c) ** 2 + (pb.r - pd.r) ** 2;
        if (distB < distA) {
          ladoCercano = b;
        } else {
          ladoCercano = a;
        }
      }
    }

    if (ladoCercano === desde) {
      res.push(p.id);
    } else {
      const los = lineaDeVision(estado, desde, ladoCercano, opciones);
      if (los.visible) {
        res.push(p.id);
      }
    }
  }

  return res;
}
