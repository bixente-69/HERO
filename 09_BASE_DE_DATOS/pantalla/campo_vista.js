// Un campo del formulario según su tipo. Los controles se crean UNA vez; solo se repintan los errores (así no se pierde el foco).
import { el, humanizar } from './dom.js';
import { TX } from './textos.js';

let contadorListas = 0;

// Catálogos que cita una referencia del esquema (id, lista de ids, «*» o {catalogo, no_a_si_misma}).
export function catalogosDeReferencia(referencia) {
  const bruto = referencia && typeof referencia === 'object' && !Array.isArray(referencia) ? referencia.catalogo : referencia;
  return (Array.isArray(bruto) ? bruto : [bruto]).filter((c) => typeof c === 'string' && c !== '*');
}

function normalizarParaComparar(texto) {
  return String(texto ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
}

function esNumeroTexto(texto) {
  if (typeof texto === 'number') return Number.isFinite(texto);
  if (typeof texto !== 'string') return false;
  const s = texto.trim().replace(',', '.');
  if (!s) return false;
  return /^-?\d+(\.\d+)?([eE][+-]?\d+)?$/.test(s);
}

function numeroSiEsTexto(texto) {
  return Number(String(texto).trim().replace(',', '.'));
}

function clonProfundo(valor) {
  if (Array.isArray(valor)) return valor.map((x) => clonProfundo(x));
  if (valor && typeof valor === 'object') {
    const copia = {};
    for (const clave of Object.keys(valor)) copia[clave] = clonProfundo(valor[clave]);
    return copia;
  }
  return valor;
}

function obtenerEnRuta(raiz, ruta) {
  let nodo = raiz;
  for (const clave of ruta) {
    if (nodo === null || nodo === undefined) return undefined;
    nodo = nodo[clave];
  }
  return nodo;
}

function establecerEnRuta(raiz, ruta, valor) {
  let nodo = raiz;
  for (let i = 0; i < ruta.length - 1; i += 1) {
    const clave = ruta[i];
    const siguiente = ruta[i + 1];
    if (!nodo[clave] || typeof nodo[clave] !== 'object') nodo[clave] = typeof siguiente === 'number' ? [] : {};
    nodo = nodo[clave];
  }
  nodo[ruta[ruta.length - 1]] = valor;
}

function eliminarEnRuta(raiz, ruta) {
  let nodo = raiz;
  for (let i = 0; i < ruta.length - 1; i += 1) {
    if (!nodo || typeof nodo !== 'object') return;
    nodo = nodo[ruta[i]];
  }
  if (nodo && typeof nodo === 'object') delete nodo[ruta[ruta.length - 1]];
}

// Texto de un valor para un cuadro de texto.
function comoTexto(valor) {
  if (valor === null || valor === undefined) return '';
  return String(valor);
}

// Lista de sugerencias (nombres) de los catálogos citados; se rellena cuando llegan las entradas.
function listaDeSugerencias(doc, campo, deps, entrada = null, alLlegar = null) {
  const cats = catalogosDeReferencia(campo.referencia);
  if (!cats.length || !deps?.entradasDe) return null;
  const id = `bd-sug-${contadorListas++}`;
  const lista = el(doc, 'datalist', { id });
  Promise.all(cats.map((c) => Promise.resolve(deps.entradasDe(c)).catch(() => ({ entradas: [] })))).then((respuestas) => {
    const todas = [];
    for (const r of respuestas) {
      const entradas = Array.isArray(r) ? r : (r?.entradas ?? []);
      for (const e of entradas) {
        const obj = typeof e === 'string' ? { id: e, nombre: e } : e;
        if (!obj) continue;
        todas.push(obj);
        const nombreVisible = obj.nombre ?? obj.id;
        lista.append(el(doc, 'option', { value: nombreVisible, label: nombreVisible }));
      }
    }
    if (alLlegar) { try { alLlegar(todas); } catch { /* sin efecto */ } }
    if (entrada && doc.activeElement !== entrada) {
      const valorActual = entrada.value;
      if (valorActual) {
        const porId = todas.find((e) => String(e.id) === String(valorActual));
        if (porId) entrada.value = porId.nombre ?? porId.id;
        else {
          const norm = normalizarParaComparar(valorActual);
          const porNorm = todas.find((e) => normalizarParaComparar(e.id) === norm);
          if (porNorm) entrada.value = porNorm.nombre ?? porNorm.id;
        }
      }
    }
  }).catch(() => {});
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
  return String(texto ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
}

// Grupo de datos legible: una fila por dato, sin llaves ni comillas.
function controlGrupo(doc, campo, valor, alCambiar, deps) {
  let actual = clonProfundo(valor);
  const nombreDePiezaSeguro = (v) => { try { return deps?.nombreDePieza ? deps.nombreDePieza(v) : null; } catch { return null; } };
  const piezaDeNombreSeguro = (t) => { try { return deps?.piezaDeNombre ? deps.piezaDeNombre(t) : null; } catch { return null; } };

  function rehacer(contenedor, hijos) {
    if (contenedor && typeof contenedor.replaceChildren === 'function') {
      contenedor.replaceChildren(...hijos);
    } else if (contenedor) {
      if (Array.isArray(contenedor.children)) contenedor.children = [];
      for (const h of hijos) contenedor.append(h);
    }
  }

  function emitirNuevoRaiz(nuevoRaiz) {
    actual = nuevoRaiz;
    alCambiar(clonProfundo(nuevoRaiz));
  }
  function emitirDesdeRuta(ruta, nuevoValor) {
    if (!ruta.length) { emitirNuevoRaiz(nuevoValor); return; }
    let nuevoRaiz = clonProfundo(actual);
    if (!nuevoRaiz || typeof nuevoRaiz !== 'object') nuevoRaiz = {};
    establecerEnRuta(nuevoRaiz, ruta, nuevoValor);
    emitirNuevoRaiz(nuevoRaiz);
  }
  function emitirEliminando(ruta) {
    if (!ruta.length) return;
    const nuevoRaiz = clonProfundo(actual);
    if (!nuevoRaiz || typeof nuevoRaiz !== 'object') return;
    eliminarEnRuta(nuevoRaiz, ruta);
    emitirNuevoRaiz(nuevoRaiz);
  }
  function emitirAgregandoALista(ruta, nuevoElemento) {
    let nuevoRaiz = clonProfundo(actual);
    if (!ruta.length) {
      if (!Array.isArray(nuevoRaiz)) nuevoRaiz = [];
      nuevoRaiz.push(nuevoElemento);
      emitirNuevoRaiz(nuevoRaiz);
      return;
    }
    if (!nuevoRaiz || typeof nuevoRaiz !== 'object') nuevoRaiz = {};
    let lista = obtenerEnRuta(nuevoRaiz, ruta);
    if (!Array.isArray(lista)) { lista = []; establecerEnRuta(nuevoRaiz, ruta, lista); }
    lista.push(nuevoElemento);
    emitirNuevoRaiz(nuevoRaiz);
  }
  function emitirQuitandoElementoLista(ruta, indice) {
    const nuevoRaiz = clonProfundo(actual);
    if (!ruta.length) {
      if (Array.isArray(nuevoRaiz)) nuevoRaiz.splice(indice, 1);
      emitirNuevoRaiz(nuevoRaiz);
      return;
    }
    const lista = obtenerEnRuta(nuevoRaiz, ruta);
    if (Array.isArray(lista)) lista.splice(indice, 1);
    emitirNuevoRaiz(nuevoRaiz);
  }

  function crearAnadirDato(repintarRaiz) {
    let nombre = '';
    let valorTexto = '';
    let entradaNombre;
    let entradaValor;
    const handlerNombre = (e) => { nombre = e?.target?.value ?? entradaNombre.value; if (e?.target && e.target !== entradaNombre && typeof e.target.value === 'string') entradaNombre.value = nombre; };
    const handlerValor = (e) => { valorTexto = e?.target?.value ?? entradaValor.value; if (e?.target && e.target !== entradaValor && typeof e.target.value === 'string') entradaValor.value = valorTexto; };
    entradaNombre = el(doc, 'input', { type: 'text', class: 'bd-entrada', 'data-basedatos': 'nuevo-dato-nombre', placeholder: TX.nombreDato, 'aria-label': TX.nombreDato, title: TX.nombreDato, oninput: handlerNombre, onchange: handlerNombre });
    entradaValor = el(doc, 'input', { type: 'text', class: 'bd-entrada', 'data-basedatos': 'nuevo-dato-valor', placeholder: TX.valorDato, 'aria-label': TX.valorDato, title: TX.valorDato, oninput: handlerValor, onchange: handlerValor });
    const boton = el(doc, 'button', { type: 'button', class: 'bd-boton bd-chico', 'data-basedatos': 'anadir-dato', texto: `＋ ${TX.anadirDato}`,
      onclick: () => {
        const nombreUsar = String(entradaNombre.value || nombre || '').trim();
        if (!nombreUsar) return;
        const clave = valorAbierto(nombreUsar);
        if (!clave) return;
        const tValor = String(entradaValor.value || valorTexto || '');
        let valorGuardado;
        if (esNumeroTexto(tValor)) valorGuardado = numeroSiEsTexto(tValor);
        else {
          const norm = normalizarParaComparar(tValor);
          if (norm === 'si') valorGuardado = true;
          else if (norm === 'no') valorGuardado = false;
          else valorGuardado = tValor;
        }
        let nuevoRaiz;
        if (actual && typeof actual === 'object' && !Array.isArray(actual)) nuevoRaiz = clonProfundo(actual);
        else nuevoRaiz = {};
        nuevoRaiz[clave] = valorGuardado;
        actual = nuevoRaiz;
        alCambiar(clonProfundo(nuevoRaiz));
        repintarRaiz();
      } });
    return el(doc, 'div', { class: 'bd-nuevo-dato' }, entradaNombre, entradaValor, boton);
  }

  function filaDato(rutaPadre, clave, valorDato, repintarPadre) {
    const rutaCompleta = [...rutaPadre, clave];
    const claveTexto = rutaCompleta.join('.');
    const botonQuitar = el(doc, 'button', { type: 'button', class: 'bd-boton bd-chico', 'data-basedatos': 'quitar-dato', 'data-clave': claveTexto, 'aria-label': TX.quitarElemento, texto: '✕',
      onclick: () => { emitirEliminando(rutaCompleta); repintarPadre(); } });
    if (Array.isArray(valorDato)) {
      const titulo = el(doc, 'span', { class: 'bd-dato-rotulo', texto: humanizar(clave) });
      const cabecera = el(doc, 'div', { class: 'bd-dato-cabecera' }, titulo, botonQuitar);
      const listaNodo = crearLista(rutaCompleta);
      return el(doc, 'div', { class: 'bd-dato-fila', 'data-clave': claveTexto }, cabecera, listaNodo);
    }
    if (valorDato && typeof valorDato === 'object') {
      const titulo = el(doc, 'span', { class: 'bd-subgrupo-titulo', texto: humanizar(clave) });
      const cabecera = el(doc, 'div', { class: 'bd-dato-cabecera' }, titulo, botonQuitar);
      const subgrupo = crearGrupoObjeto(rutaCompleta, false);
      return el(doc, 'div', { class: 'bd-dato-fila bd-dato-subgrupo', 'data-clave': claveTexto }, cabecera, subgrupo);
    }
    const rotulo = el(doc, 'span', { class: 'bd-dato-rotulo', texto: humanizar(clave) });
    let control;
    if (typeof valorDato === 'boolean') {
      const caja = el(doc, 'input', { type: 'checkbox', class: 'bd-interruptor', 'data-basedatos': 'dato', 'data-clave': claveTexto,
        onchange: (e) => { const v = typeof e?.target?.checked === 'boolean' ? e.target.checked : caja.checked; emitirDesdeRuta(rutaCompleta, v); },
        oninput: (e) => { const v = typeof e?.target?.checked === 'boolean' ? e.target.checked : caja.checked; emitirDesdeRuta(rutaCompleta, v); } });
      caja.checked = valorDato === true;
      control = el(doc, 'label', { class: 'bd-si-no' }, caja, el(doc, 'span', { texto: TX.si }));
    } else if (typeof valorDato === 'number') {
      let entrada;
      const handler = (e) => { const t = e?.target?.value ?? entrada.value; emitirDesdeRuta(rutaCompleta, esNumeroTexto(t) ? numeroSiEsTexto(t) : t); };
      entrada = el(doc, 'input', { type: 'text', inputmode: 'decimal', class: 'bd-entrada', 'data-basedatos': 'dato', 'data-clave': claveTexto, oninput: handler, onchange: handler });
      entrada.value = String(valorDato);
      control = entrada;
    } else if (valorDato === null || valorDato === undefined) {
      let entrada;
      const handler = (e) => { const t = e?.target?.value ?? entrada.value; if (t === '') emitirDesdeRuta(rutaCompleta, null); else emitirDesdeRuta(rutaCompleta, piezaDeNombreSeguro(t) ?? t); };
      entrada = el(doc, 'input', { type: 'text', class: 'bd-entrada', 'data-basedatos': 'dato', 'data-clave': claveTexto, oninput: handler, onchange: handler });
      entrada.value = '';
      control = entrada;
    } else {
      let entrada;
      const handler = (e) => { const t = e?.target?.value ?? entrada.value; emitirDesdeRuta(rutaCompleta, piezaDeNombreSeguro(t) ?? t); };
      entrada = el(doc, 'input', { type: 'text', class: 'bd-entrada', 'data-basedatos': 'dato', 'data-clave': claveTexto, oninput: handler, onchange: handler });
      entrada.value = String(nombreDePiezaSeguro(valorDato) ?? valorDato);
      control = entrada;
    }
    return el(doc, 'div', { class: 'bd-dato-fila', 'data-clave': claveTexto }, rotulo, control, botonQuitar);
  }

  function crearGrupoObjeto(ruta, esRaiz) {
    const contenedor = el(doc, 'div', { class: esRaiz ? 'bd-grupo-datos' : 'bd-subgrupo-datos', 'data-basedatos': esRaiz ? 'grupo-datos' : 'subgrupo-datos', 'data-clave': ruta.join('.') });
    function repintar() {
      const valorGrupo = obtenerEnRuta(actual, ruta);
      const hijos = [];
      if (valorGrupo && typeof valorGrupo === 'object' && !Array.isArray(valorGrupo)) {
        for (const clave of Object.keys(valorGrupo)) {
          hijos.push(filaDato(ruta, clave, valorGrupo[clave], repintar));
        }
      }
      if (esRaiz) hijos.push(crearAnadirDato(repintar));
      rehacer(contenedor, hijos);
    }
    repintar();
    return contenedor;
  }

  function crearLista(ruta) {
    const contenedor = el(doc, 'div', { class: 'bd-lista-datos', 'data-basedatos': 'lista-datos', 'data-clave': ruta.join('.') });
    function repintar() {
      const listaActual = obtenerEnRuta(actual, ruta);
      const lista = Array.isArray(listaActual) ? listaActual : [];
      const hijos = [];
      const esListaObjetos = lista.length > 0 && lista.every((x) => x && typeof x === 'object' && !Array.isArray(x));
      lista.forEach((elem, idx) => {
        if (elem && typeof elem === 'object' && !Array.isArray(elem)) {
          const botonQuitarElem = el(doc, 'button', { type: 'button', class: 'bd-boton bd-chico', 'data-basedatos': 'quitar-elemento-dato', 'data-clave': ruta.join('.'), 'data-indice': String(idx), 'aria-label': TX.quitarElemento, texto: '✕',
            onclick: () => { emitirQuitandoElementoLista(ruta, idx); repintar(); } });
          const subgrupo = crearGrupoObjeto([...ruta, idx], false);
          hijos.push(el(doc, 'div', { class: 'bd-subgrupo-elemento' }, botonQuitarElem, subgrupo));
        } else {
          const nombreVisible = nombreDePiezaSeguro(elem) ?? elem;
          const chip = el(doc, 'span', { class: 'bd-elemento-dato', texto: String(nombreVisible ?? '') });
          const boton = el(doc, 'button', { type: 'button', class: 'bd-boton bd-chico', 'data-basedatos': 'quitar-elemento-dato', 'data-valor': String(elem), 'data-clave': ruta.join('.'), 'aria-label': TX.quitarElemento, texto: '✕',
            onclick: () => { emitirQuitandoElementoLista(ruta, idx); repintar(); } });
          hijos.push(el(doc, 'div', { class: 'bd-elemento-dato-ficha' }, chip, boton));
        }
      });
      if (esListaObjetos) {
        const botonAnadirObj = el(doc, 'button', { type: 'button', class: 'bd-boton bd-chico', 'data-basedatos': 'anadir-elemento-dato', texto: `＋ ${TX.anadirAlGrupo ?? 'Añadir'}`,
          onclick: () => { emitirAgregandoALista(ruta, {}); repintar(); } });
        hijos.push(botonAnadirObj);
      } else {
        let textoNuevo = '';
        let entradaNueva;
        const handlerEntrada = (e) => { textoNuevo = e?.target?.value ?? entradaNueva.value; if (e?.target && e.target !== entradaNueva && typeof e.target.value === 'string') entradaNueva.value = textoNuevo; };
        entradaNueva = el(doc, 'input', { type: 'text', class: 'bd-entrada', 'data-basedatos': 'dato', 'data-clave': ruta.join('.'), placeholder: TX.valorDato ?? 'Valor', 'aria-label': TX.valorDato ?? 'Valor', oninput: handlerEntrada, onchange: handlerEntrada });
        if (typeof entradaNueva.setAttribute === 'function') entradaNueva.setAttribute('data-nuevo-elemento', 'true');
        const botonAnadir = el(doc, 'button', { type: 'button', class: 'bd-boton bd-chico', 'data-basedatos': 'anadir-elemento-dato', 'aria-label': TX.anadirAlGrupo ?? 'Añadir', texto: '＋',
          onclick: () => {
            const t = String(textoNuevo !== '' && textoNuevo != null ? textoNuevo : (entradaNueva.value ?? ''));
            if (!t.trim()) return;
            let guardado;
            const porNombre = piezaDeNombreSeguro(t);
            if (porNombre) guardado = porNombre;
            else if (esNumeroTexto(t)) guardado = numeroSiEsTexto(t);
            else guardado = valorAbierto(t);
            emitirAgregandoALista(ruta, guardado);
            repintar();
          } });
        hijos.push(el(doc, 'div', { class: 'bd-nuevo-elemento-dato' }, entradaNueva, botonAnadir));
        if (lista.length === 0) {
          const botonAnadirObj = el(doc, 'button', { type: 'button', class: 'bd-boton bd-chico', 'data-basedatos': 'anadir-elemento-dato', texto: `＋ ${TX.anadirAlGrupo ?? 'Añadir'}`,
            onclick: () => { emitirAgregandoALista(ruta, {}); repintar(); } });
          hijos.push(botonAnadirObj);
        }
      }
      rehacer(contenedor, hijos);
    }
    repintar();
    return contenedor;
  }

  if (typeof actual === 'string' || typeof actual === 'number' || typeof actual === 'boolean') {
    const contenedor = el(doc, 'div', { class: 'bd-grupo-datos', 'data-basedatos': 'grupo-datos' });
    if (typeof actual === 'boolean') {
      const caja = el(doc, 'input', { type: 'checkbox', class: 'bd-interruptor', 'data-basedatos': 'dato', 'data-clave': '',
        onchange: (e) => { const v = typeof e?.target?.checked === 'boolean' ? e.target.checked : caja.checked; emitirNuevoRaiz(v); },
        oninput: (e) => { const v = typeof e?.target?.checked === 'boolean' ? e.target.checked : caja.checked; emitirNuevoRaiz(v); } });
      caja.checked = actual === true;
      rehacer(contenedor, [el(doc, 'label', { class: 'bd-si-no' }, caja, el(doc, 'span', { texto: TX.si }))]);
      return contenedor;
    }
    const esNum = typeof actual === 'number';
    let entrada;
    const handler = (e) => {
      const t = e?.target?.value ?? entrada.value;
      if (esNum) emitirNuevoRaiz(esNumeroTexto(t) ? numeroSiEsTexto(t) : t);
      else emitirNuevoRaiz(piezaDeNombreSeguro(t) ?? t);
    };
    entrada = el(doc, 'input', { type: 'text', class: 'bd-entrada', 'data-basedatos': 'dato', 'data-clave': '', inputmode: esNum ? 'decimal' : null, oninput: handler, onchange: handler });
    entrada.value = esNum ? String(actual) : String(nombreDePiezaSeguro(actual) ?? actual);
    rehacer(contenedor, [entrada]);
    return contenedor;
  }
  if (Array.isArray(actual)) return crearLista([]);
  return crearGrupoObjeto([], true);
}

// Control de una sola línea o párrafo para un valor simple.
function controlSimple(doc, campo, valor, alCambiar, deps) {
  if (campo.tipo === 'json') return controlGrupo(doc, campo, valor, alCambiar, deps);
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
  const grande = campo.tipo === 'texto_largo';
  let entradasRef = [];
  const esReferencia = !!campo.referencia;
  const convertirReferencia = (texto) => {
    if (!esReferencia) return texto;
    const norm = normalizarParaComparar(texto);
    if (norm) {
      const encontrada = entradasRef.find((e) => normalizarParaComparar(e.nombre ?? e.id) === norm || normalizarParaComparar(e.id) === norm);
      if (encontrada) return encontrada.id;
    }
    return valorAbierto(texto);
  };
  let entrada;
  const alEscribirEntrada = (e) => {
    const texto = e?.target?.value ?? entrada.value;
    alCambiar(esReferencia ? convertirReferencia(texto) : texto);
  };
  entrada = el(doc, grande ? 'textarea' : 'input', {
    class: 'bd-entrada', 'data-basedatos': 'valor', rows: grande ? 4 : null, type: grande ? null : 'text',
    inputmode: campo.tipo === 'entero' ? 'numeric' : campo.tipo === 'numero' ? 'decimal' : null,
    oninput: alEscribirEntrada,
  });
  entrada.value = comoTexto(valor);
  if (esReferencia && valor && deps?.nombreDePieza) {
    try {
      const nombrePieza = deps.nombreDePieza(valor);
      if (nombrePieza) entrada.value = nombrePieza;
    } catch { /* sin efecto */ }
  }
  // Frases hechas (lo que la app sabe leer): el jugador pulsa una o escribe la suya. El texto del botón sale de la ayuda para jugadores.
  if (Array.isArray(campo.sugerencias) && campo.sugerencias.length && !grande) {
    const botones = campo.sugerencias.map((frase) => {
      const b = el(doc, 'button', { type: 'button', class: 'bd-opcion', 'data-basedatos': 'sugerencia', 'data-valor': frase, title: frase, texto: campo.opciones?.[frase] ?? frase });
      b.addEventListener('click', () => { entrada.value = frase; alCambiar(esReferencia ? convertirReferencia(frase) : frase); marcar(); });
      return b;
    });
    const marcar = () => botones.forEach((b) => b.setAttribute('aria-pressed', String(b.getAttribute('data-valor') === entrada.value)));
    entrada.addEventListener('input', marcar);
    marcar();
    return el(doc, 'div', { class: 'bd-con-otra' }, el(doc, 'div', { class: 'bd-opciones', role: 'group' }, botones), el(doc, 'small', { class: 'bd-sub', texto: TX.otraFrase }), entrada);
  }
  const sugerencias = campo.referencia ? listaDeSugerencias(doc, campo, deps, entrada, (todas) => { entradasRef = todas; }) : null;
  if (sugerencias) {
    entrada.setAttribute('list', sugerencias.id);
    entrada.setAttribute('placeholder', TX.escribeId);
    return el(doc, 'span', { class: 'bd-con-lista' }, entrada, sugerencias);
  }
  if (esReferencia) entrada.setAttribute('placeholder', TX.escribeId);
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
