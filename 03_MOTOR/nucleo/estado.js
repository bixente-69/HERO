// estado.js — Utilidades de estado, clonación, rutas y normalización para DesHero (A3a).

/**
 * Copia profunda de estructuras de datos JSON.
 * Funciona correctamente con objetos o arrays congelados (Object.freeze)
 * y devuelve siempre copias NO congeladas y sin compartir referencias.
 */
export function clonar(valor) {
  if (valor === null || typeof valor !== 'object') {
    return valor;
  }
  if (Array.isArray(valor)) {
    const len = valor.length;
    const copia = new Array(len);
    for (let i = 0; i < len; i++) {
      copia[i] = clonar(valor[i]);
    }
    return copia;
  }
  const copia = {};
  const claves = Object.keys(valor);
  for (let i = 0; i < claves.length; i++) {
    const k = claves[i];
    copia[k] = clonar(valor[k]);
  }
  return copia;
}

/**
 * Compara dos valores profundamente en cuanto a contenido JSON.
 * El orden de las claves en objetos no importa; en arrays sí es estricto.
 */
export function igualProfundo(a, b) {
  if (Object.is(a, b)) return true;
  if (a === null || typeof a !== 'object' || b === null || typeof b !== 'object') {
    return false;
  }
  const esArrA = Array.isArray(a);
  const esArrB = Array.isArray(b);
  if (esArrA !== esArrB) return false;

  if (esArrA) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (!igualProfundo(a[i], b[i])) return false;
    }
    return true;
  }

  const clavesA = Object.keys(a);
  const clavesB = Object.keys(b);
  if (clavesA.length !== clavesB.length) return false;

  for (let i = 0; i < clavesA.length; i++) {
    const k = clavesA[i];
    if (!Object.prototype.hasOwnProperty.call(b, k)) return false;
    if (!igualProfundo(a[k], b[k])) return false;
  }
  return true;
}

/**
 * Accede a un campo o elemento dentro de un documento según el lenguaje de rutas de CONTRATOS.md:
 * - 'campo.subcampo'
 * - 'lista[0]'
 * - 'lista[campo=valor]' (primer elemento cuyo campo, comparado como texto, coincide con valor)
 * Si la ruta no existe o la sintaxis es inválida, devuelve undefined.
 */
export function obtenerRuta(doc, ruta) {
  if (doc === null || doc === undefined || typeof ruta !== 'string' || ruta === '') {
    return undefined;
  }

  let actual = doc;
  const re = /([^\.\[\]]+)|\[(\d+)\]|\[([^=\]]+)=([^\]]*)\]/g;
  let match;
  let pos = 0;

  while ((match = re.exec(ruta)) !== null) {
    if (match.index > pos) {
      const sep = ruta.slice(pos, match.index);
      if (sep !== '.' && sep !== '') {
        return undefined;
      }
    }
    pos = re.lastIndex;

    if (actual === null || actual === undefined) {
      return undefined;
    }

    if (match[1] !== undefined) {
      // Propiedad normal
      actual = actual[match[1]];
    } else if (match[2] !== undefined) {
      // Índice en array
      const idx = Number(match[2]);
      if (!Array.isArray(actual)) return undefined;
      actual = actual[idx];
    } else if (match[3] !== undefined) {
      // Búsqueda por [campo=valor]
      const campo = match[3];
      const valor = match[4];
      if (!Array.isArray(actual)) return undefined;
      actual = actual.find(
        (elem) => elem != null && elem[campo] !== undefined && String(elem[campo]) === valor
      );
    }
  }

  if (pos < ruta.length) {
    return undefined;
  }

  return actual;
}

/**
 * Entrada de catálogo con ese id: se busca en TODOS los catálogos de `estado.datos.catalogo`
 * ({nombre_catalogo: {id: entrada}}; los ids son únicos entre catálogos). Nombres en orden alfabético.
 * Devuelve la entrada o null.
 */
// Claves cortas de trampa que traen los mapas y los paquetes antiguos (`quest.traps[].kind`) → id del catálogo.
// A8r (23/11/2026): «bloque» no se resolvía (el prefijo `trampa_` da `trampa_bloque`, que no existe) y la trampa quedaba SIN efecto:
// no bloqueaba la casilla, no hacía daño y se disparaba de nuevo cada vez que se pisaba.
export const CLAVES_CORTAS_TRAMPA = Object.freeze({
  foso: 'trampa_foso',
  lanza: 'trampa_lanza',
  bloque: 'trampa_bloque_movedizo',
});

function buscarEnCatalogo(cat, id) {
  for (const nombre of Object.keys(cat).sort()) {
    if (nombre === 'efectos_motor') continue; // solapamiento de efectos: no es un catálogo de entradas
    const e = cat[nombre]?.[id];
    if (e !== undefined && e !== null) return e;
  }
  return null;
}

export function entradaCatalogo(estado, id) {
  const cat = estado?.datos?.catalogo;
  if (!cat || typeof cat !== 'object' || id == null) return null;
  const e = buscarEnCatalogo(cat, id);
  if (e !== null) return e;
  // partidas guardadas con la clave corta de una trampa (`bloque`, `foso`, `lanza`): se leen como su entrada canónica
  const canonica = CLAVES_CORTAS_TRAMPA[id];
  return canonica ? buscarEnCatalogo(cat, canonica) : null;
}

/**
 * Devuelve una copia normalizada del estado con todas las secciones presentes y
 * sus valores por defecto según DISENO §3.
 * Es idempotente, no muta la entrada y NO añade `datos` si no está presente en la entrada.
 */
