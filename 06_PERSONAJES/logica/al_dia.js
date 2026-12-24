// al_dia.js — R14 (23/12/2026): los héroes de antes pasan una sola vez a «un objeto por hueco». Lógica pura.
import { ponerEquipoAlDia } from '../../05_NUCLEO/src/huecos.js';
import { dadosParaOrdenar } from '../calculo/ataque_ficha.js';
import { buscarEntrada } from '../calculo/catalogo.js';
import { claseAdmite } from '../calculo/equipo.js';
import { recalcular } from '../calculo/recalcular.js';
import { clonar, esEntero } from './util.js';

/**
 * Tras cambiar lo puesto, deja el Cuerpo y la Mente como estaban, sin pasar del máximo nuevo: quitarse un anillo recorta (nunca deja
 * a 0 por eso) y ponérselo sube el máximo, pero no cura. Escribe en `personaje.caracteristicas.ajustes` y devuelve el recalculado.
 */
export function conservarPuntos(antes, personaje, catalogo) {
  const copia = clonar(personaje);
  copia.caracteristicas.ajustes ??= {};
  const ajustes = copia.caracteristicas.ajustes;
  const nuevos = recalcular(copia, catalogo).caracteristicas.actuales;
  for (const k of ['pc', 'pm']) {
    const maximo = nuevos[`${k}_max`];
    if (!esEntero(antes?.[k]) || !esEntero(maximo) || antes[`${k}_max`] === maximo) continue;
    const queda = Math.max(antes[k] > 0 ? Math.min(1, maximo) : 0, Math.min(antes[k], maximo));
    if (queda === maximo) delete ajustes[k];
    else ajustes[k] = queda - maximo;
  }
  return recalcular(copia, catalogo);
}

const hayCatalogo = (catalogo) => Boolean(catalogo && typeof catalogo === 'object' && Object.keys(catalogo.equipo ?? {}).length > 0);

/**
 * Pone al día un héroe guardado antes de R14 (marca `huecos_al_dia`): en cada hueco se queda lo de más dados y lo demás va a la
 * mochila; lo que daba Cuerpo o Mente desde la mochila se pone si su hueco está libre. La segunda vez no cambia nada.
 * @returns {{ personaje: object, cambia: boolean, guardados: string[], puestos: string[] }}
 */
export function ponerHuecosAlDia(personaje, catalogo) {
  if (!personaje?.caracteristicas || personaje.huecos_al_dia === true || !hayCatalogo(catalogo)) {
    return { personaje, cambia: false, guardados: [], puestos: [] };
  }
  const { equipo, guardados, puestos } = ponerEquipoAlDia(personaje.equipo, (ref) => buscarEntrada(catalogo, ref), {
    dados: dadosParaOrdenar(personaje),
    admite: (_entrada, ref) => claseAdmite(personaje, ref, catalogo),
  });
  const copia = clonar(personaje);
  if (Array.isArray(personaje.equipo)) copia.equipo = equipo;
  copia.huecos_al_dia = true;
  // Quien estaba entero sigue entero con el máximo que le quede; quien estaba herido conserva lo que tenía.
  const antes = {};
  for (const k of ['pc', 'pm']) {
    if (!esEntero(copia.caracteristicas.ajustes?.[k])) continue;
    antes[k] = copia.caracteristicas.actuales?.[k];
    antes[`${k}_max`] = copia.caracteristicas.actuales?.[`${k}_max`];
  }
  return { personaje: conservarPuntos(antes, copia, catalogo), cambia: true, guardados, puestos };
}
