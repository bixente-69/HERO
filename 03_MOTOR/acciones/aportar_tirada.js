// aportar_tirada.js — Manejador genérico para aportar dados físicos de la mesa (A3a).

import { comprobarPartidaTerminada, comprobarHayPendiente } from '../nucleo/comprobaciones.js';
import { obtenerResolutor } from '../nucleo/nucleo.js';
import { ResolutorNoImplementado } from '../nucleo/errores.js';
import { resumenDeDados, paraDeEvento } from '../nucleo/tiradas.js';

export const tipo = 'aportar_tirada';
export const tanda = 'A3a';
export const exento = { pendiente: true }; // el núcleo no exige «sin pendiente» a este manejador (es el que lo resuelve)

export function aplicar(ctx, accion) {
  // 1. Partida terminada
  comprobarPartidaTerminada(ctx);

  // 2. Pendiente de tipo 'tirada' y actor correcto
  comprobarHayPendiente(ctx, 'tirada');

  const pendiente = ctx.estado.pendiente;
  const dadosAccion = accion.dados;

  if (!dadosAccion) {
    ctx.rechazar('valor_fuera_de_rango', 'Faltan dados aportados');
  }

  const listaDados = [];
  const conteo = { combate: 0, movimiento: 0 };

  if (Array.isArray(dadosAccion)) {
    for (const d of dadosAccion) {
      if (!d || typeof d !== 'object' || !d.dado) {
        ctx.rechazar('valor_fuera_de_rango', 'Formato de dado aportado inválido');
      }
      if (d.dado !== 'combate' && d.dado !== 'movimiento') {
        ctx.rechazar('valor_fuera_de_rango', `Tipo de dado no permitido: ${d.dado}`);
      }
      conteo[d.dado] = (conteo[d.dado] || 0) + 1;
      listaDados.push({ dado: d.dado, resultado: d.resultado });
    }
  } else if (typeof dadosAccion === 'object') {
    for (const k of Object.keys(dadosAccion)) {
      if (k !== 'combate' && k !== 'movimiento') {
        ctx.rechazar('valor_fuera_de_rango', `Tipo de dado no permitido: ${k}`);
      }
      const vals = dadosAccion[k];
      if (Array.isArray(vals)) {
        for (const v of vals) {
          conteo[k] = (conteo[k] || 0) + 1;
          const res = v && typeof v === 'object' && v.resultado !== undefined ? v.resultado : v;
          listaDados.push({ dado: k, resultado: res });
        }
      }
    }
  } else {
    ctx.rechazar('valor_fuera_de_rango', 'Formato de dados aportados inválido');
  }

  const pedidoCombate = pendiente.dados?.combate ?? 0;
  const pedidoMovimiento = pendiente.dados?.movimiento ?? 0;

  if (conteo.combate !== pedidoCombate) {
    ctx.rechazar(
      'valor_fuera_de_rango',
      `Se esperaban ${pedidoCombate} dados de combate y se aportaron ${conteo.combate}`
    );
  }
  if (conteo.movimiento !== pedidoMovimiento) {
    ctx.rechazar(
      'valor_fuera_de_rango',
      `Se esperaban ${pedidoMovimiento} dados de movimiento y se aportaron ${conteo.movimiento}`
    );
  }

  // Validar resultados individuales
  for (const item of listaDados) {
    if (item.dado === 'combate') {
      if (
        item.resultado !== 'calavera' &&
        item.resultado !== 'escudo_blanco' &&
        item.resultado !== 'escudo_negro'
      ) {
        ctx.rechazar('valor_fuera_de_rango', `Resultado de dado de combate inválido: ${item.resultado}`);
      }
    } else if (item.dado === 'movimiento') {
      const num = Number(item.resultado);
      if (!Number.isInteger(num) || num < 1 || num > 6) {
        ctx.rechazar('valor_fuera_de_rango', `Resultado de dado de movimiento inválido: ${item.resultado}`);
      }
      item.resultado = num;
    }
  }

  // Orden: primero combate, luego movimiento
  listaDados.sort((a, b) => {
    if (a.dado === b.dado) return 0;
    return a.dado === 'combate' ? -1 : 1;
  });

  // 3. Emitir evento tirada (origen 'mesa')
  const evTirada = {
    tipo: 'tirada',
    actor: accion.actor,
    para: paraDeEvento(pendiente.para),
    dados: listaDados,
    origen: 'mesa',
  };
  const resumen = resumenDeDados(listaDados);
  if (resumen) {
    evTirada.resumen = resumen;
  }
  ctx.emitir(evTirada);

  // 4. Limpiar pendiente
  ctx.estado.pendiente = null;

  // 5. Reanudar con resolutor
  const resolutor = obtenerResolutor(pendiente.para);
  if (!resolutor) {
    throw new ResolutorNoImplementado(pendiente.para);
  }
  resolutor(ctx, { pendiente, accion, dados: listaDados });
}
