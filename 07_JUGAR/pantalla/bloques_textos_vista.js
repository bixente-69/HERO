/**
 * bloques_textos_vista.js — Dos bloques plegables con los textos de la misión (A9b2).
 * Sin dependencias externas, sin innerHTML, sin node:.
 * Pinta «Para los jugadores» y «Para el Zargon (secreto)».
 */

import { t } from './textos.js';

/**
 * Divide un texto en párrafos separados por líneas en blanco.
 * Ignora valores no cadena o vacíos.
 * @param {unknown} cadena
 * @returns {string[]}
 */
function dividirParrafos(cadena) {
  if (typeof cadena !== 'string') return [];
  const limpia = cadena.trim();
  if (!limpia) return [];
  return limpia
    .split(/\r?\n\s*\r?\n/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);
}

/**
 * Pinta párrafos como elementos <p> con textContent.
 * @param {object} doc - Documento DOM
 * @param {object} destino - Nodo contenedor
 * @param {string[]} parrafos - Lista de cadenas de texto
 * @param {string} [clase] - Clase CSS opcional
 */
function anexarParrafos(doc, destino, parrafos, clase = '') {
  for (const parrafo of parrafos) {
    const p = doc.createElement('p');
    if (clase) p.className = clase;
    p.textContent = parrafo;
    destino.append(p);
  }
}

/**
 * Construye el bloque plegable «Para los jugadores».
 * En fase fin muestra el cierre. En preparación u objetivo muestra el pergamino.
 * @param {object} doc
 * @param {object} texto
 * @param {string} fase
 * @returns {object|null}
 */
function crearBloqueJugadores(doc, texto, fase) {
  const esFin = fase === 'fin';
  const parrafosPergamino = !esFin ? dividirParrafos(texto.pergamino) : [];
  const parrafosCierre = esFin ? dividirParrafos(texto.cierre) : [];

  if (esFin && parrafosCierre.length === 0) return null;
  if (!esFin && parrafosPergamino.length === 0) return null;

  const det = doc.createElement('details');
  det.setAttribute('data-jugar', 'bloque-jugadores');
  det.className = 'bloque-jugadores';
  det.open = false;
  det.removeAttribute('open');

  const summary = doc.createElement('summary');
  summary.className = 'bloque-resumen';
  summary.textContent = t('bloque_para_jugadores', {}, 'Para los jugadores');
  det.append(summary);

  const cuerpo = doc.createElement('div');
  cuerpo.className = 'bloque-contenido-jugadores';

  if (esFin) {
    const contenedorCierre = doc.createElement('div');
    contenedorCierre.setAttribute('data-jugar', 'cierre');
    contenedorCierre.className = 'bloque-cierre';
    anexarParrafos(doc, contenedorCierre, parrafosCierre, 'bloque-parrafo');
    cuerpo.append(contenedorCierre);
  } else {
    const rotulo = doc.createElement('p');
    rotulo.setAttribute('data-jugar', 'rotulo-pergamino');
    rotulo.className = 'bloque-rotulo';
    rotulo.textContent = t('bloque_lee_en_voz_alta', {}, 'Lee en voz alta');
    cuerpo.append(rotulo);

    const contenedorPergamino = doc.createElement('div');
    contenedorPergamino.setAttribute('data-jugar', 'pergamino');
    contenedorPergamino.className = 'bloque-pergamino';
    anexarParrafos(doc, contenedorPergamino, parrafosPergamino, 'bloque-parrafo');
    cuerpo.append(contenedorPergamino);
  }

  det.append(cuerpo);
  return det;
}

/**
 * Obtiene las notas por letra válidas en orden alfabético.
 * @param {unknown} notasObj
 * @returns {Array<{letra: string, parrafos: string[]}>}
 */
function obtenerNotasValidas(notasObj) {
  if (!notasObj || typeof notasObj !== 'object' || Array.isArray(notasObj)) {
    return [];
  }
  const letras = Object.keys(notasObj).sort((a, b) => a.localeCompare(b, 'es', { numeric: true }));
  const resultado = [];
  for (const letra of letras) {
    const parrafos = dividirParrafos(notasObj[letra]);
    if (parrafos.length > 0) {
      resultado.push({ letra, parrafos });
    }
  }
  return resultado;
}

/**
 * Construye el bloque plegable «Para el Zargon (secreto)».
 * Solo se crea si hay reglas especiales o notas y no estamos en fase fin.
 * @param {object} doc
 * @param {object} texto
 * @param {string} fase
 * @returns {object|null}
 */
