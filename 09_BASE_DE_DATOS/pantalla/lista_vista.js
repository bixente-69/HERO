// Lista de un catálogo: pestañas, buscador, filtros y filas. El buscador se crea UNA vez para no perder el foco al teclear.
import { nombreDeExpansion } from '../logica/etiquetas.js';
import { el, humanizar, miniatura } from './dom.js';
import { TX } from './textos.js';
import { CATALOGOS_CON_CARTA, panelImpresion } from './impresion_vista.js';

// Reconstruye las opciones de un <select> conservando el valor elegido.
function rellenarSelect(select, opciones, valor) {
  const doc = select.ownerDocument;
  select.replaceChildren(...opciones.map(([v, t]) => el(doc, 'option', { value: v, texto: t })));
  select.value = valor ?? '';
}

function selector(doc, etiqueta, gancho, alCambiar) {
  const select = el(doc, 'select', { class: 'bd-select', 'data-basedatos': gancho, onchange: (e) => alCambiar(e.target.value) });
  return { select, nodo: el(doc, 'label', { class: 'bd-filtro' }, el(doc, 'span', { texto: etiqueta }), select) };
}

export function vistaLista(doc, controlador, deps = {}) {
  const tabs = el(doc, 'div', { class: 'bd-tabs', role: 'tablist', 'data-basedatos': 'pestanas' });
  const buscador = el(doc, 'input', {
    type: 'search', class: 'bd-buscador', 'data-basedatos': 'buscador', placeholder: TX.buscar, 'aria-label': TX.buscar,
    oninput: (e) => controlador.fijarFiltro({ texto: e.target.value }),
  });
  const fExpansion = selector(doc, TX.filtroExpansion, 'filtro-expansion', (v) => controlador.fijarFiltro({ expansion: v }));
  const fJuego = selector(doc, TX.filtroJuego, 'filtro-juego', (v) => controlador.fijarFiltro({ juego: v }));
  const fCapa = selector(doc, TX.filtroCapa, 'filtro-origen', (v) => controlador.fijarFiltro({ capa: v }));
  const filtros = el(doc, 'details', { class: 'bd-filtros', 'data-basedatos': 'filtros' },
    el(doc, 'summary', { texto: TX.filtros }), fExpansion.nodo, fJuego.nodo, fCapa.nodo);
  const anadir = el(doc, 'button', { type: 'button', class: 'bd-boton bd-primario', 'data-basedatos': 'anadir', texto: `＋ ${TX.anadir}`, onclick: () => controlador.iniciarCreacion() });
  const deshacer = el(doc, 'button', { type: 'button', class: 'bd-boton', 'data-basedatos': 'deshacer', texto: TX.deshacer, onclick: () => controlador.deshacer() });
  const imprimir = el(doc, 'button', { type: 'button', class: 'bd-boton', 'data-basedatos': 'imprimir', texto: TX.imprimir, onclick: () => controlador.abrirImpresion() });
  const cuentaMarcas = el(doc, 'span', { class: 'bd-resumen', 'data-basedatos': 'cuenta-marcadas' });
  const quitarMarcas = el(doc, 'button', { type: 'button', class: 'bd-boton', 'data-basedatos': 'quitar-marcas', texto: TX.quitarMarcas, onclick: () => controlador.quitarMarcas() });
  const panel = el(doc, 'div', { 'data-basedatos': 'zona-impresion' });
  const resumen = el(doc, 'p', { class: 'bd-resumen', role: 'status', 'data-basedatos': 'resumen' });
  const filas = el(doc, 'div', { class: 'bd-filas', 'data-basedatos': 'filas' });
  const nodo = el(doc, 'div', { class: 'bd-pantalla bd-lista', 'data-basedatos': 'lista' },
    el(doc, 'h2', { class: 'bd-titulo', texto: TX.titulo }), el(doc, 'p', { class: 'bd-sub', texto: TX.subtitulo }),
    tabs, buscador, filtros, el(doc, 'div', { class: 'bd-acciones' }, anadir, deshacer, imprimir, cuentaMarcas, quitarMarcas), panel, resumen, filas);

  function actualizar(estado) {
    const activo = estado.catalogos.find((c) => c.id === estado.catalogoActivo);
    tabs.replaceChildren(...estado.catalogos.map((c) => el(doc, 'button', {
      type: 'button', role: 'tab', class: `bd-tab${c.id === estado.catalogoActivo ? ' bd-activa' : ''}`, 'aria-selected': c.id === estado.catalogoActivo,
      'data-basedatos': 'pestana', 'data-catalogo': c.id, onclick: () => controlador.seleccionarCatalogo(c.id),
    }, `${humanizar(c.id)} `, el(doc, 'span', { class: 'bd-cuenta', texto: (c.entradas_kit ?? 0) + (c.entradas_usuario ?? 0) }))));
    if (buscador.value !== (estado.filtros?.texto ?? '')) buscador.value = estado.filtros?.texto ?? '';
    const res = estado.resumenFiltros ?? {};
    rellenarSelect(fExpansion.select, [['', TX.todasExpansiones], ...(res.expansiones ?? []).map((x) => [x.id, `${nombreDeExpansion(x.id)} (${x.n})`])], estado.filtros?.expansion);
    rellenarSelect(fJuego.select, [['', TX.todosJuegos], ['deshero', 'DesHero'], ['herodes', 'Herodes']], estado.filtros?.juego);
    rellenarSelect(fCapa.select, [['todo', TX.todasCapas], ['kit', TX.soloKit], ['usuario', TX.soloMias]], estado.filtros?.capa ?? 'todo');
    anadir.hidden = activo?.editable === false;
    deshacer.hidden = !estado.hayAnterior;
    const conCartas = Boolean(deps.cartas) && CATALOGOS_CON_CARTA.has(estado.catalogoActivo);
    imprimir.hidden = !conCartas;
    cuentaMarcas.hidden = !conCartas || !(estado.marcadas?.length);
    quitarMarcas.hidden = cuentaMarcas.hidden;
    cuentaMarcas.textContent = TX.marcadas(estado.marcadas?.length ?? 0);
    const panelActual = panelImpresion(doc, estado, controlador, deps, 'lista');
    panel.replaceChildren(...(panelActual ? [panelActual] : []));
    const lista = estado.entradasFiltradas ?? [];
    resumen.textContent = lista.length ? TX.resultados(lista.length) : TX.sinResultados;
    filas.replaceChildren(...lista.map((e) => el(doc, 'div', { class: 'bd-fila-con-marca' },
      conCartas ? el(doc, 'input', { type: 'checkbox', class: 'bd-marcar', 'data-basedatos': 'marcar', 'data-id': e.id,
        checked: estado.marcadas?.includes(e.id), 'aria-label': `${TX.imprimir}: ${e.nombre || TX.sinNombre}`,
        onchange: (ev) => controlador.marcar(e.id, ev.target.checked) }) : null,
      el(doc, 'button', {
        type: 'button', class: 'bd-fila', 'data-basedatos': 'fila', 'data-id': e.id, onclick: () => controlador.verFicha(e.id),
      }, miniatura(doc, e), el(doc, 'span', { class: 'bd-fila-texto' },
      el(doc, 'strong', { texto: e.nombre || TX.sinNombre }),
      el(doc, 'small', { texto: nombreDeExpansion(e._expansion) }),
    ), e._capa === 'usuario' ? el(doc, 'span', { class: 'bd-etiqueta', texto: TX.mia }) : null))));
  }
  return { nodo, actualizar };
}
