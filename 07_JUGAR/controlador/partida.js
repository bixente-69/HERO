/**
 * 07_JUGAR/controlador/partida.js
 * Controlador de partida de DesHero (lógica pura, sin DOM, sin reloj, sin dependencias, sin node:).
 */

import * as motorPorDefecto from '../../03_MOTOR/index.js';
import * as personajesPorDefecto from '../../06_PERSONAJES/index.js';
import { ataquesDeFicha } from '../../06_PERSONAJES/calculo/ataque_ficha.js';
import { esHuecoDeArma, huecoDe, nombreSinArma } from '../../05_NUCLEO/src/huecos.js';
import { bordePuerta } from '../../03_MOTOR/geometria/geometria.js';
import { paqueteParaMotor } from './catalogo.js';
import { completarMisionVieja, ponerMarcasDeAvisos } from './mision_vieja.js';
import { describirPendiente, respuestaTirada, respuestaEleccion } from './pendientes.js';
import { grupoDeAccion } from './grupos.js';
import { modeloMapa, casillasDePieza, dadosDeCarga } from './mapa.js';
import { construirModeloTurno } from './turno.js';
import { enemigosEnDiagonal } from './diagonal.js';
import { partirAntesDeTirar, quitarYaContado } from './antes_de_tirar.js';
import { construirGuion } from './guion.js';
import { armarFigurasSinArma, armarPersonajeSinArma } from './arma_inicial.js';
import { completarTransporte, transporteDePaquete } from './transporte.js';
import { completarCatalogo, propuestaInicial, sumarLosQueSeUnen, validarJugadores } from './quien_juega.js';
import { ponerImagenesVivas } from './catalogo_vivo.js';
import { ponerReglasAlDia } from './reglas_al_dia.js';
import { esDibujoPropio } from '../../05_NUCLEO/src/imagenes_propias.js';
import { premiosPorEntregar, resultadoParaCampana } from './campana.js';
import { magiaGuardada } from './magia_guardada.js';
import { mapaTrasSucesos } from './mapa_vivo.js';
import { suelosVisibles, losetasVisibles, fondoDeEscena, FONDOS_GENERALES } from './suelos.js';
import {
  crearSobre,
  leerSobre,
  nombreHeroes,
  nombrePorDefecto,
  ordenarPartidas,
  resumenDePartida,
  tituloDeMision,
  fichasDeHeroes,
} from './lista_partidas.js';

const ACCIONES_MIRADA_AUTOMATICA = new Set([
  'mover',
  'abrir_puerta',
  'abrir_puerta_secreta',
  'cerrar_puerta',
  'saltar_trampa',
  'desactivar_trampa',
  'aportar_tirada',
  'elegir',
]);

let contadorPartidasGlobal = 0;

/**
 * Crea una nueva instancia del controlador de partida con las dependencias inyectadas.
 * @param {object} deps - { motor?, personajes?, solapamiento?, almacen?, bus?, ahora?, nuevoId? }
 * @returns {object} Controlador de partida
 */
