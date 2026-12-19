import { figuraPorId, clonar } from './estado.js';
import { contiguas, dadosEfectivos, evaluarAlcanceAtaque, iniciarAtaque } from './combate.js';
import { parseCasilla, vecina, casillasDePieza, nombreCasilla } from './coordenadas.js';
import { casillasDelSegmento, lineaDeVision } from '../geometria/vision.js';
import { infoGeometria, puedePasar } from '../geometria/geometria.js';
import { resolverEntrada } from './efectos.js';
import { MOTIVO_BOTIN, botinImpideAtacar, sonOfensivos } from './botin.js';

const DIRECCIONES_ORTOGONALES = ['N', 'E', 'S', 'W'];

function objeto(valor) {
  return valor != null && typeof valor === 'object' && !Array.isArray(valor);
}

/**
 * Devuelve la lista de ids de habilidades de una figura.
 */
export function habilidadesDe(catalogo, figura) {
  if (!figura) return [];
  const lista = [];

  const agregar = (ids) => {
    if (!Array.isArray(ids)) return;
    for (const id of ids) {
      if (typeof id === 'string' && id.length > 0 && !lista.includes(id)) {
        lista.push(id);
      }
    }
  };

  if (Array.isArray(figura.habilidades)) {
    agregar(figura.habilidades);
  }

  if (objeto(catalogo)) {
    if (figura.ref) {
      agregar(catalogo.efectos_motor?.[figura.ref]?.habilidades);
      agregar(catalogo.heroes?.[figura.ref]?.habilidades);
    }
    if (figura.id) {
      agregar(catalogo.efectos_motor?.[figura.id]?.habilidades);
      agregar(catalogo.heroes?.[figura.id]?.habilidades);
    }
    if (figura.clase) {
      agregar(catalogo.efectos_motor?.[figura.clase]?.habilidades);
      agregar(catalogo.heroes?.[figura.clase]?.habilidades);
    }

    if (objeto(catalogo.efectos_motor)) {
      for (const [idHab, ent] of Object.entries(catalogo.efectos_motor)) {
        if (ent && ent.clase === 'habilidad' && ent.heroe) {
          if (ent.heroe === figura.ref || ent.heroe === figura.id || ent.heroe === figura.clase) {
            agregar([ent.id ?? idHab]);
          }
        }
      }
    }
  }

  return lista;
}

/**
 * Obtiene la definición de una habilidad del catálogo.
 */
export function obtenerHabilidad(catalogo, id) {
  if (!objeto(catalogo) || typeof id !== 'string') return null;
  const resuelta = resolverEntrada(catalogo, id);
  if (resuelta?.entrada) {
    const entrada = clonar(resuelta.entrada);
    if (resuelta.efectos && resuelta.efectos.length > 0) {
      entrada.efectos = clonar(resuelta.efectos);
    }
    if (resuelta.coste_pm !== undefined) entrada.coste_pm = resuelta.coste_pm;
    if (resuelta.gasta_accion !== undefined) entrada.gasta_accion = resuelta.gasta_accion;
    if (resuelta.objetivos !== undefined) entrada.objetivos = clonar(resuelta.objetivos);
    return entrada;
  }
  return catalogo.efectos_motor?.[id] ?? null;
}

/**
 * Comprueba si una figura puede activar una habilidad dada.
 * Devuelve { ok: true, entrada } o { ok: false, motivo }.
 */
