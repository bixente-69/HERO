// tiradas.js — Resolución de tiradas de dados, modos mesa/app/forzada y peticiones para DesHero (A3a).

import { tirarDadoCombate, tirarDadoMovimiento } from './rng.js';

/**
 * Traduce el tipo de tirada pendiente al valor `para` del evento `tirada` según DISENO §4.
 */
export function paraDeEvento(paraPendiente) {
  switch (paraPendiente) {
    case 'movimiento':
      return 'movimiento';
    case 'ataque':
      return 'ataque';
    case 'defensa':
      return 'defensa';
    case 'salto':
      return 'salto';
    case 'desactivacion':
      return 'desactivacion';
    case 'trampa_dados':
    case 'trampa':
      return 'trampa';
    case 'aparicion':
      return 'aparicion';
    default:
      return 'otra';
  }
}

/**
 * Genera el resumen opcional de una tirada:
 * - Para dados de combate: { golpes, escudos_blancos, escudos_negros }
 * - Para dados de movimiento: { total }
 */
export function resumenDeDados(lista) {
  if (!Array.isArray(lista) || lista.length === 0) return undefined;

  let tieneCombate = false;
  let tieneMovimiento = false;
  let golpes = 0;
  let escudos_blancos = 0;
  let escudos_negros = 0;
  let total = 0;

  for (const item of lista) {
    if (item.dado === 'combate') {
      tieneCombate = true;
      if (item.resultado === 'calavera') golpes++;
      else if (item.resultado === 'escudo_blanco') escudos_blancos++;
      else if (item.resultado === 'escudo_negro') escudos_negros++;
    } else if (item.dado === 'movimiento') {
      tieneMovimiento = true;
      total += Number(item.resultado);
    }
  }

  const resumen = {};
  if (tieneCombate) {
    resumen.golpes = golpes;
    resumen.escudos_blancos = escudos_blancos;
    resumen.escudos_negros = escudos_negros;
  }
  if (tieneMovimiento) {
    resumen.total = total;
  }

  return (tieneCombate || tieneMovimiento) ? resumen : undefined;
}

/**
 * Comprueba si para un actor y una petición de dados se debe suspender la acción y pedir
 * tirada a la mesa. Es verdadero si el actor es figura de bando heroe o aliado,
 * ajustes.dados_heroes === 'mesa' (por defecto) y no hay suficientes dados forzados en las colas.
 */
export function debePedirTirada(ctx, actor, dados) {
  const figura = ctx.estado.figuras?.find((f) => f && f.id === actor);
  if (!figura) return false;
  if (figura.bando !== 'heroe' && figura.bando !== 'aliado') return false;

  const modo = ctx.estado.ajustes?.dados_heroes ?? 'mesa';
  if (modo !== 'mesa') return false;

  const numCombate = dados?.combate ?? 0;
  const numMovimiento = dados?.movimiento ?? 0;
  const colas = ctx.estado.rng?.forzadas;
  const forzadasCombate = Array.isArray(colas?.combate) ? colas.combate.length : 0;
  const forzadasMovimiento = Array.isArray(colas?.movimiento) ? colas.movimiento.length : 0;

  const suficientes = forzadasCombate >= numCombate && forzadasMovimiento >= numMovimiento;
  return !suficientes;
}

/**
 * Pone un pendiente de tipo 'tirada' en el estado y emite el evento 'tirada_pedida'.
 */
export function pedirTirada(ctx, { actor, para, dados, motivo, contexto }) {
  const dadosPendiente = { ...dados };
  const pendiente = {
    tipo: 'tirada',
    para,
    actor,
    dados: dadosPendiente,
  };
  if (contexto !== undefined) pendiente.contexto = contexto;

  ctx.estado.pendiente = pendiente;

  const ev = {
    tipo: 'tirada_pedida',
    actor,
    para,
    dados: dadosPendiente,
  };
  if (motivo !== undefined) ev.motivo = motivo;
  ctx.emitir(ev);

  return pendiente;
}

/**
 * Tira los dados especificados (combate y/o movimiento), emite SIEMPRE el evento 'tirada'
 * y devuelve { dados, origen }. Modifica ctx.estado.rng en el lugar.
 * Si se proporcionan `aportadas`, el origen es 'mesa'.
 * Si algún dado proviene de una cola forzada, el origen es 'forzada'.
 * En caso contrario, el origen es 'app'.
 */
export function tirar(ctx, { actor, para, dados, aportadas }) {
  const dadosLista = [];
  let algunForzado = false;

  if (aportadas !== undefined && aportadas !== null) {
    const lista = Array.isArray(aportadas) ? aportadas : (aportadas.dados ?? []);
    for (const d of lista) {
      dadosLista.push({ dado: d.dado, resultado: d.resultado });
    }

    const ev = {
      tipo: 'tirada',
      actor,
      para: paraDeEvento(para),
      dados: dadosLista,
      origen: 'mesa',
    };
    const resumen = resumenDeDados(dadosLista);
    if (resumen) ev.resumen = resumen;
    ctx.emitir(ev);

    const ret = { dados: dadosLista, origen: 'mesa' };
    ret.tirada = { dados: ret.dados, origen: ret.origen };
    return ret;
  }

  const numCombate = dados?.combate ?? 0;
  const numMovimiento = dados?.movimiento ?? 0;

  // Primero todos los de combate
  for (let i = 0; i < numCombate; i++) {
    const r = tirarDadoCombate(ctx.estado.rng);
    if (r.forzada) algunForzado = true;
    dadosLista.push({ dado: 'combate', resultado: r.resultado });
  }

  // Luego todos los de movimiento
  for (let i = 0; i < numMovimiento; i++) {
    const r = tirarDadoMovimiento(ctx.estado.rng);
    if (r.forzada) algunForzado = true;
    dadosLista.push({ dado: 'movimiento', resultado: r.resultado });
  }

  const origen = algunForzado ? 'forzada' : 'app';
  const ev = {
    tipo: 'tirada',
    actor,
    para: paraDeEvento(para),
    dados: dadosLista,
    origen,
  };
  const resumen = resumenDeDados(dadosLista);
  if (resumen) ev.resumen = resumen;
  ctx.emitir(ev);

  const ret = { dados: dadosLista, origen };
  ret.tirada = { dados: ret.dados, origen: ret.origen };
  return ret;
}
