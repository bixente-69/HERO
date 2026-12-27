import { llevaAnilloHechizos } from './anillo_hechizos.js';
import { entradaCatalogo, figuraPorId } from './estado.js';
import { lineaDeVision, casillasDelSegmento } from '../geometria/vision.js';
import { resolverEntrada } from './efectos.js';
import { parseCasilla } from './coordenadas.js';
import { salaDe } from '../geometria/geometria.js';
import { estaInactiva } from './estados.js';
import { MOTIVO_BOTIN, botinImpideActuar } from './botin.js';
import { limiteDeObjetivo } from './objetos_nuevos.js';

export const PM_POR_HECHIZO = 1;

function objetoValido(valor) {
  return valor != null && typeof valor === 'object' && !Array.isArray(valor);
}

function catalogoTotal(catalogo) {
  if (!objetoValido(catalogo)) return [];
  if (catalogo.hechizos && objetoValido(catalogo.hechizos)) {
    return Object.values(catalogo.hechizos);
  }
  const lista = [];
  for (const [nombreColeccion, coleccion] of Object.entries(catalogo)) {
    if (nombreColeccion === 'efectos_motor') continue;
    if (objetoValido(coleccion)) {
      for (const entrada of Object.values(coleccion)) {
        if (objetoValido(entrada) && (entrada.clase === 'hechizo' || entrada.soporte === 'carta')) {
          lista.push(entrada);
        }
      }
    }
  }
  return lista;
}

export function lanzadorPermitido(entrada, heroeRef) {
  if (!heroeRef) return true;
  const lanzadores = entrada?.lanzadores;
  if (Array.isArray(lanzadores)) return lanzadores.includes(heroeRef);
  if (typeof lanzadores === 'string') return lanzadores === heroeRef;
  return false;
}

export function gruposDeHeroe(catalogo, heroeRef) {
  const grupos = new Set();
  for (const entrada of catalogoTotal(catalogo)) {
    if (entrada.soporte && entrada.soporte !== 'carta') continue;
    if (entrada.tipo !== 'heroico') continue;
    if (!entrada.grupo) continue;
    if (lanzadorPermitido(entrada, heroeRef)) {
      grupos.add(entrada.grupo);
    }
  }
  return [...grupos].sort();
}

export function hechizosDeGrupo(catalogo, grupo, heroeRef) {
  if (!grupo) return [];
  const encontrados = [];
  const canonicosVistos = new Set();

  for (const entrada of catalogoTotal(catalogo)) {
    if (entrada.soporte && entrada.soporte !== 'carta') continue;
    if (entrada.tipo !== 'heroico') continue;
    if (entrada.grupo !== grupo) continue;
    if (!lanzadorPermitido(entrada, heroeRef)) continue;

    const claveCanonica = entrada.misma_carta_que ?? entrada.variante_de ?? entrada.id;
    if (canonicosVistos.has(claveCanonica)) continue;
    canonicosVistos.add(claveCanonica);
    encontrados.push(entrada);
  }
  return encontrados;
}

const CATEGORIAS_DE_OBJETO = new Set([
  'arma', 'armadura', 'pocion', 'objeto', 'herramienta', 'reactivo', 'artefacto', 'tesoro',
]);

/**
 * ¿Es `id` un pergamino (un hechizo de un solo uso que se lleva en el equipo)?
 * Un objeto de equipo con efectos (escudo, espada larga, poción…) NO lo es (hueco A7-8):
 * se reconoce por `clase`/`categoria` del catálogo o del solapamiento de efectos.
 */
export function esPergamino(catalogo, id) {
  if (!objetoValido(catalogo) || typeof id !== 'string' || id.length === 0) return false;
  const resuelta = resolverEntrada(catalogo, id);
  const entrada = resuelta?.entrada ?? null;
  const solapamiento = objetoValido(catalogo.efectos_motor) ? catalogo.efectos_motor[id] : null;
  const clase = entrada?.clase ?? solapamiento?.clase ?? null;
  const categoria = entrada?.categoria ?? solapamiento?.categoria ?? null;
  if (
    entrada?.soporte === 'pergamino'
    || categoria === 'pergamino'
    || clase === 'pergamino'
  ) return true;
  if (clase === 'objeto' || solapamiento?.clase === 'objeto' || CATEGORIAS_DE_OBJETO.has(categoria)) {
    return false;
  }
  return clase === 'hechizo' || solapamiento?.clase === 'hechizo';
}

