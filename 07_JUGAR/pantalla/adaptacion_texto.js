/**
 * 07_JUGAR/pantalla/adaptacion_texto.js
 * Lógica pura para agrupar y redactar los textos de adaptación de la misión
 * al número de héroes (A8f), y constructores DOM asociados.
 */

import { t } from './textos.js';

/**
 * Convierte un identificador o texto a formato legible sin guiones bajos
 * y con mayúscula inicial.
 * @param {string} valor
 * @returns {string}
 */
export function humanizarTexto(valor) {
  if (valor == null) return '';
  const str = String(valor).replace(/_/g, ' ').trim();
  if (!str || str === 'null' || str === 'undefined') return '';
  return str.charAt(0).toUpperCase() + str.slice(1);
}

/**
 * Pluraliza una palabra en castellano según reglas habituales.
 * @param {string} p
 * @returns {string}
 */
function pluralizarPalabra(p) {
  if (!p) return '';
  if (p.toLowerCase() === 'gris') return p.endsWith('S') ? 'GRISES' : 'grises';
  if (p.endsWith('z') || p.endsWith('Z')) return p.slice(0, -1) + (p.endsWith('Z') ? 'CES' : 'ces');
  if (/[aeiouáéíóúAEIOUÁÉÍÓÚ]$/.test(p)) return p + 's';
  if (/goblin$/i.test(p)) return p + 's';
  if (/[rldjn]$/i.test(p)) return p + 'es';
  if (/[s]$/i.test(p)) return p;
  return p + 's';
}

/**
 * Pluraliza un nombre compuesto o simple.
 * @param {string} nombre
 * @param {number} cantidad
 * @returns {string}
 */
export function pluralizarNombre(nombre, cantidad = 1) {
  if (cantidad === 1 || !nombre) return nombre;
  if (nombre.includes(' del ')) {
    const [p1, ...resto] = nombre.split(' del ');
    return `${pluralizarPalabra(p1)} del ${resto.join(' del ')}`;
  }
  if (nombre.includes(' de la ')) {
    const [p1, ...resto] = nombre.split(' de la ');
    return `${pluralizarPalabra(p1)} de la ${resto.join(' de la ')}`;
  }
  if (nombre.includes(' de ')) {
    const [p1, ...resto] = nombre.split(' de ');
    return `${pluralizarPalabra(p1)} de ${resto.join(' de ')}`;
  }
  const partes = nombre.split(/\s+/);
  if (partes.length === 1) return pluralizarPalabra(nombre);
  return partes.map(pluralizarPalabra).join(' ');
}

/**
 * Normaliza y formatea el nombre de la sala para frases como «en la sala 3» o «en el pasillo».
 * @param {string|number|null} sala
 * @returns {string} e.g. 'la sala 3', 'el pasillo'
 */
export function formatearSala(sala) {
  if (sala == null || sala === '' || sala === 'pasillo' || sala === 'Pasillo') {
    return 'el pasillo';
  }
  const str = String(sala).trim();
  const match = str.match(/^[Ss]?\s*(\d+)$/);
  if (match) {
    return `la sala ${match[1]}`;
  }
  if (/^sala\s+/i.test(str)) {
    return `la ${str.toLowerCase()}`;
  }
  return `la sala ${str.replace(/^[Ss]/, '')}`;
}

/**
 * Agrupa una lista de monstruos quitados o añadidos por sala y nombre.
 * @param {Array<{ kind?: string, nombre?: string, at?: string, sala?: string|number|null }>} lista
 * @returns {string[]} Frases formateadas («2 Esqueletos en la sala 3: D7, E8»).
 */
