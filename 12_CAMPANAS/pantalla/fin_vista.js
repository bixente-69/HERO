/**
 * 12_CAMPANAS/pantalla/fin_vista.js
 * Vista de Fin de Misión de Campaña (A8g · Parte B2).
 * Muestra el resultado de la misión, balance de oro y objetos por héroe,
 * reparto interactivo de objetos de recompensa y transición al pueblo.
 */

import { dibujarCartaCompacta } from '../../06_PERSONAJES/index.js';
import { RESULTADOS_MISION } from '../logica/constantes.js';

export const TXB2 = {
  tituloVista: 'Fin de la misión',
  cargando: 'Cargando el fin de la misión…',
  errorCargar: 'No se pudo cargar la información del fin de misión.',
  sinResultado: 'No hay ninguna misión pendiente de anotar en el libro.',
  victoria: '¡Victoria en la misión!',
  derrota: 'Misión no superada',
  abandono: 'Misión abandonada',
  victoriaDetalle: '¡Misión cumplida! Los héroes regresan con el botín y la recompensa ganada.',
  derrotaDetalle: 'Los héroes han tenido que retirarse. Conservan lo hallado en la mazmorra, pero no la recompensa final.',
  abandonoDetalle: 'La partida ha concluido antes de tiempo. Se conservan los hallazgos para el próximo intento.',
  seccionHeroes: 'Héroes participantes',
  seccionPremios: 'Objetos de la recompensa',
  instruccionPremios: 'Toca a un héroe para asignarle cada objeto de la recompensa:',
  oroGanado: (n) => `Oro: +${n ?? 0}`,
  objetosHallados: 'Objetos hallados:',
  sinObjetosHallados: 'Ningún objeto hallado',
  estadoVivo: 'Con vida',
  estadoSalio: 'Salió con vida',
  estadoNoEntro: 'No llegó a entrar',
  caidoMision: (mision) => `Cayó en la misión ${mision}: lo que nadie recogió se queda atrás`,
  avisoCaidosGeneral: (nombres, mision) => `Atención: ${nombres} cayó en la misión ${mision}: lo que nadie recogió se queda atrás.`,
  asignarA: 'Para:',
  sinAsignar: 'Sin asignar',
  faltaAsignar: 'Falta asignar este objeto a un héroe.',
  sinPremios: 'No hay objetos de recompensa en esta misión.',
  sinElegibles: 'No hay héroes elegibles para este objeto.',
  anotarLibro: 'Anotar en el libro',
  anotando: 'Anotando en el libro…',
  errorAnotar: 'No se pudo anotar la misión en el libro.',
  volverLibro: 'Volver al libro de campaña',
};

/** Cuántas copias del mismo premio hay antes de esa posición de la lista. */
const copiasAntes = (premios, indice) => premios.slice(0, indice).filter((ref) => ref === premios[indice]).length;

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

function humanizarRef(ref, catalogo = {}) {
  if (!ref || typeof ref !== 'string') return '';
  const entrada = catalogo?.equipo?.[ref] || catalogo?.mobiliario_tesoros_elementos?.[ref] || catalogo?.artefactos?.[ref] || catalogo?.tesoros?.[ref] || catalogo?.[ref];
  if (entrada?.nombre && typeof entrada.nombre === 'string') {
    return entrada.nombre;
  }
  let limpio = ref.replace(/^(art_|obj_|eq_|cl_|pj_)/, '');
  limpio = limpio.replace(/_/g, ' ').trim();
  if (!limpio) return 'Objeto';
  return limpio.charAt(0).toUpperCase() + limpio.slice(1);
}

function obtenerNombreHeroe(pj, heroPayload) {
  if (pj?.nombre && typeof pj.nombre === 'string') return pj.nombre;
  const id = heroPayload?.personaje || '';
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
  return `/HERO/catalogos/${limpia}`;
}

