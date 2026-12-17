import { buscarEntrada, esPermanente } from './catalogo.js';
import { clonar, esEntero } from '../logica/util.js';

// 16/12/2026: un artefacto que es un arma («Arma: … tiras 3 Dados de Ataque», Espada de Rey) escribe su cifra en `bonus.ataque_dados`
// (o `bonus.dados_ataque`). Esa cifra es el TOTAL del arma, como la de una espada de la tienda: no se suma a la carta.
export function cifraDeArma(entrada) {
  if (!entrada) return null;
  if (entrada.categoria === 'arma' && esEntero(entrada.ataque_dados)) return entrada.ataque_dados;
  if (esEntero(entrada.ataque_dados) && entrada.categoria !== 'armadura') return entrada.ataque_dados;
  if (esEntero(entrada.bonus?.ataque_dados)) return entrada.bonus.ataque_dados;
  if (esEntero(entrada.bonus?.dados_ataque)) return entrada.bonus.dados_ataque;
  return null;
}

export function efectosEquipo(personaje, catalogo) {
  const objetos = [];
  let mejorArma = null;
  let mejorAtaque = -Infinity;
  for (const objeto of Array.isArray(personaje?.equipo) ? personaje.equipo : []) {
    if (objeto?.equipado !== true) continue;
    const entrada = buscarEntrada(catalogo, objeto.ref);
    if (!entrada || !esPermanente(entrada)) continue;
    objetos.push({ ref: objeto.ref, entrada });
    const cifra = cifraDeArma(entrada);
    if (cifra !== null && cifra > mejorAtaque) {
      mejorAtaque = cifra;
      mejorArma = objeto.ref;
    }
  }
  return { objetos, mejorArma };
}

export function recalcular(personaje, catalogo) {
  const copia = clonar(personaje);
  const base = copia?.caracteristicas?.base ?? {};
  const ajustes = copia?.caracteristicas?.ajustes ?? {};
  const { objetos } = efectosEquipo(copia, catalogo);
  const numeroBase = (k) => esEntero(base[k]) ? base[k] : 0;
  const ajuste = (k) => esEntero(ajustes[k]) ? ajustes[k] : 0;
  const bonus = (k) => objetos.reduce((total, { entrada }) => {
    if ((k === 'ataque_dados' || k === 'defensa_dados') && esEntero(entrada[k])) return total;
    if (k === 'ataque_dados' && cifraDeArma(entrada) !== null) return total;
    return total + (esEntero(entrada.bonus?.[k]) ? entrada.bonus[k] : 0);
  }, 0);
  const sumaCampo = (k) => objetos.reduce((total, { entrada }) => total + (esEntero(entrada[k]) ? entrada[k] : 0), 0);
  // 13/12/2026 (Melar): un artefacto permanente que da puntos de Cuerpo o Mente (Talismán de la Sabiduría +1 PM, Anillo de
  // Fortaleza +1 PC) cuenta con solo llevarlo, sin «equiparlo». Su catálogo lo escribe como `bonus.pm` / `bonus.pc`.
  const extraDeArtefactos = (recurso) => (Array.isArray(copia?.equipo) ? copia.equipo : []).reduce((total, objeto) => {
    const entrada = buscarEntrada(catalogo, objeto?.ref);
    if (!entrada || entrada.subtipo !== 'artefacto' || !esPermanente(entrada)) return total;
    const cifra = entrada.bonus?.[recurso];
    return total + (esEntero(cifra) ? cifra : 0);
  }, 0);
  const actuales = {};
  const maximos = Object.keys(base).filter((k) => k.endsWith('_max'));
  for (const k of maximos) {
    const maximo = Math.max(0, numeroBase(k) + bonus(k) + extraDeArtefactos(k.slice(0, -4)) + ajuste(k));
    const recurso = k.slice(0, -4);
    actuales[recurso] = Math.min(maximo, Math.max(0, maximo + ajuste(recurso)));
    actuales[k] = maximo;
  }
  const armas = objetos
    .map(({ entrada }) => cifraDeArma(entrada))
    .filter((v) => v !== null);
  const hayAtaque = Object.hasOwn(base, 'ataque_dados') || armas.length > 0
    || objetos.some(({ entrada }) => esEntero(entrada.penalizacion_ataque_dados) || esEntero(entrada.bonus?.ataque_dados));
  if (hayAtaque) {
    const mejor = armas.length ? Math.max(...armas) : numeroBase('ataque_dados');
    const bruto = Math.max(numeroBase('ataque_dados'), mejor);
    // Un escudo pesado solo lastra armas de 2 dados o más (carta del Escudo Vikingo; el motor hace lo mismo).
    const lastre = bruto >= 2 ? Math.min(bruto - 1, sumaCampo('penalizacion_ataque_dados')) : 0;
    actuales.ataque_dados = Math.max(0, bruto - lastre + bonus('ataque_dados') + ajuste('ataque_dados'));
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
