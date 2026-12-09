// Un campo del formulario según su tipo. Los controles se crean UNA vez; solo se repintan los errores (así no se pierde el foco).
import { el, humanizar } from './dom.js';
import { TX } from './textos.js';

let contadorListas = 0;

// Catálogos que cita una referencia del esquema (id, lista de ids, «*» o {catalogo, no_a_si_misma}).
export function catalogosDeReferencia(referencia) {
  const bruto = referencia && typeof referencia === 'object' && !Array.isArray(referencia) ? referencia.catalogo : referencia;
  return (Array.isArray(bruto) ? bruto : [bruto]).filter((c) => typeof c === 'string' && c !== '*');
}

// Texto de un valor para un cuadro de texto (los json se enseñan formateados).
function comoTexto(valor, campo) {
  if (valor === null || valor === undefined) return '';
  if (campo.tipo === 'json' && typeof valor !== 'string') return JSON.stringify(valor, null, 1);
  return String(valor);
}

// Lista de sugerencias (ids y nombres) de los catálogos citados; se rellena cuando llegan las entradas.
function listaDeSugerencias(doc, campo, deps) {
  const cats = catalogosDeReferencia(campo.referencia);
  if (!cats.length || !deps?.entradasDe) return null;
  const id = `bd-sug-${contadorListas++}`;
  const lista = el(doc, 'datalist', { id });
  Promise.all(cats.map((c) => Promise.resolve(deps.entradasDe(c)).catch(() => ({ entradas: [] })))).then((respuestas) => {
    for (const r of respuestas) {
      for (const e of r?.entradas ?? []) lista.append(el(doc, 'option', { value: e.id, label: e.nombre ?? e.id }));
    }
  });
  return lista;
}

// Botones excluyentes (o marcables varios) para un enum.
function botonesEnum(doc, opciones, valor, multiple, alCambiar, obligatorio, textos = null) {
  const marcados = new Set(multiple ? (Array.isArray(valor) ? valor : []) : (valor === '' || valor == null ? [] : [valor]));
  const botones = opciones.map((opcion) => {
    // El texto de la opción sale de la ayuda para jugadores; sin ella, el nombre de siempre con otro aspecto. Al pasar el ratón se ve entero.
    const rotulo = typeof textos?.[opcion] === 'string' && textos[opcion] ? textos[opcion] : humanizar(opcion);
    const boton = el(doc, 'button', { type: 'button', class: 'bd-opcion', 'data-basedatos': 'opcion', 'data-valor': opcion, 'aria-pressed': marcados.has(opcion), title: rotulo });
    const pintar = () => {
      boton.setAttribute('aria-pressed', String(marcados.has(opcion)));
      boton.textContent = `${marcados.has(opcion) ? '✓ ' : ''}${rotulo}`;
    };
    pintar();
    boton.addEventListener('click', () => {
      if (multiple) {
        if (marcados.has(opcion)) marcados.delete(opcion); else marcados.add(opcion);
        alCambiar(opciones.filter((o) => marcados.has(o)));
      } else {
        const estaba = marcados.has(opcion);
        marcados.clear();
        if (!estaba || obligatorio) marcados.add(opcion);
        alCambiar(marcados.size ? opcion : '');
      }
      botones.forEach((b) => b.pintar());
    });
    boton.pintar = pintar;
    return boton;
  });
  const contenedor = el(doc, 'div', { class: 'bd-opciones', role: multiple ? 'group' : 'radiogroup' }, botones);
  contenedor.desmarcar = () => { marcados.clear(); botones.forEach((b) => b.pintar()); };
  return contenedor;
}

