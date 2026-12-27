import {
  comprobarBando,
  comprobarFaseYTurno,
  obtenerFiguraActor,
} from '../nucleo/comprobaciones.js';
import { elementoPorRef, figuraPorId } from '../nucleo/estado.js';
import { bordePuerta, salaDe } from '../geometria/geometria.js';
import { casillasVisibles } from '../geometria/vision.js';
import { revelar } from '../geometria/niebla.js';
import { esAliadoDeMision } from '../nucleo/turno.js';
import { consumirAccion, terminarTurnoHeroe } from '../nucleo/turno.js';
import { cerrojoDeSalida, enCasillaDeSalida, tiradaDeCerrojo } from '../nucleo/escalera.js';
import { estaInactiva } from '../nucleo/estados.js';
import { tirarDeSuceso } from '../nucleo/dados_suceso.js';

export const tipo = 'abrir_puerta';
export const tanda = 'A3a';

function puertaAdyacente(figura, puerta) {
  const { a, b } = bordePuerta(puerta);
  return b != null && (figura.pos === a || figura.pos === b);
}

export function abrirPuertaADistancia(ctx, actorId, puerta, { secreta = false } = {}) {
  puerta.estado = 'abierta';
  puerta.descubierta = true;
  if (secreta) puerta.secreta = true;
  ctx.emitir({
    tipo: 'puerta_abierta',
    actor: actorId,
    puerta: puerta.id,
    pos: puerta.pos,
    secreta,
  });

  const { a, b } = bordePuerta(puerta);
  const lados = [a, b].filter(Boolean);
  const geom = ctx.estado.datos?.geometria;
  const salas = [];
  const pasillos = [];
  for (const casilla of lados) {
    const sala = salaDe(geom, casilla);
    if (sala) {
      if (!salas.includes(sala)) salas.push(sala);
    } else {
      pasillos.push(casilla);
    }
  }

  const motivo = secreta ? 'puerta_secreta' : 'puerta_abierta';
  if (salas.length > 0) {
    revelar(ctx, { salas, por: actorId, motivo });
  }

  for (const casilla of pasillos) {
    const visiblesPasillo = casillasVisibles(ctx.estado, casilla, {
      ignorarMonstruos: true,
      rozarEsquinas: true,
    }).filter((c) => salaDe(geom, c) == null);
    revelar(ctx, {
      casillas: visiblesPasillo,
      por: actorId,
      motivo,
    });
  }
}

/**
 * 27/12/2026 (Kellar 9, la Puerta Oriental): la puerta de salida que se abre con una tirada. Quien está ante ella tira sus dados rojos y
 * la abre si saca su cifra de ahora o menos; si todos los dados salen 1, siempre. Si falla, acaba su turno. No gasta la acción.
 * Abierta, lo está para todos y toda la partida: desde ahí es una puerta de salida como las demás.
 */
function abrirCerrojoDeSalida(ctx, figura, puerta) {
  if (figura.bando !== 'heroe' || estaInactiva(ctx.estado, figura)) ctx.rechazar('no_permitido_a_figura');
  if (!enCasillaDeSalida(ctx.estado, figura)) ctx.rechazar('no_adyacente');
  const { dados: cantidad, cifra, valor } = tiradaDeCerrojo(puerta, figura);
  const unos = cantidad === 1 ? 'un 1 abre' : cantidad === 2 ? 'dos unos abren' : 'todo unos abre';
  const dados = tirarDeSuceso(ctx, figura, 'movimiento', cantidad, {
    titulo: valor > cantidad ? `Abrir la puerta de salida: hay que sacar ${valor} o menos` : `Abrir la puerta de salida: solo ${unos}`,
  });
  const resultado = dados.reduce((a, b) => a + b, 0) <= valor || dados.every((d) => d === 1);
  ctx.emitir({ tipo: 'prueba_de_puerta', actor: figura.id, puerta: puerta.id, dados, cifra, valor, resultado, salida: true });
  if (!resultado) {
    terminarTurnoHeroe(ctx, figura, 'prueba_fallida');
    return;
  }
  puerta.estado = 'abierta';
  puerta.descubierta = true;
  ctx.emitir({ tipo: 'puerta_abierta', actor: figura.id, puerta: puerta.id, pos: puerta.pos, secreta: false });
}

/**
 * 16/12/2026 (regla de la casa, R3): una puerta secreta HALLADA queda abierta en el acto
 * («la losa se mueve y se abre»), sin el paso de abrirla. Se ve lo que hay a los dos lados, como al abrir una puerta.
 * Si sigue sellada (p. ej. un sello de misión), se queda hallada pero cerrada hasta que se quite el sello.
 */
export function abrirSecretaHallada(ctx, actorId, puerta) {
  if (!puerta || puerta.estado !== 'secreta' || puerta.sello) return false;
  abrirPuertaADistancia(ctx, actorId, puerta, { secreta: true });
  return true;
}

/**
 * 16/12/2026 (R3): partidas guardadas antes de la regla. Devuelve una copia del estado con las secretas ya halladas
 * (y sin sello) abiertas y lo de detrás a la vista; { estado, abiertas } (abiertas = 0: el mismo estado sin tocar).
 */
