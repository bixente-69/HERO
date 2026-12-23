// 06_PERSONAJES · carta_vista.js
// Módulo de dibujo puro de la carta del personaje (viva y compacta).
// Subconjunto de DOM de PANTALLA.md: createElement, createTextNode, append,
// replaceChildren, textContent, setAttribute/getAttribute/removeAttribute,
// className, classList, hidden, dataset, addEventListener, type, click.

import { esCartaPropia } from '../../05_NUCLEO/src/imagenes_propias.js';

function calcularIniciales(nombre = '') {
  if (!nombre) return '';
  const palabras = String(nombre).trim().split(/\s+/).filter(Boolean);
  if (palabras.length === 0) return '';
  if (palabras.length === 1) {
    return palabras[0].slice(0, 2).toUpperCase();
  }
  return (palabras[0].charAt(0) + palabras[1].charAt(0)).toUpperCase();
}

// «carta 1 · +2 Espada de Rey · −1 efectos de la partida» (vacío si la cifra es la de la carta sin nada que explicar).
export function textoDesglose(d) {
  if (!d || !Array.isArray(d.partes) || d.partes.length === 0) return '';
  const signo = (v) => (v > 0 ? `+${v}` : `−${Math.abs(v)}`);
  return [`carta ${d.base}`, ...d.partes.map((p) => `${signo(p.valor)} ${p.texto}`)].join(' · ');
}

function calcularPorcentajeBarra(actual, maximo) {
  const act = Number(actual) || 0;
  const max = Number(maximo) || 0;
  if (max <= 0) return 0;
  const pct = Math.round((act / max) * 100);
  if (pct < 0) return 0;
  if (pct > 100) return 100;
  return pct;
}

function formatearEquipado(equipados) {
  if (Array.isArray(equipados) && equipados.length > 0) {
    const nombres = equipados.filter(Boolean);
    if (nombres.length > 0) {
      return `Equipado: ${nombres.join(', ')}`;
    }
  }
  return 'Sin equipo';
}

function asegurarEstilos(doc) {
  if (!doc || !doc.head) return;
  const head = doc.head;
  // OJO: en un navegador real `children` es una HTMLCollection (sin .some/.map): se convierte antes en array.
  const yaExiste = Array.from(head.children || []).some(
    (hijo) => hijo.getAttribute?.('id') === 'carta-estilo' || hijo.id === 'carta-estilo'
  );
  if (yaExiste) return;
  const link = doc.createElement('link');
  link.setAttribute('rel', 'stylesheet');
  link.setAttribute('id', 'carta-estilo');
  link.id = 'carta-estilo';
  link.setAttribute('href', new URL('./carta.css', import.meta.url).href);
  head.append(link);
}

function llenarPergaminoReverso(doc, el, datos) {
  let tieneContenido = false;
  if (datos.titulo) {
    const tit = doc.createElement('div');
    tit.className = 'carta-reverso-titulo';
    tit.textContent = datos.titulo;
    el.append(tit);
    tieneContenido = true;
  }
  if (datos.habilidad?.nombre) {
    const habNom = doc.createElement('div');
    habNom.className = 'carta-reverso-habilidad-nombre';
    habNom.textContent = datos.habilidad.nombre;
    el.append(habNom);
    tieneContenido = true;
  }
  if (datos.habilidad?.texto) {
    const habTxt = doc.createElement('div');
    habTxt.className = 'carta-reverso-habilidad-texto';
    habTxt.textContent = datos.habilidad.texto;
    el.append(habTxt);
    tieneContenido = true;
  }
  if (!tieneContenido) {
    el.textContent = calcularIniciales(datos.nombre);
  }
}

