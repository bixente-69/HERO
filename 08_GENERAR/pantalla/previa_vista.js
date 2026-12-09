/**
 * 08_GENERAR/pantalla/previa_vista.js
 * Vista previa y guardado (A9a).
 * Modulo ES puro, sin dependencias externas.
 */

import { TX } from './textos.js';
import { avisosParaElJugador } from './avisos_llanos.js';
import { dibujarPlano } from '../logica/plano.js';

/**
 * Dibuja la vista previa con el plano y los datos de juego.
 * @param {Element} raiz - Contenedor.
 * @param {object} estado - Estado del controlador.
 * @param {object} controlador - Controlador.
 * @param {object} [ctx] - Contexto.
 */
export function dibujarPrevia(raiz, estado, controlador, ctx) {
  const doc = raiz?.ownerDocument ?? globalThis.document;
  const generacion = estado?.generacion ?? {};
  const resumen = estado?.resumen ?? {};

  const contenedor = doc.createElement('div');
  contenedor.setAttribute('data-generar', 'fase');
  contenedor.setAttribute('data-fase', 'previa');
  contenedor.setAttribute('data-valor', 'previa');
  contenedor.classList.add('generar-pantalla', 'generar-previa-contenedor');

  const previa = doc.createElement('div');
  previa.setAttribute('data-generar', 'previa');
  previa.classList.add('generar-previa');

  // Cabecera
  const cabecera = doc.createElement('header');
  cabecera.classList.add('generar-previa-cabecera');

  const titulo = doc.createElement('h1');
  titulo.setAttribute('data-generar', 'titulo');
  titulo.classList.add('generar-previa-titulo');
  titulo.textContent = TX.previa.formatoTitulo(resumen?.titulo, generacion?.titulo_provisional);

  cabecera.append(titulo);
  previa.append(cabecera);

  // Objetivo
  if (resumen?.objetivo) {
    const objBloque = doc.createElement('div');
    objBloque.classList.add('generar-previa-objetivo-bloque');

    const objetivo = doc.createElement('p');
    objetivo.setAttribute('data-generar', 'objetivo');
    objetivo.classList.add('generar-previa-objetivo');
    objetivo.textContent = resumen.objetivo;

    objBloque.append(objetivo);
    previa.append(objBloque);
  }

  // Aviso pendiente
  if (resumen?.textoPendiente !== false) {
    const avisoPendiente = doc.createElement('div');
    avisoPendiente.classList.add('generar-aviso-pendiente');
    avisoPendiente.textContent = TX.previa.avisoTextoPendiente;
    previa.append(avisoPendiente);
  }

  // Aviso guardado
  if (estado?.guardado) {
    const avisoGuardado = doc.createElement('div');
    avisoGuardado.setAttribute('data-generar', 'guardado');
    avisoGuardado.setAttribute('aria-live', 'polite');
    avisoGuardado.classList.add('generar-aviso-guardado');

    const nombreFichero = estado.guardado.fichero || estado.guardado.id || '';
    avisoGuardado.textContent = TX.previa.guardadoExito(nombreFichero);

    previa.append(avisoGuardado);
  }

  // Rejilla principal
  const rejillaPrincipal = doc.createElement('div');
  rejillaPrincipal.classList.add('generar-previa-rejilla');

  // Ficha
  const colFicha = doc.createElement('section');
  colFicha.classList.add('generar-previa-ficha');

  const hFicha = doc.createElement('h2');
  hFicha.classList.add('generar-seccion-titulo');
  hFicha.textContent = TX.previa.tituloSeccionDetalles;
  colFicha.append(hFicha);

  // Heroes
  const filaHeroes = doc.createElement('div');
  filaHeroes.classList.add('generar-ficha-fila');
  const etiquetaHeroes = doc.createElement('strong');
  etiquetaHeroes.textContent = TX.previa.heroes;

  const elHeroes = doc.createElement('div');
  elHeroes.setAttribute('data-generar', 'heroes');
  elHeroes.classList.add('generar-ficha-valor');
  elHeroes.textContent = TX.previa.formatoHeroes(resumen?.heroes);

  filaHeroes.append(etiquetaHeroes, elHeroes);
  colFicha.append(filaHeroes);

  // Monstruos
  const filaMonstruos = doc.createElement('div');
  filaMonstruos.classList.add('generar-ficha-fila');
  const etiquetaMonstruos = doc.createElement('strong');
  etiquetaMonstruos.textContent = TX.previa.monstruos;

  const elMonstruos = doc.createElement('div');
  elMonstruos.setAttribute('data-generar', 'monstruos');
  elMonstruos.classList.add('generar-ficha-valor');
  elMonstruos.textContent = TX.previa.formatoMonstruos(resumen?.monstruos);

  filaMonstruos.append(etiquetaMonstruos, elMonstruos);
  colFicha.append(filaMonstruos);

  // Jefe
  const filaJefe = doc.createElement('div');
  filaJefe.classList.add('generar-ficha-fila');
  const etiquetaJefe = doc.createElement('strong');
  etiquetaJefe.textContent = TX.previa.jefe;

  const elJefe = doc.createElement('div');
  elJefe.setAttribute('data-generar', 'jefe');
  elJefe.classList.add('generar-ficha-valor');
  elJefe.textContent = TX.previa.formatoJefe(resumen?.jefe);

  filaJefe.append(etiquetaJefe, elJefe);
  colFicha.append(filaJefe);

  // Codigo
  const filaSemilla = doc.createElement('div');
  filaSemilla.classList.add('generar-ficha-fila');
  const elSemilla = doc.createElement('div');
  elSemilla.setAttribute('data-generar', 'semilla');
  elSemilla.classList.add('generar-ficha-semilla');

  const valorCodigo = resumen?.semilla ?? generacion?.semilla ?? '';
  elSemilla.textContent = TX.previa.codigoMision(valorCodigo);

  filaSemilla.append(elSemilla);
  colFicha.append(filaSemilla);

  // Cifras
  const filaCifras = doc.createElement('div');
  filaCifras.classList.add('generar-cifras-fila');

  if (resumen?.salas !== undefined && resumen?.salas !== null) {
    const itemSalas = doc.createElement('span');
    itemSalas.classList.add('generar-cifra-item');
    itemSalas.textContent = TX.previa.formatoSalas(resumen.salas);
    filaCifras.append(itemSalas);
  }
  if (resumen?.trampas !== undefined && resumen?.trampas !== null) {
    const itemTrampas = doc.createElement('span');
    itemTrampas.classList.add('generar-cifra-item');
    itemTrampas.textContent = TX.previa.formatoTrampas(resumen.trampas);
    filaCifras.append(itemTrampas);
  }
  if (resumen?.muebles !== undefined && resumen?.muebles !== null) {
    const itemMuebles = doc.createElement('span');
    itemMuebles.classList.add('generar-cifra-item');
    itemMuebles.textContent = TX.previa.formatoMuebles(resumen.muebles);
    filaCifras.append(itemMuebles);
  }

  colFicha.append(filaCifras);
  rejillaPrincipal.append(colFicha);

  // Plano
  const colPlano = doc.createElement('section');
  colPlano.classList.add('generar-previa-plano');

  const hPlano = doc.createElement('h2');
  hPlano.classList.add('generar-seccion-titulo');
  hPlano.textContent = TX.previa.seccionPlano;
  colPlano.append(hPlano);

  const marcoPlano = doc.createElement('div');
  marcoPlano.classList.add('generar-plano-marco');
  marcoPlano.setAttribute('class', 'generar-plano-marco');

  const fnDibujarPlano = ctx?.dibujarPlano ?? dibujarPlano;
  let elementoPlano = null;
  try {
    elementoPlano = fnDibujarPlano(doc, estado?.plano);
  } catch (_) {}

  if (elementoPlano) {
    if (!elementoPlano.getAttribute?.('data-generar')) {
      elementoPlano.setAttribute('data-generar', 'plano');
    }
    marcoPlano.append(elementoPlano);
  } else {
    const elVacio = doc.createElement('div');
    elVacio.setAttribute('data-generar', 'plano');
    marcoPlano.append(elVacio);
  }

  colPlano.append(marcoPlano);
  rejillaPrincipal.append(colPlano);

  previa.append(rejillaPrincipal);

  // Avisos
  const listaAvisos = avisosParaElJugador(Array.isArray(resumen?.avisos)
    ? resumen.avisos
    : (Array.isArray(generacion?.avisos) ? generacion.avisos : []));
  const nAvisos = listaAvisos.length;

  if (nAvisos > 0) {
    const details = doc.createElement('details');
    details.setAttribute('data-generar', 'avisos');
    details.classList.add('generar-avisos-details');

    const summary = doc.createElement('summary');
    summary.classList.add('generar-avisos-summary');
    summary.textContent = TX.previa.avisosTitulo(nAvisos);
    details.append(summary);

    const ul = doc.createElement('ul');
    ul.classList.add('generar-avisos-lista');

    for (const aviso of listaAvisos) {
      const li = doc.createElement('li');
      li.textContent = TX.previa.formatoAviso(aviso);
      ul.append(li);
    }

    details.append(ul);
    previa.append(details);
  }

  // Acciones
  const filaAcciones = doc.createElement('div');
  filaAcciones.classList.add('generar-botones-fila', 'generar-previa-acciones');
  filaAcciones.setAttribute('class', 'generar-botones-fila generar-previa-acciones');

  // 1. Guardar y jugar (principal, primero en el DOM, el único dorado/relleno)
  const btnGuardarYJugar = doc.createElement('button');
  btnGuardarYJugar.type = 'button';
  btnGuardarYJugar.setAttribute('data-generar', 'boton');
  btnGuardarYJugar.setAttribute('data-accion', 'guardar-y-jugar');
  btnGuardarYJugar.classList.add('generar-boton', 'generar-boton-principal');
  btnGuardarYJugar.setAttribute('class', 'generar-boton generar-boton-principal');
  btnGuardarYJugar.textContent = TX.previa.botonGuardarYJugar;
  btnGuardarYJugar.addEventListener('click', () => {
    controlador?.guardar?.({ jugar: true });
  });

  // 2. Guardar misión (secundario, borde, fondo neutro, nunca rojo)
  const btnGuardar = doc.createElement('button');
  btnGuardar.type = 'button';
  btnGuardar.setAttribute('data-generar', 'boton');
  btnGuardar.setAttribute('data-accion', 'guardar');
  btnGuardar.classList.add('generar-boton', 'generar-boton-secundario');
  btnGuardar.setAttribute('class', 'generar-boton generar-boton-secundario');
  btnGuardar.textContent = TX.previa.botonGuardar;
  btnGuardar.addEventListener('click', () => {
    controlador?.guardar?.({ jugar: false });
  });

  // 3. Otra distinta (secundario, borde, fondo neutro, nunca rojo)
  const btnOtra = doc.createElement('button');
  btnOtra.type = 'button';
  btnOtra.setAttribute('data-generar', 'boton');
  btnOtra.setAttribute('data-accion', 'otra');
  btnOtra.classList.add('generar-boton', 'generar-boton-secundario');
  btnOtra.setAttribute('class', 'generar-boton generar-boton-secundario');
  btnOtra.textContent = TX.previa.botonOtra;
  btnOtra.addEventListener('click', () => {
    controlador?.otraDistinta?.();
  });

  // 4. Copiar petición de redacción (secundario, borde, fondo neutro, nunca rojo)
  const btnCopiar = doc.createElement('button');
  btnCopiar.type = 'button';
  btnCopiar.setAttribute('data-generar', 'boton');
  btnCopiar.setAttribute('data-accion', 'copiar-peticion');
  btnCopiar.classList.add('generar-boton', 'generar-boton-secundario');
  btnCopiar.setAttribute('class', 'generar-boton generar-boton-secundario');
  btnCopiar.textContent = TX.previa.botonCopiar(estado?.copiado);
  btnCopiar.addEventListener('click', () => {
    controlador?.copiarPeticion?.();
  });

  // 5. ‹ Volver (botón de texto)
  const btnVolver = doc.createElement('button');
  btnVolver.type = 'button';
  btnVolver.setAttribute('data-generar', 'boton');
  btnVolver.setAttribute('data-accion', 'volver');
  btnVolver.classList.add('generar-boton', 'generar-boton-texto');
  btnVolver.setAttribute('class', 'generar-boton generar-boton-texto');
  btnVolver.textContent = TX.previa.botonVolver;
  btnVolver.addEventListener('click', () => {
    controlador?.volver?.();
  });

  filaAcciones.append(btnGuardarYJugar, btnGuardar, btnOtra, btnCopiar, btnVolver);
  previa.append(filaAcciones);

  contenedor.append(previa);
  raiz.replaceChildren(contenedor);
}

/**
 * Dibuja la fase de guardado.
 * @param {Element} raiz - Contenedor.
 * @param {object} estado - Estado.
 * @param {object} controlador - Controlador.
 * @param {object} [ctx] - Contexto.
 */
export function dibujarGuardando(raiz, estado, controlador, ctx) {
  const doc = raiz?.ownerDocument ?? globalThis.document;

  const contenedor = doc.createElement('div');
  contenedor.setAttribute('data-generar', 'fase');
  contenedor.setAttribute('data-fase', 'guardando');
  contenedor.setAttribute('data-valor', 'guardando');
  contenedor.classList.add('generar-pantalla', 'generar-guardando-contenedor');

  const bloque = doc.createElement('div');
  bloque.setAttribute('data-generar', 'guardando');
  bloque.setAttribute('aria-live', 'polite');
  bloque.classList.add('generar-aviso-guardando');

  const texto = doc.createElement('p');
  texto.textContent = TX.guardando.aviso;

  bloque.append(texto);
  contenedor.append(bloque);
  raiz.replaceChildren(contenedor);
}
