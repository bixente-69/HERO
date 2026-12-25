import { compararCasillas, ORDEN_DIRECCIONES, vecina } from './coordenadas.js';
import { ejecutarGancho } from './nucleo.js';
import { elementoPorRef, entradaCatalogo, figuraPorId } from './estado.js';
import { terminarTurnoHeroe, tirarOPedir } from './turno.js';
import { puedePasar, salaDe } from '../geometria/geometria.js';
import { revelar } from '../geometria/niebla.js';
import { esDerrumbe, trampaEnEspera } from '../geometria/movimiento.js';
import { itemsEquipados } from './equipo.js';
import { repartirVinculo } from './vinculo.js';

// R16 (24/12/2026, M13): el derrumbe se tira con 1 dado rojo y hiere con 4 o más; con el Yelmo puesto, solo con un 6.
export const DERRUMBE_HIERE = 4;
export const DERRUMBE_HIERE_CON_YELMO = 6;

function numeroNoNegativo(valor) {
  return typeof valor === 'number' && Number.isFinite(valor) && valor >= 0
    ? valor
    : 0;
}

/** Perfil de la trampa según su carta; `trampa` (la del tablero) es necesaria si la misión le da una regla propia. */
export function perfilTrampa(entrada, trampa = null) {
  if (esDerrumbe(trampa)) {
    return {
      pcFijo: 0, dados: 0, terminaTurno: false, ficha: false, bloquea: false, desaparece: false,
      desactivable: /^s[ií]/i.test(String(entrada?.desactivable ?? '')), saltable: 'no', efectoEnTexto: false, derrumbe: true,
    };
  }
  const pcFijo = numeroNoNegativo(entrada?.dano?.pc_fijo);
  const dados = numeroNoNegativo(entrada?.dano?.dados_combate);
  const textoSalto = String(entrada?.saltable ?? '');
  let saltable = 'antes_de_activar';
  if (/^no\b/i.test(textoSalto)) saltable = 'no';
  else if (/despu[eé]s de activ/i.test(textoSalto)) saltable = 'siempre';

  return {
    pcFijo,
    dados,
    terminaTurno: entrada?.dano?.termina_turno === true,
    ficha: entrada?.ficha_fisica === true,
    bloquea: /bloquead/i.test(String(entrada?.queda_en_tablero ?? '')),
    // «Nada: la trampa desaparece para siempre»: se elimina del estado al activarse (lanza); las demás sin ficha (cofre, terrenos…) se quedan marcadas como activadas
    // C1: también las de un solo uso («se agota», la estalactita): cae sobre el primero y la casilla queda libre.
    desaparece: /desaparece|se agota/i.test(String(entrada?.queda_en_tablero ?? '')),
    desactivable: /^s[ií]/i.test(String(entrada?.desactivable ?? '')),
    saltable,
    efectoEnTexto: pcFijo === 0 && dados === 0,
  };
}

function esHeroeOAliado(figura) {
  return figura?.bando === 'heroe' || figura?.bando === 'aliado';
}

function motivoDeTrampa(perfil) {
  if (perfil.bloquea) return 'bloque_movedizo';
  if (perfil.ficha) return 'foso';
  return 'trampa';
}

function entradaDeTrampa(ctx, trampa) {
  return trampa?.ref == null ? null : ctx.catalogo(trampa.ref);
}

export function aplicarDano(ctx, figura, n, trampa) {
  const total = numeroNoNegativo(n);
  if (total <= 0) return 0;
  const cantidad = repartirVinculo(ctx, figura, total);
  if (cantidad <= 0) return total; // el vínculo se lo lleva entero, pero la trampa le ha dado: su turno acaba igual
  const pcAntes = numeroNoNegativo(figura.pc);
  const pcDespues = Math.max(0, pcAntes - cantidad);
  figura.pc = pcDespues;
  ctx.emitir({
    tipo: 'dano_infligido',
    figura: figura.id,
    cantidad,
    origen: 'trampa',
    fuente: trampa.ref,
    pc_antes: pcAntes,
    pc_despues: pcDespues,
  });
  ejecutarGancho('despuesDeDano', ctx, figura, {
    origen: 'trampa',
    trampa,
  });
  return total;
}

