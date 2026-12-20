/**
 * 07_JUGAR/controlador/grupos.js
 * Clasificación de acciones por grupo funcional para la interfaz.
 * Lógica pura, sin DOM, sin reloj, sin dependencias, sin node:.
 */

const MAPA_GRUPOS = {
  // Tirada
  aportar_tirada: 'tirada',
  elegir: 'tirada',

  // Movimiento
  tirar_movimiento: 'movimiento',
  mover: 'movimiento',
  terminar_movimiento: 'movimiento',
  declarar_desactivacion: 'movimiento',

  // Acción
  atacar: 'accion',
  lanzar_hechizo: 'accion',
  buscar_tesoro: 'accion',
  buscar_trampas: 'accion',
  buscar_puertas_secretas: 'accion',
  desactivar_trampa: 'accion',
  saltar_trampa: 'accion',
  usar_objeto: 'accion',
  descansar: 'accion',
  activar_habilidad: 'accion',

  // Gratis
  abrir_puerta: 'gratis',
  abrir_puerta_secreta: 'gratis',
  cerrar_puerta: 'gratis',
  mirar: 'gratis',
  equipar: 'gratis',
  beber_pocion: 'gratis',
  dar_objeto: 'gratis',
  recoger: 'gratis',
  soltar_botin: 'gratis',
  pasar_botin: 'gratis',
  asignar_hechizos: 'gratis',
  elegir_equipo: 'gratis',

  // Turno
  empezar_turno: 'turno',
  terminar_turno: 'turno',

  // Zargon
  activar_monstruo: 'zargon',
  ejecutar_zargon: 'zargon',
  colocar_monstruo: 'zargon',

  // Misión
  iniciar_mision: 'mision',
  abandonar_mision: 'mision',
  salir_de_la_partida: 'mision',
  cerrar_mision: 'mision',

  // Consulta
  consultar: 'consulta',
  corregir: 'consulta',
  deshacer: 'consulta',
};

/**
 * Devuelve el grupo funcional al que pertenece un tipo de acción.
 * Si el tipo es desconocido, devuelve 'accion'.
 * @param {string} tipo - Tipo de acción.
 * @returns {'tirada'|'movimiento'|'accion'|'gratis'|'turno'|'zargon'|'mision'|'consulta'}
 */
export function grupoDeAccion(tipo) {
  return MAPA_GRUPOS[tipo] ?? 'accion';
}
