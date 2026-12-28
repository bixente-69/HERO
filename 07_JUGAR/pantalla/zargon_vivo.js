// zargon_vivo.js — «Todo en pantalla»: el turno de Zargon se juega solo. Las fichas andan por el tablero y los ataques se cierran
// a los pocos segundos. Aquí van el ritmo, la barra (pausa, saltar, velocidad) y el paseo de la ficha; qué pasa lo decide el motor.

import { DURACION_AVISO_MS } from './escena_tiro.js';

// 28/12/2026 (regla de la casa): los dados se quedan `quietos` a la vista antes de que salga su resultado.

export const VELOCIDADES = Object.freeze({ normal: 1, rapida: 0.5 });
export const RITMO = Object.freeze({
  anuncio: 1100, objetivo: 450, casilla: 240, trasMover: 300, inactivo: 1300,
  rodar: 900, quietos: 1000, bajarVida: 600, ataque: 800, ataqueFallado: 1200, defensa: 1500, hechizo: 2200, leer: 3600, otro: 2200,
  tiro: DURACION_AVISO_MS, // el aviso del tiro difícil: va antes de los dados y no les quita tiempo
  casillaHeroe: 170, trasMoverHeroe: 120, rodarMovimiento: 600,
  // 27/12/2026: lo que como poco se quedan quietos los dados que tira un héroe, a ×1 y a ×2 (en la partida no daba tiempo a verlos)
  quietosHeroe: Object.freeze({ normal: 3000, rapida: 2000 }),
});

/** ¿Los dados de este paso los tira un héroe (o un aliado)? */
export function tiraHeroe(paso) {
  if (!(paso?.dados?.length > 0)) return false;
  const quien = ['defensa', 'resistencia', 'trampa', 'efecto'].includes(paso.tipo) ? paso.defensor : (paso.atacante ?? paso.actor);
  return quien != null && quien.bando !== 'monstruo';
}

/** Lo que dura la escena de los dados de movimiento, que se cierra ella sola. */
export const duracionTiradaMovimiento = (velocidad = 'normal', ritmo = RITMO) => ritmo.rodarMovimiento + ritmo.quietosHeroe[velocidad];

/** ¿Este paso espera a que alguien lo cierre? Las escenas de la historia y la caída de un héroe. */
export function pasoEsperaToque(paso) {
  if (!paso) return false;
  if (paso.tipo === 'momento' || paso.tipo === 'rafaga') return true;
  const cae = paso.muere || paso.a_cero;
  return Boolean(cae) && paso.defensor?.bando !== 'monstruo';
}

/** Lo que dura un paso a velocidad normal, en milisegundos. null = espera un toque (o se cierra él solo, como la tirada de movimiento). */
export function duracionDePaso(paso, ritmo = RITMO) {
  if (!paso || pasoEsperaToque(paso) || paso.tipo === 'tirada_movimiento') return null;
  const dados = paso.dados?.length > 0 ? ritmo.rodar + ritmo.quietos : 0;
  switch (paso.tipo) {
    case 'objetivo': return ritmo.objetivo;
    case 'inactivo': return ritmo.inactivo;
    case 'movimiento': return paso.en_vivo === 'heroes'
      ? (paso.ruta?.length ?? 0) * ritmo.casillaHeroe + ritmo.trasMoverHeroe
      : (paso.ruta?.length ?? 0) * ritmo.casilla + ritmo.trasMover;
    case 'interaccion': case 'trampa': return dados + ritmo.leer; // traen texto: hay que poder leerlo
    case 'ataque': return dados + (paso.golpes > 0 ? ritmo.ataque : ritmo.ataqueFallado);
    case 'defensa': return dados + ritmo.bajarVida + ritmo.defensa;
    case 'hechizo': return ritmo.rodar + ritmo.bajarVida + ritmo.hechizo;
    default: return dados + ritmo.bajarVida + ritmo.otro;
  }
}

