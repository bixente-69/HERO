import {
  comprobarBando,
  esActorEspecial,
  obtenerFiguraActor,
} from '../nucleo/comprobaciones.js';
import { figuraPorId } from '../nucleo/estado.js';
import {
  aplicarDano,
  reconstruirTrampaPendiente,
  resolverDadosTrampa,
  resolverDestinoTrasTrampa,
  entrarEnCasilla,
} from '../nucleo/trampas.js';
import {
  comprobarMovimientoNoTerminado,
  comprobarTurnoDeFigura,
  gastarMovimiento,
  tirarOPedir,
} from '../nucleo/turno.js';
import { casillasAlcanzables, esDerrumbe, esPasadizo, evaluarRuta, tramosDeSalto, trampaALaVista, trampaEnEspera, trampaSaltable, PASA_SALTO, todosLosDadosPasan } from '../geometria/movimiento.js';
import { elementoPorRef } from '../nucleo/estado.js';
import {
  caducar,
  estaInactiva,
  gastarGuardados,
  puedeAtravesar,
} from '../nucleo/estados.js';
import { resolverDadosEfecto } from '../nucleo/efectos.js';
import { cerrarRescate } from '../nucleo/muerte.js';
import { seguirTrasRescate } from './abandonar_mision.js';
import { casillasDePieza, parseCasilla, vecina } from '../nucleo/coordenadas.js';
import { tieneAtravesarEnemigo } from '../nucleo/habilidades.js';
import { tratarDanoRecibido } from '../nucleo/muerte.js';
import { infoGeometria, puedePasar } from '../geometria/geometria.js';
import { mirarDesde } from './mirar.js';
import { cruceDeUmbral } from '../geometria/umbral.js';

export const tipo = 'mover';
export const tanda = 'A3b';

function esHeroeOAliado(figura) {
  return figura.bando === 'heroe' || figura.bando === 'aliado';
}

function terminaEnFosoAbierto(ctx, figura, ruta) {
  if (!esHeroeOAliado(figura) || !Array.isArray(ruta) || ruta.length === 0) return false;
  const destino = ruta[ruta.length - 1];
  return (ctx.estado.tablero?.trampas ?? []).some((trampa) => {
    if (trampa?.pos !== destino || trampa.desactivada === true
      || (trampa.activada !== true && trampa.ficha !== true) || esPasadizo(ctx.estado, trampa)) return false;
    const entrada = ctx.catalogo(trampa.ref);
    return entrada?.ficha_fisica === true
      && !/bloquead/i.test(String(entrada?.queda_en_tablero ?? ''));
  });
}

/**
 * R16: un derrumbe no cierra el paso, tampoco con un compañero encima: se tira y se sigue. Para parar ahí un momento a tirar, el tramo
 * se evalúa sin contar a quien está en esa casilla (la ruta entera ya se dio por buena con todos puestos).
 */
function estadoParaTirar(estado, figura, casilla, haySiguiente) {
  if (!haySiguiente || !(estado.tablero.trampas ?? []).some((t) => t?.pos === casilla && esDerrumbe(t))) return estado;
  return { ...estado, figuras: estado.figuras.filter((f) => f?.id === figura.id || !f?.pos || f.vivo === false || !casillasDePieza(f).includes(casilla)) };
}

function primeraTrampaActiva(estado, figura, ruta) {
  if (!esHeroeOAliado(figura)) return -1;
  const trampas = estado.tablero.trampas ?? [];
  return ruta.findIndex((casilla) => trampas.some(
    (trampa) => trampa?.pos === casilla && trampa.desactivada !== true && !trampaEnEspera(estado, trampa)
  ));
}

