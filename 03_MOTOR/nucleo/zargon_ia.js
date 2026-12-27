// zargon_ia.js — decisiones puras de la IA de Zargon (A3c §5).

import {
  casillasDePieza,
  compararCasillas,
  ORDEN_DIRECCIONES,
  vecina,
} from './coordenadas.js';
import { entradaCatalogo, figuraPorId } from './estado.js';
import { infoGeometria, puedePasar } from '../geometria/geometria.js';
import { casillasAlcanzables, casillasFosoParaMonstruos } from '../geometria/movimiento.js';
import { resolverEntrada } from './efectos.js';
import { comoTerror, lineaDeVisionHechizo, puedeLanzar, objetivosValidos } from './hechizos.js';
import { estaDominada, refsGuardadosDeAtravesar } from './estados.js';
import { umbralesDe, umbralEntre } from '../geometria/umbral.js';

function esObjetivoPosible(figura) {
  // C1: a un prisionero que quieren coger vivo (Gothar) los monstruos no le atacan.
  return (figura?.bando === 'heroe' || figura?.bando === 'aliado')
    && figura.no_objetivo !== true
    && figura.vivo !== false
    && figura.pos != null
    && figura.oculto !== true;
}

function esMonstruoActivo(figura) {
  return figura?.bando === 'monstruo'
    && figura.vivo !== false
    && figura.pos != null
    && figura.oculto !== true;
}

/** Héroes y aliados bajo Dominación: Zargon los mueve y ataca con ellos en su turno, después de sus monstruos. */
export function dominadosActivos(estado) {
  return (estado?.figuras ?? []).filter((f) => f?.vivo !== false && f?.pos != null && f.oculto !== true && estaDominada(estado, f));
}

export function objetivosPosibles(estado) {
  return (estado?.figuras ?? []).filter(esObjetivoPosible);
}

export function monstruosActivos(estado) {
  return (estado?.figuras ?? []).filter(esMonstruoActivo);
}

export function listaEquipo(estado) {
  const objetivos = objetivosPosibles(estado);
  const porId = new Map(objetivos.map((figura) => [figura.id, figura]));
  const incluidos = new Set();
  const ids = [];

  for (const id of estado?.turno?.orden ?? []) {
    if (!porId.has(id) || incluidos.has(id)) continue;
    incluidos.add(id);
    ids.push(id);
  }
  for (const figura of objetivos) {
    if (incluidos.has(figura.id)) continue;
    incluidos.add(figura.id);
    ids.push(figura.id);
  }
  return ids;
}

function casillasBloqueadasPorObjetivos(estado) {
  const bloqueadas = Object.create(null);
  for (const figura of estado?.figuras ?? []) {
    if (figura?.vivo === false || figura?.pos == null) continue;
    if (!['heroe', 'aliado', 'pnj'].includes(figura.bando)) continue;
    for (const casilla of casillasDePieza(figura)) bloqueadas[casilla] = true;
  }
  return bloqueadas;
}

export function mapaDistancias(estado, idObjetivo) {
  const objetivo = figuraPorId(estado, idObjetivo);
  const geometria = estado?.datos?.geometria;
  if (!objetivo?.pos || !geometria) return {};

  const info = infoGeometria(geometria);
  const bloqueadas = casillasBloqueadasPorObjetivos(estado);
  // 11/12/2026: los monstruos rodean los fosos a la vista.
  for (const foso of casillasFosoParaMonstruos(estado)) bloqueadas[foso] = true;
  const distancias = {};
  const cola = [];
  // 18/12/2026 (M10): los monstruos no cruzan las puertas-umbral (solo los héroes saltan por ellas).
  const umbrales = umbralesDe(estado);

  for (const casilla of casillasDePieza(objetivo)) {
    if (!info.dentroDelTablero(casilla) || distancias[casilla] !== undefined) continue;
    distancias[casilla] = 0;
    cola.push(casilla);
  }

  for (let indice = 0; indice < cola.length; indice++) {
    const actual = cola[indice];
    for (const direccion of ORDEN_DIRECCIONES) {
      const siguiente = vecina(actual, direccion);
      if (!siguiente || distancias[siguiente] !== undefined || bloqueadas[siguiente]) continue;
      if (!puedePasar(estado, actual, siguiente, { figuras: false }).permitido) continue;
      if (umbrales.size > 0 && umbralEntre(umbrales, actual, siguiente)) continue;
      distancias[siguiente] = distancias[actual] + 1;
      cola.push(siguiente);
    }
  }

  return distancias;
}

