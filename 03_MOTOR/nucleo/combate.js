import { casillasDePieza, nombreCasilla, parseCasilla } from './coordenadas.js';
import { clonar, figuraPorId } from './estado.js';
import { tirarOPedir } from './turno.js';
import { puedePasar } from '../geometria/geometria.js';
import { casillasDelSegmento, lineaDeVision } from '../geometria/vision.js';
import { fraccionVisible } from '../geometria/area_visible.js';
import { tratarDanoRecibido } from './muerte.js';
import { repartirVinculo } from './vinculo.js';
import { ofrecerTonico } from './tonico.js';
import { danoAnulado } from './inmunidad.js';
import { defensaConBotin } from './botin.js';
import { conLastreYAjuste, dadosAlLanzar, dadosExtraDeCerca, devolverEquipo, puedeUsar, valorAtaqueEntrada } from './equipo.js';
import {
  estaInactiva,
  minimoDeModificadores,
  modificadoresDe,
  motivoDeModificadores,
  valorEfectivo,
} from './estados.js';

let continuacionAtaque = null;

function esHeroeOAliado(figura) {
  return figura?.bando === 'heroe' || figura?.bando === 'aliado';
}

function efectosDe(entrada) {
  return Array.isArray(entrada?.efectos) ? entrada.efectos : [];
}

function contieneEfecto(entrada, nombres) {
  return efectosDe(entrada).some((efecto) => {
    if (typeof efecto === 'string') return nombres.includes(efecto);
    if (!efecto || typeof efecto !== 'object') return false;
    return nombres.includes(efecto.tipo) || nombres.includes(efecto.id);
  });
}

export function perfilArma(entrada) {
  const perfil = {
    diagonal: entrada?.ataca_en_diagonal === true
      || contieneEfecto(entrada, ['diagonal', 'ataca_en_diagonal']),
    distancia: entrada?.alcance === 'distancia'
      || contieneEfecto(entrada, ['distancia', 'permite_ataque_a_distancia']),
    arrojadiza: entrada?.arrojadiza === true
      || entrada?.alcance === 'arrojadiza'
      || entrada?.se_pierde_al_usar === true,
    noAdyacente: entrada?.no_adyacente === true,
    alcanceMax: typeof entrada?.alcance_max_casillas === 'number'
      ? entrada.alcance_max_casillas
      : null,
  };
  Object.defineProperties(perfil, {
    rapido: { value: contieneEfecto(entrada, ['ataque_rapido']), enumerable: false },
    antesDeTerminarMovimiento: { value: contieneEfecto(entrada, ['ataca_antes_de_terminar_movimiento']), enumerable: false },
  });
  return perfil;
}

export function encontrarPiezaEquipo(figura, id) {
  if (!figura || !id) return null;
  if (Array.isArray(figura.equipado) && figura.equipado.includes(id)) {
    return { ref: id, equipado: true };
  }
  if (Array.isArray(figura.equipo)) {
    const pieza = figura.equipo.find((item) => (
      (typeof item === 'string' ? item : item?.ref ?? item?.id) === id
    ));
    if (pieza) return pieza;
  }
  return null;
}

/** Arma con la que se quiere atacar, ya comprobada. No la pasa a la mano: eso lo hace `atacar` cuando sabe que llega y que no se lanza. */
export function armaDeAtaque(ctx, figura, accion) {
  // 13/12/2026: «desarmado» (ficha de la hoja de atacar) = sin arma.
  if (accion?.arma === 'desarmado') return null;
  const solicitada = accion?.arma;
  if (solicitada != null && figura?.requisado) ctx.rechazar('equipo_requisado');
  if (solicitada != null && solicitada !== figura?.arma) {
    const pieza = encontrarPiezaEquipo(figura, solicitada);
    if (!pieza) {
      ctx.rechazar('objeto_no_poseido');
    }

    const estaEquipado = (typeof pieza === 'object' && pieza.equipado === true)
      || (Array.isArray(figura?.equipado) && figura.equipado.includes(solicitada));

    // Campo misión 2 (29/11/2026): vale cualquier arma que lleve encima y su clase pueda usar, puesta o en la mochila.
    if (ctx.estado && puedeUsar(ctx.estado, figura, solicitada).ok) return solicitada;
    if (estaEquipado) return solicitada;

    ctx.rechazar('no_puede_equipar');
  }
  return solicitada ?? figura?.arma ?? null;
}