function detenerMovimiento(ctx, figura, perfil) {
  const movimiento = ctx.estado.turno.movimiento;
  movimiento.restante = 0;
  movimiento.estado = 'terminado';
  if (perfil.ficha && !perfil.bloquea) figura.en_foso = true;
  ctx.emitir({
    tipo: 'movimiento_detenido',
    actor: figura.id,
    en: figura.pos,
    motivo: motivoDeTrampa(perfil),
  });
}

export function destinosTrasBloque(ctx, figura, trampa) {
  const opciones = [];
  const origen = trampa.pos;
  for (const direccion of ORDEN_DIRECCIONES) {
    const destino = vecina(origen, direccion);
    if (destino == null) continue;
    const paso = puedePasar(ctx.estado, origen, destino, {
      figuras: true,
      figura: figura.id,
    });
    if (paso.permitido) opciones.push(destino);
  }
  opciones.sort(compararCasillas);
  return opciones;
}

function ponerPendienteDeBloque(ctx, figura, trampa) {
  const opciones = destinosTrasBloque(ctx, figura, trampa);
  ctx.estado.pendiente = {
    tipo: 'eleccion',
    para: 'destino_tras_trampa',
    actor: figura.id,
    opciones: opciones.map((id) => ({ id })),
    contexto: {
      trampa: trampa.id,
      origen: trampa.pos,
    },
  };
}

export function concluirActivacion(ctx, figura, trampa, opciones = {}) {
  const entrada = entradaDeTrampa(ctx, trampa);
  const perfil = perfilTrampa(entrada, trampa);
  const danoAplicado = numeroNoNegativo(opciones.danoAplicado);
  const detiene = perfil.ficha
    || perfil.bloquea
    || (danoAplicado > 0 && perfil.terminaTurno)
    || (perfil.efectoEnTexto && perfil.terminaTurno);

  if (figura.pc === 0) {
    return { detenido: opciones.detencionEmitida === true, suspendido: false, continuar: false };
  }

  let detencionEmitida = opciones.detencionEmitida === true;
  if (detiene && !detencionEmitida) {
    detenerMovimiento(ctx, figura, perfil);
    detencionEmitida = true;
  }

  if (perfil.bloquea) {
    ponerPendienteDeBloque(ctx, figura, trampa);
    return { detenido: true, suspendido: true, continuar: false };
  }

  if (detiene && perfil.terminaTurno) {
    const motivo = opciones.causa === 'salto_fallido'
      ? 'salto_fallido'
      : motivoDeTrampa(perfil);
    terminarTurnoHeroe(ctx, figura, motivo);
    return { detenido: true, suspendido: false, continuar: false };
  }

  return {
    detenido: detiene,
    suspendido: false,
    continuar: !detiene && Array.isArray(opciones.rutaRestante) && opciones.rutaRestante.length > 0,
  };
}

function quitarTrampa(ctx, trampa) {
  const trampas = ctx.estado.tablero.trampas;
  const indice = trampas.findIndex((item) => item?.id === trampa.id);
  if (indice >= 0) trampas.splice(indice, 1);
}

function contextoDeDados(trampa, perfil, opciones, danoAplicado, detencionEmitida) {
  const contexto = {
    trampa: trampa.id,
    causa: opciones.causa,
    rutaRestante: Array.isArray(opciones.rutaRestante) ? [...opciones.rutaRestante] : [],
  };
  if (!perfil.ficha) {
    contexto.trampaRef = trampa.ref;
    contexto.pos = trampa.pos;
  }
  if (danoAplicado > 0) contexto.danoAplicado = danoAplicado;
  if (detencionEmitida) contexto.detencionEmitida = true;
  return contexto;
}