function sonContiguas(estado, figuraA, figuraB) {
  const casillasB = new Set(casillasDePieza(figuraB));
  for (const casilla of casillasDePieza(figuraA)) {
    for (const direccion of ORDEN_DIRECCIONES) {
      const vecinaCasilla = vecina(casilla, direccion);
      if (!vecinaCasilla || !casillasB.has(vecinaCasilla)) continue;
      if (puedePasar(estado, casilla, vecinaCasilla, { figuras: false }).permitido) return true;
    }
  }
  return false;
}

function distanciaEnMapa(mapa, casilla) {
  return Object.prototype.hasOwnProperty.call(mapa, casilla) ? mapa[casilla] : Infinity;
}

export function distanciaMonstruo(estado, idMonstruo, idObjetivo) {
  const monstruo = figuraPorId(estado, idMonstruo);
  const objetivo = figuraPorId(estado, idObjetivo);
  if (!monstruo?.pos || !objetivo?.pos) return Infinity;
  // 1 = alguna casilla del monstruo es vecina ortogonal de alguna del objetivo SIN pared ni puerta cerrada entre medias (A3c §5)
  if (sonContiguas(estado, monstruo, objetivo)) return 1;
  return distanciaEnMapa(mapaDistancias(estado, idObjetivo), monstruo.pos);
}

export function elegirObjetivo(estado, idMonstruo) {
  const equipo = listaEquipo(estado);
  if (equipo.length === 0) {
    return { objetivo: null, motivo: 'sin_objetivo', distancia: null };
  }

  let mejor = null;
  let menorDistancia = Infinity;
  for (const idObjetivo of equipo) {
    const distancia = distanciaMonstruo(estado, idMonstruo, idObjetivo);
    if (distancia < menorDistancia) {
      mejor = idObjetivo;
      menorDistancia = distancia;
    }
  }

  if (mejor === null) {
    return { objetivo: null, motivo: 'sin_camino', distancia: null };
  }
  return { objetivo: mejor, motivo: null, distancia: menorDistancia };
}

function menorDistanciaAObjetivos(estado, idMonstruo, objetivos) {
  let menor = Infinity;
  for (const objetivo of objetivos) {
    const distancia = distanciaMonstruo(estado, idMonstruo, objetivo.id);
    if (distancia < menor) menor = distancia;
  }
  return menor;
}

function compararDistancias(a, b) {
  if (a === b) return 0;
  if (a === Infinity) return 1;
  if (b === Infinity) return -1;
  return a - b;
}

export function ordenActivacion(estado) {
  const activados = new Set(estado?.turno?.monstruos_activados ?? []);
  const objetivos = objetivosPosibles(estado);
  const indices = new Map((estado?.figuras ?? []).map((figura, indice) => [figura, indice]));

  return monstruosActivos(estado)
    .filter((monstruo) => !activados.has(monstruo.id))
    .map((monstruo) => ({
      id: monstruo.id,
      distancia: menorDistanciaAObjetivos(estado, monstruo.id, objetivos),
      indice: indices.get(monstruo),
    }))
    .sort((a, b) => compararDistancias(a.distancia, b.distancia) || a.indice - b.indice)
    .map((item) => item.id)
    .concat(dominadosActivos(estado).map((f) => f.id).filter((id) => !activados.has(id)));
}

function movimientoDe(estado, figura) {
  const entrada = figura?.ref ? entradaCatalogo(estado, figura.ref) : null;
  const valor = typeof figura?.movimiento === 'number'
    ? figura.movimiento
    : entrada?.stats?.movimiento;
  if (typeof valor !== 'number' || !Number.isFinite(valor) || valor <= 0) return 0;
  return Math.floor(valor);
}

function resultadoPlan(objetivo, motivo, ruta = [], ataca = false, apartarse = false) {
  return { objetivo, motivo, ruta, ataca, apartarse };
}

function compararCandidatas(a, b) {
  return compararDistancias(a.distancia, b.distancia)
    || a.coste - b.coste
    || compararCasillas(a.pos, b.pos);
}

