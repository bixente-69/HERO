// Control «Subir miniatura»: elige una imagen (o hace la foto en el móvil), la reduce a 512 px y la sube como PNG.
import { el, miniatura } from './dom.js';
import { TX } from './textos.js';

const LADO_MAXIMO = 512;

// Reduce una imagen (File/Blob) a un PNG de hasta 512 px de lado. Todo lo del navegador entra por `navegador` para poder probarlo.
export async function reducirAPng(archivo, navegador = globalThis) {
  const url = navegador.URL.createObjectURL(archivo);
  try {
    const imagen = await new Promise((resolver, rechazar) => {
      const i = new navegador.Image();
      i.onload = () => resolver(i);
      i.onerror = () => rechazar(new Error('imagen_no_valida'));
      i.src = url;
    });
    const escala = Math.min(1, LADO_MAXIMO / Math.max(imagen.naturalWidth, imagen.naturalHeight, 1));
    const lienzo = navegador.document.createElement('canvas');
    lienzo.width = Math.max(1, Math.round(imagen.naturalWidth * escala));
    lienzo.height = Math.max(1, Math.round(imagen.naturalHeight * escala));
    lienzo.getContext('2d').drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
    return await new Promise((resolver, rechazar) => lienzo.toBlob((b) => (b ? resolver(b) : rechazar(new Error('sin_imagen'))), 'image/png'));
  } finally {
    navegador.URL.revokeObjectURL(url);
  }
}

export function crearControlMiniatura(doc, controlador, navegador = globalThis) {
  const vista = el(doc, 'div', { class: 'bd-mini-vista', 'data-basedatos': 'miniatura-vista' });
  const archivo = el(doc, 'input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', hidden: true, 'data-basedatos': 'miniatura-fichero' });
  const aviso = el(doc, 'p', { class: 'bd-error', role: 'alert', hidden: true, 'data-basedatos': 'miniatura-error' });
  const avisoPropio = el(doc, 'p', { class: 'bd-sub', hidden: true, 'data-basedatos': 'aviso-dibujo-propio', texto: TX.avisoDibujoPropioForm });
  const subir = el(doc, 'button', { type: 'button', class: 'bd-boton', 'data-basedatos': 'subir-miniatura', texto: `📷 ${TX.subirMiniatura}`, onclick: () => archivo.click() });
  const quitar = el(doc, 'button', { type: 'button', class: 'bd-boton', 'data-basedatos': 'quitar-miniatura', texto: TX.quitarMiniatura, onclick: () => {
    controlador.cambiarCampo('miniatura', '');
    controlador.cambiarCampo('miniatura_estado', 'pendiente');
  } });
  archivo.addEventListener('change', async () => {
    const elegido = archivo.files?.[0];
    if (!elegido) return;
    aviso.hidden = true;
    try {
      await controlador.subirMiniatura(await reducirAPng(elegido, navegador), 'image/png');
    } catch {
      aviso.hidden = false;
      aviso.textContent = TX.miniaturaNoValida;
    }
    archivo.value = '';
  });
  const nodo = el(doc, 'div', { class: 'bd-miniatura' }, vista, el(doc, 'div', { class: 'bd-acciones' }, subir, quitar), archivo, aviso, avisoPropio);
  function actualizar(estado) {
    const ruta = estado.valores?.miniatura;
    vista.replaceChildren(miniatura(doc, { miniatura: ruta, nombre: estado.valores?.nombre }, 'bd-mini bd-mini-grande'));
    quitar.hidden = !ruta;
    subir.disabled = Boolean(estado.subiendoMiniatura);
    subir.textContent = estado.subiendoMiniatura ? TX.subiendoMiniatura : `📷 ${TX.subirMiniatura}`;
    const entradaLista = (estado.entradas ?? []).find((x) => x.id === estado.base?.id);
    const tieneDibujoPropio = estado.modoFormulario === 'editar'
      && Boolean(estado.base?._propias?.miniatura || estado.entradaSeleccionada?._propias?.miniatura || entradaLista?._propias?.miniatura);
    avisoPropio.hidden = !tieneDibujoPropio;
  }
  return { nodo, actualizar };
}
