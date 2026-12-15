// 06_PERSONAJES · selector_vista.js
// Vistas puras para el selector de personajes y el panel de creación.
// Subconjunto de DOM de PANTALLA.md: createElement, createTextNode, append,
// replaceChildren, textContent, setAttribute/getAttribute/removeAttribute,
// className, classList, hidden, dataset, addEventListener, type, click.

import { dibujarPanelCreacion } from './creacion_vista.js';
import { SIN_NOMBRE } from './textos.js';

export function calcularIniciales(nombre = '') {
  if (!nombre) return '';
  const palabras = String(nombre).trim().split(/\s+/).filter(Boolean);
  if (palabras.length === 0) return '';
  if (palabras.length === 1) {
    return palabras[0].slice(0, 2).toUpperCase();
  }
  return (palabras[0].charAt(0) + palabras[1].charAt(0)).toUpperCase();
}

export function limpiarJerga(texto = '') {
  if (!texto) return '';
  let str = String(texto);
  str = str.replace(/\b(?:carta(?:_impresa)?_?2024|documento(?:_deshero)?_?2026|deshero_?2026|stats_vigentes)\b/gi, '');
  str = str.replace(/\b(?:carta\s+2024|documento\s+2026|deshero\s+2026)\b/gi, '');
  str = str.replace(/\s*\((?:descent|heroquest|carta\s*2024|documento\s*2026)\)\s*/gi, ' ');
  str = str.replace(/\s+/g, ' ').replace(/\s+·\s*$/, '').replace(/^\s*·\s+/, '').trim();
  return str;
}

export function limpiarNombrePersonaje(nombre = '') {
  if (!nombre) return '';
  let n = limpiarJerga(nombre);
  n = n.replace(/\s*\([^)]*\)\s*$/, '').trim();
  return n;
}

export function obtenerEntradaHeroe(catalogo, heroeBase) {
  if (!catalogo || !heroeBase) return null;
  if (catalogo.personajes && catalogo.personajes[heroeBase]) {
    return catalogo.personajes[heroeBase];
  }
  if (catalogo.entradas && catalogo.entradas[heroeBase]) {
    return catalogo.entradas[heroeBase];
  }
  if (Array.isArray(catalogo.personajes)) {
    const hallado = catalogo.personajes.find((h) => h?.id === heroeBase);
    if (hallado) return hallado;
  }
  if (Array.isArray(catalogo.entradas)) {
    const hallado = catalogo.entradas.find((h) => h?.id === heroeBase);
    if (hallado) return hallado;
  }
  if (Array.isArray(catalogo)) {
    const hallado = catalogo.find((h) => h?.id === heroeBase);
    if (hallado) return hallado;
  }
  return null;
}

export function obtenerTextoHeroeYClase(p, catalogo) {
  const ent = obtenerEntradaHeroe(catalogo, p?.heroe_base);
  const heroeBase = ent?.nombre || (p?.heroe_base ? String(p.heroe_base).charAt(0).toUpperCase() + String(p.heroe_base).slice(1) : '');
  const clase = p?.clase || ent?.clase_hq || ent?.clase || '';
  const heroeLimpio = limpiarJerga(heroeBase).trim();
  const claseLimpia = limpiarJerga(clase).trim();

  if (heroeLimpio && claseLimpia && heroeLimpio.toLowerCase() !== claseLimpia.toLowerCase()) {
    return `${heroeLimpio} · ${claseLimpia}`;
  }
  return heroeLimpio || claseLimpia || '';
}

export function calcularSufijoHomonimo(personaje, lista) {
  if (!personaje || !Array.isArray(lista) || lista.length <= 1) return '';
  const nom = (personaje.nombre || '').trim();
  const base = personaje.heroe_base || '';

  const pares = lista.filter((p) => {
    const pNom = (p.nombre || '').trim();
    const pBase = p.heroe_base || '';
    const coincideNombre = nom !== '' && pNom === nom;
    const coincideBase = base !== '' && pBase === base;
    return coincideNombre || coincideBase;
  });

  if (pares.length <= 1) return '';

  const ordenados = [...pares].sort((a, b) => {
    const cA = a.creado ?? '';
    const cB = b.creado ?? '';
    if (cA !== cB) {
      return String(cA).localeCompare(String(cB));
    }
    return String(a.id).localeCompare(String(b.id));
  });

  const indice = ordenados.findIndex((p) => p.id === personaje.id);
  const k = indice >= 0 ? indice + 1 : 1;
  return ` · n.º ${k}`;
}

