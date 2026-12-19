import { aplicar } from '../nucleo/nucleo.js';
import { figuraPorId, clonar, normalizarEstado } from '../nucleo/estado.js';
import { AccionNoImplementada, ResolutorNoImplementado } from '../nucleo/errores.js';
import { MANEJADORES, TIPOS_ACCION } from './index.js';
import { ordenActivacion, elegirHechizoTerror } from '../nucleo/zargon_ia.js';
import { botinImpideAtacar } from '../nucleo/botin.js';
import { resolverEntrada } from '../nucleo/efectos.js';
import { esAliadoDeMision, ACCIONES_DEL_ALIADO_DE_MISION } from '../nucleo/turno.js';

function puertaParaGenio(estado, hechizo) {
  const efectos = resolverEntrada(estado.datos?.catalogo ?? {}, hechizo)?.efectos ?? [];
  if (!efectos.some((e) => e?.tipo === 'genio')) return null;
  return (estado.tablero?.puertas ?? []).find((p) => p?.estado === 'cerrada' && p.id != null)?.id ?? null;
}

export function accionesPosibles(estado, actor) {
  if (!estado?.datos) return [];
  const normalizado = normalizarEstado(estado);
  const figuraActor = normalizado.figuras?.find((f) => f && f.id === actor);
  const esAliado = figuraActor && esAliadoDeMision(figuraActor);
  const resultado = [];

  for (const tipo of TIPOS_ACCION) {
    if (esAliado && !ACCIONES_DEL_ALIADO_DE_MISION.includes(tipo)) continue;
    if (figuraActor?.requisado && ['beber_pocion', 'usar_objeto', 'lanzar_hechizo', 'equipar', 'dar_objeto'].includes(tipo)) continue;
    const manejador = MANEJADORES[tipo];
    if (typeof manejador?.plantillas !== 'function') continue;
    const plantillas = manejador.plantillas(normalizado, actor) ?? [];
    for (const plantilla of plantillas) {
      const accion = { tipo, actor, ...clonar(plantilla) };
      try {
        let accionEnsayo = accion;
        if (tipo === 'atacar' && accion.objetivo === undefined) {
          let objs = manejador.objetivos?.(normalizado, accion);
          let armaEnsayo = null;
          if ((!objs || objs.length === 0) && typeof manejador.armaAlternativaConObjetivos === 'function') {
            // el arma activa no tiene objetivo (p. ej. arco contra un adyacente): se ensaya con otra arma utilizable que sí lo tenga
            armaEnsayo = manejador.armaAlternativaConObjetivos(normalizado, actor);
            if (armaEnsayo) objs = manejador.objetivos?.(normalizado, { ...accion, arma: armaEnsayo });
          }
          if (objs && objs.length > 0) {
            accionEnsayo = { ...accion, ...(armaEnsayo ? { arma: armaEnsayo } : {}), objetivo: objs[0] };
          }
        } else if (tipo === 'lanzar_hechizo' && botinImpideAtacar(normalizado, figuraActor) && puertaParaGenio(normalizado, accion.hechizo)) {
          // M10: quien carga el oro no puede atacar con el Genio, pero sí abrir una puerta con él.
          accionEnsayo = { ...accion, parametros: { modo: 'puerta', puerta: puertaParaGenio(normalizado, accion.hechizo) } };
        } else if (tipo === 'lanzar_hechizo' && (accion.objetivos === undefined && accion.objetivo === undefined)) {
          const objs = manejador.objetivos?.(normalizado, accion);
          if (objs && objs.length > 0) {
            accionEnsayo = { ...accion, objetivos: [objs[0]] };
          }
        } else if (tipo === 'dar_objeto' && accion.a === undefined) {
          const objs = manejador.objetivos?.(normalizado, accion);
          if (objs && objs.length > 0) {
            accionEnsayo = { ...accion, a: objs[0] };
          }
        } else if (tipo === 'usar_objeto' && accion.objetivos === undefined && accion.objetivo === undefined) {
          const objs = manejador.objetivos?.(normalizado, accion);
          if (objs && objs.length > 0) {
            accionEnsayo = { ...accion, objetivos: [objs[0]] };
          }
        } else if (tipo === 'activar_habilidad' && accion.objetivo === undefined) {
          const objs = manejador.objetivos?.(normalizado, accion);
          if (objs && objs.length > 0) {
            accionEnsayo = { ...accion, objetivo: objs[0] };
          }
        }
        const ensayo = aplicar(normalizado, accionEnsayo);
        const rechazo = ensayo.eventos.find((evento) => evento.tipo === 'accion_rechazada');
        if (rechazo) {
          resultado.push({ ...accion, habilitada: false, motivo: rechazo.motivo });
        } else {
          resultado.push({ ...accion, habilitada: true });
        }
      } catch (error) {
        if (error instanceof AccionNoImplementada || error instanceof ResolutorNoImplementado) continue;
        throw error;
      }
    }
  }
  return resultado;
}