function crearBloqueZargon(doc, texto, fase) {
  if (fase === 'fin') return null;

  const parrafosReglas = dividirParrafos(texto.reglas_especiales);
  const notasValidas = obtenerNotasValidas(texto.notas);

  if (parrafosReglas.length === 0 && notasValidas.length === 0) {
    return null;
  }

  const det = doc.createElement('details');
  det.setAttribute('data-jugar', 'bloque-zargon');
  det.className = 'bloque-zargon';
  det.open = false;
  det.removeAttribute('open');

  const summary = doc.createElement('summary');
  summary.className = 'bloque-resumen';
  summary.textContent = t('bloque_para_zargon', {}, 'Para el Zargon (secreto)');
  det.append(summary);

  const cuerpo = doc.createElement('div');
  cuerpo.className = 'bloque-contenido-zargon';

  const aviso = doc.createElement('p');
  aviso.setAttribute('data-jugar', 'aviso-zargon');
  aviso.className = 'bloque-aviso-zargon';
  aviso.textContent = t('bloque_aviso_zargon', {}, 'No lo abras delante de los jugadores');
  cuerpo.append(aviso);

  if (parrafosReglas.length > 0) {
    const contReglas = doc.createElement('div');
    contReglas.setAttribute('data-jugar', 'reglas-especiales');
    contReglas.className = 'bloque-reglas-especiales';

    const rotuloReglas = doc.createElement('strong');
    rotuloReglas.setAttribute('data-jugar', 'rotulo-reglas');
    rotuloReglas.className = 'bloque-subtitulo';
    rotuloReglas.textContent = t('bloque_reglas_especiales', {}, 'Reglas especiales');
    contReglas.append(rotuloReglas);

    anexarParrafos(doc, contReglas, parrafosReglas, 'bloque-parrafo');
    cuerpo.append(contReglas);
  }

  if (notasValidas.length > 0) {
    const contNotas = doc.createElement('div');
    contNotas.setAttribute('data-jugar', 'notas');
    contNotas.className = 'bloque-notas';

    for (const nota of notasValidas) {
      const nodoNota = doc.createElement('div');
      nodoNota.setAttribute('data-jugar', 'nota');
      nodoNota.setAttribute('data-letra', nota.letra);
      nodoNota.className = 'bloque-nota';

      const rotuloLetra = doc.createElement('strong');
      rotuloLetra.setAttribute('data-jugar', 'letra-nota');
      rotuloLetra.className = 'bloque-nota-letra';
      rotuloLetra.textContent = nota.letra;
      nodoNota.append(rotuloLetra);

      anexarParrafos(doc, nodoNota, nota.parrafos, 'bloque-parrafo');
      contNotas.append(nodoNota);
    }
    cuerpo.append(contNotas);
  }

  det.append(cuerpo);
  return det;
}

/**
 * Dibuja los bloques de texto de la misión.
 * Devuelve el elemento contenedor con los detalles cerrados, o null si no hay nada que enseñar.
 * Admite tanto (texto, { fase, doc }) como (doc, texto, { fase }).
 *
 * @param {unknown} arg1 - texto o doc
 * @param {object} [arg2] - opciones o texto
 * @param {object} [arg3] - opciones si el primer argumento fue doc
 * @returns {object|null}
 */
export function dibujarBloquesTextos(arg1, arg2 = {}, arg3 = {}) {
  let doc;
  let texto;
  let opciones;

  if (arg1 && typeof arg1.createElement === 'function') {
    doc = arg1;
    texto = arg2;
    opciones = arg3 ?? {};
  } else {
    texto = arg1;
    opciones = arg2 ?? {};
    doc = opciones.doc || (typeof document !== 'undefined' ? document : globalThis.document);
  }

  if (!doc || typeof doc.createElement !== 'function') {
    return null;
  }

  if (!texto || typeof texto !== 'object') {
    return null;
  }

  const fase = typeof opciones.fase === 'string' ? opciones.fase : '';

  const bloqueJugadores = crearBloqueJugadores(doc, texto, fase);
  const bloqueZargon = crearBloqueZargon(doc, texto, fase);

  if (!bloqueJugadores && !bloqueZargon) {
    return null;
  }

  const contenedor = doc.createElement('div');
  contenedor.setAttribute('data-jugar', 'bloques-textos');
  contenedor.className = 'bloques-textos';

  if (bloqueJugadores) {
    contenedor.append(bloqueJugadores);
  }
  if (bloqueZargon) {
    contenedor.append(bloqueZargon);
  }

  return contenedor;
}