function textoDeTrampa(ctx, trampa, entrada) {
  const zona = salaDe(ctx.estado.datos.geometria, trampa.pos);
  const notas = ctx.estado.datos?.textos?.notas;
  const texto = notas?.[trampa.id]
    ?? (zona == null ? undefined : notas?.[zona])
    ?? entrada?.dano?.regla_dano
    ?? '';
  if (typeof texto !== 'string' || texto.length === 0) return;
  const evento = {
    tipo: 'texto_zona',
    clase: 'notas',
    texto,
    publico: false,
  };
  if (zona != null) evento.zona = zona;
  ctx.emitir(evento);
}

/** Número desde el que un derrumbe hiere a esta figura. */
export function derrumbeHiereDesde(figura) {
  return itemsEquipados(figura).includes('yelmo') ? DERRUMBE_HIERE_CON_YELMO : DERRUMBE_HIERE;
}

function golpesDeTrampa(figura, trampa, dados) {
  if (esDerrumbe(trampa)) {
    const desde = derrumbeHiereDesde(figura);
    return (dados ?? []).some((dado) => dado?.dado === 'movimiento' && Number(dado.resultado) >= desde) ? 1 : 0;
  }
  return (dados ?? []).filter((dado) => dado?.dado === 'combate' && dado.resultado === 'calavera').length;
}

export function resolverDadosTrampa(ctx, figura, trampa, dados, opciones = {}) {
  const calaveras = golpesDeTrampa(figura, trampa, dados);
  let danoAplicado = numeroNoNegativo(opciones.danoAplicado);
  if (calaveras > 0) {
    danoAplicado += aplicarDano(ctx, figura, calaveras, trampa);
    if (figura.pc === 0) {
      // R16: el derrumbe no corta el turno; si se salva, sigue el camino que le quedaba (nucleo.js, seguirTrasDerrumbe).
      const rescate = ctx.estado.pendiente;
      if (esDerrumbe(trampa) && rescate?.para === 'salvar_heroe' && rescate.actor === figura.id) {
        rescate.contexto = { ...rescate.contexto, ruta_derrumbe: [...(opciones.rutaRestante ?? [])] };
      }
      return {
        detenido: opciones.detencionEmitida === true,
        suspendido: false,
        continuar: false,
      };
    }
  } else {
    ctx.emitir({
      tipo: 'trampa_esquivada',
      trampa: trampa.id,
      actor: figura.id,
    });
  }
  return concluirActivacion(ctx, figura, trampa, {
    ...opciones,
    danoAplicado,
  });
}

