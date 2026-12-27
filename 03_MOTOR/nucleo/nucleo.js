// nucleo.js — Bucle central del motor (aplicar), registro de resolutores y ganchos para DesHero (A3a).

import {
  Rechazo,
  AccionNoImplementada,
  ResolutorNoImplementado,
  DocumentoInvalido,
  AccionSinEventos,
} from './errores.js';
import { normalizarEstado, entradaCatalogo, clonar } from './estado.js';
import { comprobarPartidaTerminada, comprobarPendiente } from './comprobaciones.js';
import { tirar, pedirTirada } from './tiradas.js';
import { TIPOS_ACCION, MANEJADORES, RESOLUTORES, tandaDe } from '../acciones/index.js';
import { seguirRutaTrasRescate } from '../acciones/mover.js';
import { calcularHallazgos } from './hallazgos.js';
import { tratarDanoRecibido, resolverRescate } from './muerte.js';
import { comprobarFin } from './fin.js';
import { entrarEnCasilla } from './trampas.js';
import { aplicarDanoVinculo } from './vinculo.js';
import { MOTIVO_DOMINADO, accionBloqueadaPorDominio, caducar, gastarGuardados, refsGuardadosDeAtravesar } from './estados.js';
import { alEmitirEvento } from './rotura_estados.js';
import { esAliadoDeMision, ACCIONES_DEL_ALIADO_DE_MISION } from './turno.js';
import { evaluarMomentos, evaluarMomentosDeFin, liberarSellos } from './momentos.js';
import { preguntarAnillo } from './anillo_hechizos.js';
import { resolutores as DE_SUCESOS, resolverInmediatas } from './inmediatas.js';
import { MOTIVO_BOTIN, accionBloqueadaPorBotin } from './botin.js';
import { FaltanDados } from './dados_suceso.js';
import { fotoEquipo, fotoPuesto, ponerLoRecibido, repartirInutilizables } from './reparto.js';

// Poción de Calidez, «inmediatamente después»: lo que el héroe puede hacer entre el daño de hielo y beberla.
const NO_ENFRIA = ['beber_pocion', 'elegir', 'aportar_tirada', 'consultar', 'mirar', 'corregir', 'ajustar_dados', 'empezar_turno', 'tirar_movimiento'];

// Registro de resolutores para pendientes (tiradas, elecciones, etc.)
const resolutores = new Map();

export function registrarResolutor(para, fn) {
  resolutores.set(para, fn);
}

export function obtenerResolutor(para) {
  return resolutores.get(para) ?? RESOLUTORES[para] ?? DE_SUCESOS[para] ?? (para === 'suceso' ? () => {} : null); // los dados de un suceso los usa `reanudar`
}

// Registro de ganchos del ciclo de vida del motor
export const ganchos = {};

export function registrarGancho(nombre, fn) {
  if (!ganchos[nombre]) {
    ganchos[nombre] = [];
  }
  ganchos[nombre].push(fn);
}

export function ejecutarGancho(nombre, ctx, ...args) {
  const lista = ganchos[nombre];
  if (!lista || lista.length === 0) return;
  for (const fn of lista) {
    fn(ctx, ...args);
  }
}

/** R16 (M13): tras el rescate de un héroe al que un derrumbe dejó a 0. Si la cura aún espera sus dados, la ruta espera con ella. */
function seguirTrasDerrumbe(ctx, resuelto) {
  const ruta = resuelto?.contexto?.ruta_derrumbe;
  if (!Array.isArray(ruta)) return;
  const pendiente = ctx.estado.pendiente;
  if (pendiente) {
    if (pendiente.actor === resuelto.actor && pendiente.para !== 'salvar_heroe') pendiente.contexto = { ...pendiente.contexto, ruta_derrumbe: ruta };
    return;
  }
  const figura = ctx.estado.figuras?.find((f) => f?.id === resuelto.actor);
  if (!figura || figura.vivo === false || !(figura.pc > 0) || ctx.estado.turno?.fase !== 'heroes' || ctx.estado.turno?.actor !== figura.id) return;
  seguirRutaTrasRescate(ctx, figura, ruta);
}