function emitirAtravesadas(ctx, figura, evaluacion, soloEspeciales) {
  for (const paso of evaluacion.casillas) {
    for (const id of paso.atraviesa) {
      const evento = {
        tipo: 'figura_atravesada',
        actor: figura.id,
        figura: id,
        en: paso.pos,
      };
      const metodoEspecial = paso.metodosAtravesar?.[id];
      if (soloEspeciales !== (metodoEspecial != null)) continue;
      if (metodoEspecial) evento.metodo = metodoEspecial;
      else if (esHeroeOAliado(figura)) evento.metodo = 'paso_de_heroes';
      ctx.emitir(evento);
    }
  }
}

function direccionDePaso(desde, hacia) {
  const pa = parseCasilla(desde);
  const pb = parseCasilla(hacia);
  if (!pa || !pb) return null;
  if (pb.c > pa.c) return 'E';
  if (pb.c < pa.c) return 'W';
  if (pb.r > pa.r) return 'S';
  if (pb.r < pa.r) return 'N';
  return null;
}

function direccionOpuesta(dir) {
  switch (dir) {
    case 'N': return 'S';
    case 'S': return 'N';
    case 'E': return 'W';
    case 'W': return 'E';
    default: return null;
  }
}

function casillaLibreParaEmpujar(estado, origen, destino, enemigoId) {
  const geom = estado.datos?.geometria;
  const info = geom ? infoGeometria(geom) : null;
  const p = parseCasilla(destino);
  if (!p || (info && !info.dentroDelTablero(p))) return false;

  const paso = puedePasar(estado, origen, destino, { figuras: false });
  if (!paso.permitido) return false;

  const bloqueada = (estado.tablero?.casillas_bloqueadas ?? []).some(
    (cb) => casillasDePieza(cb).includes(destino)
  );
  if (bloqueada) return false;

  const mueble = (estado.tablero?.muebles ?? []).some(
    (m) => casillasDePieza(m).includes(destino)
  );
  if (mueble) return false;

  const figuraViva = (estado.figuras ?? []).some(
    (f) => f && f.id !== enemigoId && f.vivo !== false && f.pos && casillasDePieza(f).includes(destino)
  );
  if (figuraViva) return false;

  return true;
}

function evaluarRutaConCarga(estado, idFigura, ruta, tieneCarga) {
  if (!tieneCarga || !Array.isArray(ruta) || ruta.length === 0) {
    return evaluarRuta(estado, idFigura, ruta);
  }

  const figuras = estado.figuras ?? [];
  const destino = ruta[ruta.length - 1];
  const ocupanteFinal = figuras.find(
    (f) => f && f.id !== idFigura && f.vivo !== false && f.pos && casillasDePieza(f).includes(destino)
  );
  if (ocupanteFinal) {
    return { ok: false, motivo: 'casilla_ocupada' };
  }

  const intermedias = ruta.slice(0, -1);
  const figurasModificadas = figuras.map((f) => {
    if (f && f.bando === 'monstruo' && f.pos && intermedias.includes(f.pos)) {
      return { ...f, bando: 'aliado' };
    }
    return f;
  });
  const estadoTemp = { ...estado, figuras: figurasModificadas };
  const res = evaluarRuta(estadoTemp, idFigura, ruta);
  if (!res.ok) return res;
  for (const paso of res.casillas ?? []) {
    for (const f of figuras) {
      if (f && f.bando === 'monstruo' && f.pos && casillasDePieza(f).includes(paso.pos)) {
        if (!paso.metodosAtravesar) paso.metodosAtravesar = {};
        paso.metodosAtravesar[f.id] = 'carga_imparable';
      }
    }
  }
  return res;
}

/**
 * 11/12/2026 (reglas de la casa): una ruta de héroe que CRUZA trampas a la vista (sin terminar en ellas) se recorre hasta la
 * casilla de antes del tramo y ahí se tira para saltar/esquivar: 2^n − 1 dados de combate por n trampas seguidas; una calavera falla.
 * Si sale bien, cruza (cada trampa cuesta 1 casilla) y sigue la ruta. Si falla, pierde 1 PC, se queda delante de la trampa y
 * se acaba su movimiento (para seguir en esa dirección tendrá que volver a intentarlo).
 */
