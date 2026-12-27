// index.js — API pública del motor (contrato motor@1 de 04_DATOS/esquemas/CONTRATOS.md). Escrito por Claude (A3a).
// Solo reexporta: la lógica vive en los módulos. Sin node:, sin fs: carga también en un navegador.
export { aplicar, registrarResolutor, obtenerResolutor, registrarGancho, ejecutarGancho, ganchos } from './nucleo/nucleo.js';
export { normalizarEstado, clonar, igualProfundo, obtenerRuta, figuraPorId, elementoPorRef, entradaCatalogo } from './nucleo/estado.js';
export { repararBloquesCaidos, bloqueCaidoDe } from './nucleo/trampas.js';
export { Rechazo, AccionNoImplementada, ResolutorNoImplementado, DocumentoInvalido, AccionSinEventos } from './nucleo/errores.js';
export { TIPOS_ACCION, MANEJADORES, tandaDe, registrarManejador } from './acciones/index.js';
export { puedePasar, salaDe, casillasDeSala } from './geometria/geometria.js';
export { casillasAlcanzables, evaluarRuta, destinosSalto } from './geometria/movimiento.js';
export { umbralesDe, umbralEntre, puedeCruzarUmbral } from './geometria/umbral.js';
export { lineaDeVision, casillasVisibles } from './geometria/vision.js';
export { casillasReveladas, estaRevelada } from './geometria/niebla.js';
export { nuevaPartida, mazosDePaquete } from './nueva_partida.js';
export { adaptarAlNumeroDeHeroes, PARAMETROS_ADAPTACION } from './adaptar_heroes.js';
export { validarEstado } from './validar.js';
export { crearPartida, aplicarEnPartida, deshacer, repetir, verificarRepeticion, COMPAT_REPETICION } from './partida/partida.js';
export { ejecutarCaso } from './arnes/ejecutar_caso.js';
export { accionesPosibles, objetivosValidos, proponerZargon, resumenMision } from './acciones/consultas.js';
export { analisisAtaque, armasDelHeroe } from './acciones/atacar.js';
export { armaDelSegundoAtaque } from './nucleo/equipo_pasivo.js';
export { repartoDeMagia, magiaDeHeroe, hechizosDeFigura, HECHIZOS_POR_GRUPO } from './nucleo/reparto_magia.js';
export { analisisHabilidad, analisisHechizo, usosDeHabilidad, usosDeHechizo } from './nucleo/analisis_uso.js';
export { esAliadoDeMision, ACCIONES_DEL_ALIADO_DE_MISION, ordenEfectivo, siguienteElegible } from './nucleo/turno.js';
export { OBJETIVOS_QUE_FALLAN_SI_MUERE_EL_ALIADO, OBJETIVOS_QUE_CUMPLE_EL_ALIADO } from './nucleo/fin.js';
export { progresoDeObjetivo, esObjetivoDeHallazgo, TIPOS_DE_OBJETIVO_INTERPRETADOS, LOS_SECUNDARIOS_CONDICIONAN_LA_VICTORIA } from './nucleo/objetivo.js';
export { heroeEnJuego, casillasDeEscalera, enEscalera, casillaLibreEnEscalera } from './nucleo/escalera.js';
export { puedeSalirDirecto, preguntaDeSalida } from './nucleo/salida_directa.js';
export {
  anotarOroHallado,
  anotarObjetoHallado,
  quitarObjetoHallado,
  quitarOroHallado,
  objetosQueConserva,
  calcularHallazgos,
  repartirOroHallado,
} from './nucleo/hallazgos.js';
export { abrirSecretasHalladas } from './acciones/abrir_puerta.js';
export { ponerArtefactosAlDia, ponerHuecosAlDia, ponerMovimientoAlDia, ponerSinArmaAlDia } from './nucleo/equipo.js';
