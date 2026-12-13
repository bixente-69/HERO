/**
 * 12_CAMPANAS/pantalla/pueblo_vista.js
 * Vista del Pueblo de Campaña (A8g · Parte B2).
 * Muestra el descanso y restauración de PC, PM y hechizos devueltos,
 * estado de las tiendas del pueblo y botón para seguir a la siguiente misión o finalizar.
 */

import { hayTiendas } from '../logica/pueblo.js';
import { resumenTaberna } from '../logica/taberna.js';
import { siguienteMision } from '../logica/avance.js';
import { dibujarTiendas } from './tiendas_vista.js';

export const TXB2 = {
  tituloVista: 'El pueblo',
  cargando: 'Llegando al pueblo…',
  errorCargar: 'No se pudo cargar la vista del pueblo.',
  subtitulo: 'Descanso y recuperación para los héroes de la campaña.',
  seccionRecuperacion: 'Estado de los héroes tras el descanso',
  seccionTaberna: 'Taberna: quién sigue',
  elegirSustituto: 'Elegir sustituto para la siguiente misión',
  etiquetaPc: 'Puntos de Cuerpo (PC)',
  etiquetaPm: 'Puntos de Mente (PM)',
  hechizosDevueltos: (n) => `Hechizos devueltos: ${n ?? 0}`,
  seccionTiendas: 'Tiendas del pueblo',
  tiendasPronto: 'Tiendas: llegarán pronto',
  tiendasDetalle: 'Los mercaderes y artesanos abrirán sus puestos en próximas aventuras.',
  seguirSiguiente: 'Seguir con la misión siguiente',
  terminarCampana: 'Terminar la campaña',
  avanzando: 'Avanzando en la campaña…',
  errorAvanzar: 'No se pudo avanzar en la campaña.',
  volverLibro: 'Volver al libro de campaña',
};

function asegurarEstilos(doc) {
  const head = doc?.head || doc?.defaultView?.document?.head || (typeof document !== 'undefined' ? document?.head : null);
  if (!head) return;
  const yaExiste = Array.from(head.children || []).some(
    (hijo) => hijo.getAttribute?.('id') === 'campanas-fin-estilo' || hijo.id === 'campanas-fin-estilo'
  );
  if (!yaExiste) {
    const link = doc.createElement('link');
    link.setAttribute('rel', 'stylesheet'); link.setAttribute('id', 'campanas-fin-estilo');
    link.id = 'campanas-fin-estilo'; link.setAttribute('href', new URL('./fin.css', import.meta.url).href); head.append(link);
  }
  const tiendaExiste = Array.from(head.children || []).some((hijo) => hijo.getAttribute?.('id') === 'campanas-tiendas-estilo');
  if (!tiendaExiste) {
    const tiendas = doc.createElement('link');
    tiendas.setAttribute('rel', 'stylesheet'); tiendas.setAttribute('id', 'campanas-tiendas-estilo');
    tiendas.setAttribute('href', new URL('./tiendas.css', import.meta.url).href); head.append(tiendas);
  }
}

function obtenerNombreHeroe(pj, heroeId) {
  if (pj?.nombre && typeof pj.nombre === 'string') return pj.nombre;
  const id = heroeId || '';
  let limpio = id.replace(/^(pj_|heroe_)/, '').replace(/_\d+$/, '').replace(/_/g, ' ').trim();
  if (!limpio) return 'Héroe';
  return limpio.charAt(0).toUpperCase() + limpio.slice(1);
}

/**
 * Dibuja la pantalla del Pueblo de Campaña.
 * @param {Element|object} raiz - Contenedor DOM donde montar la vista.
 * @param {object} contexto - { doc, controlador, ctx, navegar, parametros }.
 * @returns {{ desmontar: Function }}
 */