function crearMiniatura(doc, { ruta, nombre, urlImagen }) {
  const cont = doc.createElement('div');
  cont.className = 'selector-media-miniatura';
  cont.setAttribute('class', 'selector-media-miniatura');

  const url = (ruta && typeof urlImagen === 'function') ? urlImagen(ruta) : null;
  const respaldo = doc.createElement('div');
  respaldo.setAttribute('data-respaldo', 'miniatura');
  respaldo.className = 'selector-respaldo-miniatura';
  respaldo.setAttribute('class', 'selector-respaldo-miniatura');
  respaldo.textContent = calcularIniciales(nombre);

  if (url) {
    respaldo.hidden = true;
    const img = doc.createElement('img');
    img.setAttribute('data-img', 'miniatura');
    img.setAttribute('src', url);
    img.src = url;
    const alt = nombre ? `Miniatura de ${nombre}` : 'Miniatura';
    img.setAttribute('alt', alt);
    img.alt = alt;
    img.setAttribute('decoding', 'async');
    img.setAttribute('loading', 'lazy');
    img.hidden = false;
    img.addEventListener('error', () => {
      img.hidden = true;
      respaldo.hidden = false;
    });
    cont.append(img, respaldo);
  } else {
    respaldo.hidden = false;
    cont.append(respaldo);
  }

  return cont;
}