// Texto que escribe el jugador → valor que guarda el catálogo (minúsculas, sin tildes, palabras unidas con guion bajo).
export function valorAbierto(texto) {
  return String(texto ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
}

// Control de una sola línea o párrafo para un valor simple.
function controlSimple(doc, campo, valor, alCambiar, deps) {
  if (campo.tipo === 'booleano') {
    const caja = el(doc, 'input', { type: 'checkbox', class: 'bd-interruptor', 'data-basedatos': 'valor', onchange: (e) => alCambiar(e.target.checked) });
    caja.checked = valor === true;
    return el(doc, 'label', { class: 'bd-si-no' }, caja, el(doc, 'span', { texto: TX.si }));
  }
  if (Array.isArray(campo.enumeracion) && campo.enumeracion.length) {
    const propia = typeof valor === 'string' && valor && !campo.enumeracion.includes(valor) ? valor : null;
    // «otra» se declara antes de crear los botones: en las listas cerradas no existe y pulsar una opción fallaba.
    let otra = null;
    const botones = botonesEnum(doc, propia ? [...campo.enumeracion, propia] : campo.enumeracion, valor, false, (v) => { if (otra) otra.value = ''; alCambiar(v); }, campo.obligatorio, campo.opciones);
    if (!campo.enumeracionAbierta) return botones;
    // Lista ampliable (G3): además de las opciones, el jugador escribe una nueva con sus palabras y la app la guarda ya en la forma correcta.
    otra = el(doc, 'input', {
      type: 'text', class: 'bd-entrada', 'data-basedatos': 'otra-opcion', placeholder: TX.otraOpcion, 'aria-label': TX.otraOpcion, title: TX.otraOpcionAyuda,
      oninput: (e) => { botones.desmarcar(); alCambiar(valorAbierto(e.target.value)); },
    });
    return el(doc, 'div', { class: 'bd-con-otra' }, botones, otra);
  }
  const grande = campo.tipo === 'texto_largo' || campo.tipo === 'json';
  const entrada = el(doc, grande ? 'textarea' : 'input', {
    class: 'bd-entrada', 'data-basedatos': 'valor', rows: grande ? 4 : null, type: grande ? null : 'text',
    inputmode: campo.tipo === 'entero' ? 'numeric' : campo.tipo === 'numero' ? 'decimal' : null,
    oninput: (e) => alCambiar(e.target.value),
  });
  entrada.value = comoTexto(valor, campo);
  // Frases hechas (lo que la app sabe leer): el jugador pulsa una o escribe la suya. El texto del botón sale de la ayuda para jugadores.
  if (Array.isArray(campo.sugerencias) && campo.sugerencias.length && !grande) {
    const botones = campo.sugerencias.map((frase) => {
      const b = el(doc, 'button', { type: 'button', class: 'bd-opcion', 'data-basedatos': 'sugerencia', 'data-valor': frase, title: frase, texto: campo.opciones?.[frase] ?? frase });
      b.addEventListener('click', () => { entrada.value = frase; alCambiar(frase); marcar(); });
      return b;
    });
    const marcar = () => botones.forEach((b) => b.setAttribute('aria-pressed', String(b.getAttribute('data-valor') === entrada.value)));
    entrada.addEventListener('input', marcar);
    marcar();
    return el(doc, 'div', { class: 'bd-con-otra' }, el(doc, 'div', { class: 'bd-opciones', role: 'group' }, botones), el(doc, 'small', { class: 'bd-sub', texto: TX.otraFrase }), entrada);
  }
  const sugerencias = campo.referencia ? listaDeSugerencias(doc, campo, deps) : null;
  if (sugerencias) {
    entrada.setAttribute('list', sugerencias.id);
    entrada.setAttribute('placeholder', TX.escribeId);
    return el(doc, 'span', { class: 'bd-con-lista' }, entrada, sugerencias);
  }
  return entrada;
}

// Lista editable: botones marcables (enum), filas de texto/referencia o filas de grupos (subcampos).
function controlLista(doc, campo, valor, controlador, deps) {
  const lista = Array.isArray(valor) ? valor : [];
  if (Array.isArray(campo.enumeracion) && campo.enumeracion.length) {
    return botonesEnum(doc, campo.enumeracion, lista, true, (nueva) => controlador.cambiarCampo(campo.ruta, nueva), false, campo.opciones);
  }
  const subcampos = Array.isArray(campo.subcampos) ? campo.subcampos : [];
  const filas = lista.map((fila, i) => {
    // Lo escrito en la fila se va acumulando: la pantalla no se redibuja con cada letra y, si no, cada casilla borraba las anteriores.
    let escrita = { ...(fila ?? {}) };
    const contenido = subcampos.length
      ? subcampos.map((sub) => el(doc, 'label', { class: 'bd-sub-campo' }, el(doc, 'span', { texto: sub.etiqueta ?? humanizar(sub.ruta), title: sub.ayuda || null }),
        controlSimple(doc, sub, (fila ?? {})[sub.ruta], (v) => { escrita = { ...escrita, [sub.ruta]: v }; controlador.cambiarElementoLista(campo.ruta, i, escrita); }, deps)))
      : [controlSimple(doc, { ...campo, tipo: 'texto', enumeracion: null }, fila, (v) => controlador.cambiarElementoLista(campo.ruta, i, v), deps)];
    return el(doc, 'div', { class: 'bd-fila-lista', 'data-basedatos': 'elemento' }, contenido,
      el(doc, 'button', { type: 'button', class: 'bd-boton bd-chico', 'data-basedatos': 'quitar-elemento', 'aria-label': TX.quitarElemento, texto: '✕', onclick: () => controlador.quitarElementoLista(campo.ruta, i) }));
  });
  return el(doc, 'div', { class: 'bd-lista-campo' }, filas,
    el(doc, 'button', { type: 'button', class: 'bd-boton bd-chico', 'data-basedatos': 'anadir-elemento', texto: `＋ ${TX.anadirElemento}`, onclick: () => controlador.anadirElementoLista(campo.ruta, subcampos.length ? {} : '') }));
}

// La explicación del campo también sale al pasar el ratón por la propia casilla donde se escribe (A10b-3); lo que ya lleva su ayuda se deja.
function ayudaEnCasillas(nodo, ayuda) {
  if (!ayuda || !nodo || typeof nodo.getAttribute !== 'function') return;
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(String(nodo.tagName ?? '').toUpperCase()) && !nodo.getAttribute('title')) nodo.setAttribute('title', ayuda);
  for (const hijo of Array.from(nodo.children ?? nodo.hijos ?? [])) ayudaEnCasillas(hijo, ayuda);
}

