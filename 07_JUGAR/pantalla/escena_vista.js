import { frasesActuales, segunTablero, t } from './textos.js';
import { dibujarCartaEscena } from './carta_escena.js';
import { dibujarRafaga } from './escena_rafaga.js';
import { dibujarBola } from './escena_bola.js';
import { crearTiroDificil } from './escena_tiro.js';

export const ICONOS_DADO = Object.freeze({
  calavera: '<svg viewBox="0 0 48 48" role="img" aria-label="calavera"><path fill="#1c1812" d="M24 5c-10 0-16 6.5-16 15 0 5.2 2.6 8.6 6 10.6V38h6v-3.5h2V38h4v-3.5h2V38h6v-7.4c3.4-2 6-5.4 6-10.6C40 11.5 34 5 24 5z"/><circle cx="17" cy="21" r="4.4" fill="#fffdf6"/><circle cx="31" cy="21" r="4.4" fill="#fffdf6"/><path fill="#fffdf6" d="M24 25l-3 6h6z"/></svg>',
  escudo_blanco: '<svg viewBox="0 0 48 48" role="img" aria-label="escudo blanco"><path d="M24 4.5l16 6v13C40 34 33 41 24 44 15 41 8 34 8 23.5v-13z" fill="#fff" stroke="#1c1812" stroke-width="3" stroke-linejoin="round"/><path d="M24 11v26M13 19h22" stroke="#9aa4b2" stroke-width="2.2" fill="none"/></svg>',
  escudo_negro: '<svg viewBox="0 0 48 48" role="img" aria-label="escudo negro"><path d="M24 4.5l16 6v13C40 34 33 41 24 44 15 41 8 34 8 23.5v-13z" fill="#1c1812" stroke="#1c1812" stroke-width="3" stroke-linejoin="round"/><path d="M24 12v24M14 20h20" stroke="#6a5f4d" stroke-width="2.2" fill="none"/></svg>',
});

export const ICONOS_EFECTO = Object.freeze({
  impacto: '<svg viewBox="0 0 48 48" role="img" aria-label="impacto"><path fill="#ffb4a8" d="M24 2l5 14 15 5-15 5-5 14-5-14L4 21l15-5z"/></svg>',
  escudo_para: '<svg viewBox="0 0 48 48" role="img" aria-label="escudo para"><path d="M24 4l18 6v14c0 10-8 16-18 20-10-4-18-10-18-20V10z" fill="#90caf9" stroke="#1565c0" stroke-width="3"/><path d="M16 24l5 5 11-11" stroke="#fff" stroke-width="3.5" fill="none" stroke-linecap="round"/></svg>',
  llama: '<svg viewBox="0 0 48 48" role="img" aria-label="fuego"><path d="M24 4c2 8 8 12 8 20 0 9-7 16-16 16s-14-7-14-16c0-6 4-11 8-15 0 5 3 9 7 9 3 0 5-4 5-9 0-2 1-4 2-5z" fill="#ff7043"/><path d="M24 18c1 4 4 6 4 10 0 4-3 7-7 7s-6-3-6-7c0-3 2-5 4-7 0 2 1 4 3 4 1 0 2-2 2-4z" fill="#ffe082"/></svg>',
  rayo: '<svg viewBox="0 0 48 48" role="img" aria-label="rayo"><path d="M26 2L10 26h12l-4 20 18-26H24z" fill="#ffd54f" stroke="#f57f17" stroke-width="2"/></svg>',
  hielo: '<svg viewBox="0 0 48 48" role="img" aria-label="hielo"><path d="M24 2v44M2 24h44M8 8l32 32M8 40L40 8" stroke="#80deea" stroke-width="4" stroke-linecap="round"/><circle cx="24" cy="24" r="5" fill="#e0f7fa"/></svg>',
  curacion: '<svg viewBox="0 0 48 48" role="img" aria-label="curación"><rect x="18" y="6" width="12" height="36" rx="3" fill="#81c784"/><rect x="6" y="18" width="36" height="12" rx="3" fill="#81c784"/></svg>',
  sueno: '<svg viewBox="0 0 48 48" role="img" aria-label="sueño"><path d="M32 6a18 18 0 1010 32A20 20 0 0132 6z" fill="#b39ddb"/><circle cx="16" cy="16" r="2.5" fill="#ede7f6"/><circle cx="26" cy="12" r="1.8" fill="#ede7f6"/></svg>',
});

export const ICONOS_MODALIDAD = Object.freeze({
  contacto: '<svg viewBox="0 0 48 48" role="img" aria-label="cuerpo a cuerpo"><path d="M34 6l8 8-22 22-8-8L32 6z" fill="#ffb4a8" stroke="#1c1812" stroke-width="2"/><path d="M12 28l-6 6 4 4 6-6" fill="#6a5f4d"/><path d="M8 38l-4 4 2 2 4-4" fill="#b8862b"/></svg>',
  cuerpo_a_cuerpo: '<svg viewBox="0 0 48 48" role="img" aria-label="cuerpo a cuerpo"><path d="M34 6l8 8-22 22-8-8L32 6z" fill="#ffb4a8" stroke="#1c1812" stroke-width="2"/><path d="M12 28l-6 6 4 4 6-6" fill="#6a5f4d"/><path d="M8 38l-4 4 2 2 4-4" fill="#b8862b"/></svg>',
  diagonal: '<svg viewBox="0 0 48 48" role="img" aria-label="en diagonal"><path d="M6 42L42 6M30 6h12v12M6 42l10-10" stroke="#ffd54f" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" fill="none"/><circle cx="24" cy="24" r="5" fill="#f57f17"/></svg>',
  distancia: '<svg viewBox="0 0 48 48" role="img" aria-label="a distancia"><path d="M10 38c8-18 20-28 28-28M10 38l8-2M10 38l-2-8" stroke="#80deea" stroke-width="3" stroke-linecap="round" fill="none"/><path d="M16 32l24-24M32 8h8v8" stroke="#00acc1" stroke-width="3" stroke-linecap="round"/></svg>',
  arrojada: '<svg viewBox="0 0 48 48" role="img" aria-label="arrojada"><path d="M24 8l14 14-8 8-14-14z" fill="#b39ddb" stroke="#4a148c" stroke-width="2"/><path d="M16 26l-10 10 6 6 10-10" fill="#7e57c2"/><path d="M28 6c8 2 14 8 14 16" stroke="#d1c4e9" stroke-width="3" stroke-linecap="round" stroke-dasharray="2 4" fill="none"/></svg>',
  rapido: '<svg viewBox="0 0 48 48" role="img" aria-label="ataque rápido"><path d="M26 4L12 26h10l-4 18 18-24H26z" fill="#ffeb3b" stroke="#f57f17" stroke-width="2"/><path d="M34 10l6 8" stroke="#ff9800" stroke-width="3" stroke-linecap="round"/></svg>',
  ataque_rapido: '<svg viewBox="0 0 48 48" role="img" aria-label="ataque rápido"><path d="M26 4L12 26h10l-4 18 18-24H26z" fill="#ffeb3b" stroke="#f57f17" stroke-width="2"/><path d="M34 10l6 8" stroke="#ff9800" stroke-width="3" stroke-linecap="round"/></svg>',
});

export const TEXTOS_MODALIDADES = Object.freeze({
  contacto: 'Cuerpo a cuerpo',
  cuerpo_a_cuerpo: 'Cuerpo a cuerpo',
  diagonal: 'En diagonal',
  distancia: 'A distancia',
  arrojada: 'Arrojada',
  arrojadiza: 'Arrojada',
  rapido: 'Ataque rápido',
  ataque_rapido: 'Ataque rápido',
});

export const ESCUELAS_MAGIA = Object.freeze({
  fuego: Object.freeze({ clave: 'fuego', color: '#ff5722', efecto: 'llama' }),
  hielo: Object.freeze({ clave: 'hielo', color: '#00bcd4', efecto: 'hielo' }),
  rayo: Object.freeze({ clave: 'rayo', color: '#ffeb3b', efecto: 'rayo' }),
  aire: Object.freeze({ clave: 'aire', color: '#ffeb3b', efecto: 'rayo' }),
  tempestad: Object.freeze({ clave: 'aire', color: '#ffeb3b', efecto: 'rayo' }),
  curacion: Object.freeze({ clave: 'curacion', color: '#4caf50', efecto: 'curacion' }),
  sueno: Object.freeze({ clave: 'sueno', color: '#9c27b0', efecto: 'sueno' }),
  sueño: Object.freeze({ clave: 'sueno', color: '#9c27b0', efecto: 'sueno' }),
});

export const ESCUELA_DEFECTO = Object.freeze({
  clave: 'neutro',
  color: '#b8862b',
  efecto: 'impacto',
});

const CARAS = Object.keys(ICONOS_DADO);
const ETIQUETAS = { calavera: 'calavera', escudo_blanco: 'escudo blanco', escudo_negro: 'escudo negro' };
const TITULOS = { rafaga: 'RÁFAGA ARCANA', momento: 'HISTORIA', objetivo: 'ZARGON ELIGE OBJETIVO', inactivo: 'SIN ACCIÓN', movimiento: 'SE MUEVE', tirada_movimiento: 'MOVIMIENTO', ataque: 'ATAQUE', defensa: 'DEFENSA', hechizo: 'HECHIZO', resistencia: 'RESISTENCIA', efecto: 'EFECTO', prueba_trampa: 'PRUEBA', trampa: '¡TRAMPA!', interaccion: 'INTERACCIÓN' };

const MODALIDADES = Object.freeze({
  contacto: { grafico: 'icono.modo_contacto', etiqueta: 'Cuerpo a cuerpo' },
  cuerpo_a_cuerpo: { grafico: 'icono.modo_contacto', etiqueta: 'Cuerpo a cuerpo' },
  diagonal: { grafico: 'icono.modo_diagonal', etiqueta: 'En diagonal' },
  distancia: { grafico: 'icono.modo_distancia', etiqueta: 'A distancia' },
  arrojada: { grafico: 'icono.modo_arrojada', etiqueta: 'Arrojada' },
  arrojadiza: { grafico: 'icono.modo_arrojada', etiqueta: 'Arrojada' },
  rapido: { grafico: 'icono.modo_rapido', etiqueta: 'Ataque rápido' },
  ataque_rapido: { grafico: 'icono.modo_rapido', etiqueta: 'Ataque rápido' },
});

const seguro = (v, d = '') => v == null || String(v) === 'undefined' || String(v) === 'null' ? d : String(v);
function nombreObjetoEscena(paso) {
  return seguro(paso?.nombre_objeto, paso?.objeto ? String(paso.objeto).replace(/_/g, ' ') : 'un objeto');
}
function numero(v, d = 0) { const n = Number(v); return Number.isFinite(n) ? n : d; }
function tabla(frases) { return frases?.escena && typeof frases.escena === 'object' ? frases.escena : (frases || {}); }
function f(frases, clave, defecto, datos = {}) {
  const texto = typeof tabla(frases)[clave] === 'string' ? tabla(frases)[clave] : defecto;
  return seguro(texto).replace(/\{([a-z_]+)\}/g, (_, k) => seguro(datos[k]));
}

