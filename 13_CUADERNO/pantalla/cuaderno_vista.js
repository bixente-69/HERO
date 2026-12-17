// Dibuja el cuaderno de juego: cabecera con fecha y versión, filtros (Todo · DesHero · Herodes), buscador,
// índice y secciones. Solo usa createElement/textContent (nada de innerHTML): el texto del cuaderno nunca se ejecuta.
import { seccionesVisibles, fechaLlana, JUEGOS } from '../logica/leer_cuaderno.js';

const FILTROS = [
  { id: 'todo', texto: 'Todo' },
  { id: 'deshero', texto: 'DesHero' },
  { id: 'herodes', texto: 'Herodes' }
];

const ETIQUETA_PARA = { deshero: 'DesHero', herodes: 'Herodes' };

function el(doc, tag, clase, texto) {
  const nodo = doc.createElement(tag);
  if (clase) nodo.setAttribute('class', clase);
  if (texto != null) nodo.textContent = texto;
  return nodo;
}

function pintarTrozos(doc, padre, trozos, irA) {
  for (const t of trozos ?? []) {
    if (t.t === 'texto') { padre.append(doc.createTextNode ? doc.createTextNode(t.v) : el(doc, 'span', null, t.v)); continue; }
    if (t.t === 'negrita') { padre.append(el(doc, 'strong', null, t.v)); continue; }
    if (t.t === 'cursiva') { padre.append(el(doc, 'em', null, t.v)); continue; }
    if (t.t === 'codigo') { padre.append(el(doc, 'code', null, t.v)); continue; }
    if (t.t === 'enlace') {
      const destino = String(t.destino ?? '');
      if (destino.startsWith('#')) {
        const a = el(doc, 'a', 'cuaderno-enlace', t.v);
        a.setAttribute('href', `#cuaderno-${destino.slice(1)}`);
        a.addEventListener('click', (e) => { e.preventDefault?.(); irA(destino.slice(1)); });
        padre.append(a);
      } else if (/^https:\/\//.test(destino)) {
        const a = el(doc, 'a', 'cuaderno-enlace', t.v);
        a.setAttribute('href', destino);
        a.setAttribute('target', '_blank');
        a.setAttribute('rel', 'noopener');
        padre.append(a);
      } else padre.append(el(doc, 'span', null, t.v));
    }
  }
}

function pintarBloques(doc, padre, bloques, irA) {
  for (const b of bloques ?? []) {
    if (b.tipo === 'p' || b.tipo === 'h3' || b.tipo === 'cita') {
      const tag = b.tipo === 'p' ? 'p' : b.tipo === 'h3' ? 'h3' : 'blockquote';
      const nodo = el(doc, tag);
      pintarTrozos(doc, nodo, b.trozos, irA);
      padre.append(nodo);
    } else if (b.tipo === 'ul' || b.tipo === 'ol') {
      padre.append(pintarLista(doc, b, irA));
    } else if (b.tipo === 'tabla') {
      const envoltura = el(doc, 'div', 'cuaderno-tabla');
      const tabla = el(doc, 'table');
      const cab = el(doc, 'thead');
      const filaCab = el(doc, 'tr');
      for (const c of b.cabecera) { const th = el(doc, 'th'); pintarTrozos(doc, th, c, irA); filaCab.append(th); }
      cab.append(filaCab);
      const cuerpo = el(doc, 'tbody');
      for (const fila of b.filas) {
        const tr = el(doc, 'tr');
        for (const c of fila) { const td = el(doc, 'td'); pintarTrozos(doc, td, c, irA); tr.append(td); }
        cuerpo.append(tr);
      }
      tabla.append(cab, cuerpo);
      envoltura.append(tabla);
      padre.append(envoltura);
    }
  }
}

function pintarLista(doc, lista, irA) {
  const nodo = el(doc, lista.tipo);
  for (const e of lista.elementos) {
    const li = el(doc, 'li');
    pintarTrozos(doc, li, e.trozos, irA);
    if (e.sub) li.append(pintarLista(doc, e.sub, irA));
    nodo.append(li);
  }
  return nodo;
}

/**
 * Monta el cuaderno en `raiz`.
 * @param {Element} raiz
 * @param {{ cuaderno?: object, error?: string, juego?: string, documento?: Document }} opciones
 * @returns {{ desmontar(), fijarJuego(id), fijarBusqueda(texto), estado() }}
 */