export function dibujarCarta(doc, datos = {}, opciones = {}) {
  asegurarEstilos(doc);

  const raiz = doc.createElement('div');
  raiz.setAttribute('data-zona', 'carta-viva');
  raiz.setAttribute('data-heroe', datos.heroe_base || '');
  raiz.setAttribute('data-estado', datos.estado || '');

  const ladoInicial = opciones.lado === 'reverso' ? 'reverso' : 'anverso';
  raiz.setAttribute('data-lado', ladoInicial);

  const escenario = doc.createElement('div');
  escenario.className = 'carta-escenario';

  // ---------------- Cara Anverso ----------------
  const caraAnverso = doc.createElement('div');
  caraAnverso.setAttribute('data-cara', 'anverso');
  caraAnverso.className = 'carta-cara carta-cara-anverso';
  caraAnverso.setAttribute('aria-hidden', ladoInicial === 'anverso' ? 'false' : 'true');

  const contImgAnverso = doc.createElement('div');
  contImgAnverso.className = 'carta-imagen-contenedor';

  const rutaCartaPropia = esCartaPropia(datos.imagenes?.carta_anverso)
    ? datos.imagenes.carta_anverso
    : (esCartaPropia(datos.carta) ? datos.carta : null);
  const tieneCartaAnverso = Boolean(datos.imagenes?.carta_anverso || rutaCartaPropia);
  const rutaAnverso = tieneCartaAnverso ? (datos.imagenes?.carta_anverso || rutaCartaPropia) : (datos.imagenes?.arte || null);
  const esPropia = esCartaPropia(rutaAnverso);
  if (esPropia) {
    raiz.setAttribute('data-carta-propia', 'si');
  }
  const dataImgAnverso = esPropia ? 'carta-propia' : (tieneCartaAnverso ? 'carta-anverso' : 'arte');

  const urlAnverso = (rutaAnverso && typeof opciones.urlImagen === 'function')
    ? opciones.urlImagen(rutaAnverso)
    : null;

  const respaldoAnverso = doc.createElement('div');
  respaldoAnverso.setAttribute('data-respaldo', 'carta');
  respaldoAnverso.className = 'carta-respaldo';
  respaldoAnverso.textContent = calcularIniciales(datos.nombre);

  if (urlAnverso) {
    respaldoAnverso.hidden = true;
    const imgAnverso = doc.createElement('img');
    imgAnverso.setAttribute('data-img', dataImgAnverso);
    imgAnverso.setAttribute('src', urlAnverso);
    imgAnverso.src = urlAnverso;
    const alt = datos.nombre ? `Carta de ${datos.nombre}` : 'Carta de personaje';
    imgAnverso.setAttribute('alt', alt);
    imgAnverso.alt = alt;
    imgAnverso.setAttribute('decoding', 'async');
    imgAnverso.hidden = false;
    imgAnverso.addEventListener('error', () => {
      imgAnverso.hidden = true;
      respaldoAnverso.hidden = false;
    });
    contImgAnverso.append(imgAnverso, respaldoAnverso);
  } else {
    respaldoAnverso.hidden = false;
    contImgAnverso.append(respaldoAnverso);
  }

  if (!tieneCartaAnverso) {
    const placa = doc.createElement('div');
    placa.className = 'carta-placa-nombre';
    const nombreEl = doc.createElement('div');
    nombreEl.className = 'carta-placa-titulo';
    nombreEl.textContent = datos.nombre || '';
    const claseEl = doc.createElement('div');
    claseEl.className = 'carta-placa-clase';
    claseEl.textContent = datos.clase || '';
    placa.append(nombreEl, claseEl);
    contImgAnverso.append(placa);
  }

  // Zona de valores vivos
  const zonaValores = doc.createElement('div');
  zonaValores.setAttribute('data-zona', 'carta-valores');
  zonaValores.className = 'carta-valores';

  // Fila 1: Ataque, Defensa, Movimiento, Oro
  const fila1 = doc.createElement('div');
  fila1.className = 'carta-fila-basicos';

  const camposFila1 = [
    { etiqueta: 'Ataque', valor: datos.ataque ?? 0, clave: 'ataque', texto: datos.ataque_texto ?? null },
    { etiqueta: 'Defensa', valor: datos.defensa ?? 0, clave: 'defensa' },
    { etiqueta: 'Movimiento', valor: datos.movimiento ?? 0, clave: 'movimiento' },
    { etiqueta: 'Oro', valor: datos.oro ?? 0, clave: 'oro' }
  ];

  for (const campo of camposFila1) {
    const casilla = doc.createElement('div');
    casilla.className = 'carta-casilla';

    const eti = doc.createElement('span');
    eti.className = 'carta-etiqueta';
    eti.textContent = campo.etiqueta;

    const val = doc.createElement('span');
    val.className = 'carta-numero';
    val.setAttribute('data-carta-valor', campo.clave);
    if (campo.texto) val.className = 'carta-numero carta-numero-texto';
    val.textContent = campo.texto ?? String(campo.valor);

    casilla.append(eti, val);
    // 16/12/2026: la carta es «viva»: si lo que lleva cambia una cifra, se ve de dónde sale (carta + objetos + efectos).
    const texto = textoDesglose(datos.desglose?.[campo.clave]);
    if (texto) {
      const d = datos.desglose[campo.clave];
      casilla.classList?.add?.(d.total > d.base ? 'carta-casilla-sube' : (d.total < d.base ? 'carta-casilla-baja' : 'carta-casilla-igual'));
      const det = doc.createElement('span');
      det.className = 'carta-desglose';
      det.setAttribute('data-carta-desglose', campo.clave);
      det.textContent = texto;
      casilla.setAttribute('title', texto);
      casilla.append(det);
    }
    fila1.append(casilla);
  }

  // Fila 2: PC y PM con barras
  const fila2 = doc.createElement('div');
  fila2.className = 'carta-fila-barras';

  // PC
  const casillaPC = doc.createElement('div');
  casillaPC.className = 'carta-casilla-barra carta-casilla-pc';
  const labelPC = doc.createElement('span');
  labelPC.className = 'carta-etiqueta';
  labelPC.textContent = 'Puntos corporales';
  const valorPC = doc.createElement('span');
  valorPC.setAttribute('data-carta-valor', 'pc');
  valorPC.className = 'carta-numero';
  valorPC.textContent = `${datos.pc ?? 0} / ${datos.pc_max ?? 0}`;
  const barraContPC = doc.createElement('div');
  barraContPC.className = 'carta-barra-fondo';
  const barraPC = doc.createElement('div');
  barraPC.setAttribute('data-carta-barra', 'pc');
  barraPC.className = 'carta-barra-relleno carta-barra-pc';
  const pctPC = calcularPorcentajeBarra(datos.pc, datos.pc_max);
  barraPC.setAttribute('style', `width: ${pctPC}%`);
  barraContPC.append(barraPC);
  casillaPC.append(labelPC, valorPC, barraContPC);

  // PM
  const casillaPM = doc.createElement('div');
  casillaPM.className = 'carta-casilla-barra carta-casilla-pm';
  const labelPM = doc.createElement('span');
  labelPM.className = 'carta-etiqueta';
  labelPM.textContent = 'Puntos mentales';
  const valorPM = doc.createElement('span');
  valorPM.setAttribute('data-carta-valor', 'pm');
  valorPM.className = 'carta-numero';
  valorPM.textContent = `${datos.pm ?? 0} / ${datos.pm_max ?? 0}`;
  const barraContPM = doc.createElement('div');
  barraContPM.className = 'carta-barra-fondo';
  const barraPM = doc.createElement('div');
  barraPM.setAttribute('data-carta-barra', 'pm');
  barraPM.className = 'carta-barra-relleno carta-barra-pm';
  const pctPM = calcularPorcentajeBarra(datos.pm, datos.pm_max);
  barraPM.setAttribute('style', `width: ${pctPM}%`);
  barraContPM.append(barraPM);
  casillaPM.append(labelPM, valorPM, barraContPM);

  fila2.append(casillaPC, casillaPM);

  // Fila 3: Equipado
  const lineaEquipado = doc.createElement('div');
  lineaEquipado.className = 'carta-equipado';
  lineaEquipado.textContent = formatearEquipado(datos.equipados);

  zonaValores.append(fila1, fila2, lineaEquipado);
  caraAnverso.append(contImgAnverso, zonaValores);

  // ---------------- Cara Reverso ----------------
  const caraReverso = doc.createElement('div');
  caraReverso.setAttribute('data-cara', 'reverso');
  caraReverso.className = 'carta-cara carta-cara-reverso';
  caraReverso.setAttribute('aria-hidden', ladoInicial === 'reverso' ? 'false' : 'true');

  const contImgReverso = doc.createElement('div');
  contImgReverso.className = 'carta-reverso-contenedor';

  const tieneCartaReverso = Boolean(datos.imagenes?.carta_reverso);
  const rutaReverso = tieneCartaReverso ? datos.imagenes.carta_reverso : null;
  const urlReverso = (rutaReverso && typeof opciones.urlImagen === 'function')
    ? opciones.urlImagen(rutaReverso)
    : null;

  const respaldoReverso = doc.createElement('div');
  respaldoReverso.setAttribute('data-respaldo', 'carta');
  respaldoReverso.className = 'carta-respaldo carta-respaldo-reverso';
  llenarPergaminoReverso(doc, respaldoReverso, datos);

  if (urlReverso) {
    respaldoReverso.hidden = true;
    const imgReverso = doc.createElement('img');
    imgReverso.setAttribute('data-img', 'carta-reverso');
    imgReverso.setAttribute('src', urlReverso);
    imgReverso.src = urlReverso;
    const alt = datos.nombre ? `Reverso de ${datos.nombre}` : 'Reverso de la carta';
    imgReverso.setAttribute('alt', alt);
    imgReverso.alt = alt;
    imgReverso.setAttribute('decoding', 'async');
    imgReverso.setAttribute('loading', 'lazy');
    imgReverso.hidden = false;
    imgReverso.addEventListener('error', () => {
      imgReverso.hidden = true;
      respaldoReverso.hidden = false;
    });
    contImgReverso.append(imgReverso, respaldoReverso);
  } else {
    respaldoReverso.hidden = false;
    contImgReverso.append(respaldoReverso);
  }

  caraReverso.append(contImgReverso);

  escenario.append(caraAnverso, caraReverso);
  raiz.append(escenario);

  // Banda de estado (Muerto / Retirado)
  if (datos.estado === 'muerto') {
    const banda = doc.createElement('div');
    banda.className = 'carta-banda carta-banda-muerto';
    banda.setAttribute('data-banda', 'muerto');
    banda.textContent = 'Muerto';
    raiz.append(banda);
  } else if (datos.estado === 'retirado') {
    const banda = doc.createElement('div');
    banda.className = 'carta-banda carta-banda-retirado';
    banda.setAttribute('data-banda', 'retirado');
    banda.textContent = 'Retirado';
    raiz.append(banda);
  }

  // Botón voltear
  const botonVoltear = doc.createElement('button');
  botonVoltear.setAttribute('type', 'button');
  botonVoltear.type = 'button';
  botonVoltear.setAttribute('data-accion', 'voltear');
  botonVoltear.setAttribute('aria-label', 'Girar carta');
  botonVoltear.setAttribute('aria-pressed', ladoInicial === 'reverso' ? 'true' : 'false');
  botonVoltear.className = 'carta-boton-voltear';

  const rotuloGirar = doc.createElement('span');
  rotuloGirar.className = 'carta-rotulo-girar';
  rotuloGirar.setAttribute('aria-hidden', 'true');
  rotuloGirar.textContent = 'Girar ↻';
  botonVoltear.append(rotuloGirar);

  let ladoActual = ladoInicial;
  botonVoltear.addEventListener('click', () => {
    ladoActual = ladoActual === 'anverso' ? 'reverso' : 'anverso';
    raiz.setAttribute('data-lado', ladoActual);
    botonVoltear.setAttribute('aria-pressed', ladoActual === 'reverso' ? 'true' : 'false');
    caraAnverso.setAttribute('aria-hidden', ladoActual === 'anverso' ? 'false' : 'true');
    caraReverso.setAttribute('aria-hidden', ladoActual === 'reverso' ? 'false' : 'true');
    if (typeof opciones.onVoltear === 'function') {
      opciones.onVoltear(ladoActual);
    }
  });

  raiz.append(botonVoltear);

  return raiz;
}

