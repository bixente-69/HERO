import { fechaDe, sinUndefined } from './comun.js';
import { exportar as exportarArchivo, importar as importarArchivo } from './archivo.js';
import { ponerHuecosAlDia } from './al_dia.js';
import { sugerirRecompensa } from './recompensa.js';

const sugerir_recompensa = (personaje, op, _catalogo, opts = {}) => {
  if (opts.resumenMision) {
    const sug = sugerirRecompensa(personaje, opts.resumenMision);
    const evento = sinUndefined({
      tipo: 'recompensa_sugerida',
      oro: sug.oro,
      objetos: sug.objetos,
      hechizos: sug.hechizos,
      notas: sug.notas,
      reparto: sug.reparto,
    });
    return { final: true, personaje, eventos: [evento] };
  }

  if (op.oro !== undefined || op.objetos !== undefined) {
    return { rechazo: 'recompensa_no_automatica' };
  }

  return {
    final: true,
    personaje,
    eventos: [{
      tipo: 'recompensa_sugerida',
      oro: 0,
      objetos: [],
      hechizos: [],
      notas: 'sin datos de misión',
    }],
  };
};

const exportar = (personaje, _op, _catalogo, opts = {}) => {
  const fecha = fechaDe(personaje, opts);
  const archivo = exportarArchivo(personaje, { fecha, app: opts.app });
  return {
    final: true,
    personaje,
    eventos: [{
      tipo: 'personaje_exportado',
      personaje: personaje.id,
      version: personaje.version,
      archivo,
    }],
  };
};

const importar = (_personaje, op, catalogo, opts = {}) => {
  const resultado = importarArchivo(op.archivo, {
    versionActual: opts.versionActual,
    migraciones: opts.migraciones,
  });

  if (!resultado.personaje) {
    const motivo = resultado.eventos?.[0]?.motivo ?? 'personaje_invalido';
    return { rechazo: motivo };
  }

  return {
    final: true,
    personaje: ponerHuecosAlDia(resultado.personaje, catalogo).personaje,
    eventos: resultado.eventos,
  };
};

export const manejadoresArchivo = { sugerir_recompensa, exportar, importar };
