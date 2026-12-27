// geometria/area_visible.js — fracción de área visible entre casillas (rejilla 12x12 en enteros x24).

import { parseCasilla } from '../nucleo/coordenadas.js';
import { bordesBloqueantes } from './geometria.js';

export const MUESTRAS_POR_LADO = 12;

function orientacion(ax, ay, bx, by, cx, cy) {
  return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
}

// Segmentos cerrados: incluye tocar extremos y solapamiento colineal.
function segmentoTocaSegmento(ax, ay, bx, by, cx1, cy1, cx2, cy2) {
  if (
    Math.max(ax, bx) < Math.min(cx1, cx2) || Math.min(ax, bx) > Math.max(cx1, cx2) ||
    Math.max(ay, by) < Math.min(cy1, cy2) || Math.min(ay, by) > Math.max(cy1, cy2)
  ) return false;
  const o1 = orientacion(ax, ay, bx, by, cx1, cy1);
  const o2 = orientacion(ax, ay, bx, by, cx2, cy2);
  if ((o1 > 0 && o2 > 0) || (o1 < 0 && o2 < 0)) return false;
  const o3 = orientacion(cx1, cy1, cx2, cy2, ax, ay);
  const o4 = orientacion(cx1, cy1, cx2, cy2, bx, by);
  return !((o3 > 0 && o4 > 0) || (o3 < 0 && o4 < 0));
}

function rangoEje(a, b, min, max) {
  const d = b - a;
  return d > 0 ? [min - a, max - a, d] : [a - max, a - min, -d];
}

// Intersección con el interior abierto del rectángulo (rozar borde o vértice no tapa).
function segmentoCruzaInteriorRect(ax, ay, bx, by, rx1, ry1, rx2, ry2) {
  if (ax === bx) {
    if (ax <= rx1 || ax >= rx2) return false;
    const [ny0, ny1, ady] = rangoEje(ay, by, ry1, ry2);
    return ny0 < ady && ny1 > 0;
  }
  if (ay === by) {
    if (ay <= ry1 || ay >= ry2) return false;
    const [nx0, nx1, adx] = rangoEje(ax, bx, rx1, rx2);
    return nx0 < adx && nx1 > 0;
  }
  const [nx0, nx1, adx] = rangoEje(ax, bx, rx1, rx2);
  if (nx0 >= adx || nx1 <= 0) return false;
  const [ny0, ny1, ady] = rangoEje(ay, by, ry1, ry2);
  if (ny0 >= ady || ny1 <= 0) return false;
  return nx0 * ady < ny1 * adx && ny0 * adx < nx1 * ady;
}

function contieneCasilla(c, r, w, h, p) {
  return p.c >= c && p.c < c + w && p.r >= r && p.r < r + h;
}

/** Fracción del área de `hacia` visible desde el centro de `desde` (entre 0 y 1). */
export function fraccionVisible(estado, desde, hacia) {
  if (!estado?.datos?.geometria) return 0;
  const pd = parseCasilla(desde);
  const ph = parseCasilla(hacia);
  if (!pd || !ph) return 0;
  if (pd.c === ph.c && pd.r === ph.r) return 1;

  // Caja de ambas casillas en unidades x24 (contornos incluidos).
  const minX = 24 * (Math.min(pd.c, ph.c) - 1);
  const maxX = 24 * Math.max(pd.c, ph.c);
  const minY = 24 * (Math.min(pd.r, ph.r) - 1);
  const maxY = 24 * Math.max(pd.r, ph.r);

  const bordes = [];
  for (const b of bordesBloqueantes(estado)) {
    const x1 = 24 * b.x1;
    const y1 = 24 * b.y1;
    const x2 = 24 * b.x2;
    const y2 = 24 * b.y2;
    if (
      Math.max(x1, x2) >= minX && Math.min(x1, x2) <= maxX &&
      Math.max(y1, y2) >= minY && Math.min(y1, y2) <= maxY
    ) {
      bordes.push([x1, y1, x2, y2]);
    }
  }

  const rects = [];
  const agregarRects = (lista, ignorarBajos) => {
    for (const item of lista ?? []) {
      if (ignorarBajos && item?.altura === 'bajo') continue;
      const p = parseCasilla(item?.pos);
      const w = item?.w ?? 1;
      const h = item?.h ?? 1;
      if (!p || w <= 0 || h <= 0) continue;
      if (contieneCasilla(p.c, p.r, w, h, pd) || contieneCasilla(p.c, p.r, w, h, ph)) continue;
      const x1 = 24 * (p.c - 1);
      const y1 = 24 * (p.r - 1);
      const x2 = 24 * (p.c + w - 1);
      const y2 = 24 * (p.r + h - 1);
      if (x2 >= minX && x1 <= maxX && y2 >= minY && y1 <= maxY) rects.push([x1, y1, x2, y2]);
    }
  };
  agregarRects(estado.tablero?.casillas_bloqueadas, false);
  agregarRects(estado.tablero?.muebles, true);

  if (bordes.length === 0 && rects.length === 0) return 1;

  const ax = 24 * pd.c - 12;
  const ay = 24 * pd.r - 12;
  const baseX = 24 * (ph.c - 1);
  const baseY = 24 * (ph.r - 1);
  let visibles = 0;

  for (let i = 0; i < MUESTRAS_POR_LADO; i++) {
    const bx = baseX + 2 * i + 1;
    for (let j = 0; j < MUESTRAS_POR_LADO; j++) {
      const by = baseY + 2 * j + 1;
      let tapado = false;
      for (const [x1, y1, x2, y2] of bordes) {
        if (segmentoTocaSegmento(ax, ay, bx, by, x1, y1, x2, y2)) { tapado = true; break; }
      }
      if (!tapado) {
        for (const [x1, y1, x2, y2] of rects) {
          if (segmentoCruzaInteriorRect(ax, ay, bx, by, x1, y1, x2, y2)) { tapado = true; break; }
        }
      }
      if (!tapado) visibles++;
    }
  }

  return visibles / (MUESTRAS_POR_LADO * MUESTRAS_POR_LADO);
}