export function dibujarCartaCompacta(doc, datos = {}, opciones = {}) {
  asegurarEstilos(doc);

  const esBoton = typeof opciones.onAbrir === 'function';
  const raiz = doc.createElement(esBoton ? 'button' : 'div');
  raiz.setAttribute('data-zona', 'carta-compacta');

  if (esBoton) {
    raiz.setAttribute('type', 'button');
    raiz.type = 'button';
    raiz.setAttribute('aria-expanded', opciones.abierta ? 'true' : 'false');
    raiz.addEventListener('click', () => {
      opciones.onAbrir();
    });
  }

  // Miniatura / Arte / Respaldo
  let rutaMini = null;
  let dataImgMini = null;
  if (datos.miniatura && datos.miniatura_estado !== 'pendiente') {
    rutaMini = datos.miniatura;
    dataImgMini = 'miniatura';
  } else if (datos.imagenes?.arte) {
    rutaMini = datos.imagenes.arte;
    dataImgMini = 'arte';
  }

  const urlMini = (rutaMini && typeof opciones.urlImagen === 'function')
    ? opciones.urlImagen(rutaMini)
    : null;

  const contMini = doc.createElement('div');
  contMini.className = 'carta-compacta-media';

  const respaldoMini = doc.createElement('div');
  respaldoMini.setAttribute('data-respaldo', 'miniatura');
  respaldoMini.className = 'carta-compacta-respaldo';
  respaldoMini.textContent = calcularIniciales(datos.nombre);

  if (urlMini) {
    respaldoMini.hidden = true;
    const imgMini = doc.createElement('img');
    imgMini.setAttribute('data-img', dataImgMini);
    imgMini.setAttribute('src', urlMini);
    imgMini.src = urlMini;
    const alt = datos.nombre || 'Miniatura';
    imgMini.setAttribute('alt', alt);
    imgMini.alt = alt;
    imgMini.setAttribute('decoding', 'async');
    imgMini.setAttribute('loading', 'lazy');
    imgMini.hidden = false;
    imgMini.addEventListener('error', () => {
      imgMini.hidden = true;
      respaldoMini.hidden = false;
    });
    contMini.append(imgMini, respaldoMini);
  } else {
    respaldoMini.hidden = false;
    contMini.append(respaldoMini);
  }

  // Info: Nombre y Clase
  const info = doc.createElement('div');
  info.className = 'carta-compacta-info';

  const nombreEl = doc.createElement('span');
  nombreEl.className = 'carta-compacta-nombre';
  nombreEl.textContent = datos.nombre || '';

  const claseEl = doc.createElement('span');
  claseEl.className = 'carta-compacta-clase';
  claseEl.textContent = datos.clase || '';

  info.append(nombreEl, claseEl);

  // Pastillas de valores
  const pastillas = doc.createElement('div');
  pastillas.className = 'carta-compacta-pastillas';

  const pcEl = doc.createElement('span');
  pcEl.className = 'carta-compacta-pill carta-compacta-pc';
  pcEl.textContent = `PC ${datos.pc ?? 0}/${datos.pc_max ?? 0}`;

  const pmEl = doc.createElement('span');
  pmEl.className = 'carta-compacta-pill carta-compacta-pm';
  pmEl.textContent = `PM ${datos.pm ?? 0}/${datos.pm_max ?? 0}`;

  const atqEl = doc.createElement('span');
  atqEl.className = 'carta-compacta-pill';
  atqEl.textContent = `Ataque ${datos.ataque_texto ?? datos.ataque ?? 0}`;

  const defEl = doc.createElement('span');
  defEl.className = 'carta-compacta-pill';
  defEl.textContent = `Defensa ${datos.defensa ?? 0}`;

  const movEl = doc.createElement('span');
  movEl.className = 'carta-compacta-pill';
  movEl.textContent = `Movimiento ${datos.movimiento ?? 0}`;

  pastillas.append(pcEl, pmEl, atqEl, defEl, movEl);

  raiz.append(contMini, info, pastillas);

  if (esBoton) {
    const indicador = doc.createElement('span');
    indicador.className = 'carta-compacta-indicador';
    indicador.setAttribute('aria-hidden', 'true');
    indicador.textContent = opciones.abierta ? '▾' : '▸';
    raiz.append(indicador);
  }

  return raiz;
}