function casillasFigura(figura) {
  if (!figura?.pos) return [];
  return casillasDePieza(figura);
}

function paresDeCasillas(a, b) {
  const pares = [];
  for (const desde of casillasFigura(a)) {
    for (const hacia of casillasFigura(b)) pares.push({ desde, hacia });
  }
  return pares;
}

function distanciaEntre(a, b) {
  const pa = parseCasilla(a);
  const pb = parseCasilla(b);
  if (!pa || !pb) return Infinity;
  return Math.abs(pa.c - pb.c) + Math.abs(pa.r - pb.r);
}

export function contiguas(a, b) {
  return paresDeCasillas(a, b).some(({ desde, hacia }) => distanciaEntre(desde, hacia) === 1);
}

export function enDiagonal(a, b) {
  return paresDeCasillas(a, b).some(({ desde, hacia }) => {
    const pa = parseCasilla(desde);
    const pb = parseCasilla(hacia);
    return pa && pb && Math.abs(pa.c - pb.c) === 1 && Math.abs(pa.r - pb.r) === 1;
  });
}

function cifraVigente(ctx, figura, rol) {
  const nombre = rol === 'ataque_dados' || rol === 'defensa_dados'
    ? rol
    : `${rol}_dados`;
  if (typeof figura?.[nombre] === 'number') return figura[nombre];
  const base = nombre === 'ataque_dados' ? 'ataque' : 'defensa';
  if (figura?.ref) {
    const entrada = ctx.catalogo(figura.ref)
      ?? ctx.catalogo('heroes', figura.ref)
      ?? ctx.catalogo('monstruos', figura.ref)
      ?? ctx.catalogo('efectos_motor', figura.ref);
    const cifra = entrada?.stats?.[base] ?? entrada?.[nombre];
    if (typeof cifra === 'number') return cifra;
  }
  return null;
}

export function dadosEfectivos(ctx, figura, rol) {
  const que = rol === 'ataque_dados' || rol === 'defensa_dados'
    ? rol
    : `${rol}_dados`;
  const vigente = cifraVigente(ctx, figura, que);
  if (vigente == null) return null;
  // 19/12/2026 (M10): quien carga el oro de la mina no puede defenderse (ni con armadura ni con hechizos de defensa).
  const conBotin = que === 'defensa_dados' ? defensaConBotin(ctx.estado, figura) : null;
  if (conBotin !== null) {
    const quedan = Math.min(vigente, conBotin);
    if (quedan < vigente) ctx.emitir({ tipo: 'penalizacion_aplicada', figura: figura.id, que, delta: quedan - vigente, motivo: 'botin', minimo: quedan });
    return quedan;
  }
  if (que === 'ataque_dados' && estaInactiva(ctx.estado, figura)) {
    ctx.rechazar('no_permitido_a_figura');
  }

  const porEstado = Math.max(
    0,
    Math.trunc(valorEfectivo(ctx.estado, figura, que, vigente))
  );
  if (porEstado < vigente) {
    ctx.emitir({
      tipo: 'penalizacion_aplicada',
      figura: figura.id,
      que,
      delta: porEstado - vigente,
      motivo: motivoDeModificadores(ctx.estado, figura, que),
      minimo: minimoDeModificadores(ctx.estado, figura, que),
    });
  }
  // con cifra 0 no hay nada que reducir: ni penalización ni evento (A3c §2)
  if (figura.en_foso !== true || porEstado < 1) return porEstado;

  const minimo = esHeroeOAliado(figura) ? 1 : 0;
  const efectivo = Math.max(minimo, porEstado - 1);
  const evento = {
    tipo: 'penalizacion_aplicada',
    figura: figura.id,
    que,
    delta: efectivo - porEstado,
    motivo: 'foso',
  };
  if (esHeroeOAliado(figura)) evento.minimo = minimo;
  ctx.emitir(evento);
  return efectivo;
}

