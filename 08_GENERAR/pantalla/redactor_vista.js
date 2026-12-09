/**
 * 08_GENERAR/pantalla/redactor_vista.js
 * Pantalla del redactor de textos de campaña y misiones (A9b2).
 * Módulo ES puro, sin dependencias externas.
 */

import { TX } from './textos.js';

/**
 * Convierte la ruta técnica de un cambio en una etiqueta llana (la ruta original queda en data-ruta).
 * @param {string} ruta - p. ej. «mision_01.notas.A», «campana.relato», «campana.localizaciones.2».
 * @returns {string}
 */
function etiquetaRuta(ruta) {
  const r = String(ruta ?? '');
  const mision = /^mision_0*(\d+)\.(.+)$/.exec(r);
  const campana = /^campana\.(?:texto\.)?(.+)$/.exec(r);
  const [pieza, resto] = mision ? [TX.redactor.rutaMision(mision[1]), mision[2]] : campana ? [TX.redactor.rutaCampana, campana[1]] : [null, r];
  if (!pieza) return r;
  const nota = /^notas\.(.+)$/.exec(resto);
  const lugar = /^localizaciones\.(\d+)/.exec(resto);
  const pnj = /^pnj\.(.+)$/.exec(resto);
  const campo = nota ? TX.redactor.rutaNota(nota[1]) : lugar ? TX.redactor.rutaLugar(lugar[1])
    : pnj ? TX.redactor.rutaPersonaje(pnj[1]) : (TX.redactor.rutaCampos[resto] ?? resto);
  return `${pieza} · ${campo}`;
}

/**
 * Determina si una ruta de cambio corresponde a notas por letra del Zargon.
 * @param {object} cambio - Objeto de cambio ({ ruta, estado, antes, despues, secreto }).
 * @returns {boolean}
 */
function esNotaSecreta(cambio) {
  if (cambio?.secreto) return true;
  const ruta = String(cambio?.ruta ?? '');
  return ruta.includes('.notas.') || ruta.includes('notas.') || /\bnotas\.[A-Z0-9]/i.test(ruta);
}

/**
 * Copia el texto de la petición al portapapeles con respaldo seguro sin cuelgues.
 * @param {Element} textarea - Elemento textarea con la petición.
 * @param {Element} aviso - Elemento de aviso para mostrar el resultado al usuario.
 */
function ejecutarCopiadoSeguro(textarea, aviso) {
  const texto = textarea?.value ?? '';

  const fallbackSeleccion = () => {
    try {
      if (typeof textarea?.select === 'function') {
        textarea.select();
      } else if (typeof textarea?.focus === 'function') {
        textarea.focus();
      }
    } catch (_) {}
    if (aviso) {
      aviso.textContent = TX.redactor.copiadoManual;
    }
  };

  const portapapeles = globalThis?.navigator?.clipboard;
  if (portapapeles && typeof portapapeles.writeText === 'function') {
    try {
      const res = portapapeles.writeText(texto);
      if (res && typeof res.then === 'function') {
        res
          .then(() => {
            if (aviso) {
              aviso.textContent = TX.redactor.copiadoExito;
            }
          })
          .catch(() => {
            fallbackSeleccion();
          });
      } else {
        if (aviso) {
          aviso.textContent = TX.redactor.copiadoExito;
        }
      }
    } catch (_) {
      fallbackSeleccion();
    }
  } else {
    fallbackSeleccion();
  }
}

/**
 * Dibuja la fase de carga del redactor.
 * @param {Element} raiz - Contenedor raíz donde se monta la vista.
 * @param {object} estado - Estado ({ fase: 'redactar_cargando', id }).
 */
export function dibujarRedactorCargando(raiz, estado) {
  const doc = raiz?.ownerDocument ?? globalThis.document;

  const contenedor = doc.createElement('div');
  contenedor.setAttribute('data-generar', 'fase');
  contenedor.setAttribute('data-fase', 'redactar_cargando');
  contenedor.setAttribute('data-valor', 'redactar_cargando');
  contenedor.classList.add('generar-pantalla', 'generar-cargando-contenedor');

  const mensaje = doc.createElement('p');
  mensaje.setAttribute('data-generar', 'cargando');
  mensaje.classList.add('generar-cargando');
  mensaje.textContent = TX.redactor.cargando;

  contenedor.append(mensaje);
  raiz.replaceChildren(contenedor);
}

