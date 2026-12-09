/**
 * 12_CAMPANAS/pantalla/lista_vista.js
 * Vista Lista de Campañas (#campanas) · A8g B1.
 * Muestra «Tus campañas en curso» (con Continuar y Borrado en dos pasos)
 * y «Elegir una campaña» del catálogo.
 * Módulo ES puro, DOM por nodos y textContent, sin innerHTML con datos.
 */

import { TX, etiquetaGrupo } from './textos.js';
import { resumenDeCampana } from '../logica/avance.js';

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
 * Dibuja la vista de Lista de campañas (#campanas).
 * @param {Element|object} raiz - Contenedor DOM donde renderizar la vista.
 * @param {object} contexto - { doc, controlador, ctx, navegar, parametros }.
 * @returns {{ desmontar: Function, then: Function }}
 */
export function dibujarLista(raiz, contexto = {}) {
  const doc = contexto?.doc ?? raiz?.ownerDocument ?? globalThis.document;
  asegurarEstilosCampanas(doc);

  raiz.setAttribute('data-campanas', 'raiz');
  raiz.setAttribute('data-vista', 'lista');

  let desmontado = false;
  let confirmandoBorrarId = null;
  let avisoLocal = null;

  // «‹ Volver» de la barra (decisión 142): si se estaba preguntando «¿borrar?», un paso atrás cancela la pregunta; si no, la barra vuelve a la pantalla anterior.
  const bajaVolver = contexto?.ctx?.registrarPasoAtras?.(() => {
    if (desmontado || confirmandoBorrarId === null) return false;
    confirmandoBorrarId = null;
    void render();
    return true;
  });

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
  cargandoNodo.textContent = TX.lista.cargando;
  raiz.replaceChildren(cargandoNodo);

  async function render() {
    if (desmontado) return;

    let indiceDoc = null;
    let librosLista = [];

    try {
      if (contexto?.controlador?.indice) {
        indiceDoc = await contexto.controlador.indice();
      }
      if (contexto?.controlador?.libros) {
        librosLista = (await contexto.controlador.libros()) ?? [];
      }
    } catch (err) {
      if (desmontado) return;
      const errorNodo = doc.createElement('div');
      errorNodo.setAttribute('data-zona', 'error');
      errorNodo.className = 'campanas-error';
      errorNodo.textContent = err?.message || TX.comun.errorCarga;
      raiz.replaceChildren(errorNodo);
      return;
    }

    if (desmontado) return;

    if (indiceDoc && indiceDoc.ok === false) {
      const errorNodo = doc.createElement('div');
      errorNodo.setAttribute('data-zona', 'error');
      errorNodo.className = 'campanas-error';
      errorNodo.textContent = indiceDoc.texto || TX.comun.errorCarga;
      raiz.replaceChildren(errorNodo);
      return;
    }

    const campanasCatalogo = Array.isArray(indiceDoc?.campanas) ? indiceDoc.campanas : [];

    // Contenedor principal de la vista
    const fragmento = [];

    // Cabecera principal
    const cabecera = doc.createElement('header');
    cabecera.className = 'campanas-cabecera';

    const h1 = doc.createElement('h1');
    h1.textContent = TX.lista.titulo;
    cabecera.append(h1);

    // Botón para importar campaña desde archivo
    const zonaImportar = doc.createElement('div');
    zonaImportar.className = 'campana-importar-zona';

    const inputArchivo = doc.createElement('input');
    inputArchivo.setAttribute('type', 'file');
    inputArchivo.setAttribute('accept', '.json');
    inputArchivo.setAttribute('data-campo', 'archivo-campana');
    inputArchivo.hidden = true;

    const btnImportar = doc.createElement('button');
    btnImportar.setAttribute('type', 'button');
    btnImportar.setAttribute('data-accion', 'importar-campana');
    btnImportar.className = 'btn btn-secundario';
    btnImportar.textContent = TX.lista.abrirFichero;

    btnImportar.addEventListener('click', () => {
      try {
        inputArchivo.click();
      } catch (_) {}
    });

    inputArchivo.addEventListener('change', async () => {
      const archivo = inputArchivo.files?.[0];
      if (!archivo) return;

      const procesarContenido = async (textoJson) => {
        try {
          const sobre = typeof textoJson === 'string' ? JSON.parse(textoJson) : textoJson;
          const res = await contexto?.controlador?.importar?.(sobre);
          if (res && res.ok) {
            avisoLocal = { tipo: 'exito', texto: TX.lista.importarExito };
            await render();
            if (res.libro?.id) {
              navegar('campanas', 'libro/' + res.libro.id);
            }
          } else {
            avisoLocal = { tipo: 'error', texto: res?.texto || TX.lista.errorImportar };
            await render();
          }
        } catch (_) {
          avisoLocal = { tipo: 'error', texto: TX.lista.errorImportar };
          await render();
        }
      };

      if (typeof archivo.text === 'function') {
        try {
          const texto = await archivo.text();
          await procesarContenido(texto);
          return;
        } catch (_) {}
      }

      if (typeof FileReader !== 'undefined') {
        const lector = new FileReader();
        lector.onload = async () => {
          await procesarContenido(lector.result);
        };
        lector.onerror = async () => {
          avisoLocal = { tipo: 'error', texto: TX.lista.errorImportar };
          await render();
        };
        lector.readAsText(archivo);
      }
    });

    zonaImportar.append(inputArchivo, btnImportar);
    cabecera.append(zonaImportar);
    fragmento.push(cabecera);

    // Mensaje de aviso local (si existe)
    if (avisoLocal) {
      const avisoDiv = doc.createElement('div');
      avisoDiv.setAttribute('data-zona', avisoLocal.tipo === 'error' ? 'error' : 'aviso');
      avisoDiv.className = avisoLocal.tipo === 'error' ? 'campanas-error' : 'campanas-aviso';
      avisoDiv.textContent = avisoLocal.texto || '';
      fragmento.push(avisoDiv);
    }

    // ----------------------------------------------------------------------
    // Sección 1: Tus campañas en curso
    // ----------------------------------------------------------------------
    const secEnCurso = doc.createElement('section');
    secEnCurso.setAttribute('data-zona', 'campanas-en-curso');

    const h2EnCurso = doc.createElement('h2');
    h2EnCurso.textContent = TX.lista.enCursoTitulo;
    secEnCurso.append(h2EnCurso);

    if (librosLista.length === 0) {
      const vacioP = doc.createElement('p');
      vacioP.setAttribute('data-zona', 'vacio-en-curso');
      vacioP.className = 'campanas-vacio';
      vacioP.textContent = TX.lista.sinCampanasEnCurso;
      secEnCurso.append(vacioP);
    } else {
      const rejillaEnCurso = doc.createElement('div');
      rejillaEnCurso.setAttribute('data-lista', 'campanas-en-curso');
      rejillaEnCurso.className = 'campanas-grid';

      for (const l of librosLista) {
        if (!l || !l.id) continue;

        const campanaDoc = campanasCatalogo.find((c) => c && c.id === l.campana_id) || {};
        let personajesDocs = [];
        try {
          if (typeof contexto?.controlador?.personajes === 'function') {
            personajesDocs = (await contexto.controlador.personajes(l.id)) ?? [];
          }
        } catch (_) {}

        let resumen;
        try {
          resumen = resumenDeCampana(l, campanaDoc, personajesDocs);
        } catch (_) {
          resumen = {
            titulo: campanaDoc?.titulo || 'Campaña',
            nombre: l.nombre || 'Campaña',
            texto: `Misión ${l.actual || 1} · ${l.misiones?.length || 0} misiones`,
            heroes: [],
          };
        }

        const tarjeta = doc.createElement('article');
        tarjeta.setAttribute('data-campana-libro', l.id);
        tarjeta.className = 'campana-tarjeta';

        if (campanaDoc.imagenes?.portada) {
          let miniUrl = null;
          try { miniUrl = contexto?.ctx?.urlGrafico?.(campanaDoc.imagenes.portada); } catch (_) {}
          const mini = doc.createElement('div');
          mini.setAttribute('data-zona', 'campana-miniatura');
          mini.className = 'campana-miniatura';
          if (miniUrl) mini.style.backgroundImage = `url("${String(miniUrl).replace(/["\\]/g, '\\$&')}")`;
          tarjeta.append(mini);
        }

        const cuerpo = doc.createElement('div');
        cuerpo.className = 'campana-tarjeta-cuerpo';

        const h3 = doc.createElement('h3');
        h3.textContent = l.nombre || resumen.nombre || 'Campaña';

        const metaP = doc.createElement('p');
        metaP.className = 'campana-tarjeta-meta';
        metaP.textContent = resumen.texto || '';

        const heroesP = doc.createElement('p');
        heroesP.className = 'campana-tarjeta-heroes';
        if (Array.isArray(resumen.heroes) && resumen.heroes.length > 0) {
          heroesP.textContent = `Héroes: ${resumen.heroes.join(', ')}`;
        } else {
          heroesP.textContent = TX.libro.sinHeroes;
        }

        cuerpo.append(h3, metaP, heroesP);
        tarjeta.append(cuerpo);

        const accionesDiv = doc.createElement('div');
        accionesDiv.className = 'campana-acciones';

        function mostrarBotones() {
          accionesDiv.replaceChildren();

          const btnContinuar = doc.createElement('button');
          btnContinuar.setAttribute('type', 'button');
          btnContinuar.setAttribute('data-accion', 'continuar-campana');
          btnContinuar.className = 'btn btn-principal';
          btnContinuar.textContent = TX.lista.continuar;
          btnContinuar.addEventListener('click', () => {
            navegar('campanas', 'libro/' + l.id);
          });

          const btnBorrar = doc.createElement('button');
          btnBorrar.setAttribute('type', 'button');
          btnBorrar.setAttribute('data-accion', 'borrar-campana');
          btnBorrar.className = 'btn btn-secundario';
          btnBorrar.textContent = TX.lista.borrar;
          btnBorrar.addEventListener('click', () => {
            confirmandoBorrarId = l.id;
            mostrarConfirmacion();
          });

          accionesDiv.append(btnContinuar, btnBorrar);
        }

        function mostrarConfirmacion() {
          accionesDiv.replaceChildren();

          const cajaConf = doc.createElement('div');
          cajaConf.setAttribute('data-zona', 'confirmar-borrar');
          cajaConf.className = 'confirmar-borrar-caja';

          const pregP = doc.createElement('p');
          pregP.textContent = TX.lista.confirmarBorrarPregunta(l.nombre);

          const botonesConf = doc.createElement('div');
          botonesConf.className = 'confirmar-borrar-botones';

          const btnSi = doc.createElement('button');
          btnSi.setAttribute('type', 'button');
          btnSi.setAttribute('data-accion', 'confirmar-borrar');
          btnSi.className = 'btn btn-peligro';
          btnSi.textContent = TX.lista.confirmarBorradoBtn;
          btnSi.addEventListener('click', async () => {
            try {
              const res = await contexto?.controlador?.borrar?.(l.id);
              if (res && res.ok === false) {
                avisoLocal = { tipo: 'error', texto: res.texto || TX.lista.errorBorrar };
              } else {
                avisoLocal = null;
              }
            } catch (err) {
              avisoLocal = { tipo: 'error', texto: err?.message || TX.lista.errorBorrar };
            }
            confirmandoBorrarId = null;
            await render();
          });

          const btnNo = doc.createElement('button');
          btnNo.setAttribute('type', 'button');
          btnNo.setAttribute('data-accion', 'cancelar-borrar');
          btnNo.className = 'btn btn-secundario';
          btnNo.textContent = TX.lista.cancelarBorradoBtn;
          btnNo.addEventListener('click', () => {
            confirmandoBorrarId = null;
            mostrarBotones();
          });

          botonesConf.append(btnSi, btnNo);
          cajaConf.append(pregP, botonesConf);
          accionesDiv.append(cajaConf);
        }

        if (confirmandoBorrarId === l.id) {
          mostrarConfirmacion();
        } else {
          mostrarBotones();
        }

        tarjeta.append(accionesDiv);
        rejillaEnCurso.append(tarjeta);
      }

      secEnCurso.append(rejillaEnCurso);
    }
    fragmento.push(secEnCurso);

    // ----------------------------------------------------------------------
    // Sección 2: Elegir una campaña
    // ----------------------------------------------------------------------
    const secDisponibles = doc.createElement('section');
    secDisponibles.setAttribute('data-zona', 'campanas-disponibles');

    const h2Disponibles = doc.createElement('h2');
    h2Disponibles.textContent = TX.lista.disponiblesTitulo;
    secDisponibles.append(h2Disponibles);

    if (campanasCatalogo.length === 0) {
      const vacioDisponiblesP = doc.createElement('p');
      vacioDisponiblesP.textContent = TX.lista.sinCampanasDisponibles;
      secDisponibles.append(vacioDisponiblesP);
    } else {
      const rejillaDisponibles = doc.createElement('div');
      rejillaDisponibles.setAttribute('data-lista', 'campanas-disponibles');
      rejillaDisponibles.className = 'campanas-grid';

      for (const c of campanasCatalogo) {
        if (!c || !c.id) continue;

        const tarjeta = doc.createElement('article');
        tarjeta.setAttribute('data-campana-id', c.id);
        tarjeta.className = 'campana-tarjeta';

        if (c.imagenes?.portada) {
          let miniUrl = null;
          try { miniUrl = contexto?.ctx?.urlGrafico?.(c.imagenes.portada); } catch (_) {}
          const mini = doc.createElement('div');
          mini.setAttribute('data-zona', 'campana-miniatura');
          mini.className = 'campana-miniatura';
          if (miniUrl) mini.style.backgroundImage = `url("${String(miniUrl).replace(/["\\]/g, '\\$&')}")`;
          tarjeta.append(mini);
        }

        const cuerpo = doc.createElement('div');
        cuerpo.className = 'campana-tarjeta-cuerpo';

        const badge = doc.createElement('span');
        badge.setAttribute('data-campo', 'grupo');
        badge.className = 'campana-badge';
        badge.textContent = etiquetaGrupo(c.grupo);

        const h3 = doc.createElement('h3');
        h3.textContent = c.titulo || 'Campaña';

        const misionesSpan = doc.createElement('p');
        misionesSpan.setAttribute('data-campo', 'misiones');
        misionesSpan.className = 'campana-tarjeta-meta';
        const numMisiones = Number.isInteger(c.misiones) ? c.misiones : 0;
        misionesSpan.textContent = TX.lista.misionesContador(numMisiones);

        const descP = doc.createElement('p');
        descP.setAttribute('data-campo', 'descripcion');
        descP.className = 'campana-tarjeta-descripcion';
        descP.textContent = c.descripcion || '';

        cuerpo.append(badge, h3, misionesSpan, descP);
        tarjeta.append(cuerpo);

        const accionesDiv = doc.createElement('div');
        accionesDiv.className = 'campana-acciones';

        const btnVer = doc.createElement('button');
        btnVer.setAttribute('type', 'button');
        btnVer.setAttribute('data-accion', 'ver-campana');
        btnVer.className = 'btn btn-principal';
        btnVer.textContent = TX.lista.verCampana;
        btnVer.addEventListener('click', () => {
          navegar('campanas', c.id);
        });

        accionesDiv.append(btnVer);
        tarjeta.append(accionesDiv);

        rejillaDisponibles.append(tarjeta);
      }

      secDisponibles.append(rejillaDisponibles);
    }
    fragmento.push(secDisponibles);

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
        errorNodo.textContent = err?.message || TX.comun.errorInesperado;
        raiz.replaceChildren(errorNodo);
      }
    }
    return resultado;
  })();

  promesaInicial.desmontar = resultado.desmontar;

  return promesaInicial;
}
