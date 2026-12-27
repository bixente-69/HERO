// textos.js — frases de la pantalla de Jugar (A7). Las plantillas viven en datos/frases.json (el que escribe `index.js` con configurar()).
// Sin DOM, sin red, sin node:. Un evento, motivo o clave desconocidos dan un texto genérico, nunca una excepción.
const INTERFAZ_DEFECTO = {
  vision_por_descubrir: 'Por descubrir',
  vision_descubierto: 'Descubierto',
  hallazgos_titulo: 'Hallazgos de la misión',
  hallazgos_vacio: 'Nadie ha encontrado nada.',
  pregunta_reparto_oro: '¿El oro encontrado se reparte a partes iguales entre los supervivientes o cada uno se queda con el suyo?',
  reparto_oro_equitativo: 'A partes iguales',
  reparto_oro_cada_uno: 'Cada uno el suyo',
  hallazgos_repartidos_equitativo: 'El oro encontrado se ha repartido a partes iguales entre los supervivientes.',
  hallazgos_repartidos_cada_uno: 'Cada uno se queda con el oro que ha encontrado.',
  bloque_para_jugadores: 'Para los jugadores',
  bloque_para_zargon: 'Para el Zargon (secreto)',
  bloque_lee_en_voz_alta: 'Lee en voz alta',
  bloque_aviso_zargon: 'No lo abras delante de los jugadores',
  bloque_reglas_especiales: 'Reglas especiales',
  bloque_cierre: 'Cierre',
  tiro_dificil_enemigo_delante: 'Un dado menos: hay un enemigo delante',
  tiro_dificil_medio_cuerpo: 'Un dado menos: solo asoma medio cuerpo',
  tiro_dificil_ambos: 'Un dado menos: hay un enemigo delante y solo asoma medio cuerpo',
};

let FRASES = {
  eventos: {},
  motivos: {},
  pendientes: {},
  acciones: {},
  modalidades: {},
  ocultos: [],
  interfaz: { ...INTERFAZ_DEFECTO },
};

/** Instala las frases (el contenido de datos/frases.json). Acepta null/undefined para volver a vacío. */
export function configurar(frases) {
  FRASES = {
    eventos: {},
    motivos: {},
    pendientes: {},
    acciones: {},
    modalidades: {},
    ocultos: [],
    interfaz: { ...INTERFAZ_DEFECTO },
    ...(frases && typeof frases === 'object' ? {
      ...frases,
      interfaz: {
        ...INTERFAZ_DEFECTO,
        ...(frases.interfaz || {}),
      },
    } : {}),
  };
}

export function frasesActuales() {
  return FRASES;
}

const MARCADOR = /\{(nombre:)?([a-z_]+)\}/g;

function obtenerNumero(evento) {
  if (!evento || typeof evento !== 'object') return null;
  const campos = ['dano', 'cantidad', 'gastadas', 'casillas', 'acciones_deshechas', 'pc_restaurados', 'total'];
  for (const c of campos) {
    if (typeof evento[c] === 'number') return evento[c];
    if (typeof evento[c] === 'string' && /^-?\d+$/.test(evento[c])) return Number(evento[c]);
  }
  return null;
}

function seleccionarPlantilla(plantilla, evento) {
  if (typeof plantilla === 'string') return plantilla;
  if (!plantilla || typeof plantilla !== 'object') return null;

  // 1. Selector por motivo si el evento tiene motivo
  if (evento?.motivo && typeof evento.motivo === 'string' && Object.prototype.hasOwnProperty.call(plantilla, evento.motivo)) {
    return plantilla[evento.motivo];
  }

  // Selector por clave/despues (ej. ajuste_cambiado con despues: 'app' | 'mesa')
  if (evento?.clave && typeof plantilla[evento.clave] === 'object' && plantilla[evento.clave] !== null) {
    const sub = plantilla[evento.clave];
    if (evento.despues && Object.prototype.hasOwnProperty.call(sub, evento.despues)) {
      return sub[evento.despues];
    }
  }
  if (evento?.despues && typeof evento.despues === 'string' && Object.prototype.hasOwnProperty.call(plantilla, evento.despues)) {
    return plantilla[evento.despues];
  }

  // 2. Selector numérico (cero, uno, otro)
  const num = obtenerNumero(evento);
  if (num !== null) {
    if (num === 0 && 'cero' in plantilla) return plantilla.cero;
    if (num === 1 && 'uno' in plantilla) return plantilla.uno;
    if ('otro' in plantilla) return plantilla.otro;
  }

  // 3. Fallback a defecto o primer valor
  if ('defecto' in plantilla) return plantilla.defecto;
  if ('otro' in plantilla) return plantilla.otro;
  const primerValor = Object.values(plantilla)[0];
  return typeof primerValor === 'string' ? primerValor : null;
}