/**
 * Construye el bloque del selector de partes (campaña y misiones).
 * @param {Document} doc - Documento DOM.
 * @param {object} estado - Estado actual del redactor.
 * @param {object} controlador - Controlador de generación.
 * @param {boolean} bloqueado - Si los controles deben estar deshabilitados.
 * @returns {Element}
 */
function construirSelectorPiezas(doc, estado, controlador, bloqueado) {
  const sec = doc.createElement('section');
  sec.classList.add('generar-seccion', 'generar-redactor-seccion-piezas');

  const tituloSec = doc.createElement('h2');
  tituloSec.classList.add('generar-seccion-titulo');
  tituloSec.textContent = TX.redactor.seccionPiezas;
  sec.append(tituloSec);

  const contenedorPiezas = doc.createElement('div');
  contenedorPiezas.setAttribute('data-generar', 'selector-pieza');
  contenedorPiezas.classList.add('generar-selector-piezas');

  const listaPiezas = Array.isArray(estado?.piezas) ? estado.piezas : [];
  const piezaActiva = String(estado?.pieza ?? '');

  for (const p of listaPiezas) {
    const btn = doc.createElement('button');
    btn.type = 'button';
    btn.setAttribute('data-generar', 'pieza');
    btn.setAttribute('data-pieza', String(p.pieza));
    btn.setAttribute('data-estado', String(p.estado ?? 'pendiente'));

    const esActiva = String(p.pieza) === piezaActiva;
    btn.setAttribute('aria-pressed', esActiva ? 'true' : 'false');
    btn.classList.add('generar-pieza-btn');
    if (esActiva) {
      btn.classList.add('seleccionada');
    }

    const estadoEtiqueta = TX.redactor.estadosPieza[p.estado] || p.estado || '';
    if (p.etiqueta) {
      btn.textContent = `${p.etiqueta} (${estadoEtiqueta})`;
    } else if (p.pieza === 'campana') {
      btn.textContent = TX.redactor.formatoPiezaCampana(estadoEtiqueta);
    } else {
      btn.textContent = TX.redactor.formatoPiezaMision(p.pieza, estadoEtiqueta);
    }

    if (bloqueado) {
      btn.disabled = true;
      btn.setAttribute('aria-disabled', 'true');
    }

    btn.addEventListener('click', () => {
      if (!btn.disabled && !estado?.trabajando) {
        controlador?.elegirPieza?.(p.pieza);
      }
    });

    contenedorPiezas.append(btn);
  }

  sec.append(contenedorPiezas);
  return sec;
}

/**
 * Construye el bloque de petición y botón de copiado.
 * @param {Document} doc - Documento DOM.
 * @param {object} estado - Estado actual del redactor.
 * @param {object} controlador - Controlador de generación.
 * @param {boolean} bloqueado - Si los controles deben estar deshabilitados.
 * @returns {Element}
 */
function construirBloquePeticion(doc, estado, controlador, bloqueado) {
  const sec = doc.createElement('section');
  sec.classList.add('generar-seccion', 'generar-redactor-seccion-peticion');

  const titulo = doc.createElement('h2');
  titulo.classList.add('generar-seccion-titulo');
  titulo.textContent = TX.redactor.seccionPeticion;

  const ayuda = doc.createElement('p');
  ayuda.classList.add('generar-seccion-ayuda');
  ayuda.textContent = TX.redactor.ayudaPeticion;

  const txtPeticion = doc.createElement('textarea');
  txtPeticion.setAttribute('data-generar', 'peticion');
  txtPeticion.setAttribute('readonly', '');
  txtPeticion.readOnly = true;
  txtPeticion.classList.add('generar-textarea', 'generar-textarea-peticion');
  txtPeticion.value = estado?.peticion ?? '';

  if (bloqueado) {
    txtPeticion.disabled = true;
    txtPeticion.setAttribute('aria-disabled', 'true');
  }

  const avisoCopiado = doc.createElement('div');
  avisoCopiado.setAttribute('data-generar', 'aviso-copiado');
  avisoCopiado.setAttribute('aria-live', 'polite');
  avisoCopiado.classList.add('generar-aviso-copiado');

  const filaBtn = doc.createElement('div');
  filaBtn.classList.add('generar-botones-fila');

  const btnCopiar = doc.createElement('button');
  btnCopiar.type = 'button';
  btnCopiar.setAttribute('data-generar', 'boton');
  btnCopiar.setAttribute('data-accion', 'copiar-peticion');
  btnCopiar.classList.add('generar-boton', 'generar-boton-secundario');
  btnCopiar.textContent = TX.redactor.botonCopiarPeticion;

  if (bloqueado) {
    btnCopiar.disabled = true;
    btnCopiar.setAttribute('aria-disabled', 'true');
  }

  btnCopiar.addEventListener('click', () => {
    if (!btnCopiar.disabled && !estado?.trabajando) {
      ejecutarCopiadoSeguro(txtPeticion, avisoCopiado);
      controlador?.copiarPeticion?.();
    }
  });

  filaBtn.append(btnCopiar);
  sec.append(titulo, ayuda, txtPeticion, avisoCopiado, filaBtn);
  return sec;
}

