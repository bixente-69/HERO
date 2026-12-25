// R19 (25/12/2026, 0.40.0): reglas comunes de las pociones, frascos y pergaminos nuevos del Alquimista.
// Qué hace cada uno está en sus datos (efectos_motor.json); aquí van las condiciones que no existían:
// - `objetivos.dirigido`: el objeto se usa sobre UN objetivo que se comprueba (los demás objetos no comprueban nada).
// - `sin_jefes`, `una_casilla`, `sin_repetir`, `una_vez_por_figura`, `distancia_max`, `con_maldicion`: límites del objetivo.
import { parseCasilla, casillasDePieza } from './coordenadas.js';
import { puedePasar, casillasOcupadas, infoGeometria } from '../geometria/geometria.js';
import { lineaDeVision } from '../geometria/vision.js';
import { casillasReveladas } from '../geometria/niebla.js';
import { trampaALaVista } from '../geometria/movimiento.js';
import { estaInactiva } from './estados.js';

const SIN_CONTACTO = new Set(['fuera_del_tablero', 'no_adyacente', 'puerta_cerrada', 'pared']);

/** Hechizos que quita el Muñeco de maldiciones, del que más estorba al que menos. */
export const MALDICIONES = Object.freeze([
  'hechizo_dominacion',
  'hechizo_dormir_terror', 'hechizo_dormir', 'hechizo_sueno_profundo', 'hechizo_pergamino_dormir',
  'hechizo_miedo', 'hechizo_miedo_bruja',
]);

const esCompanero = (f) => f?.bando === 'heroe' || f?.bando === 'aliado';
const refDe = (it) => (typeof it === 'string' ? it : it?.ref ?? it?.id);

/** Jefe de la misión: el que su mapa marca como tal, los jefes secundarios y a quien solo hiere un arma (Señor de los Brujos). */
export function esJefe(figura) {
  return figura?.jefe === true || figura?.jefe_secundario === true || Array.isArray(figura?.inmunidad?.salvo_armas);
}

export function maldicionDe(figura) {
  const refs = (figura?.estados ?? []).map((e) => e?.ref);
  return MALDICIONES.find((id) => refs.includes(id)) ?? null;
}

export function distancia(a, b) {
  const pa = parseCasilla(a);
  const pb = parseCasilla(b);
  return pa && pb ? Math.abs(pa.c - pb.c) + Math.abs(pa.r - pb.r) : Infinity;
}

function distanciaEntreFiguras(a, b) {
  let menor = Infinity;
  for (const x of casillasDePieza(a)) for (const y of casillasDePieza(b)) menor = Math.min(menor, distancia(x, y));
  return menor;
}

/** Pegados: casillas contiguas (no en diagonal), sin pared ni puerta cerrada en medio. */
export function pegados(estado, a, b) {
  if (!a?.pos || !b?.pos) return false;
  return !SIN_CONTACTO.has(puedePasar(estado, a.pos, b.pos, { figuras: false }).motivo);
}

/** Límites nuevos del objetivo (valen para objetos y pergaminos). Devuelve el motivo por el que no vale, o null. */
export function limiteDeObjetivo(regla, id, objetivo) {
  if (!regla || typeof regla !== 'object') return null;
  if (regla.sin_jefes === true && esJefe(objetivo)) return 'objetivo_no_afectado';
  if (regla.una_casilla === true && ((objetivo.w ?? 1) > 1 || (objetivo.h ?? 1) > 1)) return 'objetivo_no_afectado';
  if (regla.fuera_de_foso === true && objetivo.en_foso === true) return 'objetivo_no_afectado';
  if (regla.sin_repetir === true && (objetivo.estados ?? []).some((e) => e?.ref === id)) return 'objetivo_no_afectado';
  if (regla.una_vez_por_figura === true && (objetivo.ya_recibio ?? []).includes(id)) return 'objetivo_no_afectado';
  if (regla.con_maldicion === true && maldicionDe(objetivo) == null) return 'objetivo_no_afectado';
  return null;
}