export function planDeMonstruo(estado, idMonstruo) {
  const eleccion = elegirObjetivo(estado, idMonstruo);
  if (eleccion.objetivo === null) {
    return resultadoPlan(null, eleccion.motivo);
  }

  const monstruo = figuraPorId(estado, idMonstruo);
  const movimiento = movimientoDe(estado, monstruo);
  if (eleccion.distancia === 1) {
    const grande = (monstruo?.w ?? 1) > 1 || (monstruo?.h ?? 1) > 1;
    const apartarse = movimiento > 0 && !grande
      && estado?.ajustes?.zargon_persigue_tras_atacar !== false;
    return resultadoPlan(eleccion.objetivo, null, [], true, apartarse);
  }

  if ((monstruo?.w ?? 1) > 1 || (monstruo?.h ?? 1) > 1 || movimiento === 0) {
    return resultadoPlan(eleccion.objetivo, 'inmovil');
  }

  const distancias = mapaDistancias(estado, eleccion.objetivo);
  const distanciaOrigen = distanciaEnMapa(distancias, monstruo.pos);
  const candidatas = casillasAlcanzables(estado, idMonstruo, { limite: movimiento }).casillas
    .map((casilla) => ({
      ...casilla,
      distancia: distanciaEnMapa(distancias, casilla.pos),
    }))
    .filter((casilla) => casilla.distancia < distanciaOrigen)
    .sort(compararCandidatas);

  if (candidatas.length === 0) {
    return resultadoPlan(eleccion.objetivo, 'sin_camino');
  }

  const elegida = candidatas[0];
  return resultadoPlan(
    eleccion.objetivo,
    null,
    [...elegida.ruta],
    elegida.distancia === 1,
    false
  );
}


/**
 * Qué hace Zargon con un dominado que puede mover `movimiento` casillas: lo mismo que haría un monstruo en su sitio, contra los demás
 * héroes. Se calcula sobre una copia donde es un monstruo y las trampas armadas son casillas cerradas (no las pisa). Tampoco le gasta un
 * hechizo guardado de atravesar (A través de la Roca, Velo de Niebla): sigue siendo del héroe.
 */
export function planDeDominado(estado, id, movimiento) {
  const ocupadas = new Set((estado.figuras ?? []).filter((f) => f?.vivo !== false && f?.pos).map((f) => f.pos));
  const trampas = (estado.tablero?.trampas ?? [])
    .filter((t) => t?.pos && t.desactivada !== true && t.activada !== true && !ocupadas.has(t.pos))
    .map((t) => ({ id: `no_${t.id}`, pos: t.pos }));
  const deAtravesar = refsGuardadosDeAtravesar(estado, figuraPorId(estado, id));
  const sinAtravesar = (f) => (f.estados ?? []).filter((activo) => !deAtravesar.has(activo?.ref));
  return planDeMonstruo({
    ...estado,
    figuras: estado.figuras.map((f) => (f?.id === id ? { ...f, bando: 'monstruo', movimiento, estados: sinAtravesar(f) } : f)),
    tablero: { ...estado.tablero, casillas_bloqueadas: [...(estado.tablero?.casillas_bloqueadas ?? []), ...trampas] },
  }, id);
}

export function rutaDeApartarse(estado, idMonstruo) {
  const monstruo = figuraPorId(estado, idMonstruo);
  const movimiento = movimientoDe(estado, monstruo);
  const objetivos = objetivosPosibles(estado);
  if (!monstruo?.pos || movimiento === 0 || objetivos.length === 0) return null;
  if ((monstruo.w ?? 1) > 1 || (monstruo.h ?? 1) > 1) return null;

  const mapas = objetivos.map((objetivo) => mapaDistancias(estado, objetivo.id));
  const candidatas = casillasAlcanzables(estado, idMonstruo, { limite: movimiento }).casillas
    .filter((casilla) => !mapas.some((mapa) => distanciaEnMapa(mapa, casilla.pos) === 1))
    .map((casilla) => ({
      ...casilla,
      distancia: mapas.reduce(
        (menor, mapa) => Math.min(menor, distanciaEnMapa(mapa, casilla.pos)),
        Infinity
      ),
    }))
    .sort(compararCandidatas);

  return candidatas.length > 0 ? [...candidatas[0].ruta] : null;
}

function ocupaCasilla(pieza, casilla) {
  return pieza?.pos != null && casillasDePieza(pieza).includes(casilla);
}

function heroesAlcanzablesPorProyectil(estado, lanzador, efecto) {
  if (!lanzador?.pos || !estado?.datos?.geometria) return [];
  const info = infoGeometria(estado.datos.geometria);
  const alcance = efecto?.alcance == null ? Infinity : Math.max(0, Number(efecto.alcance) || 0);
  const alcanzados = [];

  for (const direccion of ORDEN_DIRECCIONES) {
    let actual = lanzador.pos;
    for (let pasos = 0; pasos < alcance; pasos++) {
      const siguiente = vecina(actual, direccion);
      if (!siguiente || !info.dentroDelTablero(siguiente)) break;

      const paso = puedePasar(estado, actual, siguiente, { figuras: false });
      if (paso.motivo === 'pared' || paso.motivo === 'puerta_cerrada') break;

      const bloqueada = (estado.tablero?.casillas_bloqueadas ?? []).some((cb) => ocupaCasilla(cb, siguiente));
      if (bloqueada) break;

      const muebleAlto = (estado.tablero?.muebles ?? []).some(
        (m) => ocupaCasilla(m, siguiente) && (m.altura ?? 'alto') !== 'bajo'
      );
      if (muebleAlto) break;

      const figurasEnCasilla = (estado.figuras ?? []).filter((f) => (
        f && f.id !== lanzador.id && f.vivo !== false && f.pos && casillasDePieza(f).includes(siguiente)
      ));

      for (const f of figurasEnCasilla) {
        if ((f.bando === 'heroe' || f.bando === 'aliado') && f.oculto !== true) {
          if (!alcanzados.includes(f.id)) alcanzados.push(f.id);
        }
      }

      if (figurasEnCasilla.length > 0 && efecto?.afecta === 'primero') {
        break;
      }

      actual = siguiente;
    }
  }

  return alcanzados;
}

