/**
 * 12_CAMPANAS/pantalla/libro_vista.js
 * Vista Libro de Campaña (#campanas/libro/<libro>) · A8g B1.
 * Muestra cabecera de progreso, recuadro principal según fase,
 * misiones con estado, héroes activos y caídos (aparte), pistas y exportación.
 * Módulo ES puro, DOM por nodos y textContent, sin innerHTML con datos.
 */

import { TX, humanizarTexto } from './textos.js';
import { urlsKit } from '../../05_NUCLEO/src/urls_kit.js';
import { hayTiendas } from '../logica/pueblo.js';
import { TXT_TIENDAS } from './textos_tiendas.js';
import { heroeSinEstrenar } from '../logica/libro.js';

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

function descargarArchivo(doc, arch) {
  if (!arch || !arch.texto) return;
  if (typeof globalThis.URL?.createObjectURL === 'function') {
    try {
      const blob = new Blob([arch.texto], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = doc.createElement('a');
      a.setAttribute('download', arch.nombre || 'campana.deshero.json');
      a.setAttribute('href', url);
      a.click();
      URL.revokeObjectURL(url);
    } catch (_) {}
  }
}

function misionesJugadasPorHeroe(libro, heroeId) {
  if (!libro || !Array.isArray(libro.misiones)) return 0;
  return libro.misiones.filter((m) => Array.isArray(m?.participantes) && m.participantes.includes(heroeId)).length;
}

/**
 * Dibuja la vista de Libro de campaña (#campanas/libro/<libro>).
 * @param {Element|object} raiz - Contenedor DOM donde renderizar la vista.
 * @param {object} contexto - { doc, controlador, ctx, navegar, parametros }.
 * @returns {{ desmontar: Function, then: Function }}
 */

// A5: [1,2,3,5,7,8] → «1-3, 5, 7-8» (misiones jugadas sin foto)
export function tramosDeMisiones(lista) {
  const n = [...new Set((lista ?? []).filter(Number.isInteger))].sort((a, b) => a - b);
  const tramos = [];
  for (let i = 0; i < n.length; i++) {
    let j = i;
    while (j + 1 < n.length && n[j + 1] === n[j] + 1) j++;
    tramos.push(j > i ? `${n[i]}-${n[j]}` : `${n[i]}`);
    i = j;
  }
  return tramos.join(', ');
}

export function dibujarLibro(raiz, contexto = {}) {
  const doc = contexto?.doc ?? raiz?.ownerDocument ?? globalThis.document;
  asegurarEstilosCampanas(doc);

  raiz.setAttribute('data-campanas', 'raiz');
  raiz.setAttribute('data-vista', 'libro');

  let desmontado = false;
  let avisoLocal = null;
  let confirmarReinicio = false;
  let confirmarVolver = null;
  let confirmarQuitar = null;

  const libroId =
    contexto?.parametros?.libro ||
    contexto?.parametros?.id ||
    contexto?.ctx?.parametros?.()?.libro ||
    contexto?.ctx?.parametros?.()?.sub ||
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
  cargandoNodo.textContent = TX.libro.cargando;
  raiz.replaceChildren(cargandoNodo);

  async function render() {
    if (desmontado) return;

    if (!libroId) {
      const errorNodo = doc.createElement('div');
      errorNodo.setAttribute('data-zona', 'error');
      errorNodo.className = 'campanas-error';
      errorNodo.textContent = TX.libro.errorCargarLibro;
      raiz.replaceChildren(errorNodo);
      return;
    }

    let libroDoc = null;
    let campanaDoc = null;
    let personajesDocs = [];

    try {
      if (contexto?.controlador?.libro) {
        libroDoc = await contexto.controlador.libro(libroId);
      }
      if (libroDoc && libroDoc.campana_id && contexto?.controlador?.campana) {
        campanaDoc = await contexto.controlador.campana(libroDoc.campana_id);
      }
      if (libroDoc && contexto?.controlador?.personajes) {
        personajesDocs = (await contexto.controlador.personajes(libroId)) ?? [];
      }
    } catch (err) {
      if (desmontado) return;
      const errorNodo = doc.createElement('div');
      errorNodo.setAttribute('data-zona', 'error');
      errorNodo.className = 'campanas-error';
      errorNodo.textContent = err?.message || TX.libro.errorCargarLibro;
      raiz.replaceChildren(errorNodo);
      return;
    }

    if (desmontado) return;

    if (!libroDoc || libroDoc.ok === false) {
      const errorNodo = doc.createElement('div');
      errorNodo.setAttribute('data-zona', 'error');
      errorNodo.className = 'campanas-error';
      errorNodo.textContent = libroDoc?.texto || TX.libro.errorCargarLibro;
      raiz.replaceChildren(errorNodo);
      return;
    }

    const fragmento = [];

    // Botón Volver a Campañas
    const navBarra = doc.createElement('nav');
    navBarra.className = 'campanas-nav';

    const btnVolver = doc.createElement('button');
    btnVolver.setAttribute('type', 'button');
    btnVolver.setAttribute('data-accion', 'volver-campanas');
    btnVolver.className = 'btn btn-enlace';
    btnVolver.textContent = TX.libro.volverCampanas;
    btnVolver.addEventListener('click', () => {
      navegar('campanas', '');
    });

    navBarra.append(btnVolver);
    fragmento.push(navBarra);

    // Cabecera con título y progreso
    const cabecera = doc.createElement('header');
    cabecera.className = 'campana-libro-cabecera';

    const h1 = doc.createElement('h1');
    h1.textContent = libroDoc.nombre || 'Libro de campaña';
    cabecera.append(h1);

    const misionesLista = Array.isArray(libroDoc.misiones) ? libroDoc.misiones : [];
    const totalMisiones = misionesLista.length;
    const hechasMisiones = misionesLista.filter((m) => m && m.estado === 'hecha').length;
    const misionActualNum = Number.isInteger(libroDoc.actual) ? libroDoc.actual : 1;
    const nombresPorId = new Map(personajesDocs.map((p) => [p?.id, p?.nombre || 'Héroe']));

    const progresoP = doc.createElement('p');
    progresoP.setAttribute('data-zona', 'progreso');
    progresoP.className = 'campana-progreso';

    if (libroDoc.estado === 'terminada') {
      progresoP.textContent = TX.libro.campanaTerminada;
    } else {
      progresoP.textContent = `Misión ${misionActualNum} de ${totalMisiones} · ${hechasMisiones} ${hechasMisiones === 1 ? 'completada' : 'completadas'}`;
    }
    cabecera.append(progresoP);
    fragmento.push(cabecera);

    // Aviso local
    if (avisoLocal) {
      const avisoDiv = doc.createElement('div');
      avisoDiv.setAttribute('data-zona', avisoLocal.tipo === 'error' ? 'error' : 'aviso');
      avisoDiv.className = avisoLocal.tipo === 'error' ? 'campanas-error' : 'campanas-aviso';
      avisoDiv.textContent = avisoLocal.texto || '';
      fragmento.push(avisoDiv);
    }

    // ----------------------------------------------------------------------
    // Recuadro principal según fase
    // ----------------------------------------------------------------------
    const recuadroPrincipal = doc.createElement('section');
    recuadroPrincipal.setAttribute('data-zona', 'recuadro-principal');
    recuadroPrincipal.setAttribute('data-fase', libroDoc.fase || 'listo');
    recuadroPrincipal.className = 'recuadro-principal';

    const metaMisionesCampana = Array.isArray(campanaDoc?.misiones) ? campanaDoc.misiones : [];
    const metaMisionActual = metaMisionesCampana.find((m) => m && m.orden === misionActualNum) || {};

    if (libroDoc.estado === 'terminada') {
      const h2Terminada = doc.createElement('h2');
      h2Terminada.textContent = TX.libro.campanaTerminada;
      recuadroPrincipal.append(h2Terminada);

      if (typeof campanaDoc?.epilogo === 'string' && campanaDoc.epilogo.trim().length > 0) {
        const epilogoP = doc.createElement('p');
        epilogoP.className = 'campana-epilogo-texto';
        epilogoP.textContent = campanaDoc.epilogo.trim();
        recuadroPrincipal.append(epilogoP);
      }

      const btnVerFinal = doc.createElement('button');
      btnVerFinal.setAttribute('type', 'button');
      btnVerFinal.setAttribute('data-accion', 'ver-final');
      btnVerFinal.className = 'btn btn-principal btn-grande';
      btnVerFinal.textContent = TX.libro.verFinal;
      btnVerFinal.addEventListener('click', () => {
        navegar('campanas', `libro/${libroDoc.id}/final`);
      });
      recuadroPrincipal.append(btnVerFinal);
    } else if (libroDoc.fase === 'listo') {
      const h2Mision = doc.createElement('h2');
      const tituloMision = metaMisionActual.titulo || `Misión ${misionActualNum}`;
      h2Mision.textContent = `Misión ${misionActualNum}: ${tituloMision}`;
      recuadroPrincipal.append(h2Mision);

      if (typeof metaMisionActual.resumen === 'string' && metaMisionActual.resumen.trim().length > 0) {
        const resumenP = doc.createElement('p');
        resumenP.textContent = metaMisionActual.resumen.trim();
        recuadroPrincipal.append(resumenP);
      }

      const btnJugar = doc.createElement('button');
      btnJugar.setAttribute('type', 'button');
      btnJugar.setAttribute('data-accion', 'jugar-mision');
      btnJugar.className = 'btn btn-principal btn-grande';
      btnJugar.textContent = TX.libro.jugarMision(misionActualNum);

      btnJugar.addEventListener('click', () => {
        // La misión no se marca como «jugando» aquí: lo hace el aviso de 07 cuando la partida arranca de verdad.
        navegar('jugar', `nueva/campana/${libroDoc.id}/${misionActualNum}`);
      });

      recuadroPrincipal.append(btnJugar);
      if (hechasMisiones > 0 && hayTiendas(contexto?.controlador?.catalogoEquipo?.())) {
        const btnTiendas = doc.createElement('button');
        btnTiendas.setAttribute('type', 'button'); btnTiendas.setAttribute('data-accion', 'ir-tiendas');
        btnTiendas.className = 'btn btn-secundario btn-grande'; btnTiendas.textContent = TXT_TIENDAS.irTiendas;
        btnTiendas.addEventListener('click', () => navegar('campanas', `libro/${libroDoc.id}/pueblo`));
        recuadroPrincipal.append(btnTiendas);
      }
    } else if (libroDoc.fase === 'jugando') {
      const h2Jugando = doc.createElement('h2');
      h2Jugando.textContent = `Misión ${misionActualNum} en curso`;
      recuadroPrincipal.append(h2Jugando);

      const expJugando = doc.createElement('p');
      expJugando.textContent = 'La partida de esta misión se está jugando en la mesa de juego.';
      recuadroPrincipal.append(expJugando);

      const filaBotones = doc.createElement('div');
      filaBotones.className = 'campana-acciones';

      const btnContinuarPartida = doc.createElement('button');
      btnContinuarPartida.setAttribute('type', 'button');
      btnContinuarPartida.setAttribute('data-accion', 'continuar-partida');
      btnContinuarPartida.className = 'btn btn-principal btn-grande';
      btnContinuarPartida.textContent = TX.libro.continuarPartida(misionActualNum);
      btnContinuarPartida.addEventListener('click', () => {
        const partida = (libroDoc.misiones ?? []).find((m) => m.orden === libroDoc.actual)?.partida;
        navegar('jugar', partida ? `continuar/${encodeURIComponent(partida)}` : 'continuar');
      });

      const btnReiniciar = doc.createElement('button');
      btnReiniciar.setAttribute('type', 'button');
      btnReiniciar.setAttribute('data-accion', 'reiniciar-mision');
      btnReiniciar.className = 'btn btn-secundario';
      btnReiniciar.textContent = TX.libro.reiniciarMision(misionActualNum);
      btnReiniciar.addEventListener('click', async () => {
        confirmarReinicio = true;
        await render();
      });

      filaBotones.append(btnContinuarPartida, btnReiniciar);
      recuadroPrincipal.append(filaBotones);

      if (confirmarReinicio) {
        const confirmar = doc.createElement('div');
        confirmar.setAttribute('data-zona', 'confirmar-reinicio');
        confirmar.setAttribute('role', 'alertdialog');

        const pregunta = doc.createElement('h3');
        pregunta.textContent = TX.libro.reiniciarPregunta(misionActualNum);
        const explica = doc.createElement('p');
        explica.textContent = TX.libro.reiniciarExplica;

        const salen = (libroDoc.heroes ?? []).filter((h) => h?.entrada === misionActualNum && heroeSinEstrenar(libroDoc, h.personaje));
        const avisoSalen = salen.length ? doc.createElement('p') : null;
        if (avisoSalen) avisoSalen.textContent = TX.libro.reiniciarQuitados(salen.map((h) => nombresPorId.get(h.personaje) || 'Héroe'));

        const btnSi = doc.createElement('button');
        btnSi.setAttribute('type', 'button');
        btnSi.setAttribute('data-accion', 'reiniciar-si');
        btnSi.className = 'btn btn-principal';
        btnSi.textContent = TX.libro.reiniciarSi;
        btnSi.addEventListener('click', async () => {
          try {
            const res = await contexto?.controlador?.reiniciarMision?.(libroDoc.id);
            if (res?.ok) {
              avisoLocal = { tipo: 'info', texto: TX.libro.reiniciarHecho };
              navegar('jugar', `nueva/campana/${libroDoc.id}/${misionActualNum}`);
              return;
            }
            avisoLocal = { tipo: 'error', texto: res?.texto || 'No se pudo reiniciar la misión. Inténtalo de nuevo.' };
          } catch (_) {
            avisoLocal = { tipo: 'error', texto: 'No se pudo reiniciar la misión. Inténtalo de nuevo.' };
          }
          await render();
        });

        const btnVolver = doc.createElement('button');
        btnVolver.setAttribute('type', 'button');
        btnVolver.setAttribute('data-accion', 'reiniciar-volver');
        btnVolver.className = 'btn btn-secundario';
        btnVolver.textContent = TX.libro.reiniciarVolver;
        btnVolver.addEventListener('click', async () => {
          confirmarReinicio = false;
          await render();
        });

        confirmar.append(pregunta, explica);
        if (avisoSalen) confirmar.append(avisoSalen);
        confirmar.append(btnSi, btnVolver);
        recuadroPrincipal.append(confirmar);
      }
    } else if (libroDoc.fase === 'por_anotar') {
      const h2PorAnotar = doc.createElement('h2');
      h2PorAnotar.textContent = `Misión ${misionActualNum} terminada`;
      recuadroPrincipal.append(h2PorAnotar);

      const expPorAnotar = doc.createElement('p');
      expPorAnotar.textContent = 'Los resultados y recompensas de la misión están listos para ser anotados en el libro.';
      recuadroPrincipal.append(expPorAnotar);

      const btnAnotar = doc.createElement('button');
      btnAnotar.setAttribute('type', 'button');
      btnAnotar.setAttribute('data-accion', 'anotar-mision');
      btnAnotar.className = 'btn btn-principal btn-grande';
      btnAnotar.textContent = TX.libro.anotarMision(misionActualNum);
      btnAnotar.addEventListener('click', () => {
        navegar('campanas', `libro/${libroDoc.id}/fin`);
      });

      recuadroPrincipal.append(btnAnotar);
    } else if (libroDoc.fase === 'pueblo') {
      const h2Pueblo = doc.createElement('h2');
      h2Pueblo.textContent = 'Descanso en el pueblo';
      recuadroPrincipal.append(h2Pueblo);

      const expPueblo = doc.createElement('p');
      expPueblo.textContent = 'Los héroes han descansado, recuperando sus puntos de cuerpo y mente.';
      recuadroPrincipal.append(expPueblo);

      const btnPueblo = doc.createElement('button');
      btnPueblo.setAttribute('type', 'button');
      btnPueblo.setAttribute('data-accion', 'ir-pueblo');
      btnPueblo.className = 'btn btn-principal btn-grande';
      btnPueblo.textContent = TX.libro.irPueblo;
      btnPueblo.addEventListener('click', () => {
        navegar('campanas', `libro/${libroDoc.id}/pueblo`);
      });

      recuadroPrincipal.append(btnPueblo);
    }

    fragmento.push(recuadroPrincipal);

    const fotos = Array.isArray(libroDoc.fotos) ? libroDoc.fotos : [];
    const jugadasSinFoto = misionesLista.filter((m) => m?.anotada === true && !fotos.some((f) => f?.mision === m.orden)).map((m) => m.orden);
    if (fotos.length || jugadasSinFoto.length) {
      const details = doc.createElement('details');
      details.setAttribute('data-zona', 'volver-mision');
      const summary = doc.createElement('summary'); summary.textContent = TX.libro.volverMisionTitulo; details.append(summary);
      for (const foto of [...fotos].sort((a, b) => b.mision - a.mision)) {
        const fila = doc.createElement('div'); fila.className = 'campana-acciones'; fila.style.alignItems = 'center';
        const fecha = String(foto.fecha || '').match(/^\d{4}-(\d{2})-(\d{2})/);
        const etiqueta = doc.createElement('span'); etiqueta.textContent = `Misión ${foto.mision} · ${fecha ? `${fecha[2]}/${fecha[1]}` : ''}`;
        const boton = doc.createElement('button'); boton.setAttribute('type', 'button'); boton.setAttribute('data-accion', 'volver-a-mision'); boton.setAttribute('data-mision', String(foto.mision)); boton.className = 'btn btn-secundario'; boton.textContent = TX.libro.volverAqui;
        boton.addEventListener('click', async () => { confirmarVolver = foto.mision; await render(); });
        fila.append(etiqueta, boton); details.append(fila);
      }
      if (jugadasSinFoto.length) {
        const sin = doc.createElement('p'); sin.setAttribute('data-zona', 'sin-foto');
        sin.textContent = `${jugadasSinFoto.length === 1 ? 'Misión' : 'Misiones'} ${tramosDeMisiones(jugadasSinFoto)}: sin foto (jugadas antes de este cambio)`;
        details.append(sin);
      }
      if (confirmarVolver !== null) {
        details.open = true; // A5: al redibujar, la confirmación no puede quedar escondida en el desplegable cerrado
        const dialogo = doc.createElement('div'); dialogo.setAttribute('data-zona', 'confirmar-volver'); dialogo.setAttribute('role', 'alertdialog');
        const pregunta = doc.createElement('h3'); pregunta.textContent = TX.libro.volverPregunta(confirmarVolver);
        const explica = doc.createElement('p'); explica.textContent = TX.libro.volverExplica; dialogo.append(pregunta, explica);
        const foto = fotos.find((f) => f?.mision === confirmarVolver);
        const ids = new Set((foto?.personajes ?? []).map((p) => p.id));
        const posteriores = personajesDocs.filter((p) => p?.origen === `campana:${libroDoc.id}` && !ids.has(p.id));
        if (posteriores.length) { const p = doc.createElement('p'); p.textContent = TX.libro.volverQuitados(posteriores.map((x) => x.nombre || 'Héroe')); dialogo.append(p); }
        const si = doc.createElement('button'); si.setAttribute('type', 'button'); si.setAttribute('data-accion', 'volver-si'); si.className = 'btn btn-principal'; si.textContent = TX.libro.volverAqui;
        si.addEventListener('click', async () => { const n = confirmarVolver; const res = await contexto?.controlador?.volverAMision?.(libroDoc.id, n); confirmarVolver = null; avisoLocal = res?.ok ? { tipo: 'info', texto: TX.libro.volverHecho(n) } : { tipo: 'error', texto: res?.texto || 'No se pudo volver a esa misión.' }; await render(); });
        const cancelar = doc.createElement('button'); cancelar.setAttribute('type', 'button'); cancelar.setAttribute('data-accion', 'volver-cancelar'); cancelar.className = 'btn btn-secundario'; cancelar.textContent = TX.libro.volverCancelar;
        cancelar.addEventListener('click', async () => { confirmarVolver = null; await render(); });
        const filaSi = doc.createElement('div'); filaSi.className = 'campana-acciones'; filaSi.append(si, cancelar); dialogo.append(filaSi); details.append(dialogo);
      }
      fragmento.push(details);
    }

    // ----------------------------------------------------------------------
    // Lista de misiones de la campaña
    // ----------------------------------------------------------------------
    const misionesSec = doc.createElement('section');
    misionesSec.setAttribute('data-zona', 'misiones');

    const h2MisionesTitulo = doc.createElement('h2');
    h2MisionesTitulo.textContent = TX.libro.misionesTitulo;
    misionesSec.append(h2MisionesTitulo);

    const listaMisionesUl = doc.createElement('ul');
    listaMisionesUl.setAttribute('data-lista', 'misiones');
    listaMisionesUl.className = 'lista-misiones';

    for (const m of misionesLista) {
      if (!m) continue;
      const orden = Number.isInteger(m.orden) ? m.orden : 1;
      const meta = metaMisionesCampana.find((x) => x && x.orden === orden) || {};

      const li = doc.createElement('li');
      li.setAttribute('data-mision-orden', String(orden));
      li.setAttribute('data-mision-estado', m.estado || 'pendiente');

      const cabFila = doc.createElement('div');
      cabFila.className = 'mision-item-cabecera';

      const badgeEstado = doc.createElement('span');
      badgeEstado.className = 'badge-estado';

      if (m.estado === 'hecha') {
        badgeEstado.classList.add('badge-hecha');
        badgeEstado.textContent = TX.libro.estadoMision.hecha;
      } else if (orden === misionActualNum && libroDoc.estado !== 'terminada') {
        badgeEstado.classList.add('badge-actual');
        badgeEstado.textContent = TX.libro.estadoMision.laQueToca;
      } else {
        badgeEstado.classList.add('badge-pendiente');
        badgeEstado.textContent = TX.libro.estadoMision.pendiente;
      }

      const titSpan = doc.createElement('strong');
      titSpan.textContent = `Misión ${orden}: ${meta.titulo || m.titulo || ('Misión ' + orden)}`;

      cabFila.append(badgeEstado, titSpan);

      if (Number.isInteger(m.intentos) && m.intentos > 1) {
        const intentosSpan = doc.createElement('span');
        intentosSpan.setAttribute('data-campo', 'intentos');
        intentosSpan.className = 'mision-intentos';
        intentosSpan.textContent = TX.libro.intentos(m.intentos);
        cabFila.append(intentosSpan);
      }

      li.append(cabFila);

      if (typeof meta.resumen === 'string' && meta.resumen.trim().length > 0) {
        const resP = doc.createElement('p');
        resP.className = 'campana-tarjeta-descripcion';
        resP.textContent = meta.resumen.trim();
        li.append(resP);
      }

      listaMisionesUl.append(li);
    }

    misionesSec.append(listaMisionesUl);
    fragmento.push(misionesSec);

    // ----------------------------------------------------------------------
    // Héroes de la campaña
    // ----------------------------------------------------------------------
    const heroesSec = doc.createElement('section');
    heroesSec.setAttribute('data-zona', 'heroes');

    const h2Heroes = doc.createElement('h2');
    h2Heroes.textContent = TX.libro.heroesTitulo;
    heroesSec.append(h2Heroes);

    const heroesLista = Array.isArray(libroDoc.heroes) ? libroDoc.heroes : [];

    if (heroesLista.length === 0) {
      const sinHeroesP = doc.createElement('p');
      sinHeroesP.setAttribute('data-zona', 'sin-heroes');
      sinHeroesP.className = 'campanas-vacio';
      sinHeroesP.textContent = TX.libro.sinHeroes;
      heroesSec.append(sinHeroesP);
    } else {
      const activos = heroesLista.filter((h) => h && h.estado === 'activo');
      const caidos = heroesLista.filter((h) => h && h.estado === 'caido');
      const retirados = heroesLista.filter((h) => h && h.estado === 'retirado');

      if (activos.length > 0) {
        const rejillaActivos = doc.createElement('div');
        rejillaActivos.setAttribute('data-lista', 'heroes-activos');
        rejillaActivos.className = 'heroes-grid';

        for (const h of activos) {
          const pjDoc = personajesDocs.find((p) => p && p.id === h.personaje) || {};
          const nombreHeroe = pjDoc.nombre || humanizarTexto(h.personaje);
          const miniaturaRef = pjDoc.imagenes?.miniatura || pjDoc.miniatura || h.personaje;
          const urlImg = resolverUrlMiniatura(miniaturaRef, contexto);

          const tarjeta = doc.createElement('article');
          tarjeta.setAttribute('data-heroe-id', h.personaje);
          tarjeta.className = 'heroe-tarjeta';

          const filaAvatar = doc.createElement('div');
          filaAvatar.className = 'heroe-fila-avatar';

          const respaldo = doc.createElement('div');
          respaldo.setAttribute('data-miniatura', 'respaldo');
          respaldo.className = 'carta-respaldo';
          respaldo.textContent = nombreHeroe.slice(0, 2).toUpperCase() || 'H';

          if (urlImg) {
            respaldo.hidden = true;
            const img = doc.createElement('img');
            img.setAttribute('src', urlImg);
            img.setAttribute('alt', `Miniatura de ${nombreHeroe}`);
            img.setAttribute('data-miniatura', 'imagen');
            img.className = 'avatar-miniatura';
            img.addEventListener('error', () => {
              img.hidden = true;
              respaldo.hidden = false;
            });
            filaAvatar.append(img, respaldo);
          } else {
            filaAvatar.append(respaldo);
          }

          const infoDiv = doc.createElement('div');
          const nomH3 = doc.createElement('h3');
          nomH3.textContent = nombreHeroe;
          infoDiv.append(nomH3);

          if (pjDoc.clase) {
            const claseP = doc.createElement('span');
            claseP.className = 'campana-tarjeta-meta';
            claseP.textContent = humanizarTexto(pjDoc.clase);
            infoDiv.append(claseP);
          }
          filaAvatar.append(infoDiv);
          tarjeta.append(filaAvatar);

          const cifrasP = doc.createElement('p');
          cifrasP.className = 'campana-tarjeta-meta';
          const oroPj = pjDoc.oro ?? pjDoc.cifras?.oro ?? 0;
          const mj = misionesJugadasPorHeroe(libroDoc, h.personaje);
          cifrasP.textContent = `Oro: ${oroPj} · ${mj === 1 ? '1 misión jugada' : `${mj} misiones jugadas`}`;
          tarjeta.append(cifrasP);

          const btnVerHeroe = doc.createElement('button');
          btnVerHeroe.setAttribute('type', 'button');
          btnVerHeroe.setAttribute('data-accion', 'ver-heroe');
          btnVerHeroe.className = 'btn btn-secundario';
          btnVerHeroe.textContent = 'Ver héroe';
          btnVerHeroe.addEventListener('click', () => {
            navegar('campanas', `libro/${libroDoc.id}/heroe/${h.personaje}`);
          });

          tarjeta.append(btnVerHeroe);
          const sinEstrenar = heroeSinEstrenar(libroDoc, h.personaje);
          if (libroDoc.fase !== 'jugando') { // 15/12/2026: también quien ya jugó (se retira, no se borra)
            const quitar = doc.createElement('button'); quitar.setAttribute('type', 'button'); quitar.setAttribute('data-accion', 'quitar-heroe'); quitar.className = 'btn btn-secundario'; quitar.textContent = TX.libro.quitarHeroe;
            quitar.addEventListener('click', async () => { confirmarQuitar = h.personaje; await render(); }); tarjeta.append(quitar);
            if (confirmarQuitar === h.personaje) {
              const dialogo = doc.createElement('div'); dialogo.setAttribute('data-zona', 'confirmar-quitar'); dialogo.setAttribute('role', 'alertdialog');
              const q = doc.createElement('h3'); q.textContent = TX.libro.quitarPregunta(nombreHeroe);
              const original = doc.createElement('p'); original.textContent = sinEstrenar ? TX.libro.quitarOriginal(nombreHeroe) : TX.libro.quitarJugado(nombreHeroe);
              const si = doc.createElement('button'); si.setAttribute('type', 'button'); si.setAttribute('data-accion', 'quitar-si'); si.className = 'btn btn-principal'; si.textContent = TX.libro.quitarSi;
              si.addEventListener('click', async () => { const res = await contexto?.controlador?.quitarHeroe?.(libroDoc.id, h.personaje); confirmarQuitar = null; if (!res?.ok) avisoLocal = { tipo: 'error', texto: res?.texto || 'No se pudo quitar al héroe.' }; await render(); });
              const volver = doc.createElement('button'); volver.setAttribute('type', 'button'); volver.setAttribute('data-accion', 'quitar-volver'); volver.className = 'btn btn-secundario'; volver.textContent = TX.libro.quitarVolver;
              volver.addEventListener('click', async () => { confirmarQuitar = null; await render(); });
              dialogo.append(q, original, si, volver); tarjeta.append(dialogo);
            }
          }
          rejillaActivos.append(tarjeta);
        }

        heroesSec.append(rejillaActivos);
      }

      // Caídos aparte
      if (caidos.length > 0) {
        const secCaidos = doc.createElement('div');
        secCaidos.setAttribute('data-zona', 'heroes-caidos');
        secCaidos.className = 'seccion-caidos';

        const h3Caidos = doc.createElement('h3');
        h3Caidos.textContent = TX.libro.heroesCaidosTitulo;
        secCaidos.append(h3Caidos);

        const rejillaCaidos = doc.createElement('div');
        rejillaCaidos.setAttribute('data-lista', 'heroes-caidos');
        rejillaCaidos.className = 'heroes-grid';

        for (const h of caidos) {
          const pjDoc = personajesDocs.find((p) => p && p.id === h.personaje) || {};
          const nombreHeroe = pjDoc.nombre || humanizarTexto(h.personaje);
          const miniaturaRef = pjDoc.imagenes?.miniatura || pjDoc.miniatura || h.personaje;
          const urlImg = resolverUrlMiniatura(miniaturaRef, contexto);

          const tarjeta = doc.createElement('article');
          tarjeta.setAttribute('data-heroe-id', h.personaje);
          tarjeta.setAttribute('data-estado', 'caido');
          tarjeta.className = 'heroe-tarjeta heroe-caido';

          const filaAvatar = doc.createElement('div');
          filaAvatar.className = 'heroe-fila-avatar';

          const respaldo = doc.createElement('div');
          respaldo.setAttribute('data-miniatura', 'respaldo');
          respaldo.className = 'carta-respaldo';
          respaldo.textContent = nombreHeroe.slice(0, 2).toUpperCase() || 'H';

          if (urlImg) {
            respaldo.hidden = true;
            const img = doc.createElement('img');
            img.setAttribute('src', urlImg);
            img.setAttribute('alt', `Miniatura de ${nombreHeroe}`);
            img.setAttribute('data-miniatura', 'imagen');
            img.className = 'avatar-miniatura';
            img.addEventListener('error', () => {
              img.hidden = true;
              respaldo.hidden = false;
            });
            filaAvatar.append(img, respaldo);
          } else {
            filaAvatar.append(respaldo);
          }

          const infoDiv = doc.createElement('div');
          const nomH3 = doc.createElement('h3');
          nomH3.textContent = nombreHeroe;
          infoDiv.append(nomH3);
          filaAvatar.append(infoDiv);
          tarjeta.append(filaAvatar);

          const cayoMision = h.caida?.mision || misionActualNum;
          const avisoCaidoP = doc.createElement('p');
          avisoCaidoP.className = 'caida-aviso';
          avisoCaidoP.textContent = TX.libro.cayoEnMision(cayoMision);
          tarjeta.append(avisoCaidoP);

          rejillaCaidos.append(tarjeta);
        }

        secCaidos.append(rejillaCaidos);
        heroesSec.append(secCaidos);
      }

      // Retirados aparte
      if (retirados.length > 0) {
        const secRetirados = doc.createElement('div');
        secRetirados.setAttribute('data-zona', 'heroes-retirados');
        secRetirados.className = 'seccion-caidos';

        const h3Retirados = doc.createElement('h3');
        h3Retirados.textContent = TX.libro.heroesRetiradosTitulo;
        secRetirados.append(h3Retirados);

        const rejillaRetirados = doc.createElement('div');
        rejillaRetirados.setAttribute('data-lista', 'heroes-retirados');
        rejillaRetirados.className = 'heroes-grid';

        for (const h of retirados) {
          const pjDoc = personajesDocs.find((p) => p && p.id === h.personaje) || {};
          const nombreHeroe = pjDoc.nombre || humanizarTexto(h.personaje);
          const miniaturaRef = pjDoc.imagenes?.miniatura || pjDoc.miniatura || h.personaje;
          const urlImg = resolverUrlMiniatura(miniaturaRef, contexto);

          const tarjeta = doc.createElement('article');
          tarjeta.setAttribute('data-heroe-id', h.personaje);
          tarjeta.setAttribute('data-estado', 'retirado');
          tarjeta.className = 'heroe-tarjeta heroe-caido';

          const filaAvatar = doc.createElement('div');
          filaAvatar.className = 'heroe-fila-avatar';

          const respaldo = doc.createElement('div');
          respaldo.setAttribute('data-miniatura', 'respaldo');
          respaldo.className = 'carta-respaldo';
          respaldo.textContent = nombreHeroe.slice(0, 2).toUpperCase() || 'H';

          if (urlImg) {
            respaldo.hidden = true;
            const img = doc.createElement('img');
            img.setAttribute('src', urlImg);
            img.setAttribute('alt', `Miniatura de ${nombreHeroe}`);
            img.setAttribute('data-miniatura', 'imagen');
            img.className = 'avatar-miniatura';
            img.addEventListener('error', () => {
              img.hidden = true;
              respaldo.hidden = false;
            });
            filaAvatar.append(img, respaldo);
          } else {
            filaAvatar.append(respaldo);
          }

          const infoDiv = doc.createElement('div');
          const nomH3 = doc.createElement('h3');
          nomH3.textContent = nombreHeroe;
          infoDiv.append(nomH3);
          filaAvatar.append(infoDiv);
          tarjeta.append(filaAvatar);

          const avisoRetiradoP = doc.createElement('p');
          avisoRetiradoP.className = 'campana-tarjeta-meta';
          avisoRetiradoP.textContent = TX.libro.retiradoTrasMision(h.retiro?.mision);
          tarjeta.append(avisoRetiradoP);

          rejillaRetirados.append(tarjeta);
        }

        secRetirados.append(rejillaRetirados);
        heroesSec.append(secRetirados);
      }
    }

    fragmento.push(heroesSec);

    // ----------------------------------------------------------------------
    // Pistas descubiertas
    // ----------------------------------------------------------------------
    const pistasLista = Array.isArray(libroDoc.pistas) ? libroDoc.pistas : [];
    if (pistasLista.length > 0) {
      const pistasSec = doc.createElement('section');
      pistasSec.setAttribute('data-zona', 'pistas');
      pistasSec.className = 'seccion-pistas';

      const h2Pistas = doc.createElement('h2');
      h2Pistas.textContent = TX.libro.pistasTitulo;
      pistasSec.append(h2Pistas);

      const ulPistas = doc.createElement('ul');
      ulPistas.setAttribute('data-lista', 'pistas');
      ulPistas.className = 'pistas-lista';

      for (const p of pistasLista) {
        if (!p) continue;
        const li = doc.createElement('li');
        li.textContent = typeof p === 'string' ? humanizarTexto(p) : String(p);
        ulPistas.append(li);
      }

      pistasSec.append(ulPistas);
      fragmento.push(pistasSec);
    }

    // ----------------------------------------------------------------------
    // Acciones de pie: Exportar copia en fichero
    // ----------------------------------------------------------------------
    const pieAcciones = doc.createElement('section');
    pieAcciones.className = 'seccion-acciones-pie';

    const btnExportar = doc.createElement('button');
    btnExportar.setAttribute('type', 'button');
    btnExportar.setAttribute('data-accion', 'exportar-fichero');
    btnExportar.className = 'btn btn-secundario';
    btnExportar.textContent = TX.libro.guardarFichero;

    btnExportar.addEventListener('click', async () => {
      try {
        const sobre = await contexto?.controlador?.exportar?.(libroDoc.id);
        if (sobre && sobre.ok !== false) {
          const fechaStr = libroDoc.modificado || libroDoc.creado || 'hoy';
          descargarArchivo(doc, {
            nombre: `deshero-campana-${libroDoc.campana_id}-${fechaStr}.json`,
            texto: JSON.stringify(sobre, null, 2),
          });
          avisoLocal = { tipo: 'exito', texto: TX.libro.exportarExito };
          await render();
        } else {
          avisoLocal = { tipo: 'error', texto: sobre?.texto || TX.libro.errorExportar };
          await render();
        }
      } catch (err) {
        avisoLocal = { tipo: 'error', texto: err?.message || TX.libro.errorExportar };
        await render();
      }
    });

    pieAcciones.append(btnExportar);
    fragmento.push(pieAcciones);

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
        errorNodo.textContent = err?.message || TX.libro.errorCargarLibro;
        raiz.replaceChildren(errorNodo);
      }
    }
    return resultado;
  })();

  promesaInicial.desmontar = resultado.desmontar;

  return promesaInicial;
}