/**
 * Localiza un hechizo de la figura: una carta (`figura.hechizos`) o un pergamino
 * (`figura.equipo`). Si se pasa `catalogo`, un elemento del equipo solo cuenta como
 * pergamino cuando `esPergamino` lo confirma (A7-8); sin catálogo se conserva el
 * comportamiento anterior (cualquier id del equipo).
 */
export function hechizoDeFigura(figura, id, catalogo) {
  if (!figura || !id) return null;

  // 25/12/2026 (M14): si tiene la misma carta repetida (los dos Miedo del brujo), cuenta la primera que quede sin usar.
  const cartas = (figura.hechizos ?? []).filter((item) => (typeof item === 'string' ? item : item?.ref ?? item?.id) === id);
  if (cartas.length > 0) {
    const registro = cartas.find((item) => !item?.usado) ?? cartas[0];
    // R20: la segunda carta de un héroe es la del Anillo de Hechizos: sin él puesto, no se puede lanzar otra vez.
    const gastada = figura.bando === 'heroe' && cartas.some((item) => item?.usado) && !llevaAnilloHechizos(figura);
    return { ref: id, usado: Boolean(registro?.usado) || gastada, desde: 'carta', registro };
  }

  for (let i = 0; i < (figura.equipo ?? []).length; i++) {
    const item = figura.equipo[i];
    const ref = typeof item === 'string' ? item : item?.ref ?? item?.id;
    if (ref === id) {
      if (catalogo !== undefined && !esPergamino(catalogo, id)) continue;
      return {
        ref,
        usado: false,
        desde: 'pergamino',
        indiceEquipo: i,
        registro: item,
      };
    }
  }

  return null;
}

export function lineaDeVisionHechizo(estado, desde, hacia) {
  // Hechizos: rozar la punta de una esquina por fuera deja lanzar (decisión 15/12/2026).
  return lineaDeVision(estado, desde, hacia, { rozarEsquinas: true });
}

/**
 * Comprueba si una figura está excluida como objetivo de un hechizo por la lista `no_afecta_a`.
 * Revisa ref, faccion, tipo de la figura y id, faccion, tipo, nombre de su ficha del catálogo,
 * normalizados sin tildes y en minúsculas.
 * Si contiene cualquiera de las cadenas de `no_afecta_a` (también normalizadas), devuelve true.
 * También está excluida la figura a la que solo hieren ciertas armas (`inmunidad.salvo_armas`: el Señor de los Brujos):
 * ningún hechizo le afecta, tampoco los que no hacen daño (Dormir, Tempestad). Los que se lanza a sí misma sí valen.
 */
export function excluidoPorHechizo(estado, restricciones, figura, lanzadorId = null) {
  if (!figura) return false;
  if (Array.isArray(figura.inmunidad?.salvo_armas) && figura.id !== lanzadorId) return true;
  if (limiteDeObjetivo(restricciones?.objetivos, restricciones?.id, figura)) return true; // R19: jefes, tamaño, sin repetir
  const noAfectaA = Array.isArray(restricciones?.no_afecta_a)
    ? restricciones.no_afecta_a
    : (restricciones?.no_afecta_a ? [restricciones.no_afecta_a] : []);
  if (noAfectaA.length === 0) return false;

  const ficha = figura.ref ? (entradaCatalogo(estado, figura.ref) ?? {}) : {};
  const texto = [figura.ref, figura.faccion, figura.tipo, ficha.id, ficha.faccion, ficha.tipo, ficha.nombre]
    .filter(Boolean).join(' ').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  return noAfectaA.some((item) => {
    const cad = String(item).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    return cad.length > 0 && texto.includes(cad);
  });
}