function primerTramoDeSalto(ctx, figura, ruta) {
  if (!esHeroeOAliado(figura)) return null;
  const analisis = tramosDeSalto(ctx.estado, figura, ruta);
  if (analisis.error) ctx.rechazar(analisis.error);
  const tramo = analisis.tramos[0];
  if (!tramo) return null;
  // Solo si no hay antes una trampa oculta (esa se dispara al pisarla, como siempre)
  const oculta = primeraTrampaActiva(ctx.estado, figura, ruta);
  if (oculta >= 0 && oculta < tramo.inicio) return null;
  return tramo;
}

// 15/12/2026 (M06, Galaden; opción A del usuario): si hay compañeros en las casillas de justo antes de la trampa, el héroe despega
// desde la última casilla LIBRE: los cruza junto con el tramo si sale bien y, si falla, se queda en esa casilla libre.
function casillaOcupadaPorOtro(estado, figura, casilla) {
  return (estado.figuras ?? []).some(
    (f) => f && f.id !== figura.id && f.vivo !== false && f.pos && casillasDePieza(f).includes(casilla)
  );
}

function ejecutarConSalto(ctx, figura, ruta, tramo) {
  let despegue = tramo.inicio; // nº de casillas de la ruta que se recorren andando antes de tirar
  while (despegue > 0 && casillaOcupadaPorOtro(ctx.estado, figura, ruta[despegue - 1])) despegue -= 1;
  if (despegue > 0) {
    ejecutarRuta(ctx, figura, ruta.slice(0, despegue), { sinFinal: true });
    const mov = ctx.estado.turno.movimiento;
    if (ctx.estado.pendiente != null || figura.vivo === false || !(figura.pc > 0)
      || mov.estado === 'terminado' || figura.pos !== ruta[despegue - 1]) return;
  }
  const contexto = {
    trampa: tramo.trampas[0],
    trampas: [...tramo.trampas],
    en_ruta: true,
    ruta: ruta.slice(despegue),
  };
  if (tramo.inicio > despegue) contexto.previas = tramo.inicio - despegue;
  const resultado = tirarOPedir(ctx, {
    actor: figura.id,
    para: 'salto',
    dados: { movimiento: tramo.dados },
    contexto,
  });
  if (resultado) resolverSaltoEnRuta(ctx, figura, contexto, resultado.dados);
}

export function resolverSaltoEnRuta(ctx, figura, contexto, dados) {
  const trampas = (contexto.trampas ?? [contexto.trampa]).filter((id) => id != null);
  // `previas`: casillas de compañeros que se cruzan antes del tramo (ver ejecutarConSalto); cuentan como parte del salto.
  const n = trampas.length + (Number.isInteger(contexto.previas) && contexto.previas > 0 ? contexto.previas : 0);
  const ruta = Array.isArray(contexto.ruta) ? contexto.ruta : [];
  const primera = elementoPorRef(ctx.estado.tablero.trampas, trampas[0]);
  if (!primera || ruta.length <= n) ctx.rechazar('no_encontrado');
  const fallo = !todosLosDadosPasan(dados, PASA_SALTO);
  ctx.emitir({
    tipo: 'salto_resuelto',
    actor: figura.id,
    trampa: primera.id,
    exito: !fallo,
    destino: ruta[n],
    casillas_gastadas: fallo ? 0 : n,
    pasa_con: PASA_SALTO,
  });

  if (fallo) {
    aplicarDano(ctx, figura, 1, primera);
    const mov = ctx.estado.turno.movimiento;
    mov.restante = 0;
    mov.estado = 'terminado';
    if (figura.pc > 0) {
      ctx.emitir({ tipo: 'movimiento_detenido', actor: figura.id, en: figura.pos, motivo: 'trampa', nota: 'salto_fallido' });
    }
    if (ctx.estado.pendiente == null) finalizarMovimientoConEstado(ctx, figura);
    return;
  }

  // Cruza el tramo de trampas sin dispararlas (1 casilla cada una)
  const tramo = ruta.slice(0, n);
  const desde = figura.pos;
  figura.pos = tramo[n - 1];
  if (figura.en_foso === true) figura.en_foso = false;
  gastarMovimiento(ctx, n);
  ctx.emitir({
    tipo: 'movimiento_realizado',
    actor: figura.id,
    desde,
    hasta: figura.pos,
    ruta: tramo,
    gastadas: n,
    restante: ctx.estado.turno.movimiento.restante,
  });
  for (const casilla of tramo) {
    entrarEnCasilla(ctx, figura, casilla, { causa: 'entrada', activarTrampas: false });
    const posFinal = figura.pos;
    figura.pos = casilla;
    try { mirarDesde(ctx, figura.id, casilla); } finally { figura.pos = posFinal; }
  }
  ejecutarRuta(ctx, figura, ruta.slice(n));
  if (ctx.estado.pendiente == null) finalizarMovimientoConEstado(ctx, figura);
}