export function normalizarEstado(estado) {
  if (estado === null || typeof estado !== 'object' || Array.isArray(estado)) {
    return estado;
  }

  const res = {
    formato: estado.formato ?? 'deshero_estado',
    version: estado.version ?? 1,
  };

  if (estado.id !== undefined) {
    res.id = estado.id;
  }

  // sistema
  res.sistema = estado.sistema ?? 'deshero';

  // ajustes
  res.ajustes = {
    dados_heroes: 'mesa',
    ...(clonar(estado.ajustes) ?? {}),
  };

  // rng
  const rngEntrada = estado.rng ?? {};
  res.rng = {
    semilla: rngEntrada.semilla ?? 1,
    contador: rngEntrada.contador ?? 0,
    forzadas: {
      combate: clonar(rngEntrada.forzadas?.combate) ?? [],
      movimiento: clonar(rngEntrada.forzadas?.movimiento) ?? [],
    },
  };

  // mision
  const misionEntrada = estado.mision ?? {};
  res.mision = {
    id: misionEntrada.id ?? 'mision',
    estado: 'preparacion',
    ...clonar(misionEntrada),
  };

  // datos: NO se añade si no viene en la entrada
  if (estado.datos !== undefined) {
    res.datos = clonar(estado.datos);
  }

  // tablero
  const tabEntrada = estado.tablero ?? {};
  res.tablero = {
    ...clonar(tabEntrada),
    puertas: (tabEntrada.puertas ?? []).map((p) => {
      const c = clonar(p);
      return {
        estado: 'cerrada',
        descubierta: false,
        ...c,
      };
    }),
    muebles: (tabEntrada.muebles ?? []).map((m) => {
      const c = clonar(m);
      const ent = c.ref ? entradaCatalogo(res, c.ref) : null;
      const mNorm = {
        revelado: false,
        ...c,
      };
      mNorm.w = c.w ?? ent?.w ?? 1;
      mNorm.h = c.h ?? ent?.h ?? 1;
      mNorm.altura = c.altura ?? ent?.altura ?? 'alto';
      return mNorm;
    }),
    casillas_bloqueadas: (tabEntrada.casillas_bloqueadas ?? []).map((cb) => {
      const c = clonar(cb);
      return {
        revelada: false,
        w: 1,
        h: 1,
        ...c,
      };
    }),
    trampas: (tabEntrada.trampas ?? []).map((t) => {
      const c = clonar(t);
      return {
        descubierta: false,
        activada: false,
        ficha: false,
        desactivada: false,
        ...c,
      };
    }),
    objetos_suelo: clonar(tabEntrada.objetos_suelo) ?? [],
    reveladas: {
      habitaciones: Array.isArray(tabEntrada.reveladas?.habitaciones)
        ? [...tabEntrada.reveladas.habitaciones]
        : [],
      casillas: Array.isArray(tabEntrada.reveladas?.casillas)
        ? [...tabEntrada.reveladas.casillas]
        : [],
    },
  };

  // figuras
  res.figuras = (estado.figuras ?? []).map((f) => {
    const c = clonar(f);
    const entF = c.ref ? entradaCatalogo(res, c.ref) : null;
    const fig = {
      vivo: true,
      en_foso: false,
      oculto: false,
      ...c,
    };
    fig.w = c.w ?? entF?.w ?? 1;
    fig.h = c.h ?? entF?.h ?? 1;
    if (c.pc_max !== undefined) {
      fig.pc_max = c.pc_max;
    } else if (c.pc !== undefined) {
      fig.pc_max = c.pc;
    }
    if (c.pm_max !== undefined) {
      fig.pm_max = c.pm_max;
    } else if (c.pm !== undefined) {
      fig.pm_max = c.pm;
    }
    return fig;
  });

  // turno
  const turEntrada = estado.turno ?? {};
  const movEntrada = turEntrada.movimiento ?? {};
  res.turno = {
    ronda: 1,
    fase: 'heroes',
    actor: null,
    orden: [],
    jugaron: [],
    monstruos_activados: [],
    accion_usada: false,
    accion: null,
    declaraciones: [],
    ...clonar(turEntrada),
    movimiento: {
      total: null,
      restante: 0,
      casillas_gastadas: 0,
      estado: 'sin_empezar',
      ...clonar(movEntrada),
    },
  };

  // pendiente
  res.pendiente = estado.pendiente != null ? clonar(estado.pendiente) : null;

  // mazos
  res.mazos = clonar(estado.mazos) ?? {};

  // exploraciones
  res.exploraciones = clonar(estado.exploraciones) ?? [];

  // fin
  res.fin = estado.fin != null ? clonar(estado.fin) : null;

  // Preservar cualquier otra propiedad existente en la raíz
  for (const k of Object.keys(estado)) {
    if (res[k] === undefined && estado[k] !== undefined) {
      res[k] = clonar(estado[k]);
    }
  }

  return res;
}

/**
 * Busca una figura en el estado por su id. Devuelve la figura o null si no existe.
 */
export function figuraPorId(estado, id) {
  if (!estado?.figuras || !Array.isArray(estado.figuras)) return null;
  return estado.figuras.find((f) => f && f.id === id) ?? null;
}

/**
 * Busca un elemento en una lista por id o por casilla pos igual a ref.
 * Devuelve el primer elemento coincidente, o null si ninguno coincide.
 */
export function elementoPorRef(lista, ref) {
  if (!Array.isArray(lista) || ref == null) return null;
  return lista.find((elem) => elem != null && (elem.id === ref || elem.pos === ref)) ?? null;
}