registrarGancho('despuesDeDano', (ctx, figura, info) => tratarDanoRecibido(ctx, figura, info));
registrarGancho('despuesDeCorregir', (ctx, sobre) => {
  if (sobre?.clase === 'figura') {
    const figura = ctx.estado.figuras?.find((f) => f && f.id === sobre.id);
    if (figura && figura.pc === 0 && figura.vivo !== false) {
      tratarDanoRecibido(ctx, figura, { origen: 'correccion' });
    }
  }
});

/**
 * Función pura central del motor: aplica una acción sobre un estado y devuelve
 * { estado, eventos }.
 * - Si el documento es inválido (no es objeto, tipo no reconocido, falta datos.geometria) -> lanza DocumentoInvalido.
 * - Si la acción está en el vocabulario pero no tiene manejador registrado -> lanza AccionNoImplementada.
 * - Si la acción es rechazada por reglas -> devuelve { estado: copia normalizada de la entrada, eventos: [accion_rechazada] }.
 * - Si es aceptada -> devuelve el estado modificado y la lista de eventos emitidos (>= 1).
 * Nunca modifica los documentos de entrada.
 */
export function aplicar(estado, accion) {
  const suspendido = estado?.pendiente?.contexto?.suspendido;
  if (!suspendido) return aplicarEntera(estado, accion);
  if (accion?.tipo === 'aportar_tirada' || accion?.tipo === 'ajustar_dados') return reanudar(estado, accion, suspendido);
  // Una corrección a mano se perdería al repetir la acción suspendida: primero la tirada.
  if (accion?.tipo === 'corregir') {
    return { estado: normalizarEstado(estado), eventos: [{ tipo: 'accion_rechazada', accion: accion.tipo, actor: accion.actor, motivo: 'pendiente_sin_resolver', detalle: 'Hay una tirada pendiente de resolver' }] };
  }
  return aplicarEntera(estado, accion);
}

/**
 * Un suceso esperaba unos dados de la mesa (nucleo/dados_suceso.js): se comprueban y la acción suspendida se repite entera, desde como
 * estaba la partida antes de ella, con esos dados. Solo se cuenta lo que faltaba por contar.
 */
function reanudar(estado, accion, suspendido) {
  // 1. La acción de ahora, sola: comprueba los dados de la mesa o, si se pasa a «tira la app», los tira.
  const ahora = aplicarEntera(estado, accion, { soloAccion: true });
  const tirada = ahora.eventos.find((e) => e.tipo === 'tirada');
  if (!tirada) return ahora; // rechazada, o ya estaba en ese modo
  const conLaApp = accion.tipo === 'ajustar_dados';
  const dadosDados = [...suspendido.dadosDados, { dados: tirada.dados, contador: ahora.estado.rng.contador }];
  // 2. La acción suspendida, con todos los dados que ya se han dado.
  const antes = { ...clonar(suspendido.estado), datos: estado.datos };
  const res = aplicarEntera(antes, suspendido.accion, { dadosDados, dadosAuto: conLaApp });
  if (res.eventos[0]?.tipo === 'accion_rechazada') throw new Error(`La acción suspendida fue rechazada al reanudarla: ${res.eventos[0].motivo}`);
  const eventos = [...ahora.eventos, ...res.eventos.slice(suspendido.contados)];
  if (!conLaApp) return { estado: res.estado, eventos };
  // 3. Se había pasado a «tira la app»: desde aquí vale para todo, también para otra tirada que haya quedado abierta.
  if (res.estado.pendiente?.tipo === 'tirada') {
    const resto = aplicar(res.estado, accion);
    return { estado: resto.estado, eventos: [...eventos, ...resto.eventos.filter((e) => e.tipo !== 'ajuste_cambiado')] };
  }
  res.estado.ajustes.dados_heroes = 'app';
  return { estado: res.estado, eventos };
}