export function ejecutarRuta(ctx, figura, ruta, opciones = {}) {
  if (!Array.isArray(ruta) || ruta.length === 0) return;
  if (opciones.sinFinal !== true) {
    const tramoSalto = primerTramoDeSalto(ctx, figura, ruta);
    if (tramoSalto) {
      ejecutarConSalto(ctx, figura, ruta, tramoSalto);
      return;
    }
  }
  const tieneCarga = tieneAtravesarEnemigo(ctx.estado.datos?.catalogo, figura);
  const indiceTrampa = primeraTrampaActiva(ctx.estado, figura, ruta);
  const recorrida = indiceTrampa >= 0 ? ruta.slice(0, indiceTrampa + 1) : [...ruta];
  const restante = indiceTrampa >= 0 ? ruta.slice(indiceTrampa + 1) : [];
  const paraTirar = estadoParaTirar(ctx.estado, figura, recorrida[recorrida.length - 1], restante.length > 0);
  const evaluacion = evaluarRutaConCarga(paraTirar, figura.id, recorrida, Boolean(tieneCarga));
  if (!evaluacion.ok) ctx.rechazar(evaluacion.motivo, evaluacion.detalle);

  const desde = figura.pos;
  figura.pos = recorrida[recorrida.length - 1];
  if (figura.en_foso === true) figura.en_foso = false;
  gastarMovimiento(ctx, evaluacion.coste);
  // Los efectos de niebla/roca anuncian la figura atravesada antes del resumen
  // de movimiento (contrato MAGIA-C28); el paso normal de aliados conserva A3b.
  emitirAtravesadas(ctx, figura, evaluacion, true);

  // Procesar carga imparable en casillas intermedias
  if (tieneCarga) {
    const efectoCarga = tieneCarga.efecto ?? { dano: 1, empuja: 1 };
    let desdePaso = desde;
    for (let i = 0; i < recorrida.length - 1; i++) {
      const haciaPaso = recorrida[i];
      const enemigo = (ctx.estado.figuras ?? []).find(
        (f) => f && f.bando === 'monstruo' && f.vivo !== false && f.pos && casillasDePieza(f).includes(haciaPaso)
      );
      if (enemigo) {
        const dir = direccionDePaso(desdePaso, haciaPaso);
        const dirDetras = direccionOpuesta(dir);
        const casillaDetras = dirDetras ? vecina(haciaPaso, dirDetras) : null;
        if (casillaDetras && casillaLibreParaEmpujar(ctx.estado, haciaPaso, casillaDetras, enemigo.id)) {
          const posAntes = enemigo.pos;
          enemigo.pos = casillaDetras;
          ctx.emitir({
            tipo: 'figura_empujada',
            figura: enemigo.id,
            desde: posAntes,
            hasta: casillaDetras,
          });
        }

        const dano = efectoCarga.dano ?? 1;
        const pcAntes = enemigo.pc ?? 0;
        const pcDespues = Math.max(0, pcAntes - dano);
        enemigo.pc = pcDespues;
        const evDano = {
          tipo: 'dano_infligido',
          figura: enemigo.id,
          cantidad: dano,
          origen: 'habilidad',
          pc_antes: pcAntes,
          pc_despues: pcDespues,
        };
        if (typeof figura?.ref === 'string' && figura.ref.length > 0) evDano.fuente = figura.ref;
        ctx.emitir(evDano);
        tratarDanoRecibido(ctx, enemigo, { origen: 'habilidad', atacante: figura.id });
      }
      desdePaso = haciaPaso;
    }
  }

  ctx.emitir({
    tipo: 'movimiento_realizado',
    actor: figura.id,
    desde,
    hasta: figura.pos,
    ruta: recorrida,
    gastadas: evaluacion.coste,
    restante: ctx.estado.turno.movimiento.restante,
  });
  emitirAtravesadas(ctx, figura, evaluacion, false);

  if (!esHeroeOAliado(figura)) {
    finalizarMovimientoConEstado(ctx, figura);
    return;
  }
  let resultado = { detenido: false, suspendido: false, continuar: false };
  for (let i = 0; i < recorrida.length; i++) {
    const esUltima = i === recorrida.length - 1;
    resultado = entrarEnCasilla(ctx, figura, recorrida[i], {
      causa: 'entrada',
      rutaRestante: esUltima ? restante : [],
    });
    // A8l (decisión 50): el héroe mira desde CADA casilla del recorrido, no solo desde la última.
    // La figura ya tiene la posición final; se la coloca un instante en la casilla del paso para mirar desde ahí.
    const posFinal = figura.pos;
    figura.pos = recorrida[i];
    try { mirarDesde(ctx, figura.id, recorrida[i]); } finally { figura.pos = posFinal; }
  }
  if (resultado.continuar && restante.length > 0) ejecutarRuta(ctx, figura, restante);
  if (ctx.estado.pendiente == null) finalizarMovimientoConEstado(ctx, figura);
}

