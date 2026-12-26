// reparto.js — Reparto automático de objetos que un héroe no puede usar (pedido del 16/12/2026).
// Si un héroe encuentra o recibe por la partida (tesoro, cofre, suelo, recompensa de mision...) un objeto que su clase no puede usar
// (p. ej. la Armadura de Borin para el Mago), se lo da solo y gratis al héroe más cercano que sí pueda: el que esté a menos pasos
// reales por el mapa (rodeando paredes, como el movimiento); si empatan, el que juega antes en el orden de turno. Si nadie puede,
// se lo queda quien lo encontró. Se avisa con el evento `objeto_transferido` (nota «no_puede_usarlo»), que la app enseña con la escena
// de entrega: «X no puede usar este objeto: se lo da a Y, que es el más cercano».
import { ajustarMano, anunciarEquipo, buscarEnCatalogo, cabeSolo, esPersonajeMagico, itemsEquipados, ponerse, puedeEquipar, recalcularDados } from './equipo.js';
import { anotarObjetoHallado, quitarObjetoHallado } from './hallazgos.js';
import { casillasDePieza, vecina } from './coordenadas.js';
import { infoGeometria, puedePasar } from '../geometria/geometria.js';

// Acciones en las que el objeto lo mueve el propio jugador (o no es un hallazgo): no se reparte nada.
const SIN_REPARTO = new Set(['dar_objeto', 'elegir_equipo', 'equipar', 'iniciar_mision', 'deshacer', 'corregir', 'consultar']);
const DIRECCIONES = ['N', 'E', 'S', 'O'];
const slug = (v) => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

function refDe(item) { return typeof item === 'string' ? item : (item?.ref ?? item?.id ?? null); }

function esHeroeActivo(f) { return f && f.bando === 'heroe' && f.vivo !== false && f.pos != null && (f.pc ?? 1) > 0; }

/** Recuento de objetos de cada héroe: { idHeroe: { ref: cantidad } } */
export function fotoEquipo(estado) {
  const foto = {};
  for (const f of estado?.figuras ?? []) {
    if (f?.bando !== 'heroe') continue;
    const cuenta = {};
    // Lo requisado sigue siendo suyo: al devolvérselo no es «nuevo».
    for (const item of [...(Array.isArray(f.equipo) ? f.equipo : []), ...(Array.isArray(f.requisado?.equipo) ? f.requisado.equipo : [])]) {
      const ref = refDe(item);
      if (!ref) continue;
      cuenta[ref] = (cuenta[ref] ?? 0) + (Number.isInteger(item?.cantidad) && item.cantidad > 0 ? item.cantidad : 1);
    }
    foto[f.id] = cuenta;
  }
  return foto;
}

function clasesDe(estado, figura) {
  const catalogo = estado?.datos?.catalogo ?? {};
  const ent = figura?.ref ? buscarEnCatalogo(catalogo, figura.ref) : null;
  const magico = esPersonajeMagico(figura, ent) ? ['personajes_magicos'] : [];
  return new Set([figura?.clase, figura?.ref, ent?.clase, ent?.clase_hq, ent?.id, ent?.nombre, ...magico].filter(Boolean).map(slug));
}

/** ¿La clase de `figura` tiene prohibido el objeto? (solo la carta: clases excluidas/exclusivas, «no usable por») */
export function claseNoPuedeUsar(estado, figura, ref) {
  const entrada = buscarEnCatalogo(estado?.datos?.catalogo ?? {}, ref);
  if (!entrada) return false;
  const clases = clasesDe(estado, figura);
  const lista = (v) => (Array.isArray(v) ? v : (v == null ? [] : [v])).map(slug);
  if (lista(entrada.clases_excluidas).some((c) => clases.has(c))) return true;
  const exclusivas = lista(entrada.clases_exclusivas);
  if (exclusivas.length > 0 && !exclusivas.some((c) => clases.has(c))) return true;
  for (const c of clases) if (entrada[`usable_por_${c}`] === false) return true;
  return false;
}

function pasosDesde(estado, figura) {
  const info = infoGeometria(estado.datos.geometria);
  const dist = {};
  const cola = [];
  for (const c of casillasDePieza(figura)) { if (info.dentroDelTablero(c)) { dist[c] = 0; cola.push(c); } }
  for (let i = 0; i < cola.length; i++) {
    const actual = cola[i];
    for (const d of DIRECCIONES) {
      const sig = vecina(actual, d);
      if (!sig || dist[sig] !== undefined || !info.dentroDelTablero(sig)) continue;
      if (!puedePasar(estado, actual, sig, { figuras: false }).permitido) continue;
      dist[sig] = dist[actual] + 1;
      cola.push(sig);
    }
  }
  return dist;
}