function aTexto(valor, resolver, esNombre, campo) {
  if (valor === null || valor === undefined) return '';
  if (Array.isArray(valor)) {
    if (campo === 'dados' && valor.length === 0) return 'los dados';
    return valor.map((x) => aTexto(x, resolver, esNombre, campo)).filter((x) => x !== '').join(', ');
  }
  if (typeof valor === 'object') {
    if ('resultado' in valor) {
      const cara = String(valor.resultado);
      return t(`caras_${cara}`, {}, cara);
    }
    if ('figura' in valor && 'pos' in valor) {
      return aTexto(valor.figura, resolver, true, 'figura');
    }
    return Object.values(valor).map((x) => aTexto(x, resolver, false, campo)).filter((x) => x !== '').join(' ');
  }

  // Tablas de traducción específicas por campo
  if (campo === 'modalidad') {
    if (FRASES.modalidades && Object.prototype.hasOwnProperty.call(FRASES.modalidades, valor)) {
      return FRASES.modalidades[valor];
    }
    return '';
  }

  if (campo === 'motivo') {
    return textoMotivo(valor);
  }

  if (campo === 'que' && FRASES.que && Object.prototype.hasOwnProperty.call(FRASES.que, valor)) {
    return FRASES.que[valor];
  }

  if (campo === 'declaracion' && FRASES.declaraciones && Object.prototype.hasOwnProperty.call(FRASES.declaraciones, valor)) {
    return FRASES.declaraciones[valor];
  }

  if (campo === 'tipo_trampa' && FRASES.trampas && Object.prototype.hasOwnProperty.call(FRASES.trampas, valor)) {
    return FRASES.trampas[valor];
  }

  if (campo === 'para' && FRASES.para && Object.prototype.hasOwnProperty.call(FRASES.para, valor)) {
    return FRASES.para[valor];
  }

  if (campo === 'resultado' && FRASES.resultados && Object.prototype.hasOwnProperty.call(FRASES.resultados, valor)) {
    return FRASES.resultados[valor];
  }

  if (campo === 'hallazgo' && FRASES.hallazgos && Object.prototype.hasOwnProperty.call(FRASES.hallazgos, valor)) {
    return FRASES.hallazgos[valor];
  }

  const texto = String(valor);
  const esActor = esNombre || ['actor', 'objetivo', 'figura', 'heroe', 'monstruo', 'defensor', 'atacante', 'personaje', 'aliado'].includes(campo);
  if (esActor && typeof resolver === 'function') {
    const res = resolver(texto);
    if (res !== null && res !== undefined) return String(res);
  }

  return texto.includes('_') ? texto.replace(/_/g, ' ') : texto;
}

function rellenar(plantilla, datos, resolver) {
  return String(plantilla).replace(MARCADOR, (_, nombre, campo) => {
    let valor = datos?.[campo];
    if (valor === undefined || valor === null) {
      if (campo === 'gastadas' && datos?.casillas !== undefined) valor = datos.casillas;
      else if (campo === 'casillas' && datos?.gastadas !== undefined) valor = datos.gastadas;
      else if (campo === 'figura' && datos?.actor) valor = datos.actor;
      else if (campo === 'actor' && datos?.figura) valor = datos.figura;
      else if (campo === 'heroe' && (datos?.actor || datos?.figura)) valor = datos.actor || datos.figura;
      else if (campo === 'nombre') {
        valor = datos?.heroe ?? datos?.actor ?? datos?.figura ?? datos?.aliado;
        if (valor === undefined && datos?.tipo === 'mision_terminada' && datos?.motivo === 'aliado_muerto') {
          valor = typeof resolver === 'function' ? (resolver('aliado_muerto') || resolver('aliado')) : null;
        }
      }
    }
    return aTexto(valor, resolver, Boolean(nombre), campo);
  });
}