export function textoDelPaso(paso = {}, frases = {}) {
  const a = seguro(paso.atacante?.nombre, 'La figura');
  const d = seguro(paso.defensor?.nombre, 'el objetivo');
  if (paso.tipo === 'objetivo') {
    const motivos = {
      mas_cercano_por_camino: f(frases, 'criterio_mas_cercano_por_camino', 'es el héroe más cercano por camino'),
      plan_de_zargon: f(frases, 'criterio_plan_de_zargon', 'es el que ha decidido Zargon'),
    };
    return f(frases, 'resultado_objetivo', 'Elige a {defensor}: {motivo}', { defensor: d, motivo: motivos[paso.criterio] || seguro(paso.criterio, 'es un objetivo válido').replace(/_/g, ' ') });
  }
  // Campo misión 4: interacción narrativa (coger/sacar el arcón)
  if (paso.tipo === 'interaccion' && paso.momento === 'dar' && paso.motivo === 'no_puede_usarlo') {
    return f(frases, 'resultado_dar_objeto_no_puede', '{atacante} no puede usar {objeto}: se lo da a {defensor}, que es el más cercano.', { atacante: a, defensor: d, objeto: nombreObjetoEscena(paso) });
  }
  if (paso.tipo === 'interaccion' && paso.momento === 'dar') {
    return f(frases, 'resultado_dar_objeto', '{atacante} le da su {objeto} a {defensor}.', { atacante: a, defensor: d, objeto: nombreObjetoEscena(paso) });
  }
  if (paso.tipo === 'interaccion' && paso.momento === 'usar') {
    return paso.defensor
      ? f(frases, 'resultado_usar_objeto', '{atacante} usa {objeto} con {defensor}.', { atacante: a, defensor: d, objeto: nombreObjetoEscena(paso) })
      : f(frases, 'resultado_usar_objeto_solo', '{atacante} usa {objeto}.', { atacante: a, objeto: nombreObjetoEscena(paso) });
  }
  if (paso.tipo === 'interaccion') {
    const pieza = seguro(paso.pieza, 'la pieza');
    return paso.momento === 'sacar'
      ? segunTablero(f(frases, 'resultado_sacar_carga', '{atacante} saca {pieza} por la escalera.', { atacante: a, pieza }))
      : f(frases, 'resultado_coger_carga', 'Cogéis {pieza} y lo cargáis: {atacante} se moverá con {dados}.', { atacante: a, pieza, dados: (paso.dados_carga ?? 1) === 1 ? '1 dado rojo' : `${paso.dados_carga} dados rojos` });
  }
  if (paso.tipo === 'inactivo') return f(frases, 'resultado_inactivo', '{atacante} no puede actuar: {motivo}', { atacante: a, motivo: seguro(paso.motivo, 'no tiene una acción posible').replace(/_/g, ' ') });
  if (paso.tipo === 'movimiento') {
    const n = numero(paso.gastadas, Math.max(0, (paso.ruta?.length || 1) - 1));
    return n === 1
      ? f(frases, 'resultado_movimiento_una', '{atacante} se mueve 1 casilla', { atacante: a, n })
      : f(frases, 'resultado_movimiento', '{atacante} se mueve {n} casillas', { atacante: a, n });
  }
  if (paso.tipo === 'ataque') return numero(paso.golpes) === 0 ? f(frases, 'resultado_falla', 'Sin golpes: el ataque falla') : (numero(paso.golpes) === 1 ? '1 golpe' : f(frases, 'resultado_golpes', '{n} golpes', { n: numero(paso.golpes) }));
  if (paso.tipo === 'defensa') return numero(paso.dano) === 0 ? f(frases, 'resultado_parado', 'Los escudos paran todos los golpes') : f(frases, 'resultado_dano', 'Daño: {n} PC', { n: numero(paso.dano) });
  if (paso.tipo === 'rafaga') return numero(paso.golpes) === 0 ? f(frases, 'rafaga_sin_golpes', 'Sin golpes: la Ráfaga no hace daño') : f(frases, 'resultado_rafaga', '{atacante} lanza la Ráfaga Arcana', { atacante: a });
  if (paso.tipo === 'hechizo') return f(frases, 'resultado_hechizo', '{atacante} lanza {hechizo}', { atacante: a, hechizo: seguro(paso.nombre_hechizo || paso.hechizo, 'un hechizo').replace(/_/g, ' ') });
  if (paso.tipo === 'resistencia') {
    const n = numero(paso.dados_n, Array.isArray(paso.dados) ? paso.dados.length : 0);
    const k = numero(paso.exitos, 0);
    const dano = numero(paso.dano, 0);
    const danoBase = numero(paso.dano_base, dano);
    const exitosTxt = k === 1 ? '1 éxito' : `${k} éxitos`;
    const valoresStr = Array.isArray(paso.exitos_valores) && paso.exitos_valores.length > 0
      ? paso.exitos_valores.join(' o ')
      : '5 o 6';

    const tiradaTexto = paso.origen_dados === 'mesa'
      ? f(frases, 'resultado_resistencia_mesa', 'Tirada hecha en la mesa ({defensor}: {exitos} ({valores})).', { defensor: d, exitos: exitosTxt, valores: valoresStr })
      : f(frases, k === 1 ? 'resultado_resistencia_tirada_uno' : 'resultado_resistencia_tirada',
          '{defensor} tira {n} dados rojos: {exitos} ({valores}).',
          { defensor: d, n, exitos: exitosTxt, valores: valoresStr }
        );

    let efectoTexto = '';
    if (paso.resultado === 'reduce_1_por_exito') {
      efectoTexto = dano === 0
        ? f(frases, 'resultado_resistencia_aguanta', 'Aguanta el hechizo: no recibe daño.', { defensor: d })
        : f(frases, 'resultado_resistencia_reduce', 'El daño baja de {base} a {dano}.', { base: danoBase, dano });
    } else if (paso.resultado === 'evita') {
      efectoTexto = (k > 0 || dano === 0)
        ? f(frases, 'resultado_resistencia_esquiva', '¡Lo esquiva! No recibe daño.', { defensor: d })
        : f(frases, 'resultado_resistencia_no_esquiva', 'No lo esquiva: recibe {dano} de daño.', { defensor: d, dano });
    } else if (paso.resultado === 'no_cambia') {
      efectoTexto = k > 0
        ? f(frases, 'resultado_resistencia_no_cambia', 'Se libra: cada uno sigue en su sitio.', { defensor: d })
        : f(frases, 'resultado_resistencia_cambia', 'No se libra: cambiáis de sitio.', { defensor: d });
    } else if (paso.resultado === 'rompe_efecto') {
      efectoTexto = k > 0
        ? f(frases, 'resultado_resistencia_rompe', '¡Rompe el hechizo!', { defensor: d })
        : f(frases, 'resultado_resistencia_no_rompe', 'El hechizo hace efecto.', { defensor: d });
    } else {
      efectoTexto = dano === 0
        ? f(frases, 'resultado_resistencia_aguanta', 'Aguanta el hechizo: no recibe daño.', { defensor: d })
        : f(frases, 'resultado_dano', 'Daño: {n} PC', { n: dano });
    }

    return `${tiradaTexto} ${efectoTexto}`.trim();
  }
  if (paso.tipo === 'prueba_trampa') {
    if (paso.prueba === 'puerta') return veredictoDePuerta(paso, frases);
    if (paso.prueba === 'salto') {
      return paso.exito
        ? f(frases, 'veredicto_salto_exito', '¡Saltas la trampa y aterrizas en {destino}!', { destino: seguro(paso.destino, 'el destino') })
        : f(frases, 'veredicto_salto_fallo', '¡Fallas! Pierdes 1 punto de vida y te quedas delante de la trampa.');
    }
    return paso.exito
      ? f(frases, 'veredicto_desactivar_exito', '¡Trampa desactivada!')
      : f(frases, 'veredicto_desactivar_fallo', 'No lo consigues, pero la trampa no se dispara. Puedes volver a intentarlo con otra acción.');
  }
  if (paso.tipo === 'trampa' && paso.derrumbe) {
    if (paso.esquivada) return f(frases, 'derrumbe_esquivado', 'Los cascotes no te alcanzan. Puedes seguir moviéndote.');
    return f(frases, 'derrumbe_dano', 'Te caen cascotes encima: pierdes {n} de Cuerpo. El paso sigue abierto.', { n: numero(paso.dano, 0) });
  }
  if (paso.tipo === 'trampa') {
    if (paso.esquivada) {
      return f(frases, 'trampa_esquivada', '¡La esquivas! Ningún golpe.');
    }
    const partes = [];
    const dano = numero(paso.dano, 0);
    if (dano > 0) {
      const n = dano;
      partes.push(paso.dados_n === 0
        ? f(frases, 'trampa_dano_fijo', 'Daño fijo: {n} PC', { n })
        : f(frases, 'trampa_recibes_dano', 'Recibes {n} de daño.', { n })
      );
    }
    if (paso.cae_en_foso) {
      partes.push(f(frases, 'trampa_cae_foso', 'Caes en el foso: tu movimiento termina.'));
    }
    if (paso.detiene === 'bloque_movedizo') {
      partes.push(f(frases, 'trampa_bloque_cae', 'El bloque cae: esa casilla queda bloqueada.'));
    }
    if (paso.termina_turno) {
      partes.push(f(frases, 'trampa_termina_turno', 'Tu turno termina.'));
    }
    return partes.length > 0 ? partes.join(' ') : f(frases, 'resultado_generico', 'Continúa la jugada');
  }
  if (paso.tipo === 'efecto' && paso.causa) return paso.signo === 'curacion'
    ? f(frases, 'resultado_guarda', '{causa}: {defensor} no cae y se queda con {n} PC', { causa: paso.causa, defensor: d, n: numero(paso.cantidad) })
    : f(frases, 'resultado_vinculo', '{causa}: {defensor} recibe {n} PC del golpe de su compañero', { causa: paso.causa, defensor: d, n: numero(paso.cantidad) });
  if (paso.tipo === 'efecto') return paso.signo === 'curacion'
    ? f(frases, 'resultado_curacion', '{defensor} recupera {n} PC', { defensor: d, n: numero(paso.cantidad) })
    : f(frases, 'resultado_efecto_dano', '{defensor} pierde {n} PC', { defensor: d, n: numero(paso.cantidad) });
  return f(frases, 'resultado_generico', 'Continúa la jugada');
}

function el(doc, tag, clase, attrs = {}) {
  const n = doc.createElement(tag); if (clase) n.className = clase;
  for (const [k, v] of Object.entries(attrs)) if (v != null) n.setAttribute(k, seguro(v));
  return n;
}

// A3g: en un navegador real un <svg> creado con createElement (espacio HTML) NO se dibuja; hace falta el espacio de nombres SVG.
// Los dobles de DOM de las pruebas no tienen createElementNS: ahí se cae a createElement.
const SVG_NS = 'http://www.w3.org/2000/svg';
function crearNodoSvg(doc, tag) {
  return typeof doc.createElementNS === 'function' ? doc.createElementNS(SVG_NS, tag) : doc.createElement(tag);
}

function inyectarSvg(doc, contenedor, svgString) {
  if (!doc?.createElement || !contenedor || !svgString || typeof svgString !== 'string') return;
  const re = /<([a-z0-9]+)\s*([^>]*?)(?:\/?>|<\/\1>)/gi;
  let raizSvg = null;
  let match;
  while ((match = re.exec(svgString)) !== null) {
    const tag = match[1].toLowerCase();
    const attrsStr = match[2];
    const nodo = crearNodoSvg(doc, tag);
    if (attrsStr) {
      const attrRe = /([a-z0-9_-]+)="([^"]*)"/gi;
      let aMatch;
      while ((aMatch = attrRe.exec(attrsStr)) !== null) {
        nodo.setAttribute(aMatch[1], aMatch[2]);
      }
    }
    if (tag === 'svg') {
      raizSvg = nodo;
      contenedor.append(raizSvg);
    } else if (raizSvg) {
      raizSvg.append(nodo);
    } else {
      contenedor.append(nodo);
    }
  }
}

/** Lo que se quedan los dados quietos y a la vista antes de que salga su resultado. */
export const QUIETOS_MS = 1000;

function dado(doc, info, opciones = {}) {
  const cara = CARAS.includes(info?.resultado) ? info.resultado : 'calavera';
  const n = el(doc, 'div', 'escena-dado', { 'data-dado': '', 'data-resultado': cara, 'aria-label': ETIQUETAS[cara], role: 'img' });
  const respaldo = () => { n.classList.remove('con-imagen'); n.setAttribute('data-grafico', 'svg'); n.replaceChildren(); inyectarSvg(doc, n, ICONOS_DADO[cara]); };
  let url = null; try { url = opciones.urlGrafico?.(`dado.${cara}`); } catch (_) {}
  if (url) {
    n.setAttribute('data-grafico', 'imagen');
    n.classList.add('con-imagen');
    const img = el(doc, 'img', '', { src: url, alt: '', 'aria-hidden': 'true' });
    img.addEventListener('error', respaldo);
    n.append(img);
  } else respaldo();
  return n;
}

export function dadoRojoSvg(doc, val) {
  const v = Math.max(1, Math.min(6, numero(val, 1)));
  const elSvg = (tag, attrs) => {
    const nodo = crearNodoSvg(doc, tag);
    for (const [k, val] of Object.entries(attrs)) nodo.setAttribute(k, String(val));
    return nodo;
  };
  const svg = elSvg('svg', {
    class: 'dado-rojo-svg',
    viewBox: '0 0 48 48',
    width: '48',
    height: '48',
    role: 'img',
    'aria-label': `dado rojo: ${v}`,
  });
  const bg = elSvg('rect', {
    x: '3', y: '3', width: '42', height: '42', rx: '8', ry: '8',
    fill: '#c62828', stroke: '#8e0000', 'stroke-width': '2'
  });
  svg.append(bg);
  const puntosCoords = {
    1: [[24, 24]],
    2: [[14, 14], [34, 34]],
    3: [[14, 14], [24, 24], [34, 34]],
    4: [[14, 14], [34, 14], [14, 34], [34, 34]],
    5: [[14, 14], [34, 14], [24, 24], [14, 34], [34, 34]],
    6: [[14, 14], [34, 14], [14, 24], [34, 24], [14, 34], [34, 34]],
  };
  const coords = puntosCoords[v] || puntosCoords[1];
  for (const [cx, cy] of coords) {
    const circ = elSvg('circle', {
      cx: String(cx), cy: String(cy), r: '4', fill: '#ffffff'
    });
    svg.append(circ);
  }
  return svg;
}

export function dadoRojo(doc, valor, exito, opciones = {}) {
  const val = numero(valor, 1);
  const esExito = Boolean(exito);
  const n = el(doc, 'div', `escena-dado escena-dado-rojo${esExito ? ' dado-exito' : ' dado-fallo'}`, {
    'data-escena': 'dado-rojo',
    'data-dado': 'rojo',
    'data-valor': String(val),
    'data-exito': esExito ? 'true' : 'false',
    role: 'img',
    'aria-label': `dado rojo: ${val}`,
  });

  const ponerSvg = () => {
    n.classList.remove('con-imagen');
    n.setAttribute('data-grafico', 'svg');
    n.replaceChildren();
    n.append(dadoRojoSvg(doc, val));
    if (esExito) {
      const check = el(doc, 'span', 'dado-rojo-check', { 'aria-hidden': 'true' });
      check.textContent = '✓';
      n.append(check);
    }
  };

  let url = null;
  try { url = opciones.urlGrafico?.(`dado.rojo_${val}`); } catch (_) {}
  if (url) {
    n.setAttribute('data-grafico', 'imagen');
    n.classList.add('con-imagen');
    const img = el(doc, 'img', 'dado-rojo-img', {
      src: url,
      alt: `dado rojo: ${val}`,
      'aria-hidden': 'true',
    });
    img.addEventListener('error', ponerSvg);
    n.append(img);
    if (esExito) {
      const check = el(doc, 'span', 'dado-rojo-check', { 'aria-hidden': 'true' });
      check.textContent = '✓';
      n.append(check);
    }
  } else {
    ponerSvg();
  }
  return n;
}

export function determinarTipoVueloHechizo(paso) {
  if (!paso) return 'proyectil';
  if (paso.tipo_vuelo) return String(paso.tipo_vuelo);
  const lanzadorId = paso.atacante?.id;
  const defensorId = paso.defensor?.id;
  const esMismoId = Boolean(lanzadorId && defensorId && lanzadorId === defensorId);
  const esSoloLanzador = Boolean(lanzadorId && Array.isArray(paso.objetivos) && paso.objetivos.length === 1 && paso.objetivos[0].id === lanzadorId);
  const esFlagUnoMismo = Boolean(
    paso.sobre_uno_mismo ||
    paso.alcance === 'uno_mismo' ||
    paso.objetivo === 'uno_mismo' ||
    paso.destino === 'uno_mismo' ||
    (!paso.defensor && (!paso.objetivos || paso.objetivos.length === 0) && !paso.area)
  );
  if (esMismoId || esSoloLanzador || esFlagUnoMismo) return 'aura';

  if (Boolean(paso.area)) return 'onda';

  const esc = String(paso.escuela || '').toLowerCase();
  const ef = String(paso.efecto || '').toLowerCase();
  const nom = String(paso.nombre_hechizo || paso.hechizo || '').toLowerCase();
  const pcAntes = numero(paso.defensor?.pc_antes, 0);
  const pcDespues = numero(paso.defensor?.pc_despues, pcAntes);
  const diffCura = pcDespues > pcAntes;
  const esCuracion = esc.includes('cura') || ef.includes('cura') || nom.includes('cura') || diffCura;
  const esEstadoAliado = (esc.includes('sueno') || ef.includes('sueno') || esc.includes('sueño') || ef.includes('sueño')) &&
    paso.defensor?.bando && paso.atacante?.bando && paso.defensor.bando === paso.atacante.bando;

  if (esCuracion || esEstadoAliado) return 'sube';

  return 'proyectil';
}

