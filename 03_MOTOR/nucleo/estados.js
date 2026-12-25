import { clonar } from './estado.js';
import { resolverEntrada } from './efectos.js';
import { debeGuardarse } from './guardados.js';

function catalogoDe(estado) {
  return estado?.datos?.catalogo ?? {};
}

function efectosEstado(estado, ref) {
  const resuelta = resolverEntrada(catalogoDe(estado), ref);
  if (!resuelta) return [];
  return resuelta.efectos.filter((efecto) => efecto?.tipo === 'estado');
}

export function efectoEstadoPrincipal(estado, ref) {
  return efectosEstado(estado, ref)[0] ?? null;
}

export function motivosDeRotura(estado, ref) {
  const efecto = efectoEstadoPrincipal(estado, ref);
  return Array.isArray(efecto?.rompe_con) ? efecto.rompe_con : [];
}

function duracionTexto(duracion) {
  if (typeof duracion === 'string') return duracion;
  if (Number.isInteger(duracion?.turnos)) return `turnos:${duracion.turnos}`;
  return 'permanente';
}

export function añadirEstado(ctx, figura, ref, opciones = {}) {
  if (!figura || typeof ref !== 'string') ctx.rechazar('objetivo_invalido');
  const efecto = efectoEstadoPrincipal(ctx.estado, ref);
  if (!efecto) ctx.rechazar('objetivo_invalido');
  if (!Array.isArray(figura.estados)) figura.estados = [];

  const activo = { ref };
  if (opciones.origen !== undefined) activo.origen = opciones.origen;
  else if (opciones.origenId !== undefined) activo.origen = opciones.origenId;
  if (Number.isInteger(opciones.restante)) activo.restante = Math.max(0, opciones.restante);
  else if (Number.isInteger(efecto.duracion?.turnos)) activo.restante = efecto.duracion.turnos;
  if (opciones.guardado === true || debeGuardarse(ctx.estado, figura, efecto.duracion)) {
    activo.guardado = true;
  }

  const indice = figura.estados.findIndex((item) => item?.ref === ref);
  if (indice >= 0) figura.estados[indice] = activo;
  else figura.estados.push(activo);

  const evento = {
    tipo: 'efecto_aplicado',
    sobre: figura.id,
    efecto: ref,
    duracion: duracionTexto(efecto.duracion),
    valores: { modificadores: clonar(efecto.modificadores ?? []) },
  };
  if (activo.origen !== undefined) evento.origen = activo.origen;
  ctx.emitir(evento);
  return activo;
}

export function quitarEstado(ctx, figura, ref) {
  if (!figura || typeof ref !== 'string') ctx.rechazar('objetivo_invalido');
  if (!resolverEntrada(catalogoDe(ctx.estado), ref)) ctx.rechazar('objetivo_invalido');
  const estados = Array.isArray(figura.estados) ? figura.estados : [];
  const restantes = estados.filter((item) => item?.ref !== ref);
  if (restantes.length === estados.length) return false;
  figura.estados = restantes;
  ctx.emitir({ tipo: 'efecto_terminado', sobre: figura.id, efecto: ref });
  return true;
}

export function modificadoresDe(estado, figura) {
  const modificadores = [];
  for (const activo of figura?.estados ?? []) {
    for (const efecto of efectosEstado(estado, activo?.ref)) {
      for (const modificador of efecto.modificadores ?? []) {
        if (modificador && typeof modificador === 'object') {
          modificadores.push(clonar(modificador));
        }
      }
    }
  }
  return modificadores;
}