/** 26/12/2026 (Luna M6): a unos monstruos la misión les deja un hechizo de héroe (`como_terror`): lo lanzan como los de Terror, a los héroes. */
export function comoTerror(figura, id) {
  return figura?.bando === 'monstruo' && (figura.hechizos ?? []).some((h) => h?.como_terror === true && (h.ref ?? h.id) === id);
}

export function candidatosHechizo(estado, figura, id) {
  if (!estado || !figura || !id) return [];
  const catalogo = estado.datos?.catalogo ?? {};
  const resuelta = resolverEntrada(catalogo, id);
  const entrada = resuelta?.entrada ?? entradaCatalogo(estado, id);
  if (!entrada) return [];

  const restricciones = catalogo.efectos_motor?.[id] ?? entrada;
  const config = resuelta?.objetivos ?? entrada.objetivos ?? {};
  const tipoObj = comoTerror(figura, id) ? 'heroe' : (config.tipo ?? entrada.objetivo ?? 'heroe_o_monstruo');
  const alcance = config.alcance ?? entrada.alcance ?? 'linea_de_vision';
  const incluyeLanzador = config.incluye_lanzador ?? entrada.incluye_lanzador ?? (tipoObj !== 'monstruo');

  if (tipoObj === 'lanzador') {
    return [{
      id: figura.id,
      ok: true,
      motivo: null,
      bloqueado_por: null,
      camino: null,
    }];
  }

  const posLanzador = figura.pos;
  if (!posLanzador) return [];

  const candidatos = [];
  for (const otra of estado.figuras ?? []) {
    if (!otra || otra.vivo === false || !otra.pos || otra.oculto === true) continue;
    if (excluidoPorHechizo(estado, restricciones, otra, figura.id)) continue;

    if (otra.id === figura.id) {
      if (!incluyeLanzador && tipoObj !== 'lanzador') continue;
    }

    if (tipoObj === 'heroe') {
      if (otra.bando !== 'heroe' && otra.bando !== 'aliado') continue;
    } else if (tipoObj === 'monstruo') {
      if (otra.bando !== 'monstruo') continue;
    } else if (tipoObj === 'aliado') {
      if (otra.bando !== 'aliado') continue;
    }

    if (alcance === 'lanzador') {
      if (otra.id === figura.id) {
        candidatos.push({
          id: otra.id,
          ok: true,
          motivo: null,
          bloqueado_por: null,
          camino: null,
        });
      } else {
        candidatos.push({
          id: otra.id,
          ok: false,
          motivo: 'fuera_de_alcance',
          bloqueado_por: null,
          camino: null,
        });
      }
    } else if (alcance === 'adyacente') {
      const p1 = parseCasilla(posLanzador);
      const p2 = parseCasilla(otra.pos);
      const esAdy = Boolean(p1 && p2 && Math.abs(p1.c - p2.c) + Math.abs(p1.r - p2.r) === 1);
      if (esAdy) {
        candidatos.push({
          id: otra.id,
          ok: true,
          motivo: null,
          bloqueado_por: null,
          camino: null,
        });
      } else {
        candidatos.push({
          id: otra.id,
          ok: false,
          motivo: 'fuera_de_alcance',
          bloqueado_por: null,
          camino: null,
        });
      }
    } else if (alcance === 'linea_de_vision') {
      if (otra.id === figura.id) {
        candidatos.push({
          id: otra.id,
          ok: true,
          motivo: null,
          bloqueado_por: null,
          camino: null,
        });
      } else {
        const los = lineaDeVisionHechizo(estado, posLanzador, otra.pos);
        if (los.visible) {
          candidatos.push({
            id: otra.id,
            ok: true,
            motivo: null,
            bloqueado_por: null,
            camino: casillasDelSegmento(posLanzador, otra.pos),
          });
        } else {
          const bloqueado_por = los.bloqueado_por === 'puerta_cerrada' ? 'puerta' : los.bloqueado_por;
          candidatos.push({
            id: otra.id,
            ok: false,
            motivo: 'sin_linea_de_vision',
            bloqueado_por,
            camino: null,
          });
        }
      }
    } else if (alcance === 'habitacion' || alcance === 'sala') {
      const geom = estado.datos?.geometria;
      let enMismaSala = true;
      if (geom) {
        const s1 = salaDe(geom, posLanzador);
        const s2 = salaDe(geom, otra.pos);
        enMismaSala = Boolean(s1 && s1 === s2);
      }
      if (enMismaSala) {
        candidatos.push({
          id: otra.id,
          ok: true,
          motivo: null,
          bloqueado_por: null,
          camino: null,
        });
      } else {
        candidatos.push({
          id: otra.id,
          ok: false,
          motivo: 'fuera_de_alcance',
          bloqueado_por: null,
          camino: null,
        });
      }
    } else {
      candidatos.push({
        id: otra.id,
        ok: true,
        motivo: null,
        bloqueado_por: null,
        camino: null,
      });
    }
  }

  return candidatos.sort((a, b) => (a.id < b.id ? -1 : (a.id > b.id ? 1 : 0)));
}