export function puedeActivar(estado, figura, id, opciones = {}) {
  const catalogo = estado?.datos?.catalogo ?? {};
  const tiene = habilidadesDe(catalogo, figura);
  if (!tiene.includes(id)) {
    return { ok: false, motivo: 'no_permitido_a_figura' };
  }

  const entrada = obtenerHabilidad(catalogo, id);
  if (!entrada) {
    return { ok: false, motivo: 'objetivo_invalido' };
  }

  const momento = entrada.momento ?? 'turno_propio';
  if (momento === 'pasiva') {
    return { ok: false, motivo: 'no_permitido_a_figura' };
  }
  if (botinImpideAtacar(estado, figura) && sonOfensivos(entrada.efectos)) {
    return { ok: false, motivo: MOTIVO_BOTIN };
  }

  if (momento === 'defensa') {
    const turno = estado.turno;
    if (turno?.fase !== 'zargon' || turno?.actor === figura.id) {
      return { ok: false, motivo: 'objetivo_invalido' };
    }
    const danoRecibido = turno?.dano_defensa;
    if (danoRecibido > 0) {
      return { ok: false, motivo: 'objetivo_invalido' };
    }
    if (turno?.defensa_total !== undefined && (!turno.defensa_total || turno.defensa_total.defensor !== figura.id)) {
      return { ok: false, motivo: 'objetivo_invalido' };
    }
  } else if (momento === 'tras_matar') {
    const turno = estado.turno;
    if (turno?.fase !== 'heroes') {
      return { ok: false, motivo: 'fuera_de_fase' };
    }
    if (turno?.actor !== figura.id) {
      return { ok: false, motivo: 'no_es_su_turno' };
    }
    const hayMuerto = (estado.figuras ?? []).some(
      (f) => f && f.bando === 'monstruo' && (f.vivo === false || f.pc === 0)
    ) || Boolean(turno?.enemigo_eliminado);
    if (!hayMuerto) {
      return { ok: false, motivo: 'objetivo_invalido' };
    }
  } else {
    // momento turno_propio / tras_mover
    const turno = estado.turno;
    if (turno?.fase !== 'heroes') {
      return { ok: false, motivo: 'fuera_de_fase' };
    }
    if (turno?.actor !== figura.id) {
      return { ok: false, motivo: 'no_es_su_turno' };
    }

    const efectoMov = (entrada.efectos ?? []).find((e) => e?.condicion === 'mover_min');
    if (efectoMov) {
      const minimo = efectoMov.minimo ?? 4;
      const gastadas = turno?.movimiento?.casillas_gastadas ?? 0;
      if (gastadas < minimo) {
        return { ok: false, motivo: 'objetivo_invalido' };
      }
    }
  }

  if (entrada.coste_pm > 0) {
    const pmActual = figura.pm ?? 0;
    if (pmActual < entrada.coste_pm) {
      return { ok: false, motivo: 'pm_insuficientes' };
    }
  }

  if (entrada.gasta_accion === true && estado.turno?.accion_usada === true) {
    return { ok: false, motivo: 'accion_ya_usada' };
  }

  return { ok: true, entrada };
}

function ocupa(pieza, casilla) {
  return pieza?.pos != null && casillasDePieza(pieza).includes(casilla);
}

function figurasEn(estado, casilla, lanzadorId) {
  return (estado.figuras ?? []).filter((figura) => (
    figura?.id !== lanzadorId
    && figura.vivo !== false
    && figura.pos != null
    && casillasDePieza(figura).includes(casilla)
  ));
}

/**
 * Traza la línea de un ataque en una dirección dada.
 * Devuelve { casillas, afectados, detenidoEn, motivoParada }.
 */
export function trazarLineaAtaque(estado, figura, efecto, direccion) {
  if (!figura?.pos || !estado?.datos?.geometria) {
    return { casillas: [], afectados: [], detenidoEn: figura?.pos, motivoParada: 'ninguno' };
  }
  const alcance = efecto.alcance == null ? Infinity : Math.max(0, Number(efecto.alcance) || 0);
  const info = infoGeometria(estado.datos.geometria);
  const casillas = [];
  const afectados = [];
  let actual = figura.pos;
  let detenidoEn;
  let motivoParada = 'ninguno';

  for (let pasos = 0; pasos < alcance; pasos++) {
    const siguiente = vecina(actual, direccion);
    if (!siguiente || !info.dentroDelTablero(siguiente)) {
      detenidoEn = actual;
      motivoParada = 'pared';
      break;
    }

    const paso = puedePasar(estado, actual, siguiente, { figuras: false });
    if (paso.motivo === 'pared' || paso.motivo === 'puerta_cerrada') {
      casillas.push(siguiente);
      detenidoEn = siguiente;
      motivoParada = paso.motivo;
      break;
    }

    const bloqueada = (estado.tablero?.casillas_bloqueadas ?? []).some(
      (pieza) => ocupa(pieza, siguiente)
    );
    if (bloqueada) {
      casillas.push(siguiente);
      detenidoEn = siguiente;
      motivoParada = 'casilla_bloqueada';
      break;
    }

    const muebleAlto = (estado.tablero?.muebles ?? []).some(
      (mueble) => ocupa(mueble, siguiente) && (mueble.altura ?? 'alto') !== 'bajo'
    );
    if (muebleAlto) {
      casillas.push(siguiente);
      detenidoEn = siguiente;
      motivoParada = 'mueble_alto';
      break;
    }

    casillas.push(siguiente);
    const alcanzadas = figurasEn(estado, siguiente, figura.id);
    for (const f of alcanzadas) {
      if (f.bando === 'monstruo' && !afectados.includes(f.id)) {
        afectados.push(f.id);
      }
    }
    if (afectados.length > 0 && efecto.afecta === 'primero') {
      detenidoEn = siguiente;
      motivoParada = 'figura';
      break;
    }
    actual = siguiente;
  }

  if (motivoParada === 'ninguno' && Number.isFinite(alcance)) {
    detenidoEn = casillas.at(-1) ?? figura.pos;
    motivoParada = 'alcance';
  }

  return { casillas, afectados, detenidoEn, motivoParada };
}