export function crearNodoEfecto(doc, nombre, opciones = {}) {
  const clave = String(nombre).replace(/^efecto\./, '');
  const nodo = el(doc, 'div', `escena-efecto efecto-${clave}`, {
    'data-escena': 'efecto',
    'data-efecto': clave,
    role: 'img',
    'aria-label': clave,
  });
  const fallbackSvg = ICONOS_EFECTO[clave] || ICONOS_EFECTO.impacto;
  const respaldo = () => {
    nodo.classList.remove('con-imagen');
    nodo.setAttribute('data-grafico', 'svg');
    nodo.replaceChildren();
    inyectarSvg(doc, nodo, fallbackSvg);
  };
  let url = null;
  try { url = opciones.urlGrafico?.(`efecto.${clave}`); } catch (_) {}
  if (url) {
    nodo.setAttribute('data-grafico', 'imagen');
    nodo.classList.add('con-imagen');
    const img = el(doc, 'img', 'escena-efecto-img', {
      src: url,
      alt: clave,
      'aria-hidden': 'true',
    });
    img.addEventListener('error', respaldo);
    nodo.append(img);
  } else {
    respaldo();
  }
  return nodo;
}

export function nodoModalidad(doc, modalidad, opciones = {}) {
  if (!modalidad) return null;
  const modKey = String(modalidad).toLowerCase();
  const def = MODALIDADES[modKey] || { grafico: `icono.modo_${modKey}`, etiqueta: String(modalidad).replace(/_/g, ' ') };
  const cont = el(doc, 'span', 'escena-modalidad', {
    'data-escena': 'modalidad',
    'data-modalidad': String(modalidad),
  });
  let url = null;
  try { url = opciones.urlGrafico?.(def.grafico); } catch (_) {}
  const ponerTexto = () => {
    cont.classList.remove('con-imagen');
    cont.setAttribute('data-grafico', 'texto');
    cont.replaceChildren();
    const txt = el(doc, 'span', 'escena-modalidad-texto');
    txt.textContent = def.etiqueta;
    cont.append(txt);
  };
  if (url) {
    cont.setAttribute('data-grafico', 'imagen');
    cont.classList.add('con-imagen');
    cont.setAttribute('title', def.etiqueta);
    cont.setAttribute('aria-label', def.etiqueta);
    const img = el(doc, 'img', 'escena-modalidad-icono', {
      src: url,
      alt: def.etiqueta,
      'aria-hidden': 'true',
    });
    img.addEventListener('error', ponerTexto);
    cont.append(img);
  } else {
    ponerTexto();
  }
  return cont;
}

export function nodoArma(doc, paso, opciones = {}) {
  if (!paso?.arma && !paso?.nombre_arma) return null;
  let entrada = null;
  try { entrada = typeof opciones.entradaDe === 'function' ? opciones.entradaDe(paso.arma) : null; } catch (_) {}
  const nombre = paso.nombre_arma || entrada?.nombre || String(paso.arma).replace(/_/g, ' ');
  const cont = el(doc, 'span', 'escena-arma', {
    'data-escena': 'arma',
    'data-arma': String(paso.arma ?? ''),
  });
  cont.textContent = nombre;
  return cont;
}

export function crearBannerArma(doc, paso, opciones = {}) {
  if (!paso.arma && !paso.modalidad && paso.tipo !== 'ataque' && paso.tipo !== 'defensa') return null;
  const esRapido = Boolean(paso.rapido);
  const modClave = esRapido ? 'rapido' : String(paso.modalidad || 'contacto').toLowerCase();
  const textos = { ...TEXTOS_MODALIDADES, ...(opciones.textos?.modalidades || {}) };
  const etiquetaModalidad = esRapido
    ? (textos.rapido || textos.ataque_rapido || 'Ataque rápido')
    : (textos[modClave] || String(paso.modalidad || 'Cuerpo a cuerpo').replace(/_/g, ' '));

  let entrada = null;
  try { entrada = typeof opciones.entradaDe === 'function' ? opciones.entradaDe(paso.arma) : null; } catch (_) {}
  const nombreArma = paso.nombre_arma || entrada?.nombre || (paso.arma ? String(paso.arma).replace(/_/g, ' ') : 'Ataque');

  const banner = el(doc, 'div', 'escena-banner-arma', {
    'data-escena': 'banner-arma',
    'data-arma': String(paso.arma || ''),
    'data-modalidad': String(paso.modalidad || (esRapido ? 'rapido' : 'contacto')),
  });

  const iconoCont = el(doc, 'div', 'banner-arma-icono', {
    'data-escena': 'banner-arma-icono',
    role: 'img',
    'aria-label': etiquetaModalidad,
  });

  const graficoClave = esRapido ? 'rapido' : (modClave.includes('diag') ? 'diagonal' : modClave.includes('dist') ? 'distancia' : modClave.includes('arroj') ? 'arrojada' : 'contacto');
  const fallbackSvg = ICONOS_MODALIDAD[graficoClave] || ICONOS_MODALIDAD.contacto;
  const respaldo = () => {
    iconoCont.classList.remove('con-imagen');
    iconoCont.setAttribute('data-grafico', 'svg');
    iconoCont.replaceChildren();
    inyectarSvg(doc, iconoCont, fallbackSvg);
  };

  let url = null;
  try { url = opciones.urlGrafico?.(`icono.modo_${graficoClave}`); } catch (_) {}
  if (url) {
    iconoCont.setAttribute('data-grafico', 'imagen');
    iconoCont.classList.add('con-imagen');
    const img = el(doc, 'img', 'banner-arma-img', {
      src: url,
      alt: etiquetaModalidad,
      'aria-hidden': 'true',
    });
    img.addEventListener('error', respaldo);
    iconoCont.append(img);
  } else {
    respaldo();
  }

  const info = el(doc, 'div', 'banner-arma-info');
  const nombreNodo = el(doc, 'div', 'banner-arma-nombre', { 'data-escena': 'banner-arma-nombre' });
  nombreNodo.textContent = nombreArma;
  const modNodo = el(doc, 'div', 'banner-arma-modalidad', { 'data-escena': 'banner-arma-modalidad' });
  modNodo.textContent = etiquetaModalidad;

  info.append(nombreNodo, modNodo);
  banner.append(iconoCont, info);
  return banner;
}

export function crearTrayectoria(doc, paso, opciones = {}) {
  const modClave = paso.rapido ? 'rapido' : String(paso.modalidad || 'contacto').toLowerCase();
  let tipoAnim = 'contacto';
  if (modClave.includes('diag')) tipoAnim = 'diagonal';
  else if (modClave.includes('dist')) tipoAnim = 'distancia';
  else if (modClave.includes('arroj')) tipoAnim = 'arrojada';
  else if (modClave.includes('rapid')) tipoAnim = 'rapido';

  const cont = el(doc, 'div', `escena-trayectoria trayectoria-modo-${tipoAnim}`, {
    'data-escena': 'trayectoria',
    'data-modalidad': tipoAnim,
    'aria-hidden': 'true',
  });

  const atacanteNombre = paso.atacante?.nombre || 'Atacante';
  const defensorNombre = paso.defensor?.nombre || 'Defensor';

  const marcadorAtq = el(doc, 'div', 'trayectoria-marcador trayectoria-marcador-atacante', {
    'data-escena': 'trayectoria-marcador-atacante',
    title: atacanteNombre,
  });
  marcadorAtq.textContent = atacanteNombre;

  const carril = el(doc, 'div', 'trayectoria-carril');
  const estela = el(doc, 'div', 'trayectoria-estela');

  const proyectil = el(doc, 'div', `trayectoria-proyectil proyectil-${tipoAnim}`, {
    'data-escena': 'trayectoria-proyectil',
  });

  const proyectilSvg = ICONOS_MODALIDAD[tipoAnim] || ICONOS_MODALIDAD.contacto;
  const proyectilIcono = el(doc, 'span', 'proyectil-icono');

  let urlProyectil = null;
  try { urlProyectil = opciones.urlGrafico?.(`icono.modo_${tipoAnim}`); } catch (_) {}
  if (urlProyectil) {
    const img = el(doc, 'img', 'proyectil-img', { src: urlProyectil, alt: '' });
    img.addEventListener('error', () => { inyectarSvg(doc, proyectilIcono, proyectilSvg); });
    proyectilIcono.append(img);
  } else {
    inyectarSvg(doc, proyectilIcono, proyectilSvg);
  }
  proyectil.append(proyectilIcono);

  const impactoCont = el(doc, 'div', 'trayectoria-impacto-final', {
    'data-escena': 'trayectoria-impacto',
  });
  const impactoNodo = crearNodoEfecto(doc, 'impacto', opciones);
  impactoCont.append(impactoNodo);

  carril.append(estela, proyectil, impactoCont);

  const marcadorDef = el(doc, 'div', 'trayectoria-marcador trayectoria-marcador-defensor', {
    'data-escena': 'trayectoria-marcador-defensor',
    title: defensorNombre,
  });
  marcadorDef.textContent = defensorNombre;

  cont.append(marcadorAtq, carril, marcadorDef);
  return cont;
}

export function obtenerConfigEscuela(escuela) {
  const esc = String(escuela || '').toLowerCase().trim();
  if (esc.includes('fuego') || esc.includes('llama')) return ESCUELAS_MAGIA.fuego;
  if (esc.includes('hielo') || esc.includes('agua')) return ESCUELAS_MAGIA.hielo;
  if (esc.includes('rayo') || esc.includes('aire') || esc.includes('tempestad') || esc.includes('viento')) return ESCUELAS_MAGIA.rayo;
  if (esc.includes('cura') || esc.includes('vida') || esc.includes('fe')) return ESCUELAS_MAGIA.curacion;
  if (esc.includes('sueno') || esc.includes('sueño') || esc.includes('mente') || esc.includes('terror') || esc.includes('dormir')) return ESCUELAS_MAGIA.sueno;
  return ESCUELAS_MAGIA[esc] || ESCUELA_DEFECTO;
}

export function resolverEfectoHechizo(paso) {
  if (paso.efecto && ICONOS_EFECTO[String(paso.efecto).replace(/^efecto\./, '')]) {
    return String(paso.efecto).replace(/^efecto\./, '');
  }
  const escConfig = obtenerConfigEscuela(paso.escuela);
  return escConfig.efecto;
}

export function crearCartaHechizo(doc, paso, escConfig, opciones = {}) {
  const cartaCont = el(doc, 'div', 'escena-carta-hechizo', {
    'data-escena': 'carta-hechizo',
  });
  const nombreHechizo = paso.nombre_hechizo || (paso.hechizo ? String(paso.hechizo).replace(/_/g, ' ') : 'Hechizo');

  if (paso.carta) {
    cartaCont.classList.add('con-imagen');
    const img = el(doc, 'img', 'carta-hechizo-img', {
      src: paso.carta,
      alt: `Carta de ${nombreHechizo}`,
    });
    cartaCont.append(img);
  } else {
    cartaCont.classList.add('carta-generada-pergamino');
    const pergamino = el(doc, 'div', 'carta-hechizo-pergamino');
    const tit = el(doc, 'div', 'carta-hechizo-nombre');
    tit.textContent = nombreHechizo;

    const esc = el(doc, 'div', 'carta-hechizo-escuela');
    esc.textContent = String(paso.escuela || (paso.desde === 'pergamino' ? 'Un solo uso' : escConfig.clave) || 'Magia').replace(/_/g, ' ');

    const textoDesc = String(paso.texto || paso.descripcion || '').slice(0, paso.desde === 'pergamino' ? 220 : 120);
    const txt = el(doc, 'div', 'carta-hechizo-texto');
    txt.textContent = textoDesc;

    pergamino.append(tit, esc);
    let urlDibujo = null;
    try { urlDibujo = paso.imagen ? opciones.urlMiniatura?.(paso.imagen) : null; } catch (_) {}
    if (urlDibujo) pergamino.append(el(doc, 'img', 'carta-hechizo-dibujo', { src: urlDibujo, alt: '' }));
    pergamino.append(txt);

    if (paso.coste != null) {
      const gema = el(doc, 'div', 'carta-hechizo-gema', {
        'data-escena': 'carta-hechizo-gema',
        title: `Coste: ${paso.coste}`,
      });
      gema.textContent = String(paso.coste);
      pergamino.append(gema);
    }
    cartaCont.append(pergamino);
  }
  return cartaCont;
}

export function crearPanelHechizo(doc, paso, opciones = {}) {
  const escConfig = obtenerConfigEscuela(paso.escuela);
  const panel = el(doc, 'div', `escena-hechizo-panel escuela-${escConfig.clave}`, {
    'data-escena': 'hechizo-panel',
    'data-escuela': escConfig.clave,
  });

  const efCont = el(doc, 'div', 'hechizo-panel-efecto', { 'data-escena': 'hechizo-efecto' });
  // A3g: el efecto visual lo manda el paso (p. ej. «curacion» para un hechizo que cura) y, si no lo trae, la escuela
  const nodoEf = crearNodoEfecto(doc, resolverEfectoHechizo(paso) || escConfig.efecto, opciones);
  nodoEf.classList.add('efecto-112px', 'efecto-pulso');
  efCont.append(nodoEf);
  panel.append(efCont);

  const nombreHechizo = paso.nombre_hechizo || (paso.hechizo ? String(paso.hechizo).replace(/_/g, ' ') : 'Hechizo');
  const nomNodo = el(doc, 'h3', 'hechizo-panel-nombre', { 'data-escena': 'hechizo-nombre' });
  nomNodo.textContent = nombreHechizo;
  panel.append(nomNodo);

  const pastillas = el(doc, 'div', 'hechizo-panel-pastillas');
  const pastillaEscuela = el(doc, 'span', 'hechizo-panel-escuela', {
    'data-escena': 'hechizo-escuela',
    'data-escuela': escConfig.clave,
  });
  pastillaEscuela.textContent = String(paso.escuela || (paso.desde === 'pergamino' ? 'Pergamino' : escConfig.clave)).replace(/_/g, ' ');
  pastillas.append(pastillaEscuela);

  if (paso.area) {
    const insigniaArea = el(doc, 'span', 'hechizo-panel-area-insignia', {
      'data-escena': 'hechizo-area-insignia',
    });
    insigniaArea.textContent = 'Toda la sala';
    pastillas.append(insigniaArea);
  }
  panel.append(pastillas);

  panel.append(crearCartaHechizo(doc, paso, escConfig, opciones));

  if (paso.area && Array.isArray(paso.objetivos) && paso.objetivos.length > 0) {
    const filaChips = el(doc, 'div', 'escena-objetivos-area', { 'data-escena': 'objetivos-area' });
    for (const obj of paso.objetivos) {
      const chip = el(doc, 'span', 'escena-objetivo-area', {
        'data-escena': 'objetivo-area',
        'data-id': String(obj.id || obj.ref || ''),
      });
      chip.textContent = String(obj.nombre || t('objetivo_sin_nombre', {}, 'Objetivo'));
      filaChips.append(chip);
    }
    panel.append(filaChips);
  }

  return panel;
}

