// 06_PERSONAJES · punto de entrada de la pieza (contratos personaje@1 y hoja@1).
// ---- personaje@1 (lógica pura) ----
export { crearPersonaje, idNuevo } from './logica/personaje.js';
export { clonar } from './logica/util.js';
export { copiarACampana, copiaFueraDeCampana } from './logica/copias.js';
export { ORIGEN_RE, origenDe, esDeReserva } from './logica/origen.js';
export { resumenDe, resumenDeBase, listarReserva } from './logica/resumen.js';
export { aplicarOp } from './logica/operaciones.js';
export { recalcular, efectosEquipo } from './calculo/recalcular.js';
export { ponerHuecosAlDia } from './logica/al_dia.js';
export { aFiguraInicial } from './logica/figura.js';
export { sugerirRecompensa } from './logica/recompensa.js';
export { exportar, importar, migrarPersonaje, VERSION_PERSONAJE, MIGRACIONES } from './logica/archivo.js';
// ---- ayudas de la lógica ----
export { motivoNoEquipable, equiparAlAnadir, tokensClase, claseAdmite } from './calculo/equipo.js';
export { validarPersonaje } from './logica/validacion.js';
export { buscarEntrada, esPermanente, cifrasDeCarta, objetoLlevable } from './calculo/catalogo.js';
export { slug, entero } from './logica/util.js';
export { inversaDe } from './logica/historial.js';
export { desglose } from './calculo/desglose.js';
export { ataquesDeFicha, textoAtaquePersonaje } from './calculo/ataque_ficha.js';
export { HUECOS, SITIOS_ANILLO, huecoDe, piezasPuestas } from '../05_NUCLEO/src/huecos.js';
export { FRACCION_VENTA, esVendible, precioDeVenta, seAprende } from './logica/precios.js';
// ---- hoja@1 (pieza visual y arranque; ver hoja/pieza.js) ----
export { area, iniciar, montar, controladorActual } from './hoja/pieza.js';
export { montarHoja } from './hoja/hoja.js';
export { dibujarCarta, dibujarCartaCompacta } from './hoja/carta_vista.js';
export { crearEstadoHuecos, dibujarHojaEquipo, repartirEquipo } from './hoja/equipo_huecos.js';
export { dibujarResumenHeroe } from './hoja/resumen_vista.js';
export { dibujarPanelCreacion } from './hoja/creacion_vista.js';
