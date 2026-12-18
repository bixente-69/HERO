import {
  comprobarBando,
  comprobarFaseYTurno,
  obtenerFiguraActor,
} from '../nucleo/comprobaciones.js';
import { casillasDePieza, ORDEN_DIRECCIONES } from '../nucleo/coordenadas.js';
import { casillasDeSala, infoGeometria, salaDe } from '../geometria/geometria.js';
import {
  casillasDelSegmento,
  casillasVisibles,
  lineaDeVision,
  puertasVisibles,
  rayo,
} from '../geometria/vision.js';
import { estaRevelada, revelar } from '../geometria/niebla.js';

export const tipo = 'mirar';
export const tanda = 'A3a';

// rozarEsquinas: lo que se descubre del mapa ve rozando la punta de una esquina (decisión 15/12/2026).
const OPCIONES_VISION = { ignorarMonstruos: true, rozarEsquinas: true };

function compararTexto(a, b) {
  const aa = String(a);
  const bb = String(b);
  return aa < bb ? -1 : aa > bb ? 1 : 0;
}

function idsUnicosOrdenados(ids) {
  return [...new Set(ids.filter((id) => id != null))].sort(compararTexto);
}

function tocaVisible(pieza, visibles) {
  return casillasDePieza(pieza).some((casilla) => visibles.has(casilla));
}

function informacionVisible(estado, actor, desde, casillas) {
  const visibles = new Set([desde, ...casillas]);
  const figuras = [];
  for (const figura of estado.figuras ?? []) {
    if (
      figura.id !== actor &&
      figura.vivo !== false &&
      figura.pos &&
      tocaVisible(figura, visibles)
    ) {
      figuras.push(figura.id);
    }
  }

  const elementos = [];
  const idsPuertas = new Set(puertasVisibles(estado, desde, OPCIONES_VISION));
  for (const puerta of estado.tablero?.puertas ?? []) {
    if (puerta.estado === 'secreta' || !idsPuertas.has(puerta.id)) continue;
    elementos.push(puerta.id);
  }
  for (const mueble of estado.tablero?.muebles ?? []) {
    if (tocaVisible(mueble, visibles)) elementos.push(mueble.id);
  }
  for (const bloqueada of estado.tablero?.casillas_bloqueadas ?? []) {
    if (bloqueada.id != null && tocaVisible(bloqueada, visibles)) elementos.push(bloqueada.id);
  }
  for (const objeto of estado.tablero?.objetos_suelo ?? []) {
    if (tocaVisible(objeto, visibles)) elementos.push(objeto.id);
  }
  return {
    figuras_visibles: idsUnicosOrdenados(figuras),
    elementos_visibles: idsUnicosOrdenados(elementos),
  };
}

// Los casos historicos permiten casillas bloqueadas sin id aunque el evento lo exige.
// Se completa solo una pieza visible, de forma determinista, antes de colocarla.
function completarIdsBloqueadasVisibles(estado, casillas) {
  const visibles = new Set(casillas);
  const usados = new Set();
  for (const figura of estado.figuras ?? []) if (figura?.id != null) usados.add(figura.id);
  for (const nombre of ['puertas', 'muebles', 'casillas_bloqueadas', 'trampas', 'objetos_suelo']) {
    for (const pieza of estado.tablero?.[nombre] ?? []) {
      if (pieza?.id != null) usados.add(pieza.id);
    }
  }

  for (const bloqueada of estado.tablero?.casillas_bloqueadas ?? []) {
    if (bloqueada.id != null || !tocaVisible(bloqueada, visibles)) continue;
    const base = String(bloqueada.pos).toLowerCase();
    let id = base;
    while (usados.has(id)) id += '_';
    bloqueada.id = id;
    usados.add(id);
  }
}

/**
 * Mirada completa (sin dirección) desde `desde`: revela lo visible y, si es una sala, la sala entera.
 * Es lo que hace `mirar` sin argumentos; `mover` la usa en cada casilla del recorrido (A8l, decisión 50).
 * No emite `visibilidad_calculada` (solo los eventos de la niebla); la figura debe estar en `desde` o ser irrelevante para la línea de visión.
 */