export function crearControlador(deps = {}) {
  const motor = deps.motor ?? motorPorDefecto;
  const personajes = deps.personajes ?? personajesPorDefecto;
  const solapamiento = deps.solapamiento ?? { efectos: {}, habilidades: {} };
  const almacen = deps.almacen ?? null;
  const bus = deps.bus ?? null;
  const ficheros = deps.ficheros ?? null;
  const ahora = deps.ahora ?? (() => new Date().toISOString());
  const escenasHabilitadas = deps.escenas ?? false;
  const catalogoInyectado = deps.catalogoApp;

  const nuevoId = deps.nuevoId ?? (() => {
    contadorPartidasGlobal += 1;
    const base = contadorPartidasGlobal.toString(36);
    const tiempo = ahora().replace(/[^0-9a-zA-Z]/g, '');
    return `p_${base}_${tiempo}`;
  });

  // Estado interno del controlador
  let partidaActual = null;
  let paqueteActual = null;
  let personajesActuales = [];
  let pilaRehacer = [];
  // A8s: «rehacer» repite EXACTAMENTE lo que se vio antes de deshacer (mismos dados): cada acción deshecha recuerda en qué punto de la secuencia de dados se jugó.
  const dadosDeRehacer = new WeakMap();
  let pasosEscena = [];
  let escenaActual = null;
  let bufferEventos = [];
  let sucesoContado = null; // el suceso cuya historia ya se enseñó antes de pedir sus dados (antes_de_tirar.js)
  // «Todo en pantalla»: mapa de cada paso (id del paso → mapa) y mapa de cuando empezaron los sucesos sin contar.
  let mapasDePaso = new Map();
  let registroAntesDeEscenas = null; // cuántas líneas tenía el registro antes de la jugada que se está contando
  let mapaAntesDeSucesos = null;
  let contadorPasos = 0;
  // A8p (22/11/2026): «Turno de Zargon» con UN clic. Mientras es true, al acabar de moverse y atacar todos los monstruos (y de verse sus
  // escenas, que siguen pidiendo «Continuar» tras cada acción porque hay un tablero y figuras de verdad que mover) el turno de Zargon
  // se termina solo y empieza el siguiente. Solo lo activa `turnoDeZargon()`; `ejecutarTurnoZargon()` y `confirmarZargon()` no cambian.
  let cierreZargonAutomatico = false;
  // A3h (orden de la mesa): orden elegido en fase de preparación con fijarOrdenDeMesa
  let ordenMesaElegido = null;
  let cierreCampanaAvisado = false;
  // A3g trampas: la escena de un salto o de una desactivación necesita saber de QUÉ trampa se trata, pero una trampa desactivada ya no está en el estado final;
  // por eso se recuerdan (id → ref y casilla) las del estado ANTERIOR a cada acción.
  const trampasVistas = new Map();
  function recordarTrampas(estadoAntes) {
    for (const t of estadoAntes?.tablero?.trampas ?? []) if (t && t.id != null) trampasVistas.set(t.id, { ref: t.ref ?? null, pos: t.pos ?? null });
  }

  // Lectura del estado FINAL para el guion (ESPECIFICACION_A8k.md §2): nombres legibles y cifras de la figura.
  function lectorEscena() {
    const estado = partidaActual?.estado;
    const figuras = estado?.figuras ?? [];
    return {
      dadosCarga: dadosDeCarga(estado),
      avance: (id) => (estado?.mision?.avances ?? []).find((a) => a?.id === id) ?? null, // la gran bola de piedra
      figura: (id) => {
        const f = figuras.find((x) => x && x.id === id);
        if (!f) return null;
        const ent = f.ref && motor.entradaCatalogo ? motor.entradaCatalogo(estado, f.ref) : null;
        const stats = ent?.stats ?? {};
        return {
          id: f.id,
          nombre: f.nombre ?? ent?.nombre ?? f.ref ?? f.id,
          bando: f.bando,
          ref: f.ref ?? null,
          pc: f.pc ?? null,
          pc_max: f.pc_max ?? stats.puntos_corporales ?? f.pc ?? null,
          pm: f.pm ?? null,
          pm_max: f.pm_max ?? null,
          ataque_dados: f.ataque_dados ?? stats.ataque ?? null,
          defensa_dados: f.defensa_dados ?? stats.defensa ?? null,
          nombre_sin_arma: f.requisado ? null : nombreSinArma(f.habilidades),
        };
      },
      // 13/12/2026: nombre de cualquier ficha del catálogo (p. ej. el objeto de una entrega)
      nombre: (ref) => {
        const ent = ref && motor.entradaCatalogo ? motor.entradaCatalogo(estado, ref) : null;
        return ent?.nombre ?? null;
      },
      // R19: lo que la escena enseña al leer un pergamino (su texto y su dibujo).
      pergamino: (id) => {
        const ent = id && motor.entradaCatalogo ? motor.entradaCatalogo(estado, id) : null;
        return ent?.categoria === 'pergamino' ? { texto: ent.texto_carta ?? '', imagen: ent.miniatura ?? null } : null;
      },
      // R19: objeto que se usa sobre un objetivo (frascos, aceite, muñeco): quién lo usa y cómo se llama; null si no es de esos.
      objetoDirigido: (id) => (estado?.datos?.catalogo?.efectos_motor?.[id]?.objetivos?.dirigido === true
        ? { actor: estado?.turno?.actor ?? null, nombre: motor.entradaCatalogo?.(estado, id)?.nombre ?? null }
        : null),
      nombreHechizo: (hid) => {
        const ent = hid && motor.entradaCatalogo ? motor.entradaCatalogo(estado, hid) : null;
        return ent?.nombre ?? String(hid);
      },
      // A3g: la escena de hechizo necesita la escuela (fuego, agua, aire, tierra…) y si es de área; sin esto salía siempre «Neutro»
      escuelaHechizo: (hid) => {
        const ent = hid && motor.entradaCatalogo ? motor.entradaCatalogo(estado, hid) : null;
        return ent?.grupo ?? ent?.escuela ?? null;
      },
      // A3g: un hechizo que cura enseña el efecto de curación (no el de su escuela: Agua Milagrosa es de «agua» y saldría hielo)
      efectoHechizo: (hid) => {
        const sol = estado?.datos?.catalogo?.efectos_motor?.[hid];
        return (sol?.efectos ?? []).some((e) => e?.tipo === 'curar') && !sol.efectos.some((e) => e?.tipo === 'dano') ? 'curacion' : null;
      },
      // A3g: datos de resistencia del hechizo de daño (dados, qué valores cuentan como éxito, qué pasa) para enseñar su tirada en la escena
      resistenciaHechizo: (hid) => {
        const sol = estado?.datos?.catalogo?.efectos_motor?.[hid];
        const ef = (sol?.efectos ?? []).find((e) => e && e.resistencia && (e.tipo === 'dano' || e.tipo === 'proyectil' || e.tipo === 'intercambio'));
        if (ef) return { cantidad: ef.cantidad ?? ef.dano ?? null, ...ef.resistencia, ...(ef.tipo === 'intercambio' ? { resultado: 'no_cambia' } : {}) };
        // Campo misión 2 (29/11/2026): Dormir y parecidos («el Monstruo tira 1 dado rojo por cada Punto Mental; si saca un 6, el hechizo
        // se rompe»): su tirada tampoco se veía. Se enseña como resistencia que rompe el efecto con un 6.
        const est = (sol?.efectos ?? []).find((e) => e && e.tipo === 'estado' && Array.isArray(e.rompe_con) && e.rompe_con.includes('tirada_de_mente'));
        return est ? { exitos: [6], resultado: 'rompe_efecto' } : null;
      },
      areaHechizo: (hid) => {
        const ent = hid && motor.entradaCatalogo ? motor.entradaCatalogo(estado, hid) : null;
        const sol = estado?.datos?.catalogo?.efectos_motor?.[hid];
        return ent?.objetivo === 'area' || sol?.objetivos?.tipo === 'area' ? true : null;
      },
      nombreTrampa: (ref) => (ref && motor.entradaCatalogo ? motor.entradaCatalogo(estado, ref)?.nombre : null) ?? null,
      trampa: (id) => {
        const viva = (estado?.tablero?.trampas ?? []).find((x) => x && x.id === id);
        return viva ? { ref: viva.ref ?? null, pos: viva.pos ?? null } : (trampasVistas.get(id) ?? null);
      },
    };
  }
  const avisosLista = [];
  const suscriptores = new Set();
  let colaAcciones = Promise.resolve();
  const cacheSobres = new Map();
  
  function escena() { return escenaActual ? structuredClone(escenaActual) : null; }
  /** Sin tablero en la mesa: la partida se ve y se juega entera en la pantalla (y los dados los tira la app). */
  function todoEnPantalla() {
    const ajustes = partidaActual?.estado?.ajustes;
    return ajustes?.tablero === 'pantalla' && ajustes?.dados_heroes === 'app';
  }
  /** El tablero tal como va en la escena que se enseña. Con tablero, solo en el turno de Zargon; si no, null. */
  function mapaDeEscena() { return escenaActual ? (mapasDePaso.get(escenaActual.id) ?? null) : null; }
  /** El registro sin lo que aún no se ha visto: no cuenta el golpe antes que la escena. */
  function registroVisto() {
    const todo = registro();
    return mapaDeEscena() && registroAntesDeEscenas != null ? todo.slice(0, registroAntesDeEscenas) : todo;
  }
  function hayEscena() { return escenaActual != null; }
  function escenasRestantes() { return pasosEscena.length + (escenaActual ? 1 : 0); }
  
  function continuarEscena() {
    if (!escenasHabilitadas || !hayEscena()) return { ok: false, quedan: 0 };
    if (pasosEscena.length > 0) {
      escenaActual = pasosEscena.shift();
    } else {
      escenaActual = null;
      mapasDePaso = new Map();
      registroAntesDeEscenas = null;
    }
    notificarSuscriptores({ tipo: 'escena', escena: escena() });
    const resultado = { ok: true, quedan: escenasRestantes() };
    // Última escena del turno de Zargon de un solo clic: se termina su turno y empieza el siguiente (A8p).
    if (!escenaActual && cierreZargonAutomatico) {
      return encolar(() => cerrarTurnoZargonSiProcede()).then(() => resultado);
    }
    return resultado;
  }

  function encolar(tarea) {
    const siguiente = colaAcciones.then(tarea, tarea);
    colaAcciones = siguiente.catch(() => {});
    return siguiente;
  }

  function notificarSuscriptores(evento) {
    for (const fn of suscriptores) {
      try {
        fn(structuredClone(evento));
      } catch (_) {}
    }
  }

  // Fallos al avisar por el bus (p. ej. el modo desarrollo del núcleo rechaza un mensaje que incumple su esquema):
  // nunca rompen la partida ni salen como aviso al jugador; quedan aquí para el desarrollador.
  const diagnosticosLista = [];
  function emitirBus(nombre, payload) {
    if (!bus) return;
    try {
      bus.emitir(nombre, payload);
    } catch (err) {
      diagnosticosLista.push({ mensaje: nombre, detalle: err?.message ?? String(err) });
    }
  }

  function diagnosticos() {
    return structuredClone(diagnosticosLista);
  }

  function limpiarDiagnosticos() {
    diagnosticosLista.length = 0;
  }

  function suscribir(fn) {
    if (typeof fn === 'function') {
      suscriptores.add(fn);
    }
    return () => {
      suscriptores.delete(fn);
    };
  }

  function avisos() {
    return structuredClone(avisosLista);
  }

  function limpiarAvisos() {
    avisosLista.length = 0;
  }

  function estado() {
    return partidaActual?.estado ? structuredClone(partidaActual.estado) : null;
  }

  function partida() {
    return partidaActual ? structuredClone(partidaActual) : null;
  }

  function paquete() {
    return paqueteActual ? structuredClone(paqueteActual) : null;
  }

  function texto() {
    return paqueteActual?.texto ? structuredClone(paqueteActual.texto) : null;
  }

  function adaptacionActual() {
    return partidaActual?.adaptacion ? structuredClone(partidaActual.adaptacion) : null;
  }

  function vistaPreviaAdaptacion(paqueteEntrada, n, { adaptar } = {}) {
    if (typeof motor.adaptarAlNumeroDeHeroes !== 'function'
      || !paqueteEntrada || typeof paqueteEntrada !== 'object'
      || !Number.isInteger(n) || n < 1) return null;
    const resultado = motor.adaptarAlNumeroDeHeroes(structuredClone(paqueteEntrada), n, {
      adaptar: adaptar !== false,
    });
    return resultado?.informe ? structuredClone(resultado.informe) : null;
  }

  function personajesDocs() {
    return structuredClone(personajesActuales);
  }

  function registro() {
    return partidaActual?.registro ? structuredClone(partidaActual.registro) : [];
  }

  function hayPartida() {
    return partidaActual != null;
  }

  function nombrePartida() {
    return partidaActual?.nombre ?? null;
  }

  function vaciarEscenas() {
    pasosEscena = [];
    escenaActual = null;
    mapasDePaso = new Map();
    mapaAntesDeSucesos = null;
    registroAntesDeEscenas = null;
    bufferEventos = [];
    sucesoContado = null;
    cierreZargonAutomatico = false;
  }

  /** C1: la misión se abre con su ilustración y el pergamino, antes de preparar el tablero. */
  function abrirLaminaDeEntrada() {
    const imagen = paqueteActual?.plan?.imagenes?.entrada;
    if (!escenasHabilitadas || !imagen) return;
    contadorPasos += 1;
    escenaActual = {
      id: `p${contadorPasos}`, indice: 1, total: 1, tipo: 'momento', momento_id: 'entrada',
      titulo: paqueteActual.titulo ?? 'La aventura comienza',
      texto: paqueteActual.texto?.pergamino ?? '',
      mesa: null,
      imagen,
    };
  }

  // De qué misión de qué libro es la partida cargada (null si es suelta).
  function campanaDePartida() {
    return partidaActual?.campana ? { ...partidaActual.campana } : null;
  }

  function cerrarPartida() {
    partidaActual = null;
    trampasVistas.clear();
    paqueteActual = null;
    personajesActuales = [];
    pilaRehacer = [];
    ordenMesaElegido = null;
    cierreCampanaAvisado = false;

    vaciarEscenas();
  }

  function catalogoDeApp() {
    const inyectado = typeof catalogoInyectado === 'function' ? catalogoInyectado() : catalogoInyectado;
    if (inyectado) return inyectado;
    const controladorPersonajes = personajes.controladorActual?.();
    return controladorPersonajes?.catalogo?.() ?? null;
  }

  function asignarMagiaGuardadaEnPartida(partida, docs) {
    if (!partida?.campana || partida.estado?.turno?.fase !== 'preparacion'
      || typeof motor.repartoDeMagia !== 'function' || typeof motor.aplicarEnPartida !== 'function') {
      return { partida, cambiada: false };
    }
    const porId = new Map((docs ?? []).map((pj) => [pj?.id, pj]));
    const catalogo = partida.estado?.datos?.catalogo ?? {};
    let actual = partida;
    let cambiada = false;

    for (const figuraInicial of partida.estado?.figuras ?? []) {
      const figura = (actual.estado?.figuras ?? []).find((item) => item?.id === figuraInicial?.id);
      if (!figura || figura.bando !== 'heroe') continue;
      const pj = porId.get(figura.personaje);
      if (!Array.isArray(pj?.hechizos) || pj.hechizos.length === 0) continue;

      let reparto;
      try { reparto = motor.repartoDeMagia(actual.estado); } catch (_) { continue; }
      const heroe = reparto?.heroes?.find((item) => item.heroe === figura.id);
      if (!heroe || heroe.completo) continue;

      const guardada = magiaGuardada(pj, catalogo, figura.ref);
      const gruposDisponibles = new Set((heroe.grupos ?? []).filter((g) => g.elegible === true).map((g) => g.id));
      const sueltosDisponibles = new Set((heroe.sueltos ?? []).filter((h) => h.elegible === true).map((h) => h.id));
      const grupos = guardada.grupos
        .filter((grupo) => gruposDisponibles.has(grupo))
        .slice(0, heroe.faltan?.grupos ?? 0);
      const hechizos = guardada.hechizos
        .filter((ref) => sueltosDisponibles.has(ref))
        .slice(0, heroe.faltan?.sueltos ?? 0);
      if (grupos.length === 0 && hechizos.length === 0) continue;

      const accion = {
        tipo: 'asignar_hechizos',
        actor: 'jugador',
        heroe: figura.id,
        ...(grupos.length ? { grupos } : {}),
        ...(hechizos.length ? { hechizos } : {}),
      };
      try {
        const resultado = motor.aplicarEnPartida(actual, accion);
        const eventos = resultado?.eventos ?? [];
        const rechazada = eventos.length === 1 && eventos[0]?.tipo === 'accion_rechazada';
        if (!rechazada && resultado?.partida) {
          actual = resultado.partida;
          cambiada = true;
        }
      } catch (_) { /* si el motor no acepta la selección guardada, se elige a mano */ }
    }
    return { partida: actual, cambiada };
  }

  async function documentosPersonajes() {
    if (!almacen) return [];
    let ids = [];
    try { ids = (await almacen.listar('personajes')) ?? []; } catch (_) { return []; }
    const documentos = [];
    for (const personajeId of ids) {
      try {
        const documento = await almacen.cargar('personajes', personajeId);
        if (documento) documentos.push(documento);
      } catch (_) {}
    }
    return documentos;
  }

  function heroesDeCatalogo(catalogo) {
    const grupos = [[], [], []];
    for (const [id, entrada] of Object.entries(catalogo?.personajes ?? {})) {
      if (entrada?.tipo !== 'personaje') continue;
      const enDeshero = typeof entrada.en_juego === 'string'
        ? entrada.en_juego.includes('DesHero')
        : Array.isArray(entrada.en_juego) && entrada.en_juego.some((valor) => typeof valor === 'string' && valor.includes('DesHero'));
      const grupo = entrada.origen === 'descent' ? 0 : enDeshero ? 1 : 2;
      const etiqueta_grupo = grupo === 0 ? 'Héroes de DesHero (Descent)'
        : grupo === 1 ? 'Otros héroes de DesHero y fans' : 'Otros héroes';
      const item = { id };
      for (const clave of ['nombre', 'titulo', 'clase_hq', 'origen', 'en_juego', 'miniatura', 'miniatura_estado', 'carta', 'carta_estado', 'imagenes']) {
        if (entrada[clave] !== undefined) item[clave] = structuredClone(entrada[clave]);
      }
      grupos[grupo].push({ ...item, grupo, etiqueta_grupo });
    }
    return grupos.flat();
  }

  async function jugadoresDisponibles({ paquete: paqueteEntrada, campana } = {}) {
    const controladorPersonajes = personajes.controladorActual?.();
    const catalogo = catalogoDeApp();
    let guardados;
    if (typeof controladorPersonajes?.reserva === 'function') {
      guardados = controladorPersonajes.reserva();
    } else {
      guardados = personajes.listarReserva(await documentosPersonajes(), catalogo);
    }
    const nuevos = catalogo
      ? (typeof controladorPersonajes?.heroesDisponibles === 'function'
        ? controladorPersonajes.heroesDisponibles() : heroesDeCatalogo(catalogo))
      : heroesDeCatalogo(paqueteEntrada?.catalogo);
    if (campana?.libro) {
      const documentos = await documentosPersonajes();
      const deLaCampanaDocs = documentos
        .filter((doc) => doc?.estado === 'activo' && doc?.origen === `campana:${campana.libro}`)
        .map((doc, indice) => ({ doc, indice }))
        .sort((a, b) => String(a.doc.creado ?? '').localeCompare(String(b.doc.creado ?? '')) || a.indice - b.indice)
        .map(({ doc }) => doc);
      const resumir = (documento) => {
        try { return personajes.resumenDe(documento, catalogo ?? paqueteEntrada?.catalogo); } catch (_) { return structuredClone(documento); }
      };
      const deLaCampana = deLaCampanaDocs.map(resumir);
      const copiados = new Set(campana.yaCopiados ?? []);
      const reserva = guardados.filter((item) => !copiados.has(item.id));
      return {
        campana: true,
        deLaCampana: structuredClone(deLaCampana),
        reserva: structuredClone(reserva),
        guardados: structuredClone(deLaCampana),
        nuevos: structuredClone(nuevos),
        propuesta: deLaCampana.length
          ? sumarLosQueSeUnen(deLaCampana.map((item) => ({ tipo: 'guardado', id: item.id, heroe_base: item.heroe_base })), paqueteEntrada)
          : propuestaInicial(paqueteEntrada?.peticion?.heroes, []),
        catalogoListo: Boolean(catalogo),
      };
    }
    return {
      guardados: structuredClone(guardados),
      nuevos: structuredClone(nuevos),
      propuesta: propuestaInicial(paqueteEntrada?.peticion?.heroes, guardados),
      catalogoListo: Boolean(catalogo),
    };
  }

  // 15/12/2026: una sola partida nueva a la vez. Dos pulsaciones seguidas de «Empezar partida» lanzaban dos
  // y, en campaña, copiaban dos veces el mismo héroe de «Mis héroes» (Syrus duplicado en la misión 6 del libro original).
  // La segunda llamada mientras la primera sigue en marcha recibe el mismo resultado y no crea nada.
  let nuevaEnCurso = null;
  function nueva(argumentos) {
    if (nuevaEnCurso) return nuevaEnCurso;
    const enMarcha = nuevaSinCerrojo(argumentos);
    nuevaEnCurso = enMarcha;
    const soltar = () => { if (nuevaEnCurso === enMarcha) nuevaEnCurso = null; };
    enMarcha.then(soltar, soltar);
    return enMarcha;
  }

  async function nuevaSinCerrojo({ paquete: paqueteEntrada, personajes: personajesEntrada, jugadores, ajustes, semilla, id, nombre: nombreElegido, practica, campana, adaptar } = {}) {
    vaciarEscenas();
    if (!paqueteEntrada || typeof paqueteEntrada !== 'object') {
      throw new Error('Falta el paquete de misión para iniciar una partida nueva');
    }
    await deps.comprobarVersion?.(); // app a medio actualizar: avisa antes de crear nada

    let paqueteResuelto = paqueteEntrada;
    let rutaJugadores = false;

    // Resolver personajes: los que pasa quien llama (suyos, no se guardan) o uno por héroe de la petición:
    // se reutiliza el guardado `pj_<héroe>` si sigue activo; si no, se crea (y se guarda más abajo).
    let personajesLista = [];
    const personajesNuevos = [];
    const heroesUnidos = [];
    if (Array.isArray(personajesEntrada) && personajesEntrada.length > 0) {
      personajesLista = personajesEntrada;
    } else if (Array.isArray(jugadores)) {
      rutaJugadores = true;
      const catalogo = catalogoDeApp();
      const documentos = await documentosPersonajes();
      const resumenes = documentos.map((documento) => {
        try { return personajes.resumenDe(documento, catalogo ?? paqueteEntrada.catalogo); } catch (_) { return documento; }
      });
      const heroesBase = Object.keys((catalogo ?? paqueteEntrada.catalogo)?.personajes ?? {});
      const validacion = validarJugadores(jugadores, {
        guardados: resumenes,
        heroesBase,
        campana: campana?.libro,
        yaCopiados: campana?.yaCopiados,
      });
      if (!validacion.ok) {
        const primero = validacion.errores[0];
        const error = new Error(primero.texto);
        error.motivo = primero.motivo;
        error.puesto = primero.puesto;
        throw error;
      }
      const porId = new Map(documentos.map((documento) => [documento.id, documento]));
      const ocupados = [...new Set([...porId.keys(), ...personajesActuales.map((personaje) => personaje.id)])];
      const fechaHoy = ahora().slice(0, 10);
      for (const jugador of jugadores) {
        if (jugador.tipo === 'guardado') {
          const guardado = structuredClone(porId.get(jugador.id));
          personajesLista.push(guardado);
          if (campana?.libro) heroesUnidos.push({ personaje: guardado.id, copiado_de: null });
        } else if (jugador.tipo === 'copia') {
          const original = porId.get(jugador.id);
          const creado = personajes.copiarACampana(original, { libro: campana.libro, existentes: ocupados, fecha: fechaHoy });
          ocupados.push(creado.id);
          personajesLista.push(creado);
          personajesNuevos.push(creado);
          heroesUnidos.push({ personaje: creado.id, copiado_de: original.id });
        } else {
          const opciones = {
            heroe_base: jugador.heroe_base,
            catalogo: catalogo ?? paqueteEntrada.catalogo,
            fecha: fechaHoy,
            id: personajes.idNuevo(jugador.heroe_base, ocupados),
            origen: campana?.libro ? `campana:${campana.libro}` : 'suelto',
          };
          if (typeof jugador.nombre === 'string' && jugador.nombre.trim()) opciones.nombre = jugador.nombre.trim();
          if (typeof jugador.jugador === 'string' && jugador.jugador.trim()) opciones.jugador = jugador.jugador.trim();
          const creado = personajes.crearPersonaje(opciones);
          ocupados.push(creado.id);
          personajesLista.push(creado);
          personajesNuevos.push(creado);
          if (campana?.libro) heroesUnidos.push({ personaje: creado.id, copiado_de: null });
        }
      }
      // Campo misión 2: un héroe de la reserva creado sin su arma inicial (catálogo antiguo) la recibe al entrar en la misión
      for (const pj of personajesLista) {
        if (catalogo?.equipo && armarPersonajeSinArma(pj, catalogo.equipo, { fecha: fechaHoy }) && !personajesNuevos.includes(pj)) personajesNuevos.push(pj);
      }
      paqueteResuelto = completarCatalogo(paqueteEntrada, catalogo, personajesLista);
    } else {
      const heroesPeticion = paqueteEntrada.peticion?.heroes ?? [];
      const fechaHoy = ahora().slice(0, 10);
      for (const heroe of heroesPeticion) {
        const idBase = `pj_${heroe}`;
        let guardado = null;
        if (almacen) {
          try { guardado = await almacen.cargar('personajes', idBase); } catch (_) { guardado = null; }
        }
        if (guardado && guardado.estado === 'activo' && guardado.heroe_base === heroe) {
          personajesLista.push(guardado);
          continue;
        }
        let idNuevo = idBase;
        if (guardado) {
          let ocupados = [];
          try { ocupados = (await almacen.listar('personajes')) ?? []; } catch (_) { ocupados = [idBase]; }
          idNuevo = personajes.idNuevo(heroe, ocupados);
        }
        const pj = personajes.crearPersonaje({ heroe_base: heroe, catalogo: paqueteEntrada.catalogo, fecha: fechaHoy, id: idNuevo });
        personajesLista.push(pj);
        personajesNuevos.push(pj);
      }
    }

    if (!rutaJugadores) {
      const catalogoVivo = catalogoDeApp();
      if (catalogoVivo && paqueteResuelto?.catalogo) {
        paqueteResuelto = structuredClone(paqueteResuelto);
        ponerImagenesVivas(paqueteResuelto.catalogo, catalogoVivo);
      }
    }

    // El catálogo de Personajes conserva algunas reglas de magia como texto humano.
    // El motor consume la misma regla en forma estructurada dentro de efectos_motor.
    // Se completa únicamente la copia de la misión y solo cuando no existe ya una regla.
    let paqueteAdaptado = paqueteResuelto;
    let informeAdaptacion = null;
    if (typeof motor.adaptarAlNumeroDeHeroes === 'function') {
      const resultadoAdaptacion = motor.adaptarAlNumeroDeHeroes(
        paqueteResuelto,
        personajesLista.length,
        { adaptar: adaptar !== false },
      );
      if (resultadoAdaptacion?.paquete && typeof resultadoAdaptacion.paquete === 'object') {
        paqueteAdaptado = resultadoAdaptacion.paquete;
      }
      informeAdaptacion = resultadoAdaptacion?.informe ?? null;
    }

    const paqueteConMagia = structuredClone(paqueteAdaptado);
    paqueteConMagia.catalogo ??= {};
    paqueteConMagia.catalogo.efectos_motor ??= {};
    for (const personaje of (rutaJugadores ? personajesLista : [])) {
      const base = personaje?.heroe_base;
      if (!base || paqueteConMagia.catalogo.efectos_motor[base]?.magia) continue;
      const declarada = paqueteConMagia.catalogo.personajes?.[base]?.magia;
      let magia = declarada && typeof declarada === 'object' && !Array.isArray(declarada)
        ? structuredClone(declarada) : null;
      if (typeof declarada === 'string') {
        const grupos = declarada.match(/(\d+)\s+grupos?/i);
        const sueltos = declarada.match(/(\d+)\s+(?:hechizos?\s+)?sueltos?/i);
        if (grupos || sueltos) magia = {
          ...(grupos ? { grupos: Number(grupos[1]) } : {}),
          ...(sueltos ? { sueltos: Number(sueltos[1]) } : {}),
        };
      }
      if (magia) paqueteConMagia.catalogo.efectos_motor[base] = { magia };
    }
    const paqParaMotor = paqueteParaMotor(paqueteConMagia, solapamiento);

    // Validar personajes
    for (const pj of personajesLista) {
      if (pj.estado === 'muerto') {
        throw new Error(`El personaje '${pj.id || pj.nombre || ''}' está muerto`);
      }
      if (!paqueteResuelto.catalogo?.personajes?.[pj.heroe_base]) {
        throw new Error(`El héroe base '${pj.heroe_base}' no existe en el catálogo de personajes`);
      }
    }

    // Convertir a figuras iniciales
    const figuras = personajesLista.map((personaje, i) =>
      personajes.aFiguraInicial(personaje, `h${i + 1}`, paqParaMotor.catalogo)
    );

    const opcionesNueva = {
      paquete: paqParaMotor,
      personajes: figuras.map((f) => ({ id: f.personaje ?? f.id, figura: f })),
    };
    if (ajustes !== undefined) {
      opcionesNueva.ajustes = ajustes;
    } else if (paqueteEntrada.ajustes !== undefined) {
      opcionesNueva.ajustes = paqueteEntrada.ajustes;
    }
    if (semilla !== undefined) {
      opcionesNueva.semilla = semilla;
    }

    const estadoInicial = motor.nuevaPartida(opcionesNueva);
    if (campana?.libro && typeof motor.repartoDeMagia === 'function') {
      try {
        const idsConCupo = new Set((motor.repartoDeMagia(estadoInicial)?.heroes ?? []).map((heroe) => heroe.heroe));
        const hojasPorId = new Map(personajesLista.map((pj) => [pj.id, pj]));
        for (const figura of estadoInicial.figuras ?? []) {
          const hoja = hojasPorId.get(figura?.personaje);
          if (idsConCupo.has(figura?.id) && Array.isArray(hoja?.hechizos) && hoja.hechizos.length > 0) {
            // R22: los aprendidos en la tienda no se reparten, así que se quedan (y sin gastar).
            figura.hechizos = (figura.hechizos ?? []).filter((h) => estadoInicial.datos?.catalogo?.equipo?.[h?.ref]?.se_aprende === true)
              .map((h) => ({ ...h, usado: false }));
          }
        }
      } catch (_) { /* si no se puede reconocer el cupo, se conserva el arranque anterior */ }
    }

    const partidaId = id ?? nuevoId();
    const idsPersonajes = personajesLista.map((p) => p.id);

    let partidaObj = motor.crearPartida(estadoInicial, {
      partida: partidaId,
      paquete: paqueteEntrada.id,
      personajes: idsPersonajes,
    });
    if (campana?.libro) partidaObj.campana = { libro: campana.libro, mision: campana.mision };
    else if (practica === true) partidaObj.practica = true;
    if (informeAdaptacion?.aplicada === true) partidaObj.adaptacion = structuredClone(informeAdaptacion);

    const fechaCreacion = ahora();
    partidaObj.creada = fechaCreacion;
    partidaObj.modificada = fechaCreacion;
    partidaObj.nombre = (typeof nombreElegido === 'string' && nombreElegido.trim())
      ? nombreElegido.trim().slice(0, 120)
      : nombrePorDefecto({
        mision: tituloDeMision({ estado: estadoInicial, paquete: paqueteEntrada }),
        heroes: personajesLista.map((p) => p?.nombre).filter(Boolean),
        fecha: fechaCreacion,
      });

    partidaObj = asignarMagiaGuardadaEnPartida(partidaObj, personajesLista).partida;

    for (const pj of personajesNuevos) {
      if (almacen) {
        try { await almacen.guardar('personajes', pj.id, structuredClone(pj)); } catch (err) { avisosLista.push(`No se pudo guardar el personaje: ${err?.message ?? err}`); }
      }
      emitirBus('personaje_cambiado', structuredClone(pj));
    }
    if (almacen) {
      try {
        await almacen.guardar('paquetes', paqueteResuelto.id, structuredClone(paqueteResuelto));
        await almacen.guardar('partidas', partidaObj.id, structuredClone(partidaObj));
      } catch (err) {
        avisosLista.push(`No se pudo guardar la partida: ${err?.message ?? err}`);
      }
    }

    trampasVistas.clear();
    partidaActual = partidaObj;
    paqueteActual = structuredClone(paqueteResuelto);
    personajesActuales = structuredClone(personajesLista);
    pilaRehacer = [];
    ordenMesaElegido = null;
    cierreCampanaAvisado = false;
    abrirLaminaDeEntrada();

    if (bus) {
      emitirBus('partida_guardada', structuredClone(partidaActual));
      emitirBus('estado_cambiado', structuredClone(partidaActual.estado));
      if (partidaActual.campana) emitirBus('campana_heroes_unidos', {
        ...structuredClone(partidaActual.campana),
        partida: partidaActual.id,
        heroes: structuredClone(heroesUnidos),
      });
    }

    return structuredClone(partidaActual.estado);
  }

  async function sobresDeCarpeta() {
    if (!ficheros) return [];
    let archivos;
    try { archivos = (await ficheros.listar('partidas')) ?? []; } catch (_) { return []; }
    const presentes = new Set(archivos.map((a) => a?.fichero).filter(Boolean));
    for (const fichero of cacheSobres.keys()) {
      if (!presentes.has(fichero)) cacheSobres.delete(fichero);
    }
    const resultado = [];
    for (const archivo of archivos) {
      if (!archivo?.fichero) continue;
      const clave = `${archivo.bytes ?? ''}|${archivo.modificado ?? ''}`;
      let entrada = cacheSobres.get(archivo.fichero);
      if (!entrada || entrada.clave !== clave) {
        try {
          const leido = leerSobre(await ficheros.leer('partidas', archivo.fichero));
          entrada = { clave, sobre: leido.ok ? leido.sobre : null };
        } catch (_) {
          entrada = { clave, sobre: null };
        }
        cacheSobres.set(archivo.fichero, entrada);
      }
      if (entrada.sobre) resultado.push({ fichero: archivo.fichero, sobre: entrada.sobre });
    }
    return resultado;
  }

  async function guardarPartida({ nombre } = {}) {
    if (!partidaActual) return { ok: false, motivo: 'sin_partida' };
    const limpio = typeof nombre === 'string' ? nombre.trim() : '';
    if (!limpio) return { ok: false, motivo: 'nombre_vacio' };

    partidaActual.nombre = limpio.slice(0, 120);
    partidaActual.modificada = ahora();
    if (almacen) {
      try {
        await almacen.guardar('partidas', partidaActual.id, structuredClone(partidaActual));
      } catch (error) {
        return { ok: false, motivo: 'almacen', mensaje: error?.message ?? String(error) };
      }
    }

    let fichero = null;
    let donde = 'este aparato';
    let sobrescrito = false;
    if (ficheros) {
      try {
        let estadoFicheros = await ficheros.estado();
        if (estadoFicheros?.modo === 'sin_elegir' && estadoFicheros.puedeElegirCarpeta === false) {
          await ficheros.usarInterno();
          estadoFicheros = await ficheros.estado();
        }
        // `servidorCaido`: había servidor de datos y ya no responde → se INTENTA escribir para que falle con su frase y no se calle.
        if (estadoFicheros?.modo !== 'sin_elegir' || estadoFicheros?.servidorCaido) {
          const sobre = crearSobre({
            partida: partidaActual,
            paquete: paqueteActual,
            personajes: personajesActuales,
            ahora,
          });
          if (partidaActual.campana) sobre.campana = structuredClone(partidaActual.campana);
          const resultado = await ficheros.guardar('partidas', {
            nombre: partidaActual.nombre,
            id: partidaActual.id,
            texto: JSON.stringify(sobre),
          });
          fichero = resultado?.fichero ?? null;
          sobrescrito = Boolean(resultado?.sobrescrito);
          donde = estadoFicheros?.etiqueta ?? 'este aparato';
          cacheSobres.clear();
        }
      } catch (error) {
        emitirBus('partida_guardada', structuredClone(partidaActual));
        return { ok: false, motivo: 'carpeta', mensaje: error?.message ?? String(error) };
      }
    }
    emitirBus('partida_guardada', structuredClone(partidaActual));
    return { ok: true, nombre: partidaActual.nombre, fichero, donde, sobrescrito };
  }

  async function continuar(id) {
    vaciarEscenas();
    if (!almacen) {
      throw new Error('No hay almacén disponible para continuar partida');
    }
    let part = await almacen.cargar('partidas', id);
    if (!part && ficheros) {
      const encontrado = (await sobresDeCarpeta()).find((item) => item.sobre.id === id);
      if (encontrado) {
        const sobre = encontrado.sobre;
        part = structuredClone(sobre.partida);
        await almacen.guardar('partidas', part.id, structuredClone(part));
        const paqueteId = sobre.paquete?.id ?? part.paquete_id ?? part.paquete;
        if (paqueteId && !(await almacen.cargar('paquetes', paqueteId))) {
          await almacen.guardar('paquetes', paqueteId, structuredClone(sobre.paquete));
        }
        for (const pj of sobre.personajes ?? []) {
          if (pj?.id && !(await almacen.cargar('personajes', pj.id))) {
            await almacen.guardar('personajes', pj.id, structuredClone(pj));
          }
        }
      }
    }
    if (!part) {
      throw new Error('Partida no encontrada');
    }
    const paqueteId = part.paquete_id ?? part.paquete;
    const paq = await almacen.cargar('paquetes', paqueteId);
    if (!paq) {
      throw new Error(`Paquete '${paqueteId}' no encontrado`);
    }

    const pjs = [];
    for (const pjId of part.personajes ?? []) {
      try {
        const pj = await almacen.cargar('personajes', pjId);
        if (pj) pjs.push(pj);
      } catch (_) {}
    }

    trampasVistas.clear();
    partidaActual = part;
    cierreCampanaAvisado = false;
    ordenMesaElegido = null;
    // A8r: partidas guardadas con un bloque movedizo caído que no llegó a bloquear su casilla (clave corta «bloque» sin resolver)
    try { motor.repararBloquesCaidos?.(partidaActual.estado); } catch (_) { /* un estado raro no impide continuar */ }
    // Campo misión 2 (29/11/2026): héroes creados sin su arma inicial (el Bárbaro sin Espada Ancha) la reciben al continuar; se aplica igual
    // al estado inicial para que la repetición del registro (deshacer) siga cuadrando, y se guarda en su hoja de personaje.
    try {
      const equipoApp = catalogoDeApp()?.equipo ?? null;
      if (equipoApp) {
        const cambios = armarFigurasSinArma([partidaActual.estado_inicial, partidaActual.estado], equipoApp);
        if (cambios.length > 0 && almacen) {
          await almacen.guardar('partidas', partidaActual.id, structuredClone(partidaActual));
          for (const pj of pjs) {
            if (armarPersonajeSinArma(pj, equipoApp, { fecha: ahora().slice(0, 10) })) {
              try { await almacen.guardar('personajes', pj.id, structuredClone(pj)); } catch (_) { /* la partida sigue */ }
            }
          }
        }
      }
    } catch (_) { /* una partida rara no impide continuar */ }
    // Campo misión 4 (01/12/2026): partidas empezadas antes de que la misión dijera qué piezas hay que llevar (arcones).
    try {
      let transporte = transporteDePaquete(paq);
      if (!transporte && part.campana?.libro && typeof deps.campanas === 'function') {
        const proveedor = deps.campanas();
        const paqCampana = await proveedor?.paqueteDeMision?.(part.campana.libro, part.campana.mision);
        transporte = transporteDePaquete(paqCampana);
      }
      if (completarTransporte([partidaActual.estado_inicial, partidaActual.estado], transporte) && almacen) {
        await almacen.guardar('partidas', partidaActual.id, structuredClone(partidaActual));
        if (paq?.plan?.objetivo && !paq.plan.objetivo.transporte) {
          paq.plan.objetivo.transporte = structuredClone(transporte);
          try { await almacen.guardar('paquetes', paqueteId, structuredClone(paq)); } catch (_) { /* la partida sigue */ }
        }
      }
    } catch (_) { /* sin campaña a mano, la partida sigue como estaba */ }
    // 13/12/2026 (Melar): partidas empezadas con una copia vieja de la misión (sin sus sucesos) o con el mazo de tesoro vacío.
    // Se completan desde la misión actual (la de la campaña, o la guardada) y la partida se «rebasa» aquí: deshacer no
    // vuelve a antes de este arreglo, porque el registro viejo no se repetiría igual con sucesos y cartas.
    try {
      let paqMision = null;
      if (part.campana?.libro && typeof deps.campanas === 'function') {
        paqMision = await deps.campanas()?.paqueteDeMision?.(part.campana.libro, part.campana.mision);
      }
      const cambios = completarMisionVieja(partidaActual.estado, paqMision ?? paq, partidaActual.registro);
      if (paqMision && !cambios.includes('mazo')) {
        cambios.push(...completarMisionVieja(partidaActual.estado, paq, partidaActual.registro));
      }
      ponerMarcasDeAvisos(partidaActual.estado_inicial, paqMision ?? paq); // para que «Deshacer» no las pierda
      if (cambios.length > 0) {
        partidaActual.estado_inicial = structuredClone(partidaActual.estado);
        partidaActual.base = partidaActual.registro?.length ?? 0;
        if (almacen) await almacen.guardar('partidas', partidaActual.id, structuredClone(partidaActual));
      }
    } catch (_) { /* sin misión a mano, la partida sigue como estaba */ }
    // 16/12/2026 (R3, regla de la casa): una puerta secreta hallada queda abierta. Las partidas guardadas antes
    // con secretas halladas y aún cerradas se abren aquí y la partida se «rebasa» (como el arreglo de Melar de arriba).
    try {
      const r = motor.abrirSecretasHalladas?.(partidaActual.estado);
      if (r?.abiertas > 0) {
        partidaActual.estado = r.estado;
        partidaActual.estado_inicial = structuredClone(r.estado);
        partidaActual.base = partidaActual.registro?.length ?? 0;
        if (almacen) await almacen.guardar('partidas', partidaActual.id, structuredClone(partidaActual));
      }
    } catch (_) { /* si falla, la partida sigue como estaba */ }
    // 18/12/2026 (R7, regla de la casa «Actualizar al continuar»): las partidas empezadas antes de un cambio de regla de
    // equipo o habilidad (Catalizador arcano y Ráfaga Arcana en la 0.33.0) se ponen al día con la regla actual y se «rebasan»
    // como las de arriba: deshacer no vuelve a antes de este arreglo, porque el registro viejo se jugó con la regla anterior.
    try {
      const cambiadas = ponerReglasAlDia(partidaActual.estado?.datos?.catalogo, solapamiento, catalogoDeApp());
      if (cambiadas.length > 0) {
        partidaActual.estado_inicial = structuredClone(partidaActual.estado);
        partidaActual.base = partidaActual.registro?.length ?? 0;
        if (almacen) await almacen.guardar('partidas', partidaActual.id, structuredClone(partidaActual));
      }
    } catch (_) { /* si falla, la partida sigue como estaba */ }
    // 21/12/2026: Armadura de Borin (y otros artefactos) puesta en una partida guardada antes de la 0.33.0: sus dados no contaban
    // hasta tocar el equipo. Se corrige la cifra y la partida se «rebasa» como las de arriba.
    try {
      if ((motor.ponerArtefactosAlDia?.(partidaActual.estado) ?? []).length > 0) {
        partidaActual.estado_inicial = structuredClone(partidaActual.estado);
        partidaActual.base = partidaActual.registro?.length ?? 0;
        if (almacen) await almacen.guardar('partidas', partidaActual.id, structuredClone(partidaActual));
      }
    } catch (_) { /* si falla, la partida sigue como estaba */ }
    // 23/12/2026 (R14, un objeto por hueco): los héroes de una partida empezada antes se ordenan una sola vez y se «rebasa» como arriba.
    try {
      if ((motor.ponerHuecosAlDia?.(partidaActual.estado) ?? []).length > 0) {
        partidaActual.estado_inicial = structuredClone(partidaActual.estado);
        partidaActual.base = partidaActual.registro?.length ?? 0;
        if (almacen) await almacen.guardar('partidas', partidaActual.id, structuredClone(partidaActual));
      }
    } catch (_) { /* si falla, la partida sigue como estaba */ }
    // 25/12/2026: la Coraza puesta o quitada en plena misión no cambiaba los dados de movimiento. Se corrige y se «rebasa» como arriba.
    try {
      if ((motor.ponerMovimientoAlDia?.(partidaActual.estado, partidaActual.registro) ?? []).length > 0) {
        partidaActual.estado_inicial = structuredClone(partidaActual.estado);
        partidaActual.base = partidaActual.registro?.length ?? 0;
        if (almacen) await almacen.guardar('partidas', partidaActual.id, structuredClone(partidaActual));
      }
    } catch (_) { /* si falla, la partida sigue como estaba */ }
    // 27/12/2026 (R25): un héroe sin arma tira 1 dado, ya no los de su carta. Se corrige la cifra guardada y se «rebasa» como arriba.
    try {
      if ((motor.ponerSinArmaAlDia?.(partidaActual.estado) ?? []).length > 0) {
        partidaActual.estado_inicial = structuredClone(partidaActual.estado);
        partidaActual.base = partidaActual.registro?.length ?? 0;
        if (almacen) await almacen.guardar('partidas', partidaActual.id, structuredClone(partidaActual));
      }
    } catch (_) { /* si falla, la partida sigue como estaba */ }
    // A8t: una partida guardada con un motor anterior puede no repetirse con las reglas de ahora («la acción 69 del registro fue rechazada al
    // repetirla» al deshacer): se comprueba una vez y, si no se repite, se «rebasa» (deshacer sigue desde aquí; lo anterior queda de historial)
    try {
      const v = motor.verificarRepeticion?.(partidaActual);
      if (v?.partida) partidaActual = v.partida;
    } catch (_) { /* si la comprobación falla, la partida se queda como estaba */ }
    // A10c: partidas ya empezadas enseñan las imágenes actuales (solo claves de imagen; cifras y reglas intactas).
    try {
      const vivo = catalogoDeApp();
      if (vivo) {
        const c1 = ponerImagenesVivas(partidaActual.estado?.datos?.catalogo, vivo);
        const c2 = ponerImagenesVivas(partidaActual.estado_inicial?.datos?.catalogo, vivo);
        const c3 = ponerImagenesVivas(paq?.catalogo, vivo);
        if ((c1 || c2) && almacen) {
          await almacen.guardar('partidas', partidaActual.id, structuredClone(partidaActual));
        }
        if (c3 && almacen) {
          try { await almacen.guardar('paquetes', paqueteId, structuredClone(paq)); } catch (_) { /* la partida sigue */ }
        }
      }
    } catch (_) { /* un catálogo raro no impide continuar */ }
    // R19: si se cerró con la pregunta del Tónico abierta, el ataque a medias se recupera del registro para contarlo al contestar.
    if (partidaActual.estado?.pendiente?.para === 'tonico_reflejos') {
      const ultimos = (partidaActual.registro ?? []).flatMap((r) => r?.eventos ?? []);
      const corte = ultimos.findLastIndex((e) => e?.tipo === 'ataque_declarado');
      if (corte >= 0) bufferEventos = structuredClone(ultimos.slice(corte));
    }
    paqueteActual = paq;
    personajesActuales = pjs;
    pilaRehacer = [];

    const magiaRestaurada = asignarMagiaGuardadaEnPartida(partidaActual, personajesActuales);
    partidaActual = magiaRestaurada.partida;
    if (magiaRestaurada.cambiada && almacen) {
      try { await almacen.guardar('partidas', partidaActual.id, structuredClone(partidaActual)); } catch (_) { /* se puede seguir y guardar después */ }
    }

    if (bus) {
      emitirBus('estado_cambiado', structuredClone(partidaActual.estado));
    }

    // 27/12/2026: se cerró con los dados de un suceso pedidos: se vuelve a enseñar su escena, luego los dados y luego solo el resultado.
    if (escenasHabilitadas && partidaActual.estado?.pendiente?.para === 'suceso') {
      const partes = partirAntesDeTirar([], partidaActual.estado);
      sucesoContado = partes.contado;
      const [paso] = construirGuion(partes.antes, lectorEscena());
      if (paso) {
        contadorPasos += 1;
        escenaActual = { ...paso, id: `p${contadorPasos}`, indice: 1, total: 1 };
      }
    }

    return structuredClone(partidaActual.estado);
  }

  async function listarPartidas() {
    const porId = new Map();
    if (almacen) {
      let ids = [];
      try { ids = (await almacen.listar('partidas')) ?? []; } catch (_) {}
      for (const id of ids) {
        try {
          const doc = await almacen.cargar('partidas', id);
          if (!doc?.id) continue;
          const resumen = resumenDePartida(doc, { nombresHeroes: nombreHeroes(doc.estado) });
          porId.set(doc.id, {
            id: doc.id, nombre: doc.nombre ?? null, ...resumen,
            fichas_heroes: fichasDeHeroes(doc.estado),
            modificada: doc.modificada ?? doc.creada ?? null,
            fichero: null, origen: 'aparato',
            titulo: resumen.mision,
            paquete_id: doc.paquete_id ?? doc.paquete ?? null,
            campana: structuredClone(doc.campana ?? null),
          });
        } catch (_) {}
      }
    }
    for (const { fichero, sobre } of await sobresDeCarpeta()) {
      const doc = sobre.partida;
      const resumen = sobre.resumen ?? resumenDePartida(doc, {
        nombresHeroes: (sobre.personajes ?? []).map((p) => p?.nombre).filter(Boolean),
      });
      const item = {
        id: sobre.id, nombre: sobre.nombre ?? doc.nombre ?? null, ...resumen,
        fichas_heroes: fichasDeHeroes(doc.estado),
        modificada: doc.modificada ?? sobre.guardada ?? null,
        fichero, origen: 'carpeta', titulo: resumen.mision,
        paquete_id: doc.paquete_id ?? doc.paquete ?? sobre.paquete?.id ?? null,
        campana: structuredClone(doc.campana ?? sobre.campana ?? null),
      };
      const anterior = porId.get(item.id);
      if (!anterior) porId.set(item.id, item);
      else {
        const ta = new Date(anterior.modificada).getTime();
        const tb = new Date(item.modificada).getTime();
        const elegido = (!Number.isNaN(tb) && (Number.isNaN(ta) || tb > ta)) ? item : anterior;
        porId.set(item.id, { ...elegido, fichero, origen: 'ambos' });
      }
    }
    await ponerTitulosDeCampana([...porId.values()]);
    return ordenarPartidas([...porId.values()]);
  }

  // 11/12/2026 (pedido del usuario): en la lista de partidas guardadas se ve «Campaña: <título>» en vez de solo «Campaña».
  // El título sale del libro (campana_id) y de la campaña; si falla, se usa el nombre del libro o nada.
  async function ponerTitulosDeCampana(items) {
    const conCampana = items.filter((item) => item?.campana?.libro);
    if (!conCampana.length || typeof deps.campanas !== 'function') return;
    let proveedor = null;
    try { proveedor = deps.campanas(); } catch (_) { return; }
    if (!proveedor || typeof proveedor.libro !== 'function') return;
    const porLibro = new Map();
    const tituloDeLibro = async (libroId) => {
      try {
        const libroDoc = await proveedor.libro(libroId);
        if (!libroDoc || libroDoc.ok === false) return null;
        if (libroDoc.campana_id && typeof proveedor.campana === 'function') {
          const campanaDoc = await proveedor.campana(libroDoc.campana_id);
          if (campanaDoc && campanaDoc.ok !== false && typeof campanaDoc.titulo === 'string' && campanaDoc.titulo.trim()) {
            return campanaDoc.titulo.trim();
          }
        }
        return typeof libroDoc.nombre === 'string' && libroDoc.nombre.trim() ? libroDoc.nombre.trim() : null;
      } catch (_) {
        return null;
      }
    };
    for (const item of conCampana) {
      const libroId = item.campana.libro;
      if (!porLibro.has(libroId)) porLibro.set(libroId, tituloDeLibro(libroId));
      const titulo = await porLibro.get(libroId);
      if (titulo) item.campana_titulo = titulo;
    }
  }

  async function borrarPartida(id) {
    let borrado = false;
    if (almacen) {
      try { borrado = Boolean(await almacen.borrar('partidas', id)) || borrado; } catch (_) {}
    }
    if (ficheros) {
      for (const { fichero, sobre } of await sobresDeCarpeta()) {
        if (sobre.id !== id) continue;
        try {
          await ficheros.borrar('partidas', fichero);
          cacheSobres.delete(fichero);
          borrado = true;
        } catch (_) {}
      }
    }
    if (borrado && partidaActual?.id === id) cerrarPartida();
    return borrado;
  }

  // `opts.silencioso`: el paso intermedio de un deshacer agrupado no guarda, no emite en el bus ni avisa a la pantalla (solo cuenta el estado final).
  async function ejecutarAplicar(accion, esRehacer = false, opts = {}) {
    if (hayEscena()) {
      return {
        aceptada: false,
        eventos: [],
        rechazo: 'escena_en_curso',
        mensaje: 'Termina de ver la jugada con «Continuar».',
      };
    }
    if (!partidaActual) {
      return {
        aceptada: false,
        eventos: [],
        rechazo: null,
        mensaje: 'No hay ninguna partida activa',
      };
    }

    try {
      const nombreConservado = partidaActual.nombre;
      recordarTrampas(partidaActual.estado);
      let accionAEjecutar = accion;
      if (accion?.tipo === 'iniciar_mision' && accion.orden == null && ordenMesaElegido) {
        accionAEjecutar = { ...accion, orden: [...ordenMesaElegido] };
      }
      const faseAntes = partidaActual.estado?.turno?.fase;
      const enVivo = escenasHabilitadas && todoEnPantalla() && (faseAntes === 'zargon' || faseAntes === 'heroes');
      // 28/12/2026: también con tablero se guarda cómo estaba todo antes, para que el turno de Zargon se vea paso a paso.
      const conMapa = escenasHabilitadas && (faseAntes === 'zargon' || faseAntes === 'heroes');
      if (registroAntesDeEscenas == null || (!escenaActual && bufferEventos.length === 0)) registroAntesDeEscenas = partidaActual.registro?.length ?? null;
      if (!conMapa) mapaAntesDeSucesos = null;
      else if (!mapaAntesDeSucesos || bufferEventos.length === 0) mapaAntesDeSucesos = modeloMapa(motor, partidaActual.estado);
      const res = typeof opts.rngAntes === 'number'
        ? motor.aplicarEnPartida(partidaActual, accionAEjecutar, { rng_antes: opts.rngAntes })
        : motor.aplicarEnPartida(partidaActual, accionAEjecutar);
      const eventos = res.eventos ?? [];
      const esRechazo = eventos.length === 1 && eventos[0]?.tipo === 'accion_rechazada';

      if (esRechazo) {
        const ev = eventos[0];
        const rechazo = ev.motivo ?? null;
        const mensaje = ev.mensaje ?? null;
        const detalle = ev.detalle ?? null;
        notificarSuscriptores({
          tipo: 'rechazo',
          accion: structuredClone(accion),
          rechazo,
          detalle,
        });
        return {
          aceptada: false,
          eventos: structuredClone(eventos),
          rechazo,
          detalle,
          mensaje,
        };
      }

      // Acción aceptada
      partidaActual = res.partida;
      if (nombreConservado != null) partidaActual.nombre = nombreConservado;

      // Mirada automática (§2)
      let eventosMirada = [];
      const tipoAccion = accion?.tipo;
      if (
        tipoAccion !== 'deshacer' &&
        ACCIONES_MIRADA_AUTOMATICA.has(tipoAccion) &&
        (partidaActual.estado?.turno?.fase === 'heroes' || partidaActual.estado?.fase === 'heroes') &&
        partidaActual.estado?.pendiente == null
      ) {
        const actorTurno =
          partidaActual.estado?.turno?.actor ??
          (partidaActual.estado?.actor !== 'jugador' ? partidaActual.estado?.actor : null);
        if (actorTurno) {
          const figuraActor = (partidaActual.estado?.figuras ?? []).find(
            (f) => f && f.id === actorTurno
          );
          if (
            figuraActor &&
            (!figuraActor.bando || ['heroe', 'aliado'].includes(figuraActor.bando)) &&
            figuraActor.vivo !== false &&
            Boolean(figuraActor.pos)
          ) {
            try {
              const resMirada = motor.aplicarEnPartida(partidaActual, {
                tipo: 'mirar',
                actor: actorTurno,
              });
              const evMirada = resMirada.eventos ?? [];
              const esRechazoMirada =
                evMirada.length === 1 && evMirada[0]?.tipo === 'accion_rechazada';
              if (!esRechazoMirada) {
                partidaActual = resMirada.partida;
                if (nombreConservado != null) partidaActual.nombre = nombreConservado;
                eventosMirada = evMirada;
              }
            } catch (_) {
              // Si el motor la rechaza o no está ofrecida, se ignora en silencio.
            }
          }
        }
      }

      partidaActual.modificada = ahora();

      if (accion?.tipo !== 'deshacer' && !esRehacer) {
        pilaRehacer = [];
      }

      if (almacen && !opts.silencioso) {
        try {
          await almacen.guardar('partidas', partidaActual.id, structuredClone(partidaActual));
        } catch (err) {
          avisosLista.push(`No se pudo guardar la partida: ${err?.message ?? err}`);
        }
      }

      const eventosJuntos = [...eventos, ...eventosMirada];
      const esDeshacerORehacer = accion?.tipo === 'deshacer' || esRehacer;
      if (escenasHabilitadas) {
        if (esDeshacerORehacer) { bufferEventos = []; sucesoContado = null; } // §2: deshacer/rehacer vacían el buffer sin crear pasos
        else {
          bufferEventos.push(...eventosJuntos);
          const visto = quitarYaContado(bufferEventos, sucesoContado);
          bufferEventos = visto.eventos;
          sucesoContado = visto.contado;
        }
      }

      if (opts.silencioso) {
        return { aceptada: true, eventos: structuredClone(eventos), rechazo: null, mensaje: null };
      }

      // §2: con dados pedidos a la mesa el buffer se conserva; en cualquier otro caso se construye el guion de lo acumulado.
      // 27/12/2026: si antes de esos dados ha pasado algo de la historia, eso sí se enseña ya: primero la escena, luego la tirada.
      const esperaDados = partidaActual.estado?.pendiente?.tipo === 'tirada';
      let trasLosDados = [];
      if (escenasHabilitadas && !esDeshacerORehacer && esperaDados) {
        const partes = partirAntesDeTirar(bufferEventos, partidaActual.estado, sucesoContado);
        bufferEventos = partes.antes;
        trasLosDados = partes.despues;
        sucesoContado = partes.contado;
      } else if (!esperaDados) sucesoContado = null;
      if (escenasHabilitadas && !esDeshacerORehacer && (!esperaDados || bufferEventos.length > 0)) {
        // R19: mientras se pregunta por el Tónico, el ataque a medias se guarda para contarlo entero después; lo de antes sí se cuenta ya.
        let porContar = trasLosDados;
        if (partidaActual.estado?.pendiente?.para === 'tonico_reflejos') {
          const corte = bufferEventos.findLastIndex((e) => e?.tipo === 'ataque_declarado');
          if (corte >= 0) porContar = bufferEventos.splice(corte);
        }
        try {
          const nuevosPasos = construirGuion(bufferEventos, lectorEscena(), { conSuceso: Boolean(mapaAntesDeSucesos), conHeroes: Boolean(mapaAntesDeSucesos) && enVivo });
          if (Array.isArray(nuevosPasos) && nuevosPasos.length > 0) {
            const mapaFinal = mapaAntesDeSucesos ? modeloMapa(motor, partidaActual.estado) : null;
            nuevosPasos.forEach((paso, k) => {
              contadorPasos += 1;
              paso.id = `p${contadorPasos}`;
              if (mapaAntesDeSucesos) {
                mapasDePaso.set(paso.id, mapaTrasSucesos(mapaAntesDeSucesos, bufferEventos.slice(0, paso.suceso), mapaFinal));
                if (enVivo) paso.en_vivo = faseAntes;
              }
              if (!enVivo) delete paso.suceso;
              paso.indice = k + 1;
              paso.total = nuevosPasos.length;
            });
            pasosEscena.push(...nuevosPasos);
            if (!escenaActual) {
              escenaActual = pasosEscena.shift();
              notificarSuscriptores({ tipo: 'escena', escena: escena() });
            }
          }
        } catch (err) {
          diagnosticosLista.push({ mensaje: 'error_guion', detalle: String(err?.message ?? err) });
        }
        // lo que queda por contar (Tónico) parte del tablero con lo ya contado
        if (mapaAntesDeSucesos && porContar.length > 0) mapaAntesDeSucesos = mapaTrasSucesos(mapaAntesDeSucesos, bufferEventos);
        bufferEventos = porContar;
      } else if (esperaDados && escenasHabilitadas && !esDeshacerORehacer) bufferEventos = trasLosDados;

      if (bus) {
        const eventosParaBus = partidaActual.practica === true
          ? eventosJuntos.filter((evento) => evento?.tipo !== 'recompensa_sugerida')
          : eventosJuntos;
        emitirBus('partida_guardada', structuredClone(partidaActual));
        emitirBus('eventos_emitidos', structuredClone(eventosParaBus));
        emitirBus('estado_cambiado', structuredClone(partidaActual.estado));
      }

      notificarSuscriptores({
        tipo: 'cambio',
        accion: structuredClone(accion),
        eventos: structuredClone(eventosJuntos),
        repeticion: esDeshacerORehacer,
      });

      // A8p: turno de Zargon de un solo clic. Si ya no queda nada que hacer en él y no hay escenas por ver, se termina solo.
      if (cierreZargonAutomatico && !esDeshacerORehacer && !hayEscena()) {
        await cerrarTurnoZargonSiProcede();
      }

      return {
        aceptada: true,
        eventos: structuredClone(eventos),
        rechazo: null,
        mensaje: null,
      };
    } catch (error) {
      return {
        aceptada: false,
        eventos: [],
        rechazo: null,
        mensaje: error?.message ?? String(error),
      };
    }
  }

  function aplicar(accion) {
    return encolar(() => ejecutarAplicar(accion, false));
  }

  // A8p: termina el turno de Zargon cuando ya no queda nada que hacer en él (sin monstruos por activar y sin dados pendientes de la mesa).
  async function cerrarTurnoZargonSiProcede() {
    if (!cierreZargonAutomatico) return null;
    const est = partidaActual?.estado;
    if (!est || est.fin != null || ['ganada', 'perdida', 'abandonada'].includes(est.mision?.estado) || est.turno?.fase !== 'zargon') {
      cierreZargonAutomatico = false;
      return null;
    }
    if (est.pendiente != null) return null; // se piden dados a la mesa: el turno sigue cuando se den
    const propuesta = motor.proponerZargon(est);
    cierreZargonAutomatico = false;
    if (propuesta?.tipo !== 'terminar_turno') return null;
    return ejecutarAplicar(propuesta);
  }

  // «Turno de Zargon» de un solo clic: los monstruos se mueven y atacan uno tras otro (cada acción se ve en su escena, con su «Continuar»)
  // y, al acabar, empieza el siguiente turno. Sin monstruos a la vista: un solo paso, directo al siguiente turno.
  async function turnoDeZargon() {
    const propuesta = propuestaZargon();
    if (propuesta?.accion?.tipo === 'terminar_turno') return aplicar(propuesta.accion);
    cierreZargonAutomatico = true;
    const res = await aplicar({ tipo: 'ejecutar_zargon', actor: 'zargon' });
    if (!res.aceptada) cierreZargonAutomatico = false;
    return res;
  }

  function cierreZargonPendiente() {
    return cierreZargonAutomatico;
  }

  async function deshacer() {
    return encolar(async () => {
      cierreZargonAutomatico = false;
      if (hayEscena()) {
        return { aceptada: false, eventos: [], rechazo: 'escena_en_curso', mensaje: 'Termina de ver la jugada con «Continuar».' };
      }
      if (!puedeDeshacer()) {
        return {
          aceptada: false,
          eventos: [],
          rechazo: 'no_hay_nada_que_deshacer',
          mensaje: baseDeshacer() > 0
            ? 'Esta partida se guardó con una versión anterior del juego: lo jugado hasta entonces ya no se puede deshacer. Desde aquí, sí.'
            : 'No hay acciones en el registro para deshacer',
        };
      }

      const reg = partidaActual.registro;
      const ultimo = reg[reg.length - 1];
      const esMiradaSinDireccion =
        ultimo?.accion?.tipo === 'mirar' &&
        ultimo.accion.direccion == null &&
        ultimo.accion.hacia == null;

      const anterior = reg.length - baseDeshacer() >= 2 ? reg[reg.length - 2] : null;
      const esCausanteListaA = anterior && ACCIONES_MIRADA_AUTOMATICA.has(anterior.accion?.tipo);

      const esAgrupada = esMiradaSinDireccion && esCausanteListaA;

      if (esAgrupada) {
        const accionCausante = structuredClone(anterior.accion);
        const resMirada = await ejecutarAplicar({ tipo: 'deshacer', actor: 'jugador' }, false, { silencioso: true });
        if (!resMirada.aceptada) {
          return resMirada;
        }
        const resCausante = await ejecutarAplicar({ tipo: 'deshacer', actor: 'jugador' }, false);
        if (resCausante.aceptada) {
          if (typeof anterior.rng_antes === 'number') dadosDeRehacer.set(accionCausante, anterior.rng_antes);
          pilaRehacer.push(accionCausante);
        }
        return resCausante;
      }

      const accionDeshecha = structuredClone(ultimo.accion);
      const res = await ejecutarAplicar({ tipo: 'deshacer', actor: 'jugador' }, false);
      if (res.aceptada) {
        if (typeof ultimo.rng_antes === 'number') dadosDeRehacer.set(accionDeshecha, ultimo.rng_antes);
        pilaRehacer.push(accionDeshecha);
      }
      return res;
    });
  }

  async function rehacer() {
    return encolar(async () => {
      cierreZargonAutomatico = false;
      if (hayEscena()) {
        return { aceptada: false, eventos: [], rechazo: 'escena_en_curso', mensaje: 'Termina de ver la jugada con «Continuar».' };
      }
      if (pilaRehacer.length === 0) {
        return {
          aceptada: false,
          eventos: [],
          rechazo: null,
          mensaje: 'No hay acciones para rehacer',
        };
      }
      const accion = pilaRehacer.pop();
      const res = await ejecutarAplicar(accion, true, { rngAntes: dadosDeRehacer.get(accion) });
      if (!res.aceptada) {
        pilaRehacer.push(accion);
      }
      return res;
    });
  }

  // A8t: en una partida «rebasada» (guardada con un motor anterior) las acciones de antes de la base siguen en el registro pero no se deshacen
  function baseDeshacer() {
    const base = partidaActual?.base;
    return typeof base === 'number' && base > 0 ? base : 0;
  }

  function puedeDeshacer() {
    return Boolean(partidaActual?.registro && partidaActual.registro.length > baseDeshacer());
  }

  function puedeRehacer() {
    return pilaRehacer.length > 0;
  }

  function actorActivo() {
    const est = partidaActual?.estado;
    if (!est) return 'jugador';
    if (est.fin != null || ['ganada', 'perdida', 'abandonada'].includes(est.mision?.estado)) {
      return 'jugador';
    }
    if (est.pendiente != null && est.pendiente.actor) {
      return est.pendiente.actor;
    }
    const fase = est.turno?.fase;
    if (fase === 'preparacion') return 'jugador';
    if (fase === 'heroes') return est.turno?.actor ?? 'jugador';
    if (fase === 'zargon') return 'zargon';
    return 'jugador';
  }

  function situacion() {
    if (!partidaActual?.estado) {
      return {
        hay_partida: false,
        nombre: null,
        mision: null,
        fase: null,
        ronda: null,
        actor: null,
        turno: null,
        pendiente: null,
        zargon: null,
        fin: null,
        practica: false,
        modo_dados: null,
        puede_deshacer: false,
        puede_rehacer: false,
      };
    }

    const est = partidaActual.estado;
    const esTerminada = est.fin != null || ['ganada', 'perdida', 'abandonada'].includes(est.mision?.estado);
    const fase = esTerminada ? 'terminada' : (est.turno?.fase ?? 'preparacion');
    const pendiente = describirPendiente(est);
    if (pendiente?.para === 'tonico_reflejos') {
      // R19: para decidir hay que saber qué ha pasado en el golpe que se está resolviendo.
      const { atacante, golpes, escudos } = est.pendiente.contexto ?? {};
      const f = motor.figuraPorId(est, atacante);
      const quien = f?.nombre ?? (f?.ref ? nombre(f.ref) : null) ?? 'Tu enemigo';
      const n = (v, uno, varios) => `${v} ${v === 1 ? uno : varios}`;
      pendiente.aviso = `${quien} saca ${n(golpes ?? 0, 'calavera', 'calaveras')} y tu tirada de defensa ${escudos > 0 ? `para ${escudos}` : 'no para ninguna'}.`;
    }
    if (pendiente?.para === 'salvar_heroe') {
      // El motor solo da el identificador («hechizo:…», «pocion:…», «morir»): aquí se pone lo que lee el jugador.
      for (const opcion of pendiente.opciones) {
        const [clase, ref] = String(opcion.id).split(/:(.*)/s);
        if (opcion.id === 'morir') opcion.etiqueta ??= 'No usar nada: muere';
        else if (clase === 'pocion') opcion.etiqueta ??= `Beber ${entrada(ref)?.nombre ?? 'la poción'}`;
        else if (clase === 'hechizo') opcion.etiqueta ??= `Lanzar ${entrada(ref)?.nombre ?? 'el hechizo de curar'}`;
      }
    }
    const modo_dados = est.ajustes?.dados_heroes ?? 'mesa';

    let zargon = null;
    if (fase === 'zargon' && !pendiente && !esTerminada) {
      zargon = propuestaZargon();
    }

    let fin = null;
    if (esTerminada) {
      const finEstado = est.fin ?? {};
      const cerrada = Boolean(finEstado.cerrada);
      const resultado = finEstado.resultado ?? est.mision?.estado ?? null;
      const motivo = finEstado.motivo ?? null;

      const heroes = (est.figuras ?? []).filter((f) => f && f.bando === 'heroe');
      const heroes_vivos = finEstado.heroes_vivos ?? heroes.filter((f) => f.vivo !== false).map((f) => f.id);
      const heroes_muertos = finEstado.heroes_muertos ?? heroes.filter((f) => f.vivo === false).map((f) => f.id);
      const heroes_salidos = structuredClone(finEstado.heroes_salidos ?? []);
      const cobran = structuredClone(finEstado.cobran ?? []);
      const sin_recompensa = structuredClone(finEstado.sin_recompensa ?? []);
      const objetivos = [
        ...(est.mision?.objetivo ? [{ rol: 'principal', descripcion: est.mision.objetivo.descripcion ?? 'Objetivo principal', cumplido: est.mision.objetivo.cumplido === true }] : []),
        ...(est.mision?.secundarios ?? []).map((obj) => ({ rol: 'secundario', descripcion: obj.descripcion ?? 'Objetivo secundario', cumplido: obj.cumplido === true })),
      ];

      const esPractica = partidaActual.practica === true;
      // 23/12/2026 (R12): sin lo que la misión ya entregó jugando; en campaña, lo que queda se da a UN héroe al anotar en el libro.
      const general = esPractica || !finEstado.recompensa_sugerida ? null : structuredClone(finEstado.recompensa_sugerida);
      if (Array.isArray(general?.objetos)) {
        general.objetos = premiosPorEntregar(general.objetos, est.mision?.momentos);
        if (general.objetos.length === 0) delete general.objetos;
      }
      const por_personaje = {};
      if (cerrada && !esPractica) {
        const resumen = motor.resumenMision(est);
        if (resumen?.recompensa_sugerida) {
          resumen.recompensa_sugerida = { ...resumen.recompensa_sugerida, objetos: partidaActual.campana ? [] : [...new Set(general?.objetos ?? [])] }; // cada héroe recibe la lista: uno repetido (Telor 12) es uno para cada uno
        }
        const por_heroe = general?.por_heroe ?? null;
        for (const pj of personajesActuales) {
          const figura = heroes.find((f) => f.personaje === pj.id || f.id === pj.id);
          // El caído no cobra la recompensa final (decisión 117: solo la cobra quien está en juego al ganar el objetivo).
          const baseRec = figura && figura.vivo === false
            ? { oro: 0, objetos: [], hechizos: [], notas: 'cayó en la misión' }
            : (figura && sin_recompensa.includes(figura.id)
              ? { oro: 0, objetos: [], hechizos: [], notas: 'salió de la partida sin cumplir el objetivo principal' }
              : personajes.sugerirRecompensa(pj, resumen));

          if (!por_heroe) {
            por_personaje[pj.id] = baseRec;
          } else {
            const hall = figura ? por_heroe[figura.id] : null;
            const oro_recibido = hall?.oro_recibido ?? 0;
            const objetos_hallados = Array.isArray(hall?.objetos) ? [...hall.objetos] : [];
            const oro_final = baseRec?.oro ?? 0;
            por_personaje[pj.id] = {
              ...baseRec,
              oro: oro_final + oro_recibido,
              objetos: [...(baseRec?.objetos ?? []), ...objetos_hallados],
              desglose: {
                oro_final,
                oro_hallado: oro_recibido,
                objetos_hallados,
              },
            };
          }
        }
      }
      // 16/12/2026: una recompensa de fin de misión que la clase del héroe no puede usar pasa al siguiente héroe del orden de turno
      // que sí pueda (no hay mapa para medir quién está más cerca). Si nadie puede, se la queda.
      if (cerrada && !esPractica && typeof personajes.claseAdmite === 'function') {
        const catRep = catalogoDeApp() ?? est.datos?.catalogo ?? {};
        const ordenTurno = (est.turno?.orden ?? []).map((id) => heroes.find((f) => f.id === id)?.personaje).filter(Boolean);
        const ordenPj = [...personajesActuales].sort((x, y) => {
          const ix = ordenTurno.indexOf(x.id); const iy = ordenTurno.indexOf(y.id);
          return (ix < 0 ? Infinity : ix) - (iy < 0 ? Infinity : iy);
        });
        for (const [i, pj] of ordenPj.entries()) {
          const rec = por_personaje[pj.id];
          if (!rec || !Array.isArray(rec.objetos)) continue;
          const hallados = rec.desglose?.objetos_hallados ?? [];
          rec.objetos = rec.objetos.filter((ref, k) => {
            if (k >= rec.objetos.length - hallados.length && hallados.length > 0) return true; // lo hallado ya lo repartió la partida
            let admite = true;
            try { admite = personajes.claseAdmite(pj, ref, catRep); } catch (_) { admite = true; }
            if (admite) return true;
            for (let paso = 1; paso < ordenPj.length; paso++) {
              const otro = ordenPj[(i + paso) % ordenPj.length];
              const recOtro = por_personaje[otro.id];
              if (!recOtro || recOtro.notas === 'cayó en la misión') continue;
              let puede = false;
              try { puede = personajes.claseAdmite(otro, ref, catRep); } catch (_) { puede = false; }
              if (!puede) continue;
              recOtro.objetos = [...(recOtro.objetos ?? []), ref];
              (recOtro.recibidos ??= []).push({ objeto: ref, de: pj.id, motivo: 'no_puede_usarlo' });
              return false;
            }
            return true;
          });
        }
      }

      fin = {
        resultado,
        motivo,
        heroes_vivos,
        heroes_muertos,
        heroes_salidos,
        cobran,
        sin_recompensa,
        objetivos,
        cerrada,
        practica: esPractica,
        recompensa: {
          general,
          por_personaje,
          ...((cerrada && !esPractica) ? { por_heroe: general?.por_heroe ?? {} } : {}),
        },
      };

      const supervivientes = esPractica ? [] : structuredClone(finEstado.supervivientes ?? []);
      const hallazgos = esPractica ? [] : structuredClone(finEstado.hallazgos ?? []);
      const supSet = new Set(supervivientes);
      const oro_hallado_total = esPractica ? 0 : hallazgos
        .filter((h) => supSet.has(h.heroe))
        .reduce((sum, h) => sum + (h.oro ?? 0), 0);
      const hay_oro_que_repartir = !esPractica && oro_hallado_total > 0 && supervivientes.length >= 2;
      const reparto_oro = (!esPractica && cerrada) ? (finEstado.reparto_oro ?? null) : null;

      fin.supervivientes = supervivientes;
      fin.hallazgos = hallazgos;
      fin.oro_hallado_total = oro_hallado_total;
      fin.hay_oro_que_repartir = hay_oro_que_repartir;
      fin.reparto_oro = reparto_oro;
    }

    return {
      hay_partida: true,
      practica: partidaActual.practica === true,
      nombre: partidaActual.nombre ?? null,
      mision: {
        id: est.mision?.id ?? null,
        titulo: est.mision?.titulo ?? null,
        estado: est.mision?.estado ?? null,
        objetivo: structuredClone(est.mision?.objetivo ?? null),
        secundarios: structuredClone(est.mision?.secundarios ?? []),
      },
      // En las misiones con puerta de entrada no se espera sitio en la escalera.
      sitiosEscalera: est.tablero?.entrada ? null : casillasDePieza(est.tablero?.escalera).length,
      fase,
      ronda: est.turno?.ronda ?? 1,
      actor: actorActivo(),
      turno: {
        actor: est.turno?.actor ?? null,
        accion_usada: Boolean(est.turno?.accion_usada),
        movimiento: structuredClone(est.turno?.movimiento ?? null),
        orden: Array.isArray(est.turno?.orden) ? structuredClone(est.turno.orden) : null,
      },
      pendiente,
      zargon,
      fin,
      modo_dados,
      todo_en_pantalla: todoEnPantalla(),
      puede_deshacer: puedeDeshacer(),
      puede_rehacer: puedeRehacer(),
    };
  }

  function parametroDe(plantilla) {
    if (!partidaActual?.estado || !plantilla || typeof plantilla !== 'object') return null;
    const est = partidaActual.estado;
    const tipo = plantilla.tipo;

    if (tipo === 'atacar') {
      if (plantilla.objetivo === undefined) {
        const opciones = motor.objetivosValidos(est, plantilla);
        return { campo: 'objetivo', opciones, multiple: false };
      }
      return null;
    }

    if (tipo === 'mover') {
      // La plantilla del motor trae una `ruta` de ejemplo de un paso: se ignora y completar() la sustituye.
      const res = motor.casillasAlcanzables?.(est, plantilla.actor);
      const opciones = res?.casillas ?? [];
      return { campo: 'ruta', opciones, multiple: false };
    }

    if (tipo === 'lanzar_hechizo') {
      if (plantilla.objetivos === undefined && plantilla.objetivo === undefined) {
        const opciones = motor.objetivosValidos(est, plantilla);
        if (opciones.length === 0) return null;
        return { campo: 'objetivos', opciones, multiple: true };
      }
      return null;
    }

    if (tipo === 'dar_objeto' || tipo === 'pasar_botin') {
      if (plantilla.a === undefined) {
        const opciones = motor.objetivosValidos(est, plantilla);
        if (opciones.length === 0) return null;
        return { campo: 'a', opciones, multiple: false };
      }
      return null;
    }

    if (tipo === 'usar_objeto') {
      // R19: un frasco va a un solo objetivo; el que se aplica uno mismo no pregunta nada.
      const dirigido = est.datos?.catalogo?.efectos_motor?.[plantilla.objeto]?.objetivos;
      if (dirigido?.dirigido === true) {
        if (dirigido.tipo === 'lanzador' || plantilla.objetivo !== undefined || plantilla.objetivos !== undefined) return null;
        const opciones = motor.objetivosValidos(est, plantilla);
        return opciones.length === 0 ? null : { campo: 'objetivos', opciones, multiple: false, uno: true };
      }
      if (plantilla.objetivos === undefined && plantilla.objetivo === undefined) {
        const opciones = motor.objetivosValidos(est, plantilla);
        if (opciones.length === 0) return null;
        return { campo: 'objetivos', opciones, multiple: true };
      }
      return null;
    }

    if (tipo === 'activar_habilidad') {
      if (plantilla.objetivo === undefined) {
        const opciones = motor.objetivosValidos(est, plantilla);
        if (opciones.length === 0) return null;
        return { campo: 'objetivo', opciones, multiple: false };
      }
      return null;
    }

    return null;
  }

  function completar(plantilla, valor) {
    // A3f: en la hoja de ataque el objetivo ya se eligió en la plantilla (plantilla.objetivo); no hay parámetro pendiente que completar.
    if (plantilla?.tipo === 'atacar' && plantilla.objetivo !== undefined && valor != null) {
      const accionAtaque = structuredClone(plantilla);
      delete accionAtaque.habilitada;
      delete accionAtaque.motivo;
      delete accionAtaque.grupo;
      delete accionAtaque.parametro;
      accionAtaque.objetivo = valor;
      return accionAtaque;
    }
    const param = parametroDe(plantilla);
    if (!param) {
      if (plantilla?.tipo === 'iniciar_mision') {
        const accionIniciar = structuredClone(plantilla);
        delete accionIniciar.habilitada;
        delete accionIniciar.motivo;
        delete accionIniciar.grupo;
        delete accionIniciar.parametro;
        if (Array.isArray(valor)) {
          accionIniciar.orden = valor;
        } else if (ordenMesaElegido) {
          accionIniciar.orden = [...ordenMesaElegido];
        }
        return accionIniciar;
      }
      throw new Error(`La plantilla de acción '${plantilla?.tipo}' no tiene ningún parámetro que completar`);
    }
    const { campo, opciones, multiple, uno } = param;
    let valorFinal;

    if (campo === 'ruta') {
      if (typeof valor === 'string') {
        const match = opciones.find((o) => o.pos === valor);
        if (!match) {
          throw new Error(`La casilla '${valor}' no es alcanzable`);
        }
        valorFinal = match.ruta;
      } else if (Array.isArray(valor)) {
        const match = opciones.find((o) => {
          if (!Array.isArray(o.ruta) || o.ruta.length !== valor.length) return false;
          return o.ruta.every((c, i) => c === valor[i]);
        });
        if (!match) {
          throw new Error('La ruta especificada no es una de las rutas alcanzables');
        }
        valorFinal = valor;
      } else {
        throw new Error('El valor para la ruta debe ser una casilla destino o una ruta');
      }
    } else if (multiple) {
      const lista = Array.isArray(valor) ? valor : [valor];
      if (lista.length === 0) {
        throw new Error('Debe seleccionarse al menos un objetivo');
      }
      for (const v of lista) {
        if (!opciones.includes(v)) {
          throw new Error(`El objetivo '${v}' no es válido`);
        }
      }
      valorFinal = lista;
    } else {
      if (!opciones.includes(valor)) {
        throw new Error(`El valor '${valor}' no es válido para el campo '${campo}'`);
      }
      valorFinal = valor;
    }

    const accion = structuredClone(plantilla);
    delete accion.habilitada;
    delete accion.motivo;
    delete accion.grupo;
    delete accion.parametro;
    accion[campo] = uno === true ? [valorFinal] : valorFinal; // R19: un solo objetivo, pero la acción lleva lista
    return accion;
  }

  // A8d: `acciones()` y `modeloTurno()` cuestan ~120-150 ms y la pantalla las pide varias veces por repintado. Cada acción aceptada
  // produce un `estado` NUEVO (el motor no muta el anterior), así que se guardan por identidad del estado y se entregan COPIAS.
  const cacheAcciones = new WeakMap();
  const cacheModeloTurno = new WeakMap();

  function acciones(actor) {
    if (!partidaActual?.estado) {
      return { actor: actor ?? 'jugador', lista: [] };
    }
    const act = actor ?? actorActivo();
    const est = partidaActual.estado;
    let porActor = cacheAcciones.get(est);
    if (!porActor) { porActor = new Map(); cacheAcciones.set(est, porActor); }
    if (porActor.has(act)) {
      return { actor: act, lista: structuredClone(porActor.get(act)) };
    }
    let posibles = motor.accionesPosibles(est, act) ?? [];

    if (est.pendiente != null) {
      posibles = posibles.filter((item) => item.motivo !== 'pendiente_sin_resolver');
    }

    const lista = posibles.map((plantilla) => {
      const grupo = grupoDeAccion(plantilla.tipo);
      const parametro = parametroDe(plantilla);
      return { ...structuredClone(plantilla), grupo, parametro };
    });
    porActor.set(act, lista);

    return {
      actor: act,
      lista: structuredClone(lista),
    };
  }

  function alcanzables(figuraId) {
    if (!partidaActual?.estado) return [];
    const res = motor.casillasAlcanzables(partidaActual.estado, figuraId);
    return structuredClone(res?.casillas ?? []);
  }

  function propuestaZargon() {
    if (!partidaActual?.estado) return null;
    const est = partidaActual.estado;
    if (est.fin != null || ['ganada', 'perdida', 'abandonada'].includes(est.mision?.estado)) {
      return null;
    }
    if (est.pendiente != null) return null;
    if (est.turno?.fase !== 'zargon') return null;

    const accion = motor.proponerZargon(est);
    if (!accion) return null;

    const monstruoId = accion.monstruo ?? (accion.tipo === 'lanzar_hechizo' ? accion.actor : null);
    let nombreMonstruo = null;
    if (monstruoId) {
      const fig = motor.figuraPorId(est, monstruoId);
      if (fig) {
        nombreMonstruo = nombre(fig.ref) ?? fig.nombre ?? fig.ref ?? fig.id;
      }
    }

    return {
      accion: structuredClone(accion),
      resumen: {
        tipo: accion.tipo,
        monstruo: monstruoId,
        nombre: nombreMonstruo,
        hechizo: accion.hechizo ?? null,
      },
    };
  }

  function confirmarZargon() {
    const prop = propuestaZargon();
    if (!prop) {
      throw new Error('No hay propuesta de Zargon para confirmar');
    }
    return aplicar(prop.accion);
  }

  function ejecutarTurnoZargon() {
    return aplicar({ tipo: 'ejecutar_zargon', actor: 'zargon' });
  }

  function tirada(resultados) {
    const sit = situacion();
    if (!sit.pendiente || sit.pendiente.tipo !== 'tirada') {
      throw new Error('No hay ninguna tirada pendiente');
    }
    const accion = respuestaTirada(sit.pendiente, resultados);
    return aplicar(accion);
  }

  function eleccion(id) {
    const sit = situacion();
    if (!sit.pendiente || sit.pendiente.tipo !== 'eleccion') {
      throw new Error('No hay ninguna elección pendiente');
    }
    const accion = respuestaEleccion(sit.pendiente, id);
    return aplicar(accion);
  }

  function repartoOroPrevisto(modo) {
    const modoEfectivo = modo === 'equitativo' ? 'equitativo' : 'cada_uno';
    const est = partidaActual?.estado;
    if (!est) {
      return { modo: modoEfectivo, por_heroe: {} };
    }
    const esTerminada = est.fin != null || ['ganada', 'perdida', 'abandonada'].includes(est.mision?.estado);
    if (!esTerminada) {
      return { modo: modoEfectivo, por_heroe: {} };
    }
    if (typeof motor.repartirOroHallado === 'function') {
      return motor.repartirOroHallado(est, modoEfectivo);
    }
    return { modo: modoEfectivo, por_heroe: {} };
  }

  function payloadCampana() {
    if (!partidaActual?.campana || !situacion().fin?.cerrada) return null;
    const payload = resultadoParaCampana({
      situacion: { ...situacion(), partida: partidaActual.id },
      estado: partidaActual.estado,
      personajes: personajesActuales,
      paquete: paqueteActual,
      campana: partidaActual.campana,
    });
    payload.partida = partidaActual.id;
    return payload;
  }

  function avisarCampana() {
    const payload = payloadCampana();
    if (!payload) return null;
    emitirBus('campana_mision_cerrada', structuredClone(payload));
    return structuredClone(payload);
  }

  function campana() {
    return partidaActual?.campana ? structuredClone(partidaActual.campana) : null;
  }

  async function cerrarMision(opciones) {
    const accion = { tipo: 'cerrar_mision', actor: 'jugador' };
    if (opciones && (opciones.reparto_oro === 'equitativo' || opciones.reparto_oro === 'cada_uno')) {
      accion.reparto_oro = opciones.reparto_oro;
    }
    const resultado = await aplicar(accion);
    if (resultado?.aceptada && partidaActual?.campana && !cierreCampanaAvisado && situacion().fin?.cerrada) {
      cierreCampanaAvisado = true;
      avisarCampana();
    }
    return resultado;
  }

  function abandonar() {
    return aplicar({ tipo: 'abandonar_mision', actor: 'jugador' });
  }

  function salirDeLaPartida() {
    return aplicar({ tipo: 'salir_de_la_partida', actor: 'jugador' });
  }

  function mapa() {
    if (!partidaActual?.estado) return null;
    return modeloMapa(motor, partidaActual.estado);
  }

  // C1: suelos especiales que se ven ahora (casilla → tipo) y fondo que le toca a una animación.
  function suelos() {
    return suelosVisibles(paqueteActual, partidaActual?.estado);
  }

  function losetas() {
    return losetasVisibles(paqueteActual, partidaActual?.estado);
  }

  function fondoEscena(paso) {
    if (!paqueteActual) return null;
    const plan = paqueteActual.plan ?? {};
    const paquete = plan.fondos ? paqueteActual : { ...paqueteActual, plan: { ...plan, fondos: FONDOS_GENERALES } };
    const casillas = mapa()?.casillas ?? [];
    return fondoDeEscena(paso, paquete, partidaActual?.estado, (pos) => casillas.find((c) => c?.pos === pos)?.tipo ?? 'sala');
  }

  function figura(id) {
    if (!partidaActual?.estado) return null;
    const f = motor.figuraPorId(partidaActual.estado, id);
    return f ? structuredClone(f) : null;
  }

  function heroes() {
    if (!partidaActual?.estado) return [];
    const figs = (partidaActual.estado.figuras ?? []).filter((f) => f && f.bando === 'heroe');
    return structuredClone(figs.map((f) => ({ ...f, fuera: f.fuera ?? null, cobra: f.cobra ?? null })));
  }

  function entrada(ref) {
    if (!ref || !partidaActual?.estado) return null;
    const ent = motor.entradaCatalogo(partidaActual.estado, ref);
    return ent ? structuredClone(ent) : null;
  }

  function nombre(ref) {
    if (!ref) return null;
    const ent = entrada(ref);
    return ent?.nombre ?? ref;
  }

  // A8t (regla de la casa, decisión 111): ¿esta trampa es un bloque ya caído que se puede despejar? (la hoja de Acción dice «Despejar bloque»)
  function esBloqueCaido(trampaId) {
    const est = partidaActual?.estado;
    if (!est || trampaId == null || typeof motor.bloqueCaidoDe !== 'function') return false;
    const trampa = (est.tablero?.trampas ?? []).find((t) => t?.id === trampaId);
    return motor.bloqueCaidoDe(est, trampa) != null;
  }

  function miniatura(ref) {
    if (!ref) return null;
    const ent = entrada(ref);
    if (ent?.miniatura_estado !== 'pendiente' && esDibujoPropio(ent?.miniatura)) {
      return ent.miniatura;
    }
    if (paqueteActual?.miniaturas?.[ref]) {
      return paqueteActual.miniaturas[ref];
    }
    return ent?.miniatura ?? null;
  }

  /** Ataque de lejos y de cerca con lo que lleva puesto, con la misma cuenta que la ficha del héroe; null si no se puede contar. */
  function ataquesDeFigura(f) {
    if (f?.bando !== 'heroe' || !f.base || f.requisado) return null;
    const base = { ...f.base, ...(f.ataque_por_modalidad ? { ataque_por_modalidad: f.ataque_por_modalidad } : {}) };
    const equipo = (f.equipo ?? []).map((it) => (typeof it === 'string' ? { ref: it } : it));
    try {
      return ataquesDeFicha({ heroe_base: f.ref, equipo, habilidades: f.habilidades, caracteristicas: { base, ajustes: { ataque_dados: f.base.ajuste_ataque } } },
        partidaActual.estado.datos?.catalogo ?? {});
    } catch (_) { return null; }
  }

  function desgloseDeFigura(f, dados) {
    const base = f?.base && typeof f.base === 'object' ? f.base : null;
    if (!base || f.bando !== 'heroe') return null;
    const cifra = (v) => (Number.isInteger(v) ? v : null);
    const resultado = {};
    const cerrar = (clave, vBase, partes, total) => {
      if (vBase == null || total == null) return;
      const suma = vBase + partes.reduce((t, p) => t + p.valor, 0);
      if (total !== suma) partes.push({ texto: 'efectos de la partida', valor: total - suma });
      resultado[clave] = { base: vBase, total, partes: partes.filter((p) => p.valor !== 0) };
    };
    const equipados = (f.equipo ?? []).filter((it) => typeof it === 'object' && it?.equipado === true).map((it) => it.ref ?? it.id);
    // Ataque: la cuenta de la ficha para el arma que tiene en la mano (R14).
    const huecoMano = f.arma ? huecoDe(entrada(f.arma), f.arma) : 'cerca';
    const deMano = esHuecoDeArma(huecoMano) ? ataquesDeFigura(f)?.[huecoMano] : null;
    if (deMano) cerrar('ataque', deMano.base, deMano.partes.map((p) => ({ ...p })), dados.ataque);
    else cerrar('ataque', cifra(base.ataque_dados ?? base.ataque), [], dados.ataque);
    const bD = cifra(base.defensa_dados ?? base.defensa);
    const partesD = [];
    for (const ref of equipados) {
      const e = entrada(ref);
      if (ref === f.arma || esHuecoDeArma(huecoDe(e, ref))) continue;
      const c = cifra(e?.defensa_dados) ?? cifra(e?.bonus?.defensa_dados);
      if (c) partesD.push({ texto: nombre(ref), valor: c });
    }
    cerrar('defensa', bD, partesD, dados.defensa);
    const bM = cifra(base.movimiento_dados ?? base.movimiento);
    const frena = equipados.find((ref) => cifra(entrada(ref)?.dados_movimiento_max) != null && entrada(ref).dados_movimiento_max < bM);
    cerrar('movimiento', bM, frena ? [{ texto: nombre(frena), valor: entrada(frena).dados_movimiento_max - bM }] : [], dados.movimiento);
    return resultado;
  }

  /** Sello de la puerta que el héroe del turno tiene al lado: { motivo } con lo que dice la misión; null si no está al lado o no está sellada. */
  function selloDePuertaAlLado(id) {
    const estado = partidaActual?.estado;
    const puerta = (estado?.tablero?.puertas ?? []).find((p) => String(p?.id) === String(id));
    const pos = (estado?.figuras ?? []).find((f) => f?.id === estado?.turno?.actor)?.pos;
    if (!puerta?.sello || !pos) return null;
    const { a, b } = bordePuerta(puerta);
    return pos === a || pos === b ? { motivo: puerta.sello.motivo ?? null } : null;
  }

  /** El héroe tal como está ahora en la partida, con la forma de su ficha, para la hoja de equipo (25/12/2026). null si no es un héroe. */
  function personajeEnPartida(figuraId) {
    const f = partidaActual?.estado ? motor.figuraPorId(partidaActual.estado, figuraId) : null;
    if (f?.bando !== 'heroe' || f.requisado) return null;
    const ficha = structuredClone(personajesActuales.find((p) => p.id === f.personaje) ?? {});
    const equipo = (f.equipo ?? []).map((it) => (typeof it === 'string' ? { ref: it } : { ...it, ref: it.ref ?? it.id }));
    const hechizos = (f.hechizos ?? []).map((h) => (typeof h === 'string' ? { ref: h } : { ...h, ref: h.ref ?? h.id }));
    return { ...ficha, id: ficha.id ?? f.id, nombre: f.nombre ?? ficha.nombre ?? nombre(f.ref), heroe_base: ficha.heroe_base ?? f.ref, equipo, hechizos };
  }

  function hoja(figuraId) {
    if (!partidaActual?.estado) return null;
    const f = motor.figuraPorId(partidaActual.estado, figuraId);
    if (!f) return null;
    const ent = f.ref ? entrada(f.ref) : null;
    const nom = f.nombre ?? ent?.nombre ?? f.ref ?? f.id;
    const clase = f.clase ?? ent?.clase ?? '';
    const pc = f.pc ?? 0;
    const pc_max = f.pc_max ?? f.pc ?? 0;
    const pm = f.pm ?? 0;
    const pm_max = f.pm_max ?? f.pm ?? 0;
    const dados = {
      ataque: f.ataque_dados ?? ent?.stats?.ataque ?? 0,
      defensa: f.defensa_dados ?? ent?.stats?.defensa ?? 0,
      movimiento: f.movimiento_dados ?? f.movimiento ?? ent?.stats?.movimiento ?? 0,
    };
    // R14 (23/12/2026): con un arma de distancia puesta se enseñan las dos cifras, la de lejos y la de cerca.
    const ataques = ataquesDeFigura(f);
    if (ataques?.lejos) dados.ataque_texto = `${ataques.lejos.total} a distancia · ${ataques.cerca.total} cuerpo a cuerpo`;
    const equipo = (f.equipo ?? []).map((it) => {
      const ref = typeof it === 'string' ? it : (it.ref ?? it.id);
      return {
        ref,
        nombre: nombre(ref),
        equipado: typeof it === 'object' ? Boolean(it.equipado) : false,
        cantidad: typeof it === 'object' && typeof it.cantidad === 'number' ? it.cantidad : 1,
      };
    });
    const hechizos = (f.hechizos ?? []).map((h) => {
      const ref = typeof h === 'string' ? h : (h.ref ?? h.id);
      return {
        ref,
        nombre: nombre(ref),
        usado: typeof h === 'object' ? Boolean(h.usado) : false,
        grupo: typeof h === 'object' ? (h.grupo ?? null) : null,
      };
    });
    const habilidades = (f.habilidades ?? []).map((hab) => {
      const ref = typeof hab === 'string' ? hab : (hab.ref ?? hab.id);
      return {
        ref,
        nombre: nombre(ref),
      };
    });
    const estados_activos = (Array.isArray(f.estados) ? f.estados : []).map((st) => {
      const ref = typeof st === 'string' ? st : (st?.ref ?? null);
      const restante = (typeof st === 'object' && Number.isInteger(st?.restante)) ? st.restante : null;
      const entRef = ref ? entrada(ref) : null;
      const listaEfectos = entRef?.efecto_motor?.efectos
        ?? (ref ? partidaActual.estado?.datos?.catalogo?.efectos_motor?.[ref]?.efectos : null)
        ?? [];
      const efectoEstado = Array.isArray(listaEfectos)
        ? listaEfectos.find((e) => e?.tipo === 'estado')
        : null;

      const modificadores = Array.isArray(efectoEstado?.modificadores)
        ? structuredClone(efectoEstado.modificadores)
        : [];
      const duracion = efectoEstado?.duracion != null
        ? (typeof efectoEstado.duracion === 'object' ? structuredClone(efectoEstado.duracion) : efectoEstado.duracion)
        : null;
      const rompe_con = Array.isArray(efectoEstado?.rompe_con)
        ? structuredClone(efectoEstado.rompe_con)
        : [];

      return {
        ref,
        nombre: nombre(ref),
        modificadores,
        duracion,
        rompe_con,
        restante,
      };
    });
    // 16/12/2026: la carta enseña de dónde sale cada cifra (carta + lo que lleva equipado + efectos de la partida).
    const desglose = desgloseDeFigura(f, dados);
    return {
      id: f.id,
      nombre: nom,
      clase,
      pc,
      pc_max,
      pm,
      pm_max,
      dados,
      desglose,
      equipo,
      hechizos,
      habilidades,
      oro: f.oro ?? 0,
      estados: structuredClone(f.estados ?? []),
      estados_activos,
      vivo: f.vivo !== false,
    };
  }

  function modeloTurno() {
    if (!partidaActual?.estado) return null;
    const estCache = partidaActual.estado;
    if (cacheModeloTurno.has(estCache)) {
      const guardado = cacheModeloTurno.get(estCache);
      return guardado === null ? null : structuredClone(guardado);
    }
    const resultado = calcularModeloTurno();
    cacheModeloTurno.set(estCache, resultado === null ? null : structuredClone(resultado));
    return resultado;
  }

  function calcularModeloTurno() {
    if (!partidaActual?.estado) return null;
    const sit = situacion();
    if (!sit.hay_partida || sit.fase !== 'heroes' || sit.pendiente != null) {
      return null;
    }
    const acc = acciones();
    const actor = sit.turno?.actor ?? acc.actor;
    const ayudas = {
      categoriaDe: (ref) => entrada(ref)?.categoria,
      entradaDe: (ref) => entrada(ref),
      gastaAccion: (ref) => partidaActual?.estado?.datos?.catalogo?.efectos_motor?.[ref]?.gasta_accion !== false,
      nombreDe: (ref) => {
        const f = partidaActual?.estado ? motor.figuraPorId(partidaActual.estado, ref) : null;
        if (f) return f.nombre ?? (f.ref ? nombre(f.ref) : null) ?? f.ref ?? f.id;
        return nombre(ref);
      },
      listaJugador: acciones('jugador').lista,
      heroes: heroes().map((h) => ({
        id: h.id,
        nombre: h.nombre ?? nombre(h.ref) ?? h.id,
        ref: h.ref ?? null,
        fuera: h.fuera ?? null,
        cobra: h.cobra ?? null,
      })),
      ordenDeMesa: ordenDeMesa(),
      armas: armasDelHeroe(acc.actor),
      usosHechizo: actor ? usosHechizo(actor) : [],
      // A8o: enemigos que solo tocan por una esquina (con arma sin diagonal no se les puede atacar)
      enemigosEnDiagonal: actor
        ? enemigosEnDiagonal(partidaActual.estado, actor).map((f) => ({
          id: f.id,
          nombre: f.nombre ?? (f.ref ? nombre(f.ref) : null) ?? f.id,
        }))
        : [],
    };
    return construirModeloTurno(acc.lista, sit, ayudas);
  }

  function analisisAtaque(opts = {}) {
    if (!partidaActual?.estado) {
      return { actor: opts.actor ?? null, arma: opts.arma ?? null, modalidades: [], dados: {}, objetivos: [] };
    }
    const actor = opts.actor ?? actorActivo();
    return motor.analisisAtaque(partidaActual.estado, { ...opts, actor });
  }

  /** 26/12/2026: segundo golpe del Azote de Orcos por dar y a quién puede ir ({ actor, arma, objetivos }), o null si no lo hay. */
  function segundoGolpe() {
    const est = partidaActual?.estado;
    if (!est || est.pendiente != null || est.turno?.ataque_adicional) return null;
    const actor = est.turno?.actor;
    const arma = motor.armaDelSegundoAtaque?.(est, (est.figuras ?? []).find((f) => f.id === actor)) ?? null;
    if (arma == null) return null;
    const plantilla = motor.accionesPosibles(est, actor).find((a) => a.tipo === 'atacar');
    const objetivos = plantilla ? motor.objetivosValidos(est, plantilla) : [];
    return objetivos.length > 0 ? { actor, arma, objetivos } : null;
  }

  /** ¿Hay que preguntar al héroe del turno si sale por la puerta de salida? */
  function preguntaDeSalida() {
    const est = partidaActual?.estado;
    const p = est ? motor.preguntaDeSalida?.(est) : null;
    if (!p) return null;
    const figura = (est.figuras ?? []).find((f) => f?.id === p.heroe);
    const nom = figura?.nombre || (figura?.ref ? nombre(figura.ref) : null) || p.heroe;
    const secundariosPendientes = (est.mision?.secundarios ?? []).filter((s) => s?.cumplido !== true).length;
    const quedanOtros = (est.figuras ?? []).some((f) => f && f.id !== p.heroe
      && (typeof motor.heroeEnJuego === 'function' ? motor.heroeEnJuego(f) : f.bando === 'heroe' && f.vivo !== false && f.fuera !== 'salio'));
    const ronda = est.turno?.ronda ?? 1;
    return {
      heroe: p.heroe,
      cobra: p.cobra,
      ...(p.abrir ? { abrir: p.abrir } : {}), // la puerta aún está cerrada: la pregunta es si intenta abrirla
      nombre: nom,
      secundariosPendientes,
      quedanOtros,
      clave: `${partidaActual.id}|${ronda}|${p.heroe}${p.abrir ? '|abrir' : ''}`,
    };
  }

  /** El héroe del turno intenta abrir la puerta de salida con su tirada. */
  function abrirPuertaDeSalida() {
    const p = preguntaDeSalida();
    return p?.abrir ? aplicar({ tipo: 'abrir_puerta', actor: p.heroe, puerta: p.abrir.puerta }) : null;
  }

  /** ¿La puerta con este id tiene la misma casilla y borde que la salida de la misión? */
  function esPuertaDeSalida(id) {
    const est = partidaActual?.estado;
    const salida = est?.tablero?.salida;
    if (!salida?.pos || id == null) return false;
    const puerta = (est.tablero?.puertas ?? []).find((p) => p && String(p.id) === String(id));
    return Boolean(puerta && puerta.pos === salida.pos && puerta.borde === salida.borde);
  }

  /** Cómo se llama el ataque sin arma de este héroe (el Monje, «Artes marciales»), o null si no tiene nombre propio. */
  function nombreDeSinArma(actor) {
    const f = partidaActual?.estado ? motor.figuraPorId(partidaActual.estado, actor) : null;
    return f && !f.requisado ? nombreSinArma(f.habilidades) : null;
  }

  function armasDelHeroe(actor) {
    if (!partidaActual?.estado) return [];
    const act = actor ?? actorActivo();
    return motor.armasDelHeroe(partidaActual.estado, act);
  }

  function repartoDeMagia() {
    if (!partidaActual?.estado || typeof motor.repartoDeMagia !== 'function') {
      return { completo: true, heroes: [] };
    }
    try {
      return motor.repartoDeMagia(partidaActual.estado) ?? { completo: true, heroes: [] };
    } catch (_) {
      return { completo: true, heroes: [] };
    }
  }

  function heroesConMagiaGuardada() {
    if (!partidaActual?.campana || !partidaActual.estado) return [];
    const catalogo = partidaActual.estado.datos?.catalogo ?? {};
    const porId = new Map(personajesActuales.map((pj) => [pj?.id, pj]));
    const candidatos = new Set(repartoDeMagia().heroes.map((heroe) => heroe.heroe));
    const resultado = [];
    for (const figura of partidaActual.estado.figuras ?? []) {
      if (!candidatos.has(figura?.id)) continue;
      const guardada = magiaGuardada(porId.get(figura.personaje), catalogo, figura.ref);
      if (guardada.grupos.length > 0 || guardada.hechizos.length > 0) resultado.push(figura.id);
    }
    return resultado;
  }

  function usosHechizo(actor) {
    if (!partidaActual?.estado || typeof motor.usosDeHechizo !== 'function') {
      return [];
    }
    const act = actor ?? actorActivo();
    try {
      return motor.usosDeHechizo(partidaActual.estado, act) ?? [];
    } catch (_) {
      return [];
    }
  }

  function usosHabilidad(actor) {
    if (!partidaActual?.estado || typeof motor.usosDeHabilidad !== 'function') {
      return [];
    }
    const act = actor ?? actorActivo();
    try {
      return motor.usosDeHabilidad(partidaActual.estado, act) ?? [];
    } catch (_) {
      return [];
    }
  }

  function motivoNoAlcanzableMetodo(posDestino, actorId, opts = {}) {
    if (!partidaActual?.estado) {
      const msg = 'No hay camino hasta ahí.';
      return { tipo: 'sin_camino', mensaje: msg, texto: msg, toString() { return this.mensaje; } };
    }
    const act = actorId ?? actorActivo();
    return motivoNoAlcanzable(partidaActual.estado, posDestino, act, {
      motor,
      nombre: (ref) => {
        const f = motor.figuraPorId(partidaActual.estado, ref);
        if (f?.nombre) return f.nombre;
        const n = nombre(ref);
        return n ?? ref;
      },
      figura: (id) => figura(id),
      ...opts,
    });
  }

  function ordenDeMesa() {
    if (!partidaActual?.estado) return [];
    let ids = [];
    const fase = partidaActual.estado.turno?.fase ?? 'preparacion';
    if (fase === 'preparacion') {
      if (ordenMesaElegido && ordenMesaElegido.length > 0) {
        ids = ordenMesaElegido;
      } else if (typeof motor.ordenEfectivo === 'function') {
        const efectivo = motor.ordenEfectivo(partidaActual.estado) ?? [];
        const heroes = (partidaActual.estado.figuras ?? []).filter((f) => f && f.bando === 'heroe');
        const heroIds = new Set(heroes.map((f) => f.id));
        ids = efectivo.filter((id) => heroIds.has(id));
        if (ids.length === 0) ids = heroes.map((f) => f.id);
      } else {
        ids = (partidaActual.estado.figuras ?? [])
          .filter((f) => f && f.bando === 'heroe')
          .map((f) => f.id);
      }
    } else {
      ids = partidaActual.estado.turno?.orden
        ?? (typeof motor.ordenEfectivo === 'function' ? motor.ordenEfectivo(partidaActual.estado) : [])
        ?? [];
    }
    const fuera = new Set((partidaActual.estado.figuras ?? [])
      .filter((f) => f?.bando === 'heroe' && f.fuera === 'salio')
      .map((f) => f.id));
    ids = ids.filter((id) => !fuera.has(id));
    return ids.map((id) => {
      const f = motor.figuraPorId(partidaActual.estado, id);
      const nom = f?.nombre ?? (f?.ref ? nombre(f.ref) : null) ?? f?.ref ?? id;
      return { id, nombre: nom, ref: f?.ref ?? null };
    });
  }

  function aliadosDeMesa() {
    if (!partidaActual?.estado) return [];
    const figuras = partidaActual.estado.figuras ?? [];
    const aliados = figuras.filter((f) => f && f.bando === 'aliado' && f.comportamiento !== undefined);
    return aliados.map((f) => {
      const nom = f.nombre ?? (f.ref ? nombre(f.ref) : null) ?? f.ref ?? f.id;
      return { id: f.id, nombre: nom, ref: f.ref ?? null };
    });
  }

  function resumenObjetivo(objetivo) {
    const tipo = objetivo?.tipo ?? '';
    const cumplido = objetivo?.cumplido === true;
    const progreso = objetivo?.progreso ?? null;
    const aliado = aliadosDeMesa()[0];
    const nombreAliado = aliado?.nombre || 'El aliado';
    // Campo misión 4 (01/12/2026): «Arcones: cogidos X/3 · sacados Y/3» en vez de «Aún no lo habéis encontrado».
    if (objetivo?.transporte?.pieza) {
      const t = objetivo.transporte;
      const total = Number.isInteger(t.cantidad) ? t.cantidad : (progreso?.total ?? 0);
      const cogidas = Math.min((objetivo.cogidas ?? []).length, total);
      const sacadas = Math.min((objetivo.entregadas ?? []).length, total);
      const plural = t.nombre_plural || 'Piezas';
      const etiqueta = plural.charAt(0).toUpperCase() + plural.slice(1);
      return `${etiqueta}: cogidos ${cogidas}/${total} · sacados ${sacadas}/${total}`;
    }
    if (tipo === 'matar_jefe') return cumplido ? 'Jefe derrotado' : 'Jefe sin derrotar';
    if (tipo === 'limpiar' && progreso) {
      const hecho = progreso.hecho ?? 0;
      const total = progreso.total ?? 0;
      return `${hecho} de ${total} ${total === 1 ? 'monstruo derrotado' : 'monstruos derrotados'}`;
    }
    if (tipo === 'escoltar') {
      if (cumplido || progreso?.hecho === progreso?.total) return `${nombreAliado} ha llegado`;
      if (Number.isFinite(progreso?.distancia)) return `${nombreAliado} está a ${progreso.distancia} ${progreso.distancia === 1 ? 'casilla' : 'casillas'} del destino`;
      return `${nombreAliado} está pendiente de llegar`;
    }
    if (tipo === 'rescatar') {
      if (cumplido || progreso?.hecho >= 2) return `${nombreAliado} está a salvo`;
      if ((progreso?.hecho ?? 0) >= 1) return `${nombreAliado} encontrado: llevadlo a la ${partidaActual?.estado?.tablero?.salida ? 'puerta de salida' : 'escalera'}`;
      return `Falta encontrar a ${nombreAliado}`;
    }
    if (['hallazgo', 'encontrar_objeto', 'recoger_objeto'].includes(tipo)
      || /encontr|hallar|recoger|artefacto|tesoro/i.test(`${tipo} ${objetivo?.descripcion ?? ''}`)) {
      return cumplido ? 'Encontrado' : 'Aún no lo habéis encontrado';
    }
    return cumplido ? 'Objetivo cumplido' : 'Objetivo pendiente';
  }

  // Campo misión 2 (29/11/2026): «he pasado por todas las habitaciones y Sir Ragnar no aparece». Su celda solo se alcanza por una puerta
  // secreta de la sala de la mesa y nadie había buscado DENTRO de esa sala. Cuando ya no queda ninguna puerta conocida por abrir y hay una
  // puerta secreta sin descubrir junto a una zona ya vista, el objetivo da una pista: dónde buscar (sala con sus casillas de esquina).
  function pistaDeAtasco() {
    const estado = partidaActual?.estado;
    if (!estado || estado.mision?.estado !== 'en_curso') return null;
    const puertas = estado.tablero?.puertas ?? [];
    if (puertas.some((p) => p && p.estado === 'cerrada' && p.descubierta === true)) return null;
    const geom = estado.datos?.geometria;
    const revelada = (c) => { try { return Boolean(c) && motor.estaRevelada?.(estado, c) === true; } catch (_) { return false; } };
    const lados = (p) => {
      const pos = typeof p?.pos === 'string' ? p.pos : null;
      const m = pos ? /^([A-Z])(\d+)$/.exec(pos) : null;
      if (!m) return [];
      const col = m[1].charCodeAt(0); const fila = Number(m[2]);
      const otro = { N: [col, fila - 1], S: [col, fila + 1], W: [col - 1, fila], O: [col - 1, fila], E: [col + 1, fila] }[p.borde];
      return otro ? [pos, String.fromCharCode(otro[0]) + otro[1]] : [pos];
    };
    const zonas = [];
    for (const p of puertas) {
      if (!p || p.estado !== 'secreta' || p.descubierta === true) continue;
      for (const casilla of lados(p)) {
        if (!revelada(casilla)) continue;
        let sala = null;
        try { sala = geom && motor.salaDe ? motor.salaDe(geom, casilla) : null; } catch (_) { sala = null; }
        if (sala) {
          let casillas = [];
          try { casillas = motor.casillasDeSala(geom, sala) ?? []; } catch (_) { casillas = []; }
          const coords = casillas.map((c) => /^([A-Z])(\d+)$/.exec(c)).filter(Boolean).map((m) => ({ c: m[1], f: Number(m[2]) }));
          const texto = coords.length
            ? `la sala ${[...coords].sort((a, b) => a.c.localeCompare(b.c) || a.f - b.f)[0].c}${Math.min(...coords.map((x) => x.f))}–${[...coords].sort((a, b) => b.c.localeCompare(a.c))[0].c}${Math.max(...coords.map((x) => x.f))}`
            : 'una sala ya explorada';
          if (!zonas.includes(texto)) zonas.push(texto);
        } else if (!zonas.includes(`el pasillo junto a ${casilla}`)) {
          zonas.push(`el pasillo junto a ${casilla}`);
        }
        break;
      }
    }
    if (zonas.length === 0) return null;
    return `Pista: aún queda una puerta secreta sin descubrir. Buscad puertas secretas estando dentro de ${zonas.join(' o de ')} (sin monstruos a la vista).`;
  }

  function estadoObjetivo() {
    const mision = partidaActual?.estado?.mision;
    const objetivo = mision?.objetivo ?? {};
    const etiquetas = {
      matar_jefe: 'Derrotar al jefe', limpiar: 'Limpiar la mazmorra', escoltar: 'Escoltar',
      rescatar: 'Rescatar', huir: 'Escapar', hallazgo: 'Encontrar el objetivo',
    };
    const convertir = (item, secundario = false) => {
      const calculado = item?.progreso ?? (typeof motor?.progresoDeObjetivo === 'function'
        ? motor.progresoDeObjetivo(partidaActual?.estado, item) : null);
      const enriquecido = calculado ? { ...item, progreso: calculado } : item;
      return {
        ...(secundario ? { id: item?.id } : { tipo: item?.tipo, etiqueta: etiquetas[item?.tipo] || 'Misión' }),
        texto: item?.descripcion || etiquetas[item?.tipo] || 'Cumple el objetivo de la misión.',
        cumplido: item?.cumplido === true,
        progreso: calculado ? structuredClone(calculado) : null,
        resumen: resumenObjetivo(enriquecido),
      };
    };
    const principal = convertir(objetivo);
    // M10: otra forma de ganar (volver todos a la escalera con el oro de la mina). Cuando alguien lo lleva, se dice quién.
    const alt = objetivo.alternativa;
    if (alt?.texto && (!principal.cumplido || objetivo.cumplido_por === 'alternativa')) {
      const portador = (partidaActual?.estado?.figuras ?? []).find((f) => f?.bando === 'heroe' && f.vivo !== false && f.botin?.id === alt.botin);
      const quien = portador ? (portador.nombre ?? (portador.ref ? nombre(portador.ref) : null) ?? portador.id) : null;
      principal.alternativa = { texto: quien ? `${alt.texto_llevando ?? alt.texto} Lo carga ${quien}.` : alt.texto, llevando: Boolean(quien) };
    }
    const pista = principal.cumplido ? null : pistaDeAtasco();
    if (pista) principal.pista = pista;
    return {
      principal,
      secundarios: (mision?.secundarios ?? []).map((item) => convertir(item, true)),
      faltaSalir: principal.cumplido && mision?.estado === 'en_curso',
    };
  }

  function fijarOrdenDeMesa(ids) {
    if (!partidaActual?.estado) return false;
    const fase = partidaActual.estado.turno?.fase ?? 'preparacion';
    if (fase !== 'preparacion') return false;
    if (!Array.isArray(ids)) return false;
    const heroesActuales = (partidaActual.estado.figuras ?? []).filter((f) => f && f.bando === 'heroe');
    const heroIds = heroesActuales.map((h) => h.id);
    if (ids.length !== heroIds.length) return false;
    const setIds = new Set(ids);
    if (setIds.size !== ids.length) return false;
    for (const id of ids) {
      if (!heroIds.includes(id)) return false;
    }
    ordenMesaElegido = [...ids];
    return true;
  }

  function elegirHeroeDeTurno(id) {
    return aplicar({ tipo: 'empezar_turno', actor: 'jugador', heroe: id });
  }

  function ajustarDados(modo) {
    if (modo !== 'mesa' && modo !== 'app') {
      const accion = { tipo: 'ajustar_dados', actor: 'jugador', modo };
      const rechazo = 'valor_fuera_de_rango';
      const mensaje = 'El modo de dados debe ser "mesa" o "app".';
      notificarSuscriptores({
        tipo: 'rechazo',
        accion,
        rechazo,
      });
      return Promise.resolve({
        aceptada: false,
        eventos: [{ tipo: 'accion_rechazada', motivo: rechazo, mensaje, accion }],
        rechazo,
        mensaje,
      });
    }
    return aplicar({ tipo: 'ajustar_dados', actor: 'jugador', modo });
  }

  return {
    _motor: motor,
    escena,
    hayEscena,
    mapaDeEscena,
    registroVisto,
    todoEnPantalla,
    escenasRestantes,
    continuarEscena,
    nueva,
    jugadoresDisponibles,
    continuar,
    guardarPartida,
    listarPartidas,
    borrarPartida,
    cerrarPartida,
    campanaDePartida,
    hayPartida,
    nombrePartida,
    estado,
    partida,
    paquete,
    texto,
    vistaPreviaAdaptacion,
    adaptacionActual,
    personajes: personajesDocs,
    registro,
    avisos,
    limpiarAvisos,
    diagnosticos,
    limpiarDiagnosticos,
    aplicar,
    deshacer,
    rehacer,
    puedeDeshacer,
    puedeRehacer,
    modeloTurno,
    suscribir,
    actorActivo,
    situacion,
    acciones,
    parametroDe,
    completar,
    alcanzables,
    propuestaZargon,
    confirmarZargon,
    ejecutarTurnoZargon,
    turnoDeZargon,
    cierreZargonPendiente,
    tirada,
    eleccion,
    repartoOroPrevisto,
    cerrarMision,
    avisarCampana,
    campana,
    abandonar,
    salirDeLaPartida,
    mapa,
    suelos,
    losetas,
    fondoEscena,
    figura,
    heroes,
    hoja,
    selloDePuertaAlLado,
    personajeEnPartida,
    nombre,
    miniatura,
    entrada,
    esBloqueCaido,
    analisisAtaque,
    armasDelHeroe,
    nombreDeSinArma,
    segundoGolpe,
    preguntaDeSalida,
    abrirPuertaDeSalida,
    esPuertaDeSalida,
    repartoDeMagia,
    heroesConMagiaGuardada,
    usosHechizo,
    usosHabilidad,
    motivoNoAlcanzable: motivoNoAlcanzableMetodo,
    explicarNoAlcanzable: motivoNoAlcanzableMetodo,
    ordenDeMesa,
    aliadosDeMesa,
    estadoObjetivo,
    fijarOrdenDeMesa,
    elegirHeroeDeTurno,
    ajustarDados,
  };
}

