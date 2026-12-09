// Apartado «Imágenes» en la ficha: encaja cartas a 750×1050 JPEG, reduce dibujos con `reducirAPng` y gestiona peticiones.
import { esCartaPropia, esDibujoPropio } from '../../05_NUCLEO/src/imagenes_propias.js';
import { el } from './dom.js';
import { reducirAPng } from './miniatura_vista.js';
import { TX } from './textos.js';

const ANCHO_CARTA = 750;
const ALTO_CARTA = 1050;
const FONDO_CARTA = '#0f0d13';
const LIMITE_BYTES = 2 * 1024 * 1024;
const CATALOGOS_RESPALDO = new Set(['enemigos', 'personajes', 'hechizos', 'equipo', 'trampas', 'mobiliario_tesoros_elementos']);

// Encaja una imagen dentro de (ancho, alto) sin estirarla, centrada. Puro.
export function encajar(anchoImg, altoImg, ancho, alto) {
  if (!Number.isFinite(anchoImg) || !Number.isFinite(altoImg) || anchoImg <= 0 || altoImg <= 0
    || !Number.isFinite(ancho) || !Number.isFinite(alto) || ancho <= 0 || alto <= 0) {
    return { x: 0, y: 0, w: Math.max(0, ancho || 0), h: Math.max(0, alto || 0) };
  }
  const escala = Math.min(ancho / anchoImg, alto / altoImg);
  const w = anchoImg * escala;
  const h = altoImg * escala;
  const x = (ancho - w) / 2;
  const y = (alto - h) / 2;
  return { x, y, w, h };
}

// Encaja una imagen en un lienzo de 750×1050 con márgenes oscuros y la devuelve como Blob JPEG (<= 2 MiB).
export async function prepararCarta(archivo, navegador = globalThis) {
  const doc = navegador?.document ?? globalThis.document;
  const Imagen = navegador?.Image ?? globalThis.Image;
  const crearBitmap = navegador?.createImageBitmap ?? globalThis.createImageBitmap;
  const urlApi = typeof navegador?.URL?.createObjectURL === 'function'
    ? navegador.URL
    : (typeof globalThis.URL?.createObjectURL === 'function' && typeof Blob !== 'undefined' && archivo instanceof Blob ? globalThis.URL : null);

  let bitmap = null;
  let urlCreada = null;
  try {
    let imagen;
    if (typeof Imagen === 'function') {
      if (urlApi) urlCreada = urlApi.createObjectURL(archivo);
      const src = urlCreada ?? 'blob:local';
      imagen = await new Promise((resolver, rechazar) => {
        let i;
        try { i = new Imagen(); } catch { i = Imagen(); }
        i.onload = () => resolver(i);
        i.onerror = () => rechazar(new Error('imagen_no_valida'));
        i.src = src;
      });
    } else if (typeof crearBitmap === 'function') {
      bitmap = await crearBitmap(archivo);
      imagen = bitmap;
    } else if (archivo && (archivo.naturalWidth || archivo.width)) {
      imagen = archivo;
    } else {
      throw new Error('imagen_no_valida');
    }

    const anchoImg = imagen.naturalWidth ?? imagen.width;
    const altoImg = imagen.naturalHeight ?? imagen.height;
    const lienzo = doc.createElement('canvas');
    lienzo.width = ANCHO_CARTA;
    lienzo.height = ALTO_CARTA;
    const ctx = lienzo.getContext('2d');
    ctx.fillStyle = FONDO_CARTA;
    ctx.fillRect(0, 0, ANCHO_CARTA, ALTO_CARTA);
    const { x, y, w, h } = encajar(anchoImg, altoImg, ANCHO_CARTA, ALTO_CARTA);
    ctx.drawImage(imagen, x, y, w, h);
    const aJpeg = (calidad) => new Promise((resolver, rechazar) =>
      lienzo.toBlob((b) => (b ? resolver(b) : rechazar(new Error('sin_imagen'))), 'image/jpeg', calidad));
    let blob = await aJpeg(0.9);
    for (const calidad of [0.8, 0.7, 0.55, 0.4]) {
      if (blob.size <= LIMITE_BYTES) break;
      blob = await aJpeg(calidad);
    }
    return blob;
  } finally {
    if (urlCreada && typeof urlApi?.revokeObjectURL === 'function') {
      urlApi.revokeObjectURL(urlCreada);
    }
    bitmap?.close?.();
  }
}