export function agruparMonstruos(lista) {
  if (!Array.isArray(lista) || lista.length === 0) return [];
  const grupos = new Map();
  for (const m of lista) {
    if (!m) continue;
    const salaNorm = m.sala == null || m.sala === 'pasillo' ? 'pasillo' : String(m.sala);
    const nombreLimpio = humanizarTexto(m.nombre || m.kind || 'Monstruo');
    const clave = `${salaNorm}::${nombreLimpio}`;
    if (!grupos.has(clave)) {
      grupos.set(clave, {
        sala: m.sala,
        nombre: nombreLimpio,
        casillas: [],
      });
    }
    if (m.at) {
      grupos.get(clave).casillas.push(m.at);
    }
  }

  const ordenados = [...grupos.values()].sort((a, b) => {
    const sa = a.sala == null || a.sala === 'pasillo' ? 'zzz' : String(a.sala);
    const sb = b.sala == null || b.sala === 'pasillo' ? 'zzz' : String(b.sala);
    const compSala = sa.localeCompare(sb, undefined, { numeric: true });
    if (compSala !== 0) return compSala;
    return a.nombre.localeCompare(b.nombre);
  });

  return ordenados.map((g) => {
    const cant = g.casillas.length || 1;
    const nom = cant === 1 ? g.nombre : pluralizarNombre(g.nombre, cant);
    const salaTxt = formatearSala(g.sala);
    const casillasTxt = g.casillas.length > 0 ? `: ${g.casillas.join(', ')}` : '';
    return `${cant} ${nom} en ${salaTxt}${casillasTxt}`;
  });
}

/**
 * Formatea el cambio en el cuerpo del jefe.
 * @param {object|null} jefe
 * @returns {string|null}
 */
export function textoJefe(jefe) {
  if (!jefe || typeof jefe !== 'object') return null;
  const ca = jefe.cuerpo_antes;
  const cd = jefe.cuerpo_despues;
  if (typeof ca !== 'number' || typeof cd !== 'number' || ca === cd) return null;
  const nom = jefe.nombre ? humanizarTexto(jefe.nombre) : t('jefe_sin_nombre', {}, 'El jefe');
  const pts = cd === 1 ? '1 punto de cuerpo' : `${cd} puntos de cuerpo`;
  return `Jefe: ${nom} pasa de ${ca} a ${pts}`;
}

/**
 * Formatea el cambio en la recompensa de oro.
 * @param {object|null} oro
 * @returns {string|null}
 */
export function textoOro(oro) {
  if (!oro || typeof oro !== 'object') return null;
  const oa = oro.antes;
  const od = oro.despues;
  if (typeof oa !== 'number' || typeof od !== 'number' || oa === od) return null;
  const monedas = od === 1 ? '1 moneda de oro' : `${od} monedas de oro`;
  return `Recompensa: de ${oa} a ${monedas}`;
}

/**
 * Función pura que calcula los textos del informe de adaptación.
 * @param {object} informe
 * @returns {{ resumen: string, quitados: string[], anadidos: string[], jefe: string|null, oro: string|null, avisos: string[] }}
 */
export function textosAdaptacion(informe) {
  if (!informe || typeof informe !== 'object') {
    return {
      resumen: '',
      quitados: [],
      anadidos: [],
      jefe: null,
      oro: null,
      avisos: [],
    };
  }

  const quitados = agruparMonstruos(informe.monstruos?.quitados ?? []);
  const anadidos = agruparMonstruos(informe.monstruos?.anadidos ?? []);
  const jefe = textoJefe(informe.jefe);
  const oro = textoOro(informe.oro);
  const avisos = Array.isArray(informe.avisos)
    ? informe.avisos.map((a) => (typeof a === 'string' ? a.replace(/_/g, ' ') : String(a)))
    : [];
  const resumen = typeof informe.resumen === 'string' ? informe.resumen : '';

  return {
    resumen,
    quitados,
    anadidos,
    jefe,
    oro,
    avisos,
  };
}

/**
 * Renderiza el elemento <details> «Qué cambia».
 * @param {object} doc - Documento DOM (o doble de dom_minimo).
 * @param {object} informe - Informe de adaptación.
 * @param {object} [opciones={}] - Opciones ({ zona: 'adaptacion-detalle' | 'adaptacion-partida-detalle' }).
 * @returns {object} Nodo <details>.
 */
