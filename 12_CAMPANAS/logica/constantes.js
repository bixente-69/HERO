/**
 * 12_CAMPANAS/logica/constantes.js
 * Constantes y políticas de la lógica de campañas (contrato campanas@1).
 * Módulo ES puro, sin DOM, sin reloj, sin dependencias de Node.
 */

export const PREFIJO_ID = 'cl_';

export const FORMATO_LIBRO = 'deshero_campana_libro';
export const VERSION_LIBRO = 1;

export const FORMATO_ARCHIVO = 'deshero_campana_archivo';
export const VERSION_ARCHIVO = 1;

export const FORMATO_CAMPANA = 'deshero_campana_app';
export const VERSION_CAMPANA = 1;

export const FORMATO_INDICE = 'deshero_campanas_indice';
export const VERSION_INDICE = 1;

const estados = ['en_curso', 'terminada'];
Object.defineProperty(estados, 'EN_CURSO', { value: 'en_curso', enumerable: false, writable: false });
Object.defineProperty(estados, 'TERMINADA', { value: 'terminada', enumerable: false, writable: false });
export const ESTADOS = Object.freeze(estados);

const fases = ['listo', 'jugando', 'por_anotar', 'pueblo'];
Object.defineProperty(fases, 'LISTO', { value: 'listo', enumerable: false, writable: false });
Object.defineProperty(fases, 'JUGANDO', { value: 'jugando', enumerable: false, writable: false });
Object.defineProperty(fases, 'POR_ANOTAR', { value: 'por_anotar', enumerable: false, writable: false });
Object.defineProperty(fases, 'PUEBLO', { value: 'pueblo', enumerable: false, writable: false });
export const FASES = Object.freeze(fases);

export const ESTADOS_HEROE = Object.freeze({
  ACTIVO: 'activo',
  CAIDO: 'caido',
  RETIRADO: 'retirado',
});

export const ESTADOS_MISION = Object.freeze({
  PENDIENTE: 'pendiente',
  HECHA: 'hecha',
});

export const RESULTADOS_MISION = Object.freeze({
  VICTORIA: 'victoria',
  DERROTA: 'derrota',
  ABANDONO: 'abandono',
});

export const GRUPOS_CAMPANA = Object.freeze(['oficial', 'propia', 'prueba', 'fan', 'mias']);

// Estados de la redacción de textos en campañas (A9b2)
export const ESTADOS_TEXTO = Object.freeze({
  SIN_TEXTOS: 'sin_textos',
  PARCIAL: 'parcial',
  REDACTADA: 'redactada',
});

// Políticas de campaña (Decisión 124 / A8g)
export const POLITICAS = Object.freeze({
  // Misión perdida o abandonada = NO se da por hecha, se repite la misma
  repetir_mision_no_superada: true,
  // Se conserva lo hallado en mazmorra pero no la recompensa final
  conservar_hallazgos_en_derrota: true,
  // Cada objeto de recompensa lo recibe un solo héroe a elección de la mesa
  objeto_recompensa_un_solo_heroe: true,
  // Un héroe puede saltarse misiones (descansa)
  permite_descanso_heroes: true,
  // En campaña no hay partida de práctica
  permite_partida_practica: false,
  // Muerte definitiva: héroe caído en misión pierde lo que llevaba y queda caído
  muerte_definitiva: true,
});

// Textos descriptivos para el historial y avisos (en castellano llano)
export const TEXTOS_HISTORIAL = Object.freeze({
  crear: 'Inicio de la campaña',
  mision_lanzada: 'Comienza la misión',
  mision_victoria: 'Victoria en la misión',
  mision_derrota: 'Derrota en la misión',
  mision_abandono: 'Misión abandonada',
  caida_heroe: 'Cayó en la misión',
  pueblo: 'Paso por el pueblo: descanso y recursos restaurados',
  campana_terminada: 'Campaña completada',
});