export function crearEmparejado(doc, paso, opciones = {}) {
  const golpes = numero(paso.golpes, 0);
  let escudos = paso.escudos != null ? numero(paso.escudos, 0) : null;
  if (escudos == null && Array.isArray(paso.dados)) {
    const tipoCara = paso.escudos_tipo === 'negro' ? 'escudo_negro' : 'escudo_blanco';
    escudos = paso.dados.filter((d) => d?.resultado === tipoCara || d?.resultado === 'escudo' || d?.resultado === 'escudo_blanco' || d?.resultado === 'escudo_negro').length;
  }
  escudos = numero(escudos, 0);
  const parados = Math.min(golpes, escudos);
  const dano = numero(paso.dano, Math.max(0, golpes - escudos));
  const sobrantes = Math.max(0, escudos - golpes);

  const contenedor = el(doc, 'div', 'escena-emparejado', {
    'data-escena': 'emparejado',
    'data-golpes': golpes,
    'data-escudos': escudos,
    'data-parados': parados,
    'data-dano': dano,
  });

  const cuentas = el(doc, 'div', 'escena-emparejado-cuentas', { 'data-escena': 'cuentas' });
  const chipG = el(doc, 'span', 'escena-cuenta cuenta-golpes', { 'data-cuenta': 'golpes', 'data-valor': golpes });
  const bG = el(doc, 'b'); bG.textContent = String(golpes);
  chipG.append(bG, golpes === 1 ? ' golpe' : ' golpes');
  const chipP = el(doc, 'span', 'escena-cuenta cuenta-parados', { 'data-cuenta': 'parados', 'data-valor': parados });
  const bP = el(doc, 'b'); bP.textContent = String(parados);
  chipP.append(bP, parados === 1 ? ' parado' : ' parados');
  const chipD = el(doc, 'span', 'escena-cuenta cuenta-dano', { 'data-cuenta': 'dano', 'data-valor': dano });
  const bD = el(doc, 'b'); bD.textContent = String(dano);
  chipD.append(bD, ' daño');
  cuentas.append(chipG, chipP, chipD);
  contenedor.append(cuentas);

  const gridDuelos = el(doc, 'div', 'escena-duelos-grid', { 'data-escena': 'duelos-grid' });
  const esMonstruo = paso.defensor?.bando === 'monstruo' || paso.escudos_tipo === 'negro';
  const tipoEscudo = esMonstruo ? 'escudo_negro' : 'escudo_blanco';

  for (let i = 0; i < golpes; i++) {
    const esParado = i < parados;
    const duelo = el(doc, 'div', `escena-duelo ${esParado ? 'duelo-parado' : 'duelo-dano'}`, {
      'data-escena': 'duelo',
      'data-resultado-duelo': esParado ? 'parado' : 'dano',
      'data-indice': i,
      style: `animation-delay:${i * 180}ms`,
    });

    const calaveraNodo = dado(doc, { resultado: 'calavera' }, opciones); calaveraNodo.removeAttribute('data-dado'); calaveraNodo.setAttribute('data-duelo-dado', '');
    calaveraNodo.classList.add('duelo-dado', 'duelo-calavera', esParado ? 'aro-verde' : 'resplandor-rojo');

    const flecha = el(doc, 'span', 'duelo-flecha', { 'aria-hidden': 'true' });
    flecha.textContent = '→';

    if (esParado) {
      const escudoNodo = dado(doc, { resultado: tipoEscudo }, opciones); escudoNodo.removeAttribute('data-dado'); escudoNodo.setAttribute('data-duelo-dado', '');
      escudoNodo.classList.add('duelo-dado', 'duelo-escudo', 'aro-verde');

      const efPara = crearNodoEfecto(doc, 'escudo_para', opciones);
      efPara.classList.add('duelo-efecto-superpuesto', 'efecto-escudo-para');
      escudoNodo.append(efPara);

      const etiqueta = el(doc, 'span', 'duelo-etiqueta etiqueta-parado');
      etiqueta.textContent = 'Parado';

      duelo.append(calaveraNodo, flecha, escudoNodo, etiqueta);
    } else {
      const vacio = el(doc, 'div', 'duelo-vacio');
      const efImpacto = crearNodoEfecto(doc, 'impacto', opciones);
      efImpacto.classList.add('duelo-efecto-superpuesto', 'efecto-impacto');
      vacio.append(efImpacto);

      const etiqueta = el(doc, 'span', 'duelo-etiqueta etiqueta-dano');
      etiqueta.textContent = '−1 PC';

      duelo.append(calaveraNodo, flecha, vacio, etiqueta);
    }

    gridDuelos.append(duelo);
  }

  for (let j = 0; j < sobrantes; j++) {
    const idx = golpes + j;
    const dueloSobrante = el(doc, 'div', 'escena-duelo duelo-sobrante atenuado', {
      'data-escena': 'duelo',
      'data-resultado-duelo': 'sobrante',
      'data-indice': idx,
      style: `animation-delay:${idx * 180}ms`,
    });

    const escudoNodo = dado(doc, { resultado: tipoEscudo }, opciones); escudoNodo.removeAttribute('data-dado'); escudoNodo.setAttribute('data-duelo-dado', '');
    escudoNodo.classList.add('duelo-dado', 'duelo-escudo');

    const etiqueta = el(doc, 'span', 'duelo-etiqueta etiqueta-sobra');
    etiqueta.textContent = 'Sobra';

    dueloSobrante.append(escudoNodo, etiqueta);
    gridDuelos.append(dueloSobrante);
  }

  contenedor.append(gridDuelos);

  const resumen = el(doc, 'div', 'escena-duelo-resumen', { 'data-escena': 'duelo-resumen' });
  resumen.textContent = `${golpes} ${golpes === 1 ? 'golpe' : 'golpes'} · ${parados} ${parados === 1 ? 'parado' : 'parados'} · ${dano} de daño`;
  contenedor.append(resumen);

  return contenedor;
}

export const SIMBOLOS_TRAMPA = Object.freeze({
  foso: '🕳',
  lanza: '🗡',
  bloque: '🧱',
  otra: '⚡',
});

export function resolverTipoTrampa(ref) {
  const r = String(ref || '').toLowerCase();
  if (r.includes('foso')) return 'foso';
  if (r.includes('lanza')) return 'lanza';
  if (r.includes('bloque')) return 'bloque';
  return 'otra';
}

// A8q: las ~58 trampas del catálogo se agrupan en 10 FAMILIAS visuales (una ilustración por familia: `trampa.<familia>` en graficos.json).
// El orden importa: gana la primera que encaja.
const FAMILIAS_TRAMPA = [
  ['pinchos', /pinchos|abrojos/],
  ['foso', /foso|arenas_movedizas|abismo|hundida|pozo/],
  ['lanza', /lanza|hacha|calavera_del_terror/],
  ['bloque', /bloque|estalactita|bola_de_piedra|derrumb/],
  ['cofre', /cofre|mobiliario|glifo|diario|objeto_vigilado/],
  ['veneno', /gas|veneno|niebla|cieno|acido|enredadera/],
  ['fuego', /fuego|ascuas|horno|forja|calurosa|caldeada/],
  ['estatua', /estatua|gargola|fisura|espectr|chillido/],
  ['emboscada', /emboscada|baches|placa|puerta|rastrillo|monstruo|sala_sellada|alarma|trampillas|oleada|penumbra/],
];
export const FAMILIAS_ILUSTRADAS = Object.freeze([...FAMILIAS_TRAMPA.map(([f]) => f), 'otra']);

export function familiaTrampa(ref) {
  const r = String(ref || '').toLowerCase();
  for (const [familia, patron] of FAMILIAS_TRAMPA) if (patron.test(r)) return familia;
  return 'otra';
}

/** Qué hay que sacar para abrir la puerta de salida, en palabras de jugador. La usan la pregunta y la escena. */
export function reglaDePuerta({ nombre, dados, cifra, valor }, frases = frasesActuales()) {
  const mente = String(cifra).toLowerCase() === 'mente';
  const unos = dados === 1 ? 'un 1' : dados === 2 ? 'dos unos' : 'todo unos';
  if (valor <= dados) { // con tan pocos puntos, la única tirada que vale es todo unos
    const tiene = valor === 1 ? (mente ? '1 Punto Mental' : '1 Punto de Cuerpo') : `${valor} ${mente ? 'Puntos Mentales' : 'Puntos de Cuerpo'}`;
    return f(frases, 'regla_puerta_unos', 'Solo se abre con {unos}: {nombre} tiene ahora {tiene}.', { unos, nombre, tiene });
  }
  return f(frases, 'regla_puerta', 'Para abrirla hay que sacar {valor} o menos: los {suya} que tiene ahora {nombre}. Con {unos} se abre siempre.', { valor, suya: mente ? 'Puntos Mentales' : 'Puntos de Cuerpo', nombre, unos });
}

function veredictoDePuerta(paso, frases) {
  const d = (paso.dados ?? []).map((x) => numero(x?.resultado ?? x));
  const saca = d.length > 1 ? `${d.join(' + ')} = ${numero(paso.suma)}` : `Ha salido un ${numero(paso.suma)}`;
  const falta = numero(paso.valor) > d.length ? `hacía falta ${numero(paso.valor)} o menos` : d.length === 1 ? 'hacía falta un 1' : 'hacían falta dos unos';
  const cuenta = `${saca} (${falta})`;
  return paso.exito
    ? f(frases, 'veredicto_puerta_exito', '{cuenta}. ¡La puerta se abre! Queda abierta para todos.', { cuenta })
    : f(frases, 'veredicto_puerta_fallo', '{cuenta}. La puerta no se abre y acaba el turno de {nombre}. Podrá volver a probar en el siguiente.', { cuenta, nombre: seguro(paso.atacante?.nombre, 'este héroe') });
}

export function crearCartaTrampa(doc, paso, opciones = {}) {
  const trampaInfo = paso.trampa || {};
  const ref = String(trampaInfo.ref || trampaInfo.tipo_trampa || '');
  const tipoTrampa = resolverTipoTrampa(ref);
  const nombreTrampa = trampaInfo.nombre || (ref ? ref.replace(/_/g, ' ') : 'Trampa');

  const carta = el(doc, 'div', `escena-carta escena-carta-trampa trampa-tipo-${tipoTrampa}`, {
    'data-escena': 'carta-trampa',
    'data-tipo-trampa': tipoTrampa,
  });

  const cabecera = el(doc, 'div', 'carta-trampa-cabecera');
  const tit = el(doc, 'h3', 'carta-trampa-nombre', { 'data-escena': 'nombre-trampa' });
  tit.textContent = nombreTrampa;
  cabecera.append(tit);

  const cuerpo = el(doc, 'div', 'carta-trampa-cuerpo', { 'data-escena': 'cuerpo-trampa' });
  const respaldo = () => {
    cuerpo.classList.remove('con-imagen');
    cuerpo.replaceChildren();
    const icono = el(doc, 'div', 'carta-trampa-icono', {
      'data-escena': 'icono-trampa',
      role: 'img',
      'aria-label': nombreTrampa,
    });
    const alerta = el(doc, 'span', 'trampa-simbolo-alerta', { 'aria-hidden': 'true' });
    alerta.textContent = '⚠';
    const simb = el(doc, 'span', 'trampa-simbolo-tipo', { 'aria-hidden': 'true' });
    simb.textContent = SIMBOLOS_TRAMPA[tipoTrampa] || '⚠';
    icono.append(alerta, simb);
    cuerpo.append(icono);
  };

  let url = null;
  try {
    // A8q: primero la ilustración de ESA trampa (`trampa.<id del catálogo>`), luego la de su FAMILIA, luego la de su tipo antiguo y por último la ficha.
    if (paso.prueba === 'puerta') url = opciones.urlGrafico?.('puerta.salida') || opciones.urlGrafico?.('escena.general.mazmorra') || null; // sin dibujo propio todavía: se usa la mazmorra
    else url = (ref ? opciones.urlGrafico?.(`trampa.${ref}`) : null) ||
          opciones.urlGrafico?.(`trampa.${familiaTrampa(ref)}`) ||
          opciones.urlGrafico?.(`trampa.${tipoTrampa}`) ||
          (ref ? opciones.urlMiniatura?.(`miniaturas/${ref}.png`) : null) || null;
  } catch (_) {}

  if (url) {
    cuerpo.classList.add('con-imagen');
    const img = el(doc, 'img', 'carta-trampa-img', {
      src: url,
      alt: nombreTrampa,
      'data-escena': 'imagen-trampa',
    });
    img.addEventListener('error', respaldo);
    cuerpo.append(img);
  } else {
    respaldo();
  }

  carta.append(cabecera, cuerpo);
  return carta;
}

// La vida que baja (número rojo, sacudida y barra): la usan el combate de siempre y la Ráfaga Arcana.
function bajarVida(def) {
  if (!def || def.antes === def.despues) return;
  def.pc.setAttribute('data-pc', def.despues);
  def.pc.textContent = `PC ${def.despues}/${def.max}`;
  // el corazón de la carta (dibujada o en la fila de cifras) baja a la vez que la barra
  const alDia = (nodo) => {
    if (['pc', 'cuerpo'].includes(nodo?.getAttribute?.('data-cifra'))) {
      const numero = Array.from(nodo.children ?? []).find((n) => /cg-numero|escena-cifra-valor/.test(String(n.className ?? '')));
      nodo.setAttribute('data-valor', def.despues);
      if (numero) numero.textContent = String(numero.textContent).replace(/^\d+/u, String(def.despues));
    } else for (const hijo of nodo?.children ?? []) alDia(hijo);
  };
  alDia(def.c); alDia(def.visor);
  def.barra.setAttribute('aria-valuenow', def.despues);
  def.relleno.setAttribute('style', `width:${Math.max(0, Math.min(100, 100 * def.despues / def.max))}%`);
  def.c.classList.add('golpeada');
  def.delta.classList.add('ver');
}

/** El recuadro «En la mesa» de un momento de la historia; null si no hay nada que decir. */
function avisoDeMesa(doc, paso, opciones) {
  if (!paso.mesa || (opciones.sinTablero && paso.solo_mesa)) return null; // «poned las fichas»: sin tablero no hace falta decirlo
  const mesa = el(doc, 'aside', 'momento-mesa', { 'data-zona': 'momento-mesa' });
  const etiqueta = el(doc, 'strong', 'momento-mesa-titulo'); etiqueta.textContent = opciones.sinTablero ? 'Tened en cuenta' : 'En la mesa';
  const instruccion = el(doc, 'span', 'momento-mesa-texto'); instruccion.textContent = seguro(paso.mesa);
  // Quién aplica lo que dice el aviso (27/12/2026). Sin marca, lo aplican los jugadores.
  const hace = String(paso.mesa_hace ?? '').startsWith('app') ? 'app' : 'vosotros';
  const quien = el(doc, 'span', `momento-mesa-quien es-${hace}`, { 'data-quien': hace });
  quien.textContent = hace === 'vosotros' ? 'Os toca a vosotros'
    : paso.mesa_hace === 'app_y_figuras' && !opciones.sinTablero ? 'Ya lo hace la app; vosotros, solo las figuras' : 'Ya lo hace la app';
  mesa.append(etiqueta, quien, instruccion);
  return mesa;
}

