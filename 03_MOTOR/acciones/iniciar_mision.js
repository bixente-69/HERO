import { esAliadoDeMision } from '../nucleo/turno.js';
import { casillaLibreEnEscalera, enEscalera } from '../nucleo/escalera.js';
import { casillasDePieza, ORDEN_DIRECCIONES, vecina } from '../nucleo/coordenadas.js';
import { clonar, figuraPorId } from '../nucleo/estado.js';
import { casillasVisibles } from '../geometria/vision.js';
import { puedePasar, salaDe } from '../geometria/geometria.js';
import { revelar } from '../geometria/niebla.js';
import { repartoDeMagia } from '../nucleo/reparto_magia.js';
import { resolverAnillo } from '../nucleo/anillo_hechizos.js';

export const tipo = 'iniciar_mision';
export const tanda = 'A3a';

function casillaLibrePara(estado, figura, pos) {
  const ocupadas = casillasDePieza({ ...figura, pos });
  if (ocupadas.length === 0) return false;
  return ocupadas.every((casilla) => {
    if (casilla !== pos) {
      const paso = puedePasar(estado, pos, casilla, { figuras: true, figura: figura.id });
      if (!paso.permitido) return false;
    }
    return !(estado.figuras ?? []).some((otra) => (
      otra?.id !== figura.id && otra?.vivo !== false && otra?.pos != null
      && casillasDePieza(otra).includes(casilla)
    )) && !(estado.tablero?.muebles ?? []).some((pieza) => casillasDePieza(pieza).includes(casilla))
      && !(estado.tablero?.casillas_bloqueadas ?? []).some((pieza) => casillasDePieza(pieza).includes(casilla))
      // C1: nadie empieza la misión encima de una trampa (La Maga M05 trae dos fosos justo tras la puerta de entrada).
      && !(estado.tablero?.trampas ?? []).some((t) => t?.pos != null && t.desactivada !== true && casillasDePieza(t).includes(casilla));
  });
}

function colocarEnSala(estado, heroes, inicio) {
  if (heroes.length === 0) return;
  const escalera = new Set(casillasDePieza(estado.tablero?.escalera ?? {}));
  const inicioEnEscalera = escalera.has(inicio.at);
  const visitadas = new Set([inicio.at]);
  const cola = [inicio.at];
  const candidatas = [];

  // Los héroes no deben bloquear la búsqueda con posiciones residuales de preparación.
  for (const heroe of heroes) heroe.pos = null;

  while (cola.length > 0) {
    const actual = cola.shift();
    if ((inicioEnEscalera || !escalera.has(actual)) && casillaLibrePara(estado, heroes[0], actual)) {
      candidatas.push(actual);
    }
    for (const direccion of ORDEN_DIRECCIONES) {
      const siguiente = vecina(actual, direccion);
      if (siguiente == null || visitadas.has(siguiente)) continue;
      const paso = puedePasar(estado, actual, siguiente, { figuras: true });
      if (!paso.permitido) continue;
      visitadas.add(siguiente);
      cola.push(siguiente);
    }
  }

  for (const heroe of heroes) {
    const indice = candidatas.findIndex((pos) => casillaLibrePara(estado, heroe, pos));
    if (indice < 0) {
      heroe.pos = null;
      heroe.fuera = 'espera';
    } else {
      heroe.pos = candidatas.splice(indice, 1)[0];
      delete heroe.fuera;
    }
  }
}

