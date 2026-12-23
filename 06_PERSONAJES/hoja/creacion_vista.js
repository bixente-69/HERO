// 06_PERSONAJES · creacion_vista.js
// Panel de creación de personaje según CONTRATO_A8x.md (§2.2).
// Tira de héroes, carta grande (volteable), resumen compacto, campos y botones.

import { calcularIniciales, limpiarJerga } from './selector_vista.js';
import { dibujarCarta } from './carta_vista.js';
import { dibujarResumenHeroe } from './resumen_vista.js';
import { urlImagen as defaultUrlImagen } from './pieza.js';
import { resumenDeBase } from '../logica/resumen.js';
import { SIN_NOMBRE } from './textos.js';

function asegurarEstilosResumen(doc) {
  const head = doc?.head || doc?.defaultView?.document?.head || (typeof document !== 'undefined' ? document?.head : null);
  if (!head) return;
  const yaExiste = Array.from(head.children || []).some(
    (hijo) => hijo.getAttribute?.('id') === 'resumen-estilo' || hijo.id === 'resumen-estilo'
  );
  if (yaExiste) return;
  const link = doc.createElement('link');
  link.setAttribute('rel', 'stylesheet');
  link.setAttribute('id', 'resumen-estilo');
  link.id = 'resumen-estilo';
  link.setAttribute('href', new URL('./resumen.css', import.meta.url).href);
  head.append(link);
}

