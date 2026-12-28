// escena_bola.js — la gran bola de piedra de «El Pasaje en Espiral» (Kellar 3, 27/12/2026).
// Dos fases: `cae` (se desprende del techo) y `rueda` (dados rojos → rueda casilla a casilla → golpea → se para o se estrella).
// Los datos llegan ya resueltos en `paso.bola` (../controlador/guion.js): aquí no se decide nada, solo se cuenta.
// Todo se pinta a partir del tiempo transcurrido: si la pantalla se repinta a mitad, sigue por donde iba.

const DADOS_MS = 3600; const CASILLA_MS = 420; const GOLPE_MS = 4600; const CHOQUE_MS = 2900; const CAIDA_MS = 3600;
// 28/12/2026: héroe a héroe. La bola se para delante, se ve a quién alcanza, caen sus dados, se leen y solo entonces llega el golpe.
const TIRA_MS = 900; const LEE_MS = 1500; export const PEGA_MS = 2700;
const SUELTA_MS = 900; const IMPACTO_MS = 1560; // la bola cede en la bóveda, se suelta y toca suelo
const memorias = new WeakMap();
const tope = (v, a, b) => Math.max(a, Math.min(b, v));
const azar = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

/** Los tramos de la escena, en milisegundos. Se exporta para poder comprobarlos sin pantalla. */
export function cronologia(bola) {
  if (bola.fase === 'cae') return { tramos: [{ tipo: 'caida', t0: 0, t1: CAIDA_MS }], total: CAIDA_MS };
  const camino = bola.camino ?? [];
  const de = Math.max(0, camino.indexOf(bola.desde)); const a = Math.max(de, camino.indexOf(bola.hasta));
  const tramos = [{ tipo: 'dados', t0: 0, t1: DADOS_MS, de, a: de }];
  let t = DADOS_MS; let u = de;
  const rodar = (hasta) => {
    if (hasta <= u) return;
    const ms = (hasta - u) * CASILLA_MS + 260;
    tramos.push({ tipo: 'rueda', t0: t, t1: t + ms, de: u, a: hasta }); t += ms; u = hasta;
  };
  const golpes = (bola.golpeados ?? []).map((g, i) => ({ i, k: camino.indexOf(g.casilla) })).sort((x, y) => x.k - y.k);
  for (const { i, k } of golpes) {
    if (k >= 0) rodar(tope(k - 1.2, de, a)); // se para justo al tocarle
    tramos.push({ tipo: 'golpe', golpe: i, t0: t, t1: t + GOLPE_MS, de: u, a: u }); t += GOLPE_MS;
  }
  rodar(a);
  if (bola.terminado) { tramos.push({ tipo: 'choque', t0: t, t1: t + CHOQUE_MS, de: a, a }); t += CHOQUE_MS; }
  const ruedas = tramos.filter((x) => x.tipo === 'rueda');
  for (const r of ruedas) { r.arranca = true; r.frena = tramos[tramos.indexOf(r) + 1]?.tipo !== 'choque'; } // sale despacio y frena ante cada héroe
  return { tramos, total: t };
}

/** Por dónde va la bola (en casillas de su camino) en el instante `t`. */
export function lugar(crono, t) {
  const x = crono.tramos.find((s) => t < s.t1) ?? crono.tramos.at(-1);
  if (x.tipo !== 'rueda') return x.a ?? 0;
  let p = tope((t - x.t0) / (x.t1 - x.t0), 0, 1);
  if (x.arranca && x.frena) p = p * p * (3 - 2 * p);
  else if (x.arranca) p = p * p * (2 - p);
  else if (x.frena) p = 1 - (1 - p) * (1 - p);
  return x.de + (x.a - x.de) * p;
}