export function aplicar(ctx, accion) {
  if (esActorEspecial(accion.actor)) ctx.rechazar('no_permitido_a_figura');
  const figura = obtenerFiguraActor(ctx);
  comprobarBando(ctx, figura, ['heroe', 'aliado', 'monstruo', 'pnj']);
  if (estaInactiva(ctx.estado, figura)) ctx.rechazar('no_permitido_a_figura');
  comprobarTurnoDeFigura(ctx, figura);

  const tieneCarga = tieneAtravesarEnemigo(ctx.estado.datos?.catalogo, figura);
  const evaluacion = evaluarRutaConCarga(ctx.estado, figura.id, accion.ruta, Boolean(tieneCarga));
  if (!evaluacion.ok && evaluacion.motivo === 'ruta_invalida') {
    ctx.rechazar('ruta_invalida', evaluacion.detalle);
  }
  comprobarMovimientoNoTerminado(ctx);
  const restante = ctx.estado.turno.movimiento.restante;
  if (restante <= 0 || accion.ruta.length > restante) {
    ctx.rechazar('sin_movimiento');
  }
  if (!evaluacion.ok) ctx.rechazar(evaluacion.motivo, evaluacion.detalle);
  if (terminaEnFosoAbierto(ctx, figura, accion.ruta)) ctx.rechazar('foso_abierto');

  const indiceTrampa = primeraTrampaActiva(ctx.estado, figura, accion.ruta);
  // 12/12/2026 (Melar): una trampa a la vista que se salta NO es una parada; si un compañero está encima, se pasa por encima.
  const trampaEnIndice = indiceTrampa >= 0
    ? (ctx.estado.tablero.trampas ?? []).find((t) => t?.pos === accion.ruta[indiceTrampa] && t.desactivada !== true)
    : null;
  const seSalta = esHeroeOAliado(figura) && trampaALaVista(trampaEnIndice) && trampaSaltable(ctx.estado, trampaEnIndice);
  if (indiceTrampa >= 0 && indiceTrampa < accion.ruta.length - 1 && !seSalta) {
    const prefijo = evaluarRutaConCarga(
      estadoParaTirar(ctx.estado, figura, accion.ruta[indiceTrampa], true),
      figura.id,
      accion.ruta.slice(0, indiceTrampa + 1),
      Boolean(tieneCarga)
    );
    if (!prefijo.ok) ctx.rechazar(prefijo.motivo, prefijo.detalle);
  }

  if (esHeroeOAliado(figura)) {
    const analisis = tramosDeSalto(ctx.estado, figura, accion.ruta);
    if (analisis.error) ctx.rechazar(analisis.error);
  }

  const cruce = cruceDeUmbral(ctx.estado, figura.pos, accion.ruta);
  if (cruce.indice >= 0) {
    cruzarUmbral(ctx, figura, accion.ruta, cruce.puerta);
    return;
  }
  ejecutarRuta(ctx, figura, accion.ruta);
  if (ctx.estado.pendiente == null) finalizarMovimientoConEstado(ctx, figura);
}

