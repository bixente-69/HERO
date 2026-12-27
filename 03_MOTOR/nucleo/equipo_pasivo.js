// equipo_pasivo.js — Efectos fijos del equipo que se aplican solos en la partida (fase 1 de «todo lo que se lleva cuenta», 16/12/2026).
import { huecoDe } from '../../05_NUCLEO/src/huecos.js';
import { buscarEnCatalogo } from './equipo.js';

const sinTildes = (v) => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const refDe = (it) => (typeof it === 'string' ? it : (it?.ref ?? it?.id ?? null));

// Tipos de enemigo por palabras de su id o nombre (el catálogo de enemigos no tiene una etiqueta común para esto).
const TIPOS = {
  muertos_vivientes: ['esqueleto', 'zombi', 'momia', 'espectro', 'fantasma', 'lich', 'vampiro', 'necrofago', 'no_muerto', 'no muerto', 'aparicion', 'calavera'],
  orcos: ['orco'],
  goblins: ['goblin'],
  abominaciones: ['abominacion', 'fimir'],
  dragon: ['dragon'],
  oso_polar_de_guerra: ['oso_polar', 'oso polar'],
};

export function esDeTipo(estado, figura, tipo) {
  const palabras = TIPOS[sinTildes(tipo).replace(/\s+/g, '_')] ?? [sinTildes(tipo)];
  const ent = figura?.ref ? buscarEnCatalogo(estado?.datos?.catalogo ?? {}, figura.ref) : null;
  const texto = sinTildes([figura?.ref, figura?.nombre, ent?.nombre, ent?.faccion].filter(Boolean).join(' '));
  return palabras.some((p) => texto.includes(p));
}

/** Dados de ataque contra `objetivo` con el arma `armaRef` (si el arma tiene cifra especial contra ese tipo). */
export function dadosContraObjetivo(estado, armaRef, objetivo, dados) {
  if (!armaRef || objetivo?.bando !== 'monstruo') return dados;
  const ent = buscarEnCatalogo(estado?.datos?.catalogo ?? {}, armaRef);
  const bonus = ent?.bonus;
  if (!bonus || typeof bonus !== 'object') return dados;
  let resultado = dados;
  for (const [clave, valor] of Object.entries(bonus)) {
    const m = /^ataque_dados_contra_(.+)$/.exec(clave);
    if (m && Number.isInteger(valor) && esDeTipo(estado, objetivo, m[1])) resultado = Math.max(resultado, valor);
  }
  if (Array.isArray(bonus.dado_extra_contra) && bonus.dado_extra_contra.some((t) => esDeTipo(estado, objetivo, t))) resultado += 1;
  return resultado;
}

/** Tipo de enemigo que dice la carta para atacar dos veces («Azote de Orcos»: orcos), o null. */
function tipoDeDobleAtaque(estado, armaRef) {
  const efectos = armaRef ? buscarEnCatalogo(estado?.datos?.catalogo ?? {}, armaRef)?.efectos : null;
  for (const e of Array.isArray(efectos) ? efectos : []) {
    const m = /^doble_ataque_contra_(.+)$/.exec(typeof e === 'string' ? e : '');
    if (m) return m[1];
  }
  return null;
}

// 26/12/2026 (regla de la casa, amplía R12): la carta del Azote solo dice «Orco», pero también vale contra los goblins. Va aquí y no en
// el catálogo para que sirva en las partidas ya empezadas, que llevan guardada su copia de la carta.
const TAMBIEN_DOBLE_ATAQUE = { orcos: ['goblins'] };

/** ¿Este ataque da derecho a repetir (o es el que se repite)? El arma ataca dos veces contra ese enemigo. */
export function atacaDosVeces(estado, armaRef, objetivo) {
  const tipo = objetivo?.bando === 'monstruo' ? tipoDeDobleAtaque(estado, armaRef) : null;
  return tipo != null && [tipo, ...(TAMBIEN_DOBLE_ATAQUE[tipo] ?? [])].some((t) => esDeTipo(estado, objetivo, t));
}

/**
 * R12 (23/12/2026): segundo ataque del turno con «Azote de Orcos». Devuelve el arma con la que toca repetir, o null. El primero tuvo
 * que ser con ella y contra un orco o goblin (`turno.doble_ataque`), y no vale moverse entre los dos: la acción no se parte.
 */
export function armaDelSegundoAtaque(estado, figura) {
  const turno = estado?.turno;
  const d = turno?.doble_ataque;
  if (!d || d.libre || !figura || d.actor !== figura.id || turno.actor !== figura.id || turno.accion_usada !== true || turno.accion !== 'atacar') return null;
  if ((turno.movimiento?.casillas_gastadas ?? 0) !== d.casillas) return null;
  return (figura.equipo ?? []).some((it) => refDe(it) === d.arma) ? d.arma : null;
}

/** 25/12/2026: el estado (Poción Heroica) que le da dos ataques en vez de uno en su siguiente ataque, o null. */
export function estadoDeDosAtaques(estado, figura) {
  return (figura?.estados ?? []).map((s) => s?.ref).find((ref) => daDosAtaques(estado, ref)) ?? null;
}

/** ¿Este efecto (la Poción Heroica) da dos ataques en vez de uno? */
export function daDosAtaques(estado, ref) {
  return (estado?.datos?.catalogo?.efectos_motor?.[ref]?.efectos ?? []).some((e) => e?.tipo === 'estado'
    && (e.modificadores ?? []).some((m) => m?.campo === 'ataques' && m.op === 'suma' && m.valor === 1));
}

/** Segundo ataque de la Poción Heroica: vale contra cualquiera y con cualquier arma, pero tampoco se puede mover entre los dos. */
export function segundoAtaqueLibre(estado, figura) {
  const turno = estado?.turno;
  const d = turno?.doble_ataque;
  return Boolean(d?.libre && !d.gastado && figura && d.actor === figura.id && turno.actor === figura.id && turno.accion_usada === true
    && turno.accion === 'atacar' && (turno.movimiento?.casillas_gastadas ?? 0) === d.casillas);
}

/** Casillas extra de movimiento por lo que lleva puesto (R14); lo que no se pone cuenta desde la mochila, como siempre. */
export function casillasExtraDeEquipo(estado, figura) {
  let extra = 0;
  for (const it of Array.isArray(figura?.equipo) ? figura.equipo : []) {
    const ent = buscarEnCatalogo(estado?.datos?.catalogo ?? {}, refDe(it));
    const b = ent?.bonus;
    if (figura.bonus_equipo && it?.equipado !== true && huecoDe(ent, refDe(it)) !== null) continue;
    // Las pociones con casillas extra se aplican al beberlas, no por llevarlas.
    if (!b || ent?.categoria === 'pocion' || ent?.subtipo === 'pocion' || ent?.uso === 'consumible') continue;
    for (const k of ['casillas_movimiento', 'casillas_movimiento_extra']) if (Number.isInteger(b[k])) extra += b[k];
  }
  return extra;
}
