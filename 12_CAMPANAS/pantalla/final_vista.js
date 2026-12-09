/**
 * 12_CAMPANAS/pantalla/final_vista.js
 * Vista Final de Campaña (A8g · Parte B2).
 * Muestra el epílogo narrativo, resumen de la campaña completada y
 * permite a los jugadores guardar una copia de cada héroe vivo en «Mis héroes».
 */

import { resumenDeCampana } from '../logica/avance.js';
import { dibujarCartaCompacta } from '../../06_PERSONAJES/index.js';

export const TXB2 = {
  tituloVista: 'Campaña completada',
  cargando: 'Cargando el epílogo de la campaña…',
  errorCargar: 'No se pudo cargar la vista final de la campaña.',
  felicitacion: '¡Enhorabuena! Habéis alcanzado el final de la gesta.',
  seccionEpilogo: 'Epílogo',
  epilogoPorDefecto: 'Las leyendas de vuestras hazañas resonarán por siempre en estas tierras. La oscuridad retrocede ante la valentía de vuestros héroes.',
  seccionResumen: 'Resumen de la campaña',
  misionesSuperadas: (hechas, total) => `Misiones superadas: ${hechas ?? 0} de ${total ?? 0}`,
  nombrePartida: (nombre) => `Partida: «${nombre ?? ''}»`,
  seccionHeroes: 'Héroes de la campaña',
  subtituloHeroes: 'Los héroes que han sobrevivido a la campaña pueden guardarse en tu reserva de Mis héroes para futuras aventuras.',
  guardarEnMisHeroes: 'Guardar una copia en Mis héroes',
  guardadoEnMisHeroes: 'Guardado en Mis héroes',
  guardando: 'Guardando en Mis héroes…',
  errorGuardar: 'No se pudo guardar la copia del héroe en Mis héroes.',
  heroeCaido: (mision) => `Cayó en la misión ${mision ?? 1}`,
  volverCampanas: 'Volver a la lista de campañas',
};

function asegurarEstilos(doc) {
  const head = doc?.head || doc?.defaultView?.document?.head || (typeof document !== 'undefined' ? document?.head : null);
  if (!head) return;
  const yaExiste = Array.from(head.children || []).some(
    (hijo) => hijo.getAttribute?.('id') === 'campanas-fin-estilo' || hijo.id === 'campanas-fin-estilo'
  );
  if (yaExiste) return;
  const link = doc.createElement('link');
  link.setAttribute('rel', 'stylesheet');
  link.setAttribute('id', 'campanas-fin-estilo');
  link.id = 'campanas-fin-estilo';
  link.setAttribute('href', new URL('./fin.css', import.meta.url).href);
  head.append(link);
}

function obtenerNombreHeroe(pj, heroeId) {
  if (pj?.nombre && typeof pj.nombre === 'string') return pj.nombre;
  const id = heroeId || '';
  let limpio = id.replace(/^(pj_|heroe_)/, '').replace(/_\d+$/, '').replace(/_/g, ' ').trim();
  if (!limpio) return 'Héroe';
  return limpio.charAt(0).toUpperCase() + limpio.slice(1);
}

function resolverUrlImagen(ruta, contexto = {}) {
  if (!ruta || typeof ruta !== 'string') return null;
  if (typeof contexto.urlImagen === 'function') return contexto.urlImagen(ruta);
  if (typeof contexto.ctx?.urlImagen === 'function') return contexto.ctx.urlImagen(ruta);
  if (typeof contexto.opciones?.urlImagen === 'function') return contexto.opciones.urlImagen(ruta);
  const limpia = ruta.replace(/^\/+/, '');
  return `D:/Git/HERO/catalogos/${limpia}`;
}

/**
 * Dibuja la pantalla Final de Campaña.
 * @param {Element|object} raiz - Contenedor DOM donde montar la vista.
 * @param {object} contexto - { doc, controlador, ctx, navegar, parametros }.
 * @returns {{ desmontar: Function }}
 */