export function objetivosValidos(estado, figura, id) {
  return candidatosHechizo(estado, figura, id)
    .filter((c) => c.ok)
    .map((c) => c.id)
    .sort();
}

export function puedeLanzar(estado, figura, id, opciones = {}) {
  if (estado.fin != null || ['ganada', 'perdida', 'abandonada'].includes(estado.mision?.estado)) {
    return { ok: false, motivo: 'partida_terminada' };
  }
  if (estado.pendiente != null) {
    return { ok: false, motivo: 'pendiente_sin_resolver' };
  }

  if (!figura || figura.vivo === false) {
    return { ok: false, motivo: 'figura_muerta' };
  }
  const bandosPermitidos = ['heroe', 'aliado', 'monstruo'];
  if (!bandosPermitidos.includes(figura.bando)) {
    return { ok: false, motivo: 'no_permitido_a_figura' };
  }
  if (estaInactiva(estado, figura)) {
    return { ok: false, motivo: 'no_permitido_a_figura' };
  }

  const turno = estado.turno;
  if (figura.bando === 'heroe' || figura.bando === 'aliado') {
    if (turno?.fase !== 'heroes') return { ok: false, motivo: 'fuera_de_fase' };
    if (turno?.actor !== figura.id) return { ok: false, motivo: 'no_es_su_turno' };
  } else {
    if (turno?.actor !== figura.id && turno?.actor !== 'zargon') return { ok: false, motivo: 'no_es_su_turno' };
    if (turno?.fase !== 'zargon') return { ok: false, motivo: 'fuera_de_fase' };
  }

  const resuelta = resolverEntrada(estado.datos?.catalogo ?? {}, id);
  const entrada = resuelta?.entrada ?? entradaCatalogo(estado, id);
  if (!entrada) {
    return { ok: false, motivo: 'objetivo_invalido' };
  }

  const esTerror = entrada.tipo === 'terror';
  if ((figura.bando === 'heroe' || figura.bando === 'aliado') && esTerror) {
    return { ok: false, motivo: 'solo_zargon' };
  }

  const hechizoFig = hechizoDeFigura(figura, id, estado.datos?.catalogo ?? {});
  if (!hechizoFig) {
    return { ok: false, motivo: 'sin_hechizo' };
  }

  if (botinImpideActuar(estado, figura)) {
    return { ok: false, motivo: MOTIVO_BOTIN };
  }

  if (hechizoFig.usado) {
    return { ok: false, motivo: 'hechizo_ya_usado' };
  }

  if (turno?.accion_usada === true && !segundoHechizoPermitido(estado, figura, id)) {
    return { ok: false, motivo: 'accion_ya_usada' };
  }

  // Decisión 102: un pergamino no cuesta Mente.
  if (hechizoFig.desde !== 'pergamino' && figura.bando !== 'monstruo' && figura.pm !== undefined) {
    const coste = resuelta?.coste_pm ?? entrada.coste_pm ?? PM_POR_HECHIZO;
    if (figura.pm < coste) {
      return { ok: false, motivo: 'pm_insuficientes' };
    }
  }

  const config = resuelta?.objetivos ?? entrada.objetivos ?? {};
  if (config.fuera_de_foso === true && figura.en_foso === true) return { ok: false, motivo: 'objetivo_invalido' }; // R19: Intercambio
  const esProyectil = (resuelta?.efectos ?? []).some((e) => e.tipo === 'proyectil');
  const requiereObjetivos = config.tipo !== 'area' && entrada.objetivo !== 'area' && !esProyectil;

  if (opciones.objetivos !== undefined) {
    const lista = Array.isArray(opciones.objetivos) ? opciones.objetivos : [opciones.objetivos];
    if (requiereObjetivos && lista.length === 0) {
      return { ok: false, motivo: 'objetivo_invalido' };
    }
    for (const item of lista) {
      const objId = typeof item === 'string' ? item : item?.id;
      const objFig = figuraPorId(estado, objId);
      if (!objFig || objFig.vivo === false) {
        return { ok: false, motivo: 'objetivo_invalido' };
      }
      const validos = objetivosValidos(estado, figura, id);
      if (!validos.includes(objFig.id)) {
        const alcance = config.alcance ?? entrada.alcance ?? 'linea_de_vision';
        if (alcance === 'linea_de_vision') {
          const los = lineaDeVisionHechizo(estado, figura.pos, objFig.pos);
          if (!los.visible) return { ok: false, motivo: 'sin_linea_de_vision' };
        }
        if (alcance === 'adyacente') {
          const p1 = parseCasilla(figura.pos);
          const p2 = parseCasilla(objFig.pos);
          if (p1 && p2 && Math.abs(p1.c - p2.c) + Math.abs(p1.r - p2.r) !== 1) {
            return { ok: false, motivo: 'fuera_de_alcance' };
          }
        }
        if (alcance === 'habitacion' || alcance === 'sala') {
          const geom = estado.datos?.geometria;
          if (geom && salaDe(geom, figura.pos) !== salaDe(geom, objFig.pos)) {
            return { ok: false, motivo: 'fuera_de_alcance' };
          }
        }
        return { ok: false, motivo: 'objetivo_invalido' };
      }
    }
  }

  return { ok: true };
}

