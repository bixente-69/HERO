import { parseRango, nombreCasilla } from './nucleo/coordenadas.js';
import { clonar, normalizarEstado } from './nucleo/estado.js';
import { DocumentoInvalido } from './nucleo/errores.js';

function entradasCatalogo(catalogo) {
  const entradas = [];
  for (const nombre of Object.keys(catalogo ?? {}).sort()) {
    if (nombre === 'efectos_motor') continue;
    for (const id of Object.keys(catalogo[nombre] ?? {}).sort()) {
      entradas.push([id, catalogo[nombre][id]]);
    }
  }
  return entradas;
}

function buscarCatalogo(catalogo, id) {
  for (const [idEntrada, entrada] of entradasCatalogo(catalogo)) {
    if (idEntrada === id) return entrada;
  }
  return null;
}

function claveNombre(texto) {
  return String(texto ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().replace(/\s+/g, ' ').toLowerCase();
}

export function hechizosDeMonstruo(paquete, entrada) {
  const fuente = paquete.catalogo?.hechizos;
  // El generador de paquetes (paquete_app.py) ya deja resueltos los ids en `hechizos_ids` (con repeticiones y los de la capa del usuario).
  if (Array.isArray(entrada?.hechizos_ids) && entrada.hechizos_ids.length) {
    const existe = (id) => (Array.isArray(fuente) ? fuente.some((e) => e?.id === id) : Object.hasOwn(fuente ?? {}, id));
    return entrada.hechizos_ids.filter((id) => typeof id === 'string' && existe(id)).map((ref) => ({ ref }));
  }
  if (!Array.isArray(entrada?.hechizos)) return [];
  const entradas = Array.isArray(fuente)
    ? fuente.map((e) => [e?.id, e])
    : Object.entries(fuente ?? {});
  const terror = entradas.filter(([, e]) => e?.tipo === 'terror');
  const resultado = [];
  for (const original of entrada.hechizos) {
    const texto = typeof original === 'string' ? original : original?.id;
    if (!texto) continue;
    const doble = /\(\s*dos\s+veces\s*\)\s*$/i.test(texto);
    const limpio = texto.replace(/\(\s*dos\s+veces\s*\)\s*$/i, '').trim();
    const clave = claveNombre(limpio);
    const hallado = terror.find(([id, e]) => id === limpio || claveNombre(e?.nombre) === clave
      || (Array.isArray(e?.alias) ? e.alias : [e?.alias]).some((a) => claveNombre(a) === clave));
    if (!hallado?.[0]) continue;
    resultado.push({ ref: hallado[0] });
    if (doble) resultado.push({ ref: hallado[0] });
  }
  return resultado;
}

/**
 * C1 (Luna, 09/12/2026): una Plaza cubre habitaciones y pasillos y «no tiene paredes»; el paquete lo dice con `plan.sin_muros: ["J7:Q13"]`.
 * Se quitan las paredes del tablero que quedan entre dos casillas de ese rectángulo (las de su contorno exterior se conservan).
 * `tablero` del paquete no se toca (sigue idéntico a board.json); solo la geometría de la partida.
 */
export function quitarMuros(geometria, rangos) {
  if (!geometria || !Array.isArray(rangos)) return geometria;
  for (const texto of rangos) {
    const r = parseRango(texto);
    if (!r) continue;
    // hwalls [c, r]: pared en el borde de arriba de la casilla (c, r); vwalls [c, r]: en el borde izquierdo.
    geometria.hwalls = (geometria.hwalls ?? []).filter(([c, f]) => !(c >= r.c1 && c <= r.c2 && f > r.r1 && f <= r.r2));
    geometria.vwalls = (geometria.vwalls ?? []).filter(([c, f]) => !(c > r.c1 && c <= r.c2 && f >= r.r1 && f <= r.r2));
  }
  return geometria;
}

const SECCION_CLAVES_QUEST = { trampa: 'traps', mueble: 'furniture', monstruo: 'monsters' };

function resolverKind(paquete, kind, clase, at) {
  const catalogo = paquete.catalogo ?? {};
  if (buscarCatalogo(catalogo, kind)) return kind;
  // A8r: el paquete dice a qué entrada del catálogo corresponde cada clave corta (`plan.app.claves_quest.traps.bloque = trampa_bloque_movedizo`)
  const explicito = paquete.plan?.app?.claves_quest?.[SECCION_CLAVES_QUEST[clase]]?.[kind];
  if (typeof explicito === 'string' && buscarCatalogo(catalogo, explicito)) return explicito;
  for (const [id, entrada] of entradasCatalogo(catalogo)) {
    const alias = entrada?.alias;
    if ((Array.isArray(alias) && alias.includes(kind)) || (typeof alias === 'string' && alias === kind)) {
      return id;
    }
  }
  if (clase === 'trampa') {
    const zona = (paquete.plan?.zonas ?? []).find((item) => item?.at === at);
    const deZona = zona?.contenido?.trampa;
    if (deZona && buscarCatalogo(catalogo, deZona)) return deZona;
    const prefijado = `trampa_${kind}`;
    if (buscarCatalogo(catalogo, prefijado)) return prefijado;
  }
  return kind;
}

function copiarDimensiones(origen, destino) {
  for (const campo of ['w', 'h', 'altura']) {
    if (origen?.[campo] !== undefined) destino[campo] = clonar(origen[campo]);
  }
  return destino;
}

function figurasDePersonajes(personajes, catalogo, aFiguraInicial) {
  return (personajes ?? []).map((personaje, indice) => {
    const idFigura = personaje?.figura?.id ?? personaje?.id ?? `h${indice + 1}`;
    let figura;
    if (personaje?.figura) {
      figura = clonar(personaje.figura);
    } else {
      if (typeof aFiguraInicial !== 'function') {
        throw new DocumentoInvalido(`No se puede convertir el personaje '${idFigura}' sin aFiguraInicial`);
      }
      figura = clonar(aFiguraInicial(personaje, idFigura, catalogo));
      if (!figura || typeof figura !== 'object' || Array.isArray(figura)) {
        throw new DocumentoInvalido(`aFiguraInicial no devolvió una figura para '${idFigura}'`);
      }
    }
    if (figura.id === undefined) figura.id = idFigura;
    if (figura.pos === undefined) figura.pos = null;
    return figura;
  });
}

function esObjetoPlano(valor) {
  return valor !== null && typeof valor === 'object' && !Array.isArray(valor);
}

/**
 * Cifras de un monstruo: las `stats` de su entrada de catálogo; si la entrada no las trae (jefes y enemigos con
 * nombre propio, hueco A7-3) las del plan con el mismo id (`plan.jefe` o `plan.enemigos[]`). Nunca se inventan.
 */
function cifrasDeMonstruo(paquete, ref, entrada) {
  if (esObjetoPlano(entrada.stats)) return entrada.stats;
  const plan = paquete.plan ?? {};
  const candidatos = [plan.jefe, ...(Array.isArray(plan.enemigos) ? plan.enemigos : [])];
  for (const candidato of candidatos) {
    if (esObjetoPlano(candidato) && candidato.id === ref && esObjetoPlano(candidato.stats)) {
      return candidato.stats;
    }
  }
  return null;
}

export const MODO_ALIADO_POR_DEFECTO = 'acompana'; // pendiente de confirmar

function listaPnj(paquete) {
  const pnj = paquete.plan?.pnj;
  if (!pnj) return [];
  if (Array.isArray(pnj)) return pnj.filter((p) => p && typeof p === 'object');
  if (typeof pnj === 'object') return [pnj];
  return [];
}

function figurasDeAliados(paquete) {
  const pnjs = listaPnj(paquete);
  if (pnjs.length === 0) return { aliados: [], indicesMonstruosOmitidos: new Set() };

  const indicesMonstruosOmitidos = new Set();
  const monstruos = paquete.quest?.monsters ?? [];
  const conteoIds = new Map();

  const aliados = pnjs.map((pnj) => {
    const at = pnj.at;
    const modo = pnj.modo ?? MODO_ALIADO_POR_DEFECTO;
    const idBase = pnj.id;
    const cuenta = (conteoIds.get(idBase) ?? 0) + 1;
    conteoIds.set(idBase, cuenta);
    const id = cuenta === 1 ? idBase : `${idBase}_${cuenta}`;

    let ref = resolverKind(paquete, idBase, 'monstruo', at);
    for (let i = 0; i < monstruos.length; i++) {
      if (indicesMonstruosOmitidos.has(i)) continue;
      const m = monstruos[i];
      const mRef = resolverKind(paquete, m.kind, 'monstruo', m.at);
      if (mRef === idBase && m.at === at) {
        indicesMonstruosOmitidos.add(i);
        ref = mRef;
        break;
      }
    }

    const entrada = buscarCatalogo(paquete.catalogo, ref);
    const stats = (esObjetoPlano(pnj.stats) ? pnj.stats : null)
      ?? (entrada ? cifrasDeMonstruo(paquete, ref, entrada) : null);

    const figura = {
      id,
      bando: 'aliado',
      ref,
      pos: at,
      oculto: true,
      comportamiento: modo,
    };
    if (pnj.no_objetivo === true) figura.no_objetivo = true;
    // A1b (M02): un PNJ puede traer sus propios dados de movimiento (Sir Ragnar, 1 dado rojo).
    if (Number.isInteger(pnj.movimiento_dados) && pnj.movimiento_dados >= 0) figura.movimiento_dados = pnj.movimiento_dados;

    const poner = (clave, valor) => {
      if (valor !== undefined && valor !== null) figura[clave] = clonar(valor);
    };

    if (stats) {
      poner('pc', stats.cuerpo);
      poner('ataque_dados', stats.ataque);
      poner('defensa_dados', stats.defensa);
      poner('movimiento', stats.movimiento);
      poner('pm', stats.mente);
    }
    if (entrada?.w !== undefined && entrada?.w !== null) figura.w = clonar(entrada.w);
    if (entrada?.h !== undefined && entrada?.h !== null) figura.h = clonar(entrada.h);

    return figura;
  });

  return { aliados, indicesMonstruosOmitidos };
}

function figurasDeMonstruos(paquete, indicesOmitidos = new Set()) {
  const figuras = [];
  (paquete.quest?.monsters ?? []).forEach((monstruo, indice) => {
    if (indicesOmitidos.has(indice)) return;
    const ref = resolverKind(paquete, monstruo.kind, 'monstruo', monstruo.at);
    const entrada = buscarCatalogo(paquete.catalogo, ref);
    if (!entrada) throw new DocumentoInvalido(`No existe la entrada de catálogo '${ref}'`);
    const ficha = cifrasDeMonstruo(paquete, ref, entrada);
    if (!ficha) {
      throw new DocumentoInvalido(`La entrada de catálogo '${ref}' no tiene stats`);
    }
    // 24/12/2026 (M12): la misión puede dar a un monstruo cifras propias, distintas de las de su ficha.
    const stats = esObjetoPlano(monstruo.stats) ? { ...ficha, ...monstruo.stats } : ficha;
    const figura = {
      id: `m${indice + 1}`,
      bando: 'monstruo',
      ref,
      pos: monstruo.at,
      pos_inicial: monstruo.at,
      oculto: true,
    };
    if (monstruo.en_espera === true) figura.en_espera = true; // no está en el tablero hasta que un suceso lo despierta
    const jefe = paquete.plan?.jefe;
    if (jefe?.id === monstruo.kind && jefe?.at === monstruo.at) figura.jefe = true;
    if ((paquete.plan?.jefes_extra ?? []).some((j) => j?.id === monstruo.kind && j?.at === monstruo.at)) figura.jefe_secundario = true; // R19
    // A7-5: una cifra desconocida (null) no se copia: la clave se omite en vez de dejar un null que incumple el esquema.
    const poner = (clave, valor) => {
      if (valor !== undefined && valor !== null) figura[clave] = clonar(valor);
    };
    poner('pc', stats.cuerpo);
    poner('ataque_dados', stats.ataque);
    poner('defensa_dados', stats.defensa);
    poner('movimiento', stats.movimiento);
    if (entrada.w !== undefined) figura.w = clonar(entrada.w);
    if (entrada.h !== undefined) figura.h = clonar(entrada.h);
    poner('pm', stats.mente);
    if (Object.hasOwn(monstruo, 'hechizos')) figura.hechizos = clonar(monstruo.hechizos);
    else {
      const hechizos = hechizosDeMonstruo(paquete, entrada);
      if (hechizos.length) figura.hechizos = hechizos;
    }
    figuras.push(figura);
  });
  return figuras;
}

function casillasBloqueadas(quest) {
  const resultado = [];
  for (const pos of quest.blocked ?? []) {
    resultado.push({ id: `bq${resultado.length + 1}`, pos, revelada: false });
  }
  for (const bloqueada of quest.double_blocked ?? []) {
    const salida = {
      id: `bq${resultado.length + 1}`,
      pos: bloqueada.at,
      revelada: false,
    };
    if (bloqueada.w !== undefined) salida.w = bloqueada.w;
    if (bloqueada.h !== undefined) salida.h = bloqueada.h;
    resultado.push(salida);
  }
  let numeroRoca = 0;
  for (const rango of quest.rock ?? []) {
    const rect = parseRango(rango);
    if (!rect) throw new DocumentoInvalido(`Rango de roca inválido '${rango}'`);
    numeroRoca += 1;
    resultado.push({
      id: `roca${numeroRoca}`,
      pos: nombreCasilla(rect.c1, rect.r1),
      w: rect.c2 - rect.c1 + 1,
      h: rect.r2 - rect.r1 + 1,
      revelada: true,
    });
  }
  return resultado;
}

/**
 * Monstruo errante de la misión (24/12/2026): { id } o null si la misión no dice cuál es o no está en su catálogo. Si la ficha no trae
 * cifras pero la misión sí (como en `cifrasDeMonstruo`), van en `stats`. Sin cifras en ningún sitio no combate (el Fantasma de Ollar).
 */
export function erranteDePaquete(paquete) {
  const dato = paquete?.plan?.monstruo_errante;
  const id = typeof dato === 'string' ? dato : dato?.id;
  const entrada = id ? buscarCatalogo(paquete.catalogo ?? {}, id) : null;
  if (!entrada) return null;
  const stats = esObjetoPlano(entrada.stats) ? null : cifrasDeMonstruo(paquete, id, entrada);
  return stats ? { id, stats: clonar(stats) } : { id };
}

/**
 * 24/12/2026 (0.38.4, decidido por el usuario): la misión dice qué cartas lleva el mazo y el catálogo cuántas hay de cada una
 * (`cantidad`: 6 de Monstruo Errante, 3 de Poción Curativa…). Antes entraba una sola copia de cada. Si la misión ya repite una
 * carta, manda lo que dice la misión.
 */
export function cartasDeTesoro(paquete) {
  const lista = paquete?.plan?.app?.mazos?.tesoro;
  if (!Array.isArray(lista)) return [];
  const cartas = lista.filter((id) => typeof id === 'string' && id.length > 0);
  return cartas.flatMap((id) => {
    const cantidad = buscarCatalogo(paquete.catalogo ?? {}, id)?.cantidad;
    const veces = Number.isInteger(cantidad) && cantidad > 1 && cartas.filter((x) => x === id).length === 1 ? cantidad : 1;
    return Array(veces).fill(id);
  });
}

/**
 * 13/12/2026: el mazo de tesoro de la misión (`plan.app.mazos.tesoro`) entra en la partida sin barajar; se baraja con la
 * semilla al robar la primera carta. Antes la partida empezaba con `mazos: {}` y «Buscar tesoro» siempre salía vacío.
 */
export function mazosDePaquete(paquete) {
  const cartas = cartasDeTesoro(paquete);
  if (cartas.length === 0) return {};
  return { tesoro: { robo: cartas, descarte: [], barajado: false } };
}

export function nuevaPartida({ paquete, personajes, ajustes, semilla, aFiguraInicial } = {}) {
  if (!paquete || typeof paquete !== 'object' || Array.isArray(paquete)) {
    throw new DocumentoInvalido('Falta el paquete de misión');
  }
  const quest = paquete.quest ?? {};
  for (const momento of paquete.plan?.momentos ?? []) {
    for (const efecto of momento?.efectos ?? []) {
      if (efecto?.tipo === 'refuerzos' && !buscarCatalogo(paquete.catalogo ?? {}, efecto.kind)) {
        throw new DocumentoInvalido(`El refuerzo '${efecto.kind}' no existe en el catalogo del paquete`);
      }
    }
  }
  const objetivoPaquete = paquete.plan?.objetivo;
  if (!objetivoPaquete?.tipo) throw new DocumentoInvalido('Falta el objetivo de la misión');

  const objetivo = { tipo: objetivoPaquete.tipo, cumplido: false };
  if (objetivoPaquete.descripcion !== undefined) objetivo.descripcion = clonar(objetivoPaquete.descripcion);
  if (objetivoPaquete.donde !== undefined) objetivo.donde = clonar(objetivoPaquete.donde);
  // Campo misión 4: piezas que hay que llevar (arcones a la escalera); ver nucleo/carga.js.
  if (objetivoPaquete.transporte && typeof objetivoPaquete.transporte === 'object') objetivo.transporte = clonar(objetivoPaquete.transporte);
  // M10: otra forma de ganar (volver todos con el oro de la mina); ver nucleo/botin.js.
  if (objetivoPaquete.alternativa && typeof objetivoPaquete.alternativa === 'object') objetivo.alternativa = clonar(objetivoPaquete.alternativa);

  // M13 (24/12/2026): objeto que un héroe vivo tiene que sacar para ganar; ver nucleo/fin.js.
  if (typeof objetivoPaquete.llevar === 'string') objetivo.llevar = objetivoPaquete.llevar;

  const crearSecundario = (entrada, indice) => {
    const secundario = { id: entrada.id ?? `s${indice + 1}`, tipo: entrada.tipo, cumplido: false };
    if (entrada.descripcion !== undefined) secundario.descripcion = clonar(entrada.descripcion);
    if (entrada.donde !== undefined) secundario.donde = clonar(entrada.donde);
    return secundario;
  };

  const texto = paquete.texto ?? {};
  const datosTextos = {
    pergamino: clonar(texto.pergamino ?? null),
    notas: clonar(texto.notas ?? {}),
    historia: clonar(texto.historia ?? null),
    reglas_especiales: clonar(texto.reglas_especiales ?? null),
    cierre: clonar(texto.cierre ?? null),
  };

  const puertas = (quest.doors ?? []).map((puerta, indice) => ({
    id: `p${indice + 1}`,
    pos: puerta.at,
    borde: puerta.edge,
    estado: puerta.type === 'open' ? 'abierta' : (puerta.type === 'secret' ? 'secreta' : 'cerrada'),
    descubierta: false,
  }));
  const muebles = (quest.furniture ?? []).map((mueble, indice) => copiarDimensiones(mueble, {
    id: `mb${indice + 1}`,
    ref: resolverKind(paquete, mueble.kind, 'mueble', mueble.at),
    pos: mueble.at,
    revelado: false,
  }));
  const trampas = (quest.traps ?? []).map((trampa, indice) => ({
    id: `t${indice + 1}`,
    ref: resolverKind(paquete, trampa.kind, 'trampa', trampa.at),
    pos: trampa.at,
    descubierta: false,
    activada: false,
    ficha: false,
    desactivada: false,
    ...(trampa.regla ? { regla: trampa.regla } : {}), // R16 (M13): la misión cambia la regla de la carta
  }));

  const tablero = {
    puertas,
    muebles,
    casillas_bloqueadas: casillasBloqueadas(quest),
    trampas,
    objetos_suelo: [],
    reveladas: { habitaciones: [], casillas: [] },
  };
  // C1: una ficha sin escalera puede traer `stairs: []`, que no es una escalera.
  if (typeof quest.stairs?.at === 'string') {
    tablero.escalera = {
      pos: quest.stairs.at,
      w: quest.stairs.w ?? 2,
      h: quest.stairs.h ?? 2,
    };
  }
  if (paquete.plan?.inicio?.modo === 'entrada' && paquete.plan.inicio.at) {
    tablero.entrada = { pos: paquete.plan.inicio.at, borde: paquete.plan.inicio.borde };
  }
  if (paquete.plan?.salida?.at) {
    tablero.salida = { pos: paquete.plan.salida.at, borde: paquete.plan.salida.borde };
  }

  const { aliados, indicesMonstruosOmitidos } = figurasDeAliados(paquete);
  const monstruosIniciales = figurasDeMonstruos(paquete, indicesMonstruosOmitidos);
  if (objetivo.tipo === 'limpiar') objetivo.monstruos = monstruosIniciales.map((f) => f.id);
  const secundariosPaquete = paquete.plan?.objetivos_secundarios;
  const secundarios = Array.isArray(secundariosPaquete)
    ? secundariosPaquete.map(crearSecundario)
    : null;
  for (const secundario of secundarios ?? []) {
    if (secundario.tipo === 'limpiar') secundario.monstruos = monstruosIniciales.map((f) => f.id);
  }

  const errante = erranteDePaquete(paquete);
  const catalogo = clonar(paquete.catalogo);
  if (errante?.stats) buscarCatalogo(catalogo, errante.id).stats = errante.stats;

  const estado = {
    formato: 'deshero_estado',
    version: 1,
    sistema: paquete.sistema,
    ajustes: {
      dados_heroes: 'mesa',
      zargon_auto: true,
      zargon_persigue_tras_atacar: true,
      ...clonar(paquete.ajustes ?? {}),
      ...clonar(ajustes ?? {}),
    },
    rng: { semilla: semilla ?? paquete.peticion?.semilla ?? 1, contador: 0 },
    mision: {
      id: paquete.id,
      titulo: paquete.titulo ?? null,
      estado: 'preparacion',
      objetivo,
      ...(paquete.plan?.inicio !== undefined && paquete.plan?.inicio !== null
        ? { inicio: clonar(paquete.plan.inicio) }
        : {}),
      ...(Array.isArray(paquete.plan?.momentos)
        ? { momentos: clonar(paquete.plan.momentos), momentos_hechos: [] }
        : {}),
      ...(secundarios !== null ? { secundarios } : {}),
      ...(paquete.plan?.fin_al_cumplir === true ? { fin_al_cumplir: true } : {}),
      ...(paquete.plan?.salida_directa === false ? { salida_directa: false } : {}),
      ...(errante ? { monstruo_errante: errante.id } : {}),
    },
    datos: {
      geometria: quitarMuros(clonar(paquete.tablero), paquete.plan?.sin_muros),
      catalogo,
      textos: datosTextos,
      ...(paquete.plan?.recompensa !== undefined && paquete.plan?.recompensa !== null
        ? { recompensa: clonar(paquete.plan.recompensa) }
        : {}),
    },
    tablero,
    figuras: [
      ...figurasDePersonajes(personajes, paquete.catalogo, aFiguraInicial),
      ...aliados,
      ...monstruosIniciales,
    ],
    turno: {
      fase: 'preparacion',
      ronda: 1,
      actor: null,
      orden: [],
      jugaron: [],
      monstruos_activados: [],
      movimiento: { total: null, restante: 0, casillas_gastadas: 0, estado: 'sin_empezar' },
      accion_usada: false,
      accion: null,
      declaraciones: [],
    },
    pendiente: null,
    mazos: mazosDePaquete(paquete),
    exploraciones: [],
    fin: null,
  };
  return normalizarEstado(estado);
}