/** Lo que dura un paso a la velocidad elegida, con el mínimo de las tiradas de los héroes. null = espera un toque. */
export function duracionReal(paso, velocidad = 'normal', ritmo = RITMO) {
  const ms = duracionDePaso(paso, ritmo);
  if (ms == null) return null;
  const f = VELOCIDADES[velocidad];
  return tiraHeroe(paso) ? Math.max(ms * f, ritmo.rodar * f + ritmo.quietosHeroe[velocidad]) : ms * f;
}

const bajaVida = (paso) => paso.defensor?.pc_antes != null && paso.defensor.pc_antes !== paso.defensor.pc_despues;

/** ¿Se enseña sobre el tablero (sin las cartas enfrentadas)? */
export const pasoSobreElMapa = (paso) => ['objetivo', 'movimiento', 'inactivo'].includes(paso?.tipo);

/** Un reloj que se puede parar y seguir donde iba. Un solo encargo a la vez, con su clave: repetir la clave no lo reinicia. */
export function crearReloj({ programar = setTimeout, cancelar = clearTimeout, ahora = () => Date.now() } = {}) {
  let clave = null; let queda = 0; let desde = 0; let id = null; let fn = null; let parado = false;
  const armar = () => {
    desde = ahora();
    id = programar(() => { id = null; const f = fn; fn = null; f?.(); }, Math.max(0, queda));
  };
  const desarmar = () => { if (id != null) { cancelar(id); id = null; queda -= ahora() - desde; } };
  return {
    /** Devuelve true si el encargo es nuevo. */
    encargar(nuevaClave, ms, accion) {
      if (clave === nuevaClave) return false;
      desarmar(); clave = nuevaClave; queda = ms; fn = accion;
      if (!parado) armar();
      return true;
    },
    parar() { if (!parado) { parado = true; desarmar(); } },
    seguir() { if (parado) { parado = false; if (fn) armar(); } },
    /** Cambia lo que falta (al cambiar la velocidad a mitad de un paso). */
    escalar(factor, minimo = 0) { if (!fn) return; const andando = id != null; desarmar(); queda = Math.max(queda * factor, Math.min(queda, minimo)); if (andando) armar(); },
    /** Lo hace ya, aunque esté en pausa. */
    ya() { if (!fn) return; desarmar(); const f = fn; fn = null; f(); },
    vaciar(seguir = true) { desarmar(); clave = null; fn = null; if (seguir) parado = false; },
    /** Fija lo que falta. En pausa puede quedar a 0 sin cerrarse hasta que se siga. */
    poner(ms) { if (!fn) return; const andando = id != null; desarmar(); queda = ms; if (andando) armar(); },
    get pendiente() { return fn != null; },
    get clave() { return clave; },
    get parado() { return parado; },
    get falta() { return Math.max(0, id != null ? queda - (ahora() - desde) : queda); },
  };
}

/** Los puntos del paseo, en píxeles desde la casilla de salida. */
export function puntosDelPaseo(ruta, desde, lado, coordenada) {
  const o = coordenada(desde);
  if (!o || !(lado > 0)) return [];
  const puntos = [[0, 0]];
  for (const pos of ruta ?? []) {
    const c = coordenada(pos);
    if (c) puntos.push([(c.col - o.col) * lado, (c.fila - o.fila) * lado]);
  }
  return puntos;
}

