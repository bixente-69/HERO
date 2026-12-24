/**
 * 12_CAMPANAS/pantalla/heroe_vista.js
 * Vista Héroe de Campaña (#campanas/libro/<libro>/heroe/<personaje>) · A8g B1.
 * Muestra la carta grande volteable (dibujarCarta), resumen (dibujarResumenHeroe),
 * equipo con miniaturas, oro, historial de misiones jugadas y enlace a la hoja completa.
 * Módulo ES puro, DOM por nodos y textContent, sin innerHTML con datos.
 */

import { TX, humanizarTexto } from './textos.js';
import { buscarEntrada, dibujarCarta, dibujarResumenHeroe, ponerHuecosAlDia } from '../../06_PERSONAJES/index.js';
import { nombreObjeto } from '../logica/nombre_objeto.js';
import { datosDeCarta, urlImagenCatalogo } from './datos_carta.js';
import { urlsKit } from '../../05_NUCLEO/src/urls_kit.js';

function asegurarEstilosCampanas(doc) {
  const head = doc?.head || doc?.defaultView?.document?.head || (typeof document !== 'undefined' ? document?.head : null);
  if (!head) return;
  const yaExiste = Array.from(head.children || []).some(
    (c) => c.getAttribute?.('id') === 'campanas-estilo' || c.id === 'campanas-estilo'
  );
  if (!yaExiste) {
    const link = doc.createElement('link');
    link.setAttribute('rel', 'stylesheet');
    link.setAttribute('id', 'campanas-estilo');
    link.id = 'campanas-estilo';
    link.setAttribute('href', new URL('./campanas.css', import.meta.url).href);
    head.append(link);
  }
}

