/**
 * 07_JUGAR/controlador/turno.js
 * Lógica pura del modelo del turno para la interfaz de DesHero (ESPECIFICACIÓN A8d §3-§5).
 * Módulo ES puro: sin DOM, sin reloj, sin dependencias, sin node:.
 */

const CATEGORIAS_USO_VALIDAS = new Set(['objeto', 'herramienta', 'reactivo']);

/**
 * Un objeto «se usa» (A8d, hueco A3e-3) si NO es arma, armadura ni poción (las pociones se beben: es una acción gratis)
 * y tiene un uso declarado en el catálogo (`uso`: una_vez, 5_usos…), se pierde al usarlo, o es un reactivo.
 * Capas, túnicas, catalizadores y herramientas pasivas no se «usan»: se llevan.
 */
export function esObjetoDeUso(entrada) {
  if (!entrada || typeof entrada !== 'object') return false;
  const cat = entrada.categoria;
  if (cat === 'arma' || cat === 'armadura' || cat === 'pocion' || cat === 'pergamino') return false;
  return cat === 'reactivo' || entrada.uso != null || entrada.se_pierde_al_usar === true;
}

const CLAVES_FIJAS_ACCION = [
  'atacar',
  'buscar_tesoro',
  'buscar_trampas',
  'buscar_puertas_secretas',
  'usar_objeto',
  'descansar',
];

const TIPOS_GRATIS_ORDENADOS = [
  'abrir_puerta',
  'abrir_puerta_secreta',
  'cerrar_puerta',
  'beber_pocion',
  'equipar',
  'dar_objeto',
  'recoger',
  'pasar_botin',
  'soltar_botin',
  'asignar_hechizos',
  'elegir_equipo',
];

const TIPOS_EXCLUIDOS = new Set([
  'mirar',
  'consultar',
  'corregir',
  'deshacer',
  'iniciar_mision',
  'terminar_movimiento',
  'activar_monstruo',
  'ejecutar_zargon',
  'colocar_monstruo',
  'cerrar_mision',
  'abandonar_mision',
  'salir_de_la_partida',
  'empezar_turno',
  'terminar_turno',
  'tirar_movimiento',
  'mover',
  'aportar_tirada',
  'elegir',
]);

/**
 * Construye el modelo del turno para la interfaz (contrato A8d §5).
 *
 * @param {Array<object>} lista - Lista de acciones disponibles (controlador.acciones().lista).
 * @param {object} situacion - Estado resumido de la partida (controlador.situacion()).
 * @param {object} [ayudas] - Funciones y datos auxiliares inyectados:
 *   {
 *     categoriaDe: (ref) => string|undefined,
 *     nombreDe: (ref) => string,
 *     listaJugador: Array<object>,
 *     heroes: Array<{ id: string, nombre: string }>
 *   }
 * @returns {object|null} Modelo del turno estructurado según A8d §5, o null si no aplica.
 */