/**
 * Construye el bloque para pegar el texto devuelto y accionar la revisión.
 * @param {Document} doc - Documento DOM.
 * @param {object} estado - Estado actual del redactor.
 * @param {object} controlador - Controlador de generación.
 * @param {boolean} bloqueado - Si los controles deben estar deshabilitados.
 * @returns {Element}
 */
function construirBloquePegado(doc, estado, controlador, bloqueado) {
  const sec = doc.createElement('section');
  sec.classList.add('generar-seccion', 'generar-redactor-seccion-pegado');

  const titulo = doc.createElement('h2');
  titulo.classList.add('generar-seccion-titulo');
  titulo.textContent = TX.redactor.seccionPegado;

  const ayuda = doc.createElement('p');
  ayuda.classList.add('generar-seccion-ayuda');
  ayuda.textContent = TX.redactor.ayudaPegado;

  const txtPegado = doc.createElement('textarea');
  txtPegado.setAttribute('data-generar', 'pegado');
  txtPegado.classList.add('generar-textarea', 'generar-textarea-pegado');
  txtPegado.placeholder = TX.redactor.placeholderPegado;
  txtPegado.value = estado?.pegado ?? '';

  if (bloqueado) {
    txtPegado.disabled = true;
    txtPegado.setAttribute('aria-disabled', 'true');
  }

  txtPegado.addEventListener('input', (evento) => {
    controlador?.pegar?.(evento?.target?.value ?? '');
  });

  const filaBtn = doc.createElement('div');
  filaBtn.classList.add('generar-botones-fila');

  const btnRevisar = doc.createElement('button');
  btnRevisar.type = 'button';
  btnRevisar.setAttribute('data-generar', 'boton');
  btnRevisar.setAttribute('data-accion', 'revisar');
  btnRevisar.classList.add('generar-boton', 'generar-boton-secundario');
  btnRevisar.textContent = TX.redactor.botonRevisar;

  if (bloqueado) {
    btnRevisar.disabled = true;
    btnRevisar.setAttribute('aria-disabled', 'true');
  }

  btnRevisar.addEventListener('click', () => {
    if (!btnRevisar.disabled && !estado?.trabajando) {
      controlador?.revisar?.();
    }
  });

  filaBtn.append(btnRevisar);
  sec.append(titulo, ayuda, txtPegado, filaBtn);
  return sec;
}

/**
 * Construye el bloque de visualización de la revisión (problemas, avisos y cambios).
 * @param {Document} doc - Documento DOM.
 * @param {object} revision - Resultado de la revisión.
 * @returns {Element}
 */