export function dadosAtaquePorModalidad(ctx, figura, modalidad) {
  // Campo misión 3 (29/11/2026): las cifras por modalidad de la carta (Galaden: 2 a distancia con SU arco) valen con el arma inicial;
  // con un arma comprada que trae su cifra (Ballesta: 3) manda la del arma, ya puesta en ataque_dados por recalcularDados.
  const entradaArma = figura?.arma ? (ctx?.catalogo?.('equipo', figura.arma) ?? ctx?.catalogo?.(figura.arma) ?? null) : null;
  // 23/12/2026 (R12): los artefactos escriben su cifra en `bonus` (Azote de Orcos 2, Filo del Espíritu 3): también manda la suya.
  // 23/12/2026 (R13): y la espada corta inicial de Galaden (2). El «1 cuerpo a cuerpo» de su carta es sin un arma que traiga cifra.
  const perfil = perfilArma(entradaArma);
  if (modalidad === 'distancia' && perfil.arrojadiza && !perfil.distancia) {
    const alLanzar = dadosAlLanzar(ctx?.estado?.datos?.catalogo ?? {}, figura);
    if (alLanzar != null) return dadosEfectivos(ctx, { ...figura, ataque_dados: alLanzar }, 'ataque');
  }
  if (valorAtaqueEntrada(entradaArma) > 0 && figura?.base && Number.isInteger(figura.base.pc_max)) {
    return dadosEfectivos(ctx, figura, 'ataque');
  }
  const deCarta = figura?.ataque_por_modalidad?.[modalidad];
  if (typeof deCarta !== 'number') return dadosEfectivos(ctx, figura, 'ataque');
  // R14 (23/12/2026): el escudo pesado lastra también estas cifras (su carta no distingue), igual que enseña la ficha.
  const catalogo = ctx?.estado?.datos?.catalogo ?? {};
  const extra = modalidad === 'distancia' ? 0 : dadosExtraDeCerca(catalogo, figura);
  return dadosEfectivos(ctx, { ...figura, ataque_dados: conLastreYAjuste(catalogo, figura, deCarta) + extra }, 'ataque');
}

function parejasOrtogonales(a, b) {
  return paresDeCasillas(a, b).filter(({ desde, hacia }) => distanciaEntre(desde, hacia) === 1);
}

function parejasDiagonales(a, b) {
  return paresDeCasillas(a, b).filter(({ desde, hacia }) => {
    const pa = parseCasilla(desde);
    const pb = parseCasilla(hacia);
    return pa && pb && Math.abs(pa.c - pb.c) === 1 && Math.abs(pa.r - pb.r) === 1;
  });
}

// Solo cuentan paredes y puertas cerradas (no figuras, muebles ni rocas) para saber si una esquina está abierta.
function bordeSinPared(estado, desde, hacia) {
  const r = puedePasar(estado, desde, hacia, { figuras: false });
  return r.permitido || !['pared', 'puerta_cerrada', 'fuera_del_tablero', 'no_adyacente'].includes(r.motivo);
}

function esquinaAbierta(estado, desde, hacia) {
  const a = parseCasilla(desde);
  const b = parseCasilla(hacia);
  if (!a || !b) return false;
  return [nombreCasilla(b.c, a.r), nombreCasilla(a.c, b.r)].some((lado) => (
    bordeSinPared(estado, desde, lado) && bordeSinPared(estado, lado, hacia)
  ));
}

function piezaOcupaCasilla(pieza, casilla) {
  return pieza?.pos != null && casillasDePieza(pieza).includes(casilla);
}