export function activarTrampa(ctx, figura, trampa, opciones = {}) {
  const entrada = entradaDeTrampa(ctx, trampa);
  const perfil = perfilTrampa(entrada, trampa);
  const teniaFicha = trampa.ficha === true;
  // El derrumbe no se gasta: queda a la vista y se vuelve a tirar cada vez que se pisa.
  if (perfil.derrumbe) trampa.descubierta = true;
  else trampa.activada = true;
  ctx.emitir({
    tipo: 'trampa_activada',
    trampa: trampa.id,
    actor: figura.id,
    pos: trampa.pos,
    tipo_trampa: trampa.ref,
    causa: opciones.causa,
  });

  if (perfil.ficha) {
    trampa.ficha = true;
    if (!teniaFicha) {
      ctx.emitir({
        tipo: 'ficha_trampa_colocada',
        trampa: trampa.id,
        pos: trampa.pos,
        ficha: trampa.ref,
      });
    }
  } else if (perfil.desaparece) {
    // 11/12/2026 (regla de la casa): lanza, dardo, daga… una vez disparadas se QUEDAN a la vista pero ya no vuelven a saltar
    // (antes se borraban del tablero y no se veía dónde había estado). Se marca como gastada: descubierta + desactivada.
    trampa.descubierta = true;
    trampa.desactivada = true;
  }
  if (perfil.bloquea) {
    const id = `cb_${trampa.id}`;
    if (!(ctx.estado.tablero.casillas_bloqueadas ?? []).some((item) => item?.id === id)) {
      ctx.estado.tablero.casillas_bloqueadas.push({
        id,
        pos: trampa.pos,
        w: entrada?.w ?? 1,
        h: entrada?.h ?? 1,
        revelada: true,
      });
    }
  }

  if (perfil.derrumbe) {
    const resultado = tirarOPedir(ctx, {
      actor: figura.id,
      para: 'trampa_dados',
      dados: { movimiento: 1 },
      contexto: contextoDeDados(trampa, perfil, opciones, 0, false),
    });
    if (!resultado) return { detenido: false, suspendido: true, continuar: false };
    return resolverDadosTrampa(ctx, figura, trampa, resultado.dados, { causa: opciones.causa, rutaRestante: opciones.rutaRestante });
  }

  if (perfil.efectoEnTexto) textoDeTrampa(ctx, trampa, entrada);

  let danoAplicado = 0;
  if (perfil.pcFijo > 0) {
    danoAplicado += aplicarDano(ctx, figura, perfil.pcFijo, trampa);
    if (figura.pc === 0) {
      return { detenido: false, suspendido: false, continuar: false };
    }
  }

  let detencionEmitida = false;
  if (perfil.dados > 0 && (perfil.ficha || perfil.bloquea)) {
    detenerMovimiento(ctx, figura, perfil);
    detencionEmitida = true;
  }

  if (perfil.dados > 0) {
    const resultado = tirarOPedir(ctx, {
      actor: figura.id,
      para: 'trampa_dados',
      dados: { combate: perfil.dados },
      contexto: contextoDeDados(
        trampa,
        perfil,
        opciones,
        danoAplicado,
        detencionEmitida
      ),
    });
    if (!resultado) {
      return { detenido: detencionEmitida, suspendido: true, continuar: false };
    }
    return resolverDadosTrampa(ctx, figura, trampa, resultado.dados, {
      causa: opciones.causa,
      rutaRestante: opciones.rutaRestante,
      danoAplicado,
      detencionEmitida,
    });
  }

  return concluirActivacion(ctx, figura, trampa, {
    causa: opciones.causa,
    rutaRestante: opciones.rutaRestante,
    danoAplicado,
  });
}

export function entrarEnCasilla(ctx, figura, casilla, opciones = {}) {
  if (!esHeroeOAliado(figura)) {
    return { detenido: false, suspendido: false, continuar: false };
  }

  const zona = salaDe(ctx.estado.datos.geometria, casilla);
  const reveladaAntes = zona != null
    && ctx.estado.tablero.reveladas.habitaciones.includes(zona);
  if (zona != null && !reveladaAntes) {
    revelar(ctx, { salas: [zona], por: figura.id, motivo: 'entrada' });
    const texto = ctx.estado.datos?.textos?.notas?.[zona];
    if (typeof texto === 'string' && texto.length > 0) {
      ctx.emitir({
        tipo: 'texto_zona',
        zona,
        clase: 'notas',
        texto,
        publico: true,
      });
    }
  }

  if (opciones.activarTrampas === false) {
    return { detenido: false, suspendido: false, continuar: false };
  }
  const trampa = (ctx.estado.tablero.trampas ?? []).find(
    (item) => item?.pos === casilla && item.desactivada !== true
  );
  if (!trampa) return { detenido: false, suspendido: false, continuar: false };
  // A1b (M12, nota C): la trampa que espera a un momento «caer_bloque» no salta al pisarla; cae cuando lo diga el momento.
  if (trampaEnEspera(ctx.estado, trampa)) return { detenido: false, suspendido: false, continuar: false };
  return activarTrampa(ctx, figura, trampa, {
    causa: opciones.causa ?? 'entrada',
    rutaRestante: opciones.rutaRestante,
  });
}

