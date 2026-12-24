import { esEntero } from '../logica/util.js';
import { puntosQueDa } from '../../05_NUCLEO/src/huecos.js';
import { ataquesDeFicha, efectosEquipo } from './ataque_ficha.js';
import { recalcular } from './recalcular.js';

/**
 * Calcula el desglose detallado de cada característica visible (§11).
 * Invariante: La suma de los `valor` de `partes` es siempre `total`,
 * y `total` es `recalcular(personaje, catalogo).caracteristicas.actuales[clave]`.
 *
 * @param {object} personaje - Hoja del personaje.
 * @param {object} catalogo - Catálogo de juego.
 * @returns {object} Mapa de clave a { total, partes: [{ texto, valor }] }.
 */
export function desglose(personaje, catalogo) {
  const recalculado = recalcular(personaje, catalogo);
  const actuales = recalculado?.caracteristicas?.actuales ?? {};
  const base = personaje?.caracteristicas?.base ?? {};
  const ajustes = personaje?.caracteristicas?.ajustes ?? {};
  const { objetos, mejorArma } = efectosEquipo(personaje, catalogo);

  const numeroBase = (k) => (esEntero(base[k]) ? base[k] : 0);
  const ajuste = (k) => (esEntero(ajustes[k]) ? ajustes[k] : 0);

  const resultado = {};

  for (const clave of Object.keys(actuales)) {
    const total = actuales[clave];
    const partes = [];

    if (Object.hasOwn(actuales, `${clave}_max`)) {
      // Recurso dependiente de un máximo (e.g. pc, pm)
      const maximoValor = actuales[`${clave}_max`];
      partes.push({ texto: 'Máximo', valor: maximoValor });

      const aj = ajuste(clave);
      if (aj !== 0) {
        partes.push({ texto: 'Daño o ajuste', valor: aj });
      }

      const suma = maximoValor + aj;
      if (total !== suma) {
        partes.push({ texto: 'Recorte', valor: total - suma });
      }
    } else {
      if (clave === 'ataque_dados') {
        // La cifra única es la del arma en la mano (ver `recalcular`): sus partes son las de `ataquesDeFicha`.
        const { cerca, lejos } = ataquesDeFicha(personaje, catalogo);
        const ataque = lejos && objetos.find((o) => o.ref === mejorArma)?.hueco === 'lejos' ? lejos : cerca;
        resultado[clave] = { total, partes: [{ texto: 'Carta', valor: ataque.base }, ...ataque.partes] };
        continue;
      }
      const vBase = numeroBase(clave);
      partes.push({ texto: 'Carta', valor: vBase });

      if (clave === 'pc_max' || clave === 'pm_max') {
        for (const { ref, entrada } of objetos) {
          const valor = puntosQueDa(entrada, ref)[clave.slice(0, -4)];
          if (valor !== 0) partes.push({ texto: entrada.nombre ?? ref, valor });
        }
      } else if (clave === 'defensa_dados') {
        for (const { ref, entrada } of objetos) {
          let aportacion = 0;
          if (esEntero(entrada.defensa_dados)) {
            aportacion += entrada.defensa_dados;
          } else if (esEntero(entrada.bonus?.defensa_dados)) {
            aportacion += entrada.bonus.defensa_dados;
          }
          if (aportacion !== 0) {
            partes.push({ texto: entrada.nombre ?? ref, valor: aportacion });
          }
        }
      } else {
        for (const { ref, entrada } of objetos) {
          const b = esEntero(entrada.bonus?.[clave]) ? entrada.bonus[clave] : 0;
          if (b !== 0) {
            partes.push({ texto: entrada.nombre ?? ref, valor: b });
          }
        }
      }

      const aj = ajuste(clave);
      if (aj !== 0) {
        partes.push({ texto: 'Ajuste manual', valor: aj });
      }

      const suma = partes.reduce((acc, p) => acc + p.valor, 0);
      if (total !== suma) {
        // El tope de dados de movimiento lo pone un objeto (la Coraza): se dice cuál.
        const tope = clave === 'movimiento_dados' && total < suma
          ? objetos.find(({ entrada }) => entrada.dados_movimiento_max === total) : null;
        partes.push({ texto: tope ? (tope.entrada.nombre ?? tope.ref) : 'Recorte', valor: total - suma });
      }
    }

    resultado[clave] = { total, partes };
  }

  return resultado;
}