/** Deja la acción a medias, a la espera de los dados: se ve lo que ya ha pasado y se guarda desde dónde repetirla. */
function suspender(ctx, estado, accion, opciones, { actor, dados, suceso }) {
  const { datos, ...antes } = normalizarEstado(estado);
  const yaDados = opciones.dadosDados ?? [];
  const contados = ctx.eventos.length;
  ctx.estado.pendiente = null;
  // Directo a la lista: en mitad de un suceso, `ctx.emitir` está desviado.
  pedirTirada({ estado: ctx.estado, emitir: (ev) => ctx.eventos.push(ev) }, {
    actor,
    para: 'suceso',
    dados,
    contexto: {
      ...(suceso?.id ? { momento: suceso.id } : {}),
      ...(suceso?.titulo ? { titulo: suceso.titulo } : {}),
      ...(suceso?.texto && !suceso.id ? { texto: suceso.texto } : {}), // el de un momento de la misión ya está en la misión
      suspendido: { estado: antes, accion: clonar(accion), contados, dadosDados: clonar(yaDados) },
    },
  });
  return { estado: normalizarEstado(ctx.estado), eventos: ctx.eventos };
}

function aplicarEntera(estado, accion, opciones = {}) {
  // 1. Validar forma de documento de estado
  if (!estado || typeof estado !== 'object' || Array.isArray(estado)) {
    throw new DocumentoInvalido('El estado debe ser un objeto');
  }
  if (!estado.datos || !estado.datos.geometria) {
    throw new DocumentoInvalido('Falta datos.geometria en el estado');
  }

  // Validar forma de documento de acción
  if (!accion || typeof accion !== 'object' || Array.isArray(accion)) {
    throw new DocumentoInvalido('La acción debe ser un objeto');
  }
  if (typeof accion.tipo !== 'string') {
    throw new DocumentoInvalido('La acción debe tener un tipo de texto');
  }
  if (!TIPOS_ACCION.includes(accion.tipo)) {
    throw new DocumentoInvalido(`Tipo de acción desconocido: ${accion.tipo}`);
  }
  if (typeof accion.actor !== 'string') {
    throw new DocumentoInvalido('La acción debe especificar un actor');
  }

  // 2. Trabajar sobre una copia normalizada
  const estadoTrabajo = normalizarEstado(estado);

  // 3. Buscar manejador
  const manejador = MANEJADORES[accion.tipo];
  if (!manejador || typeof manejador.aplicar !== 'function') {
    throw new AccionNoImplementada(accion.tipo, tandaDe(accion.tipo));
  }

  // 4. Preparar contexto
  const eventos = [];
  const ctx = {
    estado: estadoTrabajo,
    accion,
    eventos,
    emitir: (ev) => {
      eventos.push(ev);
      alEmitirEvento(ctx, ev);
    },
    rechazar: (motivo, detalle) => {
      throw new Rechazo(motivo, detalle);
    },
    get rng() {
      return estadoTrabajo.rng;
    },
    tirar: (args) => tirar(ctx, args),
    pedirTirada: (args) => pedirTirada(ctx, args),
    // catalogo(id) busca en todos los catálogos; catalogo(nombre, id) en uno concreto
    catalogo: (a, b) => (b === undefined ? entradaCatalogo(estadoTrabajo, a) : estadoTrabajo.datos?.catalogo?.[a]?.[b] ?? null),
    get geometria() {
      return estadoTrabajo.datos.geometria;
    },
    ganchos,
    // Los dados de un suceso que los jugadores ya han dado, por orden, y si los que falten los tira la app.
    dadosDados: [...(opciones.dadosDados ?? [])],
    dadosAuto: opciones.dadosAuto === true,
  };
  ctx.evaluarMomentos = () => evaluarMomentos(ctx);
  // Los efectos la piden por aquí: si efectos.js importara trampas.js, los módulos se cargarían en círculo.
  ctx.entrarEnCasilla = (figura, casilla, opciones) => entrarEnCasilla(ctx, figura, casilla, opciones);

  // 5. Ejecutar manejador. El núcleo hace él mismo las dos comprobaciones comunes de CONTRATOS §2.7 y «partida terminada»,
  //    salvo que el manejador declare `exento = {pendiente: true, fin: true}` (consultar, corregir, deshacer, aportar_tirada, elegir).
  const exento = manejador.exento ?? {};
  try {
    if (!exento.fin) comprobarPartidaTerminada(ctx);
    const movimientoAntes = estadoTrabajo.turno?.movimiento?.estado;
    const actorAntes = estadoTrabajo.turno?.actor;
    const figuraActorAntes = estadoTrabajo.figuras?.find((item) => item?.id === actorAntes);
    const atravesarAntes = figuraActorAntes ? refsGuardadosDeAtravesar(estadoTrabajo, figuraActorAntes) : new Set();
    const misionAntes = estadoTrabajo.mision?.estado;
    if (!exento.pendiente) {
      if (
        estadoTrabajo.pendiente?.para === 'salvar_heroe'
        && (accion.tipo === 'beber_pocion' || accion.tipo === 'lanzar_hechizo')
      ) {
        if (accion.actor !== estadoTrabajo.pendiente.actor) {
          ctx.rechazar('objetivo_invalido', 'El rescate solo puede realizarlo el héroe en peligro');
        }
        if (
          accion.tipo === 'lanzar_hechizo'
          && estadoTrabajo.turno?.fase === 'heroes'
          && estadoTrabajo.turno?.actor === accion.actor
          && estadoTrabajo.turno?.accion_usada === true
        ) {
          ctx.rechazar('ya_actuo', 'El héroe ya actuó en su turno');
        }
        const ref = accion.tipo === 'beber_pocion' ? accion.pocion : accion.hechizo;
        const opcionId = `${accion.tipo === 'beber_pocion' ? 'pocion' : 'hechizo'}:${ref}`;
        const esCandidato = (estadoTrabajo.pendiente.opciones ?? []).some((opt) =>
          (typeof opt === 'string' ? opt === opcionId : opt?.id === opcionId)
        );
        if (!esCandidato) {
          ctx.rechazar('objetivo_invalido', 'La opción no está entre los candidatos de rescate');
        }
        const pendiente = estadoTrabajo.pendiente;
        estadoTrabajo.pendiente = null;
        resolverRescate(ctx, {
          pendiente,
          accion: {
            tipo: 'elegir',
            actor: accion.actor,
            opcion: opcionId,
            objetivos: accion.objetivos,
          },
        });
        seguirTrasDerrumbe(ctx, pendiente);
        aplicarDanoVinculo(ctx);
        comprobarFin(ctx);
        evaluarMomentos(ctx); aplicarDanoVinculo(ctx); // un suceso que esperaba a este rescate (la oferta del oro de Ollar) sale ya, no en la acción siguiente
        if (resolverInmediatas(ctx)) aplicarDanoVinculo(ctx);
        liberarSellos(ctx);
        comprobarFin(ctx);
        if (
          misionAntes === 'en_curso'
          && estadoTrabajo.mision?.estado !== 'en_curso'
        ) {
          evaluarMomentosDeFin(ctx);
          caducar(ctx, 'mision');
        }
        if (eventos.length === 0) {
          throw new AccionSinEventos(accion.tipo);
        }
        return {
          estado: normalizarEstado(estadoTrabajo),
          eventos,
        };
      }
      comprobarPendiente(ctx);
    }
    const figuraActor = estadoTrabajo.figuras?.find((f) => f && f.id === accion.actor);
    if (figuraActor && esAliadoDeMision(figuraActor)) {
      if (!ACCIONES_DEL_ALIADO_DE_MISION.includes(accion.tipo)) {
        ctx.rechazar('no_permitido_a_figura');
      }
    }
    // 19/12/2026 (R10): quien lleva el oro de Ollar solo puede moverse, soltarlo o pasarlo.
    if (accionBloqueadaPorBotin(estadoTrabajo, figuraActor, accion.tipo)) ctx.rechazar(MOTIVO_BOTIN);
    if (accionBloqueadaPorDominio(estadoTrabajo, figuraActor, accion.tipo)) ctx.rechazar(MOTIVO_DOMINADO);
    if (figuraActor?.dano_hielo && !NO_ENFRIA.includes(accion.tipo)) delete figuraActor.dano_hielo;
    const equipoAntes = fotoEquipo(estadoTrabajo);
    const puestoAntes = fotoPuesto(estadoTrabajo);
    const pendienteAntes = estadoTrabajo.pendiente;
    manejador.aplicar(ctx, accion);
    if (opciones.soloAccion) return { estado: normalizarEstado(estadoTrabajo), eventos };
    if (estadoTrabajo.pendiente !== pendienteAntes) seguirTrasDerrumbe(ctx, pendienteAntes);
    aplicarDanoVinculo(ctx);
    if (
      movimientoAntes !== 'terminado'
      && estadoTrabajo.turno?.movimiento?.estado === 'terminado'
    ) {
      const figura = estadoTrabajo.figuras?.find((item) => item?.id === actorAntes);
      if (figura) caducar(ctx, 'movimiento', figura);
      // 09/12/2026: el movimiento hecho con «A través de la Roca» acaba aquí (terminar movimiento, acción, trampa...).
      // Solo se gasta lo que ya estaba antes de esta acción: un hechizo lanzado ahora vale para el siguiente movimiento.
      if (figura && atravesarAntes.size > 0 && estadoTrabajo.turno?.movimiento?.casillas_gastadas > 0) {
        gastarGuardados(ctx, figura, { soloAtravesar: true, refs: atravesarAntes });
      }
    }
    comprobarFin(ctx);
    evaluarMomentos(ctx);
    aplicarDanoVinculo(ctx); // el daño de un suceso también se reparte ya
    if (resolverInmediatas(ctx)) aplicarDanoVinculo(ctx); // 26/12/2026: lo que el suceso provoca en el acto (sorpresas, estatua, puzle)
    // 16/12/2026: lo que un héroe acaba de conseguir y su clase no puede usar pasa al héroe más cercano que sí pueda.
    repartirInutilizables(ctx, equipoAntes, accion);
    // 23/12/2026 (R14): lo que recibe se pone solo si su hueco está libre.
    ponerLoRecibido(ctx, equipoAntes, puestoAntes, accion);
    liberarSellos(ctx); // 27/12/2026: el guardián que cae por un suceso de esta misma acción también deja libre su puerta
    comprobarFin(ctx);
    // 23/12/2026: si el golpe que entrega un artefacto acaba también la misión, el recuento final ya estaba hecho sin él.
    if (misionAntes === 'en_curso' && estadoTrabajo.fin && !estadoTrabajo.fin.cerrada) {
      Object.assign(estadoTrabajo.fin, calcularHallazgos(estadoTrabajo));
    }
    if (
      misionAntes === 'en_curso'
      && estadoTrabajo.mision?.estado !== 'en_curso'
    ) {
      evaluarMomentosDeFin(ctx);
      caducar(ctx, 'mision');
    }
    // R20: con la misión ya empezada y sus sucesos del comienzo contados, quien lleva el Anillo de Hechizos dice cuál guarda.
    if (accion.tipo === 'iniciar_mision' && !estadoTrabajo.pendiente) preguntarAnillo(ctx);
  } catch (err) {
    if (err instanceof FaltanDados) return suspender(ctx, estado, accion, opciones, err.peticion);
    if (err instanceof Rechazo) {
      const evRechazo = {
        tipo: 'accion_rechazada',
        accion: accion.tipo,
        actor: accion.actor,
        motivo: err.motivo,
      };
      if (err.detalle !== undefined && err.detalle !== null) {
        evRechazo.detalle = String(err.detalle);
      }
      return {
        estado: normalizarEstado(estado),
        eventos: [evRechazo],
      };
    }
    throw err;
  }

  // 6. Validar que la acción aceptada emitió al menos 1 evento
  if (eventos.length === 0 && !exento.sin_eventos) {
    throw new AccionSinEventos(accion.tipo);
  }

  // El estado que sale siempre está normalizado (un manejador puede haber reemplazado una sección entera sin los valores por defecto).
  return {
    estado: normalizarEstado(estadoTrabajo),
    eventos,
  };
}