function construirBloqueRevision(doc, revision) {
  const sec = doc.createElement('section');
  sec.setAttribute('data-generar', 'revision');
  sec.classList.add('generar-seccion', 'generar-revision');

  const titulo = doc.createElement('h2');
  titulo.classList.add('generar-seccion-titulo');
  titulo.textContent = TX.redactor.seccionRevision;
  sec.append(titulo);

  const resumenEstado = doc.createElement('p');
  resumenEstado.setAttribute('data-generar', 'estado-revision');
  resumenEstado.classList.add('generar-revision-resumen');
  resumenEstado.textContent = revision.ok ? TX.redactor.revisionCorrecta : TX.redactor.revisionConProblemas;
  sec.append(resumenEstado);

  // 1. Problemas en lista llana
  const problemas = Array.isArray(revision.problemas) ? revision.problemas : [];
  if (problemas.length > 0) {
    const bloqueProb = doc.createElement('div');
    bloqueProb.setAttribute('data-generar', 'problemas');
    bloqueProb.classList.add('generar-problemas');

    const hProb = doc.createElement('h3');
    hProb.classList.add('generar-subtitulo-bloque');
    hProb.textContent = TX.redactor.tituloProblemas(problemas.length);
    bloqueProb.append(hProb);

    const ulProb = doc.createElement('ul');
    ulProb.setAttribute('data-generar', 'lista-problemas');
    ulProb.classList.add('generar-problemas-lista');

    for (const prob of problemas) {
      const li = doc.createElement('li');
      li.setAttribute('data-generar', 'problema');
      li.textContent = typeof prob === 'string' ? prob : (prob?.mensaje ?? String(prob));
      ulProb.append(li);
    }

    bloqueProb.append(ulProb);
    sec.append(bloqueProb);
  }

  // 2. Avisos en un <details> cerrado
  const avisos = Array.isArray(revision.avisos) ? revision.avisos : [];
  if (avisos.length > 0) {
    const details = doc.createElement('details');
    details.setAttribute('data-generar', 'avisos');
    details.classList.add('generar-avisos-details');

    const summary = doc.createElement('summary');
    summary.classList.add('generar-avisos-summary');
    summary.textContent = TX.redactor.tituloAvisos(avisos.length);
    details.append(summary);

    const ulAvisos = doc.createElement('ul');
    ulAvisos.setAttribute('data-generar', 'lista-avisos');
    ulAvisos.classList.add('generar-avisos-lista');

    for (const aviso of avisos) {
      const li = doc.createElement('li');
      li.textContent = typeof aviso === 'string' ? aviso : (aviso?.mensaje ?? String(aviso));
      ulAvisos.append(li);
    }

    details.append(ulAvisos);
    sec.append(details);
  }

  // 3. Cambios con antes/después, etiqueta nuevo/cambia y Secreto del Zargon
  const cambios = Array.isArray(revision.cambios) ? revision.cambios : [];
  if (cambios.length > 0) {
    const bloqueCambios = doc.createElement('div');
    bloqueCambios.setAttribute('data-generar', 'cambios');
    bloqueCambios.classList.add('generar-cambios');

    const hCambios = doc.createElement('h3');
    hCambios.classList.add('generar-subtitulo-bloque');
    hCambios.textContent = TX.redactor.tituloCambios(cambios.length);
    bloqueCambios.append(hCambios);

    const listaCambios = doc.createElement('div');
    listaCambios.classList.add('generar-cambios-lista');

    for (const c of cambios) {
      const art = doc.createElement('article');
      art.setAttribute('data-generar', 'cambio');
      art.classList.add('generar-cambio-tarjeta');

      const cabecera = doc.createElement('div');
      cabecera.classList.add('generar-cambio-cabecera');

      const spanRuta = doc.createElement('strong');
      spanRuta.setAttribute('data-generar', 'cambio-ruta');
      spanRuta.classList.add('generar-cambio-ruta');
      spanRuta.textContent = etiquetaRuta(c?.ruta);
      spanRuta.setAttribute('data-ruta', String(c?.ruta ?? ''));
      cabecera.append(spanRuta);

      const spanEstado = doc.createElement('span');
      spanEstado.setAttribute('data-generar', 'cambio-estado');
      spanEstado.classList.add('generar-cambio-estado-tag');
      const esNuevo = c?.estado === 'nuevo';
      spanEstado.textContent = esNuevo ? TX.redactor.cambioNuevo : TX.redactor.cambioModificado;
      cabecera.append(spanEstado);

      if (esNotaSecreta(c)) {
        const badgeSecreto = doc.createElement('span');
        badgeSecreto.setAttribute('data-generar', 'secreto-zargon');
        badgeSecreto.classList.add('generar-secreto-zargon');
        badgeSecreto.textContent = TX.redactor.secretoZargon;
        cabecera.append(badgeSecreto);
      }

      art.append(cabecera);

      const cuerpo = doc.createElement('div');
      cuerpo.classList.add('generar-cambio-cuerpo');

      const bloqueAntes = doc.createElement('div');
      bloqueAntes.classList.add('generar-cambio-bloque');

      const etqAntes = doc.createElement('span');
      etqAntes.classList.add('generar-cambio-etiqueta');
      etqAntes.textContent = TX.redactor.textoAnterior;

      const valAntes = doc.createElement('p');
      valAntes.setAttribute('data-generar', 'cambio-antes');
      valAntes.classList.add('generar-cambio-valor');
      valAntes.textContent = c?.antes !== null && c?.antes !== undefined ? c.antes : TX.redactor.sinTextoAnterior;

      bloqueAntes.append(etqAntes, valAntes);

      const bloqueDespues = doc.createElement('div');
      bloqueDespues.classList.add('generar-cambio-bloque');

      const etqDespues = doc.createElement('span');
      etqDespues.classList.add('generar-cambio-etiqueta');
      etqDespues.textContent = TX.redactor.textoNuevo;

      const valDespues = doc.createElement('p');
      valDespues.setAttribute('data-generar', 'cambio-despues');
      valDespues.classList.add('generar-cambio-valor');
      valDespues.textContent = c?.despues ?? '';

      bloqueDespues.append(etqDespues, valDespues);

      cuerpo.append(bloqueAntes, bloqueDespues);
      art.append(cuerpo);
      listaCambios.append(art);
    }

    bloqueCambios.append(listaCambios);
    sec.append(bloqueCambios);
  }

  // 4. Campos iguales sin modificación
  if (revision.iguales && Number(revision.iguales) > 0) {
    const pIguales = doc.createElement('p');
    pIguales.setAttribute('data-generar', 'campos-iguales');
    pIguales.classList.add('generar-campos-iguales');
    pIguales.textContent = TX.redactor.camposIguales(Number(revision.iguales));
    sec.append(pIguales);
  }

  return sec;
}

