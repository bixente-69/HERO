// rng.js — Generador pseudoaleatorio Mulberry32 y dados de combate y movimiento para DesHero (A3a).

/**
 * Algoritmo Mulberry32 exacto según DISENO §4.
 * Genera números flotantes en el rango [0, 1).
 */
export function mulberry32(semilla) {
  let a = semilla >>> 0;
  return function siguiente() {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Caché de módulo para evitar recomputar pasos en llamadas secuenciales con el mismo {semilla, contador}
let cacheSemilla = null;
let cacheContador = 0;
let cacheSig = null;

/**
 * Obtiene el siguiente número pseudoaleatorio a partir del estado de `rng` ({semilla, contador, forzadas?}).
 * Modifica el objeto `rng` en el lugar: incrementa `contador += 1` y devuelve `u`.
 */
export function sacarNumero(rng) {
  const semilla = (rng.semilla ?? 1) >>> 0;
  const contador = rng.contador ?? 0;

  let u;
  if (cacheSemilla === semilla && cacheSig !== null) {
    if (cacheContador === contador) {
      u = cacheSig();
      cacheContador = contador + 1;
    } else if (cacheContador < contador) {
      const saltos = contador - cacheContador;
      for (let i = 0; i < saltos; i++) {
        cacheSig();
      }
      u = cacheSig();
      cacheContador = contador + 1;
    } else {
      // cacheContador > contador: retroceso, hay que reiniciar
      const sig = mulberry32(semilla);
      for (let i = 0; i < contador; i++) {
        sig();
      }
      u = sig();
      cacheContador = contador + 1;
      cacheSig = sig;
    }
  } else {
    // Semilla diferente o caché vacía
    const sig = mulberry32(semilla);
    for (let i = 0; i < contador; i++) {
      sig();
    }
    u = sig();
    cacheSemilla = semilla;
    cacheContador = contador + 1;
    cacheSig = sig;
  }

  rng.contador = contador + 1;
  return u;
}

/**
 * Tira un dado de combate (o consume de la cola forzadas.combate si existe).
 * Las colas forzadas NO incrementan el contador.
 * Resultados posibles: 'calavera' (i < 3), 'escudo_blanco' (i < 5), 'escudo_negro' (i === 5).
 * Devuelve { resultado, forzada: boolean }.
 */
export function tirarDadoCombate(rng) {
  if (Array.isArray(rng?.forzadas?.combate) && rng.forzadas.combate.length > 0) {
    const resultado = rng.forzadas.combate.shift();
    return { resultado, forzada: true };
  }

  const u = sacarNumero(rng);
  const i = Math.floor(u * 6);
  let resultado;
  if (i < 3) {
    resultado = 'calavera';
  } else if (i < 5) {
    resultado = 'escudo_blanco';
  } else {
    resultado = 'escudo_negro';
  }

  return { resultado, forzada: false };
}

/**
 * Tira un dado de movimiento rojo (o consume de la cola forzadas.movimiento si existe).
 * Las colas forzadas NO incrementan el contador.
 * Resultado posible: entero 1..6.
 * Devuelve { resultado, forzada: boolean }.
 */
export function tirarDadoMovimiento(rng) {
  if (Array.isArray(rng?.forzadas?.movimiento) && rng.forzadas.movimiento.length > 0) {
    const resultado = rng.forzadas.movimiento.shift();
    return { resultado, forzada: true };
  }

  const u = sacarNumero(rng);
  const resultado = 1 + Math.floor(u * 6);
  return { resultado, forzada: false };
}