export function dibujarFinal(raiz, contexto = {}) {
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
  const guardadosEnMisHeroes = new Set();
  const guardandoEnProceso = new Set();
  const avisosHeroes = new Map();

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

      try {
        personajes = await controlador.personajes(libroId);
      } catch (_) {
        personajes = [];
      }
      if (!Array.isArray(personajes)) personajes = [];

      estadoVista = 'listo';
    } catch (err) {
      estadoVista = 'error';
      mensajeError = err?.message || TXB2.errorCargar;
    }

    if (!desmontado) {
      render();
    }
  }

  async function ejecutarGuardarCopia(heroeId) {
    if (!controlador || !libroId || !heroeId || guardandoEnProceso.has(heroeId)) return;
    guardandoEnProceso.add(heroeId);
    avisosHeroes.delete(heroeId);
    render();

    try {
      const res = await controlador.copiaAMisHeroes(libroId, heroeId);
      guardandoEnProceso.delete(heroeId);
      if (res?.ok) {
        guardadosEnMisHeroes.add(heroeId);
      } else {
        avisosHeroes.set(heroeId, res?.texto || TXB2.errorGuardar);
      }
    } catch (err) {
      guardandoEnProceso.delete(heroeId);
      avisosHeroes.set(heroeId, err?.message || TXB2.errorGuardar);
    }

    if (!desmontado) {
      render();
    }
  }

  function render() {
    if (desmontado || !raiz) return;

    const cont = doc.createElement('div');
    cont.setAttribute('data-campanas', 'raiz');
    cont.setAttribute('data-vista', 'final');
    cont.className = 'camp-final-vista';

    if (estadoVista === 'cargando') {
      const pCargando = doc.createElement('p');
      pCargando.className = 'camp-final-cargando';
      pCargando.textContent = TXB2.cargando;
      cont.append(pCargando);
      raiz.replaceChildren(cont);
      return;
    }

    if (estadoVista === 'error') {
      const divError = doc.createElement('div');
      divError.setAttribute('data-zona', 'avisos');
      divError.className = 'camp-final-aviso camp-final-aviso-error';

      const pErr = doc.createElement('p');
      pErr.textContent = mensajeError || TXB2.errorCargar;

      const btnVolver = doc.createElement('button');
      btnVolver.type = 'button';
      btnVolver.setAttribute('type', 'button');
      btnVolver.setAttribute('data-accion', 'volver-campanas');
      btnVolver.className = 'camp-final-btn camp-final-btn-volver';
      btnVolver.textContent = TXB2.volverCampanas;
      btnVolver.addEventListener('click', () => {
        ir('campanas', '');
      });

      divError.append(pErr, btnVolver);
      cont.append(divError);
      raiz.replaceChildren(cont);
      return;
    }

    // 1. Cabecera y Felicitación
    const cabecera = doc.createElement('header');
    cabecera.className = 'camp-final-cabecera';

    const h1 = doc.createElement('h1');
    h1.className = 'camp-final-titulo';
    const tituloTexto = campanaDoc?.titulo ? `${campanaDoc.titulo} · ${TXB2.tituloVista}` : TXB2.tituloVista;
    h1.textContent = tituloTexto;

    const pFeliz = doc.createElement('p');
    pFeliz.className = 'camp-final-felicitacion';
    pFeliz.textContent = TXB2.felicitacion;

    cabecera.append(h1, pFeliz);
    cont.append(cabecera);

    // 2. Sección Epílogo
    const secEpilogo = doc.createElement('section');
    secEpilogo.setAttribute('data-zona', 'epilogo');
    secEpilogo.className = 'camp-final-seccion-epilogo';
    let epilogoUrl = null;
    try { epilogoUrl = ctx?.urlGrafico?.(campanaDoc?.imagenes?.epilogo); } catch (_) {}
    if (epilogoUrl) secEpilogo.style.backgroundImage = `linear-gradient(0deg,rgba(12,8,5,.95),rgba(12,8,5,.35)),url("${String(epilogoUrl).replace(/["\\]/g, '\\$&')}")`;
    secEpilogo.setAttribute('data-zona-imagen', 'epilogo-imagen');

    const h2Epilogo = doc.createElement('h2');
    h2Epilogo.textContent = TXB2.seccionEpilogo;

    const blockEpilogo = doc.createElement('blockquote');
    blockEpilogo.className = 'camp-final-epilogo-texto';
    const textoEpilogo = (campanaDoc?.epilogo && typeof campanaDoc.epilogo === 'string' && campanaDoc.epilogo.trim().length > 0)
      ? campanaDoc.epilogo
      : TXB2.epilogoPorDefecto;
    blockEpilogo.textContent = textoEpilogo;

    secEpilogo.append(h2Epilogo, blockEpilogo);
    cont.append(secEpilogo);

    // 3. Sección Resumen de la campaña
    const secResumen = doc.createElement('section');
    secResumen.setAttribute('data-zona', 'resumen');
    secResumen.className = 'camp-final-seccion-resumen';

    const h2Resumen = doc.createElement('h2');
    h2Resumen.textContent = TXB2.seccionResumen;

    const divResumenContenido = doc.createElement('div');
    divResumenContenido.className = 'camp-final-resumen-caja';

    const totalMisiones = campanaDoc?.misiones?.length ?? libroDoc.misiones?.length ?? 0;
    const misionesHechas = Array.isArray(libroDoc.misiones)
      ? libroDoc.misiones.filter((m) => m && m.estado === 'hecha').length
      : 0;

    const pMisiones = doc.createElement('p');
    pMisiones.className = 'camp-final-resumen-misiones';
    pMisiones.textContent = TXB2.misionesSuperadas(misionesHechas, totalMisiones);

    const pNombre = doc.createElement('p');
    pNombre.className = 'camp-final-resumen-nombre';
    pNombre.textContent = TXB2.nombrePartida(libroDoc.nombre);

    divResumenContenido.append(pMisiones, pNombre);
    secResumen.append(h2Resumen, divResumenContenido);
    cont.append(secResumen);

    // 4. Sección Héroes y Guardar Copia en «Mis héroes»
    const secHeroes = doc.createElement('section');
    secHeroes.setAttribute('data-zona', 'heroes-final');
    secHeroes.className = 'camp-final-seccion-heroes';

    const h2Heroes = doc.createElement('h2');
    h2Heroes.textContent = TXB2.seccionHeroes;

    const pSubHeroes = doc.createElement('p');
    pSubHeroes.className = 'camp-final-heroes-subtitulo';
    pSubHeroes.textContent = TXB2.subtituloHeroes;

    secHeroes.append(h2Heroes, pSubHeroes);

    const gridHeroes = doc.createElement('div');
    gridHeroes.className = 'camp-final-grid-heroes';

    const listaHeroesLibro = Array.isArray(libroDoc.heroes) ? libroDoc.heroes : [];
    for (const hLibro of listaHeroesLibro) {
      const pj = personajes.find((p) => p.id === hLibro.personaje) || null;
      const nombreHeroe = obtenerNombreHeroe(pj, hLibro.personaje);
      const estaVivo = hLibro.estado === 'activo' && pj?.estado !== 'muerto';

      const art = doc.createElement('article');
      art.setAttribute('data-zona', 'heroe-final');
      art.setAttribute('data-heroe', hLibro.personaje || '');
      art.setAttribute('data-estado', hLibro.estado || '');
      art.className = 'camp-final-heroe-tarjeta';

      if (!estaVivo) {
        art.classList.add('camp-final-tarjeta-caido');
      }

      // Carta compacta del héroe
      const datosCarta = {
        nombre: nombreHeroe,
        clase: pj?.clase || pj?.heroe_base || '',
        pc: pj?.caracteristicas?.actuales?.pc ?? pj?.pc ?? 0,
        pc_max: pj?.caracteristicas?.actuales?.pc_max ?? pj?.pc_max ?? 0,
        pm: pj?.caracteristicas?.actuales?.pm ?? pj?.pm ?? 0,
        pm_max: pj?.caracteristicas?.actuales?.pm_max ?? pj?.pm_max ?? 0,
        ataque: pj?.caracteristicas?.actuales?.ataque_dados ?? pj?.ataque ?? 0,
        defensa: pj?.caracteristicas?.actuales?.defensa_dados ?? pj?.defensa ?? 0,
        movimiento: pj?.caracteristicas?.actuales?.movimiento_dados ?? pj?.movimiento ?? 0,
        miniatura: pj?.imagenes?.miniatura ?? pj?.miniatura ?? null,
        imagenes: pj?.imagenes ?? null,
      };

      const fnCarta = typeof contexto.dibujarCartaCompacta === 'function'
        ? contexto.dibujarCartaCompacta
        : dibujarCartaCompacta;

      let nodoCarta = null;
      try {
        nodoCarta = fnCarta(doc, datosCarta, {
          urlImagen: (ruta) => resolverUrlImagen(ruta, contexto),
        });
      } catch (_) {
        nodoCarta = doc.createElement('div');
        nodoCarta.setAttribute('data-zona', 'carta-compacta');
        nodoCarta.className = 'camp-final-carta-respaldo';
        nodoCarta.textContent = nombreHeroe;
      }
      art.append(nodoCarta);

      // Si está vivo: botón «Guardar una copia en Mis héroes»
      if (estaVivo) {
        const divAccionHeroe = doc.createElement('div');
        divAccionHeroe.className = 'camp-final-heroe-accion';

        const yaGuardado = guardadosEnMisHeroes.has(hLibro.personaje);
        const enProceso = guardandoEnProceso.has(hLibro.personaje);

        if (yaGuardado) {
          const pAviso = doc.createElement('p');
          pAviso.setAttribute('data-campo', 'aviso-guardado');
          pAviso.className = 'camp-final-aviso-guardado';
          pAviso.textContent = `✓ ${TXB2.guardadoEnMisHeroes}`;
          divAccionHeroe.append(pAviso);

          const btnGuardado = doc.createElement('button');
          btnGuardado.type = 'button';
          btnGuardado.setAttribute('type', 'button');
          btnGuardado.setAttribute('data-accion', 'copiar-heroe');
          btnGuardado.setAttribute('data-heroe', hLibro.personaje || '');
          btnGuardado.setAttribute('data-guardado', 'true');
          btnGuardado.disabled = true;
          btnGuardado.setAttribute('disabled', 'disabled');
          btnGuardado.className = 'camp-final-btn camp-final-btn-copiado';
          btnGuardado.textContent = TXB2.guardadoEnMisHeroes;
          divAccionHeroe.append(btnGuardado);
        } else {
          const btnCopiar = doc.createElement('button');
          btnCopiar.type = 'button';
          btnCopiar.setAttribute('type', 'button');
          btnCopiar.setAttribute('data-accion', 'copiar-heroe');
          btnCopiar.setAttribute('data-heroe', hLibro.personaje || '');
          btnCopiar.className = 'camp-final-btn camp-final-btn-copiar';
          btnCopiar.textContent = enProceso ? TXB2.guardando : TXB2.guardarEnMisHeroes;

          if (enProceso) {
            btnCopiar.disabled = true;
            btnCopiar.setAttribute('disabled', 'disabled');
          }

          btnCopiar.addEventListener('click', () => {
            ejecutarGuardarCopia(hLibro.personaje);
          });

          divAccionHeroe.append(btnCopiar);
        }

        if (avisosHeroes.has(hLibro.personaje)) {
          const pErrHeroe = doc.createElement('p');
          pErrHeroe.className = 'camp-final-heroe-error';
          pErrHeroe.textContent = avisosHeroes.get(hLibro.personaje);
          divAccionHeroe.append(pErrHeroe);
        }

        art.append(divAccionHeroe);
      } else {
        // Héroe caído
        const divCaido = doc.createElement('div');
        divCaido.className = 'camp-final-heroe-caido';

        const pCaido = doc.createElement('p');
        pCaido.className = 'camp-final-texto-caido';
        const misionCaida = hLibro.caida?.mision ?? libroDoc.actual ?? 1;
        pCaido.textContent = TXB2.heroeCaido(misionCaida);

        divCaido.append(pCaido);
        art.append(divCaido);
      }

      gridHeroes.append(art);
    }

    secHeroes.append(gridHeroes);
    cont.append(secHeroes);

    // 5. Botón «Volver a la lista de campañas»
    const secAcciones = doc.createElement('div');
    secAcciones.setAttribute('data-zona', 'acciones');
    secAcciones.className = 'camp-final-acciones';

    const btnVolver = doc.createElement('button');
    btnVolver.type = 'button';
    btnVolver.setAttribute('type', 'button');
    btnVolver.setAttribute('data-accion', 'volver-campanas');
    btnVolver.className = 'camp-final-btn camp-final-btn-principal';
    btnVolver.textContent = TXB2.volverCampanas;

    btnVolver.addEventListener('click', () => {
      ir('campanas', '');
    });

    secAcciones.append(btnVolver);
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
