/**
 * 08_GENERAR/pantalla/portada_vista.js
 * Vista Portada y estados de inicialización / error (A9a).
 * Módulo ES puro, sin dependencias externas.
 */

import { TX } from './textos.js';

/**
 * Dibuja la portada del área Generar con las tarjetas de opciones.
 * @param {Element} raiz - Contenedor raíz.
 * @param {object} estado - Estado actual del controlador ({ fase: 'portada', opciones }).
 * @param {object} controlador - Controlador de generación.
 * @param {object} [ctx] - Contexto de la aplicación.
 */
export function dibujarPortada(raiz, estado, controlador, ctx) {
  const doc = raiz?.ownerDocument ?? globalThis.document;

  const contenedor = doc.createElement('div');
  contenedor.setAttribute('data-generar', 'fase');
  contenedor.setAttribute('data-fase', 'portada');
  contenedor.setAttribute('data-valor', 'portada');
  contenedor.classList.add('generar-pantalla', 'generar-portada');

  // Cabecera
  const cabecera = doc.createElement('header');
  cabecera.classList.add('generar-cabecera');

  const titulo = doc.createElement('h1');
  titulo.classList.add('generar-titulo-pantalla');
  titulo.textContent = TX.portada.titulo;

  const subtitulo = doc.createElement('p');
  subtitulo.classList.add('generar-subtitulo-pantalla');
  subtitulo.textContent = TX.portada.subtitulo;

  cabecera.append(titulo, subtitulo);

  // Parrilla de tarjetas
  const rejilla = doc.createElement('div');
  rejilla.classList.add('generar-tarjetas-rejilla');

  const campanaActiva = typeof controlador?.abrirCampana === 'function' || !controlador?.opcionesEjemplo;

  // Definición de las tarjetas
  const tarjetasDef = [
    {
      id: 'sorprendeme',
      estado: 'activo',
      titulo: TX.portada.sorprendemeTitulo,
      desc: TX.portada.sorprendemeDesc,
      accion: () => controlador?.abrirSorprendeme?.(),
    },
    {
      id: 'a-mi-gusto',
      estado: 'activo',
      titulo: TX.portada.aMiGustoTitulo,
      desc: TX.portada.aMiGustoDesc,
      accion: () => controlador?.abrirAMiGusto?.(),
    },
    {
      id: 'campana',
      estado: campanaActiva ? 'activo' : 'en_construccion',
      titulo: TX.portada.campanaTitulo,
      desc: TX.portada.campanaDesc,
      ...(campanaActiva
        ? { accion: () => controlador?.abrirCampana?.() }
        : { cinta: TX.comun.enConstruccion }),
    },
    {
      id: 'biblioteca',
      estado: 'en_construccion',
      titulo: TX.portada.bibliotecaTitulo,
      desc: TX.portada.bibliotecaDesc,
      cinta: TX.comun.enConstruccion,
    },
    {
      id: 'libro',
      estado: 'en_construccion',
      titulo: TX.portada.libroTitulo,
      desc: TX.portada.libroDesc,
      cinta: TX.comun.enConstruccion,
    },
  ];

  for (const item of tarjetasDef) {
    const tarjeta = doc.createElement('button');
    tarjeta.type = 'button';
    tarjeta.setAttribute('data-generar', 'tarjeta');
    tarjeta.setAttribute('data-id', item.id);
    tarjeta.setAttribute('data-estado', item.estado);
    tarjeta.classList.add('generar-tarjeta');

    if (item.estado === 'en_construccion') {
      tarjeta.setAttribute('aria-disabled', 'true');
      tarjeta.classList.add('generar-tarjeta-construccion');

      const cinta = doc.createElement('span');
      cinta.classList.add('generar-cinta');
      cinta.textContent = item.cinta;
      tarjeta.append(cinta);
    } else {
      tarjeta.classList.add('generar-tarjeta-activa');
      if (item.accion) {
        tarjeta.addEventListener('click', () => {
          item.accion();
        });
      }
    }

    const tarjetaTitulo = doc.createElement('h2');
    tarjetaTitulo.classList.add('generar-tarjeta-titulo');
    tarjetaTitulo.textContent = item.titulo;

    const tarjetaDesc = doc.createElement('p');
    tarjetaDesc.classList.add('generar-tarjeta-desc');
    tarjetaDesc.textContent = item.desc;

    tarjeta.append(tarjetaTitulo, tarjetaDesc);
    rejilla.append(tarjeta);
  }

  contenedor.append(cabecera, rejilla);
  raiz.replaceChildren(contenedor);
}

/**
 * Dibuja la fase de carga inicial.
 */
export function dibujarCargando(raiz, estado, controlador, ctx) {
  const doc = raiz?.ownerDocument ?? globalThis.document;

  const contenedor = doc.createElement('div');
  contenedor.setAttribute('data-generar', 'fase');
  contenedor.setAttribute('data-fase', 'cargando');
  contenedor.setAttribute('data-valor', 'cargando');
  contenedor.classList.add('generar-pantalla', 'generar-cargando-contenedor');

  const mensaje = doc.createElement('p');
  mensaje.setAttribute('data-generar', 'cargando');
  mensaje.classList.add('generar-cargando');
  mensaje.textContent = TX.comun.cargando;

  contenedor.append(mensaje);
  raiz.replaceChildren(contenedor);
}

/**
 * Dibuja el aviso de generador apagado (móvil / sin servidor local).
 */
