// Ayudas pequeñas para construir pantallas sin plantillas HTML: todo con createElement y textContent
// (los catálogos son texto de terceros: sus datos se insertan siempre como texto seguro).

// Crea un elemento. `props`: class, texto, onclick…, o cualquier atributo (false/null/undefined = no se pone).
export function el(doc, etiqueta, props = {}, ...hijos) {
  const nodo = doc.createElement(etiqueta);
  for (const [clave, valor] of Object.entries(props ?? {})) {
    if (valor === undefined || valor === null || valor === false) continue;
    if (clave === 'class') nodo.className = valor;
    else if (clave === 'texto') nodo.textContent = String(valor);
    else if (clave.startsWith('on') && typeof valor === 'function') nodo.addEventListener(clave.slice(2), valor);
    else nodo.setAttribute(clave, valor === true ? '' : String(valor));
  }
  for (const hijo of hijos.flat(Infinity)) {
    if (hijo !== null && hijo !== undefined && hijo !== false) nodo.append(hijo);
  }
  return nodo;
}

// «mobiliario_tesoros_elementos» → «Mobiliario tesoros elementos».
export function humanizar(id) {
  if (id === 'mobiliario_tesoros_elementos') return 'Muebles y tesoros';
  const texto = String(id ?? '').replace(/_/g, ' ').trim();
  return texto ? texto.charAt(0).toUpperCase() + texto.slice(1) : '';
}

// URL (relativa al servidor) de un fichero de catálogo, o null si no hay ruta.
export function urlCatalogo(ruta) {
  return typeof ruta === 'string' && ruta.trim() ? `D:/Git/HERO/catalogos/${ruta.replace(/^\/+/u, '')}` : null;
}

// Valor de una entrada en una sola línea legible (para la ficha). `textos` (opcional): cómo se llama cada opción para el jugador.
export function valorLegible(valor, textos = null) {
  if (valor === null || valor === undefined || valor === '') return '—';
  if (typeof valor === 'boolean') return valor ? 'sí' : 'no';
  const rotulo = (x) => (typeof x === 'string' && typeof textos?.[x] === 'string' && textos[x] ? textos[x] : x);
  if (Array.isArray(valor)) return valor.every((x) => typeof x !== 'object' || x === null) ? valor.map(rotulo).join(', ') : `${valor.length} elementos`;
  if (typeof valor === 'object') return Object.entries(valor).map(([k, v]) => `${humanizar(k)}: ${valorLegible(v)}`).join(' · ');
  return String(rotulo(valor));
}

// Miniatura pequeña: la imagen si existe y, si no, un recuadro con la inicial.
export function miniatura(doc, entrada, clase = 'bd-mini') {
  const inicial = () => el(doc, 'span', { class: `${clase} bd-mini-vacia`, 'aria-hidden': 'true', texto: (entrada?.nombre ?? entrada?.id ?? '?').charAt(0).toUpperCase() });
  const url = entrada?.miniatura_estado === 'pendiente' ? null : urlCatalogo(entrada?.miniatura);
  if (!url) return inicial();
  // Si el fichero no está (404), se cambia por el recuadro con la inicial.
  const imagen = el(doc, 'img', { class: clase, src: url, alt: '', loading: 'lazy' });
  imagen.addEventListener('error', () => imagen.replaceWith(inicial()), { once: true });
  return imagen;
}