export function dibujarBola(doc, paso, opciones = {}, callbacks = {}, ayudas = {}) {
  const { el } = ayudas; const { bola } = paso;
  const crono = cronologia(bola);
  const ventana = doc.defaultView;
  const quieto = sinAnimacion(doc, opciones) || typeof ventana?.requestAnimationFrame !== 'function';
  const factor = Math.max(0.05, Number(opciones.animacion?.rodarMs ?? 900) / 900);
  const reloj = () => (ventana?.performance?.now?.() ?? 0) / factor;
  const firma = JSON.stringify(paso);
  let memoria = memorias.get(doc);
  if (!memoria || memoria.firma !== firma) { memoria = { firma, inicio: reloj(), fin: quieto }; memorias.set(doc, memoria); }
  if (quieto) memoria.fin = true;

  const raiz = el(doc, 'section', 'momento-historia escena-bola', {
    'data-zona': 'momento', 'data-momento': paso.momento_id ?? '', 'data-bola': bola.fase, role: 'dialog',
    'aria-modal': 'true', 'aria-labelledby': 'momento-titulo', tabindex: '-1',
  });
  const urlDe = (clave) => { try { return opciones.urlGrafico?.(clave) ?? null; } catch (_) { return null; } };
  const urls = { vacia: urlDe('escena.kellar.bola_vacia'), suelta: urlDe('escena.kellar.bola_suelta'), pasillo: urlDe('escena.kellar.bola_pasillo'), bola: urlDe('escena.kellar.bola_piedra') ?? urlDe('escena.kellar.bola') };
  const marco = el(doc, 'div', 'bola-marco');
  const fondo = (clave, clase) => {
    const n = el(doc, 'div', `momento-imagen bola-fondo ${clase}`, { 'aria-hidden': 'true' });
    const url = urlDe(clave) ?? urlDe('escena.general.trampa');
    if (url) { n.style.backgroundImage = `url("${String(url).replace(/["\\]/g, '\\$&')}")`; n.setAttribute('data-con-imagen', 'true'); }
    return n;
  };
  if (bola.terminado) marco.append(fondo('escena.kellar.bola_choca', 'bola-fondo-choque'));
  const lienzo = el(doc, 'canvas', 'bola-lienzo', { 'aria-hidden': 'true' });
  const destello = el(doc, 'div', 'bola-destello', { 'aria-hidden': 'true' });

  // Los dos dados rojos, grandes, y cuánto suman.
  const tirada = el(doc, 'div', 'bola-tirada', { 'data-bola-zona': 'dados' });
  if (bola.fase === 'rueda') {
    const fila = el(doc, 'div', 'bola-rojos');
    for (const d of bola.dados ?? []) fila.append(ayudas.dadoRojo(doc, d, false, opciones));
    const suma = (bola.dados ?? []).reduce((a, b) => a + b, 0);
    const aviso = el(doc, 'p', 'bola-aviso'); aviso.textContent = (bola.camino ?? []).indexOf(bola.desde) === 0 ? 'La bola sigue donde cayó. Ahora echa a rodar.' : 'La bola sigue rodando.';
    const cuenta = el(doc, 'p', 'bola-suma', { style: `--bola-ritmo:${factor}` }); cuenta.textContent = `${suma} ${suma === 1 ? 'casilla' : 'casillas'}`;
    tirada.append(aviso, fila, cuenta);
  }
  // Un golpe por héroe: su nombre, sus dados de combate y lo que pierde.
  const golpes = el(doc, 'div', 'bola-golpes', { 'data-bola-zona': 'golpes' });
  const fichas = (bola.golpeados ?? []).map((g) => {
    const caja = el(doc, 'div', 'bola-golpe', { 'data-heroe': g.heroe });
    const cara = el(doc, 'div', 'bola-cara', { 'aria-hidden': 'true' });
    try { const m = ayudas.dibujarMini?.(g.figura); if (m) cara.append(m); } catch (_) { /* sin retrato también se entiende */ }
    const nombre = el(doc, 'strong', 'bola-nombre'); nombre.textContent = g.figura?.nombre ?? 'Un héroe';
    const dados = el(doc, 'div', 'bola-dados');
    for (const d of g.dados ?? []) dados.append(ayudas.dado(doc, typeof d === 'string' ? { resultado: d } : d, opciones));
    const dano = el(doc, 'p', `bola-dano${g.dano > 0 ? '' : ' nada'}`);
    dano.textContent = g.dano > 0 ? `−${g.dano} de Cuerpo${g.pc_despues === 0 ? ' · cae a 0' : ''}` : 'Sin daño';
    // Su Cuerpo se ve entero hasta que la bola le da.
    const vida = el(doc, 'p', 'bola-vida'); const n = g.pc_antes != null && g.pc_despues != null;
    if (n) {
      const antes = el(doc, 'span', 'antes'); antes.textContent = `Cuerpo ${g.pc_antes}`;
      const despues = el(doc, 'span', 'despues'); despues.textContent = g.dano > 0 ? `Cuerpo ${g.pc_antes} → ${g.pc_despues}` : `Cuerpo ${g.pc_antes}`;
      vida.append(antes, despues);
    }
    const regla = el(doc, 'p', 'bola-regla'); regla.textContent = 'No hay defensa: cada calavera le quita 1 de Cuerpo.';
    caja.append(cara, nombre, vida, dados, dano, regla); golpes.append(caja);
    return caja;
  });

  const velo = el(doc, 'div', 'momento-velo');
  const contenido = el(doc, 'div', 'momento-contenido');
  const letra = el(doc, 'div', 'bola-letra');
  const ceja = el(doc, 'p', 'momento-ceja'); ceja.textContent = 'Crónica de la aventura';
  const titulo = el(doc, 'h2', 'momento-titulo', { id: 'momento-titulo' }); titulo.textContent = paso.titulo ?? '';
  const texto = el(doc, 'p', 'momento-texto'); texto.textContent = paso.texto ?? '';
  letra.append(ceja, titulo, texto);
  const mesa = ayudas.avisoDeMesa?.(); if (mesa) letra.append(mesa);
  const boton = el(doc, 'button', 'momento-continuar', { type: 'button', 'data-accion': 'momento-continuar' });
  contenido.append(tirada, golpes, letra, boton); velo.append(contenido);
  const caja = el(doc, 'div', 'bola-caja'); caja.append(marco); raiz.append(caja, velo); // recorta el temblor

  const pintor = crearPintor(doc, lienzo, bola, crono, urls,
    (bola.golpeados ?? []).map((g) => { try { return ayudas.retrato?.(g.figura) ?? null; } catch (_) { return null; } }));
  // En la caída, la bola va aparte del escenario; sin lienzo o sin esas imágenes queda la ilustración entera.
  const porCapas = bola.fase === 'cae' && pintor && urls.vacia && urls.suelta;
  const primero = fondo(porCapas ? 'escena.kellar.bola_vacia' : paso.imagen, `bola-fondo-uno${porCapas ? ' por-capas' : ''}`); marco.prepend(primero);
  if (bola.fase === 'rueda' && pintor && urls.pasillo) raiz.classList.add('con-pasillo'); // la bola se ve desde el principio, parada donde está
  if (bola.fase === 'rueda' && pintor && urls.vacia) primero.after(fondo('escena.kellar.bola_vacia', 'bola-fondo-sala'));
  marco.append(lienzo, destello);
  let fase = null; let hecho = false;
  function pintar(t, fin) {
    const tramo = fin ? null : crono.tramos.find((s) => t < s.t1);
    const nueva = tramo?.tipo ?? 'fin';
    const clave = `${nueva}${tramo?.golpe ?? ''}`;
    if (clave !== fase) {
      fase = clave; raiz.setAttribute('data-fase', nueva);
      fichas.forEach((c, i) => c.classList.toggle('ver', nueva === 'golpe' && tramo.golpe === i));
      boton.textContent = nueva === 'fin' ? (opciones.etiquetaContinuar || 'Continuar') : 'Saltar';
    }
    if (nueva === 'golpe') {
      const dt = t - tramo.t0; const c = fichas[tramo.golpe];
      c.classList.toggle('tirados', dt > TIRA_MS); c.classList.toggle('leido', dt > LEE_MS); c.classList.toggle('resuelto', dt > PEGA_MS);
    }
    raiz.classList.toggle('muro', nueva === 'choque' && t - tramo.t0 > 1700); // la nube se abre y se ve cómo ha quedado
    const temblor = fin ? 0 : fuerzaTemblor(tramo, t, bola);
    const golpeteo = temblor ? [(azar(Math.floor(t / 28)) - 0.5) * temblor, (azar(Math.floor(t / 28) + 9) - 0.5) * temblor] : [0, 0];
    if (pintor) pintor.tiembla = golpeteo; else marco.style.transform = temblor ? `translate(${golpeteo[0]}px,${golpeteo[1]}px)` : '';
    const da = nueva === 'golpe' && bola.golpeados[tramo.golpe].dano > 0 && t - tramo.t0 >= PEGA_MS;
    destello.style.opacity = nueva === 'choque' ? String(tope(0.85 - (t - tramo.t0) / 480, 0, 1)) : da ? String(tope(0.5 - (t - tramo.t0 - PEGA_MS) / 480, 0, 1))
      : nueva === 'caida' ? String(tope(0.5 - Math.abs(t - IMPACTO_MS - 30) / 260, 0, 0.5)) : '0';
    pintor?.(fin ? crono.total : t, fin);
  }
  function terminar() { memoria.fin = true; pintar(crono.total, true); boton.focus?.(); }
  boton.addEventListener('click', () => {
    if (!memoria.fin) { terminar(); return; }
    if (hecho) return;
    hecho = true; memorias.delete(doc); callbacks.onContinuar?.();
  });
  const duenno = {}; memoria.duenno = duenno;
  let enPagina = false;
  function cuadro() {
    if (memoria.duenno !== duenno || memorias.get(doc) !== memoria) return; // otro repintado ha tomado el relevo
    if (raiz.isConnected) enPagina = true; else if (enPagina) return;
    const t = reloj() - memoria.inicio;
    if (memoria.fin || t >= crono.total) { terminar(); return; }
    pintar(t, false); ventana.requestAnimationFrame(cuadro);
  }
  pintar(memoria.fin ? crono.total : reloj() - memoria.inicio, memoria.fin);
  if (typeof ventana?.requestAnimationFrame === 'function') {
    if (!memoria.fin) ventana.requestAnimationFrame(cuadro);
    else { ventana.requestAnimationFrame(() => pintar(crono.total, true)); pintor?.alCargar?.(() => { if (!hecho && memoria.duenno === duenno) pintar(crono.total, true); }); }
  }
  return raiz;
}