// Crea el campo entero (etiqueta, ayuda, control y hueco para el error). Devuelve { nodo, pintarErrores }.
export function crearCampo(doc, campo, estado, controlador, deps) {
  const valor = estado.valores?.[campo.ruta];
  const control = campo.tipo === 'lista'
    ? controlLista(doc, campo, valor, controlador, deps)
    : controlSimple(doc, campo, valor, (v) => controlador.cambiarCampo(campo.ruta, v), deps);
  ayudaEnCasillas(control, campo.ayuda);
  const error = el(doc, 'p', { class: 'bd-error', role: 'alert', 'data-basedatos': 'error', hidden: true });
  const aviso = el(doc, 'p', { class: 'bd-aviso-campo', 'data-basedatos': 'aviso-campo', hidden: true });
  // La ayuda se ve al pasar el ratón por el nombre y también pulsando «?» (en el móvil no hay «pasar el ratón»).
  const textoAyuda = el(doc, 'small', { class: 'bd-ayuda', 'data-basedatos': 'ayuda', texto: campo.ayuda || '', hidden: true });
  const botonAyuda = campo.ayuda ? el(doc, 'button', {
    type: 'button', class: 'bd-ayuda-boton', 'data-basedatos': 'ver-ayuda', 'aria-label': TX.queEsEsto, title: campo.ayuda, texto: '?',
    onclick: () => { textoAyuda.hidden = !textoAyuda.hidden; botonAyuda.setAttribute('aria-expanded', String(!textoAyuda.hidden)); },
  }) : null;
  textoAyuda.hidden = true;
  botonAyuda?.setAttribute('aria-expanded', 'false');
  const nodo = el(doc, 'div', { class: 'bd-campo', 'data-basedatos-campo': campo.ruta },
    el(doc, 'span', { class: 'bd-cabecera-campo' },
      el(doc, 'span', { class: 'bd-etiqueta-campo', title: campo.ayuda || null, texto: `${campo.etiqueta ?? humanizar(campo.ruta)}${campo.obligatorio ? ' *' : ''}` }), botonAyuda),
    campo.ayuda ? textoAyuda : null, control, error, aviso);
  function pintarErrores(est) {
    // El código interno puede cambiar solo (se propone desde el nombre): se refresca la casilla si no se está escribiendo en ella.
    if (campo.ruta === 'id') {
      const casilla = control?.tagName === 'INPUT' ? control : control?.querySelector?.('input');
      const nuevo = est.valores?.id ?? '';
      if (casilla && doc.activeElement !== casilla && casilla.value !== nuevo) casilla.value = nuevo;
    }
    const mios = est.errores?.[campo.ruta] ?? [];
    error.hidden = !mios.length;
    const frases = mios.map((x) => x.frase ?? x.mensaje);
    // Una lista con varias casillas vacías repite la misma frase: se dice una vez y se pide rellenarlas.
    error.textContent = [...new Set(frases)].map((f) => `⚠ ${f}`).join(' ') + (new Set(frases).size < frases.length ? ' Rellena todas sus casillas.' : '');
    const avisos = (est.avisos ?? []).filter((a) => a.campo === campo.ruta);
    // Un aviso previo solo sale cuando ya hay algo escrito (un campo vacío no se regaña antes de tiempo).
    const actual = est.valores?.[campo.ruta];
    const hayValor = !(actual === '' || actual === null || actual === undefined || (Array.isArray(actual) && actual.length === 0));
    aviso.hidden = !avisos.length || mios.length > 0 || !hayValor;
    aviso.textContent = avisos.map((a) => a.mensaje).join(' ');
  }
  return { nodo, pintarErrores };
}
