import { figuraPorId } from './estado.js';
import { debePedirTirada } from './tiradas.js';
import { caducar, estaDominada, gastarGuardados } from './estados.js';
import { romperSinMonstruosALaVista, tirarParaRomper } from './rotura_estados.js';
import { casillaLibreDeEntrada, casillaLibreEnEscalera } from './escalera.js';
import { comprobarEncierro } from './encierro.js';
import { destaparSiOculto } from '../acciones/mirar.js';
import { acabarVinculosDe } from './vinculo.js';

export const COSTE_SALTO = 2;
export const PM_POR_DESCANSO = 1;

export const ACCIONES_DEL_ALIADO_DE_MISION = [
  'tirar_movimiento',
  'mover',
  'terminar_movimiento',
  'abrir_puerta',
  'saltar_trampa',
  'atacar',
  'terminar_turno',
]; // pendiente de confirmar

export function esAliadoDeMision(figura) {
  return figura?.bando === 'aliado' && figura?.comportamiento !== undefined;
}

export function ordenEfectivo(estado) {
  const orden = estado?.turno?.orden;
  if (Array.isArray(orden) && orden.length > 0) return orden;
  const heroes = (estado?.figuras ?? [])
    .filter((figura) => figura?.bando === 'heroe')
    .map((figura) => figura.id);
  const aliados = (estado?.figuras ?? [])
    .filter((figura) => esAliadoDeMision(figura))
    .map((figura) => figura.id);
  return [...heroes, ...aliados];
}

export function comprobarTurnoDeFigura(ctx, figura) {
  const turno = ctx.estado.turno;
  if (figura.bando === 'heroe' || figura.bando === 'aliado') {
    if (turno.fase !== 'heroes') ctx.rechazar('fuera_de_fase');
    if (turno.actor !== figura.id) ctx.rechazar('no_es_su_turno');
    return;
  }

  if (turno.actor !== figura.id) ctx.rechazar('no_es_su_turno');
  if (turno.fase !== 'zargon') ctx.rechazar('fuera_de_fase');
}

export function comprobarMovimientoNoTerminado(ctx) {
  if (ctx.estado.turno.movimiento.estado === 'terminado') {
    ctx.rechazar('movimiento_terminado');
  }
}

export function gastarMovimiento(ctx, n) {
  const movimiento = ctx.estado.turno.movimiento;
  movimiento.restante -= n;
  movimiento.casillas_gastadas += n;
  if (movimiento.estado !== 'terminado') movimiento.estado = 'en_curso';
}

export function consumirAccion(ctx, nombre) {
  const turno = ctx.estado.turno;
  if (turno.accion_usada) ctx.rechazar('accion_ya_usada');
  turno.accion_usada = true;
  turno.accion = nombre;
  if (turno.movimiento.estado === 'en_curso') {
    turno.movimiento.estado = 'terminado';
    const figura = ctx.estado.figuras?.find((item) => item?.id === turno.actor);
    if (figura) caducar(ctx, 'movimiento', figura);
  }
}

function normalizarAportadas(ctx, aportadas, dados) {
  if (!Array.isArray(aportadas)) ctx.rechazar('valor_fuera_de_rango');

  const esperadas = {
    combate: dados?.combate ?? 0,
    movimiento: dados?.movimiento ?? 0,
  };
  const conteo = { combate: 0, movimiento: 0 };
  const normalizadas = [];

  for (const item of aportadas) {
    if (!item || (item.dado !== 'combate' && item.dado !== 'movimiento')) {
      ctx.rechazar('valor_fuera_de_rango');
    }
    conteo[item.dado] += 1;
    if (item.dado === 'combate') {
      if (!['calavera', 'escudo_blanco', 'escudo_negro'].includes(item.resultado)) {
        ctx.rechazar('valor_fuera_de_rango');
      }
      normalizadas.push({ dado: item.dado, resultado: item.resultado });
    } else {
      const resultado = Number(item.resultado);
      if (!Number.isInteger(resultado) || resultado < 1 || resultado > 6) {
        ctx.rechazar('valor_fuera_de_rango');
      }
      normalizadas.push({ dado: item.dado, resultado });
    }
  }

  if (conteo.combate !== esperadas.combate || conteo.movimiento !== esperadas.movimiento) {
    ctx.rechazar('valor_fuera_de_rango');
  }
  normalizadas.sort((a, b) => {
    if (a.dado === b.dado) return 0;
    return a.dado === 'combate' ? -1 : 1;
  });
  return normalizadas;
}

