// portales.js — monstruos que cruzan los portales de la misión (26/12/2026, los espectros del Templo de la Luna).
// `mision.portales` = [{ refs, entre: [a, b] }]: desde que un héroe cruza, esos monstruos pueden pasar de un espejo al otro.
import { casillasAlcanzables } from '../geometria/movimiento.js';
import { casillasLibresCercanas } from './casillas_libres.js';
import { elegirObjetivo } from './zargon_ia.js';
import { ejecutarRuta } from '../acciones/mover.js';
import { puedePasar } from '../geometria/geometria.js';
import { ORDEN_DIRECCIONES, vecina } from './coordenadas.js';

/** Pasos (sin contar figuras) desde `origen` a todas las casillas a las que se puede ir andando. */
function pasosDesde(estado, origen) {
  const pasos = { [origen]: 0 };
  const cola = [origen];
  for (let i = 0; i < cola.length; i++) {
    for (const d of ORDEN_DIRECCIONES) {
      const c = vecina(cola[i], d);
      if (!c || pasos[c] !== undefined || !puedePasar(estado, cola[i], c, { figuras: false }).permitido) continue;
      pasos[c] = pasos[cola[i]] + 1;
      cola.push(c);
    }
  }
  return pasos;
}

/**
 * Si el monstruo no tiene camino andando hasta ningún héroe y hay un espejo a su alcance, va hacia él y, si llega, lo cruza.
 * Devuelve las casillas de movimiento que le quedan al otro lado, o null si no ha cruzado (`movido` = se ha acercado).
 */
export function irAlPortal(ctx, monstruo, movimiento) {
  const estado = ctx.estado;
  const portal = (estado.mision?.portales ?? []).find((p) => (p.refs ?? []).includes(monstruo.ref));
  if (!portal || movimiento <= 0 || elegirObjetivo(estado, monstruo.id).motivo !== 'sin_camino') return null;
  const [cerca] = portal.entre
    .map((c, i) => ({ entrada: c, salida: portal.entre[1 - i], pasos: pasosDesde(estado, c) }))
    .filter((x) => x.pasos[monstruo.pos] !== undefined);
  if (!cerca) return null;
  // Al otro lado tiene que haber alguien a quien llegar.
  const libre = casillasLibresCercanas(estado, cerca.salida)[0];
  if (!libre) return null;
  const alli = { ...estado, figuras: estado.figuras.map((f) => (f.id === monstruo.id ? { ...f, pos: libre } : f)) };
  if (elegirObjetivo(alli, monstruo.id).motivo) return null;

  let gastadas = 0;
  if (monstruo.pos !== cerca.entrada) {
    const candidatas = casillasAlcanzables(estado, monstruo.id, { limite: movimiento }).casillas
      .filter((c) => cerca.pasos[c.pos] !== undefined && cerca.pasos[c.pos] < cerca.pasos[monstruo.pos])
      .sort((a, b) => cerca.pasos[a.pos] - cerca.pasos[b.pos] || a.coste - b.coste || a.pos.localeCompare(b.pos));
    if (candidatas.length === 0) return null;
    ejecutarRuta(ctx, monstruo, [...candidatas[0].ruta]);
    gastadas = candidatas[0].ruta.length;
    if (monstruo.vivo === false || monstruo.pos !== cerca.entrada) return { cruza: false, restante: 0 };
  }
  const desde = monstruo.pos;
  monstruo.pos = libre;
  ctx.emitir({ tipo: 'figura_reubicada', figura: monstruo.id, desde, hasta: libre, motivo: 'otro' });
  return { cruza: true, restante: Math.max(0, movimiento - gastadas) };
}
