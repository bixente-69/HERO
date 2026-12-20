// index.js — Registro central de manejadores de acciones (A3a). Los manejadores de cada tanda se añaden aquí con UNA línea de import y UNA de registro.

import * as aportar_tirada from './aportar_tirada.js';
import * as elegir from './elegir.js';
import * as iniciar_mision from './iniciar_mision.js';
import * as mirar from './mirar.js';
import * as abrir_puerta from './abrir_puerta.js';
import * as abrir_puerta_secreta from './abrir_puerta_secreta.js';
import * as cerrar_puerta from './cerrar_puerta.js';
import * as consultar from './consultar.js';
import * as corregir from './corregir.js';
import * as deshacer from './deshacer.js';
import * as empezar_turno from './empezar_turno.js';
import * as tirar_movimiento from './tirar_movimiento.js';
import * as terminar_movimiento from './terminar_movimiento.js';
import * as terminar_turno from './terminar_turno.js';
import * as descansar from './descansar.js';
import * as mover from './mover.js';
import * as saltar_trampa from './saltar_trampa.js';
import * as desactivar_trampa from './desactivar_trampa.js';
import * as declarar_desactivacion from './declarar_desactivacion.js';
import * as buscar_trampas from './buscar_trampas.js';
import * as buscar_puertas_secretas from './buscar_puertas_secretas.js';
import * as atacar from './atacar.js';
import * as colocar_monstruo from './colocar_monstruo.js';
import * as abandonar_mision from './abandonar_mision.js';
import * as cerrar_mision from './cerrar_mision.js';
import * as activar_monstruo from './activar_monstruo.js';
import * as ejecutar_zargon from './ejecutar_zargon.js';
import * as asignar_hechizos from './asignar_hechizos.js';
import * as lanzar_hechizo from './lanzar_hechizo.js';
import * as beber_pocion from './beber_pocion.js';
import * as usar_objeto from './usar_objeto.js';
import * as dar_objeto from './dar_objeto.js';
import * as recoger from './recoger.js';
import * as equipar from './equipar.js';
import * as elegir_equipo from './elegir_equipo.js';
import * as buscar_tesoro from './buscar_tesoro.js';
import * as activar_habilidad from './activar_habilidad.js';
import * as ajustar_dados from './ajustar_dados.js';
import * as salir_de_la_partida from './salir_de_la_partida.js';
import * as soltar_botin from './soltar_botin.js';
import * as pasar_botin from './pasar_botin.js';

/**
 * Los tipos de acción del vocabulario (04_DATOS/esquemas/vocabulario.json), en el mismo orden. Se copian aquí en vez de leer el JSON
 * en ejecución para que el motor no dependa de otra carpeta; tests/vocabulario.test.mjs comprueba que coinciden con el vocabulario.
 */
export const TIPOS_ACCION = Object.freeze([
  'iniciar_mision',
  'asignar_hechizos',
  'elegir_equipo',
  'empezar_turno',
  'tirar_movimiento',
  'mover',
  'terminar_movimiento',
  'terminar_turno',
  'abrir_puerta',
  'cerrar_puerta',
  'abrir_puerta_secreta',
  'mirar',
  'atacar',
  'lanzar_hechizo',
  'buscar_tesoro',
  'buscar_trampas',
  'buscar_puertas_secretas',
  'declarar_desactivacion',
  'desactivar_trampa',
  'saltar_trampa',
  'beber_pocion',
  'usar_objeto',
  'dar_objeto',
  'recoger',
  'equipar',
  'descansar',
  'activar_habilidad',
  'activar_monstruo',
  'ejecutar_zargon',
  'colocar_monstruo',
  'aportar_tirada',
  'elegir',
  'consultar',
  'abandonar_mision',
  'cerrar_mision',
  'corregir',
  'deshacer',
  'ajustar_dados',
  'salir_de_la_partida',
  'soltar_botin',
  'pasar_botin',
]);

/** Tabla de manejadores registrados por tipo de acción. Una acción del vocabulario sin manejador lanza AccionNoImplementada. */
export const MANEJADORES = {
  aportar_tirada,
  elegir,
  iniciar_mision,
  mirar,
  abrir_puerta,
  abrir_puerta_secreta,
  cerrar_puerta,
  consultar,
  corregir,
  deshacer,
  empezar_turno,
  tirar_movimiento,
  terminar_movimiento,
  terminar_turno,
  descansar,
  mover,
  saltar_trampa,
  desactivar_trampa,
  declarar_desactivacion,
  buscar_trampas,
  buscar_puertas_secretas,
  atacar,
  colocar_monstruo,
  abandonar_mision,
  cerrar_mision,
  activar_monstruo,
  ejecutar_zargon,
  asignar_hechizos,
  lanzar_hechizo,
  beber_pocion,
  usar_objeto,
  dar_objeto,
  recoger,
  equipar,
  elegir_equipo,
  buscar_tesoro,
  activar_habilidad,
  ajustar_dados,
  salir_de_la_partida,
  soltar_botin,
  pasar_botin,
};

export const RESOLUTORES = Object.fromEntries(
  Object.values(MANEJADORES).flatMap((modulo) => Object.entries(modulo.resolutores ?? {}))
);

/** Tanda a la que pertenece el manejador ('A3a', etc.) o null si no está implementado. */
export function tandaDe(tipo) {
  const mod = MANEJADORES[tipo];
  return mod?.tanda ?? null;
}

/** Permite registrar o sustituir un manejador para un tipo de acción (tests y tandas). */
export function registrarManejador(tipo, modulo) {
  MANEJADORES[tipo] = modulo;
}
