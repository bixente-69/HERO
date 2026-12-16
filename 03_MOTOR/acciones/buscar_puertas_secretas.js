import { abrirSecretaHallada } from './abrir_puerta.js';
import {
  comprobarBando,
  esActorEspecial,
  obtenerFiguraActor,
} from '../nucleo/comprobaciones.js';
import {
  comprobarTurnoDeFigura,
  consumirAccion,
} from '../nucleo/turno.js';
import { enZona, monstruosALaVista, zonaDeBusqueda } from '../nucleo/zona.js';
import { vecina, ORDEN_DIRECCIONES } from '../nucleo/coordenadas.js';
import { puedePasar, salaDe } from '../geometria/geometria.js';
import { busquedaProhibida } from './buscar_tesoro.js';

/**
 * 10/12/2026 (pedido del usuario, «La Gran Puerta»): en un pasillo se registran también las paredes del tramo que se ve,
 * incluidas las de la casilla contigua al final del tramo (antes, desde M5 no se hallaba la secreta bajo O7 aunque
 * se viera el fondo del pasillo). Se añade a la zona cada casilla de pasillo pegada a una vista sin pared en medio.
 */
function zonaParaPuertas(estado, zona) {
  if (zona.sala != null) return zona;
  const geom = estado?.datos?.geometria;
  const casillas = new Set(zona.casillas);
  for (const cas of zona.casillas) {
    for (const dir of ORDEN_DIRECCIONES) {
      const sig = vecina(cas, dir);
      if (!sig || casillas.has(sig) || salaDe(geom, sig) !== null) continue;
      if (puedePasar(estado, cas, sig, { figuras: false }).permitido) casillas.add(sig);
    }
  }
  return { ...zona, casillas: [...casillas] };
}

export const tipo = 'buscar_puertas_secretas';
export const tanda = 'A3b';

export function aplicar(ctx, accion) {
  if (esActorEspecial(accion.actor)) {
    ctx.rechazar('no_permitido_a_figura');
  }

  const figura = obtenerFiguraActor(ctx);
  comprobarBando(ctx, figura, ['heroe', 'aliado']);
  comprobarTurnoDeFigura(ctx, figura);
  if (busquedaProhibida(ctx.estado, figura, 'puertas_secretas')) ctx.rechazar('busqueda_prohibida');

  if (ctx.estado.turno.accion_usada) {
    ctx.rechazar('accion_ya_usada');
  }

  const declaraciones = ctx.estado.turno?.declaraciones;
  const tieneDeclaracion =
    accion.declarada === true ||
    (Array.isArray(declaraciones) &&
      declaraciones.some((d) => d?.tipo === 'busqueda_puertas_secretas'));
  if (!tieneDeclaracion) {
    ctx.rechazar('declaracion_requerida');
  }

  const monstruos = monstruosALaVista(ctx.estado, figura);
  if (monstruos.length > 0) {
    ctx.rechazar('monstruos_a_la_vista');
  }

  const zona = zonaDeBusqueda(ctx.estado, figura);
  const puertas = ctx.estado.tablero?.puertas ?? [];
  const hallazgos = puertas.filter(
    (p) => p.estado === 'secreta' && !p.descubierta && p.sello?.oculta !== true && enZona(zonaParaPuertas(ctx.estado, zona), ctx.estado, p)
  );

  consumirAccion(ctx, tipo);

  const evBusqueda = {
    tipo: 'busqueda_realizada',
    actor: accion.actor,
    que: 'puertas_secretas',
    hallazgos: hallazgos.map((p) => p.id),
  };
  if (zona.sala != null) {
    evBusqueda.zona = zona.sala;
  }
  ctx.emitir(evBusqueda);

  for (const p of hallazgos) {
    ctx.emitir({
      tipo: 'puerta_secreta_descubierta',
      puerta: p.id,
      pos: p.pos,
      por: accion.actor,
    });
    p.descubierta = true;
    // 16/12/2026 (R3, regla de la casa): hallada = abierta.
    abrirSecretaHallada(ctx, accion.actor, p);
  }
}

export function plantillas(estado, actor) {
  const turno = estado?.turno;
  if (!turno || turno.actor !== actor || turno.accion_usada) {
    return [];
  }
  const figura = estado?.figuras?.find((f) => f?.id === actor);
  if (
    !figura ||
    figura.vivo === false ||
    figura.pos == null ||
    figura.bando !== 'heroe' ||
    turno.fase !== 'heroes'
  ) {
    return [];
  }
  if (busquedaProhibida(estado, figura, 'puertas_secretas')) return [];
  return [{ tipo, actor, declarada: true }];
}

export function objetivos(estado, accion) {
  return [];
}