/**
 * Obtiene el texto informativo correspondiente al estado de trabajo actual.
 * @param {string} modoTrabajando - Valor de estado.trabajando.
 * @returns {string}
 */
function obtenerTextoTrabajando(modoTrabajando) {
  if (modoTrabajando === 'revisando') return TX.redactor.trabajandoRevisando;
  if (modoTrabajando === 'aplicando') return TX.redactor.trabajandoAplicando;
  if (modoTrabajando === 'deshaciendo') return TX.redactor.trabajandoDeshaciendo;
  return TX.redactor.trabajandoRevisando;
}

/**
 * Construye la barra inferior de botones de acción (aplicar, deshacer, volver).
 * @param {Document} doc - Documento DOM.
 * @param {object} estado - Estado actual del redactor.
 * @param {object} controlador - Controlador de generación.
 * @param {boolean} bloqueado - Si todo está deshabilitado por proceso en curso.
 * @returns {Element}
 */
function construirBotonesAccion(doc, estado, controlador, bloqueado) {
  const fila = doc.createElement('div');
  fila.classList.add('generar-botones-fila', 'generar-redactor-acciones');

  // Botón Aplicar: habilitado solo con revision.ok y sin estar trabajando
  const btnAplicar = doc.createElement('button');
  btnAplicar.type = 'button';
  btnAplicar.setAttribute('data-generar', 'boton');
  btnAplicar.setAttribute('data-accion', 'aplicar');
  btnAplicar.classList.add('generar-boton', 'generar-boton-principal');
  btnAplicar.textContent = TX.redactor.botonAplicar;

  const aplicarHabilitado = Boolean(estado?.revision?.ok) && !bloqueado;
  btnAplicar.disabled = !aplicarHabilitado;
  if (!aplicarHabilitado) {
    btnAplicar.setAttribute('aria-disabled', 'true');
  }

  btnAplicar.addEventListener('click', () => {
    if (!btnAplicar.disabled && !estado?.trabajando) {
      controlador?.aplicar?.();
    }
  });

  // Botón Deshacer: habilitado solo con hay_anterior y sin estar trabajando
  const btnDeshacer = doc.createElement('button');
  btnDeshacer.type = 'button';
  btnDeshacer.setAttribute('data-generar', 'boton');
  btnDeshacer.setAttribute('data-accion', 'deshacer');
  btnDeshacer.classList.add('generar-boton', 'generar-boton-secundario');
  btnDeshacer.textContent = TX.redactor.botonDeshacer;

  const deshacerHabilitado = Boolean(estado?.hay_anterior) && !bloqueado;
  btnDeshacer.disabled = !deshacerHabilitado;
  if (!deshacerHabilitado) {
    btnDeshacer.setAttribute('aria-disabled', 'true');
  }

  btnDeshacer.addEventListener('click', () => {
    if (!btnDeshacer.disabled && !estado?.trabajando) {
      controlador?.deshacer?.();
    }
  });

  // Botón Volver
  const btnVolver = doc.createElement('button');
  btnVolver.type = 'button';
  btnVolver.setAttribute('data-generar', 'boton');
  btnVolver.setAttribute('data-accion', 'volver');
  btnVolver.classList.add('generar-boton', 'generar-boton-texto');
  btnVolver.textContent = TX.redactor.botonVolver;

  if (bloqueado) {
    btnVolver.disabled = true;
    btnVolver.setAttribute('aria-disabled', 'true');
  }

  btnVolver.addEventListener('click', () => {
    if (!btnVolver.disabled && !estado?.trabajando) {
      controlador?.volver?.();
    }
  });

  fila.append(btnAplicar, btnDeshacer, btnVolver);
  return fila;
}