export function mirarDesde(ctx, actor, desde) {
  const geom = ctx.estado.datos.geometria;
  let visibles = casillasVisibles(ctx.estado, desde, OPCIONES_VISION);
  let salas = [];
  const habitacion = salaDe(geom, desde);
  if (habitacion) {
    salas = [habitacion];
    visibles = [...visibles, ...casillasDeSala(geom, habitacion)];
  }
  completarIdsBloqueadasVisibles(ctx.estado, visibles);
  revelar(ctx, { salas, casillas: visibles, por: actor, motivo: 'mirada' });
}

/**
 * 18/12/2026 (M10, Brynn atascado tras el umbral): un héroe o aliado que está en una casilla aún sin descubrir
 * (llegó por un traslado que no miró) mira desde ahí. Sin esto la pantalla no deja pulsar ninguna casilla para moverse.
 * Devuelve true si ha mirado.
 */
export function destaparSiOculto(ctx, figura) {
  if (!figura?.pos || figura.vivo === false) return false;
  if (figura.bando !== 'heroe' && figura.bando !== 'aliado') return false;
  if (!ctx?.estado?.datos?.geometria || !ctx.estado.tablero?.reveladas) return false;
  if (estaRevelada(ctx.estado, figura.pos)) return false;
  mirarDesde(ctx, figura.id, figura.pos);
  return true;
}

export function aplicar(ctx, accion) {
  const figura = obtenerFiguraActor(ctx);
  comprobarBando(ctx, figura, ['heroe', 'aliado']);
  comprobarFaseYTurno(ctx, figura);

  if (accion.direccion != null && accion.hacia != null) {
    ctx.rechazar('objetivo_invalido');
  }
  if (
    accion.direccion != null &&
    !ORDEN_DIRECCIONES.includes(accion.direccion)
  ) {
    ctx.rechazar('objetivo_invalido');
  }

  const desde = figura.pos;
  const geom = ctx.estado.datos.geometria;
  let visibles = [];
  let salas = [];
  let hacia;

  if (accion.hacia != null) {
    const info = infoGeometria(geom);
    if (!info.dentroDelTablero(accion.hacia)) ctx.rechazar('objetivo_invalido');
    const los = lineaDeVision(ctx.estado, desde, accion.hacia, OPCIONES_VISION);
    if (!los.visible) ctx.rechazar('sin_linea_de_vision');
    hacia = accion.hacia;
    visibles = casillasDelSegmento(desde, hacia);
  } else if (accion.direccion != null) {
    visibles = rayo(ctx.estado, desde, accion.direccion).filter(
      (casilla) =>
        lineaDeVision(ctx.estado, desde, casilla, OPCIONES_VISION).visible
    );
  } else {
    visibles = casillasVisibles(ctx.estado, desde, OPCIONES_VISION);
    const habitacion = salaDe(geom, desde);
    if (habitacion) {
      salas = [habitacion];
      visibles = [...visibles, ...casillasDeSala(geom, habitacion)];
    }
  }

  const informacion = informacionVisible(ctx.estado, accion.actor, desde, visibles);
  const evento = {
    tipo: 'visibilidad_calculada',
    desde,
    visible: true,
    bloqueado_por: 'ninguno',
    ...informacion,
  };
  if (hacia != null) evento.hacia = hacia;
  ctx.emitir(evento);

  completarIdsBloqueadasVisibles(ctx.estado, visibles);

  revelar(ctx, {
    salas,
    casillas: visibles,
    por: accion.actor,
    motivo: 'mirada',
  });
}

function actorPuedeMirar(estado, actor) {
  const figura = (estado?.figuras ?? []).find((f) => f?.id === actor);
  return Boolean(
    figura &&
      figura.vivo !== false &&
      figura.pos &&
      figura.bando === 'heroe' &&
      estado?.turno?.fase === 'heroes' &&
      estado?.turno?.actor === actor
  );
}

export function plantillas(estado, actor) {
  if (!actorPuedeMirar(estado, actor)) return [];
  return [
    { tipo, actor },
    ...ORDEN_DIRECCIONES.map((direccion) => ({ tipo, actor, direccion })),
  ];
}

export function objetivos() {
  return [...ORDEN_DIRECCIONES];
}