export function aplicar(ctx, accion) {
  if (accion.actor !== 'sistema' && accion.actor !== 'jugador') {
    ctx.rechazar('no_permitido_a_figura');
  }
  if (ctx.estado.turno?.fase !== 'preparacion') ctx.rechazar('fuera_de_fase');
  if (!repartoDeMagia(ctx.estado).completo) ctx.rechazar('hechizos_sin_elegir');

  const orden = accion.orden != null
    ? clonar(accion.orden)
    : (ctx.estado.figuras ?? [])
        .filter((figura) => figura?.bando === 'heroe')
        .map((figura) => figura.id);
  if (!Array.isArray(orden)) ctx.rechazar('no_encontrado');

  const heroes = [];
  for (const id of orden) {
    const figura = figuraPorId(ctx.estado, id);
    if (!figura || figura.bando !== 'heroe') ctx.rechazar('no_encontrado');
    heroes.push(figura);
  }

  const escalera = ctx.estado.tablero?.escalera ?? null;
  const inicio = ctx.estado.mision?.inicio;
  if ((inicio?.modo === 'sala' || inicio?.modo === 'entrada') && typeof inicio.at === 'string') {
    colocarEnSala(ctx.estado, heroes, inicio);
  } else if (escalera) {
    for (const heroe of heroes) {
      if (enEscalera(ctx.estado, heroe)) {
        delete heroe.fuera;
        continue;
      }
      heroe.pos = null;
      const libre = casillaLibreEnEscalera(ctx.estado, heroe);
      if (libre != null) {
        heroe.pos = libre;
        delete heroe.fuera;
      } else {
        heroe.fuera = 'espera';
      }
    }
    if (heroes.length > 0 && !heroes.some((heroe) => heroe.pos != null)) {
      ctx.rechazar('escalera_sin_sitio');
    }
  } else {
    for (const heroe of heroes) {
      if (heroe.pos == null) ctx.rechazar('heroe_sin_posicion');
      delete heroe.fuera;
    }
  }

  for (const puerta of ctx.estado.tablero?.puertas ?? []) {
    if (puerta.estado === 'abierta') puerta.estado = 'cerrada';
  }
  for (const heroe of heroes) {
    if (heroe.pc_max != null) heroe.pc = heroe.pc_max;
    if (heroe.pm_max != null) heroe.pm = heroe.pm_max;
  }

  ctx.estado.mision.estado = 'en_curso';
  ctx.estado.turno = {
    fase: 'heroes',
    ronda: 1,
    // A3h2: los aliados de misión juegan siempre al final de la fase de héroes, justo antes de Zargon
    orden: [
      ...orden,
      ...(ctx.estado.figuras ?? []).filter((figura) => esAliadoDeMision(figura)).map((figura) => figura.id),
    ],
    actor: heroes.find((heroe) => heroe.pos != null)?.id ?? null,
    jugaron: [],
    monstruos_activados: [],
    movimiento: {
      total: null,
      restante: 0,
      casillas_gastadas: 0,
      estado: 'sin_empezar',
    },
    accion_usada: false,
  };

  ctx.emitir({
    tipo: 'mision_iniciada',
    mision: ctx.estado.mision.id,
    heroes: orden,
    ronda: 1,
  });
  ctx.emitir({
    tipo: 'heroes_colocados',
    posiciones: heroes.filter((heroe) => heroe.pos != null).map((heroe) => ({ figura: heroe.id, pos: heroe.pos })),
  });
  for (const heroe of heroes) {
    if (heroe.fuera === 'espera') ctx.emitir({ tipo: 'heroe_en_espera', heroe: heroe.id });
  }

  const pergamino = ctx.estado.datos?.textos?.pergamino;
  if (typeof pergamino === 'string' && pergamino.length > 0) {
    ctx.emitir({
      tipo: 'texto_zona',
      clase: 'pergamino',
      texto: pergamino,
      publico: true,
    });
  }

  const origen = (inicio?.modo === 'sala' || inicio?.modo === 'entrada') ? inicio.at : (escalera?.pos ?? heroes[0]?.pos ?? null);
  if (origen) {
    const habitacion = salaDe(ctx.estado.datos.geometria, origen);
    const datos = {
      por: orden[0],
      motivo: 'inicio',
    };
    if (orden.length === 0) delete datos.por;
    if (habitacion) {
      revelar(ctx, { ...datos, salas: [habitacion] });
    } else {
      // C1: al entrar por una puerta los héroes forman en fila por el pasillo. Se destapa lo que
      // ve cada uno desde su casilla, sin que los compañeros se tapen la vista (si no, el
      // primero se queda sin ninguna casilla descubierta a la que moverse).
      const desde = inicio?.modo === 'entrada'
        ? [origen, ...heroes.map((heroe) => heroe.pos).filter(Boolean)]
        : [origen];
      const opciones = inicio?.modo === 'entrada' ? { ignorarFiguras: true, rozarEsquinas: true } : { ignorarMonstruos: true, rozarEsquinas: true };
      revelar(ctx, {
        ...datos,
        casillas: desde.flatMap((casilla) => [casilla, ...casillasVisibles(ctx.estado, casilla, opciones)]),
      });
    }
  }

  ctx.emitir({ tipo: 'fase_cambiada', fase: 'heroes', ronda: 1 });
  ctx.emitir({ tipo: 'ronda_iniciada', ronda: 1 });
  const primero = heroes.find((heroe) => heroe.pos != null);
  if (primero) {
    ctx.emitir({ tipo: 'turno_heroe_iniciado', heroe: primero.id });
  }
}

export const resolutores = { anillo_hechizos: resolverAnillo };

export function plantillas() {
  return [{ tipo, actor: 'sistema' }];
}

export function objetivos() {
  return [];
}