export function valorEfectivo(estado, figura, campo, base) {
  let valor = Number(base);
  if (!Number.isFinite(valor)) return base;
  let dobleAplicado = false;
  for (const modificador of modificadoresDe(estado, figura)) {
    if (modificador.campo !== campo) continue;
    if (modificador.op === 'doble') {
      if (!dobleAplicado) {
        valor *= 2;
        dobleAplicado = true;
      }
    } else if (typeof modificador.valor !== 'number') {
      continue;
    } else if (modificador.op === 'resta_hasta') { // Ácido de armaduras (R19): quita dados sin bajar de `minimo` ni subir a quien ya tiene menos
      if (valor > (modificador.minimo ?? 0)) valor = Math.max(modificador.minimo ?? 0, valor - modificador.valor);
      continue;
    } else if (modificador.op === 'fija') {
      valor = modificador.valor;
    } else if (modificador.op === 'suma') {
      valor += modificador.valor;
    }
    if (typeof modificador.minimo === 'number') {
      valor = Math.max(modificador.minimo, valor);
    }
  }
  return valor;
}

export function minimoDeModificadores(estado, figura, campo) {
  let minimo = 0;
  for (const modificador of modificadoresDe(estado, figura)) {
    if (modificador.campo === campo && typeof modificador.minimo === 'number') {
      minimo = Math.max(minimo, modificador.minimo);
    }
  }
  return minimo;
}

export function motivoDeModificadores(estado, figura, campo) {
  for (const activo of figura?.estados ?? []) {
    const resuelta = resolverEntrada(catalogoDe(estado), activo?.ref);
    if (!resuelta) continue;
    const afecta = resuelta.efectos.some((efecto) => (
      efecto?.tipo === 'estado'
      && (efecto.modificadores ?? []).some((modificador) => modificador?.campo === campo)
    ));
    if (!afecta) continue;
    const solapamiento = catalogoDe(estado).efectos_motor?.[activo.ref];
    if (
      solapamiento?.clase === 'hechizo'
      || resuelta.entrada?.clase === 'hechizo'
      || resuelta.entrada?.tipo === 'heroico'
      || resuelta.entrada?.tipo === 'terror'
    ) return 'hechizo';
  }
  return 'efecto';
}

export function puedeAtravesar(estado, figura) {
  const resultado = {
    paredes: false,
    monstruos: false,
    mobiliario: false,
    metodo: null,
  };
  for (const modificador of modificadoresDe(estado, figura)) {
    if (!modificador.atravesar || typeof modificador.atravesar !== 'object') continue;
    if (modificador.atravesar.paredes === true) resultado.paredes = true;
    if (modificador.atravesar.monstruos === true) resultado.monstruos = true;
    if (modificador.atravesar.mobiliario === true) resultado.mobiliario = true;
    if (modificador.metodo === 'roca' || modificador.metodo === 'niebla') {
      resultado.metodo = modificador.metodo;
    }
  }
  return resultado;
}

export function estaInactiva(estado, figura) {
  return modificadoresDe(estado, figura).some((modificador) => modificador.inactivo === true);
}

export const MOTIVO_DOMINADO = 'esta_dominado';
const ACCIONES_DE_DOMINADO = new Set(['terminar_turno', 'consultar', 'mirar']);

/** Dominación: el héroe (o aliado) está en manos de Zargon, que lo mueve y ataca con él en su turno. */
export function estaDominada(estado, figura) {
  return (figura?.bando === 'heroe' || figura?.bando === 'aliado')
    && modificadoresDe(estado, figura).some((modificador) => modificador.dominado === true);
}

/** En su propio turno, el dominado solo puede terminarlo (y dar los dados que se le pidan, como los de librarse del hechizo). */
export function accionBloqueadaPorDominio(estado, figura, tipo) {
  return estado?.turno?.fase === 'heroes' && estado.pendiente == null && estado.turno.actor === figura?.id
    && !ACCIONES_DE_DOMINADO.has(tipo) && estaDominada(estado, figura);
}

function debeCaducar(duracion, momento) {
  if (momento === 'movimiento') return duracion === 'siguiente_movimiento';
  if (momento === 'turno') {
    return duracion === 'siguiente_movimiento' || duracion === 'siguiente_turno';
  }
  if (momento === 'mision') return duracion === 'mision';
  return false;
}

