import { esEntero } from './util.js';
import { validarPersonaje } from './validacion.js';
import { buscarEntrada } from '../calculo/catalogo.js';
import { puntosQueDa } from '../../05_NUCLEO/src/huecos.js';
import { efectosEquipo } from '../calculo/recalcular.js';
import { ataqueGuardadoAlDia } from '../calculo/ataque_ficha.js';
import { ponerHuecosAlDia } from './al_dia.js';

/**
 * Convierte un personaje guardado en la figura inicial del estado de partida (§7).
 * Lanza Error si el personaje está muerto o no valida.
 * Usa las cifras guardadas en `caracteristicas.actuales` (no recalcula), salvo los dados de ataque sin arma.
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

  // Seguridad: un héroe de antes de R14 que llegue aquí sin pasar por su hoja (una campaña vieja) entra ya con un objeto por hueco.
  personaje = ponerHuecosAlDia(personaje, catalogo).personaje;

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

  // Los ajustes hechos a mano en la ficha también cuentan al recalcular los dados en plena partida (cambiar de arma, ponerse algo).
  const ajustes = personaje.caracteristicas?.ajustes ?? {};
  if (esEntero(ajustes.defensa_dados) && esEntero(base.defensa_dados)) base.defensa_dados = Math.max(0, base.defensa_dados + ajustes.defensa_dados);
  if (esEntero(ajustes.movimiento_dados) && esEntero(base.movimiento_dados)) base.movimiento_dados = Math.max(0, base.movimiento_dados + ajustes.movimiento_dados);
  if (esEntero(ajustes.ataque_dados) && ajustes.ataque_dados !== 0) base.ajuste_ataque = ajustes.ataque_dados;

  const { mejorArma, objetos } = efectosEquipo(personaje, catalogo);

  const equipo = (personaje.equipo ?? []).map((item) => {
    const res = { ref: item.ref };
    if (typeof item.equipado === 'boolean') res.equipado = item.equipado;
    if (typeof item.hueco === 'string') res.hueco = item.hueco;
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

  if (esEntero(figura.ataque_dados)) figura.ataque_dados = ataqueGuardadoAlDia(personaje, catalogo);

  const porModalidad = actuales.ataque_por_modalidad ?? baseOrigen.ataque_por_modalidad;
  if (porModalidad && typeof porModalidad === 'object') figura.ataque_por_modalidad = { ...porModalidad };

  figura.base = base;
  figura.arma = mejorArma ?? null; // R14: sale de lo puesto; la de serie, solo si la lleva puesta
  figura.equipo = equipo;
  // Lo que ya suma lo puesto en los máximos: con esto el motor sabe qué quitar o añadir si cambia de equipo en plena misión.
  figura.bonus_equipo = objetos.reduce((t, { ref, entrada }) => {
    const p = puntosQueDa(entrada, ref);
    return { pc: t.pc + p.pc, pm: t.pm + p.pm };
  }, { pc: 0, pm: 0 });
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