export function dibujarPueblo(raiz, contexto = {}) {
  const doc = contexto.doc ?? raiz?.ownerDocument ?? globalThis.document;
  const controlador = contexto.controlador;
  const ctx = contexto.ctx;
  const navegar = contexto.navegar ?? ctx?.navegar ?? (() => {});

  const params = typeof contexto.parametros === 'function'
    ? contexto.parametros()
    : (contexto.parametros ?? (typeof ctx?.parametros === 'function' ? ctx.parametros() : {}));
  const libroId = params?.libro ?? params?.id ?? null;

  asegurarEstilos(doc);

  let desmontado = false;
  let estadoVista = 'cargando';
  let mensajeError = '';
  let libroDoc = null;
  let campanaDoc = null;
  let personajes = [];
  let informe = [];
  let procesandoAvance = false;
  let catalogoTiendas = null;
  let datosTiendas = null;

  function ir(areaDestino, subDestino) {
    try {
      navegar(areaDestino, subDestino);
    } catch (_) {
      try {
        navegar(areaDestino, { sub: subDestino });
      } catch (_) {}
    }
  }

  async function cargar() {
    try {
      if (!controlador || !libroId) {
        estadoVista = 'error';
        mensajeError = TXB2.errorCargar;
        render();
        return;
      }

      libroDoc = await controlador.libro(libroId);
      if (!libroDoc || libroDoc.ok === false) {
        estadoVista = 'error';
        mensajeError = libroDoc?.texto || TXB2.errorCargar;
        render();
        return;
      }

      if (libroDoc.campana_id) {
        try {
          campanaDoc = await controlador.campana(libroDoc.campana_id);
        } catch (_) {}
      }

      const estadoPrevio = libroDoc.estado;
      // Si el libro está en fase 'pueblo', ejecutar el descanso mediante controlador.pueblo
      if (libroDoc.fase === 'pueblo') {
        try {
          const resPueblo = await controlador.pueblo(libroId);
          if (resPueblo?.ok) {
            libroDoc = resPueblo.libro ?? libroDoc;
            if (estadoPrevio === 'terminada') {
              libroDoc.estado = 'terminada';
            }
            personajes = resPueblo.personajes ?? [];
            informe = resPueblo.informe ?? [];
          } else {
            personajes = await controlador.personajes(libroId);
          }
        } catch (_) {
          personajes = await controlador.personajes(libroId);
        }
      } else {
        try {
          personajes = await controlador.personajes(libroId);
        } catch (_) {
          personajes = [];
        }
      }

      if (!Array.isArray(personajes)) personajes = [];
      catalogoTiendas = controlador.catalogoEquipo?.() ?? null;
      datosTiendas = await controlador.datosTiendas?.() ?? {};

      // Si no hay informe previo (ej. al recargar la pantalla con fase ya en listo),
      // construir balance con los héroes activos
      if (informe.length === 0 && Array.isArray(libroDoc.heroes)) {
        const activos = libroDoc.heroes.filter((h) => h.estado === 'activo');
        for (const h of activos) {
          const pj = personajes.find((p) => p.id === h.personaje);
          const pcActual = pj?.caracteristicas?.actuales?.pc ?? pj?.pc ?? 0;
          const pcMax = pj?.caracteristicas?.actuales?.pc_max ?? pj?.pc_max ?? pcActual;
          const pmActual = pj?.caracteristicas?.actuales?.pm ?? pj?.pm ?? 0;
          const pmMax = pj?.caracteristicas?.actuales?.pm_max ?? pj?.pm_max ?? pmActual;
          informe.push({
            personaje: h.personaje,
            pc: { antes: pcActual, despues: pcMax },
            pm: { antes: pmActual, despues: pmMax },
            hechizos_devueltos: 0,
          });
        }
      }

      estadoVista = 'listo';
    } catch (err) {
      estadoVista = 'error';
      mensajeError = err?.message || TXB2.errorCargar;
    }

    if (!desmontado) {
      render();
    }
  }

  async function ejecutarSeguirOTerminar(esFinCampana, destinoJugar = null) {
    if (procesandoAvance || !controlador || !libroId) return;
    procesandoAvance = true;
    render();

    try {
      if (esFinCampana) {
        ir('campanas', `libro/${libroId}/final`);
      } else {
        if (typeof controlador.seguir === 'function') {
          try {
            await controlador.seguir(libroId);
          } catch (_) {}
        }
        // Taberna: el botón «Elegir sustituto» avanza igual y abre «Quién juega» de la misión siguiente.
        if (destinoJugar) ir('jugar', destinoJugar);
        else ir('campanas', `libro/${libroId}`);
      }
    } catch (err) {
      procesandoAvance = false;
      mensajeError = err?.message || TXB2.errorAvanzar;
      render();
    }
  }

  function render() {
    if (desmontado || !raiz) return;

    const cont = doc.createElement('div');
    cont.setAttribute('data-campanas', 'raiz');
    cont.setAttribute('data-vista', 'pueblo');
    cont.className = 'camp-pueblo-vista';

    if (estadoVista === 'cargando') {
      const pCargando = doc.createElement('p');
      pCargando.className = 'camp-pueblo-cargando';
      pCargando.textContent = TXB2.cargando;
      cont.append(pCargando);
      raiz.replaceChildren(cont);
      return;
    }

    if (estadoVista === 'error') {
      const divError = doc.createElement('div');
      divError.setAttribute('data-zona', 'avisos');
      divError.className = 'camp-pueblo-aviso camp-pueblo-aviso-error';

      const pErr = doc.createElement('p');
      pErr.textContent = mensajeError || TXB2.errorCargar;

      const btnVolver = doc.createElement('button');
      btnVolver.type = 'button';
      btnVolver.setAttribute('type', 'button');
      btnVolver.setAttribute('data-accion', 'volver-libro');
      btnVolver.className = 'camp-pueblo-btn camp-pueblo-btn-volver';
      btnVolver.textContent = TXB2.volverLibro;
      btnVolver.addEventListener('click', () => {
        ir('campanas', `libro/${libroId}`);
      });

      divError.append(pErr, btnVolver);
      cont.append(divError);
      raiz.replaceChildren(cont);
      return;
    }

    // 1. Cabecera
    const cabecera = doc.createElement('header');
    cabecera.className = 'camp-pueblo-cabecera';

    const h1 = doc.createElement('h1');
    h1.className = 'camp-pueblo-titulo';
    h1.textContent = TXB2.tituloVista;

    const pSub = doc.createElement('p');
    pSub.className = 'camp-pueblo-subtitulo';
    pSub.textContent = TXB2.subtitulo;

    cabecera.append(h1, pSub);
    cont.append(cabecera);

    // 2. Sección Informe de Recuperación
    const secInforme = doc.createElement('section');
    secInforme.setAttribute('data-zona', 'informe-pueblo');
    secInforme.className = 'camp-pueblo-seccion-informe';

    const h2Informe = doc.createElement('h2');
    h2Informe.textContent = TXB2.seccionRecuperacion;
    secInforme.append(h2Informe);

    const gridHeroes = doc.createElement('div');
    gridHeroes.className = 'camp-pueblo-grid-heroes';

    for (const item of informe) {
      const pj = personajes.find((p) => p.id === item.personaje) || null;
      const nombreHeroe = obtenerNombreHeroe(pj, item.personaje);

      const art = doc.createElement('article');
      art.setAttribute('data-zona', 'heroe-pueblo');
      art.setAttribute('data-heroe', item.personaje || '');
      art.className = 'camp-pueblo-heroe-tarjeta';

      // Nombre del héroe
      const h3Nom = doc.createElement('h3');
      h3Nom.className = 'camp-pueblo-heroe-nombre';
      h3Nom.textContent = nombreHeroe;
      art.append(h3Nom);

      // Balance PC antes/después
      const divPc = doc.createElement('div');
      divPc.setAttribute('data-campo', 'pc');
      divPc.className = 'camp-pueblo-recurso camp-pueblo-recurso-pc';

      const rotuloPc = doc.createElement('span');
      rotuloPc.className = 'camp-pueblo-recurso-etiqueta';
      rotuloPc.textContent = `${TXB2.etiquetaPc}: ${item.pc?.antes ?? 0} → ${item.pc?.despues ?? 0}`;

      const barraWrapPc = doc.createElement('div');
      barraWrapPc.className = 'camp-pueblo-barra-contenedor';

      const barraPc = doc.createElement('div');
      barraPc.className = 'camp-pueblo-barra camp-pueblo-barra-pc';
      const pctPc = item.pc?.despues > 0 ? Math.min(100, Math.round(((item.pc?.despues ?? 0) / (item.pc?.despues ?? 1)) * 100)) : 100;
      barraPc.setAttribute('style', `width: ${pctPc}%`);
      barraWrapPc.append(barraPc);

      divPc.append(rotuloPc, barraWrapPc);
      art.append(divPc);

      // Balance PM antes/después
      const divPm = doc.createElement('div');
      divPm.setAttribute('data-campo', 'pm');
      divPm.className = 'camp-pueblo-recurso camp-pueblo-recurso-pm';

      const rotuloPm = doc.createElement('span');
      rotuloPm.className = 'camp-pueblo-recurso-etiqueta';
      rotuloPm.textContent = `${TXB2.etiquetaPm}: ${item.pm?.antes ?? 0} → ${item.pm?.despues ?? 0}`;

      const barraWrapPm = doc.createElement('div');
      barraWrapPm.className = 'camp-pueblo-barra-contenedor';

      const barraPm = doc.createElement('div');
      barraPm.className = 'camp-pueblo-barra camp-pueblo-barra-pm';
      const pctPm = item.pm?.despues > 0 ? Math.min(100, Math.round(((item.pm?.despues ?? 0) / (item.pm?.despues ?? 1)) * 100)) : 100;
      barraPm.setAttribute('style', `width: ${pctPm}%`);
      barraWrapPm.append(barraPm);

      divPm.append(rotuloPm, barraWrapPm);
      art.append(divPm);

      // Hechizos devueltos
      const divHechizos = doc.createElement('div');
      divHechizos.setAttribute('data-campo', 'hechizos-devueltos');
      divHechizos.className = 'camp-pueblo-hechizos';

      const pHechizos = doc.createElement('p');
      pHechizos.textContent = TXB2.hechizosDevueltos(item.hechizos_devueltos ?? 0);
      divHechizos.append(pHechizos);
      art.append(divHechizos);

      gridHeroes.append(art);
    }

    secInforme.append(gridHeroes);
    cont.append(secInforme);

    // 2b. Taberna: quién sigue y si hay un hueco que cubrir en la siguiente misión
    const resumenTab = resumenTaberna(libroDoc, personajes);
    const secTaberna = doc.createElement('section');
    secTaberna.setAttribute('data-zona', 'taberna');
    secTaberna.setAttribute('data-hueco', resumenTab.hayHueco ? 'si' : 'no');
    secTaberna.className = 'camp-pueblo-seccion-taberna';
    const h2Taberna = doc.createElement('h2');
    h2Taberna.textContent = TXB2.seccionTaberna;
    const pTaberna = doc.createElement('p');
    pTaberna.className = 'camp-pueblo-taberna-texto';
    pTaberna.textContent = resumenTab.texto;
    const listaTaberna = doc.createElement('ul');
    listaTaberna.className = 'camp-pueblo-taberna-lista';
    for (const h of resumenTab.heroes) {
      const li = doc.createElement('li');
      li.setAttribute('data-heroe', h.id || '');
      li.setAttribute('data-estado', h.estado);
      li.textContent = h.texto;
      listaTaberna.append(li);
    }
    secTaberna.append(h2Taberna, pTaberna, listaTaberna);
    // Botón «Elegir sustituto»: solo si hay hueco y queda una misión; abre «Quién juega» de la siguiente.
    const ordenSiguiente = siguienteMision(libroDoc);
    if (resumenTab.hayHueco && ordenSiguiente != null && libroDoc?.estado !== 'terminada') {
      const btnSustituto = doc.createElement('button');
      btnSustituto.type = 'button';
      btnSustituto.className = 'camp-pueblo-btn';
      btnSustituto.setAttribute('data-accion', 'elegir-sustituto');
      btnSustituto.textContent = TXB2.elegirSustituto;
      btnSustituto.disabled = procesandoAvance;
      btnSustituto.addEventListener('click', () => {
        ejecutarSeguirOTerminar(false, `nueva/campana/${libroId}/${ordenSiguiente}`);
      });
      secTaberna.append(btnSustituto);
    }
    cont.append(secTaberna);

    // 3. Bloque «Tiendas: llegarán pronto»
    const secTiendas = doc.createElement('section');
    secTiendas.setAttribute('data-zona', 'tiendas');
    secTiendas.className = 'camp-pueblo-seccion-tiendas';

    const h2Tiendas = doc.createElement('h2');
    h2Tiendas.textContent = TXB2.seccionTiendas;

    const divTiendasContenido = doc.createElement('div');
    divTiendasContenido.className = 'camp-pueblo-tiendas-caja';

    const pTiendasRotulo = doc.createElement('strong');
    pTiendasRotulo.className = 'camp-pueblo-tiendas-rotulo';
    pTiendasRotulo.textContent = TXB2.tiendasPronto;

    const pTiendasDetalle = doc.createElement('p');
    pTiendasDetalle.className = 'camp-pueblo-tiendas-detalle';
    pTiendasDetalle.textContent = TXB2.tiendasDetalle;

    divTiendasContenido.append(pTiendasRotulo, pTiendasDetalle);
    secTiendas.append(h2Tiendas, divTiendasContenido);
    const activosIds = new Set((libroDoc.heroes ?? []).filter((h) => h.estado === 'activo').map((h) => h.personaje ?? h.id));
    const activos = personajes.filter((p) => activosIds.has(p.id));
    if (hayTiendas(catalogoTiendas) && activos.length) {
      const vistaTiendas = dibujarTiendas(doc, {
        controlador, libroId, personajes: activos, catalogo: catalogoTiendas, datos: datosTiendas,
        urlGrafico: contexto.urlGrafico ?? ctx?.urlGrafico,
        urlMiniatura: contexto.urlMiniatura ?? ctx?.urlMiniatura,
        alActualizar(nuevos) {
          personajes = personajes.map((p) => nuevos.find((n) => n.id === p.id) ?? p);
        },
      });
      cont.append(vistaTiendas.elemento);
    } else {
      cont.append(secTiendas);
    }

    // 4. Botón «Seguir con la misión siguiente» / «Terminar la campaña»
    const secAcciones = doc.createElement('div');
    secAcciones.setAttribute('data-zona', 'acciones');
    secAcciones.className = 'camp-pueblo-acciones';

    // Determinar si la campaña está completada
    const proxMision = siguienteMision(libroDoc);
    const misiones = Array.isArray(libroDoc.misiones) ? libroDoc.misiones : [];
    const todasHechas = misiones.length > 0 && misiones.every((m) => m.estado === 'hecha');
    const esFinCampana = libroDoc.estado === 'terminada' || todasHechas || proxMision === null;

    const btnAccion = doc.createElement('button');
    btnAccion.type = 'button';
    btnAccion.setAttribute('type', 'button');
    btnAccion.className = 'camp-pueblo-btn camp-pueblo-btn-principal';

    if (esFinCampana) {
      btnAccion.setAttribute('data-accion', 'terminar-campana');
      btnAccion.textContent = procesandoAvance ? TXB2.avanzando : TXB2.terminarCampana;
    } else {
      btnAccion.setAttribute('data-accion', 'seguir-mision');
      btnAccion.textContent = procesandoAvance ? TXB2.avanzando : TXB2.seguirSiguiente;
    }

    if (procesandoAvance) {
      btnAccion.disabled = true;
      btnAccion.setAttribute('disabled', 'disabled');
    }

    btnAccion.addEventListener('click', () => {
      ejecutarSeguirOTerminar(esFinCampana);
    });

    secAcciones.append(btnAccion);
    cont.append(secAcciones);

    raiz.replaceChildren(cont);
  }

  cargar();

  return {
    desmontar() {
      desmontado = true;
      try {
        raiz.replaceChildren();
      } catch (_) {}
    },
  };
}