export function construirModeloTurno(lista = [], situacion = {}, ayudas = {}) {
  if (!situacion) return null;
  if (situacion.hay_partida === false) return null;
  if (situacion.fase && situacion.fase !== 'heroes') return null;
  if (situacion.pendiente != null) return null;

  // Añadir índice original a cada elemento de lista
  const listaConIndice = (Array.isArray(lista) ? lista : []).map((it, idx) => ({
    ...it,
    indice: it.indice ?? idx,
  }));

  // Detectar actor y estado: 'elegir_heroe' (§1) vs 'turno'
  let listaEmpezar = [];
  if (
    Array.isArray(ayudas?.listaJugador) &&
    ayudas.listaJugador.some((it) => it.tipo === 'empezar_turno')
  ) {
    listaEmpezar = ayudas.listaJugador
      .map((it, idx) => ({ ...it, indice: it.indice ?? idx }))
      .filter((it) => it.tipo === 'empezar_turno');
  } else {
    listaEmpezar = listaConIndice.filter((it) => it.tipo === 'empezar_turno');
  }

  const actorTurno =
    situacion.turno?.actor ??
    (situacion.actor && situacion.actor !== 'jugador' ? situacion.actor : null);

  const esElegirHeroe = actorTurno == null && listaEmpezar.length > 0;

  const estado = esElegirHeroe ? 'elegir_heroe' : 'turno';
  const actor = esElegirHeroe ? null : (actorTurno ?? situacion.actor ?? null);

  let elegir = [];
  if (esElegirHeroe) {
    const heroesFuera = new Set(
      (ayudas?.heroes ?? []).filter((heroe) => heroe.fuera).map((heroe) => heroe.id)
    );
    const habilitados = listaEmpezar.filter((it) => {
      const heroeId = it.heroe ?? it.figura ?? it.personaje ?? it.objetivo ??
        (it.actor !== 'jugador' ? it.actor : null) ?? it.id ?? 'heroe';
      return it.habilitada && !heroesFuera.has(heroeId);
    });
    elegir = habilitados.map((it) => {
      const heroeId =
        it.heroe ??
        it.figura ??
        it.personaje ??
        it.objetivo ??
        (it.actor !== 'jugador' ? it.actor : null) ??
        it.id ??
        'heroe';
      const nombreHeroe =
        ayudas?.heroes?.find((h) => h.id === heroeId)?.nombre ??
        (typeof ayudas?.nombreDe === 'function' && ayudas.nombreDe(heroeId) !== heroeId ? ayudas.nombreDe(heroeId) : null) ??
        (typeof ayudas?.nombreDe === 'function' ? ayudas.nombreDe(heroeId) : null) ??
        it.nombre ??
        heroeId;
      return {
        heroe: heroeId,
        nombre: nombreHeroe,
        accion: { ...it },
      };
    });
  }

  // Mover: estado, restante, total, tirar, mover
  const tirarItem =
    listaConIndice.find((it) => it.tipo === 'tirar_movimiento' && it.habilitada) ?? null;
  const moverItem = listaConIndice.find((it) => it.tipo === 'mover' && it.habilitada) ?? null;

  let estadoMover = 'sin_movimiento';
  if (tirarItem != null) {
    estadoMover = 'tirar';
  } else if (moverItem != null) {
    const opcionesParam = moverItem.parametro?.opciones;
    const opcionesDirectas = moverItem.opciones;
    const opcionesVacias =
      (Array.isArray(opcionesParam) && opcionesParam.length === 0) ||
      (Array.isArray(opcionesDirectas) && opcionesDirectas.length === 0);
    if (!opcionesVacias) {
      estadoMover = 'moviendo';
    }
  }

  const mov = situacion.turno?.movimiento ?? situacion.movimiento;
  let restante = 0;
  let total = 0;
  if (typeof mov === 'number') {
    restante = mov;
    total = mov;
  } else if (mov && typeof mov === 'object') {
    restante =
      typeof mov.restante === 'number'
        ? mov.restante
        : typeof mov.total === 'number'
        ? mov.total
        : 0;
    total =
      typeof mov.total === 'number'
        ? mov.total
        : typeof mov.restante === 'number'
        ? mov.restante
        : 0;
  }

  const mover = {
    estado: estadoMover,
    restante,
    total,
    tirar: tirarItem ? { ...tirarItem } : null,
    mover: moverItem && estadoMover === 'moviendo' ? { ...moverItem } : null,
  };

  // Terminar turno
  const idxTerminar = listaConIndice.findIndex(
    (it) => it.tipo === 'terminar_turno' || it.tipo === 'terminar'
  );
  const terminar = idxTerminar !== -1 ? { ...listaConIndice[idxTerminar] } : null;

  // Abandonar misión
  let abandonarItem = null;
  if (Array.isArray(ayudas?.listaJugador)) {
    const idxAb = ayudas.listaJugador.findIndex(
      (it) => it.tipo === 'abandonar_mision' || it.tipo === 'abandonar'
    );
    if (idxAb !== -1) {
      abandonarItem = {
        ...ayudas.listaJugador[idxAb],
        indice: ayudas.listaJugador[idxAb].indice ?? idxAb,
      };
    }
  }
  if (!abandonarItem) {
    const idxAb = listaConIndice.findIndex(
      (it) => it.tipo === 'abandonar_mision' || it.tipo === 'abandonar'
    );
    if (idxAb !== -1) {
      abandonarItem = { ...listaConIndice[idxAb] };
    }
  }
  const abandonar = abandonarItem ? { ...abandonarItem } : null;

  let salirItem = null;
  const listasSalir = [ayudas?.listaJugador, listaConIndice].filter(Array.isArray);
  for (const items of listasSalir) {
    const idx = items.findIndex((it) => it.tipo === 'salir_de_la_partida');
    if (idx !== -1) {
      salirItem = { ...items[idx], indice: items[idx].indice ?? idx };
      break;
    }
  }
  // 23/12/2026 (R11): si no se puede salir ahora, la opción no aparece ni se explica (delataría una trampa oculta).
  const salir = salirItem?.habilitada ? { ...salirItem } : null;

  // Clasificación de categorías de ACCIÓN (§3)
  const accionUsada = Boolean(situacion.turno?.accion_usada ?? situacion.accion_usada);

  // 1. atacar (A8m-E4: no se divide por armas en el menú; un solo toque abre directamente la hoja con todas las armas)
  const itemsAtacar = listaConIndice.filter((it) => it.tipo === 'atacar');
  const algunaArmaUsable = Array.isArray(ayudas?.armas) && ayudas.armas.length > 0
    ? ayudas.armas.some((a) => a.usable)
    : true;
  const baseHabilitada = itemsAtacar.some((it) => it.habilitada);
  const habilitadaAtacar = baseHabilitada && algunaArmaUsable;
  let motivoAtacar = null;
  if (!habilitadaAtacar) {
    if (accionUsada) {
      motivoAtacar = 'accion_ya_usada';
    } else if (!algunaArmaUsable) {
      const primerMotivo = ayudas?.armas?.find((a) => !a.usable)?.motivo;
      motivoAtacar = primerMotivo ?? 'arma_no_permitida';
    } else {
      motivoAtacar = itemsAtacar[0]?.motivo ?? 'sin_objetivos';
    }
  }
  // A8o (22/11/2026): si lo único que impide atacar es que el enemigo está en diagonal (arma sin diagonal), se dice
  // con su nombre y se da la salida, en vez del «no hay ningún enemigo al alcance» que desorientaba.
  const enDiagonal = Array.isArray(ayudas?.enemigosEnDiagonal) ? ayudas.enemigosEnDiagonal : [];
  const conBotin = itemsAtacar[0]?.motivo === 'botin_impide_atacar'; // carga el oro de la mina: eso manda sobre la pista
  const pistaDiagonal = !conBotin && !habilitadaAtacar && !accionUsada && algunaArmaUsable && enDiagonal.length > 0;
  if (pistaDiagonal) motivoAtacar = 'enemigo_en_diagonal';
  const catAtacar = {
    clave: 'atacar',
    tipo: 'atacar',
    items: itemsAtacar,
    habilitada: habilitadaAtacar,
    motivo: motivoAtacar,
  };
  if (pistaDiagonal) {
    catAtacar.enemigos_en_diagonal = enDiagonal.map((e) => ({ id: e.id, nombre: e.nombre ?? e.id }));
    catAtacar.movimiento_restante = restante;
  }

  // 2. lanzar_hechizo (no fija: solo si hay items)
  const itemsHechizo = listaConIndice.filter((it) => it.tipo === 'lanzar_hechizo');
  let catHechizo = null;
  if (itemsHechizo.length > 0) {
    const habilitadaHechizo = itemsHechizo.some((it) => it.habilitada);
    catHechizo = {
      clave: 'lanzar_hechizo',
      tipo: 'lanzar_hechizo',
      items: itemsHechizo,
      habilitada: habilitadaHechizo,
      motivo: habilitadaHechizo
        ? null
        : (accionUsada ? 'accion_ya_usada' : (itemsHechizo[0]?.motivo ?? null)),
    };
  } else if (Array.isArray(ayudas?.usosHechizo) && ayudas.usosHechizo.length > 0) {
    const primerNoUsable = ayudas.usosHechizo.find((u) => !u.usable);
    catHechizo = {
      clave: 'lanzar_hechizo',
      tipo: 'lanzar_hechizo',
      items: [],
      habilitada: false,
      motivo: accionUsada ? 'accion_ya_usada' : (primerNoUsable?.motivo ?? 'sin_hechizo'),
    };
  }

  // 3. buscar_tesoro
  const itemsTesoro = listaConIndice.filter((it) => it.tipo === 'buscar_tesoro');
  const habilitadaTesoro = itemsTesoro.some((it) => it.habilitada);
  const catTesoro = {
    clave: 'buscar_tesoro',
    tipo: 'buscar_tesoro',
    items: itemsTesoro,
    habilitada: habilitadaTesoro,
    motivo: habilitadaTesoro
      ? null
      : (accionUsada ? 'accion_ya_usada' : (itemsTesoro[0]?.motivo ?? 'no_disponible_ahora')),
  };

  // 4. buscar_trampas
  const itemsTrampas = listaConIndice.filter((it) => it.tipo === 'buscar_trampas');
  const habilitadaBuscarTrampas = itemsTrampas.some((it) => it.habilitada);
  const catBuscarTrampas = {
    clave: 'buscar_trampas',
    tipo: 'buscar_trampas',
    items: itemsTrampas,
    habilitada: habilitadaBuscarTrampas,
    motivo: habilitadaBuscarTrampas
      ? null
      : (accionUsada ? 'accion_ya_usada' : (itemsTrampas[0]?.motivo ?? 'no_disponible_ahora')),
  };

  // 5. buscar_puertas_secretas
  const itemsPuertasSec = listaConIndice.filter((it) => it.tipo === 'buscar_puertas_secretas');
  const habilitadaBuscarPuertasSec = itemsPuertasSec.some((it) => it.habilitada);
  const catBuscarPuertasSec = {
    clave: 'buscar_puertas_secretas',
    tipo: 'buscar_puertas_secretas',
    items: itemsPuertasSec,
    habilitada: habilitadaBuscarPuertasSec,
    motivo: habilitadaBuscarPuertasSec
      ? null
      : (accionUsada ? 'accion_ya_usada' : (itemsPuertasSec[0]?.motivo ?? 'no_disponible_ahora')),
  };

  // 6. trampas (declarar_desactivacion, desactivar_trampa, saltar_trampa; no fija: solo si hay items)
  const itemsAccionTrampas = listaConIndice.filter((it) =>
    ['declarar_desactivacion', 'desactivar_trampa', 'saltar_trampa'].includes(it.tipo)
  );
  let catTrampas = null;
  if (itemsAccionTrampas.length > 0) {
    const habilitadaTrampas = itemsAccionTrampas.some((it) => it.habilitada);
    catTrampas = {
      clave: 'trampas',
      tipo: 'trampas',
      items: itemsAccionTrampas,
      habilitada: habilitadaTrampas,
      motivo: habilitadaTrampas
        ? null
        : (accionUsada ? 'accion_ya_usada' : (itemsAccionTrampas[0]?.motivo ?? null)),
    };
  }

  // 7. usar_objeto (fija: siempre se muestra, filtrando por categoriaDe)
  const itemsUsar = listaConIndice.filter((it) => it.tipo === 'usar_objeto');
  const itemsUsarFiltrados = itemsUsar.filter((it) => {
    const ref =
      typeof it.objeto === 'string'
        ? it.objeto
        : (it.objeto?.ref ?? it.objeto?.id ?? it.ref ?? it.item ?? it.id ?? it.nombre);
    if (typeof ayudas?.entradaDe === 'function') {
      return esObjetoDeUso(ayudas.entradaDe(ref));
    }
    if (typeof ayudas?.categoriaDe === 'function') {
      const cat = ayudas.categoriaDe(ref);
      return CATEGORIAS_USO_VALIDAS.has(cat);
    }
    const catDirecta = it.categoria ?? (typeof it.objeto === 'object' ? it.objeto?.categoria : null);
    if (catDirecta) {
      return CATEGORIAS_USO_VALIDAS.has(catDirecta);
    }
    return true;
  });

  // R19: los objetos que no gastan la acción van con lo gratis, para que se encuentren también con la acción ya usada.
  const esGratis = (it) => typeof ayudas?.gastaAccion === 'function' && ayudas.gastaAccion(it.objeto) === false;
  const itemsUsarGratis = itemsUsarFiltrados.filter(esGratis);
  const itemsUsarAccion = itemsUsarFiltrados.filter((it) => !esGratis(it));

  const habilitadaUsar = itemsUsarAccion.some((it) => it.habilitada);
  const catUsarObjeto = {
    clave: 'usar_objeto',
    tipo: 'usar_objeto',
    items: itemsUsarAccion,
    habilitada: habilitadaUsar,
    motivo:
      itemsUsarAccion.length === 0
        ? 'sin_objetos_de_uso'
        : habilitadaUsar
        ? null
        : (accionUsada ? 'accion_ya_usada' : (itemsUsarAccion[0]?.motivo ?? 'sin_objetos_de_uso')),
  };

  // 8. activar_habilidad (no fija: solo si hay items)
  const itemsHabilidad = listaConIndice.filter((it) => it.tipo === 'activar_habilidad');
  let catHabilidad = null;
  if (itemsHabilidad.length > 0) {
    const habilitadaHab = itemsHabilidad.some((it) => it.habilitada);
    catHabilidad = {
      clave: 'activar_habilidad',
      tipo: 'activar_habilidad',
      items: itemsHabilidad,
      habilitada: habilitadaHab,
      motivo: habilitadaHab
        ? null
        : (itemsHabilidad[0]?.motivo ?? (accionUsada ? 'accion_ya_usada' : null)),
    };
  }

  // 9. descansar (fija)
  const itemsDescansar = listaConIndice.filter((it) => it.tipo === 'descansar');
  const habilitadaDescansar = itemsDescansar.some((it) => it.habilitada);
  const catDescansar = {
    clave: 'descansar',
    tipo: 'descansar',
    items: itemsDescansar,
    habilitada: habilitadaDescansar,
    motivo: habilitadaDescansar
      ? null
      : (accionUsada ? 'accion_ya_usada' : (itemsDescansar[0]?.motivo ?? 'no_disponible_ahora')),
  };

  // 10. otras (tipos desconocidos)
  const tiposConocidos = new Set([
    'atacar',
    'lanzar_hechizo',
    'buscar_tesoro',
    'buscar_trampas',
    'buscar_puertas_secretas',
    'declarar_desactivacion',
    'desactivar_trampa',
    'saltar_trampa',
    'usar_objeto',
    'activar_habilidad',
    'descansar',
    ...TIPOS_GRATIS_ORDENADOS,
    ...TIPOS_EXCLUIDOS,
  ]);

  const itemsOtras = listaConIndice.filter((it) => !tiposConocidos.has(it.tipo));
  let catOtras = null;
  if (itemsOtras.length > 0) {
    const habilitadaOtras = itemsOtras.some((it) => it.habilitada);
    catOtras = {
      clave: 'otras',
      tipo: 'otras',
      items: itemsOtras,
      habilitada: habilitadaOtras,
      motivo: habilitadaOtras
        ? null
        : (accionUsada ? 'accion_ya_usada' : (itemsOtras[0]?.motivo ?? null)),
    };
  }

  // Armar lista ordenada de categorías de Acción
  const categoriasAccion = [];
  categoriasAccion.push(catAtacar);
  if (catHechizo) categoriasAccion.push(catHechizo);
  categoriasAccion.push(catTesoro);
  categoriasAccion.push(catBuscarTrampas);
  categoriasAccion.push(catBuscarPuertasSec);
  if (catTrampas) categoriasAccion.push(catTrampas);
  categoriasAccion.push(catUsarObjeto);
  if (catHabilidad) categoriasAccion.push(catHabilidad);
  categoriasAccion.push(catDescansar);
  if (catOtras) categoriasAccion.push(catOtras);

  // Clasificación de categorías de GRATIS (§4)
  const categoriasGratis = [];
  for (const tipoGratis of TIPOS_GRATIS_ORDENADOS) {
    const itemsG = listaConIndice.filter((it) => it.tipo === tipoGratis);
    if (itemsG.length > 0) {
      categoriasGratis.push({
        clave: tipoGratis,
        tipo: tipoGratis,
        items: itemsG,
        habilitada: itemsG.some((it) => it.habilitada),
        motivo: itemsG.some((it) => it.habilitada) ? null : (itemsG[0]?.motivo ?? null),
      });
    }
    if (tipoGratis === 'beber_pocion' && itemsUsarGratis.length > 0) {
      const alguno = itemsUsarGratis.some((it) => it.habilitada);
      categoriasGratis.push({
        clave: 'usar_objeto_gratis',
        tipo: 'usar_objeto',
        items: itemsUsarGratis,
        habilitada: alguno,
        motivo: alguno ? null : (itemsUsarGratis[0]?.motivo ?? null),
      });
    }
  }

  const modelo = {
    version: 1,
    estado,
    actor,
    elegir,
    mover,
    accion: {
      usada: accionUsada,
      habilitada: categoriasAccion.some((c) => c.habilitada),
      // 'diagonal' = nada se puede hacer porque el enemigo está en diagonal (la barra lo dice sin abrir el panel)
      // 'botin' = lleva el oro de la mina: solo puede moverse
      pista: categoriasAccion.some((c) => c.habilitada) ? null : (conBotin ? 'botin' : (pistaDiagonal ? 'diagonal' : null)),
      categorias: categoriasAccion,
    },
    gratis: {
      categorias: categoriasGratis,
    },
    abandonar,
    salir,
    terminar,
  };

  return structuredClone(modelo);
}

export default construirModeloTurno;