function obstaculoAdicionalEnSegmento(estado, desde, hacia, atacante) {
  const interiores = casillasDelSegmento(desde, hacia)
    .filter((casilla) => casilla !== desde && casilla !== hacia);
  return interiores.some((casilla) => (
    // R1 cambiada el 29/11/2026 (campo misión 3): un mueble BAJO (mesa, cofre…) no corta las flechas; uno alto (alacena, biblioteca…) sí,
    // igual que para la línea de visión de los hechizos. Antes cualquier mueble las cortaba y Galaden no podía disparar por encima de una mesa.
    (estado.tablero?.muebles ?? []).some((mueble) => mueble?.altura !== 'bajo' && piezaOcupaCasilla(mueble, casilla))
    || (estado.tablero?.casillas_bloqueadas ?? []).some(
      (bloqueada) => piezaOcupaCasilla(bloqueada, casilla)
    )
    || (estado.figuras ?? []).some((figura) => figura?.id !== atacante?.id
      && figura?.vivo !== false && piezaOcupaCasilla(figura, casilla)
      && (figura.bando === atacante?.bando
        || (esHeroeOAliado(figura) && esHeroeOAliado(atacante))))
  ));
}

function modalidadDeducida(atacante, objetivo, perfil) {
  if (contiguas(atacante, objetivo)) return 'cuerpo_a_cuerpo';
  if (perfil.diagonal && enDiagonal(atacante, objetivo)) return 'diagonal';
  if (perfil.distancia || perfil.arrojadiza) return 'distancia';
  return null;
}

export function evaluarAlcanceAtaque(
  estado,
  atacante,
  objetivo,
  entradaArma,
  modalidadSolicitada
) {
  const perfil = perfilArma(entradaArma);
  const modalidad = modalidadSolicitada ?? modalidadDeducida(atacante, objetivo, perfil);

  if (atacante?.bando === 'monstruo' && modalidad !== 'cuerpo_a_cuerpo') {
    return { ok: false, motivo: 'no_adyacente', modalidad };
  }

  if (modalidad === 'cuerpo_a_cuerpo') {
    if (perfil.noAdyacente) return { ok: false, motivo: 'no_adyacente', modalidad };
    const pareja = parejasOrtogonales(atacante, objetivo).find(({ desde, hacia }) => (
      puedePasar(estado, desde, hacia, { figuras: false }).permitido
    ));
    if (!pareja) return { ok: false, motivo: 'no_adyacente', modalidad };
    return { ok: true, modalidad, ...pareja };
  }

  if (modalidad === 'diagonal') {
    const parejas = perfil.diagonal ? parejasDiagonales(atacante, objetivo) : [];
    if (parejas.length === 0) return { ok: false, motivo: 'no_adyacente', modalidad };
    // 18/12/2026 (regla de la casa): en una esquina con pared se ve medio enemigo y se puede atacar en diagonal; si la esquina
    // está cerrada por los dos lados (una pared tapa una mitad y otra la otra, p. ej. dos salas que se tocan por la punta)
    // no se ve nada y no se puede. Vale si hay al menos un camino en «L» (dos pasos rectos) sin pared ni puerta cerrada.
    const pareja = parejas.find(({ desde, hacia }) => esquinaAbierta(estado, desde, hacia));
    if (!pareja) return { ok: false, motivo: 'sin_linea_de_vision', modalidad };
    return { ok: true, modalidad, ...pareja };
  }

  if (modalidad !== 'distancia') {
    return { ok: false, motivo: 'no_adyacente', modalidad };
  }
  if (!perfil.distancia && !perfil.arrojadiza) {
    return { ok: false, motivo: 'fuera_de_alcance', modalidad };
  }
  if (perfil.noAdyacente && (contiguas(atacante, objetivo) || enDiagonal(atacante, objetivo))) {
    return { ok: false, motivo: 'no_adyacente', modalidad };
  }

  let parejas = paresDeCasillas(atacante, objetivo);
  if (perfil.alcanceMax != null) {
    parejas = parejas.filter(({ desde, hacia }) => (
      distanciaEntre(desde, hacia) <= perfil.alcanceMax
    ));
    if (parejas.length === 0) {
      return { ok: false, motivo: 'fuera_de_alcance', modalidad };
    }
  }

  for (const pareja of parejas) {
    const vision = lineaDeVision(estado, pareja.desde, pareja.hacia, { ignorarFiguras: true });
    if (!vision.visible) continue;
    if (obstaculoAdicionalEnSegmento(estado, pareja.desde, pareja.hacia, atacante)) continue;
    return {
      ok: true,
      modalidad,
      desde: pareja.desde,
      hacia: pareja.hacia,
      visibilidad: {
        tipo: 'visibilidad_calculada',
        desde: pareja.desde,
        hacia: pareja.hacia,
        visible: true,
        bloqueado_por: 'ninguno',
      },
    };
  }
  // Decisión 15/12/2026: un disparo no pasa rozando la punta de una esquina (solo asoma medio cuerpo),
  // aunque un hechizo sí. Se distingue para decírselo al jugador con palabras del juego.
  const medioCuerpo = parejas.some(({ desde, hacia }) => (
    lineaDeVision(estado, desde, hacia, { ignorarFiguras: true, rozarEsquinas: true }).visible
    && !obstaculoAdicionalEnSegmento(estado, desde, hacia, atacante)
  ));
  return { ok: false, motivo: medioCuerpo ? 'medio_cuerpo_tras_esquina' : 'sin_linea_de_vision', modalidad };
}

