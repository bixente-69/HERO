import { esDeUsoPermanente, esHuecoDeArma, puntosQueDa } from '../../05_NUCLEO/src/huecos.js';
import { ataquesDeFicha, cifraDeArma, efectosEquipo } from './ataque_ficha.js';
import { clonar, esEntero } from '../logica/util.js';

export { cifraDeArma, efectosEquipo };

export function recalcular(personaje, catalogo) {
  const copia = clonar(personaje);
  const base = copia?.caracteristicas?.base ?? {};
  const ajustes = copia?.caracteristicas?.ajustes ?? {};
  const { objetos, mejorArma } = efectosEquipo(copia, catalogo);
  const numeroBase = (k) => esEntero(base[k]) ? base[k] : 0;
  const ajuste = (k) => esEntero(ajustes[k]) ? ajustes[k] : 0;
  const bonus = (k) => objetos.reduce((total, { entrada }) => {
    if (!esDeUsoPermanente(entrada) || (k === 'defensa_dados' && esEntero(entrada[k]))) return total;
    return total + (esEntero(entrada.bonus?.[k]) ? entrada.bonus[k] : 0);
  }, 0);
  const sumaCampo = (k) => objetos.reduce((total, { entrada }) => total + (esEntero(entrada[k]) ? entrada[k] : 0), 0);
  // R14 (23/12/2026): los puntos de Cuerpo o Mente de un objeto (Talismán +1 PM, Anillo de Fortaleza +1 PC) cuentan solo si lo lleva puesto.
  const puntos = (recurso) => objetos.reduce((total, { ref, entrada }) => total + (puntosQueDa(entrada, ref)[recurso] ?? 0), 0);
  const actuales = {};
  const maximos = Object.keys(base).filter((k) => k.endsWith('_max'));
  for (const k of maximos) {
    const maximo = Math.max(0, numeroBase(k) + (['pc_max', 'pm_max'].includes(k) ? puntos(k.slice(0, -4)) : bonus(k)) + ajuste(k));
    const recurso = k.slice(0, -4);
    actuales[recurso] = Math.min(maximo, Math.max(0, maximo + ajuste(recurso)));
    actuales[k] = maximo;
  }
  if (Object.hasOwn(base, 'ataque_dados') || objetos.some(({ hueco }) => esHuecoDeArma(hueco))) {
    // La cifra única de la ficha es la del arma en la mano; las dos (de lejos y de cerca) las da `ataquesDeFicha`.
    const { cerca, lejos } = ataquesDeFicha(copia, catalogo);
    actuales.ataque_dados = (lejos && objetos.find((o) => o.ref === mejorArma)?.hueco === 'lejos' ? lejos : cerca).total;
  }
  const hayDefensa = Object.hasOwn(base, 'defensa_dados')
    || objetos.some(({ entrada }) => esEntero(entrada.defensa_dados) || esEntero(entrada.bonus?.defensa_dados));
  if (hayDefensa) actuales.defensa_dados = Math.max(0, numeroBase('defensa_dados') + sumaCampo('defensa_dados') + bonus('defensa_dados') + ajuste('defensa_dados'));
  const hayMovimiento = Object.hasOwn(base, 'movimiento_dados')
    || objetos.some(({ entrada }) => esEntero(entrada.dados_movimiento_max) || esEntero(entrada.bonus?.movimiento_dados));
  if (hayMovimiento) {
    const topes = objetos.map(({ entrada }) => entrada.dados_movimiento_max).filter(esEntero);
    const tope = topes.length ? Math.min(...topes) : Infinity;
    actuales.movimiento_dados = Math.max(0, Math.min(numeroBase('movimiento_dados') + bonus('movimiento_dados') + ajuste('movimiento_dados'), tope));
  }
  const especiales = new Set([...maximos, ...maximos.map((k) => k.slice(0, -4)), 'ataque_dados', 'defensa_dados', 'movimiento_dados']);
  for (const k of Object.keys(base).filter((k) => !especiales.has(k)).sort()) {
    actuales[k] = Math.max(0, numeroBase(k) + bonus(k) + ajuste(k));
  }
  if (base.ataque_por_modalidad && typeof base.ataque_por_modalidad === 'object') actuales.ataque_por_modalidad = clonar(base.ataque_por_modalidad);
  const orden = ['pc', 'pc_max', 'pm', 'pm_max', 'ataque_dados', 'defensa_dados', 'movimiento_dados', 'ataque_por_modalidad'];
  const ordenado = {};
  for (const k of orden) if (Object.hasOwn(actuales, k)) ordenado[k] = actuales[k];
  for (const k of Object.keys(actuales).filter((k) => !orden.includes(k)).sort()) ordenado[k] = actuales[k];
  copia.caracteristicas.actuales = ordenado;
  return copia;
}