/**
 * Dibuja la pantalla de Fin de Misión de Campaña.
 * @param {Element|object} raiz - Contenedor DOM donde montar la vista.
 * @param {object} contexto - { doc, controlador, ctx, navegar, parametros }.
 * @returns {{ desmontar: Function }}
 */
export function dibujarFin(raiz, contexto = {}) {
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
  let catalogo = {};
  let personajes = [];
  let asignaciones = []; // una por premio, en el orden de payload.premios: puede haber varios iguales (uno para cada héroe)
  let elegiblesPorObjeto = {};
  let procesandoAnotar = false;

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

      catalogo = controlador.catalogoEquipo?.() ?? {}; // para llamar a cada premio por su nombre («Anillo de Fortaleza»)

      if (libroDoc.campana_id) {
        try {
          campanaDoc = await controlador.campana(libroDoc.campana_id);
        } catch (_) {}
      }

      try {
        personajes = await controlador.personajes(libroId);
        if (!Array.isArray(personajes)) personajes = [];
      } catch (_) {
        personajes = [];
      }

      const payload = libroDoc.resultado_pendiente;
      if (payload && payload.resultado === RESULTADOS_MISION.VICTORIA && Array.isArray(payload.premios)) {
        try {
          const resProp = await controlador.propuestaDePremios(libroId);
          if (resProp?.ok && Array.isArray(resProp.premios)) {
            const propuestos = [...resProp.premios];
            asignaciones = payload.premios.map((obj) => {
              const i = propuestos.findIndex((item) => item?.objeto === obj);
              return i < 0 ? null : (propuestos.splice(i, 1)[0].para ?? null);
            });
          }
          if (resProp?.elegibles) {
            elegiblesPorObjeto = resProp.elegibles;
          }
        } catch (_) {}

        if (asignaciones.length !== payload.premios.length) asignaciones = payload.premios.map(() => null);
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

  async function ejecutarAnotar() {
    if (procesandoAnotar || !controlador || !libroId) return;
    procesandoAnotar = true;
    mensajeError = '';
    render();

    try {
      const payload = libroDoc?.resultado_pendiente;
      const premiosPayload = [];
      if (payload?.resultado === RESULTADOS_MISION.VICTORIA) {
        (payload.premios ?? []).forEach((objeto, i) => premiosPayload.push({ objeto, para: asignaciones[i] ?? null }));
      }

      const res = await controlador.anotar(libroId, premiosPayload);
      if (res?.ok) {
        ir('campanas', `libro/${libroId}/pueblo`);
      } else {
        procesandoAnotar = false;
        mensajeError = res?.texto || TXB2.errorAnotar;
        render();
      }
    } catch (err) {
      procesandoAnotar = false;
      mensajeError = err?.message || TXB2.errorAnotar;
      render();
    }
  }

  function render() {
    if (desmontado || !raiz) return;

    const cont = doc.createElement('div');
    cont.setAttribute('data-campanas', 'raiz');
    cont.setAttribute('data-vista', 'fin');
    cont.className = 'camp-fin-vista';

    if (estadoVista === 'cargando') {
      const pCargando = doc.createElement('p');
      pCargando.className = 'camp-fin-cargando';
      pCargando.textContent = TXB2.cargando;
      cont.append(pCargando);
      raiz.replaceChildren(cont);
      return;
    }

    if (estadoVista === 'error') {
      const divError = doc.createElement('div');
      divError.setAttribute('data-zona', 'avisos');
      divError.className = 'camp-fin-aviso camp-fin-aviso-error';

      const pErr = doc.createElement('p');
      pErr.textContent = mensajeError || TXB2.errorCargar;

      const btnVolver = doc.createElement('button');
      btnVolver.type = 'button';
      btnVolver.setAttribute('type', 'button');
      btnVolver.setAttribute('data-accion', 'volver-libro');
      btnVolver.className = 'camp-fin-btn camp-fin-btn-volver';
      btnVolver.textContent = TXB2.volverLibro;
      btnVolver.addEventListener('click', () => {
        ir('campanas', `libro/${libroId}`);
      });

      divError.append(pErr, btnVolver);
      cont.append(divError);
      raiz.replaceChildren(cont);
      return;
    }

    const payload = libroDoc?.resultado_pendiente;
    if (!payload || typeof payload !== 'object') {
      const divSin = doc.createElement('div');
      divSin.setAttribute('data-zona', 'avisos');
      divSin.className = 'camp-fin-aviso camp-fin-aviso-info';

      const pSin = doc.createElement('p');
      pSin.textContent = TXB2.sinResultado;

      const btnVolver = doc.createElement('button');
      btnVolver.type = 'button';
      btnVolver.setAttribute('type', 'button');
      btnVolver.setAttribute('data-accion', 'volver-libro');
      btnVolver.className = 'camp-fin-btn camp-fin-btn-volver';
      btnVolver.textContent = TXB2.volverLibro;
      btnVolver.addEventListener('click', () => {
        ir('campanas', `libro/${libroId}`);
      });

      divSin.append(pSin, btnVolver);
      cont.append(divSin);
      raiz.replaceChildren(cont);
      return;
    }

    // 1. Cabecera y Resultado en grande
    const cabecera = doc.createElement('header');
    cabecera.className = 'camp-fin-cabecera';

    const h1 = doc.createElement('h1');
    h1.className = 'camp-fin-titulo';
    h1.textContent = TXB2.tituloVista;

    const zonaResultado = doc.createElement('section');
    zonaResultado.setAttribute('data-zona', 'resultado');
    zonaResultado.setAttribute('data-resultado', payload.resultado || '');
    zonaResultado.className = `camp-fin-resultado-bloque camp-fin-resultado-${payload.resultado}`;

    const h2Resultado = doc.createElement('h2');
    h2Resultado.className = 'camp-fin-resultado-rotulo';

    const pDetalle = doc.createElement('p');
    pDetalle.className = 'camp-fin-resultado-detalle';

    if (payload.resultado === RESULTADOS_MISION.VICTORIA) {
      h2Resultado.textContent = TXB2.victoria;
      pDetalle.textContent = TXB2.victoriaDetalle;
    } else if (payload.resultado === RESULTADOS_MISION.DERROTA) {
      h2Resultado.textContent = TXB2.derrota;
      pDetalle.textContent = TXB2.derrotaDetalle;
    } else {
      h2Resultado.textContent = TXB2.abandono;
      pDetalle.textContent = TXB2.abandonoDetalle;
    }

    zonaResultado.append(h2Resultado, pDetalle);
    cabecera.append(h1, zonaResultado);
    cont.append(cabecera);

    // 2. Avisos de caídos generales (si hubo alguno)
    const heroesPayload = Array.isArray(payload.heroes) ? payload.heroes : [];
    const caidos = heroesPayload.filter((h) => h.vivo === false);
    if (caidos.length > 0) {
      const zonaAvisoCaido = doc.createElement('div');
      zonaAvisoCaido.setAttribute('data-zona', 'avisos');
      zonaAvisoCaido.className = 'camp-fin-aviso camp-fin-aviso-alerta';

      const pAvisoCaido = doc.createElement('p');
      const nombresCaidos = caidos.map((h) => {
        const pj = personajes.find((p) => p.id === h.personaje);
        return obtenerNombreHeroe(pj, h);
      }).join(', ');
      pAvisoCaido.textContent = TXB2.avisoCaidosGeneral(nombresCaidos, payload.mision ?? libroDoc.actual ?? 1);
      zonaAvisoCaido.append(pAvisoCaido);
      cont.append(zonaAvisoCaido);
    }

    // 3. Tarjeta por héroe participante
    const secHeroes = doc.createElement('section');
    secHeroes.setAttribute('data-zona', 'heroes-mision');
    secHeroes.className = 'camp-fin-seccion-heroes';

    const h2Heroes = doc.createElement('h2');
    h2Heroes.textContent = TXB2.seccionHeroes;
    secHeroes.append(h2Heroes);

    const gridHeroes = doc.createElement('div');
    gridHeroes.className = 'camp-fin-grid-heroes';

    for (const hPayload of heroesPayload) {
      const pj = personajes.find((p) => p.id === hPayload.personaje) || null;
      const nombreHeroe = obtenerNombreHeroe(pj, hPayload);

      const art = doc.createElement('article');
      art.setAttribute('data-zona', 'heroe-tarjeta');
      art.setAttribute('data-heroe', hPayload.personaje || '');
      art.className = 'camp-fin-heroe-tarjeta';

      if (hPayload.vivo === false) {
        art.classList.add('camp-fin-tarjeta-caido');
      }

      // 3.1 Carta pequeña / compacta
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
        nodoCarta.className = 'camp-fin-carta-respaldo';
        nodoCarta.textContent = nombreHeroe;
      }
      art.append(nodoCarta);

      // 3.2 Estado del héroe en la misión
      const divEstado = doc.createElement('div');
      divEstado.setAttribute('data-campo', 'estado-heroe');
      divEstado.className = 'camp-fin-estado-heroe';

      if (hPayload.entro === false) {
        divEstado.classList.add('camp-fin-estado-no-entro');
        divEstado.textContent = TXB2.estadoNoEntro;
      } else if (hPayload.vivo === false) {
        divEstado.classList.add('camp-fin-estado-caido');
        const pCaido = doc.createElement('p');
        pCaido.className = 'camp-fin-texto-caido';
        pCaido.textContent = TXB2.caidoMision(payload.mision ?? libroDoc.actual ?? 1);
        divEstado.append(pCaido);
      } else if (hPayload.salio) {
        divEstado.classList.add('camp-fin-estado-vivo');
        divEstado.textContent = TXB2.estadoSalio;
      } else {
        divEstado.classList.add('camp-fin-estado-vivo');
        divEstado.textContent = TXB2.estadoVivo;
      }
      art.append(divEstado);

      // 3.3 Oro
      const oroValor = hPayload.oro_total ?? hPayload.oro_hallado ?? 0;
      const divOro = doc.createElement('div');
      divOro.setAttribute('data-campo', 'oro');
      divOro.className = 'camp-fin-oro';

      const spanOro = doc.createElement('span');
      spanOro.className = 'camp-fin-oro-valor';
      spanOro.textContent = TXB2.oroGanado(oroValor);
      divOro.append(spanOro);
      art.append(divOro);

      // 3.4 Objetos hallados
      const divHallados = doc.createElement('div');
      divHallados.setAttribute('data-campo', 'objetos-hallados');
      divHallados.className = 'camp-fin-hallazgos';

      const rotuloHallados = doc.createElement('h3');
      rotuloHallados.className = 'camp-fin-hallazgos-titulo';
      rotuloHallados.textContent = TXB2.objetosHallados;
      divHallados.append(rotuloHallados);

      const itemsHallados = Array.isArray(hPayload.objetos_hallados) ? hPayload.objetos_hallados : [];
      if (itemsHallados.length > 0) {
        const ulHallados = doc.createElement('ul');
        ulHallados.className = 'camp-fin-lista-hallados';
        ulHallados.setAttribute('role', 'list');

        for (const itemRef of itemsHallados) {
          const li = doc.createElement('li');
          li.setAttribute('role', 'listitem');
          li.setAttribute('data-objeto', itemRef || '');
          li.className = 'camp-fin-item-hallado';

          const icono = doc.createElement('span');
          icono.className = 'camp-fin-icono-objeto';
          icono.setAttribute('aria-hidden', 'true');
          icono.textContent = '📦';

          const spanNom = doc.createElement('span');
          spanNom.className = 'camp-fin-nombre-objeto';
          spanNom.textContent = humanizarRef(itemRef, catalogo);

          li.append(icono, spanNom);
          ulHallados.append(li);
        }
        divHallados.append(ulHallados);
      } else {
        const pSinHallados = doc.createElement('p');
        pSinHallados.className = 'camp-fin-sin-hallazgos';
        pSinHallados.textContent = TXB2.sinObjetosHallados;
        divHallados.append(pSinHallados);
      }
      art.append(divHallados);

      gridHeroes.append(art);
    }
    secHeroes.append(gridHeroes);
    cont.append(secHeroes);

    // 4. Bloque «Objetos de la recompensa» (solo si victoria)
    const esVictoria = payload.resultado === RESULTADOS_MISION.VICTORIA;
    const listaPremios = Array.isArray(payload.premios) ? payload.premios : [];

    if (esVictoria) {
      const secPremios = doc.createElement('section');
      secPremios.setAttribute('data-zona', 'recompensa-premios');
      secPremios.className = 'camp-fin-seccion-premios';

      const h2Premios = doc.createElement('h2');
      h2Premios.textContent = TXB2.seccionPremios;
      secPremios.append(h2Premios);

      if (listaPremios.length > 0) {
        const pInstr = doc.createElement('p');
        pInstr.className = 'camp-fin-premios-instruccion';
        pInstr.textContent = TXB2.instruccionPremios;
        secPremios.append(pInstr);

        const ulPremios = doc.createElement('ul');
        ulPremios.className = 'camp-fin-lista-premios';
        ulPremios.setAttribute('role', 'list');

        // Determinar candidatos elegibles por defecto si no están precalculados
        const elegiblesDefault = heroesPayload
          .filter((h) => h.vivo === true && h.entro === true && h.cobra === true)
          .map((h) => h.personaje);

        listaPremios.forEach((objRef, indice) => {
          const li = doc.createElement('li');
          li.setAttribute('role', 'listitem');
          li.setAttribute('data-objeto', objRef || '');
          li.className = 'camp-fin-premio-fila';

          const divPremioInfo = doc.createElement('div');
          divPremioInfo.className = 'camp-fin-premio-info';

          const icono = doc.createElement('span');
          icono.className = 'camp-fin-icono-objeto';
          icono.setAttribute('aria-hidden', 'true');
          icono.textContent = '✨';

          const strongObj = doc.createElement('strong');
          strongObj.className = 'camp-fin-premio-nombre';
          strongObj.textContent = humanizarRef(objRef, catalogo);

          divPremioInfo.append(icono, strongObj);
          li.append(divPremioInfo);

          // Grupo de botones para asignar tocando al héroe
          const candidatos = elegiblesPorObjeto[objRef] ?? elegiblesDefault;
          const asignadoActual = asignaciones[indice] ?? null;

          const divAsignacion = doc.createElement('div');
          divAsignacion.setAttribute('role', 'radiogroup');
          divAsignacion.setAttribute('aria-label', `${TXB2.asignarA} ${humanizarRef(objRef, catalogo)}`);
          divAsignacion.className = 'camp-fin-reparto-botones';

          if (candidatos.length === 0) {
            const pSinEleg = doc.createElement('p');
            pSinEleg.className = 'camp-fin-sin-elegibles';
            pSinEleg.textContent = TXB2.sinElegibles;
            divAsignacion.append(pSinEleg);
          } else {
            for (const hId of candidatos) {
              const pjCandidato = personajes.find((p) => p.id === hId) || null;
              const hPayload = heroesPayload.find((h) => h.personaje === hId);
              const nom = obtenerNombreHeroe(pjCandidato, hPayload);
              const estaSeleccionado = asignadoActual === hId;

              const btnHeroe = doc.createElement('button');
              btnHeroe.type = 'button';
              btnHeroe.setAttribute('type', 'button');
              btnHeroe.setAttribute('data-accion', 'asignar-premio');
              btnHeroe.setAttribute('data-objeto', objRef || '');
              btnHeroe.setAttribute('data-heroe', hId || '');
              btnHeroe.setAttribute('role', 'radio');
              btnHeroe.setAttribute('aria-checked', estaSeleccionado ? 'true' : 'false');
              btnHeroe.setAttribute('data-seleccionado', estaSeleccionado ? 'true' : 'false');
              btnHeroe.className = 'camp-fin-btn camp-fin-btn-heroe' + (estaSeleccionado ? ' camp-fin-heroe-seleccionado' : '');
              btnHeroe.textContent = nom;

              btnHeroe.addEventListener('click', () => {
                // Si ese héroe ya tenía otra copia del mismo objeto, se cambian: nadie se queda con dos.
                const otra = asignaciones.findIndex((para, j) => j !== indice && listaPremios[j] === objRef && para === hId);
                if (otra >= 0) asignaciones[otra] = asignadoActual;
                asignaciones[indice] = hId;
                render();
              });

              divAsignacion.append(btnHeroe);
            }
          }

          li.append(divAsignacion);

          if (!asignadoActual && candidatos.length > copiasAntes(listaPremios, indice)) {
            const spanFalta = doc.createElement('span');
            spanFalta.setAttribute('data-campo', 'aviso-asignacion');
            spanFalta.className = 'camp-fin-falta-asignar';
            spanFalta.textContent = TXB2.faltaAsignar;
            li.append(spanFalta);
          }

          ulPremios.append(li);
        });
        secPremios.append(ulPremios);
      } else {
        const pSinPremios = doc.createElement('p');
        pSinPremios.className = 'camp-fin-sin-premios';
        pSinPremios.textContent = TXB2.sinPremios;
        secPremios.append(pSinPremios);
      }
      cont.append(secPremios);
    }

    // 5. Botón «Anotar en el libro»
    const secAcciones = doc.createElement('div');
    secAcciones.setAttribute('data-zona', 'acciones');
    secAcciones.className = 'camp-fin-acciones';

    // Comprobación de si todo está asignado
    let todoAsignado = true;
    if (esVictoria && listaPremios.length > 0) {
      for (const [indice, objRef] of listaPremios.entries()) {
        const candidatos = elegiblesPorObjeto[objRef] ?? heroesPayload
          .filter((h) => h.vivo === true && h.entro === true && h.cobra === true)
          .map((h) => h.personaje);
        if (candidatos.length > copiasAntes(listaPremios, indice) && !asignaciones[indice]) {
          todoAsignado = false;
          break;
        }
      }
    }

    const btnAnotar = doc.createElement('button');
    btnAnotar.type = 'button';
    btnAnotar.setAttribute('type', 'button');
    btnAnotar.setAttribute('data-accion', 'anotar');
    btnAnotar.className = 'camp-fin-btn camp-fin-btn-principal camp-fin-btn-anotar';
    btnAnotar.textContent = procesandoAnotar ? TXB2.anotando : TXB2.anotarLibro;

    if (!todoAsignado || procesandoAnotar) {
      btnAnotar.disabled = true;
      btnAnotar.setAttribute('disabled', 'disabled');
    }

    btnAnotar.addEventListener('click', () => {
      ejecutarAnotar();
    });

    // 13/12/2026: si «Anotar en el libro» falla, se dice aquí; antes el botón volvía sin más y parecía que no hacía nada.
    if (mensajeError) {
      const avisoAnotar = doc.createElement('p');
      avisoAnotar.setAttribute('data-zona', 'error-anotar');
      avisoAnotar.setAttribute('role', 'alert');
      avisoAnotar.className = 'camp-fin-aviso camp-fin-aviso-error';
      avisoAnotar.textContent = mensajeError === TXB2.errorAnotar ? mensajeError : `${TXB2.errorAnotar} ${mensajeError}`;
      secAcciones.append(avisoAnotar);
    }
    secAcciones.append(btnAnotar);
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