function fuerzaTemblor(tramo, t, bola) {
  if (!tramo) return 0;
  const dt = t - tramo.t0;
  if (tramo.tipo === 'choque') return 26 * Math.exp(-dt / 420);
  if (tramo.tipo === 'golpe') return dt < PEGA_MS || !(bola.golpeados[tramo.golpe].dano > 0) ? 0 : 16 * Math.exp(-(dt - PEGA_MS) / 180);
  if (tramo.tipo === 'caida') return dt < IMPACTO_MS ? 1 + 4 * tope(dt / SUELTA_MS, 0, 1) : 34 * Math.exp(-(dt - IMPACTO_MS) / 300);
  return tramo.tipo === 'rueda' ? 5 : 0;
}

function sinAnimacion(doc, opciones) {
  if (opciones.animacion?.rodarMs === 0) return true;
  try { return Boolean(doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches); } catch (_) { return false; }
}

// --- Dibujo de la escena -----------------------------------------------------------------------------------------------------------
// Medidas de las ilustraciones, en partes de su alto o de su ancho: dónde acaba la bóveda, dónde empieza el suelo y dónde arden las antorchas.
const PASILLO = { boveda: 0.13, suelo: 0.922, losas: [0.905, 0.948], antorchas: [{ x: 0.386, y: 0.33 }, { x: 0.887, y: 0.33 }] };
const CAIDA = { radio: 0.293, sale: -0.2, posa: 0.745, antorchas: [[0.085, 0.33, 0.2], [0.915, 0.33, 0.2], [0.21, 0.52, 0.1], [0.79, 0.52, 0.1]] };

