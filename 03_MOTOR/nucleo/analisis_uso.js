// analisis_uso.js — Análisis de uso de habilidades y hechizos para DesHero (A3g).
// Funciones puras: no mutan el estado. Sin dependencias de node, Date, Math.random, setTimeout, fs, process, console.

import { figuraPorId, entradaCatalogo } from './estado.js';
import { habilidadesDe, obtenerHabilidad, puedeActivar, trazarLineaAtaque, trazarRayo } from './habilidades.js';
import { hechizoDeFigura, puedeLanzar, objetivosValidos, candidatosHechizo, PM_POR_HECHIZO, esPergamino } from './hechizos.js';
import { resolverEntrada } from './efectos.js';
import { objetivos as objetivosHabilidad } from '../acciones/activar_habilidad.js';
import { lineaDeVision } from '../geometria/vision.js';
import { bordePuerta } from '../geometria/geometria.js';
import { casillasPasoBrumoso, pasoBrumosoDe } from './objetos_nuevos.js';

const DIRECCIONES_LINEA = ['N', 'E', 'S', 'W'];
const NOMBRES_DIRECCION = {
  N: 'Norte',
  E: 'Este',
  S: 'Sur',
  W: 'Oeste',
};

/**
 * Obtiene el nombre a mostrar para una habilidad o hechizo.
 * Prioridad: entrada.nombre del catálogo; si no hay, id con «_» -> espacio y primera letra en mayúscula
 * quitando el prefijo «hechizo_» o «habilidad_».
 */
function nombreDeEntrada(id, entrada) {
  if (typeof entrada?.nombre === 'string' && entrada.nombre.trim().length > 0) {
    return entrada.nombre;
  }
  if (typeof id !== 'string' || id.length === 0) return '';
  const sinPrefijo = id.replace(/^(?:hechizo|habilidad)_/, '');
  const conEspacios = sinPrefijo.replace(/_/g, ' ');
  if (conEspacios.length === 0) return '';
  return conEspacios.charAt(0).toUpperCase() + conEspacios.slice(1);
}

/**
 * Nombre a mostrar de una figura: el suyo (héroes) o el de su ficha del catálogo («Orco», «Sir Ragnar»);
 * sin catálogo, el id legible. (A3g visión: antes salía «orco» o «sir_ragnar» tal cual.)
 */
function nombreDeFigura(estado, figura) {
  if (typeof figura?.nombre === 'string' && figura.nombre.trim().length > 0) return figura.nombre;
  const entrada = figura?.ref ? entradaCatalogo(estado, figura.ref) : null;
  if (typeof entrada?.nombre === 'string' && entrada.nombre.trim().length > 0) return entrada.nombre;
  return figura?.ref ?? figura?.id;
}

/**
 * Analiza una habilidad de una figura en el estado actual.
 * Devuelve un análisis con la forma exacta del contrato A3g.
 */