/**
 * Calcula de forma pura el motivo por el cual una casilla no es alcanzable para un actor.
 * Cumple A8m-E5 (H30):
 *  a. casilla ocupada por otra figura: «Ahí está <nombre>. No puedes acabar tu movimiento encima de otra figura.»
 *  b. casilla demasiado lejos: «Está a N casillas y te quedan M.» (o «Te quedan M casillas de movimiento y esa queda más lejos.» si N no es fiable)
 *  c. no hay camino (pared, puerta cerrada, roca descubierta o bloqueo de figuras): «No hay camino hasta ahí.»
 *  d. casilla por descubrir: silencio o texto neutro «No puedes ir ahí.» (para no dar pistas del mapa).
 *
 * @param {object} estado - Estado de la partida (o controlador de partida).
 * @param {string} posDestino - Coordenada de la casilla destino (p. ej. 'E6').
 * @param {string} [actorId] - Id del actor que se mueve (por defecto el actor activo del turno).
 * @param {object} [deps={}] - Dependencias inyectadas { motor, mapa, nombre, figura, fiable }.
 * @returns {{ tipo: 'ocupada'|'lejos'|'sin_camino'|'por_descubrir'|'alcanzable', mensaje: string|null, texto: string|null, figura?: string, n?: number, m?: number }}
 */