export function tirarOPedir(ctx, { actor, para, dados, aportadas, contexto }) {
  if (aportadas !== undefined && aportadas !== null) {
    const normalizadas = normalizarAportadas(ctx, aportadas, dados);
    const resultado = ctx.tirar({ actor, para, dados, aportadas: normalizadas });
    return { dados: resultado.dados };
  }

  if (debePedirTirada(ctx, actor, dados)) {
    ctx.pedirTirada({ actor, para, dados, contexto });
    return null;
  }

  const resultado = ctx.tirar({ actor, para, dados });
  return { dados: resultado.dados };
}

/** Descanso: recupera PM_POR_DESCANSO sin pasar de su máximo. */
export function recuperarPmPorDescanso(ctx, figura) {
  const pmAntes = figura.pm ?? 0;
  const pmMax = figura.pm_max ?? pmAntes;
  const pmDespues = Math.min(pmMax, pmAntes + PM_POR_DESCANSO);
  figura.pm = pmDespues;
  const delta = pmDespues - pmAntes;
  if (delta > 0) {
    ctx.emitir({
      tipo: 'pm_cambiados',
      figura: figura.id,
      delta,
      pm_antes: pmAntes,
      pm_despues: pmDespues,
      motivo: 'descanso',
    });
  }
}

/**
 * R15 (24/12/2026, decidido por el usuario): el dominado con 0 Puntos Mentales no tiene dados para librarse ni puede descansar. Terminar
 * su turno le cuenta como descanso: así, al empezar el siguiente, ya tira 1 dado.
 */
function descansaPorDominio(estado, figura) {
  return figura.pm === 0 && figura.vivo !== false
    && estado.turno.accion_usada !== true && estado.turno.movimiento?.estado === 'sin_empezar'
    && estaDominada(estado, figura);
}

export function terminarTurnoHeroe(ctx, figura, motivo) {
  const turno = ctx.estado.turno;
  if (motivo === 'voluntario' && descansaPorDominio(ctx.estado, figura)) recuperarPmPorDescanso(ctx, figura);
  delete turno.ataque_adicional;
  // 09/12/2026: si acaba el turno a mitad de un movimiento hecho con «A través de la Roca», el hechizo se gasta.
  if (turno.movimiento?.estado === 'en_curso' && turno.movimiento.casillas_gastadas > 0) {
    gastarGuardados(ctx, figura, { soloAtravesar: true });
  }
  if (motivo !== 'voluntario') {
    turno.movimiento.restante = 0;
    turno.movimiento.estado = 'terminado';
    turno.accion_usada = true;
  }
  romperSinMonstruosALaVista(ctx, figura);
  caducar(ctx, 'turno', figura);
  if (!turno.jugaron.includes(figura.id)) turno.jugaron.push(figura.id);
  ctx.emitir({
    tipo: 'turno_heroe_terminado',
    heroe: figura.id,
    motivo,
  });
  pasarAlSiguiente(ctx, figura?.id ?? figura);
}

export function siguienteElegible(estado, desdeId = null) {
  const orden = ordenEfectivo(estado);
  if (!Array.isArray(orden) || orden.length === 0) return null;

  const indiceDesde = desdeId != null ? orden.indexOf(desdeId) : -1;
  const longitud = orden.length;

  for (let offset = 1; offset <= longitud; offset += 1) {
    const id = indiceDesde >= 0
      ? orden[(indiceDesde + offset) % longitud]
      : orden[offset - 1];
    if (estado?.turno?.jugaron?.includes(id)) continue;
    const figura = estado?.figuras?.find((candidata) => candidata?.id === id);
    if (
      figura
      && (figura.bando === 'heroe' || esAliadoDeMision(figura))
      && figura.vivo !== false
      && (figura.pos != null || (figura.bando === 'heroe' && figura.fuera === 'espera'))
      && figura.fuera !== 'salio'
      && figura.oculto !== true
    ) {
      return figura;
    }
  }
  return null;
}

