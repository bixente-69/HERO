/**
 * 12_CAMPANAS/logica/pueblo.js
 * Fase del pueblo: descanso, restauración de recursos y gancho para tiendas (A8g).
 * Módulo ES puro, sin DOM, sin reloj, sin dependencias de Node.
 */

import { aplicarOp } from '../../06_PERSONAJES/index.js';
import { hayTiendas as hayTiendasDisponibles } from './tiendas.js';
import {
  ESTADOS,
  FASES,
  ESTADOS_HEROE,
  TEXTOS_HISTORIAL,
} from './constantes.js';

/**
 * Pasa por el pueblo tras una misión (§5).
 * Restaura PC, PM y hechizos de los héroes activos en el libro.
 * @param {object} params - { libro, personajes, catalogo, fecha }.
 * @returns {object} { ok: true, libro, personajes, informe } o { ok: false, motivo, texto }.
 */
export function pasarPorPueblo({ libro, personajes = [], catalogo = {}, fecha } = {}) {
  if (!libro || typeof libro !== 'object') throw new TypeError('libro debe ser un objeto');
  if (typeof fecha !== 'string' || !fecha.trim()) throw new TypeError('fecha es obligatoria');

  if (libro.fase !== 'pueblo') {
    return {
      ok: false,
      motivo: 'fase_incorrecta',
      texto: 'No se puede pasar por el pueblo: la campaña no está en la fase de pueblo.',
    };
  }

  const nuevoLibro = structuredClone(libro);
  const activosSet = new Set(
    nuevoLibro.heroes
      .filter((h) => h.estado === ESTADOS_HEROE.ACTIVO)
      .map((h) => h.personaje)
  );

  const personajesActualizados = [];
  const informe = [];

  for (const p of personajes) {
    if (!p || typeof p !== 'object') continue;
    if (activosSet.has(p.id)) {
      const pcAntes = p.caracteristicas?.actuales?.pc ?? 0;
      const pmAntes = p.caracteristicas?.actuales?.pm ?? 0;
      const hechizosDevueltos = (p.hechizos ?? []).filter((h) => h.usado === true).length;

      const res = aplicarOp(p, { tipo: 'restaurar', que: 'todo' }, catalogo, { fecha });
      const pRestaurado = res.personaje;
      const pcDespues = pRestaurado.caracteristicas?.actuales?.pc ?? 0;
      const pmDespues = pRestaurado.caracteristicas?.actuales?.pm ?? 0;

      personajesActualizados.push(pRestaurado);
      informe.push({
        personaje: p.id,
        pc: { antes: pcAntes, despues: pcDespues },
        pm: { antes: pmAntes, despues: pmDespues },
        hechizos_devueltos: hechizosDevueltos,
      });
    }
  }

  if (nuevoLibro.estado !== 'terminada') {
    nuevoLibro.fase = 'listo';
  }
  nuevoLibro.modificado = fecha;
  nuevoLibro.historial.push({
    fecha,
    tipo: 'pueblo',
    nota: TEXTOS_HISTORIAL.pueblo,
  });

  return {
    ok: true,
    libro: nuevoLibro,
    personajes: personajesActualizados,
    informe,
  };
}

/**
 * Indica si hay tiendas disponibles en el pueblo (§5).
 * Actualmente devuelve false (gancho para tajo A8h).
 * @returns {boolean} false.
 */
export function hayTiendas(catalogo) {
  return hayTiendasDisponibles(catalogo);
}