export function dibujarEscena(doc, paso, opciones = {}, callbacks = {}) {
  if (!doc?.createElement || !paso || !TITULOS[paso.tipo]) throw new Error('Paso de escena no válido');
  const frases = opciones.frases || frasesActuales(), mov = paso.tipo === 'movimiento';
  // 27/12/2026: la gran bola de piedra de Kellar 3 se anima (dados, pasillo, golpes y choque).
  if (paso.tipo === 'momento' && paso.bola) {
    return dibujarBola(doc, paso, opciones, callbacks, {
      el, dado, dadoRojo,
      dibujarMini: (figura) => dibujarCartaEscena(doc, figura, 'defensor', false, opciones, {}).c.children[0]?.children?.[0] ?? null,
      retrato: (figura) => opciones.urlMiniatura?.(opciones.entradaDe?.(figura.ref)?.miniatura) ?? null,
      avisoDeMesa: () => avisoDeMesa(doc, paso, opciones),
    });
  }
  if (paso.tipo === 'momento') {
    const raiz = el(doc, 'section', 'momento-historia', {
      'data-zona': 'momento', 'data-momento': seguro(paso.momento_id), role: 'dialog',
      'aria-modal': 'true', 'aria-labelledby': 'momento-titulo', tabindex: '-1',
    });
    const imagen = el(doc, 'div', 'momento-imagen', { 'data-zona': 'momento-imagen', 'aria-hidden': 'true' });
    let url = null;
    // Si la ilustración de la escena aún no está registrada (campañas a las que les faltan imágenes), se usa la genérica de mazmorra.
    try { url = opciones.urlGrafico?.(paso.imagen || 'escena.general.mazmorra') ?? opciones.urlGrafico?.('escena.general.mazmorra'); } catch (_) {}
    if (url) {
      imagen.style.backgroundImage = `url("${String(url).replace(/["\\]/g, '\\$&')}")`;
      imagen.setAttribute('data-con-imagen', 'true');
    }
    // M10 (19/12/2026): la imagen se funde con una segunda (el tesoro de Ollar se deshace en humo). La animación va por CSS.
    let urlFinal = null;
    if (paso.imagen_final) { try { urlFinal = opciones.urlGrafico?.(paso.imagen_final) ?? null; } catch (_) {} }
    if (urlFinal) {
      const final = el(doc, 'div', 'momento-imagen-final', { 'data-zona': 'momento-imagen-final' });
      final.style.backgroundImage = `url("${String(urlFinal).replace(/["\\]/g, '\\$&')}")`;
      imagen.append(final);
    }
    const velo = el(doc, 'div', 'momento-velo');
    const contenido = el(doc, 'div', 'momento-contenido');
    const ceja = el(doc, 'p', 'momento-ceja'); ceja.textContent = 'Crónica de la aventura';
    const titulo = el(doc, 'h2', 'momento-titulo', { id: 'momento-titulo' }); titulo.textContent = seguro(paso.titulo, 'Un giro inesperado');
    const texto = el(doc, 'p', 'momento-texto'); texto.textContent = seguro(paso.texto);
    contenido.append(ceja, titulo, texto);
    const aviso = avisoDeMesa(doc, paso, opciones);
    if (aviso) contenido.append(aviso);
    // Pregunta de la historia (cargar o dejar el oro): dos botones en vez de «Continuar»; Espacio e Intro no eligen por nadie.
    if (paso.eleccion?.opciones?.length && callbacks.onElegir) {
      raiz.setAttribute('data-eleccion', seguro(paso.eleccion.para));
      const pregunta = el(doc, 'p', 'momento-pregunta'); pregunta.textContent = seguro(paso.eleccion.pregunta);
      const fila = el(doc, 'div', 'momento-opciones', { role: 'group', 'aria-label': seguro(paso.eleccion.pregunta) });
      let elegido = false;
      paso.eleccion.opciones.forEach((opcion, k) => {
        const b = el(doc, 'button', `momento-continuar momento-opcion${k ? ' secundaria' : ''}`, { type: 'button', 'data-accion': 'elegir-momento', 'data-opcion': opcion.id });
        b.textContent = opcion.etiqueta || opcion.id;
        b.addEventListener('click', () => { if (!elegido) { elegido = true; callbacks.onElegir(opcion.id); } });
        fila.append(b);
      });
      contenido.append(pregunta, fila); velo.append(contenido); raiz.append(imagen, velo);
      return raiz;
    }
    const boton = el(doc, 'button', 'momento-continuar', { type: 'button', 'data-accion': 'momento-continuar' });
    boton.textContent = opciones.etiquetaContinuar || 'Continuar';
    let pulsado = false;
    boton.addEventListener('click', () => { if (!pulsado) { pulsado = true; callbacks.onContinuar?.(); } });
    contenido.append(boton); velo.append(contenido); raiz.append(imagen, velo);
    return raiz;
  }
  // 18/12/2026: la Ráfaga Arcana tiene su propia escena (imagen, rayo y monstruos uno a uno).
  if (paso.tipo === 'rafaga') {
    return dibujarRafaga(doc, paso, opciones, callbacks, {
      el,
      dado,
      crearSvg: crearNodoSvg,
      frase: (clave, defecto, datos) => f(frases, clave, defecto, datos),
      dibujarCarta: (figura, raizRafaga) => dibujarCartaEscena(doc, figura, 'defensor', true, opciones, { tipo: 'defensa', raiz: raizRafaga, mostrarAntes: true }),
      dibujarMini: (figura) => dibujarCartaEscena(doc, figura, 'defensor', false, opciones, {}).c.children[0]?.children?.[0] ?? null,
      bajarVida,
    });
  }
  if (paso.tipo === 'tirada_movimiento') {
    const valores = Array.isArray(paso.dados) ? paso.dados.map(Number).filter(Number.isFinite) : [];
    const casillas = numero(paso.casillas, valores.reduce((s, n) => s + n, 0));
    let reduce = false; try { reduce = Boolean(doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches); } catch (_) {}
    const raiz = el(doc, 'section', 'escena escena-tirada-movimiento', {
      'data-zona': 'tirada-movimiento', 'data-escena-tipo': paso.tipo, role: 'dialog', 'aria-modal': 'true', tabindex: '0',
    });
    const panel = el(doc, 'div', 'tirada-movimiento-panel');
    const titulo = el(doc, 'h2', 'tirada-movimiento-titulo');
    titulo.textContent = f(frases, 'tirada_movimiento_titulo', '{nombre} tira los dados de movimiento', { nombre: seguro(paso.actor?.nombre, 'El héroe') });
    const zonaDados = el(doc, 'div', 'tirada-movimiento-dados', { 'aria-label': f(frases, 'tirada_movimiento_dados', 'Dados de movimiento') });
    for (const valor of valores) {
      const dadoMov = el(doc, 'span', `tirada-movimiento-dado${reduce ? '' : ' rodando'}`, { 'data-dado-movimiento': valor, 'aria-label': String(valor) });
      for (let punto = 0; punto < 9; punto++) dadoMov.append(el(doc, 'i', `punto punto-${punto + 1}`, { 'aria-hidden': 'true' }));
      zonaDados.append(dadoMov);
    }
    const total = el(doc, 'strong', 'tirada-movimiento-total', { 'data-total-movimiento': casillas, role: 'status' });
    total.textContent = casillas === 1
      ? f(frases, 'tirada_movimiento_una', '1 casilla de movimiento')
      : f(frases, 'tirada_movimiento_varias', '{casillas} casillas de movimiento', { casillas });
    const pista = el(doc, 'span', 'tirada-movimiento-pista');
    pista.textContent = f(frases, 'tirada_movimiento_saltar', 'Toca, pulsa Intro o Escape para continuar');
    panel.append(titulo, zonaDados, total, pista);
    raiz.append(panel);
    const programar = opciones.programar || ((fn, ms) => setTimeout(fn, ms));
    const cancelar = opciones.cancelar || ((id) => clearTimeout(id));
    let terminado = false;
    let temporizador = null;
    const continuar = () => {
      if (terminado) return;
      terminado = true;
      if (temporizador != null) cancelar(temporizador);
      doc.removeEventListener?.('keydown', alTeclado);
      callbacks.onContinuar?.();
    };
    const alTeclado = (ev) => { if (ev?.key === 'Enter' || ev?.key === 'Escape' || ev?.key === ' ') { // 11/12/2026: Espacio también continúa
      ev.preventDefault?.(); continuar(); } };
    // Campo misión 2 (29/11/2026): «a veces no se ve la tirada de movimiento». El mismo toque que pulsa «Mover» (o un doble toque) la
    // cerraba al instante y 1,7 s era poco para mirar los dados: el primer medio segundo no se cierra con un toque y dura 3 s (2,5 s sin animación).
    const ahora = typeof opciones.ahora === 'function' ? opciones.ahora : () => Date.now();
    const nacida = ahora();
    raiz.addEventListener('click', () => { if (ahora() - nacida >= 500) continuar(); });
    doc.addEventListener?.('keydown', alTeclado);
    temporizador = programar(continuar, opciones.tiradaMovimientoMs ?? (reduce ? 2500 : 3000));
    return raiz;
  }
  // 28/12/2026 (regla de la casa): los dados ruedan, se quedan quietos `quietosMs` para poder leerlos y solo después sale el resultado.
  const leerTiempos = () => {
    const t = { rodarMs: 900, pcMs: 600, ...(opciones.animacion || {}) };
    if (t.quietosMs == null) t.quietosMs = numero(t.rodarMs) > 0 ? QUIETOS_MS : 0;
    return t;
  };
  const tiempos = leerTiempos();
  const dados = Array.isArray(paso.dados) ? paso.dados : [];
  let reduce = false; try { reduce = Boolean(doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches); } catch (_) {}
  const cambiaPc = ['defensa', 'hechizo', 'efecto', 'resistencia', 'trampa'].includes(paso.tipo);
  const anima = !reduce && ((dados.length > 0 && numero(tiempos.rodarMs) > 0) || (cambiaPc && numero(tiempos.pcMs) > 0) || (paso.tipo === 'hechizo' && numero(tiempos.hechizoMs ?? tiempos.rodarMs) > 0));
  // con «menos movimiento» los dados no ruedan, pero el resultado también espera
  const espera = dados.length > 0 && numero(tiempos.quietosMs) > 0;
  const raiz = el(doc, 'section', `escena escena-${paso.tipo}`, {
    'data-dados-vistos': espera ? 'false' : 'true', 'data-zona': 'escena', 'data-escena-tipo': paso.tipo, 'data-escena-indice': numero(paso.indice, 1), 'data-escena-total': numero(paso.total, 1),
    'data-escena-estado': anima || espera ? 'animando' : 'quieto', 'data-modal': mov ? 'false' : 'true', role: mov ? 'region' : 'dialog', 'aria-modal': mov ? 'false' : 'true', 'aria-labelledby': 'escena-titulo',
  });
  if (['hechizo', 'resistencia', 'prueba_trampa', 'trampa'].includes(paso.tipo)) {
    raiz.setAttribute('data-animacion', paso.tipo);
  }
  if (paso.tipo === 'prueba_trampa') {
    raiz.setAttribute('data-exito', paso.exito ? 'true' : 'false');
  }
  if (paso.tipo === 'trampa') {
    raiz.setAttribute('data-tipo-trampa', resolverTipoTrampa(paso.trampa?.ref));
  }
  let tipoVuelo = null;
  if (paso.tipo === 'hechizo') {
    tipoVuelo = determinarTipoVueloHechizo(paso);
    raiz.setAttribute('data-tipo-vuelo', tipoVuelo);
  }
  if (paso.arma) raiz.setAttribute('data-arma', String(paso.arma));
  if (paso.modalidad) raiz.setAttribute('data-modalidad', String(paso.modalidad));
  if (paso.escuela) {
    const escConf = obtenerConfigEscuela(paso.escuela);
    raiz.setAttribute('data-escuela', escConf.clave);
  }
  if (paso.area) raiz.setAttribute('data-escena-area', 'true');

  const marco = el(doc, 'div', mov ? 'escena-franja' : 'escena-marco'), contenido = el(doc, 'div', 'escena-contenido');
  // C1: si la misión trae fondos propios, la animación ocurre sobre el suelo donde está pasando; si no, el fondo de siempre.
  let fondoSuelo = null; try { fondoSuelo = opciones.urlFondoEscena?.(paso) ?? null; } catch (_) {}
  let fondo = fondoSuelo; if (!fondo) { try { fondo = opciones.urlGrafico?.('fondo.escena'); } catch (_) {} }
  const velado = fondoSuelo ? 'rgba(0,0,0,.45),rgba(0,0,0,.6)' : 'rgba(0,0,0,.62),rgba(0,0,0,.62)';
  if (fondo && !mov) marco.setAttribute('style', `background-image:linear-gradient(${velado}),url("${String(fondo).replace(/"/g, '%22')}");background-size:cover;background-position:center`);
  if (fondoSuelo && !mov) marco.setAttribute('data-fondo-suelo', 'true');
  const prog = el(doc, 'div', 'escena-progreso', { 'data-escena': 'progreso' });
  prog.textContent = f(frases, 'paso', 'Paso {i} de {n}', { i: numero(paso.indice, 1), n: numero(paso.total, 1) });
  const titulo = el(doc, 'h2', 'escena-titulo', { id: 'escena-titulo', 'data-escena': 'titulo' });
  let textoTitulo;
  if (paso.tipo === 'prueba_trampa') {
    textoTitulo = paso.prueba === 'puerta' ? f(frases, 'titulo_puerta', 'ABRIR LA PUERTA') : paso.prueba === 'salto'
      ? f(frases, 'titulo_salto', 'SALTO')
      : f(frases, 'titulo_desactivar', 'DESACTIVAR TRAMPA');
  } else if (paso.tipo === 'efecto' && paso.origen === 'trampa') {
    textoTitulo = 'TRAMPA';
  } else if (paso.tipo === 'efecto' && paso.signo === 'curacion') {
    textoTitulo = f(frases, 'titulo_curacion', 'CURACIÓN');
  } else if (paso.tipo === 'interaccion' && paso.momento === 'dar') {
    textoTitulo = f(frases, 'titulo_entrega', 'ENTREGA');
  } else if (paso.tipo === 'interaccion' && paso.momento === 'usar') {
    textoTitulo = f(frases, 'titulo_usar_objeto', 'OBJETO');
  } else {
    textoTitulo = f(frases, paso.tipo, TITULOS[paso.tipo]);
  }
  titulo.textContent = textoTitulo;
  contenido.append(prog, titulo);

  let def = null;
  const visores = [];
  const enMesa = []; // 13/12/2026: en la ENTREGA, la ilustración y el objeto van en el centro (la mesa), entre las dos cartas
  if (!mov) {
    const cartas = el(doc, 'div', 'escena-cartas'), atacante = paso.atacante || (paso.tipo === 'efecto' || paso.tipo === 'trampa' ? null : {});
    const contexto = { tipo: paso.tipo, raiz };
    let cartaAtacante = null;
    if (atacante) {
      cartaAtacante = dibujarCartaEscena(doc, atacante, 'atacante', ['ataque', 'hechizo', 'objetivo', 'prueba_trampa'].includes(paso.tipo), opciones, contexto);
      cartas.append(cartaAtacante.c);
      visores.push(cartaAtacante.visor);
    }
    // Campo misión 4: hueco de imagen de la interacción (interaccion.<clave> en graficos.json); sin imagen no se pinta nada.
    if (paso.tipo === 'interaccion' && paso.clave) {
      let urlInter = null; try { urlInter = opciones.urlGrafico?.(`interaccion.${paso.clave}`); } catch (_) {}
      if (urlInter) {
        const imgInter = el(doc, 'img', 'escena-interaccion-img', { src: urlInter, alt: '', 'data-escena': 'imagen-interaccion' });
        if (paso.momento === 'dar') enMesa.push(imgInter); else cartas.append(imgInter);
      }
    }
    const figuraDef = paso.defensor || paso.objetivos?.[0];
    if (figuraDef) {
      def = dibujarCartaEscena(doc, figuraDef, 'defensor', ['defensa', 'efecto', 'resistencia', 'trampa'].includes(paso.tipo), opciones, { ...contexto, mostrarAntes: (anima || espera) && cambiaPc });
      cartas.append(def.c);
      visores.push(def.visor);
    }
    if (atacante && paso.tipo === 'interaccion' && ((figuraDef && paso.momento === 'dar') || paso.momento === 'usar')) {
      // 13/12/2026 · ENTREGA: entre las dos cartas no va «VS» sino el objeto, que cruza de una a otra
      const entrega = el(doc, 'span', 'escena-entrega', { 'data-escena': 'objeto-entregado' });
      let urlObj = null;
      try {
        const ent = paso.objeto && typeof opciones.entradaDe === 'function' ? opciones.entradaDe(paso.objeto) : null;
        const archivo = ent?.miniatura || (paso.objeto ? `miniaturas/${paso.objeto}.png` : null);
        urlObj = archivo ? opciones.urlMiniatura?.(archivo) : null;
      } catch (_) {}
      if (urlObj) entrega.append(el(doc, 'img', 'escena-entrega-img', { src: urlObj, alt: nombreObjetoEscena(paso) }));
      else entrega.append(el(doc, 'span', 'escena-entrega-icono', { 'aria-hidden': 'true' }));
      if (figuraDef) {
        const flecha = el(doc, 'span', 'escena-entrega-flecha', { 'aria-hidden': 'true' });
        flecha.textContent = '➜';
        entrega.append(flecha);
      }
      enMesa.push(entrega);
      def?.c?.setAttribute?.('data-recibe', 'true');
      raiz.setAttribute('data-momento', 'dar');
    } else if (atacante && figuraDef) {
      const vs = el(doc, 'span', 'escena-vs', { 'aria-hidden': 'true' });
      let vsUrl = null; try { vsUrl = opciones.urlGrafico?.('medallon.vs'); } catch (_) {}
      if (vsUrl) { vs.classList.add('con-imagen'); vs.append(el(doc, 'img', '', { src: vsUrl, alt: '' })); }
      else vs.textContent = 'VS';
      cartas.append(vs);

      if (paso.arma || paso.modalidad) {
        const entre = el(doc, 'div', 'escena-arma-modalidad', { 'data-escena': 'arma-modalidad' });
        const nMod = nodoModalidad(doc, paso.modalidad, opciones);
        const nArma = nodoArma(doc, paso, opciones);
        if (nMod) entre.append(nMod);
        if (nArma) entre.append(nArma);
        cartas.append(entre);
      }
    } else if (paso.tipo === 'prueba_trampa' && cartaAtacante?.c) {
      const vs = el(doc, 'span', 'escena-vs', { 'aria-hidden': 'true' });
      let vsUrl = null; try { vsUrl = opciones.urlGrafico?.('medallon.vs'); } catch (_) {}
      if (vsUrl) { vs.classList.add('con-imagen'); vs.append(el(doc, 'img', '', { src: vsUrl, alt: '' })); }
      else vs.textContent = 'VS';
      cartas.append(vs);
      const cartaTrampa = crearCartaTrampa(doc, paso, opciones);
      cartas.append(cartaTrampa);
    } else if (paso.tipo === 'trampa' && def?.c) {
      const vs = el(doc, 'span', 'escena-vs', { 'aria-hidden': 'true' });
      let vsUrl = null; try { vsUrl = opciones.urlGrafico?.('medallon.vs'); } catch (_) {}
      if (vsUrl) { vs.classList.add('con-imagen'); vs.append(el(doc, 'img', '', { src: vsUrl, alt: '' })); }
      else vs.textContent = 'VS';
      cartas.append(vs);
      const cartaTrampa = crearCartaTrampa(doc, paso, opciones);
      cartas.append(cartaTrampa);
    }

    if (paso.tipo === 'hechizo') {
      const escConfig = obtenerConfigEscuela(paso.escuela);
      const efClave = resolverEfectoHechizo(paso) || escConfig.efecto;

      if (cartaAtacante?.c) {
        const aura = el(doc, 'div', `escena-hechizo-aura escuela-${escConfig.clave}`, {
          'data-escena': 'aura',
          'data-escuela': escConfig.clave,
        });
        cartaAtacante.c.append(aura);

        const pmA = atacante?.pm_antes ?? paso.pm_antes;
        const pmD = atacante?.pm_despues ?? paso.pm_despues;
        if (pmA != null && pmD != null && pmA !== pmD) {
          const deltaPm = pmD - pmA;
          if (deltaPm < 0) {
            const pastillaPm = el(doc, 'span', 'escena-pastilla-pm', {
              'data-escena': 'pastilla-pm',
            });
            pastillaPm.textContent = `−${Math.abs(deltaPm)} PM`;
            cartaAtacante.c.append(pastillaPm);
          }
        }
      }

      const proyectil = el(doc, 'div', `escena-hechizo-proyectil vuelo-${tipoVuelo}`, {
        'data-escena': 'proyectil',
        'data-efecto': efClave,
        'data-tipo-vuelo': tipoVuelo,
      });
      const efVuelo = crearNodoEfecto(doc, efClave, opciones);
      efVuelo.classList.add('efecto-hechizo-vuelo');
      proyectil.append(efVuelo);
      cartas.append(proyectil);

      const targetCarta = def?.c || cartaAtacante?.c;
      if (targetCarta) {
        const impacto = el(doc, 'div', `escena-hechizo-impacto escuela-${escConfig.clave}`, {
          'data-escena': 'impacto',
          'data-escuela': escConfig.clave,
        });
        const efImpacto = crearNodoEfecto(doc, 'impacto', opciones);
        efImpacto.classList.add('efecto-hechizo-impacto');
        impacto.append(efImpacto);
        targetCarta.append(impacto);
      }

      if (def?.c) {
        def.c.setAttribute('data-objetivo-hechizo', 'true');
        def.c.setAttribute('data-escuela', escConfig.clave);
        def.c.classList.add('objetivo-hechizo');
        const efEsquina = el(doc, 'div', 'objetivo-efecto-esquina', {
          'data-escena': 'objetivo-efecto-esquina',
        });
        const nodoEf = crearNodoEfecto(doc, efClave, opciones);
        nodoEf.classList.add('efecto-72px');
        efEsquina.append(nodoEf);
        def.c.append(efEsquina);

        if (!paso.con_resistencia) {
          const pcAntes = numero(figuraDef?.pc_antes, 0);
          const pcDespues = numero(figuraDef?.pc_despues, pcAntes);
          const diff = pcDespues - pcAntes;
          const esCura = tipoVuelo === 'sube' || diff > 0 || paso.escuela === 'curacion' || paso.efecto === 'curacion';
          if (esCura) {
            const cant = paso.cantidad != null ? numero(paso.cantidad) : paso.cura != null ? numero(paso.cura) : (diff > 0 ? diff : 0);
            if (cant > 0) {
              const numFlot = el(doc, 'div', 'escena-numero-flotante flotante-curacion', {
                'data-escena': 'numero-flotante',
                'data-signo': 'curacion',
              });
              numFlot.textContent = `+${cant}`;
              def.c.append(numFlot);
            }
          } else {
            const dano = paso.dano != null ? numero(paso.dano) : (pcAntes - pcDespues > 0 ? pcAntes - pcDespues : 0);
            if (dano > 0) {
              const numFlot = el(doc, 'div', 'escena-numero-flotante flotante-dano', {
                'data-escena': 'numero-flotante',
                'data-signo': 'dano',
              });
              numFlot.textContent = `−${dano}`;
              def.c.append(numFlot);
            }
          }
        }
      }
    }

    if (paso.tipo === 'resistencia' && def?.c && numero(paso.dano) > 0) {
      const numFlot = el(doc, 'div', 'escena-numero-flotante flotante-dano', {
        'data-escena': 'numero-flotante',
        'data-signo': 'dano',
      });
      numFlot.textContent = `−${paso.dano}`;
      def.c.append(numFlot);
    }

    if (paso.tipo === 'trampa' && def?.c && numero(paso.dano) > 0) {
      const numFlot = el(doc, 'div', 'escena-numero-flotante flotante-dano', {
        'data-escena': 'numero-flotante',
        'data-signo': 'dano',
      });
      numFlot.textContent = `−${paso.dano}`;
      def.c.append(numFlot);
    }

    contenido.append(cartas);
  }

  const conDadoDeCura = paso.tipo === 'efecto' && paso.signo === 'curacion' && paso.dados?.length > 0;
  // R19: la Guarda y el Vínculo explican en la mesa qué ha pasado; como la cura con dado, la mesa va al lado de la carta.
  const conTextoAlLado = conDadoDeCura || (paso.tipo === 'efecto' && Boolean(paso.causa));
  const mesa = el(doc, 'div', conTextoAlLado ? 'escena-mesa mesa-cura' : 'escena-mesa', { 'data-escena': 'mesa' });
  for (const nodo of enMesa) mesa.append(nodo);

  // 1. Banner de arma
  if (paso.tipo === 'ataque' || paso.tipo === 'defensa' || paso.arma || paso.modalidad) {
    const banner = crearBannerArma(doc, paso, opciones);
    if (banner) mesa.append(banner);
  }

  // 2. Trayectoria
  if (paso.tipo === 'ataque' || paso.tipo === 'defensa') {
    const trayectoria = crearTrayectoria(doc, paso, opciones);
    if (trayectoria) mesa.append(trayectoria);
  }

  // 3. Hechizo panel (en fase de hechizo)
  if (paso.tipo === 'hechizo') {
    mesa.append(crearPanelHechizo(doc, paso, opciones));
  }

  // 27/12/2026: sin tablero la escena del ataque se cierra sola; sus dados siguen a la vista en la defensa, también los que fallaron
  if (paso.tipo === 'defensa' && opciones.sinTablero && paso.dados_ataque?.length > 0) {
    const previo = el(doc, 'div', 'escena-ataque-previo', { 'data-escena': 'ataque-previo' });
    const n = paso.dados_ataque.length;
    const texto = el(doc, 'span', 'ataque-previo-texto');
    texto.textContent = f(frases, 'ataque_previo', 'Ataque de {nombre}: {dados}, {golpes}', {
      nombre: seguro(paso.atacante?.nombre, 'quien ataca'),
      dados: n === 1 ? '1 dado' : `${n} dados`,
      golpes: numero(paso.golpes) === 1 ? '1 golpe' : `${numero(paso.golpes)} golpes`,
    });
    const fila = el(doc, 'span', 'ataque-previo-dados');
    for (const x of paso.dados_ataque) {
      const nodo = dado(doc, x, opciones);
      nodo.removeAttribute('data-dado'); // no son los dados que se están tirando ahora
      nodo.classList.add('dado-previo');
      if (x?.resultado !== 'calavera') nodo.classList.add('dado-previo-falla');
      fila.append(nodo);
    }
    previo.append(texto, fila);
    mesa.append(previo);
  }

  // 4. Tiradas y dados (en ataque o defensa)
  if (paso.tipo === 'ataque' || paso.tipo === 'defensa') {
    const n = numero(paso.dados_n, dados.length);
    const tira = el(doc, 'div', 'escena-tiradas', { 'data-escena': 'tiradas' });
    if (paso.origen_dados === 'mesa') {
      tira.textContent = f(frases, 'tirada_mesa', 'Tirada hecha en la mesa');
    } else {
      const clave = n === 0 ? `no_tira_${paso.tipo}` : n === 1 ? `tira_${paso.tipo}_uno` : `tira_${paso.tipo}`;
      const defecto = n === 0 ? `No tira dados de ${paso.tipo}` : n === 1 ? `Tira 1 dado de ${paso.tipo}` : `Tira {n} dados de ${paso.tipo}`;
      tira.textContent = f(frases, clave, defecto, { n });
    }
    mesa.append(tira);
  }

  if (paso.tipo === 'resistencia') {
    const n = numero(paso.dados_n, dados.length);
    const tira = el(doc, 'div', 'escena-tiradas', { 'data-escena': 'tiradas' });
    if (paso.origen_dados === 'mesa') {
      tira.textContent = f(frases, 'tirada_mesa', 'Tirada hecha en la mesa');
    } else {
      const clave = n === 0 ? 'no_tira_resistencia' : n === 1 ? 'tira_resistencia_uno' : 'tira_resistencia';
      const defecto = n === 0 ? 'No tira dados de resistencia' : n === 1 ? 'Tira 1 dado de resistencia' : 'Tira {n} dados de resistencia';
      tira.textContent = f(frases, clave, defecto, { n });
    }
    mesa.append(tira);

    const zonaDados = el(doc, 'div', 'escena-dados escena-dados-resistencia', { 'data-escena': 'dados-resistencia' });
    const exitosValores = Array.isArray(paso.exitos_valores) ? paso.exitos_valores : [5, 6];
    for (const dInfo of dados) {
      const val = typeof dInfo === 'number' ? dInfo : numero(dInfo?.resultado ?? dInfo?.valor, 1);
      const esExito = exitosValores.includes(val);
      const nodoDado = dadoRojo(doc, val, esExito, opciones);
      if (anima && numero(tiempos.rodarMs) > 0) nodoDado.classList.add('rodando');
      zonaDados.append(nodoDado);
    }
    mesa.append(zonaDados);
  }

  if (paso.tipo === 'prueba_trampa') {
    const regla = el(doc, 'div', 'escena-regla', { 'data-escena': 'regla' });
    if (paso.prueba === 'puerta') {
      regla.textContent = reglaDePuerta({ nombre: seguro(paso.atacante?.nombre, 'El héroe'), dados: numero(paso.dados_n, dados.length), cifra: paso.cifra, valor: numero(paso.valor) }, frases);
    } else if (paso.prueba === 'salto') {
      regla.textContent = f(frases, 'regla_salto', 'Salto o esquive: 1 dado de 6 caras por trampa, 3 por dos seguidas, 7 por tres…; hay que sacar 3 o más en todos.');
    } else if (paso.con === 'intuicion') {
      regla.textContent = f(frases, 'regla_desactivar_intuicion', 'Por intuición (sin herramientas): 1 dado de 6 caras por trampa (3 por dos seguidas…); solo falla si sale un 1.');
    } else {
      regla.textContent = f(frases, 'regla_desactivar_herramientas', 'Con herramientas: 1 dado de 6 caras por trampa (3 por dos seguidas…); hay que sacar 3 o más en todos.');
    }
    mesa.append(regla);

    const tira = el(doc, 'div', 'escena-tiradas', { 'data-escena': 'tiradas' });
    if (paso.origen_dados === 'mesa') {
      tira.textContent = f(frases, 'tirada_mesa', 'Tirada hecha en la mesa');
    } else {
      const nDados = numero(paso.dados_n, dados.length);
      if (paso.prueba === 'puerta') tira.textContent = nDados > 1 ? f(frases, 'tira_puerta', 'Tira {n} dados rojos', { n: nDados }) : f(frases, 'tira_puerta_uno', 'Tira 1 dado rojo');
      else tira.textContent = nDados > 1
        ? f(frases, 'tira_prueba_trampa', 'Tira {n} dados de 6 caras', { n: nDados })
        : f(frases, 'tira_prueba_trampa_uno', 'Tira 1 dado de 6 caras');
    }
    mesa.append(tira);

    const zonaDados = el(doc, 'div', 'escena-dados', { 'data-escena': 'dados' });
    const exitosValores = Array.isArray(paso.exitos_valores)
      ? paso.exitos_valores
      : [1, 2, 3, 4, 5, 6].filter((valor) => valor >= numero(paso.pasa_con, 3));
    for (const dInfo of dados) {
      const valor = typeof dInfo === 'number' ? dInfo : numero(dInfo?.resultado ?? dInfo?.valor, 1);
      const esExito = exitosValores.includes(valor);
      const dNodo = dadoRojo(doc, valor, esExito, opciones);
      const esFalla = !esExito;
      dNodo.setAttribute('data-falla', esFalla ? 'true' : 'false');
      if (anima && numero(tiempos.rodarMs) > 0) dNodo.classList.add('rodando');
      zonaDados.append(dNodo);
    }
    mesa.append(zonaDados);

    const veredicto = el(doc, 'div', `escena-veredicto ${paso.exito ? 'veredicto-exito' : 'veredicto-fallo'}`, {
      'data-escena': 'veredicto',
      'data-exito': paso.exito ? 'true' : 'false',
    });
    let textoVeredicto = '';
    if (paso.prueba === 'puerta') {
      textoVeredicto = veredictoDePuerta(paso, frases);
    } else if (paso.prueba === 'salto') {
      textoVeredicto = paso.exito
        ? f(frases, 'veredicto_salto_exito', '¡Saltas la trampa y aterrizas en {destino}!', { destino: seguro(paso.destino, 'el destino') })
        : f(frases, 'veredicto_salto_fallo', '¡Fallas! Pierdes 1 punto de vida y te quedas delante de la trampa.');
    } else {
      textoVeredicto = paso.exito
        ? f(frases, 'veredicto_desactivar_exito', '¡Trampa desactivada!')
        : f(frases, 'veredicto_desactivar_fallo', 'No lo consigues, pero la trampa no se dispara. Puedes volver a intentarlo con otra acción.');
    }
    veredicto.textContent = textoVeredicto;
    mesa.append(veredicto);
    // 13/12/2026: ilustración del resultado (trampa.resultado_<salto|desactivar>_<exito|fallo> en graficos.json);
    // si no existe esa imagen, no se pinta nada.
    const claveRes = `trampa.resultado_${['salto', 'puerta'].includes(paso.prueba) ? paso.prueba : 'desactivar'}_${paso.exito ? 'exito' : 'fallo'}`;
    let urlRes = null; try { urlRes = opciones.urlGrafico?.(claveRes); } catch (_) {}
    if (urlRes) mesa.append(el(doc, 'img', 'escena-resultado-img', { src: urlRes, alt: '', 'data-escena': 'imagen-resultado' }));
  }

  if (paso.tipo === 'trampa') {
    const n = numero(paso.dados_n, dados.length);
    const tira = el(doc, 'div', 'escena-tiradas', { 'data-escena': 'tiradas' });
    if (paso.origen_dados === 'mesa') {
      tira.textContent = f(frases, 'tirada_mesa', 'Tirada hecha en la mesa');
      mesa.append(tira);
    } else if (n === 0) {
      tira.textContent = f(frases, 'trampa_dano_fijo', 'Daño fijo: {n} PC', { n: numero(paso.dano) });
      mesa.append(tira);
    } else {
      const clave = n === 1 ? 'tira_trampa_uno' : 'tira_trampa';
      const defecto = n === 1 ? 'Tira 1 dado de combate' : 'Tira {n} dados de combate';
      tira.textContent = paso.derrumbe
        ? f(frases, 'tira_derrumbe', 'Tira 1 dado rojo: con 4 o más te dan los cascotes (con el Yelmo puesto, solo con 6)')
        : f(frases, clave, defecto, { n });
      mesa.append(tira);
    }

    if (n > 0) {
      const zonaDados = el(doc, 'div', 'escena-dados', { 'data-escena': 'dados' });
      for (const dInfo of dados) {
        const dNodo = paso.derrumbe ? dadoRojo(doc, numero(dInfo?.resultado, 1), paso.esquivada === true, opciones) : dado(doc, dInfo, opciones);
        if (anima && numero(tiempos.rodarMs) > 0) dNodo.classList.add('rodando');
        zonaDados.append(dNodo);
      }
      mesa.append(zonaDados);
    }
  }

  if (paso.tipo !== 'hechizo' && paso.tipo !== 'resistencia' && paso.tipo !== 'prueba_trampa' && paso.tipo !== 'trampa') {
    const zonaDados = el(doc, 'div', 'escena-dados', { 'data-escena': 'dados' });
    // 25/12/2026: la cura de una poción sale de un dado rojo, no de los de combate
    const nodosDados = dados.map((x) => (paso.tipo === 'efecto' ? dadoRojo(doc, numero(x?.resultado, 1), true, opciones) : dado(doc, x, opciones)));
    for (const n of nodosDados) {
      if (anima && numero(tiempos.rodarMs) > 0) n.classList.add('rodando');
      zonaDados.append(n);
    }
    mesa.append(zonaDados);
  }

  if (paso.tipo === 'defensa') {
    mesa.append(crearEmparejado(doc, paso, opciones));
  } else if (paso.tipo === 'ataque' && numero(paso.golpes) > 0) {
    mesa.append(crearNodoEfecto(doc, 'impacto', opciones));
  } else if (paso.tipo === 'hechizo' && !paso.escuela) {
    const efHechizo = resolverEfectoHechizo(paso);
    if (efHechizo) mesa.append(crearNodoEfecto(doc, efHechizo, opciones));
  }

  const res = el(doc, 'div', 'escena-resultado', { 'data-escena': 'resultado', role: 'status' });
  res.textContent = textoDelPaso(paso, frases);
  mesa.append(res);
  const aviso = el(doc, 'div', 'escena-aviso', { 'data-escena': 'aviso' });
  if (paso.muere) aviso.textContent = f(frases, 'aviso_derrotado', '{nombre} es derrotado', { nombre: seguro(paso.defensor?.nombre, 'La figura') });
  else if (paso.a_cero) aviso.textContent = f(frases, 'aviso_cae_0', '{nombre} cae a 0 PC', { nombre: seguro(paso.defensor?.nombre, 'El héroe') });
  mesa.append(aviso);
  contenido.append(mesa);
  marco.append(contenido);

  const pie = el(doc, 'div', 'escena-pie');
  const boton = el(doc, 'button', 'escena-continuar', { type: 'button', 'data-accion': 'continuar-escena' });
  boton.textContent = opciones.etiquetaContinuar || f(frases, 'continuar', 'Continuar'); // A8p: «Siguiente turno» en la última escena del turno de Zargon
  boton.disabled = anima || espera;
  if (boton.disabled) boton.setAttribute('disabled', '');
  let pulsado = false;
  boton.addEventListener('click', () => {
    if (boton.disabled || pulsado) return;
    pulsado = true;
    callbacks.onContinuar?.();
  });
  pie.append(boton);
  marco.append(pie);
  raiz.append(marco, ...visores);

  const terminar = () => {
    bajarVida(def);
    raiz.setAttribute('data-escena-estado', 'quieto');
    boton.disabled = false;
    boton.removeAttribute('disabled');
  };
  // El aviso comparte el reloj inyectable con la tirada para que ambas fases sean una sola secuencia.
  const programarDados = opciones.programar || ((fn, ms) => setTimeout(fn, ms));
  const iniciarDados = () => { if (anima || espera) {
    Object.assign(tiempos, leerTiempos()); // «Solo pantalla»: la velocidad pudo cambiar durante el aviso
    const nodosDados = mesa.querySelectorAll ? Array.from(mesa.querySelectorAll('.escena-dado')).filter((n) => !n.classList.contains('dado-previo')) : [];
    programarDados(() => {
      for (const n of nodosDados) {
        n.classList.remove('rodando');
        n.classList.add('cae');
      }
      const resultado = () => {
        raiz.setAttribute('data-dados-vistos', 'true');
        const ms = cambiaPc && (!reduce || espera) ? Math.max(0, numero(tiempos.pcMs)) : 0;
        ms ? programarDados(terminar, ms) : terminar();
      };
      espera ? programarDados(resultado, Math.max(0, numero(tiempos.quietosMs))) : resultado();
    }, reduce ? 0 : Math.max(0, numero(tiempos.rodarMs)));
  } else {
    terminar();
  } };
  const tiro = paso.tipo === 'ataque' && paso.tiro_dificil ? crearTiroDificil(doc, paso, opciones, {
    el, dado, crearSvg: crearNodoSvg,
    frase: (clave, defecto) => f(frases, clave, defecto),
  }, () => {
    if (tiro?.remove) tiro.remove();
    else if (tiro?.parentNode) tiro.parentNode.replaceChildren(...tiro.parentNode.children.filter((n) => n !== tiro));
    iniciarDados();
  }) : null;
  if (tiro) {
    boton.disabled = true; boton.setAttribute('disabled', ''); raiz.append(tiro);
  } else iniciarDados();
  return raiz;
}

