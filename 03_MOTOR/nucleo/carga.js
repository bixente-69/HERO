/**
 * 03_MOTOR/nucleo/carga.js — piezas que la misión manda transportar (campo misión 4, 01/12/2026: los tres arcones del
 * Príncipe Magnus). Todo lo decide el objetivo de la misión (`objetivo.transporte`), nada está cableado:
 *   transporte = { pieza: 'cofre', cantidad: 3, destino: 'escalera', dados_movimiento: 1, gasta_accion: true }
 * - La pieza es un mueble del tablero con `ref === pieza`. Un héroe junto a ella (o en su casilla) la coge: el mueble sale
 *   del tablero y queda en `figura.carga = { id, ref }`. Solo se lleva una a la vez.
 * - Mientras la lleva tira `dados_movimiento` dados de movimiento (como máximo).
 * - Soltarla la deja en una casilla contigua libre; si el portador muere, se queda en su casilla.
 * - Al llegar a la escalera con ella se entrega: cuenta para el objetivo (`objetivo.entregadas`) y desaparece.
 * Los arcones no dan oro ni cuentan como tesoro: no pasan por hallazgos ni por la bolsa del héroe.
 */
import { casillasDePieza, parseCasilla, vecina } from './coordenadas.js';
import { enDestinoDeSalida } from './escalera.js';
import { hayParedEntre, casillasOcupadas, infoGeometria, salaDe } from '../geometria/geometria.js';

const DIRECCIONES = ['N', 'E', 'S', 'W'];

function objetivos(estado) {
  const mision = estado?.mision;
  return [mision?.objetivo, ...(mision?.secundarios ?? [])].filter(Boolean);
}

/** El objetivo que manda transportar piezas (el primero que lo diga), o null. */
export function objetivoDeTransporte(estado) {
  return objetivos(estado).find((o) => o?.transporte && typeof o.transporte === 'object' && o.transporte.pieza) ?? null;
}

export function transporteDe(estado) {
  return objetivoDeTransporte(estado)?.transporte ?? null;
}

/** Nombre para los textos («el arcón»), del propio transporte de la misión. */
export function nombreDePieza(estado) {
  return transporteDe(estado)?.nombre || 'la pieza';
}

/** Piezas transportables que siguen en el tablero (muebles con la ref del transporte). */
export function piezasEnTablero(estado) {
  const t = transporteDe(estado);
  if (!t) return [];
  return (estado?.tablero?.muebles ?? []).filter((m) => m?.ref === t.pieza);
}

/** Casillas contiguas (sin pared ni puerta cerrada entre ellas) más la propia. */
function alcanceDeMano(estado, pos) {
  const geom = estado?.datos?.geometria;
  const res = [pos];
  for (const d of DIRECCIONES) {
    const v = vecina(pos, d);
    if (!v) continue;
    if (geom && hayParedEntre(geom, pos, v)) continue;
    res.push(v);
  }
  return res;
}

/** Piezas que `figura` puede coger ahora mismo (contiguas o en su casilla). */
export function piezasAlAlcance(estado, figura) {
  if (!figura?.pos || figura.vivo === false || figura.carga) return [];
  const cerca = new Set(alcanceDeMano(estado, figura.pos));
  return piezasEnTablero(estado).filter((m) => casillasDePieza(m).some((c) => cerca.has(c)));
}

/**
 * Pieza que coge `figura` al «Buscar tesoro» (decisión del usuario 01/12/2026: sin botón aparte): una de su misma sala o,
 * si quedó en un pasillo (portador muerto), una contigua. null si no lleva las manos libres o no hay ninguna.
 */
export function piezaParaCoger(estado, figura) {
  if (!figura?.pos || figura.vivo === false || figura.carga) return null;
  const piezas = piezasEnTablero(estado);
  if (piezas.length === 0) return null;
  const geom = estado?.datos?.geometria;
  const sala = geom ? salaDe(geom, figura.pos) : null;
  if (sala !== null) {
    const enSala = piezas.find((m) => casillasDePieza(m).some((c) => salaDe(geom, c) === sala));
    if (enSala) return enSala;
  }
  return piezasAlAlcance(estado, figura)[0] ?? null;
}

/** El héroe coge la pieza: sale del tablero y la lleva encima. */
export function cogerPieza(ctx, figura, pieza) {
  const objetivo = objetivoDeTransporte(ctx.estado);
  const muebles = ctx.estado.tablero.muebles;
  muebles.splice(muebles.indexOf(pieza), 1);
  figura.carga = { id: pieza.id, ref: pieza.ref };
  if (objetivo) {
    if (!Array.isArray(objetivo.cogidas)) objetivo.cogidas = [];
    if (!objetivo.cogidas.includes(pieza.id)) objetivo.cogidas.push(pieza.id);
  }
  ctx.emitir({ tipo: 'carga_cogida', actor: figura.id, carga: pieza.id, ref: pieza.ref, pos: pieza.pos, pieza: nombreDePieza(ctx.estado) });
}

