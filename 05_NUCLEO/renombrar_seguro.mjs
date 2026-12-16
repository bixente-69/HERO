// Renombrado con reintentos (B5, 15/12/2026).
//
// Por qué: en Windows, justo después de escribir un fichero, OneDrive o el antivirus lo abren un instante para
// mirarlo. Si en ese momento se renombra encima de él, Windows contesta EPERM (o EBUSY/EACCES) aunque no pase
// nada malo. Medido el 15/12/2026 en una carpeta de OneDrive: 75 fallos de 4.800 renombrados; fuera de OneDrive, 0.
// Eso tumbaba al azar la prueba «PUT concurrentes…» de 05_NUCLEO y también podía hacer fallar un guardado real.
// Aquí se reintenta unas cuantas veces con esperas cortas; cualquier otro error se lanza en seguida.
import { rename } from 'node:fs/promises';

export const CODIGOS_PASAJEROS = Object.freeze(['EPERM', 'EBUSY', 'EACCES']);

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Renombra `origen` como `destino` reintentando si Windows dice que el fichero está ocupado un instante.
 * @param {string} origen
 * @param {string} destino
 * @param {{intentos?: number, espera?: number, renombrar?: (a: string, b: string) => Promise<void>}} [opciones]
 *   intentos: veces en total (8); espera: primera espera en ms (20, se dobla hasta 500); renombrar: solo para pruebas.
 */
export async function renombrarConReintentos(origen, destino, { intentos = 8, espera = 20, renombrar = rename } = {}) {
  let pausa = espera;
  for (let vez = 1; ; vez++) {
    try {
      await renombrar(origen, destino);
      return;
    } catch (e) {
      if (vez >= intentos || !CODIGOS_PASAJEROS.includes(e?.code)) throw e;
      await dormir(pausa);
      pausa = Math.min(pausa * 2, 500);
    }
  }
}
