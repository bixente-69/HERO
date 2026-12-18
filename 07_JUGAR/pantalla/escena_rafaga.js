// escena_rafaga.js — escena propia de la Ráfaga Arcana de Vaerix (18/12/2026, maqueta aprobada).
// Orden: se carga el catalizador y bajan los PM → «Tirar dados» → rayo y golpes → los monstruos, uno a uno, con su
// defensa y su «Continuar» → resumen. Los datos llegan ya resueltos en el paso `rafaga` (../controlador/guion.js).
// Lo común con el combate (dados, cartas, bajada de vida) llega en `ayudas` desde escena_vista.js.

// Si la pantalla se vuelve a pintar a mitad de la escena, se sigue por donde iba (no se repite la tirada).
const memorias = new WeakMap();
export function dibujarRafaga(doc, paso, opciones = {}, callbacks = {}, ayudas = {}) {
  const firma = JSON.stringify(paso);
  let memoria = memorias.get(doc);
  if (!memoria || memoria.id !== paso.id || memoria.firma !== firma) {
    memoria = { id: paso.id, firma, duenno: null, cargada: false, tirado: false, k: 0, visto: false };
    memorias.set(doc, memoria);
  }
  const duenno = {}; memoria.duenno = duenno;
  const reducido = sinAnimacion(doc, opciones);
  const programar = opciones.programar || ((fn, ms) => setTimeout(fn, ms));
  const frase = (clave, texto, datos = {}) => ayudas.frase(clave, texto, datos);
  const el = (tag, clase, attrs = {}) => ayudas.el(doc, tag, clase, attrs);
  const raiz = el('section', 'escena escena-rafaga', { 'data-zona': 'escena',
    'data-escena-tipo': 'rafaga', 'data-escena-indice': paso.indice,
    'data-escena-total': paso.total, 'data-modal': 'true', role: 'dialog',
    'aria-modal': 'true', 'aria-labelledby': 'escena-titulo', 'data-fase': 'carga',
    'data-escena-estado': reducido ? 'quieto' : 'animando' });
  if (reducido) raiz.setAttribute('data-movimiento', 'reducido');
  const marco = el('div', 'rafaga-marco');
  const lienzo = el('div', 'rafaga-lienzo', { 'aria-hidden': 'true' });
  const fondo = el('div', 'rafaga-fondo', { 'data-rafaga': 'fondo' });
  try {
    const url = opciones.urlGrafico?.(paso.grafico);
    if (url) fondo.setAttribute('style', `background-image:url("${url}")`);
  } catch (_) { /* El gráfico decorativo no impide continuar. */ }
  const velo = el('div', 'rafaga-velo'); const brillo = el('div', 'rafaga-brillo');
  const rayo = ayudas.crearSvg(doc, 'svg'); rayo.classList.add('rafaga-rayo');
  rayo.setAttribute('data-rafaga', 'rayo'); rayo.setAttribute('viewBox', '0 0 1000 563');
  rayo.setAttribute('preserveAspectRatio', 'none');
  const flash = el('div', 'rafaga-flash'); lienzo.append(fondo, velo, brillo, rayo, flash);
  const titulo = el('h2', 'rafaga-titulo', { id: 'escena-titulo' });
  titulo.textContent = frase('rafaga_titulo',
    '{nombre} usa el Catalizador arcano: Ráfaga Arcana', { nombre: paso.atacante.nombre });
  const lanzador = el('div', 'rafaga-lanzador'); const pm = el('div', 'rafaga-pm');
  const pmEtiqueta = el('span', ''); pmEtiqueta.textContent = frase('rafaga_pm', 'PM');
  const gemas = el('span', 'rafaga-gemas');
  const listaGemas = [];
  for (let i = 0; i < paso.atacante.pm_antes; i += 1) {
    const gema = el('i', 'rafaga-gema', { 'data-gema': 'llena' });
    listaGemas.push(gema); gemas.append(gema);
  }
  const pmNumero = el('span', 'rafaga-pm-num', { 'data-rafaga': 'pm', role: 'status' });
  const coste = paso.atacante.pm_antes - paso.atacante.pm_despues;
  const pmMenos = el('span', 'rafaga-pm-menos', { 'data-rafaga': 'pm-menos' });
  pmMenos.textContent = `−${coste}`;
  pmNumero.textContent = String(memoria.cargada ? paso.atacante.pm_despues : paso.atacante.pm_antes);
  pm.append(pmEtiqueta, gemas, pmNumero, pmMenos);
  const dadosAtaque = el('div', 'rafaga-dados', { 'data-rafaga': 'dados-ataque' });
  const origenAtaque = el('div', 'rafaga-origen', { 'data-rafaga': 'origen-ataque' });
  const resultadoAtaque = el('div', 'rafaga-resultado',
    { 'data-rafaga': 'resultado-ataque', role: 'status' });
  const tirar = boton('rafaga-tirar', frase('rafaga_tirar', '🎲 Tirar dados'));
  ocultar(tirar);
  lanzador.append(pm, dadosAtaque, origenAtaque, resultadoAtaque, tirar);
  const enemigos = el('div', 'rafaga-enemigos');
  const hechos = el('div', 'rafaga-hechos', { 'data-rafaga': 'hechos' });
  const actual = el('div', 'rafaga-actual', { 'data-rafaga': 'actual' });
  enemigos.append(hechos, actual); marco.append(lienzo, titulo, lanzador, enemigos);
  raiz.append(marco);

  function boton(accion, texto, extra = '') {
    const b = el('button', `${extra}rafaga-boton`,
      { type: 'button', 'data-accion': accion, 'data-tecla': 'intro' });
    b.textContent = texto; return b;
  }
  function ocultar(b) {
    b.hidden = true; b.setAttribute('hidden', '');
  }
  function mostrar(b) {
    b.hidden = false; b.removeAttribute('hidden'); b.focus?.();
  }
  function unaVez(b, fn) {
    let usado = false;
    b.addEventListener('click', () => {
      if (usado || memoria.duenno !== duenno) return;
      usado = true; b.disabled = true; ocultar(b); fn();
    });
  }
  function despues(ms, fn) {
    const ejecutar = () => { if (memoria.duenno === duenno) fn(); };
    if (reducido) ejecutar();
    else programar(ejecutar, ms);
  }
  function ponerHuecos(n) {
    dadosAtaque.replaceChildren();
    for (let i = 0; i < n; i += 1) {
      const hueco = el('span', 'rafaga-hueco', { 'data-hueco': 'true' }); hueco.textContent = '?';
      dadosAtaque.append(hueco);
    }
  }
  function ponerDados(contenedor, dados) {
    contenedor.replaceChildren(); dados.forEach((dato, i) => {
      const dado = ayudas.dado(doc, dato, opciones); dado.classList.add('rafaga-cae');
      dado.setAttribute('style', `animation-delay:${i * 120}ms`); contenedor.append(dado);
    });
  }
  function destello() {
    flash.classList.remove('ver');
    void flash.offsetWidth; // obliga al navegador a empezar de nuevo la animación
    flash.classList.add('ver');
  }
  function trazarRayo() {
    rayo.replaceChildren(...[28, 22, 14].map((amplitud, indice) => {
      const path = ayudas.crearSvg(doc, 'path');
      path.classList.add(indice ? 'rafaga-rayo-luz' : 'rafaga-rayo-halo');
      path.setAttribute('d', zigzag(amplitud)); return path;
    }));
  }
  function animarRayo() {
    trazarRayo(); if (reducido) return;
    for (let i = 1; i < 12; i += 1) despues(i * 140, trazarRayo);
  }
  function resultadoDeAtaque() {
    if (!paso.golpes) {
      resultadoAtaque.textContent = frase('rafaga_sin_golpes', 'Sin golpes: la Ráfaga no hace daño');
      return;
    }
    const golpes = paso.golpes === 1 ? frase('rafaga_golpe', '1 golpe')
      : frase('rafaga_golpes', '{n} golpes', { n: paso.golpes });
    resultadoAtaque.textContent = frase('rafaga_resultado_ataque',
      '{golpes} contra cada monstruo del rayo', { golpes });
    animarRayo(); destello();
  }
  function faseTirar() {
    raiz.setAttribute('data-fase', 'tirar'); raiz.setAttribute('data-escena-estado', 'quieto');
    if (paso.origen_dados === 'mesa') {
      origenAtaque.textContent = frase('rafaga_tirada_mesa', 'Tirada hecha en la mesa');
      atacar();
    } else mostrar(tirar);
  }
  function atacar() {
    raiz.setAttribute('data-fase', 'ataque');
    ocultar(tirar); ponerDados(dadosAtaque, paso.dados || []); memoria.tirado = true;
    despues(1000, resultadoDeAtaque);
    despues(1600, () => paso.enemigos.length ? entrarEnemigo(memoria.k) : finalizar());
  }
  unaVez(tirar, atacar);

  function miniatura(enemigo) {
    const perdidos = enemigo.figura.pc_antes - enemigo.figura.pc_despues;
    const mini = el('div', 'rafaga-mini', { 'data-mini': enemigo.figura.id });
    if (enemigo.muere) mini.setAttribute('data-derrotado', 'true');
    const dibujo = ayudas.dibujarMini?.(enemigo.figura);
    if (dibujo) mini.append(dibujo);
    const nombre = el('span', ''); nombre.textContent = enemigo.figura.nombre;
    const estado = el('span', '');
    estado.textContent = enemigo.muere
      ? frase('rafaga_mini_derrotado', '✝ derrotado')
      : perdidos > 0 ? frase('rafaga_mini_pierde', '−{n} PC', { n: perdidos })
        : frase('rafaga_mini_resiste', 'resiste');
    mini.append(nombre, estado); hechos.append(mini);
  }
  function resolverEnemigo(enemigo, carta, resultado, continuar) {
    const perdidos = enemigo.figura.pc_antes - enemigo.figura.pc_despues;
    if (perdidos > 0) {
      ayudas.bajarVida(carta);
      resultado.textContent = frase('rafaga_pierde_pc', 'Para {escudos} · pierde {n} PC{derrotado}', {
        escudos: enemigo.escudos, n: perdidos,
        derrotado: enemigo.muere ? frase('rafaga_derrotado_sufijo', ' · ¡derrotado!') : ''
      });
    } else if (enemigo.dano === 0) {
      resultado.textContent = frase('rafaga_resiste', 'Para {escudos} · ¡resiste!', { escudos: enemigo.escudos });
    } else resultado.textContent = frase('rafaga_sin_dano', 'El rayo no le hace daño');
    if (enemigo.muere) carta.c.setAttribute('data-derrotado', 'true');
    memoria.visto = true;
    despues(700, () => mostrar(continuar));
  }
  // La carta ampliada va suelta en la raíz. El marco no se vuelve a colocar: si se hiciera, el navegador repetiría todas sus animaciones.
  let visorPuesto = null;
  function ponerVisor(visor) {
    if (visorPuesto) { if (visorPuesto.remove) visorPuesto.remove(); else raiz.replaceChildren(marco); }
    visorPuesto = visor; raiz.append(visor);
  }
  function entrarEnemigo(indice, yaVisto = false) {
    const enemigo = paso.enemigos[indice];
    if (!enemigo) return finalizar();
    raiz.setAttribute('data-fase', 'enemigo'); memoria.k = indice; memoria.visto = yaVisto;
    animarRayo(); destello();
    const carta = ayudas.dibujarCarta(enemigo.figura, raiz);
    carta.c.classList.add('rafaga-entra'); ponerVisor(carta.visor);
    const panel = el('div', 'rafaga-panel');
    const dados = el('div', 'rafaga-dados', { 'data-rafaga': 'dados-defensa' });
    const origen = el('div', 'rafaga-origen', { 'data-rafaga': 'origen-defensa' });
    const resultado = el('div', 'rafaga-resultado',
      { 'data-rafaga': 'resultado-defensa', role: 'status' });
    const continuar = boton('continuar-enemigo', frase('rafaga_continuar', 'Continuar'));
    ocultar(continuar);
    panel.append(dados, origen, resultado, continuar); actual.replaceChildren(carta.c, panel);
    unaVez(continuar, () => {
      miniatura(enemigo);
      memoria.k = indice + 1; memoria.visto = false; entrarEnemigo(indice + 1);
    });
    const caer = () => {
      ponerDados(dados, enemigo.dados || []); destello();
      if (!enemigo.dados?.length) origen.textContent = frase('rafaga_sin_defensa', 'No tira dados de defensa');
      else if (enemigo.origen_dados === 'mesa') origen.textContent = frase('rafaga_tirada_mesa', 'Tirada hecha en la mesa');
    };
    if (yaVisto) {
      caer(); resolverEnemigo(enemigo, carta, resultado, continuar);
    } else {
      despues(500, caer);
      despues(1500, () => resolverEnemigo(enemigo, carta, resultado, continuar));
    }
  }
  function finalizar() {
    raiz.setAttribute('data-fase', 'fin'); rayo.replaceChildren();
    const panel = el('div', 'rafaga-panel');
    const resumen = el('div', 'rafaga-resumen', { 'data-rafaga': 'resumen' });
    const derrotados = paso.enemigos.filter((e) => e.muere).length;
    const enPie = paso.enemigos.length - derrotados;
    resumen.textContent = frase('rafaga_terminada', 'Ráfaga terminada');
    if (paso.enemigos.length) {
      const d = frase('rafaga_derrotados', derrotados === 1 ? '1 derrotado' : '{n} derrotados', { n: derrotados });
      const p = frase('rafaga_en_pie', enPie === 1 ? '1 en pie' : '{n} en pie', { n: enPie });
      resumen.textContent += frase('rafaga_resumen', '\n{derrotados} · {en_pie}', { derrotados: d, en_pie: p });
    }
    const continuar = boton('continuar-escena', opciones.etiquetaContinuar || frase('rafaga_continuar', 'Continuar'), 'escena-continuar ');
    panel.append(resumen, continuar); actual.replaceChildren(panel); mostrar(continuar);
    unaVez(continuar, () => {
      memorias.delete(doc); callbacks.onContinuar?.();
    });
  }

  if (memoria.cargada) {
    listaGemas.forEach((gema, i) => {
      if (i >= paso.atacante.pm_despues) gema.setAttribute('data-gema', 'gastada');
    });
    pmMenos.classList.add('ver');
    if (memoria.tirado) {
      ponerDados(dadosAtaque, paso.dados || []); resultadoDeAtaque();
      for (let i = 0; i < memoria.k; i += 1) miniatura(paso.enemigos[i]);
      entrarEnemigo(memoria.k, memoria.visto);
    } else {
      ponerHuecos(paso.dados_n); faseTirar();
    }
  } else {
    ponerHuecos(paso.dados_n);
    despues(300, () => raiz.classList.add('cargando'));
    for (let i = 1; i <= coste; i += 1) {
      despues(900 + (i - 1) * 300, () => {
        const gema = listaGemas[paso.atacante.pm_antes - i];
        gema.setAttribute('data-gema', 'gastada');
        pmNumero.textContent = String(paso.atacante.pm_antes - i); pmMenos.classList.add('ver');
      });
    }
    despues(Math.max(1900, 900 + coste * 300), () => {
      memoria.cargada = true; faseTirar();
    });
  }
  return raiz;
}
function sinAnimacion(doc, opciones) {
  if (opciones.animacion?.rodarMs === 0) return true;
  try {
    return Boolean(doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  } catch (_) {
    return false;
  }
}

function zigzag(amplitud) {
  const puntos = ['M 526 173']; for (let i = 1; i < 14; i += 1) {
    const x = 526 + ((1000 - 526) * i) / 14; const y = 174 + (Math.random() - 0.5) * 2 * amplitud;
    puntos.push(`L ${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  puntos.push('L 1000 175'); return puntos.join(' ');
}
