/**
 * 08_GENERAR/pantalla/formulario_vista.js
 * Vista Formulario («Misión a mi gusto») y estado «generando» (A9a).
 * Módulo ES puro, sin dependencias externas.
 */

import { TX } from './textos.js';
import { chipsDeExpansiones, alternarExpansion, resumenSeleccion, avisoPocasPiezas } from '../logica/expansiones.js';

// Construye el bloque plegable de expansiones con sus chips, resumen y posibles avisos o errores.
function crearSeccionExpansiones(doc, opciones, valores, errores, controlador) {
  const details = doc.createElement('details');
  details.setAttribute('data-generar', 'expansiones');
  details.classList.add('generar-seccion', 'gen-expansiones');

  const hayError = Boolean(errores?.expansiones);
  if (hayError) {
    details.open = true;
    details.setAttribute('open', '');
  }

  const summary = doc.createElement('summary');
  summary.classList.add('gen-expansiones-summary');
  summary.textContent = TX.expansiones.titulo;
  details.append(summary);

  const contenido = doc.createElement('div');
  contenido.classList.add('gen-expansiones-contenido');

  if (hayError) {
    const errorElem = doc.createElement('p');
    errorElem.setAttribute('data-generar', 'error-campo');
    errorElem.setAttribute('data-campo', 'expansiones');
    errorElem.classList.add('generar-error-campo', 'gen-expansiones-error');
    errorElem.textContent = errores.expansiones;
    contenido.append(errorElem);
  }

  const ayuda = doc.createElement('p');
  ayuda.classList.add('gen-expansiones-ayuda');
  ayuda.textContent = TX.expansiones.ayuda;
  contenido.append(ayuda);

  const seleccion = Array.isArray(valores?.expansiones) ? valores.expansiones : [];
  const resumen = resumenSeleccion(opciones, seleccion);

  const pResumen = doc.createElement('p');
  pResumen.setAttribute('data-generar', 'expansiones-resumen');
  pResumen.classList.add('gen-expansiones-resumen');
  pResumen.textContent = TX.expansiones.resumen(resumen.cuantas, resumen.total);
  contenido.append(pResumen);

  const chips = chipsDeExpansiones(opciones, seleccion);
  const rejillaChips = doc.createElement('div');
  rejillaChips.classList.add('gen-expansiones-chips');

  for (const chip of chips) {
    const btn = doc.createElement('button');
    btn.type = 'button';
    btn.setAttribute('aria-pressed', chip.marcada ? 'true' : 'false');
    btn.setAttribute('data-generar-expansion', chip.id);
    btn.classList.add('gen-expansiones-chip');
    if (chip.marcada) {
      btn.classList.add('seleccionada');
    }
    btn.textContent = TX.expansiones.formatoChip(chip.nombre, chip.piezas);

    btn.addEventListener('click', () => {
      const nuevaSeleccion = alternarExpansion(seleccion, chip.id, opciones);
      controlador?.cambiar?.('expansiones', nuevaSeleccion);
    });

    rejillaChips.append(btn);
  }
  contenido.append(rejillaChips);

  const aviso = avisoPocasPiezas(opciones, seleccion);
  if (aviso?.catalogos && aviso.catalogos.length > 0) {
    const avisoBloque = doc.createElement('div');
    avisoBloque.setAttribute('data-generar', 'expansiones-aviso');
    avisoBloque.classList.add('gen-expansiones-aviso');

    const avisoTexto = doc.createElement('p');
    avisoTexto.classList.add('gen-expansiones-aviso-texto');
    avisoTexto.textContent = TX.expansiones.avisoPocasPiezas(aviso.catalogos);

    avisoBloque.append(avisoTexto);
    contenido.append(avisoBloque);
  }

  details.append(contenido);
  return details;
}

