import { el, urlCatalogo } from './dom.js';
import { TX } from './textos.js';

export const CATALOGOS_CON_CARTA = new Set(['enemigos', 'personajes', 'hechizos', 'equipo']);

export function resumenDeImpresion(cantidad, copias, formato) {
  const cartas = Math.max(0, cantidad) * Math.max(1, copias || 1);
  const porHoja = (formato?.hoja?.columnas || 1) * (formato?.hoja?.filas || 1);
  return { cartas, hojas: cartas ? Math.ceil(cartas / porHoja) : 0 };
}

export function panelImpresion(doc, estado, controlador, deps, contexto) {
  if (!estado.impresion?.abierta) return null;
  const esFicha = contexto === 'ficha';
  const marcadas = estado.marcadas?.length ?? 0;
  const alcance = estado.impresion.alcance;
  const entradas = alcance === 'ficha' ? (estado.entradaSeleccionada ? [estado.entradaSeleccionada] : [])
    : alcance === 'marcadas' ? (estado.entradas ?? []).filter((e) => estado.marcadas.includes(e.id))
      : alcance === 'mision' ? (estado.impresion.mision?.lista ?? []) : (estado.entradasFiltradas ?? []);
  const formato = deps.cartas?.formato?.();
  const max = formato?.limites?.copias_max ?? 1;
  const resumen = resumenDeImpresion(entradas.length, estado.impresion.copias, formato);
  const opcion = (valor, texto, visible = true) => visible ? el(doc, 'label', { class: 'bd-si-no' },
    el(doc, 'input', { type: 'radio', name: 'bd-alcance', 'data-basedatos': 'alcance', value: valor, checked: alcance === valor,
      onchange: () => controlador.configurarImpresion({ alcance: valor }) }), texto) : null;
  const gruposFuente = (tipo, titulo) => {
    const opciones = (estado.impresion.fuentes ?? []).filter((f) => f.tipo === tipo)
      .map((f) => el(doc, 'option', { value: f.clave, selected: estado.impresion.fuente === f.clave, texto: `${f.titulo} — ${f.detalle}` }));
    return opciones.length ? el(doc, 'optgroup', { label: titulo }, opciones) : null;
  };
  const mision = alcance === 'mision' ? el(doc, 'div', { class: 'bd-mision' },
    el(doc, 'label', { class: 'bd-filtro' }, el(doc, 'span', { texto: TX.eligeMision }),
      el(doc, 'select', { class: 'bd-select', 'data-basedatos': 'mision-fuente',
        onchange: (e) => controlador.configurarImpresion({ fuente: e.target.value }) },
      el(doc, 'option', { value: '', selected: !estado.impresion.fuente, texto: TX.eligeUna }),
      gruposFuente('campana', TX.campanas), gruposFuente('mision', TX.misionesSueltas))),
    el(doc, 'label', { class: 'bd-si-no' }, el(doc, 'input', { type: 'checkbox', 'data-basedatos': 'mision-heroes',
      checked: Boolean(estado.impresion.incluirHeroes), onchange: (e) => controlador.configurarImpresion({ incluirHeroes: e.target.checked }) }), TX.incluirHeroes),
    estado.impresion.mision ? el(doc, 'div', { class: 'bd-resumen', 'data-basedatos': 'mision-contenido' },
      el(doc, 'p', { texto: TX.contenidoMision(estado.impresion.mision.resumen) }),
      estado.impresion.mision.sinFicha?.length ? el(doc, 'p', { texto: TX.sinFichaMision(estado.impresion.mision.sinFicha) }) : null) : null) : null;
  return el(doc, 'section', { class: 'bd-impresion', 'data-basedatos': 'impresion-panel' },
    el(doc, 'div', { class: 'bd-impresion-cabecera' },
      el(doc, 'h3', { texto: TX.imprimir }),
      el(doc, 'button', { type: 'button', class: 'bd-boton', 'data-basedatos': 'cerrar-impresion', texto: TX.cerrar, onclick: () => controlador.cerrarImpresion() })),
    opcion('ficha', TX.estaCarta, esFicha),
    opcion('marcadas', TX.lasMarcadas, !esFicha && marcadas > 0),
    opcion('filtro', TX.todasFiltro, !esFicha),
    opcion('mision', TX.deMision, !esFicha),
    mision,
    el(doc, 'label', { class: 'bd-filtro' }, el(doc, 'span', { texto: TX.copias }),
      el(doc, 'select', { class: 'bd-select', 'data-basedatos': 'copias', value: estado.impresion.copias,
        onchange: (e) => controlador.configurarImpresion({ copias: Number(e.target.value) }) },
      Array.from({ length: max }, (_, i) => el(doc, 'option', { value: i + 1, selected: estado.impresion.copias === i + 1, texto: i + 1 })))),
    el(doc, 'p', { class: 'bd-resumen', 'data-basedatos': 'resumen-impresion', texto: TX.resumenImpresion(resumen.cartas, resumen.hojas) }),
    estado.impresion.error ? el(doc, 'p', { class: 'bd-franja', role: 'alert', texto: estado.impresion.error }) : null,
    estado.impresion.resultado ? el(doc, 'p', { class: 'bd-correcto', role: 'status' },
      estado.impresion.resultado,
      estado.impresion.urlPdf ? [' ', el(doc, 'a', { 'data-basedatos': 'abrir-pdf', target: '_blank', rel: 'noopener',
        href: estado.impresion.urlPdf, texto: TX.abrirPdf })] : null) : null,
    el(doc, 'button', { type: 'button', class: 'bd-boton bd-primario', 'data-basedatos': 'imprimir-ahora',
      disabled: estado.impresion.imprimiendo || estado.impresion.cargando || resumen.cartas === 0,
      texto: estado.impresion.imprimiendo ? TX.preparando : TX.imprimirAhora,
      onclick: () => controlador.imprimirAhora({ documento: doc, origen: globalThis.location?.origin,
        urlMiniatura: urlCatalogo, urlCarta: urlCatalogo }) }),
    el(doc, 'button', { type: 'button', class: 'bd-boton', 'data-basedatos': 'hacer-pdf',
      disabled: estado.impresion.imprimiendo || estado.impresion.cargando || resumen.cartas === 0,
      texto: TX.hacerPdf,
      onclick: () => controlador.hacerPdf({ documento: doc, origen: globalThis.location?.origin,
        urlMiniatura: urlCatalogo, urlCarta: urlCatalogo }) })) ;
}