export function analisisHabilidad(estado, actorId, habilidadId) {
  const actor = figuraPorId(estado, actorId);
  const catalogo = estado?.datos?.catalogo ?? {};

  if (!actor || (actor.bando !== 'heroe' && actor.bando !== 'aliado')) {
    const entrada = obtenerHabilidad(catalogo, habilidadId);
    return {
      id: habilidadId,
      tipo: 'habilidad',
      nombre: nombreDeEntrada(habilidadId, entrada),
      texto: '',
      escuela: null,
      coste_pm: 0,
      gasta_accion: true,
      desde: null,
      pasiva: false,
      usable: false,
      motivo: 'no_encontrado',
      forma_objetivo: 'ninguno',
      objetivos: [],
      hay_util: false,
      afecta: [],
    };
  }

  const entrada = obtenerHabilidad(catalogo, habilidadId);
  const nombre = nombreDeEntrada(habilidadId, entrada);
  const texto = entrada?.texto ?? entrada?.efecto ?? '';
  const escuela = null;
  const coste_pm = Number(entrada?.coste_pm) || 0;
  const gasta_accion = entrada?.gasta_accion === true;
  const desde = null;
  const pasiva = Boolean(entrada?.momento === 'pasiva');

  const resActivar = puedeActivar(estado, actor, habilidadId);
  const usable = resActivar.ok;
  const motivo = resActivar.ok ? null : resActivar.motivo;

  let forma_objetivo = 'ninguno';
  let objetivos = [];
  let hay_util = false;
  let afecta = [];

  const efectos = entrada?.efectos ?? [];
  const efectoCurar = efectos.find((e) => e?.tipo === 'curar');
  const efectoLinea = efectos.find((e) => e?.tipo === 'ataque_en_linea');

  if (efectoCurar) {
    forma_objetivo = 'figura';
    let targetIds = objetivosHabilidad(estado, { actor: actor.id, habilidad: habilidadId });
    if (targetIds.length === 0) {
      targetIds = (estado.figuras ?? [])
        .filter((f) => (
          f
          && f.vivo !== false
          && f.pos
          && (f.bando === 'heroe' || f.bando === 'aliado')
          && (
            f.id === actor.id
            || lineaDeVision(estado, actor.pos, f.pos).visible
            || lineaDeVision(estado, actor.pos, f.pos, { ignorarFiguras: true }).visible
          )
        ))
        .map((f) => f.id);
    }
    targetIds = [...new Set(targetIds)].sort();

    const recurso = efectoCurar.recurso === 'pm' ? 'pm' : 'pc';
    for (const tid of targetIds) {
      const tf = figuraPorId(estado, tid);
      if (!tf) continue;
      const maxVal = recurso === 'pm' ? (tf.pm_max ?? tf.pm ?? 0) : (tf.pc_max ?? tf.pc ?? 0);
      const actVal = recurso === 'pm' ? (tf.pm ?? 0) : (tf.pc ?? 0);
      const util = actVal < maxVal;
      const aviso = util ? null : (recurso === 'pm' ? 'sin_pm_perdidos' : 'sin_pc_perdidos');
      objetivos.push({
        id: tf.id,
        nombre: nombreDeFigura(estado, tf),
        bando: tf.bando,
        util,
        aviso,
      });
    }
    objetivos.sort((a, b) => (a.id < b.id ? -1 : (a.id > b.id ? 1 : 0)));
    hay_util = objetivos.some((o) => o.util === true);
  } else if (efectoLinea && efectoLinea.modo === 'rayo') {
    // 18/12/2026 (R7): la Ráfaga Arcana se apunta a un enemigo como un disparo (no por dirección). Antes la hoja ofrecía
    // Norte/Este/Sur/Oeste y mandaba la acción sin objetivo: el motor la rechazaba con «No hay un objetivo válido».
    forma_objetivo = 'figura';
    for (const tid of objetivosHabilidad(estado, { actor: actor.id, habilidad: habilidadId })) {
      const tf = figuraPorId(estado, tid);
      if (!tf) continue;
      const { afectados: atravesados } = trazarRayo(estado, actor, tf);
      const orden = [tf.id, ...(atravesados ?? []).filter((id) => id !== tf.id)];
      objetivos.push({
        id: tf.id,
        nombre: nombreDeFigura(estado, tf),
        bando: tf.bando,
        util: true,
        aviso: null,
        afectados: orden.map((id) => { const f = figuraPorId(estado, id); return f ? nombreDeFigura(estado, f) : id; }),
      });
    }
    objetivos.sort((a, b) => (a.id < b.id ? -1 : (a.id > b.id ? 1 : 0)));
    hay_util = objetivos.length > 0;
  } else if (efectoLinea) {
    forma_objetivo = 'direccion';
    for (const dir of DIRECCIONES_LINEA) {
      const trazado = trazarLineaAtaque(estado, actor, efectoLinea, dir);
      const monstruosAlcanzados = [];
      for (const afId of trazado.afectados ?? []) {
        const mf = figuraPorId(estado, afId);
        if (mf && mf.bando === 'monstruo') {
          monstruosAlcanzados.push(mf.nombre ?? mf.ref ?? mf.id);
        }
      }
      const util = monstruosAlcanzados.length > 0;
      const aviso = util ? null : 'sin_enemigos';
      objetivos.push({
        id: dir,
        nombre: NOMBRES_DIRECCION[dir],
        bando: null,
        util,
        aviso,
        afectados: monstruosAlcanzados,
      });
    }
    hay_util = objetivos.some((o) => o.util === true);
  } else {
    forma_objetivo = 'ninguno';
    objetivos = [];
    afecta = [];
    hay_util = (!entrada || pasiva || (!usable && motivo === 'no_permitido_a_figura')) ? false : true;
  }

  return {
    id: habilidadId,
    tipo: 'habilidad',
    nombre,
    texto,
    escuela,
    coste_pm,
    gasta_accion,
    desde,
    pasiva,
    usable,
    motivo,
    forma_objetivo,
    objetivos,
    hay_util,
    afecta,
  };
}