export function pasarAlSiguiente(ctx, desdeId = ctx?.estado?.turno?.actor) {
  const siguiente = siguienteElegible(ctx.estado, desdeId);
  if (siguiente) {
    empezarTurnoDe(ctx, siguiente.id);
    return;
  }

  const turno = ctx.estado.turno;
  turno.fase = 'zargon';
  turno.actor = 'zargon';
  turno.monstruos_activados = [];
  ctx.emitir({ tipo: 'fase_cambiada', fase: 'zargon', ronda: turno.ronda });
  ctx.emitir({ tipo: 'turno_zargon_iniciado', ronda: turno.ronda });
}

export function empezarTurnoDe(ctx, id) {
  const turno = ctx.estado.turno;
  const figura = figuraPorId(ctx.estado, id);
  let entrada = null;
  if (figura?.bando === 'heroe' && figura.fuera === 'espera') {
    const pos = casillaLibreEnEscalera(ctx.estado, figura) ?? casillaLibreDeEntrada(ctx.estado, figura);
    if (pos == null) {
      ctx.emitir({ tipo: 'heroe_sin_sitio', heroe: id });
      if (!turno.jugaron.includes(id)) turno.jugaron.push(id);
      pasarAlSiguiente(ctx, id);
      return;
    }
    figura.pos = pos;
    delete figura.fuera;
    entrada = pos;
  }
  turno.actor = id;
  turno.movimiento = {
    total: null,
    restante: 0,
    casillas_gastadas: 0,
    estado: 'sin_empezar',
  };
  turno.accion_usada = false;
  turno.accion = null;
  turno.declaraciones = [];
  delete turno.hechizos_turno;
  delete turno.doble_ataque;
  ctx.emitir({ tipo: 'turno_heroe_iniciado', heroe: id });
  acabarVinculosDe(ctx, id);
  if (entrada != null) ctx.emitir({ tipo: 'heroe_entra', heroe: id, pos: entrada });
  // 18/12/2026: rescate de partidas guardadas con un héroe en casilla sin descubrir (salto de umbral M10 antes del arreglo).
  destaparSiOculto(ctx, figura);

  // 09/12/2026: encerrado sin salida -> cuenta atrás de 3 turnos y muerte de hambre (ver encierro.js)
  if (comprobarEncierro(ctx, figura)) return;
  if (figura && (figura.bando === 'heroe' || figura.bando === 'aliado') && figura.vivo !== false) {
    tirarParaRomper(ctx, figura, { contexto: {} });
  }
}

export function terminarTurnoZargon(ctx) {
  const turno = ctx.estado.turno;
  const ordenEstabaVacio = !Array.isArray(turno.orden) || turno.orden.length === 0;
  const ordenDerivado = ordenEstabaVacio ? ordenEfectivo(ctx.estado) : null;

  for (const figura of ctx.estado.figuras ?? []) {
    if (figura?.bando === 'monstruo' || figura?.bando === 'pnj') {
      caducar(ctx, 'turno', figura);
    }
  }

  ctx.emitir({ tipo: 'turno_zargon_terminado', ronda: turno.ronda });
  turno.ronda += 1;
  turno.jugaron = [];
  turno.monstruos_activados = [];
  turno.fase = 'heroes';
  ctx.emitir({ tipo: 'fase_cambiada', fase: 'heroes', ronda: turno.ronda });
  ctx.emitir({ tipo: 'ronda_iniciada', ronda: turno.ronda });

  if (ordenEstabaVacio) turno.orden = ordenDerivado;
  const siguiente = siguienteElegible(ctx.estado);
  if (siguiente) empezarTurnoDe(ctx, siguiente.id);
  else turno.actor = null;
}