// Perfil de «disparo» para elegir el objetivo de un rayo: mismas reglas que una flecha (línea de visión estricta,
// muebles altos y héroes la cortan, no pasa rozando una esquina).
const PERFIL_DISPARO = { alcance: 'distancia' };

/** ¿Puede `figura` apuntar a `objetivo` con un rayo (reglas de disparo)? */
export function puedeApuntarRayo(estado, figura, objetivo) {
  if (!figura?.pos || !objetivo?.pos || objetivo.vivo === false) return { ok: false, motivo: 'objetivo_invalido' };
  if (objetivo.bando !== 'monstruo') return { ok: false, motivo: 'objetivo_invalido' };
  const r = evaluarAlcanceAtaque(estado, figura, objetivo, PERFIL_DISPARO, 'distancia');
  return r?.ok ? { ok: true } : { ok: false, motivo: r?.motivo ?? 'sin_linea_de_vision' };
}

function mcd(a, b) { return b === 0 ? Math.abs(a) : mcd(b, a % b); }

/**
 * Ráfaga Arcana (decisión del 16/12/2026): rayo desde el lanzador hacia el objetivo elegido que sigue en línea recta
 * más allá de él hasta chocar con pared, roca (casilla bloqueada), puerta cerrada, mueble alto u otro héroe/aliado, o el borde.
 * Devuelve las casillas recorridas y los enemigos atravesados por orden.
 */
export function trazarRayo(estado, figura, objetivo) {
  const info = infoGeometria(estado.datos.geometria);
  const o = parseCasilla(figura.pos);
  const t = parseCasilla(objetivo.pos);
  const vacio = { casillas: [], afectados: [], detenidoEn: figura.pos, motivoParada: 'ninguno' };
  if (!o || !t || (o.c === t.c && o.r === t.r)) return vacio;
  const g = mcd(t.c - o.c, t.r - o.r) || 1;
  const pc = (t.c - o.c) / g;
  const pr = (t.r - o.r) / g;
  let k = 1;
  while (info.dentroDelTablero({ c: o.c + pc * (k + 1), r: o.r + pr * (k + 1) })) k++;
  const fin = nombreCasilla(o.c + pc * k, o.r + pr * k);
  const linea = casillasDelSegmento(figura.pos, fin).filter((c) => c !== figura.pos);
  const casillas = [];
  const afectados = [];
  let detenidoEn = figura.pos;
  let motivoParada = 'ninguno';
  for (const casilla of linea) {
    if (!lineaDeVision(estado, figura.pos, casilla, { ignorarFiguras: true }).visible) { motivoParada = 'pared'; break; }
    if ((estado.tablero?.casillas_bloqueadas ?? []).some((pieza) => ocupa(pieza, casilla))) {
      casillas.push(casilla); detenidoEn = casilla; motivoParada = 'casilla_bloqueada'; break;
    }
    if ((estado.tablero?.muebles ?? []).some((m) => ocupa(m, casilla) && (m.altura ?? 'alto') !== 'bajo')) {
      casillas.push(casilla); detenidoEn = casilla; motivoParada = 'mueble_alto'; break;
    }
    const ocupantes = figurasEn(estado, casilla, figura.id);
    if (ocupantes.some((f) => f.bando === 'heroe' || f.bando === 'aliado')) {
      detenidoEn = casilla; motivoParada = 'figura'; break;
    }
    casillas.push(casilla);
    detenidoEn = casilla;
    for (const f of ocupantes) {
      if (f.bando === 'monstruo' && !afectados.includes(f.id)) afectados.push(f.id);
    }
  }
  return { casillas, afectados, detenidoEn, motivoParada };
}

