/**
 * 07_JUGAR/controlador/pendientes.js
 * Tratamiento de acciones pendientes (tiradas de dados y elecciones).
 * Lógica pura, sin DOM, sin reloj, sin dependencias, sin node:.
 */

export const CARAS_COMBATE = ['calavera', 'escudo_blanco', 'escudo_negro'];
export const CARAS_MOVIMIENTO = [1, 2, 3, 4, 5, 6];

const RE_CASILLA = /^[A-Z][1-9][0-9]?$/;

/**
 * Describe de forma limpia la acción pendiente del estado.
 * Nunca expone contexto interno.
 * @param {object} estado - Estado de la partida.
 * @returns {object|null} Descripción del pendiente o null si no hay nada pendiente.
 */
export function describirPendiente(estado) {
  const p = estado?.pendiente;
  if (!p || typeof p !== 'object') return null;

  if (p.tipo === 'tirada') {
    const dados = p.dados ?? {};
    const pide = [];
    const combate = typeof dados.combate === 'number' && dados.combate > 0 ? dados.combate : 0;
    const movimiento = typeof dados.movimiento === 'number' && dados.movimiento > 0 ? dados.movimiento : 0;

    if (combate > 0) {
      pide.push({ dado: 'combate', cantidad: combate });
    }
    if (movimiento > 0) {
      pide.push({ dado: 'movimiento', cantidad: movimiento });
    }

    const total = combate + movimiento;
    return {
      tipo: 'tirada',
      para: p.para,
      // la cura de una poción se tira con el mismo tipo de pendiente que las trampas: la pantalla necesita saber qué decir
      ...(p.contexto?.continuar?.operacion === 'curar' ? { texto: 'cura_dados' } : {}),
      // un suceso de la misión pide sus dados antes de contarse: la pantalla dice cuál es
      ...(p.para === 'suceso' && p.contexto?.titulo ? { suceso: p.contexto.titulo } : {}),
      actor: p.actor,
      pide,
      total,
      caras: {
        combate: [...CARAS_COMBATE],
        movimiento: [...CARAS_MOVIMIENTO],
      },
    };
  }

  if (p.tipo === 'eleccion') {
    const opciones = (p.opciones ?? []).map((opt) => {
      const id = typeof opt === 'string' ? opt : opt?.id;
      const etiqueta = (typeof opt === 'object' && opt?.etiqueta !== undefined) ? opt.etiqueta : null;
      const es_casilla = typeof id === 'string' && RE_CASILLA.test(id);
      return { id, etiqueta, es_casilla };
    });

    return {
      tipo: 'eleccion',
      para: p.para,
      actor: p.actor,
      opciones,
      ...(p.contexto?.pregunta ? { aviso: p.contexto.pregunta } : {}),
    };
  }

  return null;
}

/**
 * Construye la acción aportar_tirada a partir del pendiente y los resultados introducidos.
 * @param {object} pendiente - Objeto devuelto por describirPendiente (de tipo 'tirada').
 * @param {Array} resultados - Lista con los valores de las caras aportadas en el orden de pide expandido.
 * @returns {object} Acción aportar_tirada.
 */
export function respuestaTirada(pendiente, resultados) {
  if (!pendiente || pendiente.tipo !== 'tirada') {
    throw new Error('El pendiente no es una tirada válida');
  }
  if (!Array.isArray(resultados)) {
    throw new Error('Los resultados deben proporcionarse como una lista');
  }

  const dadosEsperados = [];
  for (const item of pendiente.pide ?? []) {
    for (let i = 0; i < item.cantidad; i++) {
      dadosEsperados.push(item.dado);
    }
  }

  if (resultados.length !== dadosEsperados.length) {
    throw new Error(`Se esperaban ${dadosEsperados.length} dados y se recibieron ${resultados.length}`);
  }

  const dados = [];
  for (let i = 0; i < dadosEsperados.length; i++) {
    const tipoDado = dadosEsperados[i];
    const entrada = resultados[i];
    const valor = (typeof entrada === 'object' && entrada !== null && entrada.resultado !== undefined)
      ? entrada.resultado
      : entrada;

    if (tipoDado === 'combate') {
      if (!CARAS_COMBATE.includes(valor)) {
        throw new Error(`Cara de combate no válida: '${valor}'`);
      }
      dados.push({ dado: 'combate', resultado: valor });
    } else if (tipoDado === 'movimiento') {
      const num = Number(valor);
      if (!Number.isInteger(num) || !CARAS_MOVIMIENTO.includes(num)) {
        throw new Error(`Cara de movimiento no válida: '${valor}'`);
      }
      dados.push({ dado: 'movimiento', resultado: num });
    }
  }

  return {
    tipo: 'aportar_tirada',
    actor: pendiente.actor,
    dados,
  };
}

/**
 * Construye la acción elegir a partir del pendiente y el identificador de la opción elegida.
 * @param {object} pendiente - Objeto devuelto por describirPendiente (de tipo 'eleccion').
 * @param {string} opcionId - Identificador de la opción seleccionada.
 * @returns {object} Acción elegir.
 */
export function respuestaEleccion(pendiente, opcionId) {
  if (!pendiente || pendiente.tipo !== 'eleccion') {
    throw new Error('El pendiente no es una elección válida');
  }
  const existe = (pendiente.opciones ?? []).some((opt) => opt.id === opcionId);
  if (!existe) {
    throw new Error(`La opción '${opcionId}' no está entre las opciones disponibles`);
  }

  return {
    tipo: 'elegir',
    actor: pendiente.actor,
    opcion: opcionId,
  };
}