/**
 * Dibuja la pantalla principal del redactor de textos.
 * @param {Element} raiz - Contenedor raíz donde se monta la vista.
 * @param {object} estado - Estado del controlador del redactor.
 * @param {object} controlador - Instancia del controlador de generación.
 * @param {object} [ctx] - Contexto de la aplicación.
 */
export function dibujarRedactor(raiz, estado, controlador, ctx) {
  const doc = raiz?.ownerDocument ?? globalThis.document;
  const bloqueado = Boolean(estado?.trabajando);

  const contenedor = doc.createElement('div');
  contenedor.setAttribute('data-generar', 'fase');
  contenedor.setAttribute('data-fase', 'redactar');
  contenedor.setAttribute('data-valor', 'redactar');
  contenedor.classList.add('generar-pantalla', 'generar-redactor-contenedor');

  const redactorBloque = doc.createElement('div');
  redactorBloque.setAttribute('data-generar', 'redactor');
  redactorBloque.classList.add('generar-redactor');

  // Cabecera
  const cabecera = doc.createElement('header');
  cabecera.classList.add('generar-cabecera');

  const titulo = doc.createElement('h1');
  titulo.setAttribute('data-generar', 'titulo');
  titulo.classList.add('generar-titulo-pantalla');
  titulo.textContent = estado?.informe?.titulo || TX.redactor.titulo;

  const subtitulo = doc.createElement('p');
  subtitulo.classList.add('generar-subtitulo-pantalla');
  subtitulo.textContent = TX.redactor.subtitulo;

  cabecera.append(titulo, subtitulo);
  redactorBloque.append(cabecera);

  // Mensaje en curso si está trabajando
  if (bloqueado) {
    const bloqueTrabajando = doc.createElement('div');
    bloqueTrabajando.setAttribute('data-generar', 'trabajando');
    bloqueTrabajando.setAttribute('aria-live', 'polite');
    bloqueTrabajando.classList.add('generar-aviso-trabajando');

    const pTrabajando = doc.createElement('p');
    pTrabajando.textContent = obtenerTextoTrabajando(estado.trabajando);

    bloqueTrabajando.append(pTrabajando);
    redactorBloque.append(bloqueTrabajando);
  }

  // Notificación de hecho reciente (aplicado o deshecho)
  if (estado?.hecho) {
    const bloqueHecho = doc.createElement('div');
    bloqueHecho.setAttribute('data-generar', 'hecho');
    bloqueHecho.setAttribute('aria-live', 'polite');
    bloqueHecho.classList.add('generar-aviso-guardado');

    const pHecho = doc.createElement('p');
    if (estado.hecho.aplicado) {
      pHecho.textContent = TX.redactor.hechoAplicado(Number(estado.hecho.cambios ?? 0));
    } else if (estado.hecho.deshecho) {
      pHecho.textContent = TX.redactor.hechoDeshecho;
    }

    bloqueHecho.append(pHecho);
    redactorBloque.append(bloqueHecho);
  }

  // 1. Selector de pieza activa
  redactorBloque.append(construirSelectorPiezas(doc, estado, controlador, bloqueado));

  // 2. Bloque Petición para copiar
  redactorBloque.append(construirBloquePeticion(doc, estado, controlador, bloqueado));

  // 3. Bloque Pegado para revisar
  redactorBloque.append(construirBloquePegado(doc, estado, controlador, bloqueado));

  // 4. Bloque Revisión si existe
  if (estado?.revision) {
    redactorBloque.append(construirBloqueRevision(doc, estado.revision));
  }

  // 5. Botones inferiores
  redactorBloque.append(construirBotonesAccion(doc, estado, controlador, bloqueado));

  contenedor.append(redactorBloque);
  raiz.replaceChildren(contenedor);
}