// C1: hay misiones que no empiezan o no acaban en la escalera, sino en puertas del borde del tablero.
let entradaPorPuerta = false;
let salidaPorPuerta = false;
export function usarPuertasDelBorde({ entrada = false, salida = false } = {}) {
  entradaPorPuerta = Boolean(entrada);
  salidaPorPuerta = Boolean(salida);
}
/** Cambia «escalera» por la puerta que toque en la misión que se está jugando. Solo para frases de la app, no para textos de la historia. */
export function segunTablero(texto) {
  if (typeof texto !== 'string') return texto;
  let t2 = texto;
  if (entradaPorPuerta) {
    t2 = t2.replace(/(entra|entran|entrará|entrarán) por la escalera/g, '$1 por la puerta de entrada')
      .replace(/sitio( libre)? en la escalera/g, 'sitio$1 junto a la puerta de entrada');
  }
  if (salidaPorPuerta) t2 = t2.replace(/la escalera/g, 'la puerta de salida').replace(/La escalera/g, 'La puerta de salida');
  return t2;
}

/** Frase legible de un evento del motor. `resolverNombre(id)` traduce ids de figura o de catálogo a su nombre. */
export function frase(evento, resolverNombre) {
  const tipo = evento?.tipo;
  const nombre = aTexto(evento?.nombre ?? evento?.heroe ?? evento?.actor ?? evento?.figura, resolverNombre, true, 'heroe');
  if (tipo === 'heroe_en_espera') return segunTablero(`${nombre} espera fuera: entrará por la escalera cuando haya sitio`);
  if (tipo === 'heroe_entra') return segunTablero(`${nombre} entra por la escalera`);
  if (tipo === 'hechizos_asignados' && evento.nota === 'Anillo de Hechizos') {
    return `${nombre} guarda ${aTexto(evento.hechizos?.[0], resolverNombre, true, 'hechizo')} en el Anillo de Hechizos: podrá lanzarlo dos veces en esta misión.`;
  }
  if (tipo === 'heroe_sin_sitio') return segunTablero(`${nombre} espera sitio en la escalera`);
  if (tipo === 'prueba_de_puerta' && evento?.salida) {
    const saca = `saca ${(evento.dados ?? []).reduce((a, b) => a + b, 0)}`;
    return evento.resultado ? `${nombre} ${saca} y abre la puerta de salida: queda abierta para todos` : `${nombre} ${saca} y no consigue abrir la puerta de salida: acaba su turno`;
  }
  if (tipo === 'prueba_de_puerta') return evento?.resultado ? `${nombre} fuerza la puerta atrancada y la abre` : `${nombre} no consigue mover la puerta atrancada`;
  if (tipo === 'heroe_sale') return `${nombre} sale de la partida ${evento?.cobra ? 'y cobra su parte' : 'sin recompensa'}`;
  if (tipo === 'mision_terminada' && evento?.motivo === 'todos_salieron') return 'Todos los héroes han salido de la partida';
  // 10/12/2026: una búsqueda sin hallazgos lo dice claro y explica el alcance (sala entera o tramo de pasillo visto).
  // 27/12/2026: en sala, diferencia si descubre algo o si es trampas (texto neutro) o puertas secretas.
  if (tipo === 'busqueda_realizada' && Array.isArray(evento?.hallazgos) && evento.hallazgos.length === 0
    && (evento.que === 'puertas_secretas' || evento.que === 'puertas secretas' || evento.que === 'trampas')) {
    const que = evento.que === 'trampas' ? 'trampas' : 'puertas secretas';
    if (!evento.zona) {
      return `${nombre} busca ${que} en el tramo de pasillo que ve desde su casilla y no encuentra ninguna.`;
    }
    if (evento.descubre_algo) {
      return `${nombre} busca ${que} por toda la sala y descubre algo.`;
    }
    if (que === 'trampas') {
      return `${nombre} busca trampas por toda la sala y no ve ninguna. La sala queda revisada.`;
    }
    return `${nombre} busca puertas secretas por toda la sala y no encuentra ninguna.`;
  }
  if (tipo === 'tesoro_encontrado' && evento.hallazgo === 'vacio') return `${nombre} no encuentra nada.`;
  // 27/12/2026: momento sin título pero con texto muestra Historia: {texto}; sin ambos queda vacío.
  if (tipo === 'momento') {
    const titulo = typeof evento?.titulo === 'string' ? evento.titulo.trim() : '';
    const texto = typeof evento?.texto === 'string' ? evento.texto.trim() : '';
    if (!titulo) return texto ? `Historia: ${texto}` : '';
  }
  const plantillaRaw = FRASES.eventos?.[tipo];
  if (!plantillaRaw) {
    return tipo ? `Ha ocurrido: ${String(tipo).replace(/_/g, ' ')}.` : 'Ha ocurrido algo.';
  }
  const plantilla = seleccionarPlantilla(plantillaRaw, evento);
  if (typeof plantilla !== 'string') {
    return tipo ? `Ha ocurrido: ${String(tipo).replace(/_/g, ' ')}.` : 'Ha ocurrido algo.';
  }
  let datos = evento;
  if (tipo === 'mision_terminada' && evento?.motivo === 'aliado_muerto' && !evento?.nombre) {
    const nom = typeof resolverNombre === 'function' ? (resolverNombre('aliado_muerto') || resolverNombre('aliado')) : null;
    datos = { ...evento, nombre: nom || 'El aliado' };
  }
  return rellenar(segunTablero(plantilla), datos, resolverNombre)
    .replace(/\s+/g, ' ')
    .replace(/\s+\./g, '.')
    .replace(/\s+,/g, ',')
    .trim();
}