/** El héroe más cercano (pasos reales) que sí puede usar `ref`; null si no hay ninguno. */
export function heroeMasCercanoQuePuede(estado, figura, ref) {
  const candidatos = (estado.figuras ?? []).filter((f) => esHeroeActivo(f) && f.id !== figura.id && !claseNoPuedeUsar(estado, f, ref));
  if (candidatos.length === 0) return null;
  const dist = figura.pos ? pasosDesde(estado, figura) : {};
  const orden = Array.isArray(estado.turno?.orden) ? estado.turno.orden : [];
  const posOrden = (id) => { const i = orden.indexOf(id); return i < 0 ? Infinity : i; };
  const pasos = (f) => Math.min(...casillasDePieza(f).map((c) => dist[c] ?? Infinity));
  candidatos.sort((a, b) => (pasos(a) - pasos(b)) || (posOrden(a.id) - posOrden(b.id)) || a.id.localeCompare(b.id));
  return candidatos[0];
}

function quitarUno(figura, ref) {
  // si tiene dos, sale el de la mochila
  let i = figura.equipo.findIndex((it) => refDe(it) === ref && it?.equipado !== true);
  if (i < 0) i = figura.equipo.findIndex((it) => refDe(it) === ref);
  if (i < 0) return false;
  const item = figura.equipo[i];
  if (item && typeof item === 'object' && Number.isInteger(item.cantidad) && item.cantidad > 1) item.cantidad -= 1;
  else figura.equipo.splice(i, 1);
  return true;
}

function ponerUno(figura, ref) {
  if (!Array.isArray(figura.equipo)) figura.equipo = [];
  const existente = figura.equipo.find((it) => refDe(it) === ref);
  if (existente && typeof existente === 'object' && Number.isInteger(existente.cantidad)) existente.cantidad += 1;
  else figura.equipo.push({ ref, equipado: false });
}

/** Tras una acción: reparte lo recién conseguido que el héroe no puede usar. */
export function repartirInutilizables(ctx, fotoAntes, accion) {
  if (!fotoAntes || SIN_REPARTO.has(accion?.tipo)) return;
  const estado = ctx.estado;
  const despues = fotoEquipo(estado);
  for (const figura of estado.figuras ?? []) {
    if (!esHeroeActivo(figura) || !despues[figura.id]) continue;
    const antes = fotoAntes[figura.id] ?? {};
    for (const [ref, cantidad] of Object.entries(despues[figura.id])) {
      let nuevos = cantidad - (antes[ref] ?? 0);
      while (nuevos > 0) {
        nuevos -= 1;
        if (!claseNoPuedeUsar(estado, figura, ref)) continue;
        const destino = heroeMasCercanoQuePuede(estado, figura, ref);
        if (!destino) continue;
        if (!quitarUno(figura, ref)) continue;
        ponerUno(destino, ref);
        if (quitarObjetoHallado(figura, ref)) anotarObjetoHallado(destino, ref);
        try { recalcularDados(ctx, figura); recalcularDados(ctx, destino); } catch (_) { /* figuras sin base: nada que recalcular */ }
        ctx.emitir({ tipo: 'objeto_transferido', de: figura.id, a: destino.id, objeto: ref, nota: 'no_puede_usarlo' });
      }
    }
  }
}

/** Lo que cada héroe lleva puesto y su arma en la mano, para saber si una acción lo ha cambiado. */
export function fotoPuesto(estado) {
  return Object.fromEntries((estado?.figuras ?? []).filter((f) => f?.bando === 'heroe').map((f) => [f.id, huellaPuesto(f)]));
}
const huellaPuesto = (f) => JSON.stringify([f.arma ?? null, [...itemsEquipados(f)].sort()]);

/**
 * R14 (23/12/2026), tras una acción: lo recién recibido se pone solo si su hueco está libre y no choca (nunca quita algo por su cuenta),
 * y si se ha gastado, dado o perdido algo que llevaba puesto se le ajustan la mano y las cifras. Solo figuras ya puestas al día
 * (`bonus_equipo`): una partida vieja repetida desde el principio tiene que dar lo mismo que dio.
 */
export function ponerLoRecibido(ctx, fotoAntes, puestoAntes, accion) {
  const estado = ctx.estado;
  const catalogo = estado?.datos?.catalogo ?? {};
  const despues = fotoEquipo(estado);
  for (const figura of estado.figuras ?? []) {
    if (figura?.bando !== 'heroe' || !figura.bonus_equipo || figura.requisado || figura.vivo === false) continue;
    if (!SIN_REPARTO.has(accion?.tipo) || accion.tipo === 'dar_objeto') {
      const antes = fotoAntes?.[figura.id] ?? {};
      for (const ref of Object.keys(despues[figura.id] ?? {})) {
        if (despues[figura.id][ref] <= (antes[ref] ?? 0) || !puedeEquipar(estado, figura, ref).ok || !cabeSolo(catalogo, figura, ref)) continue;
        const enMano = figura.arma ?? null;
        ponerse(catalogo, figura, ref);
        if (enMano) figura.arma = enMano; // recibir un arma no cambia la que tenía en la mano
        anunciarEquipo(ctx, figura);
      }
    }
    if (puestoAntes?.[figura.id] !== undefined && puestoAntes[figura.id] !== huellaPuesto(figura)) {
      ajustarMano(catalogo, figura);
      recalcularDados(ctx, figura);
    }
  }
}