/**
 * Analiza un hechizo de una figura en el estado actual.
 * Devuelve un análisis con la forma exacta del contrato A3g.
 */
export function analisisHechizo(estado, actorId, hechizoId) {
  const actor = figuraPorId(estado, actorId);
  const catalogo = estado?.datos?.catalogo ?? {};

  if (!actor || (actor.bando !== 'heroe' && actor.bando !== 'aliado')) {
    const resuelta = resolverEntrada(catalogo, hechizoId);
    const entrada = resuelta?.entrada ?? entradaCatalogo(estado, hechizoId);
    return {
      id: hechizoId,
      tipo: 'hechizo',
      nombre: nombreDeEntrada(hechizoId, entrada),
      texto: '',
      escuela: null,
      coste_pm: 0,
      gasta_accion: true,
      desde: null,
      pasiva: false,
      usable: false,
      motivo: 'no_encontrado',
      forma_objetivo: 'ninguno',
      objetivos: [],
      hay_util: false,
      afecta: [],
      trayectos: {},
      bloqueados: [],
    };
  }

  const resuelta = resolverEntrada(catalogo, hechizoId);
  const entrada = resuelta?.entrada ?? entradaCatalogo(estado, hechizoId);
  const nombre = nombreDeEntrada(hechizoId, entrada);
  const texto = entrada?.texto ?? entrada?.efecto ?? entrada?.texto_carta ?? '';
  const escuela = entrada?.grupo ?? null;
  const costeBase = entrada ? Number(resuelta?.coste_pm ?? entrada.coste_pm ?? PM_POR_HECHIZO) || 0 : 0;
  const gasta_accion = true;
  const pasiva = false;

  const hechizoFig = hechizoDeFigura(actor, hechizoId, catalogo);
  const desde = hechizoFig ? hechizoFig.desde : null;
  // Decisión 102: un pergamino no cuesta Mente.
  const coste_pm = desde === 'pergamino' ? 0 : costeBase;

  const resLanzar = puedeLanzar(estado, actor, hechizoId);
  const usable = resLanzar.ok;
  const motivo = resLanzar.ok ? null : resLanzar.motivo;

  const configObj = resuelta?.objetivos ?? entrada?.objetivos ?? {};
  const tipoObj = configObj.tipo ?? entrada?.objetivo;

  let forma_objetivo = 'ninguno';
  let objetivos = [];
  let hay_util = false;
  let afecta = [];
  let trayectos = {};
  let bloqueados = [];

  if (!entrada) {
    forma_objetivo = 'ninguno';
    objetivos = [];
    hay_util = false;
    afecta = [];
    trayectos = {};
    bloqueados = [];
  } else if (pasoBrumosoDe(estado, hechizoId)) {
    // R19: Paso brumoso se apunta a una casilla del tablero.
    forma_objetivo = 'casilla';
    objetivos = casillasPasoBrumoso(estado, actor, pasoBrumosoDe(estado, hechizoId).alcance)
      .map((c) => ({ id: c, nombre: `Casilla ${c}`, bando: 'casilla', util: true, aviso: null }));
    hay_util = objetivos.length > 0;
  } else if (tipoObj === 'area' || tipoObj === 'lanzador') {
    forma_objetivo = 'ninguno';
    objetivos = [];
    trayectos = {};
    bloqueados = [];
    if (tipoObj === 'lanzador') {
      afecta = [actor.nombre ?? actor.ref ?? actor.id];
      hay_util = true;
    } else {
      afecta = [];
      hay_util = true;
    }
  } else {
    forma_objetivo = 'figura';
    const candidatos = candidatosHechizo(estado, actor, hechizoId);
    const validos = candidatos.filter((c) => c.ok).map((c) => c.id).sort();

    for (const c of candidatos) {
      if (c.ok && c.camino) {
        trayectos[c.id] = c.camino;
      } else if (!c.ok) {
        const tf = figuraPorId(estado, c.id);
        if (tf) {
          bloqueados.push({
            id: tf.id,
            nombre: nombreDeFigura(estado, tf),
            bando: tf.bando,
            motivo: c.motivo,
            bloqueado_por: c.bloqueado_por,
          });
        }
      }
    }
    bloqueados.sort((a, b) => (a.id < b.id ? -1 : (a.id > b.id ? 1 : 0)));

    const listaEfectos = [
      ...(entrada?.efectos ?? []),
      ...(resuelta?.efectos ?? []),
    ];
    const efectoCurar = listaEfectos.find((e) => e?.tipo === 'curar') ?? (typeof entrada?.cura_pc === 'number' ? { tipo: 'curar', recurso: 'pc' } : null);
    const efectoDano = listaEfectos.find((e) => e?.tipo === 'dano') ?? (typeof entrada?.dano_pc === 'number' ? { tipo: 'dano' } : null);
    const esContraMonstruos = tipoObj === 'monstruo' || efectoDano != null;

    for (const tid of validos) {
      const tf = figuraPorId(estado, tid);
      if (!tf) continue;
      let util = true;
      let aviso = null;

      if (efectoCurar && !efectoDano) { // Robar vida hace daño y cura a quien lo lanza: el objetivo siempre sirve
        const recurso = efectoCurar.recurso === 'pm' ? 'pm' : 'pc';
        const maxVal = recurso === 'pm' ? (tf.pm_max ?? tf.pm ?? 0) : (tf.pc_max ?? tf.pc ?? 0);
        const actVal = recurso === 'pm' ? (tf.pm ?? 0) : (tf.pc ?? 0);
        util = actVal < maxVal;
        aviso = util ? null : (recurso === 'pm' ? 'sin_pm_perdidos' : 'sin_pc_perdidos');
      } else if (esContraMonstruos) {
        if (tf.bando === 'monstruo') {
          util = true;
          aviso = null;
        } else {
          util = false;
          aviso = 'sin_enemigos';
        }
      } else {
        util = true;
        aviso = null;
      }

      objetivos.push({
        id: tf.id,
        nombre: nombreDeFigura(estado, tf),
        bando: tf.bando,
        util,
        aviso,
      });
    }
    objetivos.sort((a, b) => (a.id < b.id ? -1 : (a.id > b.id ? 1 : 0)));
    hay_util = objetivos.some((o) => o.util === true);
  }

  return {
    id: hechizoId,
    tipo: 'hechizo',
    nombre,
    texto,
    escuela,
    coste_pm,
    gasta_accion,
    desde,
    ...(desde === 'pergamino' && entrada?.miniatura ? { miniatura: entrada.miniatura } : {}),
    pasiva,
    usable,
    motivo,
    forma_objetivo,
    objetivos,
    hay_util,
    afecta,
    trayectos,
    bloqueados,
  };
}