// R23 (26/12/2026): umbral de área visible del objetivo para considerar medio cuerpo o menos.
const UMBRAL_MEDIO_CUERPO = 0.60;

function sonEnemigos(a, b) {
  if (esHeroeOAliado(a)) return b?.bando === 'monstruo';
  if (a?.bando === 'monstruo') return esHeroeOAliado(b);
  return false;
}

function enemigoEnSegmento(estado, desde, hacia, atacante, objetivo) {
  const interiores = casillasDelSegmento(desde, hacia)
    .filter((casilla) => casilla !== desde && casilla !== hacia);
  const figuras = estado?.figuras ?? [];
  return interiores.some((casilla) => {
    if (piezaOcupaCasilla(atacante, casilla) || piezaOcupaCasilla(objetivo, casilla)) return false;
    return figuras.some((figura) => (
      figura
      && figura !== atacante
      && figura !== objetivo
      && (atacante?.id == null || figura.id !== atacante.id)
      && (objetivo?.id == null || figura.id !== objetivo.id)
      && figura.vivo !== false
      && figura.oculto !== true
      && Boolean(figura.pos)
      && sonEnemigos(atacante, figura)
      && piezaOcupaCasilla(figura, casilla)
    ));
  });
}

/**
 * R23 (26/12/2026): evalúa si un tiro a distancia o arrojado tiene penalización (-1 dado) por enemigo delante o medio cuerpo.
 * Devuelve { resta: 0|1, causas: [] } usando la pareja válida más favorable.
 */
export function dificultadDeTiro(estado, atacante, objetivo, entradaArma) {
  if (!estado || !atacante || !objetivo) return { resta: 0, causas: [] };
  const perfil = perfilArma(entradaArma);
  let parejas = paresDeCasillas(atacante, objetivo);
  if (perfil.alcanceMax != null) {
    parejas = parejas.filter(({ desde, hacia }) => (
      distanciaEntre(desde, hacia) <= perfil.alcanceMax
    ));
  }

  let mejorCausas = null;
  for (const { desde, hacia } of parejas) {
    if (!lineaDeVision(estado, desde, hacia, { ignorarFiguras: true }).visible) continue;
    if (obstaculoAdicionalEnSegmento(estado, desde, hacia, atacante)) continue;

    const causas = [];
    if (enemigoEnSegmento(estado, desde, hacia, atacante, objetivo)) causas.push('enemigo_delante');
    if (fraccionVisible(estado, desde, hacia) <= UMBRAL_MEDIO_CUERPO) causas.push('medio_cuerpo');

    if (mejorCausas === null || causas.length < mejorCausas.length) {
      mejorCausas = causas;
      if (mejorCausas.length === 0) break;
    }
  }

  if (mejorCausas === null || mejorCausas.length === 0) return { resta: 0, causas: [] };
  return { resta: 1, causas: mejorCausas };
}

function contar(dados, resultado) {
  return (dados ?? []).filter(
    (dado) => dado?.dado === 'combate' && dado.resultado === resultado
  ).length;
}