function ejecutarRayo(ctx, figura, efecto, parametros) {
  const objetivo = figuraPorId(ctx.estado, parametros.objetivo);
  const apunta = puedeApuntarRayo(ctx.estado, figura, objetivo);
  if (!apunta.ok) ctx.rechazar(apunta.motivo);
  const { casillas, afectados, detenidoEn, motivoParada } = trazarRayo(ctx.estado, figura, objetivo);
  // El objetivo elegido siempre va primero (una figura grande puede no quedar en el centro de la línea).
  const orden = [objetivo.id, ...afectados.filter((id) => id !== objetivo.id)];
  ctx.emitir({
    tipo: 'proyectil_trazado',
    actor: figura.id,
    desde: figura.pos,
    casillas,
    motivo_parada: motivoParada,
    detenido_en: detenidoEn,
    afectados: orden,
  });
  const base = Number.isInteger(efecto.dados) ? efecto.dados : null;
  const dadosAtaque = (base == null ? dadosEfectivos(ctx, figura, 'ataque') : dadosEfectivos(ctx, { ...figura, ataque_dados: base }, 'ataque')) ?? 2;
  const pendientes = orden.slice(1).map((id) => {
    const otro = figuraPorId(ctx.estado, id);
    return { id, dadosDefensa: dadosEfectivos(ctx, otro, 'defensa') ?? 2 };
  });
  return iniciarAtaque(ctx, figura, objetivo, {
    modalidad: 'distancia',
    origen: 'habilidad',
    dadosAtaque,
    dadosDefensa: dadosEfectivos(ctx, objetivo, 'defensa') ?? 2,
    pendientes,
    tiradas: parametros.tiradas,
    continuar: parametros.continuar,
  });
}

/**
 * Ejecuta la primitiva `ataque_en_linea`.
 */
export function ejecutarAtaqueEnLinea(ctx, figura, efecto, parametros = {}) {
  if (efecto?.modo === 'rayo') return ejecutarRayo(ctx, figura, efecto, parametros);
  let direccion = parametros.direccion;
  const alcance = efecto.alcance == null ? Infinity : Math.max(0, Number(efecto.alcance) || 0);

  if (!DIRECCIONES_ORTOGONALES.includes(direccion)) {
    // Si no se especifica dirección, buscar si hay algún enemigo ortogonal alcanzable
    let mejorDir = null;
    let mejorDist = Infinity;
    for (const dir of DIRECCIONES_ORTOGONALES) {
      let actual = figura.pos;
      for (let dist = 1; dist <= Math.min(alcance, 26); dist++) {
        const sig = vecina(actual, dir);
        if (!sig) break;
        const ocupantes = figurasEn(ctx.estado, sig, figura.id);
        const enemigo = ocupantes.find((f) => f.bando === 'monstruo');
        if (enemigo) {
          if (dist < mejorDist) {
            mejorDist = dist;
            mejorDir = dir;
          }
          break;
        }
        actual = sig;
      }
    }
    direccion = mejorDir ?? 'N';
  }

  const { casillas, afectados, detenidoEn, motivoParada } = trazarLineaAtaque(
    ctx.estado,
    figura,
    efecto,
    direccion
  );

  const evento = {
    tipo: 'proyectil_trazado',
    actor: figura.id,
    desde: figura.pos,
    direccion,
    casillas,
    motivo_parada: motivoParada,
    afectados,
  };
  if (detenidoEn != null) evento.detenido_en = detenidoEn;
  ctx.emitir(evento);

  if (afectados.length > 0) {
    const objetivo = figuraPorId(ctx.estado, afectados[0]);
    if (objetivo) {
      const dadosAtaque = dadosEfectivos(ctx, figura, 'ataque') ?? 2;
      const dadosDefensa = dadosEfectivos(ctx, objetivo, 'defensa') ?? 2;
      return iniciarAtaque(ctx, figura, objetivo, {
        modalidad: 'distancia',
        origen: 'habilidad',
        dadosAtaque,
        dadosDefensa,
        tiradas: parametros.tiradas,
        continuar: parametros.continuar,
      });
    }
  }
}