function crearPintor(doc, lienzo, bola, crono, urls, retratos) {
  let ctx = null; try { ctx = lienzo.getContext?.('2d') ?? null; } catch (_) {}
  if (!ctx) return null;
  const ventana = doc.defaultView; const avisar = [];
  const cargar = (url) => {
    if (!url || !ventana?.Image) return null;
    const i = new ventana.Image(); i.onload = () => avisar.forEach((f) => f()); i.src = url; return i;
  };
  const lista = (i) => Boolean(i?.complete && i.naturalWidth);
  const cae = bola.fase === 'cae';
  const img = cargar(cae ? urls.suelta : urls.bola); const fondo = cargar(cae ? urls.vacia : urls.pasillo);
  const figuras = retratos.map(cargar);
  const camino = bola.camino ?? []; const n = camino.length;
  // Cuándo pasó la bola por cada punto: de ahí salen el polvo y las esquirlas de la estela.
  const huellas = [];
  if (!cae) {
    let ultimo = lugar(crono, 0);
    for (let t = 0; t <= crono.total; t += 12) { const u = lugar(crono, t); if (u - ultimo >= 0.11) { huellas.push({ t, u }); ultimo = u; } }
  }
  const choque = crono.tramos.find((s) => s.tipo === 'choque');
  const polvos = [[158, 136, 112], [92, 90, 98]].map((tono, k) => bocanada(tono, k * 50));

  // Una bocanada de polvo con cuerpo: muchas motas suaves juntas, dibujadas una sola vez.
  function bocanada(tono, semilla) {
    const c = doc.createElement('canvas'); c.width = 128; c.height = 128; const g = c.getContext?.('2d'); if (!g) return null;
    for (let i = 0; i < 150; i += 1) {
      const a = azar(i + semilla) * 6.283; const d = 46 * Math.sqrt(azar(i + semilla + 190)); const r = (6 + 17 * azar(i + semilla + 400)) * (1 - d / 90);
      const x = 64 + Math.cos(a) * d; const y = 64 + Math.sin(a) * d * 0.9; const v = 0.62 + 0.62 * azar(i + semilla + 600) - (y - 64) / 130;
      const q = g.createRadialGradient(x, y, 0, x, y, r); const color = tono.map((z) => Math.round(Math.max(0, Math.min(255, z * v)))).join(',');
      q.addColorStop(0, `rgba(${color},${0.2 * (1 - d / 62)})`); q.addColorStop(1, `rgba(${color},0)`); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    return c;
  }
  function polvo(x, y, r, a, giro = 0, cual = 0) {
    if (a <= 0.01 || r <= 0 || !polvos[cual]) return;
    ctx.save(); ctx.globalAlpha = Math.min(1, a); ctx.translate(x, y); ctx.rotate(giro); ctx.drawImage(polvos[cual], -r, -r, r * 2, r * 2); ctx.restore();
  }
  function luz(x, y, r, a, tono, modo = 'lighter') {
    if (a <= 0 || r <= 0) return;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${tono},${a})`); g.addColorStop(0.45, `rgba(${tono},${a * 0.35})`); g.addColorStop(1, `rgba(${tono},0)`);
    ctx.save(); ctx.globalCompositeOperation = modo; ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); ctx.restore();
  }
  // Un cascote con caras: unas miran a la luz y otras quedan en sombra.
  function cascote(x, y, r, giro, claro = 1) {
    const p = [...Array(7)].map((_, i) => { const a = i * 6.283 / 7 + giro; const q = r * (0.72 + 0.3 * azar(Math.round(r * 9) + i)); return [x + Math.cos(a) * q, y + Math.sin(a) * q * 0.85]; });
    const cx = x - r * 0.12; const cy = y - r * 0.16;
    for (let i = 0; i < 7; i += 1) {
      const a = p[i]; const b = p[(i + 1) % 7]; const alto = -((a[1] + b[1]) / 2 - y) / r; const v = (74 + 62 * alto) * claro;
      ctx.fillStyle = ctx.strokeStyle = `rgb(${Math.round(v * 1.08)},${Math.round(v * 0.93)},${Math.round(v * 0.8)})`; ctx.lineWidth = 0.6;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(...a); ctx.lineTo(...b); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
  }
  function sombraSuelo(x, y, rx, ry, a) {
    ctx.save(); ctx.translate(x, y); ctx.scale(1, ry / rx); luz(0, 0, rx, a, '0,0,0', 'source-over'); luz(0, 0, rx * 0.7, a, '0,0,0', 'source-over'); ctx.restore();
  }

  function pintar(t, fin) {
    const ancho = lienzo.clientWidth || 0; const alto = lienzo.clientHeight || 0;
    if (!ancho || !alto) return;
    const dpr = Math.min(ancho > 900 ? 1.25 : 1.5, ventana?.devicePixelRatio || 1); // más finura no se nota y sí cuesta
    if (lienzo.width !== Math.round(ancho * dpr) || lienzo.height !== Math.round(alto * dpr)) { lienzo.width = Math.round(ancho * dpr); lienzo.height = Math.round(alto * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, ancho, alto); const [dx, dy] = fin ? [0, 0] : pintar.tiembla; ctx.translate(dx, dy);
    if (cae) caida(ancho, alto, t, fin); else pasillo(ancho, alto, t, fin);
  }

  // La bola tiembla en el hueco de la bóveda, se suelta, cae con todo su peso y revienta las losas.
  function caida(ancho, alto, t, fin) {
    if (!lista(img) || !lista(fondo)) return;
    const e = fin ? 99999 : t - SUELTA_MS; const golpe = fin ? 99999 : t - IMPACTO_MS;
    const zoom = 1.055 + 0.035 * tope(t / crono.total, 0, 1);
    const s = Math.max(ancho / fondo.naturalWidth, alto / fondo.naturalHeight) * zoom; const w = fondo.naturalWidth * s; const h = fondo.naturalHeight * s;
    const x0 = (ancho - w) / 2; const y0 = (alto - h) / 2;
    ctx.drawImage(fondo, x0, y0, w, h);
    for (const [ax, ay, ar] of CAIDA.antorchas) luz(x0 + ax * w, y0 + ay * h, ar * h * (1 + 0.12 * Math.sin(t / 60 + ax * 30)), 0.2 + 0.09 * Math.sin(t / 43 + ax * 50), '255,140,40');
    luz(ancho / 2, y0, h * 0.42, 0.26 + 0.05 * Math.sin(t / 300), '110,165,255');
    const r = Math.min(CAIDA.radio * h, ancho * 0.46); const piso = y0 + CAIDA.posa * h; const arriba = y0 + CAIDA.sale * h;
    const q = tope(e / (IMPACTO_MS - SUELTA_MS), 0, 1); const cede = e < 0 ? tope(t / SUELTA_MS, 0, 1) : 1;
    const bote = golpe > 0 && golpe < 260 ? Math.sin(golpe / 260 * Math.PI) * r * 0.05 : 0;
    const y = arriba + r * 0.06 * cede * cede + (piso - r - arriba - r * 0.06) * q * q - bote;
    const x = ancho / 2 + (e < 0 ? (azar(Math.floor(t / 34)) - 0.5) * 9 * cede : 0);
    // sombra que crece bajo ella antes de llegar
    sombraSuelo(ancho / 2, piso - r * 0.02, r * (0.7 + 0.55 * q), r * 0.17, 0.25 + 0.7 * q * q);
    if (golpe >= 0) { // losas rotas
      ctx.save(); ctx.translate(ancho / 2, piso); ctx.scale(1, 0.3); const abre = 1 - Math.exp(-golpe / 90); ctx.lineCap = 'round';
      for (let g = 0; g < 15; g += 1) {
        let a = g * 6.283 / 15 + azar(g) * 0.3; let px = Math.cos(a) * r * 0.5; let py = Math.sin(a) * r * 0.5; const largo = r * (0.5 + 0.75 * azar(g + 9)) * abre;
        for (const [color, dy] of [['rgba(255,170,90,.2)', 4], ['rgba(4,4,8,.92)', 0]]) {
          ctx.strokeStyle = color; let qx = px; let qy = py; let b = a;
          for (let j = 0; j < 4; j += 1) { ctx.lineWidth = (5 - j) * r / 90; ctx.beginPath(); ctx.moveTo(qx, qy + dy); b += (azar(g * 5 + j) - 0.5) * 0.9; qx += Math.cos(b) * largo / 4; qy += Math.sin(b) * largo / 4; ctx.lineTo(qx, qy + dy); ctx.stroke(); }
        }
      }
      ctx.restore();
    }
    for (let i = 0; i < 12 && golpe > 0; i += 1) nubeRasa(i, ancho, piso - r * 0.12, r, golpe, 1); // el polvo de detrás
    // la bola, con estela mientras cae
    if (q > 0.1 && q < 1) for (let k = 3; k; k -= 1) { ctx.globalAlpha = 0.13; ctx.drawImage(img, x - r, y - r - k * r * 0.13 * q, r * 2, r * 2); }
    ctx.globalAlpha = 1; ctx.drawImage(img, x - r, y - r, r * 2, r * 2);
    // arenilla y piedras que se sueltan con ella
    for (let i = 0; i < 74; i += 1) {
      const nace = azar(i) * (IMPACTO_MS + 250); const dt = t - nace; if (dt < 0 || fin) continue;
      const px = ancho / 2 + (azar(i + 40) - 0.5) * r * 2.3; const vel = 0.6 + 0.7 * azar(i + 80); const py = y0 + h * (0.03 + 1.25e-6 * dt * dt * vel);
      if (py > piso + r * 0.1) continue;
      if (i % 3) { ctx.globalAlpha = 0.6; ctx.fillStyle = '#c9b594'; ctx.fillRect(px, py, 1.6 + azar(i) * 2, 5 + dt * 0.012); ctx.globalAlpha = 1; } else cascote(px, py, r * (0.02 + 0.075 * azar(i + 5) ** 2), dt / 170 + i, 1.05);
    }
    if (golpe < 0) return;
    // esquirlas del golpe: saltan, caen y se quedan alrededor
    for (let i = 0; i < 30; i += 1) {
      const vida = 420 + 520 * azar(i + 7); const p = Math.min(1, golpe / vida); const lado = i % 2 ? 1 : -1;
      const rr = r * (0.025 + 0.1 * azar(i + 30) ** 2); const lejos = lado * r * (0.55 + 1.35 * azar(i + 1));
      cascote(ancho / 2 + lejos * (0.35 + 0.65 * p), piso + r * (0.02 + 0.2 * azar(i + 15)) - Math.sin(p * Math.PI) * r * (0.3 + 0.9 * azar(i + 60)), rr, i + p * 7 * lado, 0.62);
    }
    for (let i = 0; i < 26; i += 1) nubeRasa(i + 20, ancho, piso + r * 0.06, r, golpe, 0);
  }
  // Polvo a ras de suelo que corre hacia los lados y se va aclarando; siempre queda un velo.
  function nubeRasa(i, ancho, y, r, e, cual) {
    const lado = i % 2 ? 1 : -1; const corre = 1 - Math.exp(-e / 430); const q = tope(e / 2300, 0, 1); const lejos = azar(i + 11);
    const x = ancho / 2 + lado * r * (0.3 + 2.3 * lejos) * corre;
    polvo(x, y - r * (0.1 + 0.62 * azar(i + 21) * lejos) * corre, r * (0.16 + 0.34 * corre + 0.24 * azar(i)), (0.8 - 0.62 * q) * Math.min(1, e / 50), i + e / 4200 * lado, cual);
  }

  function pasillo(ancho, alto, t, fin) {
    const bajo = alto <= 520; const suelo = alto * (bajo ? 0.36 : 0.542); const losa = alto * (bajo ? 0.09 : 0.056);
    const radio = Math.min(alto * 0.17, ancho * 0.27, suelo * 0.43); const casilla = radio * 1.18;
    const u = lugar(crono, t); const mundo = (k) => (k + 0.5) * casilla; const finPasillo = mundo(n - 1) + radio * 0.97;
    const camara = Math.min(mundo(u) - (ancho < radio * 5 ? radio * 0.98 : Math.max(ancho * (bajo ? 0.5 : 0.34), radio * 1.12)), finPasillo - ancho * 0.8); const X = (x) => x - camara;
    const rodando = !fin && crono.tramos.some((s) => s.tipo === 'rueda' && t >= s.t0 && t < s.t1);
    // la pared ilustrada, repetida a lo largo del corredor
    const H = radio * 2 / 0.86 / (PASILLO.suelo - PASILLO.boveda); const arriba = suelo - PASILLO.suelo * H;
    const llega = lista(fondo); const wt = llega ? H * fondo.naturalWidth / fondo.naturalHeight : H * 1.5; const xm = X(finPasillo);
    ctx.fillStyle = '#17110d'; ctx.fillRect(-20, arriba, ancho + 40, H);
    const antorchas = [];
    for (let i = Math.floor(camara / wt) - 1; i * wt < camara + ancho + 20; i += 1) {
      if (llega) {
        ctx.drawImage(fondo, X(i * wt), arriba, wt + 0.7, H); const [l0, l1] = PASILLO.losas; const nh = fondo.naturalHeight;
        ctx.drawImage(fondo, 0, nh * l0, fondo.naturalWidth, nh * (l1 - l0), X(i * wt), suelo, wt + 0.7, losa + 2);
      }
      for (const a of PASILLO.antorchas) { const x = X((i + a.x) * wt); if (x < xm) antorchas.push({ x, y: arriba + a.y * H, k: i * 7 + a.x * 9 }); }
    }
    for (const a of antorchas) luz(a.x, a.y, radio * (1.7 + 0.16 * Math.sin(t / 63 + a.k)), 0.2 + 0.07 * Math.sin(t / 41 + a.k * 2), '255,140,45');
    // las casillas: junta entre losas, las ya pisadas resquebrajadas y un borde dorado donde se para la bola (sin letras: el tablero no las lleva)
    ctx.fillStyle = 'rgba(14,9,6,.22)'; ctx.fillRect(-20, suelo, ancho + 40, losa);
    for (let k = 0; k < n; k += 1) {
      const x = X(k * casilla); if (x > ancho || x < -casilla) continue;
      const borde = ctx.createLinearGradient(0, suelo, 0, suelo + losa); borde.addColorStop(0, 'rgba(255,196,130,.2)'); borde.addColorStop(1, 'rgba(40,28,20,.12)');
      ctx.fillStyle = borde; ctx.fillRect(x + 2, suelo + 1, casilla - 4, losa - 2);
      ctx.fillStyle = 'rgba(5,3,2,.85)'; ctx.fillRect(x - 1.5, suelo, 3, losa); ctx.fillStyle = 'rgba(255,190,120,.22)'; ctx.fillRect(x + 1.5, suelo, 1.5, losa);
      if (k < u - 0.3) {
        ctx.strokeStyle = 'rgba(8,5,3,.9)';
        for (let g = 0; g < 4; g += 1) { let px = x + casilla * (0.14 + 0.24 * g); let py = suelo; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(px, py); for (let j = 0; j < 3; j += 1) { px += (azar(k * 5 + g * 3 + j) - 0.5) * casilla * 0.22; py += losa / 3; ctx.lineTo(px, py); } ctx.stroke(); }
      }
      if (camino[k] === bola.hasta) { ctx.strokeStyle = '#ffb04a'; ctx.lineWidth = 3; ctx.strokeRect(x + 4, suelo + 3, casilla - 8, losa - 6); }
    }
    const bx = X(mundo(u)); const by = suelo - radio + 3 - (rodando ? Math.abs(Math.sin(u * 7)) * radio * 0.03 : 0);
    if (xm < ancho) muroFinal(xm, ancho, arriba, H, suelo, losa, radio, by, t, fin, wt, llega);
    // la antorcha más cercana manda: por ahí se ilumina la piedra y hacia el otro lado cae la sombra
    let foco = null; for (const a of antorchas) { const d = Math.hypot(a.x - bx, a.y - by); if (!foco || d < foco.d) foco = { ...a, d }; }
    const cerca = foco ? tope(1.15 - foco.d / (radio * 4.4), 0.25, 1) : 0.3; const lx = foco ? tope((foco.x - bx) / (radio * 2), -1, 1) : 0;
    luz(bx - lx * radio * 0.45, by + radio * 0.12, radio * 1.5, 0.75, '0,0,0', 'source-over');
    // polvo que levanta por detrás y arenilla que suelta la bóveda a su paso
    for (let i = 0; i < huellas.length; i += 1) {
      const e = fin ? 9999 : t - huellas[i].t; if (e < 0 || e > 1500) continue; const q = e / 1500;
      const x = X(mundo(huellas[i].u)) - radio * (0.45 + 0.6 * q * azar(i));
      polvo(x, suelo - radio * (0.12 + 0.75 * q * azar(i + 60)), radio * (0.36 + 0.95 * q), 1 * (1 - q) * Math.min(1, e / 80), i + e / 1500, i % 3 ? 0 : 1);
      if (i % 2 === 0) { ctx.globalAlpha = 0.65 * (1 - q); ctx.fillStyle = '#d6bf98'; for (let j = 0; j < 3; j += 1) { const gy = arriba + PASILLO.boveda * H + 0.0011 * e * e * (0.5 + azar(i + j * 9)); if (gy < suelo) ctx.fillRect(x + radio * (0.4 + 1.5 * azar(i * 3 + j)), gy, 1.8, 5 + e * 0.012); } ctx.globalAlpha = 1; }
    }
    sombraSuelo(bx, suelo + 4, radio * 1.15, radio * 0.15, 0.9);
    // la bola: gira justo lo que avanza
    const giro = (u * casilla) / radio;
    ctx.save(); ctx.translate(bx, by);
    if (llegaBola()) for (const [g, a] of rodando ? [[0, 1], [-0.05, 0.32]] : [[0, 1]]) { ctx.save(); ctx.globalAlpha = a; ctx.rotate(giro + g); ctx.drawImage(img, -radio, -radio, radio * 2, radio * 2); ctx.restore(); }
    else { ctx.fillStyle = '#7d7064'; ctx.beginPath(); ctx.arc(0, 0, radio, 0, 7); ctx.fill(); }
    ctx.beginPath(); ctx.arc(0, 0, radio * 0.985, 0, 7); ctx.clip();
    // La luz tiñe la piedra sin borrar sus grietas: cálida del lado de la antorcha, fría y oscura del contrario.
    const temblor = 1 + 0.1 * Math.sin(t / 47); const norma = Math.hypot(lx, 0.75); const ux = lx / norma; const uy = -0.75 / norma;
    const capa = (g, modo) => { ctx.globalCompositeOperation = modo; ctx.fillStyle = g; ctx.fillRect(-radio, -radio, radio * 2, radio * 2); ctx.globalCompositeOperation = 'source-over'; };
    let g = ctx.createLinearGradient(ux * radio, uy * radio, -ux * radio, -uy * radio);
    g.addColorStop(0, 'rgb(255,232,206)'); g.addColorStop(0.5, 'rgb(182,168,158)'); g.addColorStop(1, 'rgb(48,50,72)'); capa(g, 'multiply');
    g = ctx.createRadialGradient(ux * radio * 0.18, uy * radio * 0.18, radio * 0.45, 0, 0, radio); g.addColorStop(0, 'rgb(255,255,255)'); g.addColorStop(0.75, 'rgb(150,140,146)'); g.addColorStop(1, 'rgb(46,42,54)'); capa(g, 'multiply');
    g = ctx.createRadialGradient(ux * radio * 0.72, uy * radio * 0.5, 0, ux * radio * 0.72, uy * radio * 0.5, radio * 0.95); g.addColorStop(0, `rgba(255,128,40,${0.27 * cerca * temblor})`); g.addColorStop(1, 'rgba(255,110,30,0)'); capa(g, 'color-dodge');
    ctx.restore();
    // cascotes que saltan por delante y chispas del roce
    for (let i = 0; i < huellas.length; i += 1) {
      const e = fin ? 9999 : t - huellas[i].t; if (e < 0 || e > 760) continue; const q = e / 760; const lado = azar(i + 8) - 0.42;
      const x = X(mundo(huellas[i].u)) + radio * lado * (0.9 + 1.9 * q); const y = suelo - 3 - Math.sin(q * Math.PI) * radio * (0.2 + 0.75 * azar(i + 2));
      if (i % 2) cascote(x, y, radio * (0.03 + 0.06 * azar(i)), e / 85 + i, 1.15);
      else if (e < 420) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = `rgba(255,${150 + 80 * azar(i)},70,${1 - e / 420})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - radio * 0.13, y - radio * 0.09 * (0.5 - q)); ctx.stroke(); ctx.restore(); }
    }
    heroes(X, mundo, suelo, radio, t, fin, rodando, ancho);
    if (choque && t >= choque.t0) estrellado(X(mundo(n - 1)), xm, suelo, losa, radio, fin ? 9999 : t - choque.t0);
    fundir(ancho, arriba, H, suelo + losa, alto, radio);
  }
  const llegaBola = () => lista(img);
  // Cada héroe alcanzado corre delante de la bola y sale despedido cuando le llega.
  function heroes(X, mundo, suelo, radio, t, fin, rodando, ancho) {
    (bola.golpeados ?? []).forEach((g, i) => {
      const k = camino.indexOf(g.casilla); const dibujo = figuras[i]; if (k < 0 || !lista(dibujo) || fin) return;
      const golpe = crono.tramos.find((s) => s.golpe === i); const e = t - golpe.t0 - PEGA_MS; if (t > golpe.t1) return;
      const herido = g.dano > 0; // sin daño, da un salto y la deja pasar
      const h = radio * 1.02; const w = h * dibujo.naturalWidth / dibujo.naturalHeight; const q = tope(e / 620, 0, 1);
      const paso = e < 0 && rodando ? Math.abs(Math.sin(t / 95)) * radio * 0.08 : 0; const x0 = X(mundo(k)); const x = x0 + q * Math.min(radio * 0.85, Math.max(0, ancho - h * 0.56 - x0));
      ctx.save(); ctx.globalAlpha = tope((golpe.t1 - t) / 260, 0, 1); sombraSuelo(x, suelo + 3, w * 0.6, w * 0.13, 0.7);
      ctx.translate(x, suelo + 3 - h / 2 - paso - Math.sin(q * Math.PI) * radio * 0.95 + q * h * 0.05); ctx.rotate((herido ? q * 1.5 : 0) + (e < 0 && rodando ? 0.09 : 0)); ctx.drawImage(dibujo, -w / 2, -h / 2, w, h); ctx.restore();
      if (!herido) return;
      if (e >= 0 && e < 260) luz(x - radio * 0.3, suelo - h * 0.5, radio * (0.5 + e / 300), 0.8 * (1 - e / 260), '255,220,150');
      if (e >= 0 && e < 1100) for (let j = 0; j < 6; j += 1) polvo(X(mundo(k)) + (azar(j + i) - 0.4) * radio * 1.6 * (e / 700), suelo - radio * 0.2 * azar(j + 4), radio * (0.25 + e / 2200), 0.6 * (1 - e / 1100), j);
    });
  }
  // El muro donde muere el corredor: la misma piedra, de frente y más oscura; al chocar se hunde y se raja.
  function muroFinal(xm, ancho, arriba, H, suelo, losa, radio, by, t, fin, wt, llega) {
    const w = ancho - xm + 2; ctx.fillStyle = '#120d0a'; ctx.fillRect(xm, arriba, w, suelo + losa - arriba);
    if (llega) { const parte = Math.min(0.14, w / wt); ctx.drawImage(fondo, 0, fondo.naturalHeight * 0.35, fondo.naturalWidth * parte, fondo.naturalHeight * 0.4, xm, arriba, w, suelo + losa - arriba); }
    const g = ctx.createLinearGradient(xm, 0, xm + radio * 1.2, 0); g.addColorStop(0, 'rgba(255,170,90,.16)'); g.addColorStop(0.08, 'rgba(10,7,6,.1)'); g.addColorStop(1, 'rgba(5,4,6,.6)');
    ctx.fillStyle = g; ctx.fillRect(xm, arriba, w, suelo + losa - arriba); luz(xm + radio * 0.5, suelo - radio * 1.5, radio * 2.2, 0.3, '255,130,45');
    ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(xm - 5, arriba, 6, suelo - arriba);
    if (!choque || t < choque.t0) return;
    const abre = fin ? 1 : 1 - Math.exp(-(t - choque.t0) / 110); ctx.lineCap = 'round';
    for (let i = 0; i < 13; i += 1) for (const [color, dx] of [['rgba(255,176,104,.28)', 2], ['rgba(12,8,6,.9)', 0]]) {
      let a = (i / 12 - 0.5) * 3; let px = xm; let py = by + Math.sin(a) * radio * 0.35; ctx.strokeStyle = color;
      for (let j = 0; j < 5; j += 1) { ctx.lineWidth = (4.4 - j * 0.8) * radio / 105; ctx.beginPath(); ctx.moveTo(px + dx, py + dx); a += (azar(i * 7 + j) - 0.5) * 1.5; const l = radio * (0.16 + 0.22 * azar(i * 11 + j)) * abre; px += Math.abs(Math.cos(a)) * l; py += Math.sin(a) * l; ctx.lineTo(px + dx, py + dx); ctx.stroke(); }
    }
  }
  function estrellado(bx, xm, suelo, losa, radio, e) {
    for (let i = 0; i < 40; i += 1) {
      const vuelo = 460 + 640 * azar(i + 7); const q = Math.min(1, e / vuelo); const cae = bx + (azar(i + 1) - 0.42) * radio * 3; const r = radio * (0.035 + 0.17 * azar(i + 30) ** 2);
      const desde = suelo - radio * (0.7 + 1.5 * azar(i + 90)); const reposo = suelo + losa * 0.1 * azar(i + 15) - r * 0.6;
      cascote(xm + (cae - xm) * q, desde + (reposo - desde) * q * q - Math.sin(q * Math.PI) * radio * 0.35, r, i + q * 6, 0.95);
    }
    if (e < 2700) for (let i = 0; i < 30; i += 1) { const q = e / 2700; polvo(xm + (azar(i) - 0.72) * radio * 4.2 * (1 - Math.exp(-e / 420)), suelo - radio * 1.7 * azar(i + 12) * (0.5 + q), radio * (0.45 + 0.95 * q + 0.25 * azar(i + 4)), 0.95 * (1 - q) * Math.min(1, e / 70), i + q, i % 4 ? 0 : 1); }
  }
  // Los bordes del corredor se pierden en la penumbra: nada de recuadros.
  function fundir(ancho, arriba, H, pie, alto, radio) {
    ctx.save(); ctx.globalCompositeOperation = 'destination-out';
    const techo = Math.max(0, arriba); let g = ctx.createLinearGradient(0, techo, 0, techo + radio * 0.75); g.addColorStop(0, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(-20, techo - radio * 0.3, ancho + 40, radio * 1.05);
    g = ctx.createLinearGradient(0, pie, 0, pie + radio * 0.34); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, '#000'); ctx.fillStyle = g; ctx.fillRect(-20, pie, ancho + 40, radio * 0.6); ctx.restore();
    g = ctx.createLinearGradient(0, 0, ancho, 0); g.addColorStop(0, 'rgba(6,4,3,.8)'); g.addColorStop(0.09, 'rgba(6,4,3,0)'); g.addColorStop(0.92, 'rgba(6,4,3,0)'); g.addColorStop(1, 'rgba(6,4,3,.75)');
    ctx.save(); ctx.globalCompositeOperation = 'source-atop'; for (const [x, w] of [[-20, ancho * 0.09 + 20], [ancho * 0.92, ancho * 0.08 + 20]]) { ctx.fillStyle = g; ctx.fillRect(x, techo, w, pie + radio * 0.4 - techo); } ctx.restore();
  }
  pintar.tiembla = [0, 0];
  pintar.alCargar = (f) => avisar.push(f);
  return pintar;
}