export function motivoNoAlcanzable(estado, posDestino, actorId, deps = {}) {
  const est = (estado && typeof estado.estado === 'function')
    ? estado.estado()
    : (estado?.estado ?? estado);

  const m = deps.motor ?? (estado && estado._motor) ?? motorPorDefecto;

  const act = actorId
    ?? (typeof estado?.actorActivo === 'function' ? estado.actorActivo() : null)
    ?? est?.turno?.actor
    ?? est?.actor
    ?? 'jugador';

  if (!est || !posDestino || typeof posDestino !== 'string') {
    const msg = 'No hay camino hasta ahí.';
    return { tipo: 'sin_camino', mensaje: msg, texto: msg, toString() { return this.mensaje; } };
  }

  // 1. Visión de la casilla: si está por descubrir, silencio o texto neutro «No puedes ir ahí.»
  const modelo = typeof deps.mapa === 'function' ? deps.mapa(m, est) : modeloMapa(m, est);
  const celda = (modelo?.casillas ?? []).find((c) => c && c.pos === posDestino);

  if (!celda) {
    const msg = 'No hay camino hasta ahí.';
    return { tipo: 'sin_camino', mensaje: msg, texto: msg, toString() { return this.mensaje; } };
  }

  const vision = celda.vision ?? (celda.estado === 'oculta' ? 'por_descubrir' : 'descubierto');
  if (vision === 'por_descubrir') {
    const msg = 'No puedes ir ahí.';
    return { tipo: 'por_descubrir', mensaje: msg, texto: msg, toString() { return this.mensaje; } };
  }

  // 18/12/2026 (R9, M10): un solo umbral por turno. Si ya saltó y pulsa detrás de otra puerta-umbral, se le dice por qué no.
  if (est.turno?.actor === act && est.turno?.movimiento?.umbral_cruzado === true && typeof m.umbralesDe === 'function') {
    const yo = (est.figuras ?? []).find((f) => f?.id === act);
    const umbrales = m.umbralesDe(est);
    const delante = [...umbrales.keys()].map((k) => k.split('|')).find(([a, b]) => b === posDestino && (a === yo?.pos
      || (typeof m.casillasAlcanzables === 'function' && (m.casillasAlcanzables(est, act)?.casillas ?? []).some((c) => c?.pos === a))));
    if (delante) {
      const msg = 'Ya has saltado por un umbral este turno: solo se puede uno por turno.';
      return { tipo: 'umbral_ya_cruzado', mensaje: msg, texto: msg, toString() { return this.mensaje; } };
    }
  }

  // 2. Casilla ocupada por OTRA figura (descubierta)
  const figuras = est.figuras ?? [];
  const otraFigura = figuras.find((f) => {
    if (!f || f.id === act || f.vivo === false || !f.pos || f.oculto === true) return false;
    const ocupadas = casillasDePieza(f.pos, f.w ?? f.ancho ?? 1, f.h ?? f.alto ?? 1);
    return ocupadas.includes(posDestino);
  });

  if (otraFigura) {
    let nom = otraFigura.nombre || null;
    if (!nom && typeof deps.nombre === 'function') {
      nom = deps.nombre(otraFigura.ref ?? otraFigura.id);
    }
    if (!nom && otraFigura.ref) {
      const ent = typeof m.entradaCatalogo === 'function' ? m.entradaCatalogo(est, otraFigura.ref) : null;
      nom = ent?.nombre ?? ent?.titulo ?? null;
    }
    if (!nom && typeof deps.nombre === 'function') {
      nom = deps.nombre(otraFigura.id);
    }
    if (!nom && (est.heroes || est.personajes)) {
      const listaH = est.heroes ?? est.personajes ?? [];
      const hObj = listaH.find?.((h) => h && (h.id === otraFigura.id || h.personaje === otraFigura.personaje));
      if (hObj?.nombre) nom = hObj.nombre;
    }
    if (!nom) {
      nom = otraFigura.ref || otraFigura.id;
    }
    let nombreLimpio = String(nom).replace(/^[^:]+:/, '').replace(/_/g, ' ');
    if (nombreLimpio && nombreLimpio === nombreLimpio.toLowerCase()) {
      nombreLimpio = nombreLimpio.charAt(0).toUpperCase() + nombreLimpio.slice(1);
    }
    const msg = `Ahí está ${nombreLimpio}. No puedes acabar tu movimiento encima de otra figura.`;
    return {
      tipo: 'ocupada',
      figura: nombreLimpio,
      idFigura: otraFigura.id,
      mensaje: msg,
      texto: msg,
      toString() { return this.mensaje; },
    };
  }

  // 3. Casilla roca (descubierta) -> no hay camino
  if (celda.estado === 'roca' || vision === 'roca') {
    // 09/12/2026: con «A través de la Roca» se cruza la roca, pero no se puede acabar dentro (quedaría atrapado).
    const atraviesa = typeof m.casillasAlcanzables === 'function'
      && (m.casillasAlcanzables(est, act, { limite: 999 })?.casillas ?? []).some((c) => c?.atraviesa_pared === true);
    const msg = atraviesa
      ? 'Puedes cruzar la roca, pero no acabar dentro: quedarías atrapado para siempre.'
      : 'No hay camino hasta ahí.';
    return { tipo: 'sin_camino', mensaje: msg, texto: msg, toString() { return this.mensaje; } };
  }

  // 4. Distancia y camino según el cálculo del motor
  const M = (typeof est.turno?.movimiento?.restante === 'number')
    ? est.turno.movimiento.restante
    : 0;

  let hallada = null;
  if (typeof m.casillasAlcanzables === 'function') {
    const resBFS = m.casillasAlcanzables(est, act, { limite: 999 });
    hallada = (resBFS?.casillas ?? []).find((c) => c && c.pos === posDestino);
  }

  if (hallada && typeof hallada.coste === 'number') {
    const N = hallada.coste;
    if (N <= M) {
      return {
        tipo: 'alcanzable',
        n: N,
        m: M,
        mensaje: null,
        texto: null,
        toString() { return ''; },
      };
    }
    if (deps.fiable === false) {
      const msg = `Te quedan ${M} casillas de movimiento y esa queda más lejos.`;
      return {
        tipo: 'lejos',
        n: null,
        m: M,
        mensaje: msg,
        texto: msg,
        toString() { return this.mensaje; },
      };
    }
    const msg = `Está a ${N} casillas y te quedan ${M}.`;
    return {
      tipo: 'lejos',
      n: N,
      m: M,
      mensaje: msg,
      texto: msg,
      toString() { return this.mensaje; },
    };
  }

  // 5. No hay camino (pared, puerta cerrada, bloqueo de figuras)
  const msg = 'No hay camino hasta ahí.';
  return {
    tipo: 'sin_camino',
    mensaje: msg,
    texto: msg,
    toString() { return this.mensaje; },
  };
}

export const explicarNoAlcanzable = motivoNoAlcanzable;

export { analisisAtaque, armasDelHeroe } from '../../03_MOTOR/index.js';