function resolverUrlMiniatura(id, contexto) {
  if (!id) return null;
  if (typeof contexto?.urlMiniatura === 'function') {
    return contexto.urlMiniatura(id);
  }
  if (typeof contexto?.ctx?.urlMiniatura === 'function') {
    return contexto.ctx.urlMiniatura(id);
  }
  if (typeof id === 'string' && (id.startsWith('/') || id.startsWith('http'))) {
    return id;
  }
  const limpio = String(id).replace(/^miniaturas\//i, '').replace(/\.png$/i, '');
  return urlsKit.miniatura(limpio);
}

/**
 * Dibuja la vista de Hoja de héroe de la campaña (#campanas/libro/<libro>/heroe/<personaje>).
 * @param {Element|object} raiz - Contenedor DOM donde renderizar la vista.
 * @param {object} contexto - { doc, controlador, ctx, navegar, parametros }.
 * @returns {{ desmontar: Function, then: Function }}
 */
export function dibujarHeroe(raiz, contexto = {}) {
  const doc = contexto?.doc ?? raiz?.ownerDocument ?? globalThis.document;
  asegurarEstilosCampanas(doc);

  raiz.setAttribute('data-campanas', 'raiz');
  raiz.setAttribute('data-vista', 'heroe');

  let desmontado = false;

  const libroId =
    contexto?.parametros?.libro ||
    contexto?.ctx?.parametros?.()?.libro ||
    '';

  const personajeId =
    contexto?.parametros?.personaje ||
    contexto?.parametros?.id ||
    contexto?.ctx?.parametros?.()?.personaje ||
    '';

  const navegar = (destino, sub = '') => {
    if (typeof contexto?.navegar === 'function') {
      return contexto.navegar(destino, sub);
    }
    if (typeof contexto?.ctx?.navegar === 'function') {
      return contexto.ctx.navegar(destino, sub);
    }
  };

  const cargandoNodo = doc.createElement('p');
  cargandoNodo.setAttribute('data-zona', 'cargando');
  cargandoNodo.className = 'campanas-cargando';
  cargandoNodo.textContent = TX.heroe.cargando;
  raiz.replaceChildren(cargandoNodo);

  async function render() {
    if (desmontado) return;

    if (!libroId || !personajeId) {
      const errorNodo = doc.createElement('div');
      errorNodo.setAttribute('data-zona', 'error');
      errorNodo.className = 'campanas-error';
      errorNodo.textContent = TX.heroe.errorCargarHeroe;
      raiz.replaceChildren(errorNodo);
      return;
    }

    let libroDoc = null;
    let personajesDocs = [];

    try {
      if (contexto?.controlador?.libro) {
        libroDoc = await contexto.controlador.libro(libroId);
      }
      if (contexto?.controlador?.personajes) {
        personajesDocs = (await contexto.controlador.personajes(libroId)) ?? [];
      }
    } catch (err) {
      if (desmontado) return;
      const errorNodo = doc.createElement('div');
      errorNodo.setAttribute('data-zona', 'error');
      errorNodo.className = 'campanas-error';
      errorNodo.textContent = err?.message || TX.heroe.errorCargarHeroe;
      raiz.replaceChildren(errorNodo);
      return;
    }

    if (desmontado) return;

    const catalogo = contexto?.controlador?.catalogoEquipo?.() ?? contexto?.catalogo ?? {};
    const pj = ponerHuecosAlDia(personajesDocs.find((p) => p && p.id === personajeId), catalogo).personaje;
    if (!pj) {
      const errorNodo = doc.createElement('div');
      errorNodo.setAttribute('data-zona', 'error');
      errorNodo.className = 'campanas-error';
      errorNodo.textContent = TX.heroe.errorCargarHeroe;
      raiz.replaceChildren(errorNodo);
      return;
    }

    const fragmento = [];

    // Botón Volver al libro
    const navBarra = doc.createElement('nav');
    navBarra.className = 'campanas-nav';

    const btnVolver = doc.createElement('button');
    btnVolver.setAttribute('type', 'button');
    btnVolver.setAttribute('data-accion', 'volver-libro');
    btnVolver.className = 'btn btn-enlace';
    btnVolver.textContent = TX.heroe.volverLibro;
    btnVolver.addEventListener('click', () => {
      navegar('campanas', 'libro/' + libroId);
    });

    navBarra.append(btnVolver);
    fragmento.push(navBarra);

    // Cabecera con nombre del héroe y botón para abrir la hoja completa
    const cabecera = doc.createElement('header');
    cabecera.className = 'heroe-cabecera';

    const h1 = doc.createElement('h1');
    h1.textContent = pj.nombre || humanizarTexto(pj.id);
    cabecera.append(h1);

    const btnHojaCompleta = doc.createElement('button');
    btnHojaCompleta.setAttribute('type', 'button');
    btnHojaCompleta.setAttribute('data-accion', 'abrir-hoja-completa');
    btnHojaCompleta.className = 'btn btn-secundario';
    btnHojaCompleta.textContent = TX.heroe.abrirHojaCompleta;
    btnHojaCompleta.addEventListener('click', () => {
      navegar('personajes');
    });
    cabecera.append(btnHojaCompleta);

    fragmento.push(cabecera);

    // ----------------------------------------------------------------------
    // Carta grande volteable (dibujarCarta de 06_PERSONAJES)
    // ----------------------------------------------------------------------
    const cartaSec = doc.createElement('section');
    cartaSec.setAttribute('data-zona', 'carta-grande');
    cartaSec.className = 'carta-contenedor-centrado';

    const datosCarta = datosDeCarta(pj, catalogo);

    let ladoActual = 'anverso';
    const nodoCarta = dibujarCarta(doc, datosCarta, {
      urlImagen: urlImagenCatalogo,
      lado: ladoActual,
      onVoltear: (nuevoLado) => {
        ladoActual = nuevoLado;
      },
    });

    cartaSec.append(nodoCarta);
    fragmento.push(cartaSec);

    // ----------------------------------------------------------------------
    // Resumen de atributos y cifras (dibujarResumenHeroe de 06_PERSONAJES)
    // ----------------------------------------------------------------------
    const resumenSec = doc.createElement('section');
    resumenSec.setAttribute('data-zona', 'resumen');

    const nodoResumen = dibujarResumenHeroe(doc, pj, {
      urlImagen: (ruta) => resolverUrlMiniatura(ruta, contexto),
    });
    resumenSec.append(nodoResumen);
    fragmento.push(resumenSec);

    // ----------------------------------------------------------------------
    // Oro acumulado
    // ----------------------------------------------------------------------
    const oroVal = pj.oro ?? pj.cifras?.oro ?? 0;
    const oroDiv = doc.createElement('div');
    oroDiv.setAttribute('data-zona', 'oro');
    oroDiv.className = 'heroe-oro';
    oroDiv.textContent = TX.heroe.oro(oroVal);
    fragmento.push(oroDiv);

    // ----------------------------------------------------------------------
    // Equipo
    // ----------------------------------------------------------------------
    const equipoSec = doc.createElement('section');
    equipoSec.setAttribute('data-zona', 'equipo');

    const h2Equipo = doc.createElement('h2');
    h2Equipo.textContent = TX.heroe.equipoTitulo;
    equipoSec.append(h2Equipo);

    const equipoLista = Array.isArray(pj.equipo) ? pj.equipo : [];
    if (equipoLista.length === 0) {
      const sinEquipoP = doc.createElement('p');
      sinEquipoP.className = 'campanas-vacio';
      sinEquipoP.textContent = TX.heroe.sinEquipo;
      equipoSec.append(sinEquipoP);
    } else {
      const ulEquipo = doc.createElement('ul');
      ulEquipo.setAttribute('data-lista', 'equipo');
      ulEquipo.className = 'lista-equipo';

      for (const eq of equipoLista) {
        if (!eq) continue;
        const li = doc.createElement('li');

        const detFila = doc.createElement('div');
        detFila.className = 'equipo-item-detalles';

        const entrada = buscarEntrada(catalogo, eq.ref);
        const nombre = eq.nombre || nombreObjeto(eq.ref, catalogo);
        const urlImg = eq.miniatura || !entrada
          ? resolverUrlMiniatura(eq.miniatura || eq.ref, contexto)
          : urlImagenCatalogo(entrada.miniatura_estado === 'pendiente' ? null : entrada.miniatura);

        const respaldo = doc.createElement('div');
        respaldo.setAttribute('data-miniatura', 'respaldo');
        respaldo.className = 'avatar-miniatura carta-respaldo-miniatura';
        respaldo.textContent = nombre.slice(0, 2);

        if (urlImg) {
          respaldo.hidden = true;
          const img = doc.createElement('img');
          img.setAttribute('src', urlImg);
          img.setAttribute('alt', '');
          img.setAttribute('data-miniatura', 'imagen');
          img.className = 'avatar-miniatura';
          img.addEventListener('error', () => {
            img.hidden = true;
            respaldo.hidden = false;
          });
          detFila.append(img, respaldo);
        } else {
          detFila.append(respaldo);
        }

        const textos = doc.createElement('div');
        const nombreEq = doc.createElement('strong');
        nombreEq.textContent = `${nombre}${eq.cantidad > 1 ? ` ×${eq.cantidad}` : ''}`;
        textos.append(nombreEq);
        const textoCarta = entrada?.texto_carta || entrada?.efecto || entrada?.descripcion;
        if (textoCarta) {
          const p = doc.createElement('p');
          p.className = 'equipo-item-carta';
          p.textContent = textoCarta;
          textos.append(p);
        }
        detFila.append(textos);

        li.append(detFila);

        if (eq.equipado) {
          const badgeEq = doc.createElement('span');
          badgeEq.className = 'badge-equipado';
          badgeEq.textContent = TX.heroe.equipado;
          li.append(badgeEq);
        }

        ulEquipo.append(li);
      }
      equipoSec.append(ulEquipo);
    }

    fragmento.push(equipoSec);

    // ----------------------------------------------------------------------
    // Historial de misiones jugadas
    // ----------------------------------------------------------------------
    const historialSec = doc.createElement('section');
    historialSec.setAttribute('data-zona', 'historial-misiones');

    const h2Historial = doc.createElement('h2');
    h2Historial.textContent = TX.heroe.historialTitulo;
    historialSec.append(h2Historial);

    const misionesCampana = Array.isArray(libroDoc?.misiones) ? libroDoc.misiones : [];
    const misionesDelHeroe = misionesCampana.filter(
      (m) => Array.isArray(m?.participantes) && m.participantes.includes(pj.id)
    );

    if (misionesDelHeroe.length === 0) {
      const sinHistorialP = doc.createElement('p');
      sinHistorialP.className = 'campanas-vacio';
      sinHistorialP.textContent = TX.heroe.sinHistorial;
      historialSec.append(sinHistorialP);
    } else {
      const ulHistorial = doc.createElement('ul');
      ulHistorial.setAttribute('data-lista', 'historial');
      ulHistorial.className = 'lista-historial';

      for (const m of misionesDelHeroe) {
        const li = doc.createElement('li');

        const titMision = m.titulo || `Misión ${m.orden || 1}`;
        const resultadoTexto = m.resultado ? humanizarTexto(m.resultado) : 'Completada';
        const fechaStr = m.fecha ? ` (${m.fecha})` : '';

        li.textContent = `${titMision}: ${resultadoTexto}${fechaStr}`;
        ulHistorial.append(li);
      }
      historialSec.append(ulHistorial);
    }

    fragmento.push(historialSec);

    raiz.replaceChildren(...fragmento);
  }

  const resultado = {
    desmontar() {
      desmontado = true;
      raiz.replaceChildren();
    },
  };

  const promesaInicial = (async () => {
    try {
      await render();
    } catch (err) {
      if (!desmontado) {
        const errorNodo = doc.createElement('div');
        errorNodo.setAttribute('data-zona', 'error');
        errorNodo.className = 'campanas-error';
        errorNodo.textContent = err?.message || TX.heroe.errorCargarHeroe;
        raiz.replaceChildren(errorNodo);
      }
    }
    return resultado;
  })();

  promesaInicial.desmontar = resultado.desmontar;

  return promesaInicial;
}