export function abrirSecretasHalladas(estado) {
  const puertas = estado?.tablero?.puertas ?? [];
  if (!puertas.some((p) => p?.estado === 'secreta' && p.descubierta === true && !p.sello)) return { estado, abiertas: 0 };
  const copia = structuredClone(estado);
  const ctx = {
    estado: copia,
    eventos: [],
    emitir(ev) { this.eventos.push(ev); },
    rechazar(motivo) { throw new Error(motivo); },
  };
  let abiertas = 0;
  for (const p of copia.tablero.puertas) {
    if (p?.estado === 'secreta' && p.descubierta === true && abrirSecretaHallada(ctx, 'sistema', p)) abiertas += 1;
  }
  return { estado: copia, abiertas };
}

export function aplicarApertura(ctx, accion, secreta) {
  const figura = obtenerFiguraActor(ctx);
  comprobarBando(ctx, figura, ['heroe', 'aliado']);
  comprobarFaseYTurno(ctx, figura);

  const puerta = elementoPorRef(ctx.estado.tablero.puertas, accion.puerta);
  if (!puerta) ctx.rechazar('no_encontrado');
  if (puerta.sello) ctx.rechazar('puerta_sellada', puerta.sello.motivo);
  if (puerta.estado === 'abierta') ctx.rechazar('puerta_no_cerrada');
  if (secreta ? puerta.estado !== 'secreta' : puerta.estado === 'secreta') {
    ctx.rechazar('objetivo_invalido');
  }
  if (!secreta && puerta.estado !== 'cerrada') ctx.rechazar('objetivo_invalido');
  if (!secreta && cerrojoDeSalida(ctx.estado) === puerta) {
    abrirCerrojoDeSalida(ctx, figura, puerta);
    return;
  }
  if (!puertaAdyacente(figura, puerta)) ctx.rechazar('no_adyacente');

  if (puerta.prueba) {
    const cantidad = puerta.prueba.dados_por_heroe?.[figura.ref ?? figura.id] ?? puerta.prueba.dados_rojos ?? 2;
    const dados = tirarDeSuceso(ctx, figura, 'movimiento', cantidad, { titulo: puerta.prueba.cifra === 'mente' ? 'La puerta pide una prueba de Mente' : 'La puerta pide una prueba de Cuerpo' });
    const cifra = puerta.prueba.cifra === 'mente' ? (figura.pm_inicial ?? figura.pm_max ?? figura.pm) : (figura.pc_inicial ?? figura.pc_max ?? figura.pc);
    const resultado = dados.reduce((a, b) => a + b, 0) <= cifra;
    consumirAccion(ctx, 'abrir_puerta');
    ctx.emitir({ tipo: 'prueba_de_puerta', actor: figura.id, puerta: puerta.id, dados, cifra: puerta.prueba.cifra, valor: cifra, resultado });
    if (!resultado) return;
  }

  const { a, b } = bordePuerta(puerta);
  const ladoLejano = figura.pos === a ? b : a;
  puerta.estado = 'abierta';
  puerta.descubierta = true;
  if (secreta) puerta.secreta = true;
  ctx.emitir({
    tipo: 'puerta_abierta',
    actor: accion.actor,
    puerta: puerta.id,
    pos: puerta.pos,
    secreta,
  });

  const motivo = secreta ? 'puerta_secreta' : 'puerta_abierta';
  const habitacion = salaDe(ctx.estado.datos.geometria, ladoLejano);
  if (habitacion) {
    revelar(ctx, { salas: [habitacion], por: accion.actor, motivo });
  } else {
    const visiblesPasillo = casillasVisibles(ctx.estado, figura.pos, {
      ignorarMonstruos: true,
      rozarEsquinas: true,
    }).filter((casilla) => salaDe(ctx.estado.datos.geometria, casilla) == null);
    revelar(ctx, {
      casillas: visiblesPasillo,
      por: accion.actor,
      motivo,
    });
  }
}

export function aplicar(ctx, accion) {
  aplicarApertura(ctx, accion, false);
}

export function puertasAbribles(estado, actor, secreta) {
  const figura = figuraPorId(estado, actor);
  if (
    !figura ||
    figura.vivo === false ||
    !figura.pos ||
    !['heroe', 'aliado'].includes(figura.bando) ||
    (secreta && esAliadoDeMision(figura)) ||
    estado?.turno?.fase !== 'heroes' ||
    estado?.turno?.actor !== actor
  ) {
    return [];
  }
  return (estado?.tablero?.puertas ?? []).filter((puerta) => {
    if (secreta ? puerta.estado !== 'secreta' : puerta.estado !== 'cerrada') return false;
    // 16/12/2026: una secreta que nadie ha hallado no se ofrece (antes «…» la delataba si estabas pegado a ella).
    if (secreta && puerta.descubierta !== true) return false;
    if (puerta.sello) return false;
    if (puerta.id == null) return false;
    if (cerrojoDeSalida(estado) === puerta) return figura.bando === 'heroe' && enCasillaDeSalida(estado, figura);
    return puertaAdyacente(figura, puerta);
  });
}

export function plantillas(estado, actor) {
  return puertasAbribles(estado, actor, false).map((puerta) => ({
    tipo,
    actor,
    puerta: puerta.id,
  }));
}

export function objetivos(estado, accion) {
  const actor = typeof accion === 'string' ? accion : accion?.actor;
  return puertasAbribles(estado, actor, false).map((puerta) => puerta.id);
}