/** ¿Puede `figura` usar el objeto dirigido `id` sobre `objetivo`? Devuelve el motivo de rechazo, o null si puede. */
export function motivoDeObjetivo(estado, figura, id, regla, objetivo) {
  if (!objetivo || objetivo.vivo === false || !objetivo.pos || !figura?.pos) return 'objetivo_invalido';
  const propio = objetivo.id === figura.id;
  if (regla.tipo === 'lanzador' && !propio) return 'objetivo_invalido';
  if (regla.tipo === 'heroe' && !esCompanero(objetivo)) return 'objetivo_invalido';
  if (regla.tipo === 'monstruo') {
    if (objetivo.bando !== 'monstruo' || objetivo.oculto === true) return 'objetivo_invalido';
    // Como los hechizos: a quien solo hiere un arma concreta no le hace nada ningún frasco.
    if (Array.isArray(objetivo.inmunidad?.salvo_armas)) return 'objetivo_no_afectado';
  }
  const limite = limiteDeObjetivo(regla, id, objetivo);
  if (limite) return limite;
  // Dormido o parado ya no iba a actuar: el frasco se perdería.
  if (regla.sin_inactivos === true && estaInactiva(estado, objetivo)) return 'objetivo_no_afectado';
  if (regla.alcance === 'pegado' && !propio && !pegados(estado, figura, objetivo)) return 'no_adyacente';
  if (Number.isInteger(regla.distancia_max) && distanciaEntreFiguras(figura, objetivo) > regla.distancia_max) return 'fuera_de_alcance';
  if (regla.alcance === 'linea_de_vision' && !propio && !veA(estado, figura, objetivo)) return 'sin_linea_de_vision';
  if (regla.con_monstruos_a_la_vista === true && !veAlgunMonstruo(estado, figura)) return 'objetivo_invalido';
  if (regla.con_arma_de_cerca === true && !llevaArmaDeCerca(estado, figura)) return 'objeto_no_poseido';
  return null;
}

/** Igual que un hechizo: se ve aunque solo asome por la punta de una esquina. */
function veA(estado, figura, objetivo) {
  return casillasDePieza(objetivo).some((c) => lineaDeVision(estado, figura.pos, c, { rozarEsquinas: true }).visible);
}

function veAlgunMonstruo(estado, figura) {
  return (estado?.figuras ?? []).some((f) => f?.bando === 'monstruo' && f.vivo !== false && f.pos && f.oculto !== true
    && lineaDeVision(estado, figura.pos, f.pos, {}).visible);
}

/** Lleva encima un arma que no sea solo de lejos (arco, ballesta) ni de un solo uso. */
function llevaArmaDeCerca(estado, figura) {
  const equipo = estado?.datos?.catalogo?.equipo ?? {};
  const secciones = Object.entries(estado?.datos?.catalogo ?? {}).filter(([k]) => k !== 'efectos_motor').map(([, v]) => v);
  const refs = [figura.arma, ...(figura.equipo ?? []).map(refDe)].filter(Boolean);
  return refs.some((ref) => {
    const e = equipo[ref] ?? secciones.map((s) => s?.[ref]).find(Boolean);
    const esArma = e && (e.categoria === 'arma' || e.tipo === 'arma' || e.slot === 'arma' || e.de_serie === true);
    return esArma && e.no_adyacente !== true && e.uso !== 'una_vez';
  });
}

/** Suma los modificadores `clave` de los estados activos de la figura (leídos de efectos_motor). */
export function sumaDeEstados(estado, figura, clave) {
  const motor = estado?.datos?.catalogo?.efectos_motor ?? {};
  let total = 0;
  for (const activo of figura?.estados ?? []) {
    for (const efecto of motor[activo?.ref]?.efectos ?? []) {
      for (const m of efecto?.tipo === 'estado' ? efecto.modificadores ?? [] : []) if (Number.isInteger(m?.[clave])) total += m[clave];
    }
  }
  return total;
}

/** Estado activo de la figura cuyo efecto lleva el modificador `clave`, o null. */
export function estadoCon(estado, figura, clave) {
  return (figura?.estados ?? []).find((e) => sumaDeEstados(estado, { estados: [e] }, clave) > 0) ?? null;
}

// ---------------------------------------------------------------- Paso brumoso

/** Casillas donde puede aparecer: descubiertas, libres, a la vista y a `max` o menos. Nunca una trampa que ya se ve (fosos incluidos). */
export function casillasPasoBrumoso(estado, figura, max) {
  if (!figura?.pos) return [];
  const ocupadas = casillasOcupadas(estado);
  const info = estado?.datos?.geometria ? infoGeometria(estado.datos.geometria) : null;
  const trampas = new Set((estado?.tablero?.trampas ?? []).filter(trampaALaVista).map((t) => t.pos));
  return [...casillasReveladas(estado)].filter((c) => c !== figura.pos
    && (!info || info.dentroDelTablero(c))
    && distancia(figura.pos, c) <= max
    && !ocupadas.has(c)
    && !trampas.has(c)
    && lineaDeVision(estado, figura.pos, c, { rozarEsquinas: true }).visible)
    .sort((a, b) => {
      const pa = parseCasilla(a);
      const pb = parseCasilla(b);
      return pa.r - pb.r || pa.c - pb.c;
    });
}

/** El efecto «paso_brumoso» de esa carta, o null si no lo tiene. */
export function pasoBrumosoDe(estado, id) {
  return (estado?.datos?.catalogo?.efectos_motor?.[id]?.efectos ?? []).find((e) => e?.tipo === 'paso_brumoso') ?? null;
}
