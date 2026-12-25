// rotura_estados.js — Rotura de estados activos con rompe_con (A3g).
// Reglas de calidad: JS puro, determinista, sin DOM ni red.

import { entradaCatalogo, figuraPorId } from './estado.js';
import { motivosDeRotura, quitarEstado } from './estados.js';
import { lineaDeVision } from '../geometria/vision.js';
import { debePedirTirada } from './tiradas.js';
import { finalizarAtaque } from './combate.js';
import { daDosAtaques } from './equipo_pasivo.js';

/**
 * Puntos mentales por defecto para figuras sin pm ni stats.mente.
 * Constante provisional, pendiente de confirmar con el usuario.
 */
export const MENTE_POR_DEFECTO = 3;

/**
 * Devuelve los puntos mentales de una figura:
 * - figura.pm si es un entero >= 0
 * - stats.mente de la ficha del catálogo si es un entero >= 0
 * - MENTE_POR_DEFECTO en caso contrario
 * Nota: un 0 es un 0 (cero dados: no se tira).
 */
export function menteDe(estado, figura) {
  if (Number.isInteger(figura?.pm) && figura.pm >= 0) {
    return figura.pm;
  }
  const ficha = figura?.ref ? entradaCatalogo(estado, figura.ref) : null;
  const menteFicha = ficha?.stats?.mente;
  if (Number.isInteger(menteFicha) && menteFicha >= 0) {
    return menteFicha;
  }
  return MENTE_POR_DEFECTO;
}

/**
 * Quita los estados de la figura cuyo efecto tiene ese motivo en `rompe_con`.
 * Emite un evento `efecto_terminado` por cada uno vía `quitarEstado`.
 * No hace nada si la figura es null o no tiene estados.
 */
export function romperEstados(ctx, figura, motivo, conservar = () => false) {
  if (!figura || !Array.isArray(figura.estados) || figura.estados.length === 0 || !motivo) {
    return;
  }
  const aQuitar = [];
  for (const activo of figura.estados) {
    const ref = activo?.ref;
    if (typeof ref === 'string' && !aQuitar.includes(ref)) {
      const motivos = motivosDeRotura(ctx.estado, ref);
      if (motivos.includes(motivo) && !conservar(ref)) {
        aQuitar.push(ref);
      }
    }
  }
  for (const ref of aQuitar) {
    quitarEstado(ctx, figura, ref);
  }
}

/**
 * Comprueba si hay algún monstruo con línea de visión directa a la figura.
 * Requisitos del monstruo: bando === 'monstruo', vivo !== false, con pos,
 * oculto !== true y lineaDeVision(estado, figura.pos, monstruo.pos, {}).visible === true.
 */