// 18/12/2026 (M10 «El Castillo Misterioso», regla de la casa): la puerta-umbral traslada al CRUZARLA, no al abrirla. Cruzarla es
// siempre el último paso de la ruta (lo exige evaluarRuta): se anda hasta delante de la puerta, el cruce cuesta 1 casilla y se anuncia
// con `puerta_cruzada`; el momento de la misión hace el salto y la figura conserva lo que le quede de movimiento. Al otro lado suele
// haber roca, así que la figura no llega a pisarla. Queda apuntado que ya ha cruzado su umbral de este turno (solo uno por turno).
function cruzarUmbral(ctx, figura, ruta, puerta) {
  const delante = ruta.length > 1 ? ruta[ruta.length - 2] : figura.pos;
  if (ruta.length > 1) {
    ejecutarRuta(ctx, figura, ruta.slice(0, -1));
    if (ctx.estado.pendiente != null) return;
  }
  const mov = ctx.estado.turno.movimiento;
  if (figura.vivo !== false && figura.pc > 0 && figura.pos === delante && mov.estado !== 'terminado' && mov.restante > 0) {
    gastarMovimiento(ctx, 1);
    mov.umbral_cruzado = true;
    ctx.emitir({ tipo: 'puerta_cruzada', actor: figura.id, puerta: puerta.id, en: figura.pos });
  }
  finalizarMovimientoConEstado(ctx, figura);
}

function estaEnCasillaBloqueada(estado, figura) {
  return (estado.tablero?.casillas_bloqueadas ?? []).some(
    (bloqueada) => casillasDePieza(bloqueada).includes(figura.pos)
  );
}

function finalizarMovimientoConEstado(ctx, figura) {
  const atravesar = puedeAtravesar(ctx.estado, figura);
  if (atravesar.paredes && estaEnCasillaBloqueada(ctx.estado, figura)) {
    if (!Array.isArray(figura.estados)) figura.estados = [];
    if (!figura.estados.some((estado) => estado?.ref === 'atrapada')) {
      figura.estados.push({ ref: 'atrapada' });
    }
  }
  caducar(ctx, 'movimiento', figura);
  // 09/12/2026: «A través de la Roca» (y lo que deja atravesar) vale para TODO el movimiento: se gasta al acabarlo,
  // no tras el primer tramo (antes el héroe se quedaba en la primera casilla). El resto se gasta como siempre.
  const movimiento = ctx.estado.turno?.movimiento;
  const terminado = !movimiento || movimiento.estado === 'terminado' || !(movimiento.restante > 0);
  gastarGuardados(ctx, figura, { conservarAtravesar: !terminado });
}