// Clave de la acción donde cae el 4.º argumento cuando es una cadena (A7-2).
const CLAVE_DE_EXTRA = {
  lanzar_hechizo: 'hechizo',
  activar_habilidad: 'habilidad',
  usar_objeto: 'objeto',
  beber_pocion: 'objeto',
  dar_objeto: 'objeto',
  equipar: 'objeto',
  recoger: 'objeto',
};

/**
 * Objetivos válidos de una acción. Firma única (A7-2): todos los manejadores reciben
 * `objetivos(estado, accion)` con una acción parcial `{tipo, actor, ...}`.
 *  - `actorOAccion`: id del actor (`'h1'`, `'jugador'`, `'zargon'`) o una acción parcial ya armada.
 *  - `tipoAccion`: tipo de la acción (si `actorOAccion` es una acción puede omitirse).
 *  - `extra`: cadena (se guarda en la clave que usa el tipo: `hechizo`, `habilidad`, `objeto`) o un objeto
 *    con más campos de la acción parcial (`modalidad`, `arma`, `habilidad`…).
 */
export function objetivosValidos(estado, actorOAccion, tipoAccion, extra) {
  if (!estado) return [];
  const normalizado = normalizarEstado(estado);
  let accion;
  if (actorOAccion !== null && typeof actorOAccion === 'object') {
    accion = { ...actorOAccion };
    if (tipoAccion !== undefined) accion.tipo = tipoAccion;
  } else {
    accion = { tipo: tipoAccion, actor: actorOAccion };
  }
  if (typeof extra === 'string') {
    const clave = CLAVE_DE_EXTRA[accion.tipo];
    if (clave && accion[clave] === undefined) accion[clave] = extra;
  } else if (extra !== null && typeof extra === 'object') {
    accion = { ...extra, ...accion };
  }
  return MANEJADORES[accion.tipo]?.objetivos?.(normalizado, accion) ?? [];
}

export function proponerZargon(estado) {
  if (!estado) return null;
  if (estado.fin != null) return null;
  if (['ganada', 'perdida', 'abandonada'].includes(estado.mision?.estado)) return null;
  if (estado.pendiente != null) return null;
  if (estado.turno?.fase !== 'zargon') return null;

  if (estado.turno.actor !== 'zargon') {
    const monstruo = figuraPorId(estado, estado.turno.actor);
    if (monstruo && monstruo.bando === 'monstruo' && estado.turno.accion_usada !== true) {
      const eleccion = elegirHechizoTerror(estado, monstruo);
      if (eleccion) {
        return {
          tipo: 'lanzar_hechizo',
          actor: monstruo.id,
          hechizo: eleccion.hechizo,
          objetivos: eleccion.objetivos,
        };
      }
    }
    return null;
  }

  const orden = ordenActivacion(estado);
  if (orden.length > 0) {
    return { tipo: 'activar_monstruo', actor: 'zargon', monstruo: orden[0] };
  }
  return { tipo: 'terminar_turno', actor: 'zargon' };
}

export function resumenMision(estado) {
  const heroes = (estado?.figuras ?? []).filter((figura) => figura?.bando === 'heroe');
  return {
    resultado: estado?.fin?.resultado ?? null,
    heroes_vivos: heroes.filter((figura) => figura.vivo !== false).map((figura) => figura.id),
    heroes_muertos: heroes.filter((figura) => figura.vivo === false).map((figura) => figura.id),
    heroes_salidos: clonar(estado?.fin?.heroes_salidos ?? []),
    cobran: clonar(estado?.fin?.cobran ?? []),
    sin_recompensa: clonar(estado?.fin?.sin_recompensa ?? []),
    recompensa_sugerida: clonar(estado?.fin?.recompensa_sugerida ?? {}),
  };
}
