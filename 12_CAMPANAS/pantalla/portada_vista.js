/**
 * 12_CAMPANAS/pantalla/portada_vista.js
 * Vista Portada de Campaña (#campanas/<campana>) · A8g B1.
 * Muestra título, relato, lista de misiones, héroes sugeridos,
 * campo «Nombre de tu partida» y botón «Empezar la campaña».
 * Módulo ES puro, DOM por nodos y textContent, sin innerHTML con datos.
 */

import { TX, etiquetaGrupo, humanizarTexto } from './textos.js';
import { formatearFechaEspanola } from '../logica/libro.js';
import { urlsKit } from '../../05_NUCLEO/src/urls_kit.js';

function asegurarEstilosCampanas(doc) {
  const head = doc?.head
    || doc?.defaultView?.document?.head
    || (typeof document !== 'undefined' ? document?.head : null);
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

/**
 * Resuelve la URL de una miniatura usando urlsKit o la función inyectada.
 * @param {string} id - Identificador o ruta del elemento.
 * @param {object} [contexto] - Contexto con posible resolvedor urlMiniatura.
 * @returns {string|null} URL de la imagen.
 */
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
 * Dibuja la vista de Portada de una campaña (#campanas/<campana>).
 * @param {Element|object} raiz - Contenedor DOM donde renderizar la vista.
 * @param {object} contexto - { doc, controlador, ctx, navegar, parametros }.
 * @returns {{ desmontar: Function, then: Function }}
 */
export function dibujarPortada(raiz, contexto = {}) {
  const doc = contexto?.doc ?? raiz?.ownerDocument ?? globalThis.document;
  asegurarEstilosCampanas(doc);

  raiz.setAttribute('data-campanas', 'raiz');
  raiz.setAttribute('data-vista', 'portada');

  let desmontado = false;
  let avisoLocal = null;
  let confirmandoBorrar = false;

  // «‹ Volver» de la barra (decisión 142): si se estaba preguntando «¿borrar esta campaña?», un paso atrás cancela la pregunta; si no, la barra vuelve a la pantalla anterior.
  const bajaVolver = contexto?.ctx?.registrarPasoAtras?.(() => {
    if (desmontado || !confirmandoBorrar) return false;
    confirmandoBorrar = false;
    void render();
    return true;
  });

  const campanaId =
    contexto?.parametros?.campana ||
    contexto?.parametros?.id ||
    contexto?.ctx?.parametros?.()?.campana ||
    contexto?.ctx?.parametros?.()?.sub ||
    '';

  const navegar = (destino, sub = '') => {
    if (typeof contexto?.navegar === 'function') {
      return contexto.navegar(destino, sub);
    }
    if (typeof contexto?.ctx?.navegar === 'function') {
      const argumentos = typeof sub === 'string' ? { sub } : (sub ?? undefined);
      return contexto.ctx.navegar(destino, argumentos);
    }
  };

  const cargandoNodo = doc.createElement('p');
  cargandoNodo.setAttribute('data-zona', 'cargando');
  cargandoNodo.className = 'campanas-cargando';
  cargandoNodo.textContent = TX.portada.cargando;
  raiz.replaceChildren(cargandoNodo);

  async function render() {
    if (desmontado) return;

    if (!campanaId) {
      const errorNodo = doc.createElement('div');
      errorNodo.setAttribute('data-zona', 'error');
      errorNodo.className = 'campanas-error';
      errorNodo.textContent = TX.portada.errorCargarCampana;
      raiz.replaceChildren(errorNodo);
      return;
    }

    let campanaDoc = null;
    try {
      if (contexto?.controlador?.campana) {
        campanaDoc = await contexto.controlador.campana(campanaId);
      }
    } catch (err) {
      if (desmontado) return;
      const errorNodo = doc.createElement('div');
      errorNodo.setAttribute('data-zona', 'error');
      errorNodo.className = 'campanas-error';
      errorNodo.textContent = err?.message || TX.portada.errorCargarCampana;
      raiz.replaceChildren(errorNodo);
      return;
    }

    if (desmontado) return;

    if (!campanaDoc || campanaDoc.ok === false) {
      const errorNodo = doc.createElement('div');
      errorNodo.setAttribute('data-zona', 'error');
      errorNodo.className = 'campanas-error';
      errorNodo.textContent = campanaDoc?.texto || TX.portada.errorCargarCampana;
      raiz.replaceChildren(errorNodo);
      return;
    }

    if (campanaDoc.grupo === 'mias' && campanaDoc.misiones_redactadas === undefined) {
      try {
        const idx = await contexto?.controlador?.indice?.();
        const entrada = idx?.campanas?.find((c) => c && c.id === campanaDoc.id);
        if (entrada) {
          if (entrada.misiones_redactadas !== undefined) {
            campanaDoc.misiones_redactadas = entrada.misiones_redactadas;
          }
          if (campanaDoc.titulo_provisional === undefined && entrada.titulo_provisional !== undefined) {
            campanaDoc.titulo_provisional = entrada.titulo_provisional;
          }
          if (campanaDoc.hay_anterior === undefined && entrada.hay_anterior !== undefined) {
            campanaDoc.hay_anterior = entrada.hay_anterior;
          }
        }
      } catch (_) {}
    }

    const fragmento = [];

    const portadaLogica = campanaDoc?.imagenes?.portada;
    let portadaUrl = null;
    try { portadaUrl = contexto?.ctx?.urlGrafico?.(portadaLogica); } catch (_) {}
    const hero = doc.createElement('div');
    hero.setAttribute('data-zona', 'campana-portada-imagen');
    hero.className = 'campana-portada-imagen';
    if (portadaUrl) hero.style.backgroundImage = `url("${String(portadaUrl).replace(/["\\]/g, '\\$&')}")`;
    fragmento.push(hero);

    // Botón Volver
    const navBarra = doc.createElement('nav');
    navBarra.className = 'campanas-nav';

    const btnVolver = doc.createElement('button');
    btnVolver.setAttribute('type', 'button');
    btnVolver.setAttribute('data-accion', 'volver-lista');
    btnVolver.className = 'btn btn-enlace';
    btnVolver.textContent = TX.portada.volverLista;
    btnVolver.addEventListener('click', () => {
      navegar('campanas', '');
    });

    navBarra.append(btnVolver);
    fragmento.push(navBarra);

    // Encabezado
    const cabecera = doc.createElement('header');
    cabecera.className = 'campana-portada-cabecera';

    const badge = doc.createElement('span');
    badge.setAttribute('data-campo', 'grupo');
    badge.className = 'campana-badge';
    badge.textContent = etiquetaGrupo(campanaDoc.grupo);

    const h1 = doc.createElement('h1');
    h1.textContent = campanaDoc.titulo || 'Campaña';

    cabecera.append(badge, h1);
    fragmento.push(cabecera);

    // Mensaje de aviso de error local (si hubo un fallo al crear)
    if (avisoLocal) {
      const avisoDiv = doc.createElement('div');
      avisoDiv.setAttribute('data-zona', 'error');
      avisoDiv.className = 'campanas-error';
      avisoDiv.textContent = avisoLocal.texto || TX.portada.errorCrear;
      fragmento.push(avisoDiv);
    }

    // Estado de los textos y botones de redacción y libro (solo campañas «Mía»)
    if (campanaDoc.grupo === 'mias') {
      const secTextos = doc.createElement('section');
      secTextos.setAttribute('data-zona', 'estado-textos');
      secTextos.className = 'seccion-textos-propia';

      const estadoP = doc.createElement('p');
      estadoP.setAttribute('data-campo', 'estado-textos');
      estadoP.className = 'campana-estado-textos';

      const totalMisiones = Array.isArray(campanaDoc.misiones)
        ? campanaDoc.misiones.length
        : (Number.isInteger(campanaDoc.misiones) ? campanaDoc.misiones : 0);
      const redactadas = Number.isInteger(campanaDoc.misiones_redactadas)
        ? campanaDoc.misiones_redactadas
        : 0;

      estadoP.textContent = TX.portada.estadoTextos(redactadas, totalMisiones);
      secTextos.append(estadoP);

      const filaBotones = doc.createElement('div');
      filaBotones.className = 'campana-textos-acciones';

      const btnRedactar = doc.createElement('button');
      btnRedactar.setAttribute('type', 'button');
      btnRedactar.setAttribute('data-accion', 'redactar-textos');
      btnRedactar.className = 'btn btn-secundario';
      btnRedactar.textContent = TX.portada.redactarTextos;
      btnRedactar.addEventListener('click', () => {
        navegar('generar', 'redactar/' + campanaDoc.id);
      });

      const btnLibro = doc.createElement('button');
      btnLibro.setAttribute('type', 'button');
      btnLibro.setAttribute('data-accion', 'ver-libro-imprimir');
      btnLibro.className = 'btn btn-secundario';
      btnLibro.textContent = TX.portada.libroImprimir;
      btnLibro.addEventListener('click', () => {
        navegar('generar', 'libro/' + campanaDoc.id);
      });

      filaBotones.append(btnRedactar, btnLibro);
      secTextos.append(filaBotones);

      fragmento.push(secTextos);
    }

    // Relato (solo si viene en los datos y no está vacío)
    if (typeof campanaDoc.relato === 'string' && campanaDoc.relato.trim().length > 0) {
      const relatoSec = doc.createElement('section');
      relatoSec.setAttribute('data-zona', 'relato');
      relatoSec.className = 'campana-relato campana-prologo-ilustrado';
      const prologoLogico = campanaDoc?.imagenes?.prologo;
      let prologoUrl = null;
      try { prologoUrl = contexto?.ctx?.urlGrafico?.(prologoLogico); } catch (_) {}
      if (prologoUrl) relatoSec.style.backgroundImage = `linear-gradient(90deg,rgba(13,9,6,.96),rgba(13,9,6,.72)),url("${String(prologoUrl).replace(/["\\]/g, '\\$&')}")`;

      const relatoP = doc.createElement('p');
      relatoP.textContent = campanaDoc.relato.trim();

      relatoSec.append(relatoP);
      fragmento.push(relatoSec);
    }

    // Lista de misiones
    const misionesSec = doc.createElement('section');
    misionesSec.setAttribute('data-zona', 'misiones');
    misionesSec.className = 'seccion-misiones';

    const h2Misiones = doc.createElement('h2');
    h2Misiones.textContent = TX.portada.misionesTitulo;
    misionesSec.append(h2Misiones);

    const misiones = Array.isArray(campanaDoc.misiones) ? campanaDoc.misiones : [];
    if (misiones.length > 0) {
      const listaOl = doc.createElement('ol');
      listaOl.setAttribute('data-lista', 'misiones');
      listaOl.className = 'lista-misiones';

      for (const m of misiones) {
        if (!m) continue;
        const orden = Number.isInteger(m.orden) ? m.orden : 1;

        const li = doc.createElement('li');
        li.setAttribute('data-mision-orden', String(orden));

        const h4 = doc.createElement('h3');
        const titMision = m.titulo || `Misión ${orden}`;
        h4.textContent = `Misión ${orden}: ${titMision}`;

        li.append(h4);

        if (typeof m.resumen === 'string' && m.resumen.trim().length > 0) {
          const resP = doc.createElement('p');
          resP.className = 'campana-tarjeta-descripcion';
          resP.textContent = m.resumen.trim();
          li.append(resP);
        }

        listaOl.append(li);
      }
      misionesSec.append(listaOl);
    }
    fragmento.push(misionesSec);

    // Héroes sugeridos
    const heroesSugeridos = Array.isArray(campanaDoc.heroes_sugeridos) ? campanaDoc.heroes_sugeridos : [];
    if (heroesSugeridos.length > 0) {
      const heroesSec = doc.createElement('section');
      heroesSec.setAttribute('data-zona', 'heroes-sugeridos');
      heroesSec.className = 'seccion-heroes-sugeridos';

      const h2Heroes = doc.createElement('h2');
      h2Heroes.textContent = TX.portada.heroesSugeridosTitulo;
      heroesSec.append(h2Heroes);

      const filaHeroes = doc.createElement('div');
      filaHeroes.setAttribute('data-lista', 'heroes-sugeridos');
      filaHeroes.className = 'fila-heroes-sugeridos';

      for (const hRef of heroesSugeridos) {
        if (!hRef || typeof hRef !== 'string') continue;

        const itemDiv = doc.createElement('div');
        itemDiv.className = 'tarjeta-heroe-sugerido';

        const nombreLegible = humanizarTexto(hRef);
        const urlImg = resolverUrlMiniatura(hRef, contexto);

        const respaldo = doc.createElement('div');
        respaldo.setAttribute('data-miniatura', 'respaldo');
        respaldo.className = 'carta-respaldo';
        respaldo.textContent = nombreLegible.slice(0, 2).toUpperCase() || 'H';

        if (urlImg) {
          respaldo.hidden = true;
          const img = doc.createElement('img');
          img.setAttribute('src', urlImg);
          img.setAttribute('alt', `Miniatura de ${nombreLegible}`);
          img.setAttribute('data-miniatura', 'imagen');
          img.className = 'avatar-miniatura';
          img.addEventListener('error', () => {
            img.hidden = true;
            respaldo.hidden = false;
          });
          itemDiv.append(img, respaldo);
        } else {
          itemDiv.append(respaldo);
        }

        const nombreSpan = doc.createElement('span');
        nombreSpan.textContent = nombreLegible;
        itemDiv.append(nombreSpan);

        filaHeroes.append(itemDiv);
      }

      heroesSec.append(filaHeroes);
      fragmento.push(heroesSec);
    }

    // Formulario para empezar la campaña
    const empezarSec = doc.createElement('section');
    empezarSec.setAttribute('data-zona', 'empezar');
    empezarSec.className = 'seccion-empezar';

    const grupoCampo = doc.createElement('div');
    grupoCampo.className = 'campo-grupo';

    const etiquetaNombre = doc.createElement('label');
    etiquetaNombre.textContent = TX.portada.campoNombre;

    const inputNombre = doc.createElement('input');
    inputNombre.setAttribute('type', 'text');
    inputNombre.setAttribute('data-campo', 'nombre-partida');
    inputNombre.className = 'campo-texto';

    const fechaHoy = formatearFechaEspanola(new Date());
    inputNombre.value = TX.portada.nombreDefecto(campanaDoc.titulo, fechaHoy);

    grupoCampo.append(etiquetaNombre, inputNombre);

    const btnEmpezar = doc.createElement('button');
    btnEmpezar.setAttribute('type', 'button');
    btnEmpezar.setAttribute('data-accion', 'empezar-campana');
    btnEmpezar.className = 'btn btn-principal btn-grande';
    btnEmpezar.textContent = TX.portada.empezarCampana;

    btnEmpezar.addEventListener('click', async () => {
      btnEmpezar.disabled = true;
      btnEmpezar.textContent = TX.portada.creando;

      try {
        const nombrePartida = inputNombre.value.trim();
        const res = await contexto?.controlador?.crear?.(campanaDoc.id, nombrePartida);
        if (res && res.ok && res.libro?.id) {
          navegar('campanas', 'libro/' + res.libro.id);
        } else {
          avisoLocal = { tipo: 'error', texto: res?.texto || TX.portada.errorCrear };
          await render();
        }
      } catch (err) {
        avisoLocal = { tipo: 'error', texto: err?.message || TX.portada.errorCrear };
        await render();
      }
    });

    empezarSec.append(grupoCampo, btnEmpezar);
    fragmento.push(empezarSec);

    // Borrado de campaña propia (solo si el grupo es 'mias')
    if (campanaDoc.grupo === 'mias') {
      const borrarSec = doc.createElement('section');
      borrarSec.setAttribute('data-zona', 'borrar-propia');
      borrarSec.className = 'seccion-borrar-propia';

      if (!confirmandoBorrar) {
        const btnBorrar = doc.createElement('button');
        btnBorrar.setAttribute('type', 'button');
        btnBorrar.setAttribute('data-accion', 'borrar-propia');
        btnBorrar.className = 'btn btn-peligro';
        btnBorrar.textContent = TX.portada.borrarCampana;
        btnBorrar.addEventListener('click', () => {
          confirmandoBorrar = true;
          render();
        });
        borrarSec.append(btnBorrar);
      } else {
        const cajaConf = doc.createElement('div');
        cajaConf.setAttribute('data-zona', 'confirmar-borrar-propia');
        cajaConf.className = 'confirmar-borrar-caja';

        const pregP = doc.createElement('p');
        pregP.textContent = TX.portada.confirmarBorrarPregunta;

        const botonesConf = doc.createElement('div');
        botonesConf.className = 'confirmar-borrar-botones';

        const btnSi = doc.createElement('button');
        btnSi.setAttribute('type', 'button');
        btnSi.setAttribute('data-accion', 'confirmar-borrar-propia');
        btnSi.className = 'btn btn-peligro';
        btnSi.textContent = TX.portada.confirmarBorrarBtn;
        btnSi.addEventListener('click', async () => {
          btnSi.disabled = true;
          try {
            const res = await contexto?.controlador?.borrarPropia?.(campanaDoc.id);
            if (res && res.ok === false) {
              avisoLocal = { tipo: 'error', texto: res.texto || TX.portada.errorBorrar };
              confirmandoBorrar = false;
              await render();
            } else {
              try {
                if (typeof contexto?.ctx?.notificar === 'function') {
                  contexto.ctx.notificar(TX.portada.borradaExito);
                }
              } catch (_) {}
              navegar('campanas', '');
            }
          } catch (err) {
            avisoLocal = { tipo: 'error', texto: err?.message || TX.portada.errorBorrar };
            confirmandoBorrar = false;
            await render();
          }
        });

        const btnNo = doc.createElement('button');
        btnNo.setAttribute('type', 'button');
        btnNo.setAttribute('data-accion', 'cancelar-borrar-propia');
        btnNo.className = 'btn btn-secundario';
        btnNo.textContent = TX.portada.cancelarBorrarBtn;
        btnNo.addEventListener('click', () => {
          confirmandoBorrar = false;
          render();
        });

        botonesConf.append(btnSi, btnNo);
        cajaConf.append(pregP, botonesConf);
        borrarSec.append(cajaConf);
      }

      fragmento.push(borrarSec);
    }

    raiz.replaceChildren(...fragmento);
  }

  const resultado = {
    desmontar() {
      desmontado = true;
      if (typeof bajaVolver === 'function') bajaVolver();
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
        errorNodo.textContent = err?.message || TX.portada.errorCargarCampana;
        raiz.replaceChildren(errorNodo);
      }
    }
    return resultado;
  })();

  promesaInicial.desmontar = resultado.desmontar;

  return promesaInicial;
}
