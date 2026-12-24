import { casillasOcupadas, puedePasar } from '../geometria/geometria.js';
import { ORDEN_DIRECCIONES, vecina } from './coordenadas.js';

// «origen» puede ser una casilla o una lista (la escalera entera: se mide desde todas sus casillas a la vez).
export function casillasLibresCercanas(estado, origen) {
  const ocupadas = casillasOcupadas(estado);
  const cola = Array.isArray(origen) ? [...origen] : [origen];
  const vistas = new Set(cola);
  const salida = [];
  while (cola.length && salida.length < 100) {
    const actual = cola.shift();
    if (!ocupadas.has(actual)) salida.push(actual);
    for (const d of ORDEN_DIRECCIONES) {
      const sig = vecina(actual, d);
      if (!sig || vistas.has(sig)) continue;
      if (!puedePasar(estado, actual, sig, { figuras: false }).permitido) continue;
      vistas.add(sig); cola.push(sig);
    }
  }
  return salida;
}
