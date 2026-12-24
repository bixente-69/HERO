/**
 * 07_JUGAR/controlador/version_cargada.js — 24/12/2026 (0.38.3).
 * Si HERO se actualiza con la página abierta, en memoria sigue el código viejo pero la misión se lee nueva del disco. Una partida empezada
 * así guarda fichas equivocadas (la partida copia las fichas al empezar). Antes de empezar una misión se compara la versión con la que
 * se abrió la app y la que hay ahora; si no coinciden, se pide cerrar y volver a abrir.
 */

export const AVISO_RECARGAR = 'HERO se ha actualizado mientras estaba abierto. Cierra todas sus pestañas y ábrelo de nuevo antes de empezar la misión.';

/**
 * @param {() => Promise<{version?: string}>} leerVersion lee el fichero de versión, sin caché
 * @returns {() => Promise<void>} se rechaza con AVISO_RECARGAR si la versión ha cambiado. Si no se puede leer (sin conexión), no bloquea.
 */
export function crearVigilanteDeVersion(leerVersion) {
  const leer = async () => {
    try {
      const version = (await leerVersion())?.version;
      return typeof version === 'string' && version.trim() ? version : null;
    } catch (_) {
      return null;
    }
  };
  const alAbrir = leer();
  return async function comprobarVersion() {
    const [cargada, ahora] = [await alAbrir, await leer()];
    if (cargada && ahora && cargada !== ahora) throw new Error(AVISO_RECARGAR);
  };
}