export function dibujarPanelCreacion(doc, datos = {}, manejadores = {}) {
  if (!doc) throw new TypeError('doc obligatorio');
  asegurarEstilosResumen(doc);

  const panel = doc.createElement('div');
  panel.setAttribute('data-panel', 'nuevo');
  panel.setAttribute('data-hoja', 'creacion');
  panel.className = 'panel-nuevo creacion-panel';

  const sinCatalogo = Boolean(datos.sinCatalogo);
  const heroes = Array.isArray(datos.heroes) ? datos.heroes : [];
  const resolverUrlImagen = typeof datos.urlImagen === 'function' ? datos.urlImagen : defaultUrlImagen;

  // Si no hay catálogo o no hay héroes
  if (sinCatalogo || heroes.length === 0) {
    const aviso = doc.createElement('p');
    aviso.setAttribute('data-aviso', 'sin-catalogo');
    aviso.className = 'creacion-aviso-sin-catalogo';
    aviso.textContent = 'No hay catálogo: no se puede crear un héroe';
    panel.append(aviso);

    const acciones = doc.createElement('div');
    acciones.className = 'creacion-acciones';

    const btnCrear = doc.createElement('button');
    btnCrear.type = 'button';
    btnCrear.setAttribute('type', 'button');
    btnCrear.setAttribute('data-accion', 'crear');
    btnCrear.disabled = true;
    btnCrear.setAttribute('disabled', '');
    btnCrear.textContent = 'Crear héroe';
    acciones.append(btnCrear);

    const btnCancelar = doc.createElement('button');
    btnCancelar.type = 'button';
    btnCancelar.setAttribute('type', 'button');
    btnCancelar.setAttribute('data-accion', 'cancelar');
    btnCancelar.textContent = 'Cancelar';
    btnCancelar.addEventListener('click', () => {
      if (typeof manejadores.onCancelar === 'function') manejadores.onCancelar();
    });
    acciones.append(btnCancelar);

    panel.append(acciones);
    return panel;
  }

  // Al arrancar el panel hay SIEMPRE un héroe seleccionado (el primero de la lista si no se pasa otro)
  let heroeSeleccionado = (datos.heroe && heroes.some((h) => h.id === datos.heroe))
    ? datos.heroe
    : heroes[0].id;

  function obtenerResumen(heroeRef) {
    if (typeof datos.resumenBase === 'function') {
      try {
        const r = datos.resumenBase(heroeRef);
        if (r) return r;
      } catch (_) {}
    }
    const cat = typeof datos.catalogo === 'function' ? datos.catalogo() : (datos.catalogo ?? null);
    if (cat?.personajes?.[heroeRef]) {
      try {
        return resumenDeBase(heroeRef, cat, { fecha: '2026-01-01' });
      } catch (_) {}
    }
    const heroeObj = heroes.find((h) => h.id === heroeRef);
    const entrada = typeof datos.entradaCatalogo === 'function'
      ? datos.entradaCatalogo(heroeRef)
      : (cat?.personajes?.[heroeRef] ?? heroeObj);
    return {
      id: 'borrador',
      nombre: entrada?.nombre ?? heroeObj?.nombre ?? SIN_NOMBRE,
      heroe_base: heroeRef,
      titulo: entrada?.titulo ?? heroeObj?.titulo ?? null,
      clase: entrada?.clase_hq ?? entrada?.clase ?? heroeObj?.clase_hq ?? heroeObj?.clase ?? null,
      estado: 'activo',
      origen: 'suelto',
      cifras: {
        pc: entrada?.stats?.[0]?.pc ?? 10,
        pc_max: entrada?.stats?.[0]?.pc ?? 10,
        pm: entrada?.stats?.[0]?.pm ?? 0,
        pm_max: entrada?.stats?.[0]?.pm ?? 0,
        ataque_dados: entrada?.stats?.[0]?.ataque ?? 2,
        defensa_dados: entrada?.stats?.[0]?.defensa ?? 2,
        movimiento_dados: 2,
        oro: 0
      },
      piezas: [],
      hechizos: [],
      misiones: 0,
      imagenes: {
        miniatura: entrada?.miniatura ?? heroeObj?.miniatura ?? null,
        miniatura_estado: entrada?.miniatura_estado ?? heroeObj?.miniatura_estado ?? null,
        arte: entrada?.imagenes?.arte ?? heroeObj?.imagenes?.arte ?? null,
        carta_anverso: entrada?.imagenes?.carta_anverso ?? heroeObj?.imagenes?.carta_anverso ?? null,
        carta_reverso: entrada?.imagenes?.carta_reverso ?? heroeObj?.imagenes?.carta_reverso ?? null
      }
    };
  }

  function construirDatosCarta(heroeRef, resumenHeroe) {
    const heroeObj = heroes.find((h) => h.id === heroeRef) || { id: heroeRef, nombre: SIN_NOMBRE };
    const cat = typeof datos.catalogo === 'function' ? datos.catalogo() : (datos.catalogo ?? null);
    const entradaHeroe = typeof datos.entradaCatalogo === 'function'
      ? datos.entradaCatalogo(heroeRef)
      : (cat?.personajes?.[heroeRef] ?? heroeObj);

    const equipadosNombres = (resumenHeroe?.piezas || [])
      .filter((eq) => Boolean(eq.equipado))
      .map((eq) => eq.nombre);

    return {
      id: resumenHeroe?.id ?? 'borrador',
      nombre: resumenHeroe?.nombre ?? entradaHeroe?.nombre ?? heroeObj.nombre ?? SIN_NOMBRE,
      titulo: resumenHeroe?.titulo ?? entradaHeroe?.titulo ?? heroeObj.titulo ?? null,
      clase: resumenHeroe?.clase ?? entradaHeroe?.clase_hq ?? entradaHeroe?.clase ?? heroeObj.clase_hq ?? null,
      heroe_base: heroeRef,
      estado: resumenHeroe?.estado ?? 'activo',
      imagenes: resumenHeroe?.imagenes ?? entradaHeroe?.imagenes ?? heroeObj.imagenes ?? null,
      miniatura: resumenHeroe?.imagenes?.miniatura ?? entradaHeroe?.miniatura ?? heroeObj.miniatura ?? null,
      miniatura_estado: resumenHeroe?.imagenes?.miniatura_estado ?? entradaHeroe?.miniatura_estado ?? heroeObj.miniatura_estado ?? null,
      habilidad: entradaHeroe?.habilidad ?? heroeObj.habilidad ?? null,
      pc: resumenHeroe?.cifras?.pc ?? 0,
      pc_max: resumenHeroe?.cifras?.pc_max ?? 0,
      pm: resumenHeroe?.cifras?.pm ?? 0,
      pm_max: resumenHeroe?.cifras?.pm_max ?? 0,
      ataque: resumenHeroe?.cifras?.ataque_dados ?? 0,
      ataque_texto: resumenHeroe?.cifras?.ataque_texto ?? null,
      defensa: resumenHeroe?.cifras?.defensa_dados ?? 0,
      movimiento: resumenHeroe?.cifras?.movimiento_dados ?? 0,
      oro: resumenHeroe?.cifras?.oro ?? 0,
      equipados: equipadosNombres
    };
  }

  // 1. Tira de héroes [data-zona="elegir-heroe"] (role="radiogroup")
  const tiraHeroes = doc.createElement('div');
  tiraHeroes.setAttribute('data-zona', 'elegir-heroe');
  tiraHeroes.setAttribute('role', 'radiogroup');
  tiraHeroes.setAttribute('aria-label', 'Elegir héroe');
  tiraHeroes.className = 'creacion-tira-heroes';

  const botonesHeroes = [];

  for (const h of heroes) {
    const esSeleccionado = h.id === heroeSeleccionado;
    const btnHeroe = doc.createElement('button');
    btnHeroe.type = 'button';
    btnHeroe.setAttribute('type', 'button');
    btnHeroe.setAttribute('data-heroe', h.id);
    btnHeroe.setAttribute('role', 'radio');
    btnHeroe.setAttribute('aria-checked', esSeleccionado ? 'true' : 'false');
    btnHeroe.setAttribute('data-seleccionado', esSeleccionado ? 'si' : 'no');
    btnHeroe.setAttribute('tabindex', esSeleccionado ? '0' : '-1');
    if ('ariaChecked' in btnHeroe) btnHeroe.ariaChecked = esSeleccionado ? 'true' : 'false';
    btnHeroe.className = 'creacion-heroe-boton';

    // Miniatura o respaldo con iniciales
    const rutaMini = (h.miniatura && h.miniatura_estado !== 'pendiente') ? h.miniatura : null;
    const urlMini = (rutaMini && typeof resolverUrlImagen === 'function') ? resolverUrlImagen(rutaMini) : null;
    const iniciales = calcularIniciales(h.nombre || SIN_NOMBRE);

    if (urlMini) {
      const img = doc.createElement('img');
      img.setAttribute('src', urlMini);
      img.src = urlMini;
      const alt = h.nombre ? `Miniatura de ${h.nombre}` : 'Miniatura de héroe';
      img.setAttribute('alt', alt);
      img.alt = alt;
      img.setAttribute('decoding', 'async');
      img.className = 'creacion-heroe-img';

      img.addEventListener('error', () => {
        const resp = doc.createElement('span');
        resp.className = 'creacion-heroe-respaldo';
        resp.textContent = iniciales;
        if (typeof img.replaceWith === 'function') {
          img.replaceWith(resp);
        } else if (img.parentNode) {
          if (typeof img.parentNode.replaceChild === 'function') {
            img.parentNode.replaceChild(resp, img);
          } else if (Array.isArray(img.parentNode.children)) {
            const idx = img.parentNode.children.indexOf(img);
            if (idx !== -1) {
              img.parentNode.children[idx] = resp;
              resp.parentNode = img.parentNode;
            } else {
              img.hidden = true;
              img.parentNode.append(resp);
            }
          }
        }
      });
      btnHeroe.append(img);
    } else {
      const resp = doc.createElement('span');
      resp.className = 'creacion-heroe-respaldo';
      resp.textContent = iniciales;
      btnHeroe.append(resp);
    }

    const spanNombre = doc.createElement('span');
    spanNombre.className = 'creacion-heroe-nombre';
    spanNombre.textContent = limpiarJerga(h.nombre) || SIN_NOMBRE;
    btnHeroe.append(spanNombre);

    btnHeroe.addEventListener('click', () => {
      seleccionarHeroe(h.id, true);
    });

    botonesHeroes.push(btnHeroe);
    tiraHeroes.append(btnHeroe);
  }

  // Teclado con flechas ←/→ para mover la selección
  const manejarTeclado = (e) => {
    if (!e) return;
    const targetTag = (e.target?.tagName || '').toLowerCase();
    if (targetTag === 'input' || targetTag === 'textarea' || targetTag === 'select') return;

    const key = e.key || e.code;
    const code = e.keyCode;
    if (key === 'ArrowRight' || key === 'ArrowDown' || code === 39 || code === 40) {
      e.preventDefault?.();
      const idx = heroes.findIndex((h) => h.id === heroeSeleccionado);
      const nextIdx = (idx + 1) % heroes.length;
      seleccionarHeroe(heroes[nextIdx].id, true);
    } else if (key === 'ArrowLeft' || key === 'ArrowUp' || code === 37 || code === 38) {
      e.preventDefault?.();
      const idx = heroes.findIndex((h) => h.id === heroeSeleccionado);
      const prevIdx = (idx - 1 + heroes.length) % heroes.length;
      seleccionarHeroe(heroes[prevIdx].id, true);
    }
  };

  // Los keydown de los botones burbujean hasta la tira. Escuchar en varios
  // antepasados movería la selección más de una vez en un DOM real.
  tiraHeroes.addEventListener('keydown', manejarTeclado);

  panel.append(tiraHeroes);

  // 2. Carta grande [data-zona="carta-grande"]
  const zonaCartaGrande = doc.createElement('div');
  zonaCartaGrande.setAttribute('data-zona', 'carta-grande');
  zonaCartaGrande.className = 'creacion-carta-grande';

  let resumenActual = obtenerResumen(heroeSeleccionado);
  let datosCartaActual = construirDatosCarta(heroeSeleccionado, resumenActual);
  const cartaEl = dibujarCarta(doc, datosCartaActual, { urlImagen: resolverUrlImagen });
  cartaEl.removeAttribute('data-heroe');
  zonaCartaGrande.append(cartaEl);
  panel.append(zonaCartaGrande);

  // 3. Resumen [data-zona="resumen"]
  const zonaResumen = doc.createElement('div');
  zonaResumen.setAttribute('data-zona', 'resumen');
  zonaResumen.className = 'creacion-resumen-contenedor';
  zonaResumen.append(dibujarResumenHeroe(doc, resumenActual, { urlImagen: resolverUrlImagen }));
  panel.append(zonaResumen);

  // 4. Campos nombre / jugador
  const divCampos = doc.createElement('div');
  divCampos.className = 'creacion-campos';

  const heroeInicialObj = heroes.find((h) => h.id === heroeSeleccionado) || { id: heroeSeleccionado, nombre: SIN_NOMBRE };

  // Campo Nombre
  const labelNombre = doc.createElement('label');
  labelNombre.className = 'creacion-campo';
  const spanEtiNombre = doc.createElement('span');
  spanEtiNombre.className = 'creacion-etiqueta';
  spanEtiNombre.textContent = 'Nombre';

  const inputNombre = doc.createElement('input');
  inputNombre.type = 'text';
  inputNombre.setAttribute('type', 'text');
  inputNombre.setAttribute('data-campo', 'nombre');
  inputNombre.placeholder = heroeInicialObj.nombre || SIN_NOMBRE;
  inputNombre.value = datos.nombre || '';
  inputNombre.addEventListener('input', () => {
    if (typeof manejadores.onInputNombre === 'function') {
      manejadores.onInputNombre(inputNombre.value);
    }
  });

  labelNombre.append(spanEtiNombre, inputNombre);
  divCampos.append(labelNombre);

  // Campo Jugador
  const labelJugador = doc.createElement('label');
  labelJugador.className = 'creacion-campo';
  const spanEtiJugador = doc.createElement('span');
  spanEtiJugador.className = 'creacion-etiqueta';
  spanEtiJugador.textContent = 'Jugador (opcional)';

  const inputJugador = doc.createElement('input');
  inputJugador.type = 'text';
  inputJugador.setAttribute('type', 'text');
  inputJugador.setAttribute('data-campo', 'jugador');
  inputJugador.placeholder = 'Jugador (opcional)';
  inputJugador.value = datos.jugador || '';
  inputJugador.addEventListener('input', () => {
    if (typeof manejadores.onInputJugador === 'function') {
      manejadores.onInputJugador(inputJugador.value);
    }
  });

  labelJugador.append(spanEtiJugador, inputJugador);
  divCampos.append(labelJugador);

  panel.append(divCampos);

  // 5. Botones Crear héroe y Cancelar
  const divAcciones = doc.createElement('div');
  divAcciones.className = 'creacion-acciones';

  const btnCrear = doc.createElement('button');
  btnCrear.type = 'button';
  btnCrear.setAttribute('type', 'button');
  btnCrear.setAttribute('data-accion', 'crear');
  btnCrear.className = 'boton-primario';
  btnCrear.textContent = 'Crear héroe';
  btnCrear.addEventListener('click', () => {
    const nomVal = (inputNombre.value !== undefined ? String(inputNombre.value) : (datos.nombre || '')).trim();
    const jugVal = (inputJugador.value !== undefined ? String(inputJugador.value) : (datos.jugador || '')).trim();
    const payload = {
      heroe_base: heroeSeleccionado,
      nombre: nomVal.length > 0 ? nomVal : undefined,
      jugador: jugVal.length > 0 ? jugVal : undefined
    };
    if (typeof manejadores.onCrear === 'function') {
      manejadores.onCrear(payload);
    }
  });
  divAcciones.append(btnCrear);

  const btnCancelar = doc.createElement('button');
  btnCancelar.type = 'button';
  btnCancelar.setAttribute('type', 'button');
  btnCancelar.setAttribute('data-accion', 'cancelar');
  btnCancelar.textContent = 'Cancelar';
  btnCancelar.addEventListener('click', () => {
    if (typeof manejadores.onCancelar === 'function') {
      manejadores.onCancelar();
    }
  });
  divAcciones.append(btnCancelar);

  panel.append(divAcciones);

  function seleccionarHeroe(nuevoRef, enfocar = false) {
    if (!nuevoRef) return;
    const heroeObj = heroes.find((h) => h.id === nuevoRef) || { id: nuevoRef, nombre: SIN_NOMBRE };

    for (const b of botonesHeroes) {
      const esEste = b.getAttribute('data-heroe') === nuevoRef;
      b.setAttribute('data-seleccionado', esEste ? 'si' : 'no');
      b.setAttribute('aria-checked', esEste ? 'true' : 'false');
      b.setAttribute('tabindex', esEste ? '0' : '-1');
      if ('ariaChecked' in b) b.ariaChecked = esEste ? 'true' : 'false';
      if (b.dataset) b.dataset.seleccionado = esEste ? 'si' : 'no';
      if (esEste && enfocar) {
        b.focus?.();
        const tira = b.closest?.('[data-zona="elegir-heroe"]') || tiraHeroes;
        if (tira && typeof tira.scrollTo === 'function') {
          const offset = b.offsetLeft - tira.offsetLeft - (tira.clientWidth - b.clientWidth) / 2;
          tira.scrollTo({ left: Math.max(0, offset), behavior: 'auto' });
        } else {
          b.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
        }
      }
    }

    if (nuevoRef === heroeSeleccionado) return;
    heroeSeleccionado = nuevoRef;

    inputNombre.placeholder = heroeObj.nombre || SIN_NOMBRE;

    resumenActual = obtenerResumen(nuevoRef);
    datosCartaActual = construirDatosCarta(nuevoRef, resumenActual);

    const nuevaCarta = dibujarCarta(doc, datosCartaActual, { urlImagen: resolverUrlImagen });
    nuevaCarta.removeAttribute('data-heroe');
    zonaCartaGrande.replaceChildren(nuevaCarta);

    zonaResumen.replaceChildren(dibujarResumenHeroe(doc, resumenActual, { urlImagen: resolverUrlImagen }));

    if (typeof manejadores.onChangeHeroe === 'function') {
      manejadores.onChangeHeroe(nuevoRef);
    }
  }

  return panel;
}

export const dibujarPanelNuevo = dibujarPanelCreacion;