function esquemaTieneMiniatura(esquema, campos) {
  if (campos && typeof campos === 'object' && (Object.hasOwn(campos, 'miniatura') || Object.hasOwn(campos, 'miniatura_estado'))) {
    return true;
  }
  if (!esquema || typeof esquema !== 'object') return false;
  if ([esquema.obligatorios, esquema.no_vacios, esquema.ficheros]
    .some((lista) => Array.isArray(lista) && (lista.includes('miniatura') || lista.includes('miniatura_estado')))) {
    return true;
  }
  return ['tipos', 'enums'].some((k) => esquema[k] && (Object.hasOwn(esquema[k], 'miniatura') || Object.hasOwn(esquema[k], 'miniatura_estado')));
}

// Comprueba desde los datos del catálogo si sus fichas tienen miniatura editable.
export function catalogoAdmiteImagenes(estado) {
  const activo = (estado?.catalogos ?? []).find((c) => c.id === estado?.catalogoActivo);
  if (activo?.editable === false) return false;
  const esquema = activo?.esquema ?? estado?.meta?.esquema;
  const campos = activo?.campos ?? estado?.meta?.campos;
  if (esquemaTieneMiniatura(esquema, campos)) return true;
  const e = estado?.entradaSeleccionada;
  if (e && (Object.hasOwn(e, 'miniatura') || Object.hasOwn(e, 'miniatura_estado'))) return true;
  if ((estado?.entradas ?? []).some((x) => x && (Object.hasOwn(x, 'miniatura') || Object.hasOwn(x, 'miniatura_estado')))) return true;
  if (esquema) return false;
  return CATALOGOS_RESPALDO.has(estado?.catalogoActivo);
}