/**
 * Dibuja el formulario de configuración de misión a medida.
 * @param {Element} raiz - Contenedor raíz.
 * @param {object} estado - Estado actual del controlador ({ fase: 'formulario', modo, opciones, valores, errores }).
 * @param {object} controlador - Controlador de generación.
 * @param {object} [ctx] - Contexto de la aplicación.
 */
export function dibujarFormulario(raiz, estado, controlador, ctx) {
  const doc = raiz?.ownerDocument ?? globalThis.document;
  const opciones = estado?.opciones ?? {};
  const valores = estado?.valores ?? {};
  const errores = estado?.errores ?? {};

  const contenedor = doc.createElement('div');
  contenedor.setAttribute('data-generar', 'fase');
  contenedor.setAttribute('data-fase', 'formulario');
  contenedor.setAttribute('data-valor', 'formulario');
  contenedor.classList.add('generar-pantalla', 'generar-formulario-contenedor');

  const form = doc.createElement('div');
  form.setAttribute('data-generar', 'formulario');
  form.classList.add('generar-formulario');

  // Cabecera del formulario
  const cabecera = doc.createElement('header');
  cabecera.classList.add('generar-formulario-cabecera');

  const titulo = doc.createElement('h1');
  titulo.classList.add('generar-titulo-pantalla');
  titulo.textContent = TX.formulario.titulo;

  const subtitulo = doc.createElement('p');
  subtitulo.classList.add('generar-subtitulo-pantalla');
  subtitulo.textContent = TX.formulario.subtitulo;

  cabecera.append(titulo, subtitulo);
  form.append(cabecera);

  // 1. SECCIÓN HÉROES
  const seccionHeroes = doc.createElement('section');
  seccionHeroes.classList.add('generar-seccion');

  const hHeroes = doc.createElement('h2');
  hHeroes.classList.add('generar-seccion-titulo');
  hHeroes.textContent = TX.formulario.seccionHeroes;

  const nHeroesElegidos = Array.isArray(valores?.heroes) ? valores.heroes.length : 0;
  const heroesN = doc.createElement('p');
  heroesN.setAttribute('data-generar', 'campo');
  heroesN.setAttribute('data-campo', 'heroes-n');
  heroesN.classList.add('generar-heroes-n');
  heroesN.textContent = TX.formulario.heroesElegidos(nHeroesElegidos);

  seccionHeroes.append(hHeroes, heroesN);

  if (errores?.heroes) {
    const errHeroes = doc.createElement('p');
    errHeroes.setAttribute('data-generar', 'error-campo');
    errHeroes.setAttribute('data-campo', 'heroes');
    errHeroes.classList.add('generar-error-campo');
    errHeroes.textContent = errores.heroes;
    seccionHeroes.append(errHeroes);
  }

  const rejillaHeroes = doc.createElement('div');
  rejillaHeroes.classList.add('generar-heroes-rejilla');

  const disponibles = Array.isArray(opciones?.heroes?.disponibles) ? opciones.heroes.disponibles : [];
  const heroesSeleccionados = new Set(Array.isArray(valores?.heroes) ? valores.heroes : []);

  for (const h of disponibles) {
    const btnHeroe = doc.createElement('button');
    btnHeroe.type = 'button';
    btnHeroe.setAttribute('data-generar', 'campo');
    btnHeroe.setAttribute('data-campo', 'heroe');
    btnHeroe.setAttribute('data-id', h.id);

    const seleccionado = heroesSeleccionados.has(h.id);
    btnHeroe.setAttribute('aria-pressed', seleccionado ? 'true' : 'false');
    btnHeroe.classList.add('generar-ficha-heroe');
    if (seleccionado) {
      btnHeroe.classList.add('seleccionada');
    }

    const nombreHeroe = doc.createElement('strong');
    nombreHeroe.classList.add('generar-heroe-nombre');
    nombreHeroe.textContent = h.nombre || '';

    btnHeroe.append(nombreHeroe);

    if (h.clase) {
      const claseHeroe = doc.createElement('span');
      claseHeroe.classList.add('generar-heroe-clase');
      claseHeroe.textContent = h.clase;
      btnHeroe.append(claseHeroe);
    }

    btnHeroe.addEventListener('click', () => {
      const actuales = new Set(Array.isArray(valores?.heroes) ? valores.heroes : []);
      if (actuales.has(h.id)) {
        actuales.delete(h.id);
      } else {
        actuales.add(h.id);
      }
      // Orden exacto de disponibles del catálogo
      const nuevoOrden = disponibles.map((d) => d.id).filter((id) => actuales.has(id));
      controlador?.cambiar?.('heroes', nuevoOrden);
    });

    rejillaHeroes.append(btnHeroe);
  }

  seccionHeroes.append(rejillaHeroes);
  form.append(seccionHeroes);

  // Helper para grupos de opciones: tipo, tema, dificultad
  const crearGrupoOpciones = (campo, tituloTexto, listaOpciones, idSeleccionado, errorTexto) => {
    const sec = doc.createElement('section');
    sec.classList.add('generar-seccion');

    const h = doc.createElement('h2');
    h.classList.add('generar-seccion-titulo');
    h.textContent = tituloTexto;
    sec.append(h);

    if (errorTexto) {
      const err = doc.createElement('p');
      err.setAttribute('data-generar', 'error-campo');
      err.setAttribute('data-campo', campo);
      err.classList.add('generar-error-campo');
      err.textContent = errorTexto;
      sec.append(err);
    }

    const grupo = doc.createElement('div');
    grupo.setAttribute('data-generar', 'campo');
    grupo.setAttribute('data-campo', campo);
    grupo.classList.add('generar-grupo-opciones');

    let opcionElegida = null;

    for (const item of listaOpciones) {
      const btn = doc.createElement('button');
      btn.type = 'button';
      btn.setAttribute('data-generar', 'opcion');
      btn.setAttribute('data-campo', campo);
      btn.setAttribute('data-valor', item.id);

      const sel = (item.id === idSeleccionado);
      btn.setAttribute('aria-pressed', sel ? 'true' : 'false');
      btn.classList.add('generar-opcion-btn');
      if (sel) {
        btn.classList.add('seleccionada');
        opcionElegida = item;
      }

      const nombre = doc.createElement('strong');
      nombre.classList.add('generar-opcion-nombre');
      nombre.textContent = item.nombre || '';
      btn.append(nombre);

      if (item.frase) {
        const frase = doc.createElement('span');
        frase.classList.add('generar-opcion-frase');
        frase.textContent = item.frase;
        btn.append(frase);
      }

      btn.addEventListener('click', () => {
        controlador?.cambiar?.(campo, item.id);
      });

      grupo.append(btn);
    }

    sec.append(grupo);

    // Si es tipo, mostramos gancho data-generar="frase-tipo" con la frase del tipo seleccionado
    if (campo === 'tipo' && opcionElegida?.frase) {
      const fraseTipo = doc.createElement('p');
      fraseTipo.setAttribute('data-generar', 'frase-tipo');
      fraseTipo.classList.add('generar-frase-tipo');
      fraseTipo.textContent = opcionElegida.frase;
      sec.append(fraseTipo);
    }

    return sec;
  };

  // 2. SECCIÓN TIPO
  form.append(crearGrupoOpciones(
    'tipo',
    TX.formulario.seccionTipo,
    Array.isArray(opciones?.tipos) ? opciones.tipos : [],
    valores?.tipo,
    errores?.tipo,
  ));

  // 3. SECCIÓN TEMA
  form.append(crearGrupoOpciones(
    'tema',
    TX.formulario.seccionTema,
    Array.isArray(opciones?.temas) ? opciones.temas : [],
    valores?.tema,
    errores?.tema,
  ));

  // 4. SECCIÓN DIFICULTAD
  form.append(crearGrupoOpciones(
    'dificultad',
    TX.formulario.seccionDificultad,
    Array.isArray(opciones?.dificultades) ? opciones.dificultades : [],
    valores?.dificultad,
    errores?.dificultad,
  ));

  // 5. SECCIÓN CÓDIGO DE LA MISIÓN
  const seccionCodigo = doc.createElement('section');
  seccionCodigo.classList.add('generar-seccion', 'generar-seccion-semilla');

  const hCodigo = doc.createElement('h2');
  hCodigo.classList.add('generar-seccion-titulo');
  hCodigo.textContent = TX.formulario.seccionCodigo;

  const etiquetaSemilla = doc.createElement('label');
  etiquetaSemilla.classList.add('generar-etiqueta-semilla');
  etiquetaSemilla.textContent = TX.formulario.etiquetaSemilla;

  const inputSemilla = doc.createElement('input');
  inputSemilla.type = 'text';
  inputSemilla.setAttribute('data-generar', 'campo');
  inputSemilla.setAttribute('data-campo', 'semilla');
  inputSemilla.classList.add('generar-input-semilla');
  inputSemilla.value = valores?.semilla ?? '';

  inputSemilla.addEventListener('input', (evento) => {
    controlador?.cambiar?.('semilla', evento.target.value);
  });

  seccionCodigo.append(hCodigo, etiquetaSemilla, inputSemilla);

  if (errores?.semilla) {
    const errSemilla = doc.createElement('p');
    errSemilla.setAttribute('data-generar', 'error-campo');
    errSemilla.setAttribute('data-campo', 'semilla');
    errSemilla.classList.add('generar-error-campo');
    errSemilla.textContent = errores.semilla;
    seccionCodigo.append(errSemilla);
  }

  form.append(seccionCodigo);
  form.append(crearSeccionExpansiones(doc, opciones, valores, errores, controlador));

  // BOTONES DE ACCIÓN DEL FORMULARIO
  const barraAcciones = doc.createElement('div');
  barraAcciones.classList.add('generar-botones-fila', 'generar-formulario-acciones');

  const btnVolver = doc.createElement('button');
  btnVolver.type = 'button';
  btnVolver.setAttribute('data-generar', 'boton');
  btnVolver.setAttribute('data-accion', 'volver');
  btnVolver.classList.add('generar-boton', 'generar-boton-secundario');
  btnVolver.textContent = TX.formulario.botonVolver;
  btnVolver.addEventListener('click', () => {
    controlador?.volver?.();
  });

  const btnGenerar = doc.createElement('button');
  btnGenerar.type = 'button';
  btnGenerar.setAttribute('data-generar', 'boton');
  btnGenerar.setAttribute('data-accion', 'generar');
  btnGenerar.classList.add('generar-boton', 'generar-boton-principal');
  btnGenerar.textContent = TX.formulario.botonGenerar;
  btnGenerar.addEventListener('click', () => {
    controlador?.generar?.();
  });

  barraAcciones.append(btnVolver, btnGenerar);
  form.append(barraAcciones);

  contenedor.append(form);
  raiz.replaceChildren(contenedor);
}

/**
 * Dibuja la fase de generación en proceso («generando»).
 */
export function dibujarGenerando(raiz, estado, controlador, ctx) {
  const doc = raiz?.ownerDocument ?? globalThis.document;

  const contenedor = doc.createElement('div');
  contenedor.setAttribute('data-generar', 'fase');
  contenedor.setAttribute('data-fase', 'generando');
  contenedor.setAttribute('data-valor', 'generando');
  contenedor.classList.add('generar-pantalla', 'generar-generando-contenedor');

  const bloque = doc.createElement('div');
  bloque.setAttribute('data-generar', 'generando');
  bloque.setAttribute('aria-live', 'polite');
  bloque.classList.add('generar-aviso-generando');

  const texto = doc.createElement('p');
  texto.textContent = TX.generando.aviso;

  bloque.append(texto);
  contenedor.append(bloque);
  raiz.replaceChildren(contenedor);
}