/** Cuántas se han cogido alguna vez y cuántas han salido por la escalera (para el panel del objetivo). */
export function cuentaDeTransporte(estado) {
  const objetivo = objetivoDeTransporte(estado);
  if (!objetivo) return null;
  const { total } = progresoDeTransporte(estado, objetivo);
  return {
    cogidas: Math.min((objetivo.cogidas ?? []).length, total),
    sacadas: Math.min((objetivo.entregadas ?? []).length, total),
    total,
    encontradas: piezasEncontradas(estado),
  };
}

/** Primera casilla contigua libre (sin pared, mueble, casilla bloqueada ni figura viva) donde soltar la pieza. */
export function casillaParaSoltar(estado, figura) {
  if (!figura?.pos) return null;
  const geom = estado?.datos?.geometria;
  const ocupadas = casillasOcupadas(estado);
  for (const d of DIRECCIONES) {
    const v = vecina(figura.pos, d);
    if (!v || ocupadas.has(v)) continue;
    if (geom && hayParedEntre(geom, figura.pos, v)) continue;
    if (geom && !infoGeometria(geom).dentroDelTablero(parseCasilla(v))) continue;
    return v;
  }
  return null;
}

/** Devuelve la pieza al tablero como mueble en `pos`. */
export function dejarPieza(estado, carga, pos) {
  if (!Array.isArray(estado.tablero.muebles)) estado.tablero.muebles = [];
  estado.tablero.muebles.push({ id: carga.id, ref: carga.ref, pos, w: 1, h: 1, altura: 'bajo', revelado: true });
}

/** Si el portador ha muerto, la pieza se queda en su casilla (se llama desde morir). */
export function soltarAlMorir(ctx, figura) {
  if (!figura?.carga) return;
  const carga = figura.carga;
  delete figura.carga;
  if (figura.pos) dejarPieza(ctx.estado, carga, figura.pos);
  const ev = { tipo: 'carga_soltada', actor: figura.id, carga: carga.id, motivo: 'muerte', pieza: nombreDePieza(ctx.estado) };
  if (figura.pos) ev.pos = figura.pos;
  ctx.emitir(ev);
}

/**
 * Entrega las piezas de los héroes que están en la escalera (o que ya han salido por ella).
 * Devuelve true si se entregó alguna.
 */
export function entregarCargas(ctx) {
  const objetivo = objetivoDeTransporte(ctx.estado);
  if (!objetivo) return false;
  if ((objetivo.transporte.destino ?? 'escalera') !== 'escalera') return false;
  let alguna = false;
  for (const f of ctx.estado.figuras ?? []) {
    if (!f?.carga || f.vivo === false) continue;
    if (f.fuera === 'salio' || enDestinoDeSalida(ctx.estado, f)) {
      const carga = f.carga;
      delete f.carga;
      if (!Array.isArray(objetivo.entregadas)) objetivo.entregadas = [];
      if (!objetivo.entregadas.includes(carga.id)) objetivo.entregadas.push(carga.id);
      ctx.emitir({ tipo: 'carga_entregada', actor: f.id, carga: carga.id, pieza: nombreDePieza(ctx.estado) });
      alguna = true;
    }
  }
  return alguna;
}

/** Progreso del objetivo de transporte: piezas entregadas sobre las que hay que llevar. */
export function progresoDeTransporte(estado, objetivo) {
  const t = objetivo?.transporte;
  const hecho = Array.isArray(objetivo?.entregadas) ? objetivo.entregadas.length : 0;
  const enJuego = piezasEnTablero(estado).length
    + (estado?.figuras ?? []).filter((f) => f?.carga?.ref === t?.pieza).length + hecho;
  const total = Number.isInteger(t?.cantidad) && t.cantidad > 0 ? t.cantidad : Math.max(1, enJuego);
  return { hecho: Math.min(hecho, total), total };
}

/** ¿Están a la vista las piezas (algún mueble revelado o ya cargado o entregado)? Para el texto del objetivo. */
export function piezasEncontradas(estado) {
  const objetivo = objetivoDeTransporte(estado);
  if (!objetivo) return false;
  if ((objetivo.entregadas ?? []).length > 0) return true;
  if ((estado?.figuras ?? []).some((f) => f?.carga)) return true;
  return piezasEnTablero(estado).some((m) => m.revelado === true);
}

/** Dados de movimiento con carga (o null si no lleva nada). */
export function dadosConCarga(estado, figura) {
  if (!figura?.carga) return null;
  const n = transporteDe(estado)?.dados_movimiento;
  return Number.isInteger(n) && n >= 0 ? n : 1;
}