// Construye el apartado «Imágenes» de la ficha con su <input type="file"> reutilizable.
export function crearSeccionImagenes(doc, controlador, navegador = globalThis) {
  const nodo = el(doc, 'section', { class: 'bd-imagenes', 'data-basedatos': 'imagenes-ficha' });
  const archivo = el(doc, 'input', {
    type: 'file',
    accept: 'image/png,image/jpeg,image/webp',
    hidden: true,
    'data-basedatos': 'fichero-imagen',
  });
  let tipoElegido = null;
  let errorLocal = '';
  let ultimoTextoCopiado = null;
  let estadoActual = null;

  archivo.addEventListener('change', async () => {
    const elegido = archivo.files?.[0];
    const tipo = tipoElegido;
    archivo.value = '';
    if (!elegido || !tipo) return;
    errorLocal = '';
    try {
      const blob = tipo === 'carta'
        ? await prepararCarta(elegido, navegador)
        : await reducirAPng(elegido, navegador);
      const mime = tipo === 'carta' ? 'image/jpeg' : 'image/png';
      await controlador.cambiarImagen(tipo, blob, mime);
    } catch {
      errorLocal = TX.imagenNoValida;
      if (estadoActual) actualizar(estadoActual);
    }
  });

  async function copiarPeticion(tipo) {
    errorLocal = '';
    ultimoTextoCopiado = null;
    const texto = await controlador.pedirImagen(tipo);
    if (!texto) return;
    const portapapeles = navegador?.navigator?.clipboard;
    let copiada = false;
    if (typeof portapapeles?.writeText === 'function') {
      try {
        await portapapeles.writeText(texto);
        copiada = true;
      } catch {
        copiada = false;
      }
    }
    if (copiada) {
      ultimoTextoCopiado = texto;
      if (estadoActual) actualizar(estadoActual);
    }
  }

  function actualizar(estado) {
    estadoActual = estado;
    const e = estado?.entradaSeleccionada;
    if (!e || !catalogoAdmiteImagenes(estado)) return null;
    const im = estado.imagenes ?? {};
    if (!im.peticion) ultimoTextoCopiado = null;
    const ocupado = Boolean(im.ocupado);
    const tieneDibujoPropio = Boolean(e._propias?.miniatura) || (e._capa !== 'usuario' && esDibujoPropio(e.miniatura));
    const tieneCartaPropia = Boolean(e._propias?.carta) || esCartaPropia(e.carta) || esCartaPropia(e.imagenes?.carta_anverso);
    const copiado = Boolean(im.peticion && im.peticion === ultimoTextoCopiado);
    const textoError = errorLocal || im.error;
    const textoMensaje = copiado ? TX.peticionCopiada : im.mensaje;
    const cuadro = (!copiado && im.peticion)
      ? el(doc, 'textarea', { class: 'bd-entrada', readonly: true, rows: 6, 'data-basedatos': 'peticion-texto' })
      : null;
    if (cuadro) cuadro.value = im.peticion;

    nodo.replaceChildren(...[
      el(doc, 'h3', { class: 'bd-imagenes-titulo', texto: TX.imagenes }),
      el(doc, 'p', { class: 'bd-sub', texto: TX.explicacionImagenes }),
      archivo,
      el(doc, 'div', { class: 'bd-imagenes-fila' },
        el(doc, 'span', { class: 'bd-imagenes-etiqueta', texto: TX.dibujo }),
        el(doc, 'div', { class: 'bd-acciones' },
          el(doc, 'button', {
            type: 'button', class: 'bd-boton', 'data-basedatos': 'cambiar-dibujo', disabled: ocupado,
            texto: TX.cambiarDibujo, onclick: () => { tipoElegido = 'miniatura'; archivo.click(); },
          }),
          tieneDibujoPropio ? el(doc, 'button', {
            type: 'button', class: 'bd-boton', 'data-basedatos': 'volver-dibujo', disabled: ocupado,
            texto: TX.volverOriginal, onclick: () => { errorLocal = ''; controlador.volverImagenOriginal('miniatura'); },
          }) : null,
          el(doc, 'button', {
            type: 'button', class: 'bd-boton', 'data-basedatos': 'peticion-dibujo', disabled: ocupado,
            texto: TX.copiarPeticion, onclick: () => copiarPeticion('miniatura'),
          }))),
      el(doc, 'div', { class: 'bd-imagenes-fila' },
        el(doc, 'span', { class: 'bd-imagenes-etiqueta', texto: TX.carta }),
        el(doc, 'div', { class: 'bd-acciones' },
          el(doc, 'button', {
            type: 'button', class: 'bd-boton', 'data-basedatos': 'cambiar-carta', disabled: ocupado,
            texto: TX.cambiarCarta, onclick: () => { tipoElegido = 'carta'; archivo.click(); },
          }),
          tieneCartaPropia ? el(doc, 'button', {
            type: 'button', class: 'bd-boton', 'data-basedatos': 'volver-carta', disabled: ocupado,
            texto: TX.volverOriginal, onclick: () => { errorLocal = ''; controlador.volverImagenOriginal('carta'); },
          }) : null,
          el(doc, 'button', {
            type: 'button', class: 'bd-boton', 'data-basedatos': 'peticion-carta', disabled: ocupado,
            texto: TX.copiarPeticion, onclick: () => copiarPeticion('carta'),
          }))),
      im.pendiente ? el(doc, 'div', { class: 'bd-imagenes-confirmar', 'data-basedatos': 'confirmacion-imagen' },
        el(doc, 'p', { class: 'bd-franja', role: 'alert', texto: TX.imagenConfirmarCambio }),
        el(doc, 'div', { class: 'bd-acciones' },
          el(doc, 'button', {
            type: 'button', class: 'bd-boton bd-primario', 'data-basedatos': 'confirmar-imagen', disabled: ocupado,
            texto: TX.confirmarCambioImagen, onclick: () => { errorLocal = ''; controlador.confirmarImagen(); },
          }),
          el(doc, 'button', {
            type: 'button', class: 'bd-boton', 'data-basedatos': 'cancelar-imagen', disabled: ocupado,
            texto: TX.cancelar, onclick: () => { errorLocal = ''; controlador.cancelarImagen(); },
          }))) : null,
      textoError ? el(doc, 'p', { class: 'bd-franja', role: 'alert', 'data-basedatos': 'imagen-error', texto: textoError }) : null,
      textoMensaje ? el(doc, 'p', { class: 'bd-correcto', role: 'status', 'data-basedatos': 'imagen-mensaje', texto: textoMensaje }) : null,
      im.puedeDeshacer ? el(doc, 'div', { class: 'bd-acciones' },
        el(doc, 'button', {
          type: 'button', class: 'bd-boton', 'data-basedatos': 'deshacer-imagen', disabled: ocupado,
          texto: TX.deshacer, onclick: () => { errorLocal = ''; controlador.deshacerImagen(); },
        })) : null,
      cuadro,
    ].filter(Boolean));
    return nodo;
  }

  return { nodo, actualizar };
}
