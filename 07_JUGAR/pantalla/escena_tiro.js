// R23: aviso visual previo a una tirada a distancia difícil.
// 3500 ms anteriores + 2000 ms para leer el texto con todo quieto (petición de campo, 27/12/2026).
export const DURACION_AVISO_MS = 5500;
const memorias = new WeakMap();

/** Con `opciones.alTiro(nodo, acabar)` («Solo pantalla») el tiempo lo lleva quien llama: así valen Pausa, Saltar y la velocidad. */
export function crearTiroDificil(doc, paso, opciones = {}, ayudas = {}, alTerminar = () => {}) {
  const causas = Array.isArray(paso?.tiro_dificil?.causas) ? paso.tiro_dificil.causas : [];
  if (!causas.length) return null;
  const firma = JSON.stringify(paso);
  const previa = memorias.get(doc);
  if (previa?.firma === firma && previa.terminado) return null;
  // Al repintar o cambiar de paso se jubila el dibujo anterior sin terminar su turno.
  previa?.jubilar?.();
  const instante = opciones.ahora?.() ?? Date.now();
  const inicio = previa?.firma === firma ? previa.inicio : instante;
  const llevado = Math.max(0, instante - inicio);
  const restante = Math.max(0, DURACION_AVISO_MS - llevado);
  const el = (tag, clase, attrs = {}) => ayudas.el(doc, tag, clase, attrs);
  const frase = (clave, defecto) => ayudas.frase(clave, defecto);
  const conEnemigo = causas.includes('enemigo_delante');
  const conMedio = causas.includes('medio_cuerpo');
  const caso = conEnemigo ? 'enemigo_delante' : 'medio_cuerpo';
  const flechas = paso.arma === 'arco' || String(paso.arma || '').includes('ballesta');
  const reducido = opciones.animacion?.rodarMs === 0 || movimientoReducido(doc);
  const programar = opciones.programar || ((fn, ms) => setTimeout(fn, ms));
  const cancelar = opciones.cancelar || ((id) => clearTimeout(id));
  const raiz = el('section', 'tiro-dificil', { 'data-zona': 'tiro-dificil', role: 'status' });
  raiz.setAttribute('data-movimiento', reducido ? 'reducido' : 'animado');
  raiz.setAttribute('style', `--tiro-llevado:${llevado > 0 ? `-${llevado}ms` : '0ms'}`);
  const lienzo = el('div', 'tiro-lienzo', { 'aria-hidden': 'true', 'data-caso': caso });
  const claveGrafico = conEnemigo ? 'escena.general.tiro_enemigos_delante' : 'escena.general.tiro_tras_esquina';
  try {
    const url = opciones.urlGrafico?.(claveGrafico);
    if (url) lienzo.setAttribute('style', `background-image:url("${url}")`);
  } catch (_) { /* El aviso sigue siendo útil sin ilustración. */ }
  const mira = nodoSvg('svg', { class: 'tiro-mira', viewBox: '0 0 1536 1024', preserveAspectRatio: 'none' });
  const defs = nodoSvg('defs');
  defs.append(
    degradado('tiro-astil', [['0', '#3d2411'], ['.45', '#b98048'], ['1', '#4a2c15']]),
    degradado('tiro-acero', [['0', '#eef2f6'], ['.5', '#aab2bd'], ['.51', '#5d6672'], ['1', '#7d8794']])
  );
  const punteria = nodoSvg('g', { class: 'tiro-punteria' });
  const pulso = nodoSvg('g', { class: 'tiro-mira-pulso' });
  pulso.append(
    trazoMira('#1a0503', 10, { opacity: '.8' }),
    trazoMira('#ff4b33', 5),
    nodoSvg('circle', { r: 6, fill: '#ff4b33' })
  );
  punteria.append(pulso);
  if (flechas) {
    const flecha = nodoSvg('g', { class: 'tiro-flecha', transform: 'translate(0 112)' });
    flecha.append(
      nodoSvg('path', { fill: 'url(#tiro-astil)', stroke: '#120a05', 'stroke-width': 2, d: 'M-5 40H5L20 900h-40z' }),
      nodoSvg('path', { fill: '#a8261c', stroke: '#1a0b07', 'stroke-width': 2, d: 'M-13 400-46 446-54 560-17 530zM13 400 46 446 54 560 17 530z' }),
      nodoSvg('path', { fill: '#e9dcc0', stroke: '#1a0b07', 'stroke-width': 2, d: 'M-4 392H4L8 536 0 556-8 536z' }),
      nodoSvg('path', { fill: 'url(#tiro-acero)', stroke: '#10151d', 'stroke-width': 3, d: 'M0-10 19 46 6 40v12H-6V40l-13 6z' })
    );
    punteria.append(flecha);
  }
  mira.append(defs, punteria);
  lienzo.append(mira);
  const texto = el('div', 'tiro-texto');
  const titulo = el('h2', 'tiro-titulo');
  const explicacion = el('p', 'tiro-explicacion');
  if (conEnemigo) {
    titulo.textContent = frase('tiro_dificil_enemigo_titulo', '¡Hay enemigos por medio!');
    explicacion.textContent = flechas ? frase('tiro_dificil_enemigo_flecha', 'Hay que afinar la puntería para colar la flecha entre ellos.') : frase('tiro_dificil_enemigo_tiro', 'Hay que afinar la puntería para colar el tiro entre ellos.');
  } else {
    titulo.textContent = frase('tiro_dificil_medio_titulo', '¡Solo asoma medio cuerpo!');
    explicacion.textContent = frase('tiro_dificil_medio_texto', 'Está a cubierto: hay que afinar la puntería para darle en lo poco que se ve.');
  }
  if (conEnemigo && conMedio) explicacion.textContent += ` ${frase('tiro_dificil_ambas_extra', 'Y solo asoma medio cuerpo.')}`;
  const penalizacion = el('div', 'tiro-penalizacion');
  const dadoTachado = el('span', 'tiro-dado'); dadoTachado.append(ayudas.dado(doc, { resultado: 'calavera' }, opciones));
  const rotulo = el('strong', 'tiro-rotulo'); rotulo.textContent = frase('tiro_dificil_menos_dado', 'Un dado de ataque menos');
  penalizacion.append(dadoTachado, rotulo);
  const pista = el('small', 'tiro-pista'); pista.textContent = frase('tiro_dificil_pista', 'Toca para seguir');
  texto.append(titulo, explicacion, penalizacion, pista); raiz.append(lienzo, texto);
  let terminado = false; let jubilado = false; let temporizador = null;
  const retirar = () => {
    if (temporizador != null) { cancelar(temporizador); temporizador = null; }
    doc.removeEventListener?.('keydown', teclado, true);
    raiz.removeEventListener?.('click', acabar);
  };
  const registro = {
    firma,
    inicio,
    terminado: false,
    jubilar: () => {
      if (terminado || jubilado) return;
      jubilado = true;
      retirar();
    },
  };
  const acabar = () => {
    if (terminado || jubilado) return;
    terminado = true;
    registro.terminado = true;
    retirar();
    alTerminar();
  };
  const teclado = (evento) => {
    if (terminado || jubilado) return;
    if (raiz.isConnected === false) {
      jubilado = true;
      retirar();
      return;
    }
    if (!['Enter', ' ', 'Escape'].includes(evento.key)) return;
    evento.preventDefault?.(); evento.stopImmediatePropagation?.(); acabar();
  };
  memorias.set(doc, registro);
  raiz.addEventListener('click', acabar);
  if (opciones.alTiro) opciones.alTiro(raiz, acabar);
  else {
    doc.addEventListener?.('keydown', teclado, true);
    temporizador = programar(acabar, restante);
  }
  return raiz;
  function nodoSvg(tag, attrs = {}) {
    const nodo = ayudas.crearSvg(doc, tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'class') nodo.classList?.add(...String(v).split(/\s+/).filter(Boolean));
      nodo.setAttribute(k, String(v));
    }
    return nodo;
  }
  function trazoMira(stroke, width, extra = {}) {
    const g = nodoSvg('g', { fill: 'none', stroke, 'stroke-width': width, ...extra });
    g.append(
      nodoSvg('circle', { r: 66 }),
      nodoSvg('path', { d: 'M-96 0h56M40 0h56M0-96v56M0 40v56' })
    );
    return g;
  }
  function degradado(id, paradas) {
    const grad = nodoSvg('linearGradient', { id, x1: 0, y1: 0, x2: 1, y2: 0 });
    for (const [offset, color] of paradas) grad.append(nodoSvg('stop', { offset, 'stop-color': color }));
    return grad;
  }
}
function movimientoReducido(doc) {
  try { return Boolean(doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches); } catch (_) { return false; }
}