export function resolverDestinoTrasTrampa(ctx, { pendiente, accion }) {
  const figura = figuraPorId(ctx.estado, pendiente.actor);
  if (!figura) ctx.rechazar('no_encontrado');
  const trampa = elementoPorRef(ctx.estado.tablero.trampas, pendiente.contexto?.trampa);
  if (!trampa) ctx.rechazar('no_encontrado');
  const destino = accion.opcion;
  if (!destinosTrasBloque(ctx, figura, trampa).includes(destino)) {
    ctx.rechazar('objetivo_invalido');
  }
  const desde = figura.pos;
  figura.pos = destino;
  figura.en_foso = false;
  ctx.emitir({
    tipo: 'figura_reubicada',
    figura: figura.id,
    desde,
    hasta: destino,
    motivo: 'bloque_movedizo',
  });
  entrarEnCasilla(ctx, figura, destino, {
    causa: 'entrada',
    activarTrampas: false,
  });
  terminarTurnoHeroe(ctx, figura, 'bloque_movedizo');
}

export function reconstruirTrampaPendiente(ctx, contexto) {
  const existente = elementoPorRef(ctx.estado.tablero.trampas, contexto?.trampa);
  if (existente) return existente;
  if (contexto?.trampaRef == null || contexto?.pos == null) return null;
  return {
    id: contexto.trampa,
    ref: contexto.trampaRef,
    pos: contexto.pos,
    activada: true,
  };
}

/**
 * A8r (23/11/2026): repara una partida guardada ANTES del arreglo de la clave corta «bloque». Un bloque movedizo que ya cayó (`activada`)
 * debe tener su casilla bloqueada para siempre (`cb_<id>` en `tablero.casillas_bloqueadas`); en esas partidas la trampa no se resolvía, no
 * bloqueó nada y se podía pisar (y se disparaba) otra vez. Idempotente; devuelve cuántas casillas ha bloqueado.
 */
export function repararBloquesCaidos(estado) {
  const trampas = estado?.tablero?.trampas;
  if (!Array.isArray(trampas) || !estado?.tablero) return 0;
  if (!Array.isArray(estado.tablero.casillas_bloqueadas)) estado.tablero.casillas_bloqueadas = [];
  const bloqueadas = estado.tablero.casillas_bloqueadas;
  let reparadas = 0;
  for (const trampa of trampas) {
    if (!trampa || trampa.activada !== true || trampa.pos == null) continue;
    const entrada = entradaCatalogo(estado, trampa.ref);
    const perfil = perfilTrampa(entrada, trampa);
    if (!perfil.bloquea) continue;
    const id = `cb_${trampa.id}`;
    if (bloqueadas.some((item) => item?.id === id)) continue;
    bloqueadas.push({ id, pos: trampa.pos, w: entrada?.w ?? 1, h: entrada?.h ?? 1, revelada: true });
    if (perfil.ficha) trampa.ficha = true;
    reparadas += 1;
  }
  return reparadas;
}

/**
 * A8t (23/11/2026, REGLA DE LA CASA del usuario, decisión 111): la casilla de un bloque movedizo ya caído (`cb_<id>` en
 * `tablero.casillas_bloqueadas`) o `null` si la trampa no es un bloque caído. El reglamento la da por bloqueada «para siempre»
 * (MAPA-26/27); la regla de la casa deja que quien sabe desactivar trampas (el Enano, o cualquiera con herramientas) la DESPEJE.
 * Solo se pueden despejar los bloques que salen de una trampa: las rocas fijas de la misión no llevan `cb_`.
 */
export function bloqueCaidoDe(estado, trampa) {
  if (!trampa || trampa.activada !== true || trampa.desactivada === true || trampa.id == null) return null;
  if (!perfilTrampa(entradaCatalogo(estado, trampa.ref), trampa).bloquea) return null;
  const id = `cb_${trampa.id}`;
  return (estado?.tablero?.casillas_bloqueadas ?? []).find((cb) => cb?.id === id) ?? null;
}

export { trampaEnEspera };
