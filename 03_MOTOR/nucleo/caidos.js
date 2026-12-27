/**
 * 03_MOTOR/nucleo/caidos.js — las cosas de un héroe caído (regla de la casa R21, 26/12/2026).
 * - El cuerpo se queda en su casilla con lo que llevaba: `equipo`, `oro` y, en estados sin equipo, `posesiones`.
 * - Las recoge, con la acción «Buscar tesoro», un héroe que esté en su casilla o en una contigua (no en diagonal), sin pared ni puerta
 *   cerrada en medio. Gasta la acción, no roba carta, no cuenta como registrar la sala y vale con monstruos a la vista (libro, pág. 21).
 * - `equipo` y `posesiones` nombran lo mismo dos veces: aquí se cuenta y se quita una sola vez.
 */
import { puedePasar } from '../geometria/geometria.js';
import { asegurarBase, recalcularDados } from './equipo.js';
import { anotarOroHallado, anotarObjetoHallado, quitarOroHallado, quitarObjetoHallado } from './hallazgos.js';

export const IMAGEN_HEROE_CAIDO = 'escena.general.heroe_caido';
export const IMAGEN_RECOGER = 'escena.general.tesoro';
const SIN_CONTACTO = new Set(['fuera_del_tablero', 'no_adyacente', 'puerta_cerrada', 'pared']);

const refDe = (item) => (typeof item === 'string' ? item : (item?.ref ?? item?.id ?? null));
const cantidadDe = (item) => (Number.isInteger(item?.cantidad) ? item.cantidad : 1);

/** Lo que queda en el cuerpo: `{ objetos: [{ ref, cantidad }], oro }`. */
export function cosasDelCaido(figura) {
  const objetos = [];
  if (figura?.bando !== 'heroe' || figura.vivo !== false) return { objetos, oro: 0 };
  for (const item of figura.equipo ?? []) {
    const ref = refDe(item);
    if (ref && ref !== 'oro' && cantidadDe(item) > 0) objetos.push({ ref, cantidad: cantidadDe(item) });
  }
  for (const ref of [...(figura.posesiones ?? []).map(refDe), figura.arma]) {
    if (ref && ref !== 'oro' && !objetos.some((o) => o.ref === ref)) objetos.push({ ref, cantidad: 1 });
  }
  return { objetos, oro: Math.max(0, figura.oro ?? 0) };
}

export function tieneCosas(figura) {
  const { objetos, oro } = cosasDelCaido(figura);
  return objetos.length > 0 || oro > 0;
}

/** Deja el cuerpo sin nada */
function vaciarCaido(figura) {
  figura.posesiones = [];
  if (Array.isArray(figura.equipo)) figura.equipo = [];
  if (Array.isArray(figura.equipado)) figura.equipado = [];
  if (figura.arma) figura.arma = null;
  if (figura.oro) figura.oro = 0;
}

/** Caídos con algo encima que `figura` tiene al alcance de la mano. */
export function caidosAlAlcance(estado, figura) {
  if (!figura?.pos || figura.vivo === false) return [];
  return (estado?.figuras ?? []).filter((f) => f?.pos && tieneCosas(f)
    && (f.pos === figura.pos || !SIN_CONTACTO.has(puedePasar(estado, figura.pos, f.pos).motivo)));
}

function nombreDe(ctx, ref) {
  return ctx.catalogo?.(ref)?.nombre ?? ref.replaceAll('_', ' ');
}

function enumerar(ctx, { objetos, oro }) {
  const partes = objetos.map((o) => nombreDe(ctx, o.ref) + (o.cantidad > 1 ? ` (${o.cantidad})` : ''));
  if (oro > 0) partes.push(`${oro} de oro`);
  return partes.join(', ');
}

/** `heroe` recoge todo lo que lleva `caido`. Entran en la mochila y, al acabar la acción, el núcleo pone lo que cabe (R14) y reparte lo que no puede usar; {heroe:id} lo rellena el guion con su nombre. */
export function recogerDelCaido(ctx, heroe, caido) {
  const cosas = cosasDelCaido(caido);
  const lista = enumerar(ctx, cosas);
  asegurarBase(ctx.estado?.datos?.catalogo ?? {}, heroe);
  if (!Array.isArray(heroe.equipo)) heroe.equipo = [];
  for (const { ref, cantidad } of cosas.objetos) {
    const igual = heroe.equipo.find((it) => refDe(it) === ref && Number.isInteger(it?.cantidad));
    if (igual) igual.cantidad += cantidad;
    else heroe.equipo.push({ ref, equipado: false, ...(cantidad > 1 ? { cantidad } : {}) });
    for (let i = 0; i < cantidad; i++) {
      anotarObjetoHallado(heroe, ref);
      quitarObjetoHallado(caido, ref);
      ctx.emitir({ tipo: 'objeto_recogido', actor: heroe.id, objeto: ref, desde: 'figura_muerta' });
    }
  }
  if (cosas.oro > 0) {
    heroe.oro = (heroe.oro ?? 0) + cosas.oro;
    anotarOroHallado(heroe, cosas.oro);
    quitarOroHallado(caido, cosas.oro);
    ctx.emitir({ tipo: 'objeto_recogido', actor: heroe.id, objeto: 'oro', desde: 'figura_muerta' });
  }
  vaciarCaido(caido);
  recalcularDados(ctx, heroe);
  ctx.emitir({
    tipo: 'momento',
    id: `cosas_recogidas_${caido.id}`,
    titulo: `Las cosas de {heroe:${caido.id}}`,
    texto: `{heroe:${heroe.id}} se arrodilla junto al cuerpo y recoge: ${lista}.`,
    mesa: `Pasad esas cartas a {heroe:${heroe.id}} y retirad la figura caída. Lo que cabe en un hueco libre se pone solo; lo demás va a la mochila.`,
    imagen: IMAGEN_RECOGER,
    efectos: [],
    dados: [],
  });
}

/** Cómo recoger lo que deja, o null si no lleva nada o no queda ningún héroe en juego que pueda hacerlo. */
export function avisoDeRecoger(ctx, caido) {
  const alguien = (ctx.estado?.figuras ?? []).some((f) => f?.bando === 'heroe' && f.id !== caido.id && f.vivo !== false && f.pos);
  if (!alguien || !caido.pos || !tieneCosas(caido)) return null;
  return 'Para quedarte con sus cosas, ponte en una casilla contigua y usa «Buscar tesoro». Gasta tu acción, pero vale con monstruos a la vista.';
}

/** La escena del esqueleto. Con `aviso` null no hay nada que contar y no sale. */
export function contarHeroeCaido(ctx, caido) {
  const aviso = avisoDeRecoger(ctx, caido);
  if (!aviso) return;
  ctx.emitir({
    tipo: 'momento',
    id: `heroe_caido_${caido.id}`,
    titulo: `{heroe:${caido.id}} ha caído`,
    texto: `Junto a sus huesos quedan: ${enumerar(ctx, cosasDelCaido(caido))}.`,
    mesa: aviso,
    imagen: IMAGEN_HEROE_CAIDO,
    efectos: [],
    dados: [],
  });
}