function contextoPendiente(contexto) {
  const copia = {
    atacante: contexto.atacante,
    objetivo: contexto.objetivo,
    arma: contexto.arma ?? null,
    modalidad: contexto.modalidad,
    origen: contexto.origen,
    dadosAtaque: contexto.dadosAtaque,
    dadosDefensa: contexto.dadosDefensa,
    golpes: contexto.golpes ?? 0,
  };
  if (contexto.dadosGastados > 0) copia.dadosGastados = contexto.dadosGastados;
  if (contexto.dadosAparte > 0) copia.dadosAparte = contexto.dadosAparte;
  if (contexto.continuar !== undefined) copia.continuar = clonar(contexto.continuar);
  if (Array.isArray(contexto.pendientes) && contexto.pendientes.length > 0) copia.pendientes = clonar(contexto.pendientes);
  return copia;
}

function resolverAtaque(ctx, contexto, dados) {
  const atacante = figuraPorId(ctx.estado, contexto.atacante);
  const objetivo = figuraPorId(ctx.estado, contexto.objetivo);
  if (!atacante || !objetivo) ctx.rechazar('no_encontrado');

  contexto.golpes = contar(dados, 'calavera');
  if (contexto.golpes === 0) {
    ctx.emitir({
      tipo: 'ataque_resuelto',
      actor: atacante.id,
      objetivo: objetivo.id,
      golpes: 0,
      escudos: 0,
      dano: 0,
    });
    // Ráfaga Arcana (16/12/2026): sin calaveras no hay nada que defender para ninguno de los enemigos atravesados.
    for (const otro of contexto.pendientes ?? []) {
      ctx.emitir({ tipo: 'ataque_resuelto', actor: atacante.id, objetivo: otro.id, golpes: 0, escudos: 0, dano: 0 });
    }
    contexto.pendientes = [];
    finalizarAtaque(ctx, contexto);
    return { suspendido: false };
  }

  if (contexto.dadosDefensa === 0) return resolverDefensa(ctx, contexto, []);
  const tirada = tirarOPedir(ctx, {
    actor: objetivo.id,
    para: 'defensa',
    dados: { combate: contexto.dadosDefensa },
    contexto: contextoPendiente(contexto),
  });
  if (tirada == null) return { suspendido: true };
  return resolverDefensa(ctx, contexto, tirada.dados);
}

function resolverDefensa(ctx, contexto, dados) {
  const atacante = figuraPorId(ctx.estado, contexto.atacante);
  const objetivo = figuraPorId(ctx.estado, contexto.objetivo);
  if (!atacante || !objetivo) ctx.rechazar('no_encontrado');

  const caraEscudo = esHeroeOAliado(objetivo) ? 'escudo_blanco' : 'escudo_negro';
  const escudos = contar(dados, caraEscudo);
  if (ofrecerTonico(ctx, objetivo, contextoPendiente(contexto), { escudos, dados: dados?.length ?? 0 })) return { suspendido: true };
  return cerrarDefensa(ctx, contexto, escudos);
}

/** Defensa ya decidida (con el escudo del Tónico de reflejos si se usó): resultado, daño y lo que siga. */
export function cerrarDefensa(ctx, contexto, escudos) {
  const atacante = figuraPorId(ctx.estado, contexto.atacante);
  const objetivo = figuraPorId(ctx.estado, contexto.objetivo);
  if (!atacante || !objetivo) ctx.rechazar('no_encontrado');
  const dano = Math.max(0, contexto.golpes - escudos);
  ctx.emitir({
    tipo: 'ataque_resuelto',
    actor: atacante.id,
    objetivo: objetivo.id,
    golpes: contexto.golpes,
    escudos,
    dano,
  });
  aplicarDanoDeAtaque(ctx, objetivo, atacante, dano, contexto.arma);
  const siguiente = siguienteDefensor(ctx, contexto);
  if (siguiente) return siguiente;
  finalizarAtaque(ctx, contexto);
  return { suspendido: false };
}

