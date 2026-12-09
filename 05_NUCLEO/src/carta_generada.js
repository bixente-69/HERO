const FUENTE = 'Alegreya, Cinzel, "Palatino Linotype", "Book Antiqua", Georgia, serif';
const texto = (v, d = '') => v == null || v === '' ? d : String(v);
const cifra = (v) => v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v);
const cifraOTTexto = (v) => v == null || v === '' ? null : (Number.isFinite(Number(v)) ? Number(v) : String(v));

export function tipoDeCarta(entrada) {
  if (!entrada) return 'pnj';
  const rol = texto(entrada.rol).toLowerCase();
  if (['jefe', 'mercenario', 'aliado', 'pnj'].includes(rol)) return rol;
  const tipo = texto(entrada.tipo).toLowerCase();
  if (tipo === 'personaje' || tipo === 'heroe' || rol === 'heroe') return 'heroe';
  return 'monstruo';
}

export function tamanoNombre(nombre) {
  const n = texto(nombre).trim().length;
  return n <= 12 ? 5.2 : Math.max(3.4, 5.2 * 12 / n);
}

// Cuando la carta tiene reglas escritas, su recuadro va entre el dibujo y la tabla de cifras y crece
// hacia arriba (el dibujo cede sitio) según lo largo que sea. «arriba» y «abajo» van en % del alto de
// la carta; «letra», en % del ancho. Los tramos prueban primero letra grande y dibujo grande.
const ANCHO_TEXTO = 82;
const ALTO_POR_ANCHO = 1.397;
const TRAMOS_TEXTO = [[52, [3.4, 3.2, 3]], [40, [3, 2.85, 2.7]], [34, [2.5, 2.3, 2.1]]];

export function repartoTexto(habilidad, esHeroe = false) {
  const largo = texto(habilidad).trim().length;
  if (!largo) return null;
  const abajo = esHeroe ? 69.8 : 80;
  for (const [tope, letras] of TRAMOS_TEXTO) {
    for (const letra of letras) {
      const lineas = Math.ceil(largo / (ANCHO_TEXTO / (0.5 * letra))) + 1;
      const arriba = abajo - (lineas * 1.12 * letra) / ALTO_POR_ANCHO - 0.8;
      if (arriba >= tope) return { letra, arriba: Math.floor(arriba * 10) / 10, abajo };
    }
  }
  return { letra: 2.1, arriba: 34, abajo };
}

function crear(doc, tag, clase, attrs = {}) {
  const nodo = doc.createElement(tag);
  if (clase) nodo.className = clase;
  for (const [k, v] of Object.entries(attrs)) {
    if (v != null) nodo.setAttribute(k, String(v));
  }
  return nodo;
}

function varianteHeroe(entrada) {
  const lista = Array.isArray(entrada?.stats) ? entrada.stats : [];
  const vigente = entrada?.stats_vigentes;
  return lista.find((x) => x?.id === vigente || x?.variante === vigente || x?.nombre === vigente || x?.fuente === vigente)
    || (Number.isInteger(vigente) ? lista[vigente] : null)
    || lista[0]
    || null;
}