export function crearZargonVivo({ doc, t, coordenada, programar, cancelar, ahora = () => Date.now() }) {
  const reloj = crearReloj({ programar, cancelar, ahora });
  let velocidad = 'normal';
  let paseo = null; // { clave, animacion, inicio de la animación }
  let tiro = null; // el aviso del tiro difícil que está en pantalla: { paso, nodo, acabar }
  let tirada = null; // el paso que se cuenta ahora, si los dados son de un héroe
  let vistoDeMas = 0; // en pausa, lo que ya se han visto quietos esos dados por encima de lo que toca a la velocidad de ahora
  let dadosHasta = 0; // cuándo acaba la escena de contar los dados: se paran, se leen y baja la vida
  let barra = null;
  let btnPausa = null; let btnVel = null; let texto = null; let btnSaltar = null;
  const factor = () => VELOCIDADES[velocidad];

  const boton = (accion, fn) => {
    const b = doc.createElement('button');
    b.setAttribute('type', 'button'); b.setAttribute('data-accion', accion);
    b.addEventListener('click', (ev) => { ev?.stopPropagation?.(); fn(); });
    return b;
  };
  function rotular() {
    if (!barra) return;
    btnPausa.textContent = reloj.parado ? t('zv_reanudar', {}, 'Seguir') : t('zv_pausa', {}, 'Pausa');
    btnPausa.setAttribute('aria-pressed', String(reloj.parado));
    btnVel.textContent = velocidad === 'normal' ? '×1' : '×2';
    btnVel.setAttribute('aria-label', velocidad === 'normal' ? t('zv_normal', {}, 'Velocidad normal. Pulsa para ir más rápido') : t('zv_rapida', {}, 'Velocidad rápida. Pulsa para ir normal'));
    barra.setAttribute('data-parado', String(reloj.parado));
  }
  /** El dibujo del tiro va al paso del reloj: se para, corre más o sigue por donde iba tras un repintado. */
  function acompasarTiro() {
    if (!tiro) return;
    const llevado = RITMO.tiro - reloj.falta / factor();
    for (const a of tiro.nodo.getAnimations?.({ subtree: true }) ?? []) {
      a.playbackRate = 1 / factor();
      if (reloj.parado) a.pause(); else if (a.playState === 'paused') a.play();
      a.currentTime = llevado;
    }
  }
  function alternarPausa() {
    if (reloj.parado) { reloj.seguir(); paseo?.animacion?.play?.(); } else { reloj.parar(); paseo?.animacion?.pause?.(); }
    acompasarTiro();
    rotular();
  }
  function alternarVelocidad() {
    const antes = factor();
    const quietos = (v) => duracionReal(tirada, v) - RITMO.rodar * VELOCIDADES[v];
    const quietosAntes = tirada ? quietos(velocidad) : 0;
    velocidad = velocidad === 'normal' ? 'rapida' : 'normal';
    // los dados que ya ruedan no corren más: el paso no se cierra hasta un poco después de que se paren
    const falta = reloj.falta;
    if (tirada && reloj.pendiente) {
      // tirada de un héroe: lo que les quede por rodar, más el tiempo quieto de la velocidad nueva menos el que ya se ha visto
      const queda = Math.max(0, falta - quietosAntes) + quietos(velocidad) - (Math.max(0, quietosAntes - falta) + vistoDeMas);
      vistoDeMas = Math.max(0, -queda);
      reloj.poner(Math.max(0, queda));
    } else reloj.escalar(factor() / antes, dadosHasta > ahora() ? dadosHasta - ahora() + 400 : 0);
    if (paseo?.animacion) paseo.animacion.playbackRate = (paseo.animacion.playbackRate || 1) * (antes / factor());
    acompasarTiro();
    rotular();
  }
  /** La barra es siempre el mismo nodo: un repintado no le quita el foco a quien va a pulsar «Pausa». */
  function dibujarBarra(mensaje) {
    if (!barra) {
      barra = doc.createElement('div');
      barra.setAttribute('data-zona', 'zargon-vivo');
      barra.setAttribute('role', 'dialog');
      barra.setAttribute('aria-label', t('zargon_titulo', {}, 'Turno de Zargon'));
      texto = doc.createElement('p'); texto.setAttribute('role', 'status');
      const fila = doc.createElement('div'); fila.className = 'zv-botones';
      btnPausa = boton('pausa-zargon', alternarPausa);
      btnSaltar = boton('continuar-escena', () => reloj.ya());
      btnSaltar.textContent = t('zv_saltar', {}, 'Saltar');
      btnVel = boton('velocidad-zargon', alternarVelocidad);
      fila.append(btnPausa, btnSaltar, btnVel);
      barra.append(texto, fila);
    }
    if (texto.textContent !== mensaje) texto.textContent = mensaje;
    rotular();
    return barra;
  }

  /** Pone la ficha a andar. Si la pantalla se repinta a mitad, sigue por donde iba. */
  function pasear(paso, raiz, clave) {
    const ficha = Array.from(raiz.querySelectorAll?.('[data-figura]') ?? []).find((n) => n.getAttribute('data-figura') === String(paso.atacante?.id));
    const casilla = raiz.querySelector?.('.mapa-celda');
    if (!ficha?.animate || !casilla) return;
    const puntos = puntosDelPaseo(paso.ruta, paso.desde, casilla.getBoundingClientRect().width, coordenada);
    if (puntos.length < 2) return;
    const previa = paseo?.clave === clave ? Number(paseo.animacion?.currentTime ?? 0) : 0;
    const ritmo = paseo?.clave === clave ? paseo.animacion?.playbackRate : 1 / factor();
    paseo?.animacion?.cancel?.();
    ficha.setAttribute('data-andando', 'true');
    const animacion = ficha.animate(puntos.map(([x, y]) => ({ transform: `translate(${x}px, ${y}px) scale(1.08)` })),
      { duration: (puntos.length - 1) * (paso.en_vivo === 'heroes' ? RITMO.casillaHeroe : RITMO.casilla), easing: 'linear', fill: 'forwards' });
    animacion.playbackRate = ritmo || 1;
    animacion.currentTime = previa;
    if (reloj.parado) animacion.pause();
    paseo = { clave, animacion };
  }

  return {
    dibujarBarra,
    /** El paso empieza con el aviso del tiro difícil. `acabar` lo quita y echa los dados. */
    apuntar(paso, nodo, acabar) {
      tiro = { paso: paso.id, nodo, acabar };
      nodo.addEventListener('click', () => { if (tiro?.nodo === nodo) reloj.ya(); }); // tocar el aviso es lo mismo que «Saltar»
    },
    /** Encarga el cierre del paso; devuelve true la primera vez que se enseña. */
    ensenar(paso, raiz, alAcabar) {
      const clave = `paso:${paso.id}`;
      const ms = duracionReal(paso, velocidad);
      const esNuevo = reloj.clave !== clave;
      if (paso.en_vivo === 'heroes' && paso.tipo === 'movimiento') reloj.seguir();
      if (paso.tipo === 'movimiento') pasear(paso, raiz, clave);
      const contarPaso = () => {
        if (ms != null) {
          // la velocidad pudo cambiar durante el aviso del tiro difícil
          const encargado = reloj.encargar(clave, duracionReal(paso, velocidad), alAcabar);
          if (encargado) { dadosHasta = paso.dados?.length > 0 ? ahora() + (RITMO.rodar + RITMO.quietos + (bajaVida(paso) ? RITMO.bajarVida : 0)) * factor() : 0; tirada = tiraHeroe(paso) ? paso : null; vistoDeMas = 0; }
          return encargado;
        }
        if (esNuevo) reloj.vaciar(false);
        return esNuevo;
      };
      if (tiro && tiro.paso !== paso.id) tiro = null;
      if (!tiro) return contarPaso();
      if (esNuevo) { tirada = null; dadosHasta = 0; } // mientras se lee el aviso no cuentan los dados
      const { acabar } = tiro;
      const nuevo = reloj.encargar(`tiro:${paso.id}`, RITMO.tiro * factor(), () => { tiro = null; acabar(); contarPaso(); });
      acompasarTiro();
      return nuevo;
    },
    anunciar(clave, alAcabar, ms = RITMO.anuncio) { tirada = null; dadosHasta = 0; return reloj.encargar(`anuncio:${clave}`, ms * factor(), alAcabar); },
    /** ¿Es la primera vez que se dibuja este paso? (para no volver a tirar los dados en un repintado) */
    esNuevo: (paso) => ![`paso:${paso.id}`, `tiro:${paso.id}`].includes(reloj.clave),
    tiradaMovimientoMs: () => duracionTiradaMovimiento(velocidad),
    animacion: () => ({ get rodarMs() { return RITMO.rodar * factor(); }, get quietosMs() { return RITMO.quietos * factor(); }, get pcMs() { return RITMO.bajarVida * factor(); } }),
    parar() { reloj.vaciar(); tiro = null; tirada = null; dadosHasta = 0; paseo?.animacion?.cancel?.(); paseo = null; },
  };
}