// Ráfaga Arcana (decisión del 16/12/2026): un mismo ataque alcanza a varios enemigos en línea; cada uno tira su
// defensa contra las mismas calaveras. `contexto.pendientes` = [{ id, dadosDefensa }] de los que faltan por defender.
function siguienteDefensor(ctx, contexto) {
  if (!Array.isArray(contexto.pendientes) || contexto.pendientes.length === 0) return null;
  // Si el golpe anterior abrió otra pregunta (p. ej. una reacción a la muerte), la cadena se corta: no se pueden pedir dos tiradas a la vez.
  if (ctx.estado.pendiente != null) { contexto.pendientes = []; return null; }
  while (contexto.pendientes.length > 0) {
    const { id, dadosDefensa } = contexto.pendientes.shift();
    const otro = figuraPorId(ctx.estado, id);
    if (!otro || otro.vivo === false || (otro.pc ?? 1) <= 0) continue;
    contexto.objetivo = otro.id;
    contexto.dadosDefensa = dadosDefensa;
    if (dadosDefensa === 0) return resolverDefensa(ctx, contexto, []);
    const tirada = tirarOPedir(ctx, {
      actor: otro.id,
      para: 'defensa',
      dados: { combate: dadosDefensa },
      contexto: contextoPendiente(contexto),
    });
    if (tirada == null) return { suspendido: true };
    return resolverDefensa(ctx, contexto, tirada.dados);
  }
  return null;
}

/** Dados de ataque que suman ahora mismo los estados de la figura. */
export function dadosDeEstados(estado, figura) {
  return modificadoresDe(estado, figura).reduce((t, m) => t + (m.campo === 'ataque_dados' && m.op === 'suma' && typeof m.valor === 'number' ? m.valor : 0), 0);
}

export function iniciarAtaque(ctx, atacante, objetivo, opciones = {}) {
  const contexto = {
    atacante: atacante.id,
    objetivo: objetivo.id,
    arma: opciones.arma ?? null,
    modalidad: opciones.modalidad,
    origen: opciones.origen ?? 'normal',
    dadosAtaque: opciones.dadosAtaque,
    dadosDefensa: opciones.dadosDefensa,
    golpes: 0,
  };
  if (opciones.dadosAparte > 0) contexto.dadosAparte = opciones.dadosAparte;
  if (opciones.continuar !== undefined) contexto.continuar = clonar(opciones.continuar);
  if (Array.isArray(opciones.pendientes) && opciones.pendientes.length > 0) contexto.pendientes = clonar(opciones.pendientes);

  const declarado = {
    tipo: 'ataque_declarado',
    actor: atacante.id,
    objetivo: objetivo.id,
    modalidad: contexto.modalidad,
    dados_ataque: contexto.dadosAtaque,
  };
  if (contexto.arma != null) declarado.arma = contexto.arma;
  const deEstados = dadosDeEstados(ctx.estado, atacante);
  // La Poción Heroica es para el ataque de la acción: uno especial (habilidad, contraataque) no la gasta.
  ctx.conservarDosAtaques = contexto.origen !== 'normal';
  ctx.emitir(declarado);
  delete ctx.conservarDosAtaques;
  // Al declararlo se gastan los estados de «tu siguiente ataque» (Poción de Fuerza, Valentía): se apunta cuánto daban, para el golpe rápido.
  const gastados = deEstados - dadosDeEstados(ctx.estado, atacante);
  if (gastados > 0) contexto.dadosGastados = gastados;

  if (contexto.dadosAtaque === 0) return resolverAtaque(ctx, contexto, []);
  const tirada = tirarOPedir(ctx, {
    actor: atacante.id,
    para: 'ataque',
    dados: { combate: contexto.dadosAtaque },
    aportadas: opciones.tiradas,
    contexto: contextoPendiente(contexto),
  });
  if (tirada == null) return { suspendido: true };
  return resolverAtaque(ctx, contexto, tirada.dados);
}

export function reanudarAtaque(ctx, pendiente, dados) {
  const contexto = clonar(pendiente?.contexto ?? {});
  if (pendiente?.para === 'ataque') return resolverAtaque(ctx, contexto, dados);
  if (pendiente?.para === 'defensa') return resolverDefensa(ctx, contexto, dados);
  ctx.rechazar('objetivo_invalido');
}