/**
 * Ejecuta la primitiva `ataque_adicional`.
 */
export function ejecutarAtaqueAdicional(ctx, figura, efecto, opciones = {}) {
  const idHabilidad = opciones.habilidad ?? opciones.entrada?.id ?? efecto.id ?? 'habilidad';

  let objetivosPermitidos;
  if (opciones.objetivo) {
    objetivosPermitidos = [opciones.objetivo];
  } else if (opciones.objetivos) {
    objetivosPermitidos = Array.isArray(opciones.objetivos) ? [...opciones.objetivos] : [opciones.objetivos];
  } else if (efecto.objetivos === 'mismo') {
    const atacantePrevio = ctx.estado.turno?.contraataque_de
      ?? ctx.estado.turno?.defensa_total?.atacante
      ?? (ctx.estado.turno?.fase === 'zargon' ? ctx.estado.turno?.actor : null);
    objetivosPermitidos = atacantePrevio ? [atacantePrevio] : ['mismo'];
  } else if (efecto.objetivos === 'cualquiera') {
    const enemigos = (ctx.estado.figuras ?? [])
      .filter((f) => f && f.bando === 'monstruo' && f.vivo !== false)
      .map((f) => f.id);
    objetivosPermitidos = enemigos.length > 0 ? enemigos : ['cualquiera'];
  } else if (efecto.objetivos === 'mismo_o_adyacente') {
    const adyacentes = (ctx.estado.figuras ?? [])
      .filter((f) => f && f.bando === 'monstruo' && f.vivo !== false && (contiguas(figura, f) || f.id === ctx.estado.turno?.ultimo_enemigo_atacado))
      .map((f) => f.id);
    objetivosPermitidos = adyacentes.length > 0 ? adyacentes : ['mismo_o_adyacente'];
  } else if (Array.isArray(efecto.objetivos)) {
    objetivosPermitidos = [...efecto.objetivos];
  } else {
    objetivosPermitidos = [efecto.objetivos ?? 'cualquiera'];
  }

  const esContraataque = efecto.condicion === 'defensa_total';
  if (esContraataque) {
    if (!ctx.estado.turno.contraataque_de) {
      ctx.estado.turno.contraataque_de = ctx.estado.turno.actor;
    }
    ctx.estado.turno.actor = figura.id;
    delete ctx.estado.turno.defensa_total;
    delete ctx.estado.turno.dano_defensa;
  }

  const origenAtaque = idHabilidad;

  ctx.estado.turno.ataque_adicional = {
    actor: figura.id,
    origen: origenAtaque,
    objetivos_permitidos: objetivosPermitidos,
    inmediato: efecto.inmediato === true,
    devuelve_accion: efecto.devuelve_accion === true || idHabilidad === 'tiro_rapido' || idHabilidad === 'golpe_relampago',
  };

  if (efecto.devuelve_accion === true || opciones.entrada?.devuelve_accion === true || idHabilidad === 'tiro_rapido' || idHabilidad === 'golpe_relampago') {
    ctx.estado.turno.accion_usada = false;
  }

  ctx.emitir({
    tipo: 'ataque_adicional_concedido',
    actor: figura.id,
    origen: origenAtaque,
    objetivos_permitidos: objetivosPermitidos,
    inmediato: efecto.inmediato === true,
  });
}

/**
 * Comprueba si la figura posee la habilidad pasiva atravesar_enemigo.
 */
export function tieneAtravesarEnemigo(catalogo, figura) {
  const ids = habilidadesDe(catalogo, figura);
  for (const id of ids) {
    const entrada = obtenerHabilidad(catalogo, id);
    if (!entrada) continue;
    const efecto = (entrada.efectos ?? []).find((e) => e?.tipo === 'atravesar_enemigo');
    if (efecto) return { entrada, efecto };
  }
  return null;
}