export function dibujarSelectorPersonajes(doc, datos = {}, manejadores = {}) {
  const lista = Array.isArray(datos.lista) ? datos.lista : [];
  const activo = datos.activo || null;
  const idActivo = datos.idActivo || activo?.id || null;
  const total = lista.length;

  const bloque = doc.createElement('div');
  bloque.className = 'selector-personajes-bloque';
  bloque.setAttribute('class', 'selector-personajes-bloque');
  bloque.setAttribute('data-bloque', 'selector-personajes');

  const details = doc.createElement('details');
  details.setAttribute('data-lista', 'personajes');
  if (datos.abierta) {
    details.setAttribute('open', '');
    details.open = true;
  } else {
    details.removeAttribute('open');
    details.open = false;
  }

  // Summary
  const summary = doc.createElement('summary');
  summary.setAttribute('data-accion', 'abrir-lista');

  let rutaActivo = null;
  const entActivo = activo ? obtenerEntradaHeroe(datos.catalogo, activo.heroe_base) : null;
  if (entActivo?.miniatura && entActivo.miniatura_estado !== 'pendiente') {
    rutaActivo = entActivo.miniatura;
  }

  const miniActivo = crearMiniatura(doc, {
    ruta: rutaActivo,
    nombre: entActivo?.nombre || activo?.nombre || '',
    urlImagen: datos.urlImagen
  });

  const infoResumen = doc.createElement('div');
  infoResumen.className = 'selector-resumen-info';

  const textoResumen = doc.createElement('div');
  textoResumen.className = 'selector-resumen-texto';

  const nomResumen = doc.createElement('span');
  nomResumen.className = 'selector-resumen-nombre';
  if (activo) {
    const sufijo = calcularSufijoHomonimo(activo, lista);
    const nomLimpio = limpiarNombrePersonaje(activo.nombre || entActivo?.nombre || SIN_NOMBRE) || SIN_NOMBRE;
    nomResumen.textContent = `${nomLimpio}${sufijo}`;
  } else {
    nomResumen.textContent = total === 0 ? 'Aún no tienes personajes' : 'Elige un personaje';
  }
  textoResumen.append(nomResumen);
  infoResumen.append(textoResumen);

  const subResumen = doc.createElement('div');
  subResumen.className = 'selector-resumen-sub';

  const subTextoActivo = activo ? obtenerTextoHeroeYClase(activo, datos.catalogo) : '';
  if (subTextoActivo) {
    const claseResumen = doc.createElement('span');
    claseResumen.className = 'selector-resumen-clase';
    claseResumen.textContent = subTextoActivo;
    subResumen.append(claseResumen);

    const sepResumen = doc.createElement('span');
    sepResumen.className = 'selector-resumen-sep';
    sepResumen.textContent = ' · ';
    subResumen.append(sepResumen);
  }

  const cuentaResumen = doc.createElement('span');
  cuentaResumen.className = 'selector-resumen-cuenta';
  cuentaResumen.textContent = `${total} ${total === 1 ? 'personaje' : 'personajes'}`;
  subResumen.append(cuentaResumen);

  infoResumen.append(subResumen);

  summary.append(miniActivo, infoResumen);

  const esDomReal = typeof doc?.defaultView?.HTMLDetailsElement !== 'undefined';

  summary.addEventListener('click', () => {
    if (!esDomReal) {
      const ahoraAbierto = !details.open;
      details.open = ahoraAbierto;
      if (ahoraAbierto) details.setAttribute('open', '');
      else details.removeAttribute('open');
      if (typeof manejadores.onToggleLista === 'function') {
        manejadores.onToggleLista(ahoraAbierto);
      }
    }
  });

  details.addEventListener('toggle', () => {
    const ahoraAbierto = Boolean(details.open);
    if (typeof manejadores.onToggleLista === 'function') {
      manejadores.onToggleLista(ahoraAbierto);
    }
  });

  details.append(summary);

  // Panel con scroll y max-height
  const panel = doc.createElement('div');
  panel.setAttribute('data-zona', 'lista-panel');

  if (total === 0) {
    const vacio = doc.createElement('p');
    vacio.setAttribute('data-vacia', 'true');
    vacio.textContent = 'Aún no tienes personajes. Crea uno o importa un archivo.';
    panel.append(vacio);
  } else {
    for (const p of lista) {
      const btnP = doc.createElement('button');
      btnP.type = 'button';
      btnP.setAttribute('type', 'button');
      btnP.setAttribute('data-personaje', String(p.id));

      const esActivo = p.id === idActivo || (activo && p.id === activo.id);
      if (esActivo) {
        btnP.setAttribute('aria-current', 'true');
      }

      const entP = obtenerEntradaHeroe(datos.catalogo, p.heroe_base);
      let rutaP = null;
      if (entP?.miniatura && entP?.miniatura_estado !== 'pendiente') {
        rutaP = entP.miniatura;
      }

      const nombreParaIniciales = entP?.nombre || p.nombre || SIN_NOMBRE;
      const miniP = crearMiniatura(doc, {
        ruta: rutaP,
        nombre: nombreParaIniciales,
        urlImagen: datos.urlImagen
      });

      const sufijoP = calcularSufijoHomonimo(p, lista);
      const nombreLimpio = limpiarNombrePersonaje(p.nombre || entP?.nombre || SIN_NOMBRE) || SIN_NOMBRE;
      const nombreP = `${nombreLimpio}${sufijoP}`;
      const subTexto = obtenerTextoHeroeYClase(p, datos.catalogo);
      const pPc = p.pc ?? p.caracteristicas?.actuales?.pc ?? 0;
      const pPcMax = p.pc_max ?? p.caracteristicas?.actuales?.pc_max ?? 0;
      const pPm = p.pm ?? p.caracteristicas?.actuales?.pm ?? 0;
      const pPmMax = p.pm_max ?? p.caracteristicas?.actuales?.pm_max ?? 0;

      const txtP = doc.createElement('div');
      txtP.className = 'selector-fila-texto';
      txtP.setAttribute('class', 'selector-fila-texto');

      const lineaNombre = doc.createElement('span');
      lineaNombre.className = 'selector-fila-nombre';
      lineaNombre.setAttribute('class', 'selector-fila-nombre');
      lineaNombre.setAttribute('data-fila-campo', 'nombre');
      lineaNombre.textContent = nombreP;

      const lineaSub = doc.createElement('span');
      lineaSub.className = 'selector-fila-sub';
      lineaSub.setAttribute('class', 'selector-fila-sub');
      lineaSub.setAttribute('data-fila-campo', 'sub');
      const statsTexto = ` · PC ${pPc}/${pPcMax} · PM ${pPm}/${pPmMax}`;
      lineaSub.textContent = subTexto ? `${subTexto}${statsTexto}` : statsTexto.slice(3);

      txtP.append(lineaNombre, lineaSub);
      btnP.append(miniP, txtP);

      btnP.addEventListener('click', () => {
        details.removeAttribute('open');
        details.open = false;
        if (typeof manejadores.onElegir === 'function') {
          manejadores.onElegir(p.id);
        }
      });

      panel.append(btnP);
    }
  }

  details.append(panel);

  // Botones fuera del panel y fuera de details: siempre visibles
  const acciones = doc.createElement('div');
  acciones.className = 'lista-acciones';
  acciones.setAttribute('class', 'lista-acciones');

  const btnNuevo = doc.createElement('button');
  btnNuevo.type = 'button';
  btnNuevo.setAttribute('type', 'button');
  btnNuevo.setAttribute('data-accion', 'nuevo');
  btnNuevo.textContent = '＋ Nuevo personaje';
  if (datos.sinCatalogo) {
    btnNuevo.disabled = true;
    btnNuevo.setAttribute('title', 'Sin catálogo: no se puede crear ni equipar');
  }
  btnNuevo.addEventListener('click', () => {
    if (typeof manejadores.onNuevo === 'function') {
      manejadores.onNuevo();
    }
  });
  acciones.append(btnNuevo);

  if (datos.sinCatalogo) {
    const spanSinCat = doc.createElement('span');
    spanSinCat.className = 'aviso-sin-catalogo';
    spanSinCat.textContent = ' Sin catálogo: no se puede crear ni equipar';
    acciones.append(spanSinCat);
  }

  const lblImportar = doc.createElement('label');
  lblImportar.className = 'label-importar';

  const inputArchivo = doc.createElement('input');
  inputArchivo.type = 'file';
  inputArchivo.setAttribute('type', 'file');
  inputArchivo.setAttribute('accept', '.json,application/json');
  inputArchivo.setAttribute('data-campo', 'archivo');
  inputArchivo.className = 'input-archivo-oculto';
  inputArchivo.addEventListener('change', () => {
    const file = inputArchivo.files?.[0];
    if (file && typeof file.text === 'function') {
      const res = file.text();
      if (res && typeof res.then === 'function') {
        res.then((t) => {
          if (typeof manejadores.onImportar === 'function') {
            manejadores.onImportar(t);
          }
        });
      } else {
        if (typeof manejadores.onImportar === 'function') {
          manejadores.onImportar(res);
        }
      }
    }
  });

  const spanTxtImportar = doc.createElement('span');
  spanTxtImportar.className = 'texto-importar';
  spanTxtImportar.textContent = 'Importar';

  lblImportar.append(inputArchivo, spanTxtImportar);
  acciones.append(lblImportar);

  // Recuadro de importar plegable
  const recuadroImportar = doc.createElement('details');
  recuadroImportar.setAttribute('data-zona', 'importar-personaje');
  recuadroImportar.className = 'selector-importar-desplegable';
  if (datos.importarAbierto) {
    recuadroImportar.setAttribute('open', '');
    recuadroImportar.open = true;
  } else {
    recuadroImportar.removeAttribute('open');
    recuadroImportar.open = false;
  }

  const resumenImportar = doc.createElement('summary');
  resumenImportar.setAttribute('data-accion', 'abrir-importar');
  resumenImportar.className = 'selector-importar-resumen';
  resumenImportar.textContent = 'Importar personaje…';

  resumenImportar.addEventListener('click', () => {
    if (!esDomReal) {
      const ahoraAbierto = !recuadroImportar.open;
      recuadroImportar.open = ahoraAbierto;
      if (ahoraAbierto) recuadroImportar.setAttribute('open', '');
      else recuadroImportar.removeAttribute('open');
      if (typeof manejadores.onToggleImportar === 'function') {
        manejadores.onToggleImportar(ahoraAbierto);
      }
    }
  });

  recuadroImportar.addEventListener('toggle', () => {
    const ahoraAbierto = Boolean(recuadroImportar.open);
    if (typeof manejadores.onToggleImportar === 'function') {
      manejadores.onToggleImportar(ahoraAbierto);
    }
  });

  recuadroImportar.append(resumenImportar);

  const cuerpoImportar = doc.createElement('div');
  cuerpoImportar.className = 'selector-importar-cuerpo';
  if (datos.nodoImportarFicheros) {
    cuerpoImportar.append(datos.nodoImportarFicheros);
  } else {
    const pAviso = doc.createElement('p');
    pAviso.className = 'ficheros-vacia';
    pAviso.textContent = 'Elige el archivo de un personaje para cargarlo.';
    cuerpoImportar.append(pAviso);
  }
  recuadroImportar.append(cuerpoImportar);

  bloque.append(acciones, details, recuadroImportar);

  return bloque;
}

export function dibujarPanelNuevo(doc, datos = {}, manejadores = {}) {
  return dibujarPanelCreacion(doc, datos, manejadores);
}
