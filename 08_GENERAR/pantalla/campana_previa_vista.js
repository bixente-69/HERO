/**
 * 08_GENERAR/pantalla/campana_previa_vista.js
 * Vista previa de la campaña con el arco narrativo, misiones, planos y acciones (A9b1).
 * Módulo ES puro, sin dependencias externas.
 */

import { TX } from './textos.js';
import { avisosParaElJugador } from './avisos_llanos.js';
import { dibujarPlano } from '../logica/plano.js';

/**
 * Dibuja la pantalla de vista previa de la campaña generada.
 * @param {Element} raiz - Contenedor raíz donde se monta la vista.
 * @param {object} estado - Estado del controlador ({ fase: 'campana_previa', generacion, resumen, guardado }).
 * @param {object} controlador - Controlador de generación.
 * @param {object} [ctx] - Contexto de la aplicación.
 */
export function dibujarCampanaPrevia(raiz, estado, controlador, ctx) {
  const doc = raiz?.ownerDocument ?? globalThis.document;
  const generacion = estado?.generacion ?? {};
  const resumen = estado?.resumen ?? {};

  const contenedor = doc.createElement('div');
  contenedor.setAttribute('data-generar', 'fase');
  contenedor.setAttribute('data-fase', 'campana_previa');
  contenedor.setAttribute('data-valor', 'campana_previa');
  contenedor.classList.add('generar-pantalla', 'generar-campana-previa-contenedor');

  const previa = doc.createElement('div');
  previa.setAttribute('data-generar', 'campana-previa');
  previa.classList.add('generar-previa', 'generar-campana-previa');

  // Cabecera
  const cabecera = doc.createElement('header');
  cabecera.classList.add('generar-previa-cabecera');

  const nombreUsuario = typeof estado?.valores?.nombre === 'string'
    ? estado.valores.nombre.trim()
    : '';

  const titulo = doc.createElement('h1');
  titulo.setAttribute('data-generar', 'titulo');
  titulo.classList.add('generar-previa-titulo');
  const tituloPorDefecto = TX.campanaPrevia.formatoTitulo(
    resumen?.titulo,
    generacion?.titulo_provisional
  );
  titulo.textContent = nombreUsuario || tituloPorDefecto;

  cabecera.append(titulo);

  if (nombreUsuario) {
    const ayudaNombre = doc.createElement('p');
    ayudaNombre.setAttribute('data-generar', 'ayuda-nombre');
    ayudaNombre.classList.add('generar-previa-ayuda-nombre');
    ayudaNombre.textContent = TX.campanaPrevia.ayudaNombre;
    cabecera.append(ayudaNombre);
  }

  previa.append(cabecera);

  // Aviso de guardado (si se ha completado el guardado)
  if (estado?.guardado) {
    const avisoGuardado = doc.createElement('div');
    avisoGuardado.setAttribute('data-generar', 'guardado');
    avisoGuardado.setAttribute('aria-live', 'polite');
    avisoGuardado.classList.add('generar-aviso-guardado');

    const nombreFichero = estado.guardado.fichero || estado.guardado.id || '';
    if (estado.guardado.repetida) {
      avisoGuardado.textContent = TX.campanaPrevia.guardadoRepetida(nombreFichero);
    } else {
      avisoGuardado.textContent = TX.campanaPrevia.guardadoExito(nombreFichero);
    }

    previa.append(avisoGuardado);
  }

  // Frase de aviso de textos pendientes
  const avisoPendiente = doc.createElement('div');
  avisoPendiente.setAttribute('data-generar', 'texto-pendiente');
  avisoPendiente.classList.add('generar-aviso-pendiente');
  avisoPendiente.textContent = TX.campanaPrevia.avisoTextoPendiente;
  previa.append(avisoPendiente);

  // SECCIÓN ARCO: Rejilla de tarjetas de misión
  const seccionArco = doc.createElement('section');
  seccionArco.classList.add('generar-seccion', 'generar-campana-seccion-arco');

  const hArco = doc.createElement('h2');
  hArco.classList.add('generar-seccion-titulo');
  hArco.textContent = TX.campanaPrevia.tituloSeccionArco;
  seccionArco.append(hArco);

  const rejillaArco = doc.createElement('div');
  rejillaArco.setAttribute('data-generar', 'arco');
  rejillaArco.classList.add('generar-arco-rejilla');

  const misiones = Array.isArray(resumen?.misiones) ? resumen.misiones : [];
  const fnDibujarPlano = ctx?.dibujarPlano ?? dibujarPlano;

  for (let i = 0; i < misiones.length; i++) {
    const m = misiones[i];
    const tarjeta = doc.createElement('article');
    tarjeta.setAttribute('data-generar', 'tarjeta-mision');
    tarjeta.classList.add('generar-tarjeta-mision');

    // Cabecera de la tarjeta de misión: nº y rol en lenguaje de mesa
    const cabTarjeta = doc.createElement('div');
    cabTarjeta.classList.add('generar-mision-cabecera');

    const ordenNum = m.orden ?? i + 1;
    const ordenTag = doc.createElement('span');
    ordenTag.classList.add('generar-mision-orden');
    ordenTag.textContent = TX.campanaPrevia.misionNumero(ordenNum);

    const rolTag = doc.createElement('span');
    rolTag.classList.add('generar-mision-rol');
    rolTag.textContent = TX.campanaPrevia.rolTexto(m.rol);

    cabTarjeta.append(ordenTag, rolTag);
    tarjeta.append(cabTarjeta);

    // Título de la misión
    const tituloMision = doc.createElement('h3');
    tituloMision.classList.add('generar-mision-titulo');
    tituloMision.textContent = m.titulo || m.tipo?.nombre || TX.campanaPrevia.misionNumero(ordenNum);
    tarjeta.append(tituloMision);

    // Tipo de misión (si difiere del título o está disponible)
    if (m.tipo?.nombre) {
      const tipoMision = doc.createElement('p');
      tipoMision.classList.add('generar-mision-tipo');
      tipoMision.textContent = TX.campanaPrevia.tipoMision(m.tipo.nombre);
      tarjeta.append(tipoMision);
    }

    // Protagonista (si lo hay)
    if (m.protagonista) {
      const elProtagonista = doc.createElement('p');
      elProtagonista.classList.add('generar-mision-protagonista');

      const etqProt = doc.createElement('strong');
      etqProt.textContent = `${TX.campanaPrevia.protagonista}: `;

      const nombreProt = doc.createElement('span');
      nombreProt.textContent = m.protagonista.nombre || m.protagonista.id || '';

      elProtagonista.append(etqProt, nombreProt);
      tarjeta.append(elProtagonista);
    }

    // Resumen de la misión
    if (m.resumen) {
      const elResumen = doc.createElement('p');
      elResumen.classList.add('generar-mision-resumen');
      elResumen.textContent = m.resumen;
      tarjeta.append(elResumen);
    }

    // Jefe de la misión (si lo hay)
    if (m.jefe) {
      const elJefe = doc.createElement('p');
      elJefe.classList.add('generar-mision-jefe');

      const etqJefe = doc.createElement('strong');
      etqJefe.textContent = `${TX.campanaPrevia.jefe}: `;

      const nombreJefe = doc.createElement('span');
      nombreJefe.textContent = m.jefe.nombre || m.jefe.id || '';

      elJefe.append(etqJefe, nombreJefe);
      tarjeta.append(elJefe);
    }

    // Plano pequeño
    const marcoPlano = doc.createElement('div');
    marcoPlano.classList.add('generar-plano-marco', 'generar-plano-pequeno');

    let elementoPlano = null;
    try {
      elementoPlano = fnDibujarPlano(doc, m.plano);
    } catch (_) {}

    if (elementoPlano) {
      if (!elementoPlano.getAttribute?.('data-generar')) {
        elementoPlano.setAttribute('data-generar', 'plano');
      }
      marcoPlano.append(elementoPlano);
    } else {
      const planoVacio = doc.createElement('div');
      planoVacio.setAttribute('data-generar', 'plano');
      marcoPlano.append(planoVacio);
    }

    tarjeta.append(marcoPlano);
    rejillaArco.append(tarjeta);
  }

  seccionArco.append(rejillaArco);
  previa.append(seccionArco);

  // DETALLES GENERALES (Héroes y Código)
  const seccionDetalles = doc.createElement('section');
  seccionDetalles.classList.add('generar-seccion', 'generar-campana-detalles');

  // Héroes participantes
  const filaHeroes = doc.createElement('div');
  filaHeroes.classList.add('generar-ficha-fila');

  const etqHeroes = doc.createElement('strong');
  etqHeroes.textContent = `${TX.campanaPrevia.heroes}: `;

  const elHeroes = doc.createElement('div');
  elHeroes.setAttribute('data-generar', 'heroes');
  elHeroes.classList.add('generar-ficha-valor');
  elHeroes.textContent = TX.campanaPrevia.formatoHeroes(resumen?.heroes);

  filaHeroes.append(etqHeroes, elHeroes);
  seccionDetalles.append(filaHeroes);

  // Código de la campaña (visible, siempre llamado «código»)
  const filaCodigo = doc.createElement('div');
  filaCodigo.classList.add('generar-ficha-fila');

  const elSemilla = doc.createElement('div');
  elSemilla.setAttribute('data-generar', 'semilla');
  elSemilla.classList.add('generar-ficha-semilla');
  const valorCodigo = resumen?.semilla ?? generacion?.semilla ?? '';
  elSemilla.textContent = TX.campanaPrevia.codigoCampana(valorCodigo);

  filaCodigo.append(elSemilla);
  seccionDetalles.append(filaCodigo);

  previa.append(seccionDetalles);

  // Avisos del generador en <details> cerrado (solo si hay avisos)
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
    summary.textContent = TX.campanaPrevia.avisosTitulo(nAvisos);
    details.append(summary);

    const ul = doc.createElement('ul');
    ul.classList.add('generar-avisos-lista');

    for (const aviso of listaAvisos) {
      const li = doc.createElement('li');
      li.textContent = TX.campanaPrevia.formatoAviso(aviso);
      ul.append(li);
    }

    details.append(ul);
    previa.append(details);
  }

  // ACCIONES INFERIORES
  const filaAcciones = doc.createElement('div');
  filaAcciones.classList.add('generar-botones-fila', 'generar-previa-acciones');

  // 1. Guardar y jugar (botón principal, primero en el DOM)
  const btnGuardarYJugar = doc.createElement('button');
  btnGuardarYJugar.type = 'button';
  btnGuardarYJugar.setAttribute('data-generar', 'boton');
  btnGuardarYJugar.setAttribute('data-accion', 'guardar-y-jugar');
  btnGuardarYJugar.classList.add('generar-boton', 'generar-boton-principal');
  btnGuardarYJugar.textContent = TX.campanaPrevia.botonGuardarYJugar;
  btnGuardarYJugar.addEventListener('click', () => {
    controlador?.guardar?.({ jugar: true });
  });

  // 2. Guardar campaña (secundario)
  const btnGuardar = doc.createElement('button');
  btnGuardar.type = 'button';
  btnGuardar.setAttribute('data-generar', 'boton');
  btnGuardar.setAttribute('data-accion', 'guardar');
  btnGuardar.classList.add('generar-boton', 'generar-boton-secundario');
  btnGuardar.textContent = TX.campanaPrevia.botonGuardar;
  btnGuardar.addEventListener('click', () => {
    controlador?.guardar?.({ jugar: false });
  });

  // 3. Otra distinta (secundario)
  const btnOtra = doc.createElement('button');
  btnOtra.type = 'button';
  btnOtra.setAttribute('data-generar', 'boton');
  btnOtra.setAttribute('data-accion', 'otra');
  btnOtra.classList.add('generar-boton', 'generar-boton-secundario');
  btnOtra.textContent = TX.campanaPrevia.botonOtra;
  btnOtra.addEventListener('click', () => {
    controlador?.otraDistinta?.();
  });

  // 4. Volver (botón texto)
  const btnVolver = doc.createElement('button');
  btnVolver.type = 'button';
  btnVolver.setAttribute('data-generar', 'boton');
  btnVolver.setAttribute('data-accion', 'volver');
  btnVolver.classList.add('generar-boton', 'generar-boton-texto');
  btnVolver.textContent = TX.campanaPrevia.botonVolver;
  btnVolver.addEventListener('click', () => {
    controlador?.volver?.();
  });

  filaAcciones.append(btnGuardarYJugar, btnGuardar, btnOtra, btnVolver);
  previa.append(filaAcciones);

  contenedor.append(previa);
  raiz.replaceChildren(contenedor);
}
