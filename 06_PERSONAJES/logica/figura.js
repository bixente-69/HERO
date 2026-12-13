import { esEntero } from './util.js';
import { validarPersonaje } from './validacion.js';
import { buscarEntrada } from '../calculo/catalogo.js';
import { efectosEquipo, recalcular } from '../calculo/recalcular.js';

/**
 * Convierte un personaje guardado en la figura inicial del estado de partida (§7).
 * Lanza Error si el personaje está muerto o no valida.
 * Usa las cifras guardadas en `caracteristicas.actuales` (no recalcula).
 *
 * @param {object} personaje - Hoja del personaje.
 * @param {string} idFigura - Identificador de la figura en el tablero.
 * @param {object} catalogo - Catálogo de juego.
 * @returns {object} Figura inicial compatible con estado_partida.schema.json.
 */
export function aFiguraInicial(personaje, idFigura, catalogo) {
  if (personaje?.estado === 'muerto') {
    throw new Error('El personaje está muerto');
  }
  const errores = validarPersonaje(personaje);
  if (errores.length > 0) {
    throw new Error(`Personaje no válido: ${errores.join(', ')}`);
  }

  const heroe = buscarEntrada(catalogo, personaje.heroe_base);
  const w = esEntero(heroe?.w) ? heroe.w : 1;
  const h = esEntero(heroe?.h) ? heroe.h : 1;
  const clase = personaje.clase ?? heroe?.clase_hq ?? heroe?.nombre;

  const baseOrigen = personaje.caracteristicas?.base ?? {};
  const permitidasBase = ['pc_max', 'pm_max', 'ataque_dados', 'defensa_dados', 'movimiento', 'movimiento_dados'];
  const base = {};
  for (const k of permitidasBase) {
    if (baseOrigen[k] !== undefined) {
      base[k] = baseOrigen[k];
    }
  }

  const { mejorArma } = efectosEquipo(personaje, catalogo);

  const equipo = (personaje.equipo ?? []).map((item) => {
    const res = { ref: item.ref };
    if (typeof item.equipado === 'boolean') res.equipado = item.equipado;
    if (Number.isInteger(item.cantidad)) res.cantidad = item.cantidad;
    return res;
  });

  const hechizos = (personaje.hechizos ?? []).map((item) => {
    const res = { ref: item.ref };
    if (typeof item.usado === 'boolean') res.usado = item.usado;
    if (typeof item.grupo === 'string') res.grupo = item.grupo;
    return res;
  });

  const habilidades = (personaje.habilidades ?? []).map((hab) => ({
    ref: typeof hab === 'string' ? hab : hab?.ref,
  }));

  const figura = {
    id: idFigura,
    bando: 'heroe',
    ref: personaje.heroe_base,
    clase,
    nombre: personaje.nombre,
    personaje: personaje.id,
    pos: null,
    w,
    h,
  };

  const actuales = personaje.caracteristicas?.actuales ?? {};
  const clavesActuales = ['pc', 'pc_max', 'pm', 'pm_max', 'ataque_dados', 'defensa_dados', 'movimiento_dados'];
  for (const k of clavesActuales) {
    if (esEntero(actuales[k])) {
      figura[k] = actuales[k];
    }
  }

  // 13/12/2026 (Melar): hojas anotadas antes de que contaran los artefactos llevados (Talismán +1 PM) traen el máximo viejo;
  // si al recalcular sale más Cuerpo o Mente, se sube el máximo y lo actual en esa diferencia (nunca se baja nada).
  try {
    const recalc = recalcular(personaje, catalogo)?.caracteristicas?.actuales ?? {};
    for (const [maxK, k] of [['pc_max', 'pc'], ['pm_max', 'pm']]) {
      if (esEntero(recalc[maxK]) && esEntero(figura[maxK]) && recalc[maxK] > figura[maxK]) {
        const extra = recalc[maxK] - figura[maxK];
        figura[maxK] += extra;
        if (esEntero(figura[k])) figura[k] += extra;
      }
    }
  } catch (_) { /* una hoja rara se queda con sus cifras guardadas */ }

  const porModalidad = actuales.ataque_por_modalidad ?? baseOrigen.ataque_por_modalidad;
  if (porModalidad && typeof porModalidad === 'object') figura.ataque_por_modalidad = { ...porModalidad };

  figura.base = base;
  const armaDeSerie = Object.entries(catalogo?.equipo ?? {}).find(([, entrada]) =>
    entrada?.de_serie === true && entrada?.categoria === 'arma'
    && entrada?.equipo_inicial_de?.includes(personaje.heroe_base))?.[0] ?? null;
  figura.arma = armaDeSerie ?? mejorArma ?? null;
  figura.equipo = equipo;
  figura.hechizos = hechizos;
  figura.habilidades = habilidades;
  figura.estados = [];
  figura.oro = Number.isInteger(personaje.oro) ? personaje.oro : 0;
  figura.vivo = true;
  figura.en_foso = false;
  figura.oculto = false;
  figura.fichas_calavera = 0;
  figura.posesiones = [];

  return figura;
}