/**
 * Devuelve el análisis de todas las habilidades de la figura (incluidas pasivas).
 * Ordenadas por id con las pasivas al final.
 */
export function usosDeHabilidad(estado, actorId) {
  const actor = figuraPorId(estado, actorId);
  if (!actor || (actor.bando !== 'heroe' && actor.bando !== 'aliado')) {
    return [];
  }
  const catalogo = estado?.datos?.catalogo ?? {};
  const habIds = habilidadesDe(catalogo, actor);
  const resultado = [];
  for (const hid of habIds) {
    resultado.push(analisisHabilidad(estado, actorId, hid));
  }
  resultado.sort((a, b) => {
    if (a.pasiva !== b.pasiva) {
      return a.pasiva ? 1 : -1;
    }
    return a.id < b.id ? -1 : (a.id > b.id ? 1 : 0);
  });
  return resultado;
}

/**
 * Devuelve el análisis de todos los hechizos de la figura (cartas y pergaminos).
 * Ordenados por id.
 */
export function usosDeHechizo(estado, actorId) {
  const actor = figuraPorId(estado, actorId);
  if (!actor || (actor.bando !== 'heroe' && actor.bando !== 'aliado')) {
    return [];
  }
  const catalogo = estado?.datos?.catalogo ?? {};
  const hechizosVistos = [];
  const agregar = (id) => {
    if (typeof id === 'string' && id.length > 0 && !hechizosVistos.includes(id)) {
      hechizosVistos.push(id);
    }
  };

  for (const item of actor.hechizos ?? []) {
    const ref = typeof item === 'string' ? item : item?.ref ?? item?.id;
    if (ref) agregar(ref);
  }

  for (const item of actor.equipo ?? []) {
    const ref = typeof item === 'string' ? item : item?.ref ?? item?.id;
    if (ref && esPergamino(catalogo, ref)) agregar(ref);
  }

  const resultado = [];
  for (const hid of hechizosVistos) {
    const resuelta = resolverEntrada(catalogo, hid);
    const efectos = resuelta?.efectos ?? [];
    const esGenio = efectos.some((e) => e?.tipo === 'genio');
    if (esGenio) {
      const base = analisisHechizo(estado, actorId, hid);
      const puertasCerradas = (estado?.tablero?.puertas ?? [])
        .filter((p) => p && p.estado === 'cerrada' && p.id != null)
        .sort((p1, p2) => (p1.id < p2.id ? -1 : (p1.id > p2.id ? 1 : 0)));
      const objetivosPuertas = puertasCerradas.map((puerta) => {
        const { a, b } = bordePuerta(puerta);
        return {
          id: puerta.id,
          nombre: b ? `Puerta ${a}-${b}` : `Puerta ${a}`,
          bando: 'puerta',
          util: true,
          aviso: null,
        };
      });
      resultado.push({
        ...base,
        id: `${hid}:puerta`,
        hechizo: hid,
        variante: 'puerta',
        nombre: `${base.nombre} · abrir una puerta`,
        forma_objetivo: 'puerta',
        parametros: { modo: 'puerta' },
        objetivos: objetivosPuertas,
        hay_util: objetivosPuertas.length > 0,
        trayectos: {},
        bloqueados: [],
      });
      const ataque = puedeLanzar(estado, actor, hid, { modo: 'ataque' });
      resultado.push({
        ...base,
        usable: ataque.ok,
        motivo: ataque.ok ? null : ataque.motivo,
        id: `${hid}:ataque`,
        hechizo: hid,
        variante: 'ataque',
        nombre: `${base.nombre} · atacar con 5 dados`,
        forma_objetivo: 'figura',
        parametros: { modo: 'ataque' },
      });
    } else {
      resultado.push(analisisHechizo(estado, actorId, hid));
    }
  }
  resultado.sort((a, b) => (a.id < b.id ? -1 : (a.id > b.id ? 1 : 0)));
  return resultado;
}