// Varita de Celeridad (fase 1 de equipo, 16/12/2026): «permite a un Héroe lanzar dos Hechizos distintos en su turno en lugar de un
// solo Hechizo». Basta con llevarla (artefacto permanente, `bonus.hechizos_por_turno`). El segundo hechizo solo vale si la acción
// del turno ya se gastó lanzando UN hechizo, y tiene que ser otro distinto.
export const VARITAS_DOS_HECHIZOS = ['varita_celeridad'];

export function hechizosPorTurno(figura, catalogo = {}) {
  let maximo = 1;
  for (const pieza of Array.isArray(figura?.equipo) ? figura.equipo : []) {
    const ref = typeof pieza === 'string' ? pieza : pieza?.ref;
    if (!ref) continue;
    const entrada = catalogo?.mobiliario_tesoros_elementos?.[ref] ?? catalogo?.equipo?.[ref] ?? catalogo?.artefactos?.[ref] ?? null;
    const cifra = Number.isInteger(entrada?.bonus?.hechizos_por_turno) ? entrada.bonus.hechizos_por_turno
      : (VARITAS_DOS_HECHIZOS.includes(ref) ? 2 : 1);
    if (cifra > maximo) maximo = cifra;
  }
  return maximo;
}

export function hechizosDelTurno(estado, figura) {
  const registro = estado?.turno?.hechizos_turno;
  if (!registro || registro.actor !== figura?.id || registro.ronda !== estado?.turno?.ronda) return [];
  return Array.isArray(registro.lista) ? registro.lista : [];
}

export function segundoHechizoPermitido(estado, figura, id) {
  const turno = estado?.turno;
  if (turno?.accion_usada !== true || turno?.accion !== 'lanzar_hechizo') return false;
  if (figura?.bando !== 'heroe' && figura?.bando !== 'aliado') return false;
  const previos = hechizosDelTurno(estado, figura);
  if (previos.length === 0 || previos.length >= hechizosPorTurno(figura, estado?.datos?.catalogo ?? {})) return false;
  return id == null || !previos.includes(id);
}