export function montarCuaderno(raiz, opciones = {}) {
  const doc = opciones.documento ?? raiz?.ownerDocument ?? globalThis.document;
  const estado = {
    juego: JUEGOS.includes(opciones.juego) ? opciones.juego : 'todo',
    buscar: ''
  };
  const cuaderno = opciones.cuaderno ?? null;

  raiz.setAttribute('data-pantalla-cuaderno', 'true');
  const caja = el(doc, 'div', 'cuaderno');
  caja.setAttribute('data-zona', 'cuaderno');

  const h1 = el(doc, 'h1', 'cuaderno-titulo', cuaderno?.titulo || 'Cuaderno de juego');
  h1.setAttribute('tabindex', '-1');
  caja.append(h1);

  if (!cuaderno) {
    const aviso = el(doc, 'p', 'aviso-error', opciones.error || 'No se ha podido abrir el cuaderno. Prueba otra vez con internet.');
    aviso.setAttribute('data-aviso', 'cuaderno_no_disponible');
    caja.append(aviso);
    raiz.replaceChildren(caja);
    return { desmontar() { raiz.replaceChildren?.(); }, fijarJuego() {}, fijarBusqueda() {}, estado: () => ({ ...estado }) };
  }

  if (cuaderno.actualizado || cuaderno.version) {
    const partes = [];
    if (cuaderno.actualizado) partes.push(`Actualizado el ${fechaLlana(cuaderno.actualizado)}`);
    if (cuaderno.version) partes.push(`versión ${cuaderno.version}`);
    const fecha = el(doc, 'p', 'cuaderno-fecha', partes.join(' · '));
    fecha.setAttribute('data-zona', 'cuaderno-fecha');
    caja.append(fecha);
  }

  const intro = el(doc, 'div', 'cuaderno-intro');
  caja.append(intro);

  // Filtros y buscador
  const herramientas = el(doc, 'div', 'cuaderno-herramientas');
  const grupo = el(doc, 'div', 'cuaderno-filtros');
  grupo.setAttribute('role', 'group');
  grupo.setAttribute('aria-label', 'Qué juego');
  const botonesFiltro = [];
  for (const f of FILTROS) {
    const b = el(doc, 'button', 'cuaderno-filtro', f.texto);
    b.type = 'button';
    b.setAttribute('type', 'button');
    b.setAttribute('data-filtro', f.id);
    b.addEventListener('click', () => fijarJuego(f.id));
    botonesFiltro.push(b);
    grupo.append(b);
  }
  const etiqueta = el(doc, 'label', 'cuaderno-buscar');
  const textoEtiqueta = el(doc, 'span', 'cuaderno-buscar-texto', 'Buscar');
  const campo = el(doc, 'input');
  campo.setAttribute('type', 'search');
  campo.setAttribute('placeholder', 'trampas, foso, Brynn…');
  campo.setAttribute('data-campo', 'buscar-cuaderno');
  campo.addEventListener('input', () => fijarBusqueda(campo.value ?? ''));
  etiqueta.append(textoEtiqueta, campo);
  herramientas.append(grupo, etiqueta);
  caja.append(herramientas);

  const indice = el(doc, 'nav', 'cuaderno-indice');
  indice.setAttribute('aria-label', 'Índice del cuaderno');
  const zonaSecciones = el(doc, 'div', 'cuaderno-secciones');
  caja.append(indice, zonaSecciones);
  raiz.replaceChildren(caja);

  const nodosSeccion = new Map();

  function irA(id) {
    const nodo = nodosSeccion.get(id);
    if (!nodo) return;
    nodo.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    const t = nodo.children?.[0];
    t?.focus?.({ preventScroll: true });
  }

  pintarBloques(doc, intro, cuaderno.intro, irA);

  function dibujar() {
    for (const b of botonesFiltro) {
      const activo = b.getAttribute('data-filtro') === estado.juego;
      b.setAttribute('aria-pressed', String(activo));
      b.setAttribute('class', activo ? 'cuaderno-filtro activo' : 'cuaderno-filtro');
    }
    const visibles = seccionesVisibles(cuaderno, estado);
    nodosSeccion.clear();

    const tituloIndice = el(doc, 'h2', 'cuaderno-indice-titulo', 'Índice');
    const listaIndice = el(doc, 'ol');
    for (const s of visibles) {
      const li = el(doc, 'li');
      const a = el(doc, 'a', 'cuaderno-indice-enlace', s.titulo);
      a.setAttribute('href', `#cuaderno-${s.id}`);
      a.setAttribute('data-ir', s.id);
      a.addEventListener('click', (e) => { e.preventDefault?.(); irA(s.id); });
      li.append(a);
      listaIndice.append(li);
    }
    indice.replaceChildren(tituloIndice, listaIndice);

    const nodos = [];
    for (const s of visibles) {
      const sec = el(doc, 'section', 'cuaderno-seccion');
      sec.setAttribute('id', `cuaderno-${s.id}`);
      sec.setAttribute('data-seccion', s.id);
      sec.setAttribute('data-para', s.para);
      const h2 = el(doc, 'h2', null, s.titulo);
      h2.setAttribute('tabindex', '-1');
      sec.append(h2);
      if (ETIQUETA_PARA[s.para]) {
        const marca = el(doc, 'p', 'cuaderno-para', `Solo ${ETIQUETA_PARA[s.para]}`);
        sec.append(marca);
      }
      pintarBloques(doc, sec, s.bloques, irA);
      nodosSeccion.set(s.id, sec);
      nodos.push(sec);
    }
    if (!visibles.length) {
      const vacio = el(doc, 'p', 'cuaderno-vacio', 'No hay nada con esa palabra. Prueba con otra o pulsa «Todo».');
      vacio.setAttribute('data-vacio', 'true');
      nodos.push(vacio);
    }
    zonaSecciones.replaceChildren(...nodos);
  }

  function fijarJuego(id) {
    estado.juego = FILTROS.some((f) => f.id === id) ? id : 'todo';
    dibujar();
  }
  function fijarBusqueda(texto) {
    estado.buscar = String(texto ?? '');
    dibujar();
  }

  dibujar();
  return {
    desmontar() { raiz.replaceChildren?.(); },
    fijarJuego,
    fijarBusqueda,
    estado: () => ({ ...estado }),
    irA
  };
}