export function dibujarSinServidor(raiz, estado, controlador, ctx) {
  const doc = raiz?.ownerDocument ?? globalThis.document;

  const contenedor = doc.createElement('div');
  contenedor.setAttribute('data-generar', 'fase');
  contenedor.setAttribute('data-fase', 'sin_servidor');
  contenedor.setAttribute('data-valor', 'sin_servidor');
  contenedor.classList.add('generar-pantalla', 'generar-sin-servidor');

  const aviso = doc.createElement('div');
  aviso.setAttribute('data-generar', 'aviso-sin-servidor');
  aviso.classList.add('generar-aviso-bloque');

  const titulo = doc.createElement('h2');
  titulo.classList.add('generar-aviso-titulo');
  titulo.textContent = TX.sinServidor.titulo;

  const texto = doc.createElement('p');
  texto.classList.add('generar-aviso-texto');
  texto.textContent = estado?.mensaje || TX.sinServidor.mensaje;

  const botonReintentar = doc.createElement('button');
  botonReintentar.type = 'button';
  botonReintentar.setAttribute('data-generar', 'boton');
  botonReintentar.setAttribute('data-accion', 'reintentar');
  botonReintentar.classList.add('generar-boton', 'generar-boton-secundario');
  botonReintentar.textContent = TX.comun.reintentar;
  botonReintentar.addEventListener('click', () => {
    controlador?.iniciar?.();
  });

  aviso.append(titulo, texto, botonReintentar);
  contenedor.append(aviso);
  raiz.replaceChildren(contenedor);
}

/**
 * Dibuja el aviso de falta de Python o generador CLI en el PC.
 */
export function dibujarSinPython(raiz, estado, controlador, ctx) {
  const doc = raiz?.ownerDocument ?? globalThis.document;

  const contenedor = doc.createElement('div');
  contenedor.setAttribute('data-generar', 'fase');
  contenedor.setAttribute('data-fase', 'sin_python');
  contenedor.setAttribute('data-valor', 'sin_python');
  contenedor.classList.add('generar-pantalla', 'generar-sin-python');

  const aviso = doc.createElement('div');
  aviso.setAttribute('data-generar', 'aviso-sin-python');
  aviso.classList.add('generar-aviso-bloque');

  const titulo = doc.createElement('h2');
  titulo.classList.add('generar-aviso-titulo');
  titulo.textContent = TX.sinPython.titulo;

  const texto = doc.createElement('p');
  texto.classList.add('generar-aviso-texto');
  texto.textContent = estado?.mensaje || TX.sinPython.mensaje;

  const botonReintentar = doc.createElement('button');
  botonReintentar.type = 'button';
  botonReintentar.setAttribute('data-generar', 'boton');
  botonReintentar.setAttribute('data-accion', 'reintentar');
  botonReintentar.classList.add('generar-boton', 'generar-boton-secundario');
  botonReintentar.textContent = TX.comun.reintentar;
  botonReintentar.addEventListener('click', () => {
    controlador?.iniciar?.();
  });

  aviso.append(titulo, texto, botonReintentar);
  contenedor.append(aviso);
  raiz.replaceChildren(contenedor);
}

/**
 * Dibuja la fase de error de generación.
 */
export function dibujarError(raiz, estado, controlador, ctx) {
  const doc = raiz?.ownerDocument ?? globalThis.document;

  const contenedor = doc.createElement('div');
  contenedor.setAttribute('data-generar', 'fase');
  contenedor.setAttribute('data-fase', 'error');
  contenedor.setAttribute('data-valor', 'error');
  contenedor.classList.add('generar-pantalla', 'generar-error-pantalla');

  const aviso = doc.createElement('div');
  aviso.setAttribute('data-generar', 'error');
  aviso.classList.add('generar-aviso-error');

  const titulo = doc.createElement('h2');
  titulo.classList.add('generar-aviso-titulo');
  titulo.textContent = TX.error.titulo;

  const texto = doc.createElement('p');
  texto.classList.add('generar-aviso-texto');
  texto.textContent = estado?.mensaje || TX.error.generico;

  const filaBotones = doc.createElement('div');
  filaBotones.classList.add('generar-botones-fila');

  const botonVolver = doc.createElement('button');
  botonVolver.type = 'button';
  botonVolver.setAttribute('data-generar', 'boton');
  botonVolver.setAttribute('data-accion', 'volver');
  botonVolver.classList.add('generar-boton', 'generar-boton-secundario');
  botonVolver.textContent = TX.error.botonVolver;
  botonVolver.addEventListener('click', () => {
    controlador?.volver?.();
  });

  const botonReintentar = doc.createElement('button');
  botonReintentar.type = 'button';
  botonReintentar.setAttribute('data-generar', 'boton');
  botonReintentar.setAttribute('data-accion', 'reintentar');
  botonReintentar.classList.add('generar-boton', 'generar-boton-principal');
  botonReintentar.textContent = TX.error.botonReintentar;
  botonReintentar.addEventListener('click', () => {
    if (estado?.volverA === 'formulario' || estado?.volverA === 'campana_formulario') {
      controlador?.generar?.();
    } else {
      controlador?.iniciar?.();
    }
  });

  filaBotones.append(botonVolver, botonReintentar);
  aviso.append(titulo, texto, filaBotones);
  contenedor.append(aviso);
  raiz.replaceChildren(contenedor);
}