export function aplicarDanoDeAtaque(ctx, objetivo, atacante, dano, arma) {
  // A1: jefes inmunes salvo un arma (Señor de los Brujos) y héroes de piedra (brebaje púrpura): el golpe no hace nada.
  const anulado = dano > 0 ? danoAnulado(ctx.estado, objetivo, { arma: arma ?? undefined }) : null;
  if (anulado) {
    const evento = { tipo: 'dano_anulado', figura: objetivo.id, cantidad: dano, motivo: anulado };
    if (typeof atacante?.ref === 'string' && atacante.ref.length > 0) evento.fuente = atacante.ref;
    ctx.emitir(evento);
    return 0;
  }
  const pcAntes = typeof objetivo.pc === 'number' ? objetivo.pc : 0;
  const cantidad = Math.min(repartirVinculo(ctx, objetivo, Math.max(0, dano)), pcAntes);
  if (cantidad > 0) {
    objetivo.pc = pcAntes - cantidad;
    const evento = {
      tipo: 'dano_infligido',
      figura: objetivo.id,
      cantidad,
      origen: 'ataque',
      pc_antes: pcAntes,
      pc_despues: objetivo.pc,
    };
    if (typeof atacante?.ref === 'string' && atacante.ref.length > 0) evento.fuente = atacante.ref;
    ctx.emitir(evento);

    if (
      objetivo.bando === 'monstruo'
      && typeof objetivo.pc_max === 'number'
      && objetivo.pc_max > 1
      && objetivo.pc > 0
      && objetivo.vivo !== false
    ) {
      objetivo.fichas_calavera = objetivo.pc_max - objetivo.pc;
      ctx.emitir({
        tipo: 'ficha_calavera_colocada',
        figura: objetivo.id,
        total: objetivo.fichas_calavera,
      });
    }
  }
  if ((objetivo.pc ?? 0) <= 0) devolverEquipo(ctx, objetivo);
  tratarDanoRecibido(ctx, objetivo, { origen: 'ataque', atacante: atacante.id });
  return cantidad;
}

export function registrarContinuacionAtaque(fn) {
  continuacionAtaque = typeof fn === 'function' ? fn : null;
}

export function finalizarAtaque(ctx, contexto) {
  if (ctx.estado.turno?.contraataque_de != null) {
    ctx.estado.turno.actor = ctx.estado.turno.contraataque_de;
    delete ctx.estado.turno.contraataque_de;
  }
  if (contexto?.origen === 'normal') {
    const atacante = figuraPorId(ctx.estado, contexto.atacante);
    const entrada = contexto.arma == null ? null : ctx.catalogo(contexto.arma);
    if (atacante?.vivo !== false && perfilArma(entrada).rapido && ctx.estado.turno.doble_ataque?.libre !== true) {
      // El Cinturón del Poder solo suma al primer golpe (R14): el rápido se tira sin ese dado, pero nunca por debajo de 1.
      // Tampoco lleva los dados de una poción o hechizo que valía para un solo ataque.
      const extra = dadosExtraDeCerca(ctx.estado.datos?.catalogo ?? {}, atacante) + (contexto.dadosGastados ?? 0)
        + (contexto.dadosAparte ?? 0); // Aceite de filo y Tinta delatora: el segundo golpe vuelve a contar el suyo al declararse
      const dados = Math.max(Math.min(1, contexto.dadosAtaque), contexto.dadosAtaque - extra);
      ctx.estado.turno.ataque_adicional = { actor: atacante.id, origen: 'ataque_rapido', objetivos_permitidos: 'cualquiera', arma: contexto.arma, dados };
      const deEstados = dadosDeEstados(ctx.estado, atacante); // ya van en `dados`: al atacar solo se suma lo que se añada después
      if (deEstados !== 0) ctx.estado.turno.ataque_adicional.de_estados = deEstados;
      ctx.emitir({ tipo: 'ataque_adicional_concedido', actor: atacante.id, origen: 'ataque_rapido' });
    }
  }
  if (contexto?.continuar === undefined) return;
  if (ctx.estado.pendiente != null) {
    if (!ctx.estado.pendiente.contexto) ctx.estado.pendiente.contexto = {};
    ctx.estado.pendiente.contexto.continuar = clonar(contexto.continuar);
    return;
  }
  if (continuacionAtaque) continuacionAtaque(ctx, clonar(contexto.continuar));
}