export const PASOS_EJEMPLO = Object.freeze({
  ataque_contacto: Object.freeze({
    id: 'ej_atq_contacto',
    tipo: 'ataque',
    indice: 1,
    total: 3,
    arma: 'espada_corta',
    nombre_arma: 'Espada corta',
    modalidad: 'contacto',
    dados_n: 2,
    dados: [{ dado: 'combate', resultado: 'calavera' }, { dado: 'combate', resultado: 'calavera' }],
    golpes: 2,
    atacante: { id: 'm1', nombre: 'Orco', bando: 'monstruo', ref: 'orco', pc_antes: 4, pc_despues: 4, pc_max: 4, ataque_dados: 2, defensa_dados: 2 },
    defensor: { id: 'h1', nombre: 'Brynn', bando: 'heroe', ref: 'brynn', pc_antes: 8, pc_despues: 8, pc_max: 9, ataque_dados: 3, defensa_dados: 2 },
  }),
  ataque_distancia: Object.freeze({
    id: 'ej_atq_distancia',
    tipo: 'ataque',
    indice: 1,
    total: 3,
    arma: 'ballesta',
    nombre_arma: 'Ballesta',
    modalidad: 'distancia',
    dados_n: 3,
    dados: [{ dado: 'combate', resultado: 'calavera' }, { dado: 'combate', resultado: 'escudo_blanco' }],
    golpes: 1,
    atacante: { id: 'h1', nombre: 'Brynn', bando: 'heroe', ref: 'brynn', pc_antes: 8, pc_despues: 8, pc_max: 9, ataque_dados: 3, defensa_dados: 2 },
    defensor: { id: 'm1', nombre: 'Orco', bando: 'monstruo', ref: 'orco', pc_antes: 4, pc_despues: 4, pc_max: 4, ataque_dados: 2, defensa_dados: 2 },
  }),
  ataque_rapido: Object.freeze({
    id: 'ej_atq_rapido',
    tipo: 'ataque',
    indice: 1,
    total: 3,
    arma: 'daga',
    nombre_arma: 'Daga rápida',
    modalidad: 'rapido',
    rapido: true,
    dados_n: 2,
    dados: [{ dado: 'combate', resultado: 'calavera' }, { dado: 'combate', resultado: 'calavera' }],
    golpes: 2,
    atacante: { id: 'h1', nombre: 'Brynn', bando: 'heroe', ref: 'brynn', pc_antes: 8, pc_despues: 8, pc_max: 9 },
    defensor: { id: 'm1', nombre: 'Goblin', bando: 'monstruo', ref: 'goblin', pc_antes: 2, pc_despues: 0, pc_max: 2 },
  }),
  defensa_normal: Object.freeze({
    id: 'ej_def_normal',
    tipo: 'defensa',
    indice: 2,
    total: 3,
    arma: 'espada_corta',
    nombre_arma: 'Espada corta',
    modalidad: 'contacto',
    dados_n: 2,
    dados: [{ dado: 'combate', resultado: 'escudo_blanco' }, { dado: 'combate', resultado: 'calavera' }],
    golpes: 2,
    escudos: 1,
    escudos_tipo: 'blanco',
    dano: 1,
    atacante: { id: 'm1', nombre: 'Orco', bando: 'monstruo', ref: 'orco', pc_antes: 4, pc_despues: 4, pc_max: 4 },
    defensor: { id: 'h1', nombre: 'Brynn', bando: 'heroe', ref: 'brynn', pc_antes: 8, pc_despues: 7, pc_max: 9 },
  }),
  defensa_cero_escudos: Object.freeze({
    id: 'ej_def_cero_escudos',
    tipo: 'defensa',
    indice: 2,
    total: 3,
    arma: 'hacha',
    nombre_arma: 'Hacha de guerra',
    modalidad: 'contacto',
    dados_n: 2,
    dados: [{ dado: 'combate', resultado: 'calavera' }, { dado: 'combate', resultado: 'escudo_negro' }],
    golpes: 2,
    escudos: 0,
    escudos_tipo: 'blanco',
    dano: 2,
    atacante: { id: 'm1', nombre: 'Orco', bando: 'monstruo', ref: 'orco', pc_antes: 4, pc_despues: 4, pc_max: 4 },
    defensor: { id: 'h1', nombre: 'Brynn', bando: 'heroe', ref: 'brynn', pc_antes: 8, pc_despues: 6, pc_max: 9 },
  }),
  defensa_mas_escudos: Object.freeze({
    id: 'ej_def_mas_escudos',
    tipo: 'defensa',
    indice: 2,
    total: 3,
    arma: 'daga',
    nombre_arma: 'Daga',
    modalidad: 'rapido',
    rapido: true,
    dados_n: 3,
    dados: [{ dado: 'combate', resultado: 'escudo_blanco' }, { dado: 'combate', resultado: 'escudo_blanco' }, { dado: 'combate', resultado: 'escudo_blanco' }],
    golpes: 1,
    escudos: 3,
    escudos_tipo: 'blanco',
    dano: 0,
    atacante: { id: 'm1', nombre: 'Goblin', bando: 'monstruo', ref: 'goblin', pc_antes: 2, pc_despues: 2, pc_max: 2 },
    defensor: { id: 'h1', nombre: 'Brynn', bando: 'heroe', ref: 'brynn', pc_antes: 8, pc_despues: 8, pc_max: 9 },
  }),
  hechizo_fuego: Object.freeze({
    id: 'ej_hechizo_fuego',
    tipo: 'hechizo',
    indice: 1,
    total: 2,
    hechizo: 'bola_de_fuego',
    nombre_hechizo: 'Bola de fuego',
    escuela: 'fuego',
    area: false,
    coste: 2,
    texto: 'Una bola de fuego que calcina al objetivo infligiendo daño flamígero.',
    dados: [],
    atacante: { id: 'h2', nombre: 'Mago', bando: 'heroe', ref: 'mago', pc_antes: 4, pc_despues: 4, pc_max: 4, pm_antes: 6, pm_despues: 4, pm_max: 6 },
    defensor: { id: 'm1', nombre: 'Gárgola', bando: 'monstruo', ref: 'gargola', pc_antes: 4, pc_despues: 2, pc_max: 4 },
  }),
  hechizo_hielo: Object.freeze({
    id: 'ej_hechizo_hielo',
    tipo: 'hechizo',
    indice: 1,
    total: 2,
    hechizo: 'congelacion',
    nombre_hechizo: 'Congelación',
    escuela: 'hielo',
    area: false,
    coste: 1,
    texto: 'Una ráfaga de escarcha que paraliza y hiere al oponente.',
    dados: [],
    atacante: { id: 'h2', nombre: 'Mago', bando: 'heroe', ref: 'mago', pc_antes: 4, pc_despues: 4, pc_max: 4 },
    defensor: { id: 'm1', nombre: 'Orco', bando: 'monstruo', ref: 'orco', pc_antes: 3, pc_despues: 1, pc_max: 3 },
  }),
  hechizo_rayo: Object.freeze({
    id: 'ej_hechizo_rayo',
    tipo: 'hechizo',
    indice: 1,
    total: 2,
    hechizo: 'relampago',
    nombre_hechizo: 'Relámpago',
    escuela: 'rayo',
    area: false,
    coste: 2,
    texto: 'Un rayo zigzagueante desciende del techo e impacta con furia eléctrica.',
    dados: [],
    atacante: { id: 'h2', nombre: 'Mago', bando: 'heroe', ref: 'mago', pc_antes: 4, pc_despues: 4, pc_max: 4 },
    defensor: { id: 'm1', nombre: 'Guerrero del Caos', bando: 'monstruo', ref: 'guerrero_caos', pc_antes: 3, pc_despues: 1, pc_max: 3 },
  }),
  hechizo_curacion: Object.freeze({
    id: 'ej_hechizo_curacion',
    tipo: 'hechizo',
    indice: 1,
    total: 2,
    hechizo: 'curacion',
    nombre_hechizo: 'Curación',
    escuela: 'curacion',
    area: false,
    coste: 1,
    texto: 'Luz sagrada que devuelve la energía y recupera los puntos de cuerpo perdidos.',
    dados: [],
    atacante: { id: 'h2', nombre: 'Mago', bando: 'heroe', ref: 'mago', pc_antes: 4, pc_despues: 4, pc_max: 4 },
    defensor: { id: 'h1', nombre: 'Brynn', bando: 'heroe', ref: 'brynn', pc_antes: 3, pc_despues: 7, pc_max: 9 },
  }),
  hechizo_sueno: Object.freeze({
    id: 'ej_hechizo_sueno',
    tipo: 'hechizo',
    indice: 1,
    total: 2,
    hechizo: 'sueno',
    nombre_hechizo: 'Sueño',
    escuela: 'sueno',
    area: false,
    coste: 1,
    texto: 'Seduce el espíritu de la criatura para que caiga rendida en un letargo profundo.',
    dados: [],
    atacante: { id: 'h2', nombre: 'Mago', bando: 'heroe', ref: 'mago', pc_antes: 4, pc_despues: 4, pc_max: 4 },
    defensor: { id: 'm1', nombre: 'Guerrero del Caos', bando: 'monstruo', ref: 'guerrero_caos', pc_antes: 3, pc_despues: 3, pc_max: 3 },
  }),
  hechizo_area: Object.freeze({
    id: 'ej_hechizo_area',
    tipo: 'hechizo',
    indice: 1,
    total: 2,
    hechizo: 'tempestad',
    nombre_hechizo: 'Tempestad',
    escuela: 'aire',
    area: true,
    coste: 3,
    texto: 'Un torbellino desatado barre la habitación afectando a todas las figuras.',
    dados: [],
    atacante: { id: 'h2', nombre: 'Mago', bando: 'heroe', ref: 'mago', pc_antes: 4, pc_despues: 4, pc_max: 4, pm_antes: 5, pm_despues: 2, pm_max: 6 },
    defensor: { id: 'm1', nombre: 'Orco', bando: 'monstruo', ref: 'orco', pc_antes: 3, pc_despues: 1, pc_max: 3 },
    objetivos: [
      { id: 'm1', nombre: 'Orco', bando: 'monstruo', ref: 'orco', pc_antes: 3, pc_despues: 1, pc_max: 3 },
      { id: 'm2', nombre: 'Goblin', bando: 'monstruo', ref: 'goblin', pc_antes: 2, pc_despues: 0, pc_max: 2 },
    ],
  }),
  hechizo_con_resistencia: Object.freeze({
    id: 'ej_hechizo_con_resistencia',
    tipo: 'hechizo',
    indice: 1,
    total: 2,
    hechizo: 'bola_de_fuego',
    nombre_hechizo: 'Bola de fuego',
    escuela: 'fuego',
    efecto: 'llama',
    area: false,
    coste: 2,
    con_resistencia: true,
    texto: 'Una bola de fuego que calcina al objetivo. El objetivo tira 2 dados rojos para resistir.',
    dados: [],
    atacante: { id: 'h2', nombre: 'Mago', bando: 'heroe', ref: 'mago', pc_antes: 4, pc_despues: 4, pc_max: 4, pm_antes: 6, pm_despues: 4, pm_max: 6 },
    defensor: { id: 'm1', nombre: 'Orco', bando: 'monstruo', ref: 'orco', pc_antes: 3, pc_despues: 3, pc_max: 3 },
  }),
  resistencia_bola_de_fuego: Object.freeze({
    id: 'ej_resistencia_bola_de_fuego',
    tipo: 'resistencia',
    indice: 2,
    total: 2,
    hechizo: 'bola_de_fuego',
    nombre_hechizo: 'Bola de fuego',
    escuela: 'fuego',
    efecto: 'llama',
    dados_n: 2,
    dados: [{ dado: 'movimiento', resultado: 5 }, { dado: 'movimiento', resultado: 2 }],
    exitos_valores: [5, 6],
    exitos: 1,
    resultado: 'reduce_1_por_exito',
    dano_base: 2,
    dano: 1,
    origen_dados: 'app',
    muere: false,
    atacante: { id: 'h2', nombre: 'Mago', bando: 'heroe', ref: 'mago', pc_antes: 4, pc_despues: 4, pc_max: 4 },
    defensor: { id: 'm1', nombre: 'Orco', bando: 'monstruo', ref: 'orco', pc_antes: 3, pc_despues: 2, pc_max: 3 },
  }),
  salto_exito: Object.freeze({
    id: 'ej_salto_exito',
    tipo: 'prueba_trampa',
    prueba: 'salto',
    indice: 1,
    total: 1,
    atacante: { id: 'h1', nombre: 'Brynn', bando: 'heroe', ref: 'brynn', pc_antes: 8, pc_despues: 8, pc_max: 9 },
    defensor: null,
    trampa: { id: 't1', ref: 'trampa_foso', nombre: 'Foso', pos: 'M11' },
    con: null,
    dados_n: 1,
    dados: [{ dado: 'movimiento', resultado: 3 }],
    pasa_con: 3,
    exitos_valores: [3, 4, 5, 6],
    exito: true,
    destino: 'M12',
    gastadas: 2,
    origen_dados: 'app',
  }),
  salto_fallo_foso: Object.freeze({
    id: 'ej_salto_fallo_foso',
    tipo: 'prueba_trampa',
    prueba: 'salto',
    indice: 1,
    total: 2,
    atacante: { id: 'h1', nombre: 'Brynn', bando: 'heroe', ref: 'brynn', pc_antes: 8, pc_despues: 8, pc_max: 9 },
    defensor: null,
    trampa: { id: 't1', ref: 'trampa_foso', nombre: 'Foso', pos: 'M11' },
    con: null,
    dados_n: 1,
    dados: [{ dado: 'movimiento', resultado: 2 }],
    pasa_con: 3,
    exitos_valores: [3, 4, 5, 6],
    exito: false,
    destino: 'M12',
    gastadas: 2,
    origen_dados: 'app',
  }),
  desactivar_exito: Object.freeze({
    id: 'ej_desactivar_exito',
    tipo: 'prueba_trampa',
    prueba: 'desactivacion',
    indice: 1,
    total: 1,
    atacante: { id: 'h1', nombre: 'Brynn', bando: 'heroe', ref: 'brynn', pc_antes: 8, pc_despues: 8, pc_max: 9 },
    defensor: null,
    trampa: { id: 't1', ref: 'trampa_foso', nombre: 'Foso', pos: 'M11' },
    con: 'herramientas',
    dados_n: 1,
    dados: [{ dado: 'movimiento', resultado: 3 }],
    pasa_con: 3,
    exitos_valores: [3, 4, 5, 6],
    exito: true,
    destino: null,
    gastadas: null,
    origen_dados: 'app',
  }),
  desactivar_fallo_lanza: Object.freeze({
    id: 'ej_desactivar_fallo_lanza',
    tipo: 'prueba_trampa',
    prueba: 'desactivacion',
    indice: 1,
    total: 2,
    atacante: { id: 'h1', nombre: 'Brynn', bando: 'heroe', ref: 'brynn', pc_antes: 8, pc_despues: 8, pc_max: 9 },
    defensor: null,
    trampa: { id: 't1', ref: 'trampa_lanza', nombre: 'Trampa de lanza', pos: 'M11' },
    con: 'herramientas',
    dados_n: 1,
    dados: [{ dado: 'movimiento', resultado: 2 }],
    pasa_con: 3,
    exitos_valores: [3, 4, 5, 6],
    exito: false,
    destino: null,
    gastadas: null,
    origen_dados: 'app',
  }),
  trampa_lanza_dano: Object.freeze({
    id: 'ej_trampa_lanza_dano',
    tipo: 'trampa',
    indice: 1,
    total: 1,
    atacante: null,
    defensor: { id: 'h1', nombre: 'Brynn', bando: 'heroe', ref: 'brynn', pc_antes: 8, pc_despues: 7, pc_max: 9 },
    trampa: { id: 't1', ref: 'trampa_lanza', nombre: 'Trampa de lanza', pos: 'M11' },
    causa: 'entrada',
    dados_n: 1,
    dados: [{ dado: 'combate', resultado: 'calavera' }],
    golpes: 1,
    esquivada: false,
    dano: 1,
    cae_en_foso: false,
    desaparece: true,
    detiene: 'trampa',
    termina_turno: true,
    muere: false,
    a_cero: false,
    origen_dados: 'app',
  }),
  trampa_foso_fijo: Object.freeze({
    id: 'ej_trampa_foso_fijo',
    tipo: 'trampa',
    indice: 1,
    total: 1,
    atacante: null,
    defensor: { id: 'h1', nombre: 'Brynn', bando: 'heroe', ref: 'brynn', pc_antes: 8, pc_despues: 7, pc_max: 9 },
    trampa: { id: 't1', ref: 'trampa_foso', nombre: 'Foso', pos: 'M11' },
    causa: 'entrada',
    dados_n: 0,
    dados: [],
    golpes: 0,
    esquivada: false,
    dano: 1,
    cae_en_foso: true,
    desaparece: false,
    detiene: 'foso',
    termina_turno: true,
    muere: false,
    a_cero: false,
    origen_dados: 'app',
  }),
  trampa_bloque: Object.freeze({
    id: 'ej_trampa_bloque',
    tipo: 'trampa',
    indice: 1,
    total: 1,
    atacante: null,
    defensor: { id: 'h1', nombre: 'Brynn', bando: 'heroe', ref: 'brynn', pc_antes: 8, pc_despues: 6, pc_max: 9 },
    trampa: { id: 't1', ref: 'trampa_bloque_movedizo', nombre: 'Bloque de piedra', pos: 'M11' },
    causa: 'entrada',
    dados_n: 3,
    dados: [
      { dado: 'combate', resultado: 'calavera' },
      { dado: 'combate', resultado: 'calavera' },
      { dado: 'combate', resultado: 'escudo_blanco' },
    ],
    golpes: 2,
    esquivada: false,
    dano: 2,
    cae_en_foso: false,
    desaparece: false,
    detiene: 'bloque_movedizo',
    termina_turno: true,
    muere: false,
    a_cero: false,
    origen_dados: 'app',
  }),
});

export function inyectarPasoEjemplo(contenedor, paso = PASOS_EJEMPLO.ataque_contacto, opciones = {}, callbacks = {}) {
  const doc = (contenedor?.createElement ? contenedor : null)
    || opciones?.documento
    || opciones?.doc
    || contenedor?.ownerDocument
    || contenedor?.documento
    || (typeof document !== 'undefined' ? document : null);
  if (!doc) throw new Error('Se requiere un documento o contenedor válido');
  const nodo = dibujarEscena(doc, paso, opciones, callbacks);
  if (contenedor && contenedor !== doc && typeof contenedor.append === 'function') {
    contenedor.append(nodo);
  } else if (doc.body?.append) {
    doc.body.append(nodo);
  }
  return nodo;
}

if (typeof window !== 'undefined') {
  window.desheroInyectarPaso = inyectarPasoEjemplo;
  window.desheroPasosEjemplo = PASOS_EJEMPLO;
}
