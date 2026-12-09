/**
 * 08_GENERAR/pantalla/campana_formulario_vista.js
 * Formulario de configuración de campaña (modo guiado o aleatorio) en Generar (A9b1).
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
 * Crea una sección con grupo de opciones de selección única (tipo botón con aria-pressed).
 * @param {Document} doc - Documento DOM.
 * @param {string} campo - Nombre del campo ('tema' | 'dificultad').
 * @param {string} tituloTexto - Título visible de la sección.
 * @param {Array} listaOpciones - Lista de opciones con { id, nombre, frase }.
 * @param {string} idSeleccionado - Identificador actualmente elegido.
 * @param {string} [errorTexto] - Mensaje de error asociado al campo, si lo hay.
 * @param {object} controlador - Controlador de generación.
 * @returns {Element} Elemento de sección construido.
 */
function crearGrupoOpciones(doc, campo, tituloTexto, listaOpciones, idSeleccionado, errorTexto, controlador) {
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

  for (const item of listaOpciones) {
    const btn = doc.createElement('button');
    btn.type = 'button';
    btn.setAttribute('data-generar', 'opcion');
    btn.setAttribute('data-campo', campo);
    btn.setAttribute('data-valor', item.id);

    const sel = item.id === idSeleccionado;
    btn.setAttribute('aria-pressed', sel ? 'true' : 'false');
    btn.classList.add('generar-opcion-btn');
    if (sel) {
      btn.classList.add('seleccionada');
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
  return sec;
}

/**
 * Dibuja el formulario de campaña según el modo activo (guiada o aleatoria).
 * @param {Element} raiz - Contenedor raíz donde se monta la vista.
 * @param {object} estado - Estado del controlador ({ fase: 'campana_formulario', modo, opciones, valores, errores }).
 * @param {object} controlador - Controlador de generación.
 * @param {object} [ctx] - Contexto de la aplicación.
 */
export function dibujarCampanaFormulario(raiz, estado, controlador, ctx) {
  const doc = raiz?.ownerDocument ?? globalThis.document;
  const modo = estado?.modo === 'aleatoria' ? 'aleatoria' : 'guiada';
  const opciones = estado?.opciones ?? {};
  const valores = estado?.valores ?? {};
  const errores = estado?.errores ?? {};

  const contenedor = doc.createElement('div');
  contenedor.setAttribute('data-generar', 'fase');
  contenedor.setAttribute('data-fase', 'campana_formulario');
  contenedor.setAttribute('data-valor', 'campana_formulario');
  contenedor.classList.add('generar-pantalla', 'generar-campana-formulario-contenedor');

  const form = doc.createElement('div');
  form.setAttribute('data-generar', 'campana-formulario');
  form.classList.add('generar-formulario', 'generar-campana-formulario');

  // Cabecera
  const cabecera = doc.createElement('header');
  cabecera.classList.add('generar-formulario-cabecera');

  const titulo = doc.createElement('h1');
  titulo.classList.add('generar-titulo-pantalla');
  titulo.textContent = modo === 'aleatoria' ? TX.campanaFormulario.tituloAleatoria : TX.campanaFormulario.tituloGuiada;

  const subtitulo = doc.createElement('p');
  subtitulo.classList.add('generar-subtitulo-pantalla');
  subtitulo.textContent = modo === 'aleatoria' ? TX.campanaFormulario.subtituloAleatoria : TX.campanaFormulario.subtituloGuiada;

  cabecera.append(titulo, subtitulo);
  form.append(cabecera);

  // 1. SECCIÓN MISIONES (común a guiada y aleatoria)
  const seccionMisiones = doc.createElement('section');
  seccionMisiones.classList.add('generar-seccion');

  const hMisiones = doc.createElement('h2');
  hMisiones.classList.add('generar-seccion-titulo');
  hMisiones.textContent = TX.campanaFormulario.seccionMisiones;
  seccionMisiones.append(hMisiones);

  if (errores?.misiones) {
    const errMisiones = doc.createElement('p');
    errMisiones.setAttribute('data-generar', 'error-campo');
    errMisiones.setAttribute('data-campo', 'misiones');
    errMisiones.classList.add('generar-error-campo');
    errMisiones.textContent = errores.misiones;
    seccionMisiones.append(errMisiones);
  }

  const grupoMisiones = doc.createElement('div');
  grupoMisiones.setAttribute('data-generar', 'campo');
  grupoMisiones.setAttribute('data-campo', 'misiones');
  grupoMisiones.classList.add('generar-grupo-opciones', 'generar-misiones-rejilla');

  const minMisiones = Number(opciones?.campana?.misiones?.min ?? 3);
  const maxMisiones = Number(opciones?.campana?.misiones?.max ?? 8);
  const misionesElegidas = Number(valores?.misiones ?? opciones?.campana?.misiones?.por_defecto ?? minMisiones);

  for (let n = minMisiones; n <= maxMisiones; n++) {
    const btnMision = doc.createElement('button');
    btnMision.type = 'button';
    btnMision.setAttribute('data-generar', 'opcion');
    btnMision.setAttribute('data-campo', 'misiones');
    btnMision.setAttribute('data-valor', String(n));

    const sel = n === misionesElegidas;
    btnMision.setAttribute('aria-pressed', sel ? 'true' : 'false');
    btnMision.classList.add('generar-opcion-btn', 'generar-mision-opcion-btn');
    if (sel) {
      btnMision.classList.add('seleccionada');
    }

    const txtMision = doc.createElement('strong');
    txtMision.classList.add('generar-opcion-nombre');
    txtMision.textContent = TX.campanaFormulario.etiquetaMisionN(n);
    btnMision.append(txtMision);

    btnMision.addEventListener('click', () => {
      controlador?.cambiar?.('misiones', n);
    });

    grupoMisiones.append(btnMision);
  }

  seccionMisiones.append(grupoMisiones);
  form.append(seccionMisiones);

  if (modo === 'guiada') {
    // 2. SECCIÓN HÉROES (solo guiada)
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
        const nuevoOrden = disponibles.map((d) => d.id).filter((id) => actuales.has(id));
        controlador?.cambiar?.('heroes', nuevoOrden);
      });

      rejillaHeroes.append(btnHeroe);
    }

    seccionHeroes.append(rejillaHeroes);
    form.append(seccionHeroes);

    // 3. SECCIÓN TEMA (solo guiada)
    form.append(
      crearGrupoOpciones(
        doc,
        'tema',
        TX.formulario.seccionTema,
        Array.isArray(opciones?.temas) ? opciones.temas : [],
        valores?.tema,
        errores?.tema,
        controlador
      )
    );

    // 4. SECCIÓN DIFICULTAD (solo guiada)
    form.append(
      crearGrupoOpciones(
        doc,
        'dificultad',
        TX.formulario.seccionDificultad,
        Array.isArray(opciones?.dificultades) ? opciones.dificultades : [],
        valores?.dificultad,
        errores?.dificultad,
        controlador
      )
    );

    // 5. SECCIÓN NOMBRE (solo guiada)
    const seccionNombre = doc.createElement('section');
    seccionNombre.classList.add('generar-seccion');

    const hNombre = doc.createElement('h2');
    hNombre.classList.add('generar-seccion-titulo');
    hNombre.textContent = TX.campanaFormulario.seccionNombre;

    const etiquetaNombre = doc.createElement('label');
    etiquetaNombre.classList.add('generar-etiqueta-semilla');
    etiquetaNombre.textContent = TX.campanaFormulario.etiquetaNombre;

    const inputNombre = doc.createElement('input');
    inputNombre.type = 'text';
    inputNombre.setAttribute('data-generar', 'campo');
    inputNombre.setAttribute('data-campo', 'nombre');
    inputNombre.classList.add('generar-input-semilla');
    inputNombre.placeholder = TX.campanaFormulario.placeholderNombre;
    inputNombre.value = valores?.nombre ?? '';

    inputNombre.addEventListener('input', (evento) => {
      controlador?.cambiar?.('nombre', evento.target.value);
    });

    seccionNombre.append(hNombre, etiquetaNombre, inputNombre);

    if (errores?.nombre) {
      const errNombre = doc.createElement('p');
      errNombre.setAttribute('data-generar', 'error-campo');
      errNombre.setAttribute('data-campo', 'nombre');
      errNombre.classList.add('generar-error-campo');
      errNombre.textContent = errores.nombre;
      seccionNombre.append(errNombre);
    }

    form.append(seccionNombre);
  } else {
    // Modo aleatorio: aviso explicativo de que el resto sale al azar
    const avisoAleatoria = doc.createElement('div');
    avisoAleatoria.classList.add('generar-aviso-bloque', 'generar-aviso-aleatoria');

    const textoAviso = doc.createElement('p');
    textoAviso.classList.add('generar-aviso-texto');
    textoAviso.textContent = TX.campanaFormulario.avisoAleatoria;

    avisoAleatoria.append(textoAviso);
    form.append(avisoAleatoria);
  }

  // SECCIÓN CÓDIGO (SEMILLA) (común a guiada y aleatoria)
  const seccionCodigo = doc.createElement('section');
  seccionCodigo.classList.add('generar-seccion', 'generar-seccion-semilla');

  const hCodigo = doc.createElement('h2');
  hCodigo.classList.add('generar-seccion-titulo');
  hCodigo.textContent = TX.campanaFormulario.seccionCodigo;

  const etiquetaSemilla = doc.createElement('label');
  etiquetaSemilla.classList.add('generar-etiqueta-semilla');
  etiquetaSemilla.textContent = TX.campanaFormulario.etiquetaSemilla;

  const inputSemilla = doc.createElement('input');
  inputSemilla.type = 'text';
  inputSemilla.setAttribute('data-generar', 'campo');
  inputSemilla.setAttribute('data-campo', 'semilla');
  inputSemilla.classList.add('generar-input-semilla');
  inputSemilla.placeholder = TX.campanaFormulario.placeholderSemilla;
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
  btnVolver.textContent = TX.campanaFormulario.botonVolver;
  btnVolver.addEventListener('click', () => {
    controlador?.volver?.();
  });

  const btnMontar = doc.createElement('button');
  btnMontar.type = 'button';
  btnMontar.setAttribute('data-generar', 'boton');
  btnMontar.setAttribute('data-accion', 'montar-campana');
  btnMontar.classList.add('generar-boton', 'generar-boton-principal');
  btnMontar.textContent = TX.campanaFormulario.botonGenerar;
  btnMontar.addEventListener('click', () => {
    controlador?.generar?.();
  });

  barraAcciones.append(btnVolver, btnMontar);
  form.append(barraAcciones);

  contenedor.append(form);
  raiz.replaceChildren(contenedor);
}