function hayMonstruoVisible(estado, figura) {
  if (!figura?.pos) return false;
  for (const f of estado?.figuras ?? []) {
    if (
      f
      && f.bando === 'monstruo'
      && f.vivo !== false
      && f.pos != null
      && f.oculto !== true
    ) {
      const vision = lineaDeVision(estado, figura.pos, f.pos, {});
      if (vision?.visible === true) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Al acabar el turno de esa figura (en terminarTurnoHeroe, justo antes de caducar turnos),
 * si ningún monstruo cumple todas las condiciones de visión directa, rompe los estados
 * de la figura con motivo 'sin_monstruos_a_la_vista'.
 * Si la figura está muerta (vivo === false) o sin casilla, no se comprueba nada.
 */
export function romperSinMonstruosALaVista(ctx, figura) {
  if (!figura || figura.vivo === false || !figura.pos) {
    return;
  }
  if (!Array.isArray(figura.estados) || figura.estados.length === 0) {
    return;
  }
  const tieneRompible = figura.estados.some((item) => {
    const ref = item?.ref;
    return typeof ref === 'string' && motivosDeRotura(ctx.estado, ref).includes('sin_monstruos_a_la_vista');
  });
  if (!tieneRompible) {
    return;
  }
  if (!hayMonstruoVisible(ctx.estado, figura)) {
    romperEstados(ctx, figura, 'sin_monstruos_a_la_vista');
  }
}

/**
 * Se ejecuta tras emitir cada evento en ctx.emitir.
 * - si evento.tipo === 'ataque_declarado' -> romperEstados(ctx, figura del actor, 'ataque_propio')
 * - si evento.tipo === 'dano_infligido' y evento.cantidad > 0 -> romperEstados(ctx, figura, 'dano_corporal')
 * - si evento.tipo === 'tirada' y evento.para === 'defensa' -> romperEstados(ctx, figura del actor, 'defensa_propia')
 * - otros eventos: nada.
 */
export function alEmitirEvento(ctx, evento) {
  if (!evento || typeof evento !== 'object') {
    return;
  }
  if (evento.tipo === 'ataque_declarado') {
    if (ctx.sinRomperAtaquePropio === true) {
      return;
    }
    if (typeof evento.actor === 'string') {
      const figura = figuraPorId(ctx.estado, evento.actor);
      romperEstados(ctx, figura, 'ataque_propio', (ref) => ctx.conservarDosAtaques === true && daDosAtaques(ctx.estado, ref));
    }
    return;
  }
  // Poción de Defensa: vale para la próxima defensa; sus dados ya están en la tirada cuando se rompe.
  if (evento.tipo === 'tirada' && evento.para === 'defensa') {
    romperEstados(ctx, figuraPorId(ctx.estado, evento.actor), 'defensa_propia');
    return;
  }
  if (evento.tipo === 'dano_infligido' && Number(evento.cantidad) > 0) {
    if (typeof evento.figura === 'string') {
      const figura = figuraPorId(ctx.estado, evento.figura);
      romperEstados(ctx, figura, 'dano_corporal');
    }
    return;
  }
}

/**
 * Tirada para romper estados con motivo 'tirada_de_mente' (Dormir, Dormir de Terror, Nube de Terror).
 * Para figuras vivas con algún estado que tenga 'tirada_de_mente' en rompe_con.
 * Si bando es 'heroe' o 'aliado':
 * n = menteDe(ctx.estado, figura);
 * si n <= 0 devuelve false;
 * con dados = { movimiento: n }:
 *   si debePedirTirada(ctx, figura.id, dados) -> pide tirada con para: 'despertar' y devuelve 'pendiente';
 *   si no -> tira con ctx.tirar y si algún dado es 6, romperEstados(ctx, figura, 'tirada_de_mente') y devuelve true (si no, false).
 * Para monstruos:
 * n = menteDe(ctx.estado, figura);
 * si n <= 0 devuelve false;
 * tira con ctx.tirar y si algún dado es 6, romperEstados y devuelve true (si no, false).
 * Devuelve true si se rompió, 'pendiente' si quedó pendiente, o false si no se rompió.
 */
export function tirarParaRomper(ctx, figura, opciones = {}) {
  if (!figura || figura.vivo === false) {
    return false;
  }
  if (!Array.isArray(figura.estados) || figura.estados.length === 0) {
    return false;
  }
  const tieneTiradaDeMente = figura.estados.some((item) => {
    const ref = item?.ref;
    return typeof ref === 'string' && motivosDeRotura(ctx.estado, ref).includes('tirada_de_mente');
  });
  if (!tieneTiradaDeMente) {
    return false;
  }

  const n = menteDe(ctx.estado, figura);
  if (n <= 0) {
    return false;
  }

  const dados = { movimiento: n };

  if (figura.bando === 'heroe' || figura.bando === 'aliado') {
    if (debePedirTirada(ctx, figura.id, dados)) {
      ctx.pedirTirada({
        actor: figura.id,
        para: 'despertar',
        dados,
        contexto: opciones.contexto ?? {},
      });
      return 'pendiente';
    }

    const tirada = ctx.tirar({
      actor: figura.id,
      para: 'despertar',
      dados,
    });
    const dadosTirados = tirada?.dados ?? [];
    const exito = dadosTirados.some((d) => Number(d?.resultado) === 6);
    if (exito) {
      romperEstados(ctx, figura, 'tirada_de_mente');
      return true;
    }
    return false;
  }

  if (figura.bando === 'monstruo') {
    const tirada = ctx.tirar({
      actor: figura.id,
      para: 'despertar',
      dados,
    });
    const dadosTirados = tirada?.dados ?? [];
    const exito = dadosTirados.some((d) => Number(d?.resultado) === 6);
    if (exito) {
      romperEstados(ctx, figura, 'tirada_de_mente');
      return true;
    }
    return false;
  }

  return false;
}

/**
 * Resolutor del pendiente 'despertar' despachado por aportar_tirada tras emitir la tirada.
 * - figura del actor; si algún dado sacó 6 -> romperEstados(ctx, figura, 'tirada_de_mente').
 * - continúa con pendiente.contexto.restantes:
 *   para cada una llama a tirarParaRomper con contexto: { restantes: lasQueQuedanDespues, ...(continuar !== undefined ? { continuar } : {}) }.
 *   si alguna devuelve 'pendiente', sale inmediatamente.
 * - cuando no queda nadie y continuar !== undefined, llama a finalizarAtaque(ctx, { continuar: pendiente.contexto.continuar }).
 */
export function resolverDespertar(ctx, { pendiente, dados }) {
  const figura = figuraPorId(ctx.estado, pendiente?.actor);
  const exito = (dados ?? []).some((d) => Number(d?.resultado) === 6);
  if (exito && figura) {
    romperEstados(ctx, figura, 'tirada_de_mente');
  }

  const contexto = pendiente?.contexto ?? {};
  const continuar = contexto.continuar;
  const restantes = Array.isArray(contexto.restantes) ? [...contexto.restantes] : [];

  while (restantes.length > 0) {
    const siguienteId = restantes.shift();
    const siguienteFigura = figuraPorId(ctx.estado, siguienteId);
    const subContexto = {
      restantes: [...restantes],
      ...(continuar !== undefined ? { continuar } : {}),
    };
    const res = tirarParaRomper(ctx, siguienteFigura, { contexto: subContexto });
    if (res === 'pendiente') {
      return;
    }
  }

  if (continuar !== undefined) {
    finalizarAtaque(ctx, { continuar });
  }
}