function caducarFigura(ctx, momento, figura) {
  if (!figura || !Array.isArray(figura.estados) || figura.estados.length === 0) return;
  const conservar = [];
  for (const activo of figura.estados) {
    const efecto = efectoEstadoPrincipal(ctx.estado, activo?.ref);
    if (!efecto) {
      conservar.push(activo);
      continue;
    }
    const duracion = efecto.duracion;
    if (activo?.guardado === true && duracion === 'siguiente_movimiento') {
      if (momento === 'movimiento' || momento === 'turno') {
        conservar.push(activo);
        continue;
      }
      if (momento === 'mision') {
        ctx.emitir({ tipo: 'efecto_terminado', sobre: figura.id, efecto: activo.ref });
        continue;
      }
    }
    let termina = debeCaducar(duracion, momento);
    if (momento === 'turno' && Number.isInteger(duracion?.turnos)) {
      const restante = Number.isInteger(activo.restante) ? activo.restante : duracion.turnos;
      activo.restante = Math.max(0, restante - 1);
      termina = activo.restante === 0;
    }
    if (termina) {
      ctx.emitir({ tipo: 'efecto_terminado', sobre: figura.id, efecto: activo.ref });
    } else {
      conservar.push(activo);
    }
  }
  figura.estados = conservar;
}

function esDeAtravesar(estado, ref) {
  return efectosEstado(estado, ref).some((efecto) => (efecto.modificadores ?? []).some((modificador) => (
    modificador?.atravesar
    && (modificador.atravesar.paredes === true
      || modificador.atravesar.monstruos === true
      || modificador.atravesar.mobiliario === true)
  )));
}

/**
 * Refs de los estados guardados «siguiente_movimiento» que dejan atravesar (A través de la Roca, Niebla...).
 * 09/12/2026 («La Torre de Kellar»): estos duran TODO el movimiento, no solo el primer tramo.
 */
export function refsGuardadosDeAtravesar(estado, figura) {
  const refs = new Set();
  for (const activo of figura?.estados ?? []) {
    const efecto = efectoEstadoPrincipal(estado, activo?.ref);
    if (activo?.guardado === true && efecto?.duracion === 'siguiente_movimiento' && esDeAtravesar(estado, activo.ref)) {
      refs.add(activo.ref);
    }
  }
  return refs;
}

/**
 * Gasta los estados guardados «siguiente_movimiento».
 * opciones.conservarAtravesar: deja los que permiten atravesar (el movimiento sigue en curso).
 * opciones.soloAtravesar: gasta solo los que permiten atravesar.
 * opciones.refs: gasta solo esas refs.
 */
export function gastarGuardados(ctx, figura, opciones = {}) {
  if (!figura || !Array.isArray(figura.estados) || figura.estados.length === 0) return;
  const conservar = [];
  for (const activo of figura.estados) {
    const efecto = efectoEstadoPrincipal(ctx.estado, activo?.ref);
    let gastar = activo?.guardado === true && efecto?.duracion === 'siguiente_movimiento';
    if (gastar && (opciones.conservarAtravesar || opciones.soloAtravesar)) {
      const atraviesa = esDeAtravesar(ctx.estado, activo.ref);
      if (opciones.conservarAtravesar && atraviesa) gastar = false;
      if (opciones.soloAtravesar && !atraviesa) gastar = false;
    }
    if (gastar && opciones.refs instanceof Set && !opciones.refs.has(activo.ref)) gastar = false;
    if (gastar) {
      ctx.emitir({ tipo: 'efecto_terminado', sobre: figura.id, efecto: activo.ref });
    } else {
      conservar.push(activo);
    }
  }
  figura.estados = conservar;
}

export function caducar(ctx, momento, figura) {
  if (!['movimiento', 'turno', 'mision'].includes(momento)) return;
  if (figura) {
    caducarFigura(ctx, momento, figura);
    return;
  }
  if (momento === 'mision') {
    for (const item of ctx.estado.figuras ?? []) caducarFigura(ctx, momento, item);
  }
}
