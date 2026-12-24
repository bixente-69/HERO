import { clonar } from './util.js';
import { validarPersonaje } from './validacion.js';
import { recalcular } from '../calculo/recalcular.js';
import { conservarPuntos, ponerHuecosAlDia } from './al_dia.js';
import { crearPersonaje } from './personaje.js';
import { comprobarOp, OPS_BLOQUEA_MUERTO, rechazo, fechaDe, registrar, eventosDerivados, eventoEquipo, sinUndefined } from './comun.js';
import { manejadoresEquipo } from './operaciones_equipo.js';
import { manejadoresArchivo } from './operaciones_archivo.js';
import { buscarEntrada } from '../calculo/catalogo.js';

const crear = (_personaje, op, catalogo, opts) => {
  if (!catalogo?.personajes?.[op.heroe_base]) return { rechazo: 'no_encontrado' };
  try {
    const personaje = crearPersonaje({ ...op, catalogo, fecha: opts.fecha, existentes: opts.existentes });
    if (!Number.isInteger(personaje.caracteristicas.actuales.pc_max) || !Number.isInteger(personaje.caracteristicas.actuales.pm_max)) return { rechazo: 'personaje_invalido' };
    return { final: true, personaje, eventos: [{ tipo: 'personaje_creado', personaje: personaje.id, heroe_base: personaje.heroe_base, nombre: personaje.nombre }] };
  } catch (error) {
    if (error instanceof TypeError || error instanceof Error) return { rechazo: 'personaje_invalido' };
    throw error;
  }
};

const ajustar = (personaje, op, catalogo) => {
  const antesRecalculado = recalcular(personaje, catalogo);
  const actuales = antesRecalculado.caracteristicas.actuales;
  const base = antesRecalculado.caracteristicas.base;
  if (!Object.hasOwn(actuales, op.campo) && !Object.hasOwn(base, op.campo)) return { rechazo: 'no_encontrado' };
  const antes = actuales[op.campo] ?? 0;
  const maximo = op.campo.endsWith('_max') ? Infinity : Object.hasOwn(actuales, `${op.campo}_max`) ? actuales[`${op.campo}_max`] : Infinity;
  const objetivo = Math.min(maximo, Math.max(0, antes + op.delta));
  const copia = clonar(antesRecalculado);
  copia.caracteristicas.ajustes ??= {};
  delete copia.caracteristicas.ajustes[op.campo];
  const sinAjuste = recalcular(copia, catalogo).caracteristicas.actuales[op.campo] ?? 0;
  // El ajuste guardado debe dejar el valor visible EXACTAMENTE en `objetivo` (sin esconder una parte). Si hay un tope (p. ej. dados de movimiento
  // limitados por una coraza) un primer intento puede quedarse corto o pasarse: se corrige hasta cuatro veces; si el valor no puede llegar al
  // objetivo por arriba (tope), se conserva el primer ajuste.
  const probar = (ajuste) => {
    const prueba = clonar(copia);
    if (ajuste === 0) delete prueba.caracteristicas.ajustes[op.campo]; else prueba.caracteristicas.ajustes[op.campo] = ajuste;
    return { prueba, valor: recalcular(prueba, catalogo).caracteristicas.actuales[op.campo] ?? 0 };
  };
  let ajusteCorregido = objetivo - sinAjuste;
  const primero = ajusteCorregido;
  for (let intento = 0; intento < 4; intento += 1) {
    const { valor } = probar(ajusteCorregido);
    if (valor === objetivo) break;
    if (valor < objetivo) { ajusteCorregido = primero; break; }
    ajusteCorregido += objetivo - valor;
  }
  if (ajusteCorregido !== 0) copia.caracteristicas.ajustes[op.campo] = ajusteCorregido;
  const tentativa = recalcular(copia, catalogo);
  const despues = tentativa.caracteristicas.actuales[op.campo] ?? 0;
  return {
    personaje: copia,
    historial: sinUndefined({ campo: op.campo, antes, despues, delta: despues - antes, motivo: op.motivo }),
    eventos: [sinUndefined({ tipo: 'personaje_ajustado', campo: op.campo, antes, despues, delta: op.delta, recortado: despues - antes !== op.delta ? true : undefined, motivo: op.motivo })],
    excluirDerivados: [op.campo],
  };
};

const ajustarOro = (personaje, op) => {
  const antes = personaje.oro ?? 0;
  if (antes + op.delta < 0) return { rechazo: 'oro_insuficiente' };
  const copia = clonar(personaje); copia.oro = antes + op.delta;
  return { personaje: copia, historial: sinUndefined({ campo: 'oro', antes, despues: copia.oro, delta: op.delta, motivo: op.motivo }), eventos: [sinUndefined({ tipo: 'oro_cambiado', antes, despues: copia.oro, delta: op.delta, motivo: op.motivo })] };
};

const anotarMision = (personaje, op, _catalogo, opts) => {
  const copia = clonar(personaje); copia.misiones_hechas ??= [];
  copia.misiones_hechas.push(sinUndefined({ mision: op.mision, resultado: op.resultado, fecha: fechaDe(personaje, opts), oro_ganado: op.oro_ganado }));
  return { personaje: copia, historial: {}, eventos: [sinUndefined({ tipo: 'mision_anotada', mision: op.mision, resultado: op.resultado })] };
};