export function semillaDe(id) {
  let h = 2166136261;
  for (const c of texto(id, 'carta')) {
    h ^= c.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function modeloCartaGenerada(entrada = {}, extras = {}) {
  const tipo = tipoDeCarta(entrada);
  // Héroes y aliados guardan sus cifras en lista; los monstruos, sueltas.
  const stats = Array.isArray(entrada.stats) ? varianteHeroe(entrada) : entrada.stats;
  const cifras = {
    movimiento: tipo === 'heroe' ? null : cifra(String(stats?.movimiento ?? '').replace(/ *casillas?$/iu, '')),
    ataque: cifraOTTexto(stats?.ataque),
    defensa: cifraOTTexto(stats?.defensa),
    cuerpo: cifra(stats?.cuerpo ?? stats?.pc),
    mente: cifra(stats?.mente ?? stats?.pm),
  };
  const vivas = extras?.cifras && typeof extras.cifras === 'object' ? extras.cifras : extras;
  for (const k of Object.keys(cifras)) {
    if (Object.prototype.hasOwnProperty.call(vivas || {}, k)) {
      cifras[k] = ['ataque', 'defensa'].includes(k) ? cifraOTTexto(vivas[k]) : cifra(vivas[k]);
    }
  }
  const ruta = entrada.miniatura_estado === 'pendiente' ? null : (entrada.miniatura || entrada.imagenes?.miniatura || null);
  const id = texto(entrada.id || entrada.ref, 'figura');
  return {
    id,
    nombre: texto(entrada.nombre, 'Figura'),
    tipo,
    cifras,
    habilidad: texto(entrada.habilidad_texto ?? entrada.habilidad?.texto),
    precio: cifra(entrada.coste_oro ?? entrada.precio),
    retrato: { ruta, estado: ruta ? texto(entrada.miniatura_estado, 'listo') : 'pendiente' },
    semilla: semillaDe(id),
  };
}

function iniciales(nombre) {
  return texto(nombre, '?').trim().split(/\s+/).slice(0, 2).map((p) => p[0] || '').join('').toUpperCase() || '?';
}

function salpicaduras(doc, semilla) {
  const capa = crear(doc, 'span', 'cg-salpicaduras', { 'aria-hidden': 'true' });
  let x = semilla >>> 0;
  for (let i = 0; i < 18; i += 1) {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    const izq = 3 + (x % 940) / 10;
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    const arr = 2 + (x % 960) / 10;
    const tam = 0.3 + ((x >>> 8) % 8) / 10;
    capa.append(crear(doc, 'i', '', { style: `left:${izq}%;top:${arr}%;width:${tam}%;height:${tam * 0.72}%` }));
  }
  return capa;
}

function celda(doc, clave, etiqueta, valor) {
  const nodo = crear(doc, 'div', 'cg-celda', {
    'data-cg': 'cifra',
    'data-cifra': clave,
    'data-valor': valor == null ? '-' : valor,
  });
  const e = crear(doc, 'span', 'cg-etiqueta');
  e.textContent = etiqueta;
  const n = crear(doc, 'strong', 'cg-numero');
  const original = valor == null ? '' : String(valor);
  const primerNumero = original.match(/\d+(?:[.,]\d+)?/u)?.[0] || null;
  n.textContent = valor == null ? '–' : Number.isFinite(Number(valor)) ? String(valor) : (primerNumero ? `${primerNumero}*` : '–');
  nodo.append(e, n);
  return nodo;
}

export function dibujarCartaGenerada(doc, modelo, opciones = {}) {
  const m = modelo || modeloCartaGenerada({});
  const reparto = repartoTexto(m.habilidad, m.tipo === 'heroe');
  const variables = reparto
    ? `;--cg-texto-arriba:${reparto.arriba}%;--cg-texto-abajo:${reparto.abajo}%;--cg-texto-letra:${reparto.letra}cqw`
      + `;--cg-iniciales:${Math.min(15, Math.round((reparto.arriba - 19.5) * ALTO_POR_ANCHO * 4) / 10)}cqw`
    : '';
  const carta = crear(doc, 'div', reparto ? 'carta-generada cg-con-texto' : 'carta-generada', {
    'data-carta': 'generada',
    'data-carta-tipo': m.tipo,
    'data-id': m.id,
    role: 'img',
    'aria-label': `Carta de ${m.nombre}: ataque ${m.cifras.ataque ?? '–'}, defensa ${m.cifras.defensa ?? '–'}, puntos corporales ${m.cifras.cuerpo ?? '–'}`,
    style: `container-type:inline-size;font-family:${FUENTE}${variables}`,
  });
  carta.append(salpicaduras(doc, m.semilla));
  let marco = null;
  try { marco = opciones.urlGrafico?.('marco.carta_generada'); } catch (_) { marco = null; }
  if (marco) carta.append(crear(doc, 'img', 'cg-marco', { src: marco, alt: '', 'aria-hidden': 'true' }));
  const cinta = crear(doc, 'div', 'cg-cinta');
  const nombre = crear(doc, 'strong', 'cg-nombre', {
    'data-cg': 'nombre',
    style: `font-size:${tamanoNombre(m.nombre)}cqw`,
  });
  nombre.textContent = m.nombre;
  cinta.append(nombre);
  carta.append(cinta);
  const retrato = crear(doc, 'div', 'cg-retrato', { 'data-cg': 'retrato', 'data-escena': 'imagen' });
  let url = null;
  if (m.retrato?.ruta) {
    try { url = opciones.urlMiniatura?.(m.retrato.ruta); } catch (_) { url = null; }
  }
  if (url && !String(url).includes('pendiente')) {
    retrato.append(crear(doc, 'img', 'cg-retrato-img', { src: url, alt: m.nombre, 'data-miniatura': 'imagen' }));
  } else {
    const respaldo = crear(doc, 'span', 'cg-respaldo', { 'data-miniatura': 'respaldo', 'aria-hidden': 'true' });
    respaldo.textContent = iniciales(m.nombre);
    retrato.append(respaldo);
  }
  carta.append(retrato);
  if (m.tipo !== 'heroe' && m.tipo !== 'pnj') {
    const emblema = crear(doc, 'div', 'cg-emblema', { 'aria-hidden': 'true' });
    emblema.innerHTML = ['mercenario', 'aliado'].includes(m.tipo)
      ? '<svg viewBox="0 0 48 48"><path fill="white" d="M9 37l7-7 3 3-7 7zm8-12L35 7l6 6-18 18zm-8-9l5-5 25 25-5 5z"/></svg>'
      : '<svg viewBox="0 0 48 48"><path fill="white" d="M24 6C14 6 8 12 8 21c0 6 3 9 7 11v8h7v-5h4v5h7v-8c4-2 7-5 7-11 0-9-6-15-16-15zm-7 18a4 4 0 110-8 4 4 0 010 8zm14 0a4 4 0 110-8 4 4 0 010 8zm-7 2l4 6h-8z"/></svg>';
    carta.append(emblema);
  }
  const esHeroe = m.tipo === 'heroe';
  const tabla = crear(doc, 'div', `cg-tabla cg-tabla-${esHeroe ? 'heroe' : 'cinco'}`, { 'data-cg': 'tabla' });
  const defs = esHeroe
    ? [['ataque', 'Dados de Ataque'], ['defensa', 'Dados de Defensa'], ['cuerpo', 'Puntos Corporales'], ['mente', 'Puntos Mentales']]
    : [['movimiento', 'Casillas de Movimiento'], ['ataque', 'Dados de Ataque'], ['defensa', 'Dados de Defensa'], ['cuerpo', 'Puntos Corporales'], ['mente', 'Puntos Mentales']];
  for (const [k, etiqueta] of defs) tabla.append(celda(doc, k, etiqueta, m.cifras[k]));
  carta.append(tabla);
  if (esHeroe) {
    const lineas = crear(doc, 'div', 'cg-lineas-heroe');
    for (const [clase, contenido] of [
      ['movimiento', 'Movimiento……… 2 Dados Rojos'],
      ['arma', 'Arma Inicial……… —'],
      ['armadura', 'Armadura Inicial……… —'],
    ]) {
      const linea = crear(doc, 'span', `cg-linea-${clase}`);
      linea.textContent = contenido;
      lineas.append(linea);
    }
    carta.append(lineas);
  }
  const habilidad = crear(doc, 'div', 'cg-habilidad', { 'data-cg': 'habilidad' });
  habilidad.textContent = m.habilidad;
  carta.append(habilidad);
  const precio = crear(doc, 'div', 'cg-precio', { 'data-cg': 'precio' });
  precio.textContent = m.precio == null ? '' : `Precio por Misión……… ${m.precio} Monedas de Oro`;
  carta.append(precio);
  return carta;
}