/**
 * R16: quien se salva (poción o hechizo) de un derrumbe que lo dejó a 0 sigue la ruta que llevaba. Si algo nuevo la cierra, se queda
 * donde está y puede moverse con lo que le quede.
 */
export function seguirRutaTrasRescate(ctx, figura, ruta) {
  if (!Array.isArray(ruta) || ruta.length === 0) return;
  const carga = tieneAtravesarEnemigo(ctx.estado.datos?.catalogo, figura);
  if (!evaluarRutaConCarga(ctx.estado, figura.id, ruta, Boolean(carga)).ok) return;
  ejecutarRuta(ctx, figura, ruta);
  if (ctx.estado.pendiente == null) finalizarMovimientoConEstado(ctx, figura);
}

function resolverTrampaDados(ctx, { pendiente, dados }) {
  if (
    pendiente?.contexto?.tipo === 'resistencia'
    || pendiente?.contexto?.tipo === 'efecto_dados'
  ) {
    resolverDadosEfecto(ctx, { pendiente, dados });
    const rescate = pendiente.contexto.rescate; // la cura que salva a un héroe a 0, tirada en la mesa
    if (rescate && ctx.estado.pendiente == null) {
      cerrarRescate(ctx, figuraPorId(ctx.estado, pendiente.actor), rescate);
      seguirTrasRescate(ctx, rescate.contexto);
    }
    return;
  }
  const figura = figuraPorId(ctx.estado, pendiente.actor);
  if (!figura) ctx.rechazar('no_encontrado');
  const contexto = pendiente.contexto ?? {};
  const trampa = reconstruirTrampaPendiente(ctx, contexto);
  if (!trampa) ctx.rechazar('no_encontrado');
  const resultado = resolverDadosTrampa(ctx, figura, trampa, dados, {
    causa: contexto.causa,
    rutaRestante: contexto.rutaRestante,
    danoAplicado: contexto.danoAplicado,
    detencionEmitida: contexto.detencionEmitida,
  });
  if (resultado.continuar && contexto.rutaRestante?.length > 0) {
    ejecutarRuta(ctx, figura, contexto.rutaRestante);
  }
  if (ctx.estado.pendiente == null) finalizarMovimientoConEstado(ctx, figura);
}

export const resolutores = {
  trampa_dados: resolverTrampaDados,
  destino_tras_trampa: resolverDestinoTrasTrampa,
};

function actorDe(accion) {
  return typeof accion === 'string' ? accion : accion?.actor;
}

function puedeMover(estado, actor) {
  const figura = figuraPorId(estado, actor);
  if (!figura || figura.vivo === false || !figura.pos) return false;
  if (estaInactiva(estado, figura)) return false;
  if (!['heroe', 'aliado', 'monstruo', 'pnj'].includes(figura.bando)) return false;
  if (figura.bando === 'heroe' || figura.bando === 'aliado') {
    if (estado?.turno?.fase !== 'heroes' || estado?.turno?.actor !== actor) return false;
  } else if (estado?.turno?.fase !== 'zargon' || estado?.turno?.actor !== actor) {
    return false;
  }
  const movimiento = estado?.turno?.movimiento;
  return movimiento?.estado !== 'terminado'
    && movimiento?.restante > 0
    && casillasAlcanzables(estado, actor).casillas.length > 0;
}

// La plantilla lleva una ruta de ejemplo (la más corta hasta la casilla alcanzable más cercana) para que `accionesPosibles` pueda decir si mover está
// habilitado; la pantalla elige la ruta real con `casillasAlcanzables`.
export function plantillas(estado, actor) {
  if (!puedeMover(estado, actor)) return [];
  const primera = casillasAlcanzables(estado, actor).casillas[0];
  return [{ tipo, actor, ruta: [...primera.ruta] }];
}

export function objetivos(estado, accion) {
  const actor = actorDe(accion);
  if (!puedeMover(estado, actor)) return [];
  return casillasAlcanzables(estado, actor).casillas.map((item) => item.pos);
}