const fijarHechizos = (personaje, op, catalogo) => {
  const refs = [...new Set(op.hechizos ?? [])];
  if (refs.length === 0 || refs.some((ref) => !/^[a-z][a-z0-9_]*$/.test(ref))) return { rechazo: 'valor_fuera_de_rango' };
  const copia = clonar(personaje);
  copia.hechizos = refs.map((ref) => sinUndefined({
    ref,
    usado: false,
    grupo: buscarEntrada(catalogo, ref)?.grupo,
  }));
  return {
    personaje: copia,
    historial: { nota: refs.join(',') },
    eventos: [{ tipo: 'hechizos_fijados', personaje: copia.id, hechizos: refs }],
  };
};

const restaurar = (personaje, op) => {
  const copia = clonar(personaje); copia.caracteristicas.ajustes ??= {};
  if (op.que === 'pc' || op.que === 'todo') delete copia.caracteristicas.ajustes.pc;
  if (op.que === 'pm' || op.que === 'todo') delete copia.caracteristicas.ajustes.pm;
  if (op.que === 'hechizos' || op.que === 'todo') for (const h of copia.hechizos ?? []) h.usado = false;
  return { personaje: copia, historial: {}, eventos: [{ tipo: 'recursos_restaurados', que: op.que }] };
};

const marcarMuerto = (personaje) => {
  const copia = clonar(personaje); copia.estado = 'muerto';
  return { personaje: copia, historial: {}, eventos: [{ tipo: 'personaje_muerto', personaje: copia.id }] };
};

const renombrar = (personaje, op) => {
  if (op.nombre.trim().length === 0) return { rechazo: 'valor_fuera_de_rango' };
  const copia = clonar(personaje); const antes = copia.nombre; copia.nombre = op.nombre;
  return { personaje: copia, historial: { campo: 'nombre', antes, despues: op.nombre }, eventos: [{ tipo: 'personaje_renombrado', antes, despues: op.nombre }] };
};

const borrar = (personaje, _op, _catalogo, opts = {}) => {
  if (opts?.en_mision === true) return { rechazo: 'fuera_de_fase' };
  return {
    personaje: clonar(personaje),
    eventos: [{ tipo: 'personaje_borrado', personaje: personaje.id }],
    final: true,
  };
};

const borrarHistorial = (personaje, op, _catalogo, opts = {}) => {
  const hist = Array.isArray(personaje.historial) ? personaje.historial : [];
  if (op.indice !== undefined) {
    if (op.indice >= hist.length) return { rechazo: 'valor_fuera_de_rango' };
    const copia = clonar(personaje);
    copia.historial = [...hist.slice(0, op.indice), ...hist.slice(op.indice + 1)];
    if (typeof opts?.fecha === 'string') copia.modificado = opts.fecha;
    return {
      personaje: copia,
      eventos: [{ tipo: 'historial_borrado', personaje: personaje.id, cantidad: 1 }],
      final: true,
    };
  }
  if (hist.length === 0) return { rechazo: 'valor_fuera_de_rango' };
  const copia = clonar(personaje);
  copia.historial = [];
  if (typeof opts?.fecha === 'string') copia.modificado = opts.fecha;
  return {
    personaje: copia,
    eventos: [{ tipo: 'historial_borrado', personaje: personaje.id, cantidad: hist.length }],
    final: true,
  };
};

export const manejadoresSimples = { crear, ajustar, ajustar_oro: ajustarOro, anotar_mision: anotarMision, fijar_hechizos: fijarHechizos, restaurar, marcar_muerto: marcarMuerto, renombrar, borrar, borrar_historial: borrarHistorial };

// Operaciones que tocan el equipo o las cifras: un héroe de antes de R14 se pone al día justo antes de aplicarlas.
const NECESITAN_ALDIA = new Set(['ajustar', 'equipar', 'anotar_tesoro', 'comprar', 'vender', 'aplicar_recompensa', 'fijar_equipo', 'restaurar']);

/** @returns {{ personaje, eventos, desplazados? }} `desplazados`: lo que ha pasado a la mochila al ponerse otra cosa (solo «equipar»). */
export function aplicarOp(personaje, op, catalogo, opts = {}) {
  comprobarOp(op);
  if (!['crear', 'importar'].includes(op.tipo) && (!personaje || validarPersonaje(personaje).length > 0)) return rechazo(personaje, op, 'personaje_invalido');
  if (OPS_BLOQUEA_MUERTO.includes(op.tipo) && personaje.estado === 'muerto') return rechazo(personaje, op, 'personaje_muerto');
  const manejador = { ...manejadoresSimples, ...manejadoresEquipo, ...manejadoresArchivo }[op.tipo];
  if (!manejador) throw new Error(`operación sin manejador: ${op.tipo}`);
  const original = personaje;
  if (NECESITAN_ALDIA.has(op.tipo)) personaje = ponerHuecosAlDia(personaje, catalogo).personaje;
  const resultado = manejador(personaje, op, catalogo, opts);
  if (resultado.rechazo) return rechazo(original, op, resultado.rechazo);
  if (resultado.final) return { personaje: clonar(resultado.personaje), eventos: clonar(resultado.eventos) };
  const despues = resultado.equipo
    ? conservarPuntos(recalcular(personaje, catalogo).caracteristicas.actuales, resultado.personaje, catalogo)
    : recalcular(resultado.personaje, catalogo);
  const eventos = [...(resultado.eventos ?? []), ...eventosDerivados(personaje, despues, resultado.excluirDerivados ?? [])];
  if (resultado.equipo) eventos.push(eventoEquipo(despues, catalogo, resultado.desplazados));
  const salida = { personaje: registrar(despues, { tipo: op.tipo, ...(resultado.historial ?? {}) }, fechaDe(personaje, opts)), eventos };
  if (op.tipo === 'equipar') salida.desplazados = resultado.desplazados ?? [];
  return salida;
}
