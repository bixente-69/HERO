import { esEntero } from '../logica/util.js';
import { efectosEquipo, recalcular } from './recalcular.js';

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
      const vBase = numeroBase(clave);
      partes.push({ texto: 'Carta', valor: vBase });

      if (clave === 'ataque_dados') {
        let mejorArmaContada = false;
        for (const { ref, entrada } of objetos) {
          let aportacion = 0;
          if (!mejorArmaContada && ref === mejorArma && entrada.categoria === 'arma' && esEntero(entrada.ataque_dados)) {
            const aumento = entrada.ataque_dados - vBase;
            if (aumento > 0) aportacion += aumento;
            mejorArmaContada = true;
          }
          const bruto = Math.max(vBase, ...objetos.filter((o) => o.entrada.categoria === 'arma' && esEntero(o.entrada.ataque_dados)).map((o) => o.entrada.ataque_dados));
          if (esEntero(entrada.penalizacion_ataque_dados) && bruto >= 2) {
            aportacion -= entrada.penalizacion_ataque_dados;
          }
          if (!esEntero(entrada.ataque_dados) && esEntero(entrada.bonus?.ataque_dados)) {
            aportacion += entrada.bonus.ataque_dados;
          }
          if (aportacion !== 0) {
            partes.push({ texto: entrada.nombre ?? ref, valor: aportacion });
          }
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
        partes.push({ texto: 'Recorte', valor: total - suma });
      }
    }

    resultado[clave] = { total, partes };
  }

  return resultado;
}
