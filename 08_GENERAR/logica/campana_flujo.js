import { resumenCampanaDe } from './resumen_campana.js';

// Ejecuta el bucle de sondeo periódico para seguir el progreso de un trabajo de campaña.
export async function sondeoCampanaTrabajo({
  cliente,
  trabajoId,
  modo,
  valores,
  opciones,
  esperar = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  emitir,
  esCancelado = () => false,
  ahora = Date.now,
  tiempoCampanaMs = 600000
} = {}) {
  const inicioMs = Number(typeof ahora === 'function' ? ahora() : ahora);
  const topeMs = (Number(tiempoCampanaMs) || 600000) + 30000;
  let trabajo = {
    id: trabajoId,
    estado: 'trabajando',
    progreso: { hecho: 0, total: 1, texto: 'Iniciando generación…' },
    segundos: 0
  };

  while (true) {
    await esperar(1500);

    if (esCancelado()) {
      break;
    }

    const momentoActual = Number(typeof ahora === 'function' ? ahora() : ahora);
    const transcurrido = momentoActual - inicioMs;
    if (transcurrido > topeMs) {
      try {
        await cliente.cancelar(trabajoId);
      } catch (_) {
        // Ignorar fallo al cancelar en timeout
      }
      return emitir({
        fase: 'error',
        codigo: 'tiempo_agotado',
        mensaje: 'Se ha agotado el tiempo para montar la campaña.',
        volverA: 'campana_formulario'
      });
    }

    let info;
    try {
      info = await cliente.trabajo(trabajoId);
    } catch (e) {
      if (esCancelado()) {
        break;
      }
      return emitir({
        fase: 'error',
        codigo: e?.codigo ?? 'error',
        mensaje: e?.mensaje ?? 'No se pudo consultar el progreso del trabajo.',
        volverA: 'campana_formulario'
      });
    }

    if (esCancelado()) {
      break;
    }

    trabajo = {
      id: trabajoId,
      estado: info?.estado ?? 'trabajando',
      progreso: info?.progreso ?? trabajo.progreso,
      segundos: info?.segundos ?? Math.max(0, Math.floor(transcurrido / 1000))
    };

    if (info?.estado === 'trabajando') {
      emitir({
        fase: 'campana_trabajando',
        modo,
        opciones,
        valores,
        trabajo,
        cancelando: false
      });
      continue;
    }

    if (info?.estado === 'listo') {
      const generacion = info?.resultado ?? info;
      const resumen = resumenCampanaDe(generacion, opciones);
      return emitir({
        fase: 'campana_previa',
        modo,
        opciones,
        valores,
        generacion,
        resumen,
        guardado: null
      });
    }

    if (info?.estado === 'error') {
      return emitir({
        fase: 'error',
        codigo: info?.error?.codigo ?? 'error',
        mensaje: info?.error?.mensaje ?? 'No se pudo completar la operación.',
        volverA: 'campana_formulario'
      });
    }

    if (info?.estado === 'cancelado') {
      return emitir({
        fase: 'campana_formulario',
        modo,
        opciones,
        valores,
        errores: {}
      });
    }

    // Estado inesperado: retornar al formulario de campaña de forma segura.
    return emitir({
      fase: 'campana_formulario',
      modo,
      opciones,
      valores,
      errores: {}
    });
  }
}

// Envía la petición de cancelación de un trabajo de campaña al servidor.
export async function cancelarCampanaTrabajo({ cliente, trabajoId }) {
  if (!cliente || !trabajoId) return;
  try {
    await cliente.cancelar(trabajoId);
  } catch (_) {
    // Si la conexión falló o el trabajo ya no existe, tolerar el error
  }
}

// Envía la petición para guardar en disco una campaña generada.
export async function guardarCampanaTrabajo({ cliente, ticket, nombreCorto }) {
  return cliente.guardarCampana({
    ticket,
    ...(nombreCorto ? { nombre_corto: nombreCorto } : {})
  });
}