export function dibujarDetalleAdaptacion(doc, informe, { zona = 'adaptacion-detalle' } = {}) {
  const textos = textosAdaptacion(informe);
  const detalles = doc.createElement('details');
  detalles.setAttribute("data-zona", zona);
  detalles.className = 'adaptacion-detalle';

  const summary = doc.createElement('summary');
  summary.textContent = 'Qué cambia';
  detalles.append(summary);

  const contenido = doc.createElement('div');
  contenido.className = 'adaptacion-detalle-contenido';

  if (textos.quitados.length > 0) {
    const p = doc.createElement('p');
    p.className = 'adaptacion-subtitulo adaptacion-subtitulo-quitados';
    p.textContent = 'Monstruos que NO aparecerán (no los pongas en el tablero)';
    const ul = doc.createElement('ul');
    ul.className = 'adaptacion-lista adaptacion-lista-quitados';
    for (const frase of textos.quitados) {
      const li = doc.createElement('li');
      li.textContent = frase;
      ul.append(li);
    }
    contenido.append(p, ul);
  }

  if (textos.anadidos.length > 0) {
    const p = doc.createElement('p');
    p.className = 'adaptacion-subtitulo adaptacion-subtitulo-anadidos';
    p.textContent = 'Monstruos que se añaden (aparecen al abrir la sala, como los demás)';
    const ul = doc.createElement('ul');
    ul.className = 'adaptacion-lista adaptacion-lista-anadidos';
    for (const frase of textos.anadidos) {
      const li = doc.createElement('li');
      li.textContent = frase;
      ul.append(li);
    }
    contenido.append(p, ul);
  }

  if (textos.jefe) {
    const p = doc.createElement('p');
    p.className = 'adaptacion-jefe';
    p.textContent = textos.jefe;
    contenido.append(p);
  }

  if (textos.oro) {
    const p = doc.createElement('p');
    p.className = 'adaptacion-oro';
    p.textContent = textos.oro;
    contenido.append(p);
  }

  if (textos.avisos.length > 0) {
    const ul = doc.createElement('ul');
    ul.className = 'adaptacion-lista adaptacion-lista-avisos';
    for (const aviso of textos.avisos) {
      const li = doc.createElement('li');
      li.textContent = aviso;
      ul.append(li);
    }
    contenido.append(ul);
  }

  detalles.append(contenido);
  return detalles;
}

/**
 * Renderiza el bloque de adaptación completo para la pantalla «2 · ¿Quién juega?».
 * @param {object} doc
 * @param {object} informe
 * @param {object} [opciones={}]
 * @param {object} [manejadores={}]
 * @returns {object} Nodo <div>.
 */
export function dibujarBloqueAdaptacion(doc, informe, opciones = {}, manejadores = {}) {
  const adaptarActivo = opciones.adaptar !== false;
  const pensada = informe.pensada_para ?? 4;
  const informeDetalle = opciones.adaptacionDetalle ?? informe;

  const bloque = doc.createElement("div");
  bloque.setAttribute("data-zona", "adaptacion");
  bloque.className = 'bloque-adaptacion';

  const interruptor = doc.createElement('button');
  interruptor.type = 'button';
  interruptor.setAttribute('type', 'button');
  interruptor.setAttribute("data-accion", "adaptar-mision");
  interruptor.setAttribute('role', 'switch');
  interruptor.setAttribute('aria-checked', adaptarActivo ? 'true' : 'false');
  interruptor.checked = Boolean(adaptarActivo);
  interruptor.className = `interruptor-adaptar${adaptarActivo ? ' activo' : ''}`;

  const casilla = doc.createElement('span');
  casilla.className = 'adaptar-marca';
  casilla.setAttribute('aria-hidden', 'true');
  casilla.textContent = adaptarActivo ? '✔' : '';

  const textos = doc.createElement('span');
  textos.className = 'adaptar-textos';

  const rotulo = doc.createElement('span');
  rotulo.className = 'adaptar-rotulo';
  rotulo.textContent = 'Adaptar la misión al número de héroes';

  const ayuda = doc.createElement('span');
  ayuda.className = 'adaptar-ayuda';
  ayuda.textContent = 'Si lo apagas, la misión se juega tal como viene.';

  textos.append(rotulo, ayuda);
  interruptor.append(casilla, textos);

  interruptor.addEventListener('click', () => {
    manejadores.onAlternarAdaptar?.();
  });
  bloque.append(interruptor);

  const resumen = doc.createElement('p');
  resumen.setAttribute("data-zona", "adaptacion-resumen");
  resumen.className = 'adaptacion-resumen';
  if (adaptarActivo) {
    resumen.textContent = informe.resumen || '';
  } else {
    resumen.textContent = `La misión se jugará tal como viene, pensada para ${pensada === 1 ? '1 héroe' : `${pensada} héroes`}.`;
  }
  bloque.append(resumen);

  const detalle = dibujarDetalleAdaptacion(doc, informeDetalle, { zona: "adaptacion-detalle" });
  bloque.append(detalle);

  return bloque;
}