export function textoMotivo(motivo, detalle) {
  if (!motivo) return '';
  // La historia dice por qué está sellada esa puerta.
  if (motivo === 'puerta_sellada' && typeof detalle === 'string' && detalle.trim()) return detalle;
  if (motivo === 'heroe_sin_posicion') return 'Hay un héroe sin casilla de salida: hay que colocarlo antes de empezar.';
  if (motivo === 'escalera_sin_sitio') return segunTablero('No hay sitio libre en la escalera para empezar la misión.');
  const texto = FRASES.motivos?.[motivo];
  if (typeof texto === 'string') return segunTablero(texto);
  return 'No se puede hacer eso ahora.';
}

export function textoPendiente(para, heroe) {
  const texto = FRASES.pendientes?.[para];
  if (typeof texto === 'string') return texto.replace('{heroe}', () => heroe || 'este héroe');
  return para ? `Pendiente: ${String(para).replace(/_/g, ' ')}.` : 'Pendiente de resolver.';
}

export function etiquetaAccion(tipo) {
  const texto = FRASES.acciones?.[tipo];
  if (typeof texto === 'string') return texto;
  return tipo ? String(tipo).replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()) : '';
}

/** Texto de interfaz por clave; `datos` rellena {n}, {nombre}, {total}, {cantidad}; `defecto` si la clave no existe. */
export function t(clave, datos = {}, defecto) {
  const texto = FRASES.interfaz?.[clave];
  if (typeof texto === 'string') return rellenar(segunTablero(texto), datos, null).replace(/\{[a-z_]+\}/g, '').replace(/\s+/g, ' ').trim();
  return defecto !== undefined ? segunTablero(defecto) : String(clave ?? '').replace(/_/g, ' ');
}

/** T8: texto del aviso al confirmar la salida por la escalera (cobra o no, y secundarios sin cumplir). */
export function textoSalidaConfirmacion({ nombre, principalCumplido, secundariosPendientes = 0 } = {}) {
  const principal = principalCumplido
    ? `${nombre} sale de la partida y cobra su parte de la recompensa.`
    : `${nombre} sale de la partida SIN recompensa: falta cumplir el objetivo principal.`;
  if (!(secundariosPendientes > 0)) return principal;
  const n = secundariosPendientes;
  const cuantos = n === 1 ? '1 objetivo secundario' : `${n} objetivos secundarios`;
  return `${principal} Sale sin cumplir ${cuantos} y sin opción de mayores recompensas.`;
}

/** T8: aviso al terminar la misión cuando todos han salido sin cumplir el objetivo principal. */
export function textoAvisoFinSinPrincipal(principalCumplido) {
  return principalCumplido ? '' : 'Sin cumplir el objetivo principal, esta partida no da recompensas.';
}

export function textoAvisoMover(motivo) {
  if (!motivo) return '';
  if (typeof motivo === 'string') return motivo;
  if (motivo.mensaje) return motivo.mensaje;
  if (motivo.tipo === 'ocupada') {
    return t('aviso_mover_ocupada', { nombre: motivo.figura }, `Ahí está ${motivo.figura}. No puedes acabar tu movimiento encima de otra figura.`);
  }
  if (motivo.tipo === 'lejos') {
    if (motivo.n != null) {
      return t('aviso_mover_lejos', { n: motivo.n, m: motivo.m }, `Está a ${motivo.n} casillas y te quedan ${motivo.m}.`);
    }
    return t('aviso_mover_lejos_sin_n', { m: motivo.m }, `Te quedan ${motivo.m} casillas de movimiento y esa queda más lejos.`);
  }
  if (motivo.tipo === 'sin_camino') {
    return t('aviso_mover_sin_camino', {}, 'No hay camino hasta ahí.');
  }
  if (motivo.tipo === 'por_descubrir') {
    return t('aviso_mover_por_descubrir', {}, 'No puedes ir ahí.');
  }
  return '';
}
