// equipo_pasivo.js — Efectos fijos del equipo que se aplican solos en la partida (fase 1 de «todo lo que se lleva cuenta», 16/12/2026).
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

/** Casillas extra de movimiento por lo que lleva (no hace falta equiparlo: es calzado/brazales que se llevan puestos). */
export function casillasExtraDeEquipo(estado, figura) {
  let extra = 0;
  for (const it of Array.isArray(figura?.equipo) ? figura.equipo : []) {
    const ent = buscarEnCatalogo(estado?.datos?.catalogo ?? {}, refDe(it));
    const b = ent?.bonus;
    // Las pociones con casillas extra se aplican al beberlas, no por llevarlas.
    if (!b || ent?.categoria === 'pocion' || ent?.subtipo === 'pocion' || ent?.uso === 'consumible') continue;
    for (const k of ['casillas_movimiento', 'casillas_movimiento_extra']) if (Number.isInteger(b[k])) extra += b[k];
  }
  return extra;
}