/**
 * Decide si un monstruo lanza un hechizo de Terror:
 * El primer hechizo no usado de monstruo.hechizos (en su orden) de tipo Terror
 * que puedeLanzar/objetivosValidos permita sobre algún héroe vivo, con el héroe más cercano
 * por camino (criterio de IA existente) y empate por id.
 * Devuelve { hechizo, objetivos: [heroeId] } o null.
 */
export function elegirHechizoTerror(estado, monstruo) {
  const fig = typeof monstruo === 'string' ? figuraPorId(estado, monstruo) : monstruo;
  if (!fig || fig.vivo === false || !fig.pos || fig.bando !== 'monstruo') {
    return null;
  }
  if (!Array.isArray(fig.hechizos) || fig.hechizos.length === 0) {
    return null;
  }

  const catalogo = estado.datos?.catalogo ?? {};

  for (const item of fig.hechizos) {
    const ref = typeof item === 'string' ? item : (item?.ref ?? item?.id);
    const usado = typeof item === 'object' && item?.usado === true;
    if (!ref || usado) continue;

    const resuelta = resolverEntrada(catalogo, ref);
    const entrada = resuelta?.entrada ?? entradaCatalogo(estado, ref);
    if (!entrada) continue;

    const esTerror = entrada.tipo === 'terror' || comoTerror(fig, ref);
    if (!esTerror) continue;

    const puede = puedeLanzar(estado, fig, ref);
    if (!puede.ok) continue;

    const config = resuelta?.objetivos ?? entrada?.objetivos ?? {};
    const alcance = config.alcance ?? entrada?.alcance;
    const efectoProyectil = (resuelta?.efectos ?? entrada?.efectos ?? []).find(
      (e) => e && (e.tipo === 'proyectil' || e.tipo === 'ataque_en_linea')
    );
    const esProyectilRecto = alcance === 'linea_recta' || Boolean(efectoProyectil);

    // Invocar Muertos Vivientes no apunta a nadie: lo lanza en cuanto ve a un héroe.
    if (config.tipo === 'lanzador' && (resuelta?.efectos ?? []).some((e) => e?.tipo === 'invocar')) {
      const veHeroe = objetivosPosibles(estado).some((h) => lineaDeVisionHechizo(estado, fig.pos, h.pos).visible);
      if (veHeroe) return { hechizo: ref, objetivos: [fig.id] };
      continue;
    }

    let validos = objetivosValidos(estado, fig, ref);
    if (esProyectilRecto) {
      const alcanzables = new Set(heroesAlcanzablesPorProyectil(estado, fig, efectoProyectil));
      validos = validos.filter((id) => alcanzables.has(id));
    }

    // 25/12/2026 (M14): no repite el hechizo sobre quien ya sufre sus efectos (el segundo Miedo se perdía en el mismo héroe).
    const yaLoSufre = (f) => (f.estados ?? []).some((e) => (e?.origen ?? e?.ref ?? e?.id) === ref);
    const objetivosVivos = validos.filter((id) => {
      const objetivo = figuraPorId(estado, id);
      return objetivo
        && !yaLoSufre(objetivo)
        && (objetivo.bando === 'heroe' || objetivo.bando === 'aliado')
        && objetivo.no_objetivo !== true
        && objetivo.vivo !== false
        && objetivo.pos != null
        && objetivo.oculto !== true;
    });

    if (objetivosVivos.length === 0) continue;

    objetivosVivos.sort((aId, bId) => {
      const distA = distanciaMonstruo(estado, fig.id, aId);
      const distB = distanciaMonstruo(estado, fig.id, bId);
      if (distA !== distB) {
        if (distA === Infinity) return 1;
        if (distB === Infinity) return -1;
        return distA - distB;
      }
      return aId.localeCompare(bId);
    });

    const mejorObjetivo = objetivosVivos[0];
    return {
      hechizo: ref,
      objetivos: [mejorObjetivo],
    };
  }

  return null;
}
