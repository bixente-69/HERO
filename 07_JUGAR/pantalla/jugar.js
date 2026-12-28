/**
 * 07_JUGAR/pantalla/jugar.js
 * Pantalla principal de juego de DesHero: vista 'inicio' y vista 'partida'.
 * Carga con import() en Node sin tocar document hasta que se invoca montarJugar.
 * Sin dependencias, sin node:, sin innerHTML, sin querySelector.
 */

import { t, etiquetaAccion, textoMotivo, textoPendiente, segunTablero, usarPuertasDelBorde, textoAvisoFinSinPrincipal, textoSalidaConfirmacion } from './textos.js';
import { dibujarZonaDados, dibujarZonaEleccion } from './dados_vista.js';
import { dibujarZonaMapa, parseCoord } from './mapa_vista.js';
import { dibujarZonaHoja } from './hoja_vista.js';
import { dibujarZonaRegistro, dibujarFranjaUltimo } from './registro_vista.js';
import { dibujarZonaTurno } from './turno_vista.js';
import { abrirEquipar } from './equipar_vista.js';
import { formatearPartida, traducirFase, tituloDeMision, humanizarId, titulosActuales, ordenarPartidas, formatearFechaAmigable } from '../controlador/lista_partidas.js';
import { crearRespaldoFigura, rectanguloDeEnfoque } from './mapa_vista.js';
import { frasesActuales } from './textos.js';
import { dibujarEscena, reglaDePuerta } from './escena_vista.js';
import { ajustesDeModo, seJuegaSoloEnPantalla } from '../controlador/solo_pantalla.js';
import { crearZargonVivo, pasoEsperaToque, pasoSobreElMapa } from './zargon_vivo.js';
import { dibujarHojaElegir, prepararDatosAtaque } from './hoja_elegir_vista.js';
import { construirModeloMagia, dibujarPreparacionMagia, dibujarOrdenMesa, reordenar } from './preparacion_vista.js';
import { dibujarQuienJuega } from './quien_juega_vista.js';
import { anadirJugador, claveDe, moverJugador, propuestaInicial, quitarJugador, validarJugadores } from '../controlador/quien_juega.js';
import { elegirCarta } from './carta_escena.js';
import { modeloCartaGenerada, dibujarCartaGenerada } from './carta_generada.js';
import { datosHojaUso, accionDeUso } from './uso_vista.js';
import { modeloObjetivo, dibujarObjetivo } from './objetivo_vista.js';
import { dibujarVentanaJuego } from './ventana_juego.js';
import { dibujarBloquesTextos } from './bloques_textos_vista.js';
export { construirTextoAccion } from './turno_vista.js';
export { rectanguloDeEnfoque, dibujarHojaElegir, prepararDatosAtaque };

let adaptarElegido = true;

export const DURACION_AVISO_INFO_MS = 2500;

/**
 * Resuelve de forma robusta el nombre legible de cualquier actor, figura, personaje o elemento de catálogo.
 * @param {string} id - Id de figura (p. ej. 'h1', 'm2'), ref de catálogo (p. ej. 'heroe_barbaro', 'espada_ancha'), o id especial ('zargon', 'jugador').
 * @param {object} controlador - Controlador de partida.
 * @returns {string} Nombre legible.
 */
export function resolverNombreActor(id, controlador) {
  if (!id) return '';
  if (id === 'zargon' || id === 'Zargon') return 'Zargon';
  if (id === 'jugador') return 'Jugador';

  if (id === 'aliado' || id === 'aliado_muerto') {
    if (typeof controlador?.aliadosDeMesa === 'function') {
      const aliados = controlador.aliadosDeMesa();
      if (Array.isArray(aliados) && aliados.length > 0 && aliados[0]?.nombre) {
        return aliados[0].nombre;
      }
    }
  }

  if (typeof controlador?.aliadosDeMesa === 'function') {
    const aliado = controlador.aliadosDeMesa().find((a) => a && (a.id === id || a.ref === id));
    if (aliado?.nombre) return aliado.nombre;
  }

  // 1. Si es id de figura en el estado de partida
  if (typeof controlador?.figura === 'function') {
    const f = controlador.figura(id);
    if (f) {
      if (f.nombre) return f.nombre;
      if (f.ref && typeof controlador?.nombre === 'function') {
        const nomRef = controlador.nombre(f.ref);
        if (nomRef) return nomRef;
      }
    }
  }

  // 2. Si es un héroe de la lista de héroes
  if (typeof controlador?.heroes === 'function') {
    const hero = controlador.heroes().find((h) => h && (h.id === id || h.personaje === id));
    if (hero?.nombre) return hero.nombre;
    if (hero?.ref && typeof controlador?.nombre === 'function') {
      const nomRef = controlador.nombre(hero.ref);
      if (nomRef) return nomRef;
    }
  }

  // 3. Si tiene hoja en el controlador
  if (typeof controlador?.hoja === 'function') {
    const h = controlador.hoja(id);
    if (h?.nombre) return h.nombre;
  }

  // 4. Si es referencia de catálogo
  if (typeof controlador?.nombre === 'function') {
    const nom = controlador.nombre(id);
    if (nom) return nom;
  }

  if (typeof controlador?.entrada === 'function') {
    const ent = controlador.entrada(id);
    if (ent?.nombre) return ent.nombre;
    if (ent?.titulo) return ent.titulo;
  }

  return typeof id === 'string' ? id.replace(/_/g, ' ') : String(id);
}

/** Traduce la dificultad usando la tabla de frases o la capitaliza como último recurso. */
function traducirDificultad(dif, frases) {
  if (!dif) return '';
  const difTexto = String(dif).trim();
  if (!difTexto) return '';
  const difLower = difTexto.toLowerCase();
  const tabla = frases?.dificultades ?? frasesActuales()?.dificultades ?? {};
  if (tabla[difLower]) return tabla[difLower];
  if (tabla[difTexto]) return tabla[difTexto];
  return difTexto.charAt(0).toUpperCase() + difTexto.slice(1);
}

/** Resuelve la ruta relativa al catálogo para la miniatura del héroe (miniaturas/<id>.png). */
function rutaMiniaturaHeroe(heroe) {
  if (!heroe) return null;
  if (heroe.miniatura_estado === 'pendiente' || heroe.miniatura === false) return null;
  let min = heroe.miniatura ?? heroe.imagen;
  if (typeof min === 'string' && min.trim()) {
    min = min.trim();
    if (min.startsWith('miniaturas/')) return min;
    return `miniaturas/${min.replace(/^\/+/, '')}`;
  }
  const id = heroe.ref ?? heroe.id;
  if (id) {
    const idLimpio = String(id).replace(/\.png$/i, '');
    return `miniaturas/${idLimpio}.png`;
  }
  return null;
}

/**
 * Dibuja el avatar de un héroe (40x40): miniatura si existe y carga bien,
 * o ficha circular con iniciales (.figura-respaldo) si no hay miniatura o falla la carga.
 */
function dibujarAvatarHeroe(doc, heroe, opciones) {
  const obj = typeof heroe === 'object' && heroe ? heroe : { id: heroe, nombre: String(heroe) };
  obj.bando = obj.bando || 'heroe';
  const ruta = rutaMiniaturaHeroe(obj);
  let url = null;
  if (ruta && typeof opciones?.urlMiniatura === 'function') {
    url = opciones.urlMiniatura(ruta);
  }
  const crearRespaldo = () => {
    const respaldo = crearRespaldoFigura(doc, obj);
    respaldo.classList.add('avatar');
    respaldo.setAttribute('data-miniatura', 'respaldo');
    return respaldo;
  };
  if (!url) {
    return crearRespaldo();
  }
  const img = doc.createElement('img');
  img.className = 'avatar';
  img.setAttribute('src', url);
  img.setAttribute('alt', obj.nombre || String(obj.id));
  img.setAttribute('width', '40');
  img.setAttribute('height', '40');
  img.setAttribute('data-miniatura', 'imagen');
  img.addEventListener('error', () => {
    const respaldo = crearRespaldo();
    const padre = img.parentNode;
    if (typeof img.replaceWith === 'function') {
      try { img.replaceWith(respaldo); return; } catch (_) {}
    }
    if (padre && typeof padre.replaceChild === 'function') {
      try { padre.replaceChild(respaldo, img); return; } catch (_) {}
    }
    if (padre && Array.isArray(padre.children)) {
      const idx = padre.children.indexOf(img);
      if (idx !== -1) {
        padre.children[idx] = respaldo;
        respaldo.parentNode = padre;
        img.parentNode = null;
      } else {
        padre.children.push(respaldo);
      }
    }
  });
  return img;
}

/** Cómo se juega: con el tablero en la mesa (tirando los jugadores o la app) o solo en la pantalla. */
const OPCIONES_DE_MODO = [['mesa', 'Tablero y tiro yo'], ['app', 'Tablero y tira la app'], ['pantalla', 'Solo pantalla']];

/** ¿El mismo héroe aparece a más de una casilla de donde estaba? */
export function haSaltado(antes, ahora) {
  if (!antes?.pos || !ahora?.pos || antes.id !== ahora.id) return false;
  const xy = (p) => [p.charCodeAt(0), Number(p.slice(1))];
  const [[x1, y1], [x2, y2]] = [xy(antes.pos), xy(ahora.pos)];
  return Math.max(Math.abs(x1 - x2), Math.abs(y1 - y2)) > 1;
}

/**
 * Monta la pantalla de Jugar en el nodo raíz dado.
 * @param {object} raiz - Nodo contenedor DOM mínimo.
 * @param {object} params - { controlador, ctx, opciones }
 * @returns {{ desmontar: Function }}
 */
export function montarJugar(raiz, { controlador, ctx, opciones = {} } = {}) {
  const doc = raiz?.ownerDocument;

  // Insertar enlaces CSS si head está disponible y no se han añadido previamente
  const head = doc?.head || doc?.defaultView?.document?.head || (typeof document !== 'undefined' ? document?.head : null);
  if (head && typeof doc?.createElement === 'function') {
    let existeEstilo = false;
    let existeMapaEstilo = false;
    let existeTurnoEstilo = false;
    let existeEntradaEstilo = false;
    let existeQuienJuegaEstilo = false;
    let existeEscenaEstilo = false;
    let existeCartaGeneradaEstilo = false;
    let existePreparacionEstilo = false;
    let existeMesaEstilo = false;
    let existeCampanaEstilo = false;
    if (head.children) {
      for (let i = 0; i < head.children.length; i++) {
        const c = head.children[i];
        const id = c.getAttribute ? c.getAttribute('id') : null;
        if (id === 'jugar-estilo') existeEstilo = true;
        if (id === 'jugar-mapa-estilo') existeMapaEstilo = true;
        if (id === 'jugar-turno-estilo') existeTurnoEstilo = true;
        if (id === 'jugar-entrada-estilo') existeEntradaEstilo = true;
        if (id === 'jugar-quien-juega-estilo') existeQuienJuegaEstilo = true;
        if (id === 'jugar-escena-estilo') existeEscenaEstilo = true;
        if (id === 'jugar-carta-generada-estilo') existeCartaGeneradaEstilo = true;
        if (id === 'jugar-preparacion-estilo') existePreparacionEstilo = true;
        if (id === 'jugar-mesa-estilo') existeMesaEstilo = true;
        if (id === 'jugar-campana-estilo') existeCampanaEstilo = true;
      }
    }
    if (!existeEntradaEstilo) {
      const linkEntrada = doc.createElement('link');
      linkEntrada.setAttribute('rel', 'stylesheet');
      linkEntrada.setAttribute('id', 'jugar-entrada-estilo');
      linkEntrada.setAttribute('href', new URL('./entrada_jugar.css', import.meta.url).href);
      head.append(linkEntrada);
    }
    if (!existeQuienJuegaEstilo) {
      const linkQuienJuega = doc.createElement('link');
      linkQuienJuega.setAttribute('rel', 'stylesheet');
      linkQuienJuega.setAttribute('id', 'jugar-quien-juega-estilo');
      linkQuienJuega.setAttribute('href', new URL('./quien_juega.css', import.meta.url).href);
      head.append(linkQuienJuega);
    }
    if (!existeEstilo) {
      const link = doc.createElement('link');
      link.setAttribute('rel', 'stylesheet');
      link.setAttribute('id', 'jugar-estilo');
      link.setAttribute('href', new URL('./estilo.css', import.meta.url).href);
      head.append(link);
    }
    if (!existeMapaEstilo) {
      const linkMapa = doc.createElement('link');
      linkMapa.setAttribute('rel', 'stylesheet');
      linkMapa.setAttribute('id', 'jugar-mapa-estilo');
      linkMapa.setAttribute('href', new URL('./mapa.css', import.meta.url).href);
      head.append(linkMapa);
    }
    if (!existeTurnoEstilo) {
      const linkTurno = doc.createElement('link');
      linkTurno.setAttribute('rel', 'stylesheet');
      linkTurno.setAttribute('id', 'jugar-turno-estilo');
      linkTurno.setAttribute('href', new URL('./turno.css', import.meta.url).href);
      head.append(linkTurno);
    }
    if (!existeEscenaEstilo) {
      const linkEscena = doc.createElement('link');
      linkEscena.setAttribute('rel', 'stylesheet');
      linkEscena.setAttribute('id', 'jugar-escena-estilo');
      linkEscena.setAttribute('href', new URL('./escena.css', import.meta.url).href);
      head.append(linkEscena);
    }
    if (doc.head && !doc.head.querySelector?.('link[data-zargon-vivo]')) {
      const linkVivo = doc.createElement('link');
      linkVivo.setAttribute('rel', 'stylesheet');
      linkVivo.setAttribute('data-zargon-vivo', '');
      linkVivo.setAttribute('href', new URL('./zargon_vivo.css', import.meta.url).href);
      doc.head.append(linkVivo);
    }
    if (!existeCartaGeneradaEstilo) {
      const linkCarta = doc.createElement('link');
      linkCarta.setAttribute('rel', 'stylesheet');
      linkCarta.setAttribute('id', 'jugar-carta-generada-estilo');
      linkCarta.setAttribute('href', new URL('./carta_generada.css', import.meta.url).href);
      head.append(linkCarta);
    }
    if (!existePreparacionEstilo) {
      const linkPrep = doc.createElement('link');
      linkPrep.setAttribute('rel', 'stylesheet');
      linkPrep.setAttribute('id', 'jugar-preparacion-estilo');
      linkPrep.setAttribute('href', new URL('./preparacion.css', import.meta.url).href);
      head.append(linkPrep);
    }
    // A8o: el modo mesa va el último para ganar a las reglas de columnas de estilo.css y turno.css
    if (!existeMesaEstilo) {
      const linkMesa = doc.createElement('link');
      linkMesa.setAttribute('rel', 'stylesheet');
      linkMesa.setAttribute('id', 'jugar-mesa-estilo');
      linkMesa.setAttribute('href', new URL('./mesa.css', import.meta.url).href);
      head.append(linkMesa);
    }
    if (!existeCampanaEstilo) {
      const linkCampana = doc.createElement('link');
      linkCampana.setAttribute('rel', 'stylesheet');
      linkCampana.setAttribute('id', 'jugar-campana-estilo');
      linkCampana.setAttribute('href', new URL('./campana.css', import.meta.url).href);
      head.append(linkCampana);
    }
  }

  // Estado de interfaz persistente entre redibujados
  let montada = true;
  let vista = {
    celda: 'todo',
    scrollLeft: 0,
    scrollTop: 0,
    centrarEn: null,
    leyenda: false,
  };
  let reveladasPrevias = null;
  let centradoInicialAplicado = false;
  let seguirHeroeEn = null;
  let ultimosSitios = []; // dónde se pintó la última vez a cada héroe

  let modoSeleccion = null; // null | { plantilla, parametro, seleccionMultiple: [] }
  let modoUso = null; // null | { tipo, actor, uso, objetivo }
  let modoDadosElegido = opciones?.modoDadosPorDefecto ?? 'mesa';
  let paqueteElegidoId = null;
  let misionRecienElegida = false; // tras elegir misión la pantalla baja hasta «Misión elegida» + «Nueva partida» (A8j: el usuario no sabía cómo empezar)
  let rutaMisionAplicada = null;
  let cargaMisionesTerminada = false;
  let carpetaSinLeer = false; // true si la carpeta de misiones de la app no responde (sin servidor o sin conexión)
  let paqueteImportado = null;
  let paqueteCargado = null;

  // A8y: Estado del selector «¿Quién juega?»
  let jugadoresDisponiblesDatos = null;
  let jugadoresElegidos = null;
  let jugadoresEditados = false;
  let pestanaCandidatos = null;
  let pestanaElegidaPorUsuario = false;
  let guardadoEnfocadoId = null;
  let avisoQuienJuega = null;
  let practicaActiva = false;
  let cargandoDisponibles = false;
  let habiaPartidaPrevia = false;
  let focoPendiente = null;
  let repartoOroElegido = 'cada_uno';

  let rutaCampanaClave = null;
  let campanaDatos = null; // { libroId, orden, libro, paquete, yaCopiados }
  let estadoCargaCampana = null; // null | 'cargando' | 'error' | 'listo'
  let errorCampanaTexto = null;
  let cargandoCampana = false;

  function obtenerDatosCampanaRuta(params) {
    if (params?.campana && typeof params.campana === 'object') {
      const libroId = params.campana.libro || params.campana.libroId;
      const orden = params.campana.mision ?? params.campana.orden;
      if (libroId && orden != null) {
        const ordenNum = Number(orden);
        return {
          libroId: String(libroId),
          orden: Number.isFinite(ordenNum) ? ordenNum : orden,
        };
      }
    }
    if ((params?.libro || params?.libroId) && (params?.orden != null || params?.mision != null)) {
      const libroId = params.libro || params.libroId;
      const orden = params.orden ?? params.mision;
      const ordenNum = Number(orden);
      return {
        libroId: String(libroId),
        orden: Number.isFinite(ordenNum) ? ordenNum : orden,
      };
    }
    const rawSub = typeof params?.sub === 'string' ? params.sub : (typeof params?.vista === 'string' ? params.vista : '');
    const sub = rawSub.replace(/^#?\/?(?:jugar\/)?/, '');
    // Ruta en modo campaña: nueva/campana/<libro>/<orden> o campana/<libro>/<orden>
    if (sub.startsWith('nueva/campana/') || sub.startsWith('campana/')) {
      const resto = sub.startsWith('nueva/campana/')
        ? sub.slice('nueva/campana/'.length)
        : sub.slice('campana/'.length);
      const partes = resto.split('/');
      if (partes.length >= 2 && partes[0] && partes[1]) {
        const ordenNum = Number(partes[1]);
        return {
          libroId: decodeURIComponent(partes[0]),
          orden: Number.isFinite(ordenNum) ? ordenNum : decodeURIComponent(partes[1]),
        };
      }
    }
    const match = sub.match(/^(?:nueva\/)?campana\/([^/]+)\/([^/]+)$/);
    if (match) {
      const ordenNum = Number(match[2]);
      return {
        libroId: decodeURIComponent(match[1]),
        orden: Number.isFinite(ordenNum) ? ordenNum : decodeURIComponent(match[2]),
      };
    }
    return null;
  }

  function capturarFocoActual() {
    try {
      const el = doc?.activeElement;
      if (!el || typeof el.getAttribute !== 'function') return null;
      const g = el.getAttribute('data-guardado');
      if (g) return { tipo: 'guardado', id: g };
      const p = el.getAttribute('data-pestana');
      if (p) return { tipo: 'pestana', id: p };
      const o = el.getAttribute('data-orden-heroe');
      if (o) return { tipo: 'orden-heroe', id: o };
      const a = el.getAttribute('data-accion');
      const c = el.getAttribute('data-clave');
      if (a && c) return { tipo: 'accion-clave', accion: a, clave: c };
      if (a) return { tipo: 'accion', accion: a };
    } catch (_) {}
    return null;
  }

  function buscarPorAtributos(nodo, attr1, val1, attr2, val2) {
    if (!nodo) return null;
    if (nodo.getAttribute?.(attr1) === String(val1) && nodo.getAttribute?.(attr2) === String(val2)) return nodo;
    for (const hijo of nodo.children ?? []) {
      const hallado = buscarPorAtributos(hijo, attr1, val1, attr2, val2);
      if (hallado) return hallado;
    }
    return null;
  }

  function buscarPorAtributo(nodo, attr, val) {
    if (!nodo) return null;
    if (nodo.getAttribute?.(attr) === String(val)) return nodo;
    for (const hijo of nodo.children ?? []) {
      const hallado = buscarPorAtributo(hijo, attr, val);
      if (hallado) return hallado;
    }
    return null;
  }

  // Los puestos propuestos salen SIEMPRE de la misión cargada y de los guardados (no de la respuesta asíncrona de una carga concreta):
  // así no hay carreras entre cargas y, mientras el usuario no toque nada, siguen a la misión elegida.
  function sincronizarPropuesta() {
    if (jugadoresEditados || !jugadoresDisponiblesDatos) return;
    if (campanaDatos && Array.isArray(jugadoresDisponiblesDatos.propuesta)) {
      jugadoresElegidos = structuredClone(jugadoresDisponiblesDatos.propuesta);
      return;
    }
    const mision = paqueteImportado || paqueteCargado;
    jugadoresElegidos = mision
      ? propuestaInicial(mision.peticion?.heroes, jugadoresDisponiblesDatos.guardados ?? [])
      : [];
  }

  let tokenDisponibles = 0;
  async function cargarDisponibles(mision, campanaParam = null) {
    if (typeof controlador?.jugadoresDisponibles !== 'function') return;
    cargandoDisponibles = true;
    const miToken = ++tokenDisponibles;
    try {
      const campanaArg = campanaParam ?? (campanaDatos ? {
        libro: campanaDatos.libroId,
        mision: campanaDatos.orden,
        yaCopiados: campanaDatos.yaCopiados,
      } : null);
      const resp = await controlador.jugadoresDisponibles({
        paquete: mision,
        ...(campanaArg ? { campana: campanaArg } : {}),
      });
      if (!montada || miToken !== tokenDisponibles) return;
      jugadoresDisponiblesDatos = resp;
      sincronizarPropuesta();
      if (resp?.campana) {
        if (resp?.deLaCampana?.length > 0) {
          const existe = resp.deLaCampana.some((g) => g.id === guardadoEnfocadoId);
          if (!existe) guardadoEnfocadoId = resp.deLaCampana[0].id;
        } else if (resp?.reserva?.length > 0) {
          const existe = resp.reserva.some((g) => g.id === guardadoEnfocadoId);
          if (!existe) guardadoEnfocadoId = resp.reserva[0].id;
        } else {
          guardadoEnfocadoId = null;
        }
        if (!pestanaElegidaPorUsuario) {
          pestanaCandidatos = 'de-la-campana';
        }
      } else {
        if (resp?.guardados?.length > 0) {
          const existe = resp.guardados.some((g) => g.id === guardadoEnfocadoId);
          if (!existe) guardadoEnfocadoId = resp.guardados[0].id;
        } else {
          guardadoEnfocadoId = null;
        }
        if (!pestanaElegidaPorUsuario) {
          pestanaCandidatos = (resp?.guardados?.length > 0) ? 'guardados' : 'nuevos';
        } else if (pestanaCandidatos === 'nuevos' && resp?.catalogoListo === false) {
          pestanaCandidatos = 'guardados';
        }
      }
      render();
    } catch (_) {
    } finally {
      cargandoDisponibles = false;
    }
  }

  async function cargarCampanaRuta(libroId, orden) {
    const clave = `${libroId}/${orden}`;
    if (rutaCampanaClave === clave && (campanaDatos || cargandoCampana || estadoCargaCampana === 'error')) return;
    rutaCampanaClave = clave;
    cargandoCampana = true;
    estadoCargaCampana = 'cargando';
    errorCampanaTexto = null;
    campanaDatos = null;
    adaptarElegido = true;
    jugadoresEditados = false;
    pestanaElegidaPorUsuario = false;
    guardadoEnfocadoId = null;
    jugadoresElegidos = null;
    jugadoresDisponiblesDatos = null;
    render();

    let proveedor = null;
    try {
      proveedor = typeof opciones?.campanas === 'function'
        ? opciones.campanas()
        : (opciones?.campanas ?? null);
    } catch (_) {
      proveedor = null;
    }

    if (!proveedor || typeof proveedor.libro !== 'function' || typeof proveedor.paqueteDeMision !== 'function') {
      cargandoCampana = false;
      estadoCargaCampana = 'error';
      errorCampanaTexto = 'No se encontró el proveedor de campañas o no está disponible.';
      render();
      return;
    }

    try {
      const [docLibro, docPaquete] = await Promise.all([
        proveedor.libro(libroId),
        proveedor.paqueteDeMision(libroId, orden),
      ]);
      if (!docLibro || !docPaquete) {
        throw new Error('No se pudieron obtener los datos de la campaña.');
      }
      const yaCopiados = (docLibro.heroes ?? [])
        .map((h) => h?.copiado_de)
        .filter((id) => id != null);

      campanaDatos = {
        libroId,
        orden,
        libro: docLibro,
        paquete: docPaquete,
        yaCopiados,
      };
      paqueteCargado = docPaquete;
      paqueteElegidoId = docPaquete.id;
      paqueteImportado = null;
      practicaActiva = false;
      estadoCargaCampana = 'listo';
      cargandoCampana = false;

      await cargarDisponibles(docPaquete, {
        libro: libroId,
        mision: orden,
        yaCopiados,
      });
      render();
    } catch (err) {
      cargandoCampana = false;
      estadoCargaCampana = 'error';
      errorCampanaTexto = err?.message || 'No se pudo cargar la misión de la campaña.';
      render();
    }
  }

  function datosHeroesElegidos() {
    const guardados = [
      ...(jugadoresDisponiblesDatos?.guardados ?? []),
      ...(jugadoresDisponiblesDatos?.deLaCampana ?? []),
      ...(jugadoresDisponiblesDatos?.reserva ?? []),
    ];
    const nuevos = jugadoresDisponiblesDatos?.nuevos ?? [];
    return (jugadoresElegidos ?? []).map((j) => {
      if (j.tipo === 'guardado' || j.tipo === 'copia') {
        const g = guardados.find((x) => x.id === j.id);
        const nom = g?.nombre || g?.titulo || String(j.heroe_base || j.id).replace(/_/g, ' ');
        return {
          id: j.id,
          ref: j.heroe_base || g?.heroe_base,
          nombre: nom,
          miniatura: g?.imagenes?.miniatura ?? g?.miniatura,
          imagenes: g?.imagenes,
        };
      }
      const n = nuevos.find((x) => x.id === j.heroe_base);
      const nom = j.nombre || n?.nombre || n?.titulo || String(j.heroe_base).replace(/_/g, ' ');
      return {
        id: j.heroe_base,
        ref: j.heroe_base,
        nombre: nom,
        miniatura: n?.miniatura ?? n?.imagenes?.miniatura,
        imagenes: n?.imagenes,
      };
    });
  }

  const cuantosHeroes = (n) => (Number(n) === 1 ? '1 héroe' : `${n} héroes`);

  function obtenerSugeridosMision() {
    const mision = paqueteImportado || paqueteCargado || paquetesLista.find((p) => p.id === paqueteElegidoId);
    if (!mision) return null;
    const adapt = mision.plan?.app?.adaptacion?.pensada_para ?? mision.adaptacion?.pensada_para;
    if (Number.isInteger(adapt) && adapt >= 1) return adapt;
    if (Number.isFinite(Number(mision.heroes))) return Number(mision.heroes);
    const pet = mision.peticion?.heroes;
    if (Array.isArray(pet)) return pet.length;
    if (Array.isArray(mision.heroes)) return mision.heroes.length;
    return null;
  }

  let paquetesLista = [];
  let partidasLista = [];
  let turnoRefrescoPartidas = 0;
  let partidasCargadas = false; // mientras se leen las partidas (disco/servidor) no se dice «no hay partidas»
  let partidasAnterioresAbiertas = false;
  let paquetesRestantesAbiertos = false;

  const desplegablesAbiertos = new Set();
  let cartaAbierta = false;
  let confirmandoBorrar = null;
  let confirmandoAbandonar = false;
  let confirmandoSalir = false;

  let menuTurno = 'cerrado';
  // A8o · modo mesa: pestaña abierta de la ventanita de juego y su posición (null = la de fábrica)
  let pestanaVentana = 'turno';
  let posVentana = null;
  let tamVentana = null; // {ancho, alto} elegido con el tirador de la esquina
  let seleccionMagia = {};
  let categoriaMenu = null;
  let entrarMoverTrasTirar = false;

  let tiradaRecordada = [];
  let heroeSeleccionadoHoja = null;
  let ultimoHeroeQueJugo = null;
  let figuraSeleccionadaDetalle = null;
  let verCartaDetalle = false;

  let avisoMover = null; // { tipo: string, mensaje: string, n?: number, m?: number } | null
  let temporizadorAvisoMover = null;

  function limpiarAvisoMover() {
    if (temporizadorAvisoMover) {
      clearTimeout(temporizadorAvisoMover);
      temporizadorAvisoMover = null;
    }
    if (avisoMover !== null) {
      avisoMover = null;
      render();
    }
  }

  function fijarAvisoMover(motivo) {
    if (temporizadorAvisoMover) {
      clearTimeout(temporizadorAvisoMover);
      temporizadorAvisoMover = null;
    }
    avisoMover = motivo;
    render();
    if (motivo) {
      const ventana = doc?.defaultView ?? globalThis;
      const fnTimeout = typeof ventana?.setTimeout === 'function' ? ventana.setTimeout : setTimeout;
      temporizadorAvisoMover = fnTimeout(() => {
        avisoMover = null;
        render();
      }, 4000);
    }
  }

  let avisoLocal = null; // { tipo: 'error' | 'info', texto: string } | null
  const programarAviso = opciones.programar ?? setTimeout;
  const cancelarAviso = opciones.cancelar ?? clearTimeout;
  let temporizadorAvisoInfo = null;
  let claveAvisoInfo = null;

  function sincronizarAutocierreAviso(aviso) {
    const esInfo = aviso?.tipo === 'info';
    const duracion = Number.isFinite(aviso?.duracion) ? aviso.duracion : DURACION_AVISO_INFO_MS;
    const clave = esInfo ? `${String(aviso.texto || '')}\u0000${duracion}` : null;
    if (!esInfo) {
      if (temporizadorAvisoInfo !== null) cancelarAviso(temporizadorAvisoInfo);
      temporizadorAvisoInfo = null;
      claveAvisoInfo = null;
      return;
    }
    if (temporizadorAvisoInfo !== null && claveAvisoInfo === clave) return;
    if (temporizadorAvisoInfo !== null) cancelarAviso(temporizadorAvisoInfo);
    claveAvisoInfo = clave;
    temporizadorAvisoInfo = programarAviso(() => {
      temporizadorAvisoInfo = null;
      const avisosAhora = typeof controlador?.avisos === 'function' ? controlador.avisos() : [];
      const actual = avisoLocal || (Array.isArray(avisosAhora) && avisosAhora.length > 0
        ? { tipo: 'info', texto: avisosAhora[avisosAhora.length - 1] }
        : null);
      const duracionActual = Number.isFinite(actual?.duracion) ? actual.duracion : DURACION_AVISO_INFO_MS;
      if (actual?.tipo !== 'info' || `${String(actual.texto || '')}\u0000${duracionActual}` !== clave) return;
      avisoLocal = null;
      controlador?.limpiarAvisos?.();
      claveAvisoInfo = null;
      render();
    }, duracion);
  }
  let dialogoGuardar = null; // { modo: 'guardar' | 'salir', error: string, puedeSalir: boolean }
  let rutaPartidaFijada = false;
  let partidaPedida = null;
  let vistaEntradaForzada = null;
  let ultimoAvisoGuardado = null;
  let avisoRetorno = null;
  let enfocarNombreAlPintar = false;
  let destinoDialogo = null;
  let registroPlegado = true;
  let heroeEnfocadoOrden = null;

  function plantillaDeAtaque(item, actor) {
    const plantilla = { ...item };
    delete plantilla.modalidad;
    const datosAtaque = prepararDatosAtaque(controlador, actor, plantilla);
    if (!plantilla.arma && datosAtaque.usoElegido) {
      plantilla.arma = datosAtaque.usoElegido;
    }
    return plantilla;
  }

  // 26/12/2026: aviso del segundo golpe del Azote de Orcos. Sale una vez por golpe; con «Ahora no» se puede dar luego desde «Acción».
  let segundoGolpeAvisado = false;
  let segundoGolpeALaVista = false;
  let salidaAvisada = null;
  let salidaPedida = false;
  let salidaALaVista = false;

  function dibujarSegundoGolpe() {
    const golpe = controlador?.segundoGolpe?.() ?? null;
    if (!golpe) {
      // Dado, deshecho o turno acabado: el próximo vuelve a avisar. Una tirada o pregunta que no sea de combate (beber, mover…) no
      // cuenta: tras un «Ahora no» el aviso no debe salir otra vez.
      const pendiente = controlador?.estado?.()?.pendiente;
      if (pendiente == null || pendiente.dados?.combate) segundoGolpeAvisado = false;
    }
    if (!golpe || segundoGolpeAvisado || dialogoGuardar || modoSeleccion || modoUso) return null;
    const arma = controlador.entrada?.(golpe.arma);
    const nombreArma = arma?.nombre ?? golpe.arma;
    const fondo = doc.createElement('div');
    fondo.className = 'dialogo-guardar-fondo';
    const dlg = doc.createElement('div');
    dlg.setAttribute('data-zona', 'segundo-golpe');
    dlg.setAttribute('role', 'dialog');
    dlg.setAttribute('aria-modal', 'true');
    dlg.setAttribute('aria-label', nombreArma);
    let url = null;
    try { url = arma?.miniatura ? opciones?.urlMiniatura?.(arma.miniatura) : null; } catch (_) { /* sin dibujo */ }
    if (url) {
      const dibujo = doc.createElement('img');
      dibujo.setAttribute('src', url);
      dibujo.setAttribute('alt', '');
      dlg.append(dibujo);
    }
    const titulo = doc.createElement('h2');
    titulo.textContent = t('segundo_golpe_titulo', { arma: nombreArma }, `Portas el ${nombreArma}`);
    const texto = doc.createElement('p');
    texto.textContent = t('segundo_golpe_texto', {}, 'Puedes atacar una segunda vez a un orco o goblin adyacente, al mismo o a otro. Si te mueves antes, lo pierdes.');
    const quienes = doc.createElement('p');
    quienes.setAttribute('data-valor', 'objetivos');
    const cuenta = new Map();
    for (const id of golpe.objetivos) {
      const nombre = resolverNombreActor(id, controlador) || id;
      cuenta.set(nombre, (cuenta.get(nombre) ?? 0) + 1);
    }
    const lista = [...cuenta].map(([nombre, n]) => (n > 1 ? `${nombre} ×${n}` : nombre)).join(', ');
    quienes.textContent = t('segundo_golpe_objetivos', { lista }, `A tu alcance: ${lista}`);
    const atacar = doc.createElement('button');
    atacar.setAttribute('data-accion', 'segundo-golpe-atacar');
    atacar.setAttribute('data-tecla', 'intro');
    atacar.textContent = t('segundo_golpe_atacar', {}, 'Atacar');
    atacar.addEventListener('click', () => {
      segundoGolpeAvisado = true;
      const item = (controlador.acciones(golpe.actor)?.lista ?? []).find((a) => a.tipo === 'atacar' && a.habilitada !== false);
      if (item?.parametro) {
        pestanaVentana = 'turno'; // la hoja para elegir enemigo va en esa pestaña
        menuTurno = 'cerrado';
        categoriaMenu = null;
        modoSeleccion = {
          plantilla: plantillaDeAtaque(item, golpe.actor), parametro: item.parametro, seleccionMultiple: [], origen: 'parametro', destinoPrevio: null,
        };
      }
      render();
    });
    const luego = doc.createElement('button');
    luego.setAttribute('data-accion', 'segundo-golpe-luego');
    luego.setAttribute('data-tecla', 'esc');
    luego.textContent = t('segundo_golpe_luego', {}, 'Ahora no');
    luego.addEventListener('click', () => { segundoGolpeAvisado = true; render(); });
    dlg.append(titulo, texto, quienes, atacar, luego);
    fondo.append(dlg);
    return fondo;
  }

  function dibujarPreguntaSalida(sit) {
    const pregunta = controlador?.preguntaDeSalida?.() ?? null;
    if (!pregunta) {
      salidaPedida = false;
      return null;
    }
    if (
      dialogoGuardar
      || modoUso
      || hojaEquipar
      || confirmandoSalir
      || confirmandoAbandonar
      || (modoSeleccion && modoSeleccion.plantilla?.tipo !== 'mover')
      || sit?.fase !== 'heroes'
    ) {
      return null;
    }
    if (!salidaPedida && !((pregunta.cobra || pregunta.abrir) && salidaAvisada !== pregunta.clave)) {
      return null;
    }
    const { cobra, nombre, secundariosPendientes, quedanOtros, clave } = pregunta;
    const { abrir } = pregunta; // Kellar 9: antes de salir hay que abrirla con una tirada
    const textoTitulo = abrir
      ? t('abrir_salida_titulo', { nombre }, `¿Intenta ${nombre} abrir la puerta?`)
      : t('salida_puerta_titulo', { nombre }, `¿Sale ${nombre} por la puerta?`);
    const fondo = doc.createElement('div');
    fondo.className = 'dialogo-guardar-fondo';
    const dlg = doc.createElement('div');
    dlg.setAttribute('data-zona', 'pregunta-salida');
    dlg.setAttribute('role', 'dialog');
    dlg.setAttribute('aria-modal', 'true');
    dlg.setAttribute('aria-label', textoTitulo);
    const titulo = doc.createElement('h2');
    titulo.textContent = textoTitulo;
    const texto = doc.createElement('p');
    texto.textContent = abrir
      ? `${abrir.dados === 1 ? 'Tira 1 dado rojo' : `Tira ${abrir.dados} dados rojos`}. ${reglaDePuerta({ ...abrir, nombre })}`
      : textoSalidaConfirmacion({ nombre, principalCumplido: cobra, secundariosPendientes });
    dlg.append(titulo, texto);
    if (abrir) {
      const falla = doc.createElement('p');
      falla.textContent = t('abrir_salida_falla', { nombre }, `Si no lo consigue, acaba su turno y podrá volver a probar en el siguiente. Si la abre, queda abierta para todos.`);
      dlg.append(falla);
    } else if (quedanOtros) {
      const otros = doc.createElement('p');
      otros.textContent = t(
        'salida_puerta_quedan',
        { nombre },
        `Los demás siguen jugando. Si ${nombre} se queda ahí, nadie más puede salir: es una sola casilla.`
      );
      dlg.append(otros);
    }
    const salir = doc.createElement('button');
    salir.setAttribute('data-accion', 'salida-puerta-salir');
    if (cobra || abrir) salir.setAttribute('data-tecla', 'intro');
    salir.textContent = abrir ? t('abrir_salida_intentar', {}, 'Intentar abrirla') : t('salida_puerta_salir', {}, 'Salir por la puerta');
    salir.addEventListener('click', () => {
      if (!abrir) salidaAvisada = clave; // si deshace la tirada, se le vuelve a preguntar
      salidaPedida = false;
      modoSeleccion = null;
      menuTurno = 'cerrado';
      categoriaMenu = null;
      ejecutarAccion(() => (abrir ? controlador.abrirPuertaDeSalida() : controlador.salirDeLaPartida()));
    });
    const luego = doc.createElement('button');
    luego.setAttribute('data-accion', 'salida-puerta-luego');
    luego.setAttribute('data-tecla', 'esc');
    luego.textContent = t('salida_puerta_luego', {}, 'Ahora no');
    luego.addEventListener('click', () => {
      salidaAvisada = clave;
      salidaPedida = false;
      render();
    });
    dlg.append(salir, luego);
    fondo.append(dlg);
    return fondo;
  }

  function confirmarAtaqueActual(objId) {
    const modo = modoSeleccion;
    if (modo?.plantilla?.tipo !== 'atacar') return;
    const target = objId || modo.plantilla.objetivo;
    if (!target) return;
    ejecutarAccion(() => {
      const accion = controlador.completar(modo.plantilla, target);
      modoSeleccion = null;
      raiz.removeAttribute('data-seleccion');
      raiz.removeAttribute('data-modo');
      if (!accion) return null;
      return controlador.aplicar(accion);
    });
  }

  function confirmarUsoActual() {
    const modo = modoUso;
    if (!modo) return;
    ejecutarAccion(() => {
      const datos = datosHojaUso(controlador, modo.actor, modo.tipo, { uso: modo.uso, objetivo: modo.objetivo });
      const accion = accionDeUso(modo.tipo, modo.actor, datos.analisisElegido, modo.objetivo ?? null);
      modoUso = null;
      if (!accion) return null;
      return controlador.aplicar(accion);
    });
  }

  function buscarZona(nodo, nombreZona) {
    if (!nodo) return null;
    if (nodo.getAttribute?.('data-zona') === nombreZona) return nodo;
    for (const hijo of nodo.children ?? []) {
      const hallado = buscarZona(hijo, nombreZona);
      if (hallado) return hallado;
    }
    return null;
  }

  function buscarPorAtributo(nodo, attr, valor) {
    if (!nodo) return null;
    if (nodo.getAttribute?.(attr) === valor) return nodo;
    for (const hijo of nodo.children ?? []) {
      const hallado = buscarPorAtributo(hijo, attr, valor);
      if (hallado) return hallado;
    }
    return null;
  }

  function envolverAvatarHeroe(heroe) {
    if (!heroe) return null;
    if (typeof opciones?.avatarHeroe === 'function') {
      try {
        const nodo = opciones.avatarHeroe(heroe);
        if (nodo) return nodo;
      } catch (_) {}
    }
    const heroeId = typeof heroe === 'string' ? heroe : (heroe.id ?? heroe.heroe);
    const lista = typeof controlador?.heroes === 'function' ? controlador.heroes() : [];
    const encontrado = lista.find((h) => h && (h.id === heroeId || h.personaje === heroeId));
    let base = encontrado ? { ...encontrado } : {};
    if (typeof heroe === 'object' && heroe) {
      Object.assign(base, heroe);
    }
    base.id = base.id || heroeId;
    base.bando = base.bando || 'heroe';
    if (!base.ref && encontrado?.ref) base.ref = encontrado.ref;
    if (!base.nombre && encontrado?.nombre) base.nombre = encontrado.nombre;
    if (!base.nombre && typeof controlador?.nombre === 'function' && base.ref) {
      base.nombre = controlador.nombre(base.ref);
    }
    return dibujarAvatarHeroe(doc, base, opciones);
  }

  function obtenerMiniaturaCartaHeroe(heroe) {
    if (!heroe) return null;
    if (typeof opciones?.cartaHeroe === 'function') {
      try {
        const nodo = opciones.cartaHeroe(heroe);
        if (nodo) return nodo;
      } catch (_) {}
    }
    const f = typeof controlador?.figura === 'function' ? controlador.figura(heroe.id) : null;
    const ref = heroe.ref || f?.ref || heroe.id;
    const ent = ref && typeof controlador?.entrada === 'function' ? controlador.entrada(ref) : null;
    if (!ent) {
      return envolverAvatarHeroe(heroe);
    }
    const eleccion = elegirCarta(ent);
    if (eleccion.tipo === 'real' && eleccion.ruta) {
      let url = null;
      try {
        url = typeof opciones?.urlMiniatura === 'function' ? opciones.urlMiniatura(eleccion.ruta) : eleccion.ruta;
      } catch (_) {
        url = eleccion.ruta;
      }
      if (url && !String(url).toLowerCase().includes('pendiente')) {
        const img = doc.createElement('img');
        img.className = 'orden-carta-imagen';
        img.setAttribute('src', url);
        img.setAttribute('alt', heroe.nombre || ent.nombre || t('heroe_sin_nombre', {}, 'Héroe sin nombre'));
        img.setAttribute('data-miniatura', 'imagen');
        img.addEventListener('error', () => {
          const respaldo = envolverAvatarHeroe(heroe);
          if (!respaldo) return;
          if (typeof img.replaceWith === 'function') {
            try { img.replaceWith(respaldo); return; } catch (_) {}
          }
          const padre = img.parentNode;
          if (padre && typeof padre.replaceChild === 'function') {
            try { padre.replaceChild(respaldo, img); } catch (_) {}
          }
        });
        return img;
      }
    }
    try {
      const modCifras = {
        ataque: f?.ataque_dados ?? ent.stats?.ataque ?? null,
        defensa: f?.defensa_dados ?? ent.stats?.defensa ?? null,
        cuerpo: f?.pc ?? ent.stats?.puntos_corporales ?? ent.stats?.pc ?? null,
        mente: f?.pm ?? ent.stats?.puntos_mentales ?? ent.stats?.pm ?? null,
        movimiento: f?.movimiento_dados ?? ent.stats?.movimiento ?? null,
      };
      const modCG = modeloCartaGenerada({
        ...ent,
        id: ent.id || ref,
        nombre: ent.nombre || heroe.nombre || f?.nombre,
        tipo: ent.tipo || (f?.bando === 'aliado' ? 'aliado' : 'heroe'),
      }, { cifras: modCifras });
      return dibujarCartaGenerada(doc, modCG, opciones);
    } catch (_) {
      return envolverAvatarHeroe(heroe);
    }
  }

  // A8o · pantalla completa del navegador sobre la raíz (así la ventanita, los avisos y todo lo demás van dentro)
  function enPantallaCompleta() {
    return Boolean(doc?.fullscreenElement && doc.fullscreenElement === raiz);
  }
  function alternarPantallaNavegador() {
    try {
      if (enPantallaCompleta()) {
        const salida = doc.exitFullscreen?.();
        if (salida?.catch) salida.catch(() => {});
        return;
      }
      const entrada = raiz.requestFullscreen?.();
      if (entrada?.then) {
        entrada.then(() => {
          // con Esc bloqueado, un toque corto de Esc llega a la página (cierra ventanas) y mantenerlo pulsado sale
          const teclado = doc.defaultView?.navigator?.keyboard;
          const bloqueo = teclado?.lock?.(['Escape']);
          if (bloqueo?.catch) bloqueo.catch(() => {});
        }).catch(() => {});
      }
    } catch (_) { /* sin pantalla completa en este navegador: el tablero ya ocupa la ventana */ }
  }

  function onEscapeKeyDown(e) {
    if (e?.defaultPrevented) return; // 10/12/2026: ya la usó otra pieza (p. ej. el campo del nombre o el visor de una carta)
    if (e?.key === 'Escape' || e?.keyCode === 27) {
      // 10/12/2026 (teclas globales): al usar Esc aquí se marca (preventDefault) para que el «Esc = volver» de toda la app no dé otro paso.
      if (dialogoGuardar) {
        e.preventDefault?.();
        dialogoGuardar = null;
        render();
      } else if (segundoGolpeALaVista) {
        e.preventDefault?.();
        segundoGolpeAvisado = true;
        render();
      } else if (salidaALaVista) {
        e.preventDefault?.();
        const clave = controlador?.preguntaDeSalida?.()?.clave ?? null;
        if (clave != null) salidaAvisada = clave;
        salidaPedida = false;
        render();
      } else if (menuTurno !== 'cerrado') {
        e.preventDefault?.();
        menuTurno = 'cerrado';
        categoriaMenu = null;
        render();
      } else if (pestanaVentana !== 'turno' && raiz.getAttribute('data-mesa') === 'true') {
        // A8o: Esc cierra la pestaña abierta y deja el plano como estaba
        e.preventDefault?.();
        pestanaVentana = 'turno';
        render();
      } else if (enPantallaCompleta()) {
        // A8o: sin nada que cerrar, Esc devuelve a la pantalla normal
        e.preventDefault?.();
        alternarPantallaNavegador();
      }
    }
  }

  function cerrarPartidaYVolver(aviso) {
    if (enPantallaCompleta()) alternarPantallaNavegador();
    pestanaVentana = 'turno';
    avisoLocal = null;
    avisoRetorno = null;
    rutaPartidaFijada = false;
    seleccionMagia = {};
    modoUso = null;
    repartoOroElegido = 'cada_uno';
    adaptarElegido = true;
    salidaAvisada = null;
    salidaPedida = false;
    if (typeof controlador?.cerrarPartida === 'function') controlador.cerrarPartida();
    vista = { celda: 'todo', scrollLeft: 0, scrollTop: 0, centrarEn: null, leyenda: false };
    reveladasPrevias = null;
    centradoInicialAplicado = false;
    if (typeof opciones?.navegar === 'function') {
      opciones.navegar('juego', aviso ? { id: 'deshero', aviso } : { id: 'deshero' });
      return;
    }
    vistaEntradaForzada = 'nueva';
    refrescarPartidas();
    render();
    // Compatibilidad con montajes antiguos: vuelve al menú local de partida nueva.
    try { const ventana = doc.defaultView ?? globalThis; if (typeof ventana?.scrollTo === 'function') ventana.scrollTo(0, 0); } catch (_) { /* sin ventana */ }
  }

  function abrirDialogoGuardar(modo) {
    dialogoGuardar = { modo, error: '', puedeSalir: false };
    enfocarNombreAlPintar = true;
    render();
  }

  function dibujarDialogoGuardar() {
    if (!dialogoGuardar) return null;
    const fondo = doc.createElement('div');
    fondo.className = 'dialogo-guardar-fondo';
    const dlg = doc.createElement('div');
    dlg.setAttribute('data-zona', 'dialogo-guardar');
    dlg.setAttribute('data-modo', dialogoGuardar.modo);
    dlg.setAttribute('role', 'dialog');
    dlg.setAttribute('aria-modal', 'true');
    dlg.className = 'dialogo-guardar';
    const titulo = doc.createElement('h2');
    titulo.setAttribute('data-dialogo', 'titulo');
    titulo.textContent = t('guardar_partida_titulo', {}, 'Guarda tu partida');
    const texto = doc.createElement('p');
    texto.setAttribute('data-dialogo', 'texto');
    texto.textContent = t('guardar_partida_texto', {}, 'Ponle un nombre para encontrarla luego.');
    const campo = doc.createElement('input');
    campo.type = 'text'; campo.setAttribute('type', 'text');
    campo.setAttribute('maxlength', '120'); campo.setAttribute('data-campo', 'nombre-partida');
    const nombreActual = typeof controlador?.nombrePartida === 'function' ? controlador.nombrePartida() : controlador?.situacion?.()?.nombre;
    campo.value = dialogoGuardar.nombre ?? nombreActual ?? '';
    const donde = doc.createElement('p');
    donde.setAttribute('data-dialogo', 'donde');
    donde.textContent = destinoDialogo
      ? t('guardar_donde', { donde: destinoDialogo }, `Se guarda en: ${destinoDialogo}`)
      : t('guardar_donde_aparato', {}, 'Se guarda en este aparato');
    const error = doc.createElement('p');
    error.setAttribute('data-dialogo', 'error'); error.setAttribute('role', 'alert');
    error.textContent = dialogoGuardar.error || '';
    const confirmar = doc.createElement('button');
    confirmar.setAttribute('data-accion', 'confirmar-guardar');
    confirmar.textContent = t('guardar_y_salir', {}, 'Guardar y salir');
    const guardar = async () => {
      const nombre = String(campo.value || '').trim();
      dialogoGuardar.nombre = nombre;
      if (!nombre) {
        dialogoGuardar.error = t('nombre_partida_vacio', {}, 'Escribe un nombre para la partida');
        render(); return;
      }
      try {
        const resultado = await controlador.guardarPartida({ nombre });
        if (!montada) return;
  
        if (!resultado?.ok) {
          dialogoGuardar.error = resultado?.motivo === 'carpeta'
            ? (resultado.mensaje || t('fallo_carpeta_guardar', {}, 'No se pudo guardar en la carpeta. La partida queda guardada en este aparato.'))
            : t('no_se_pudo_guardar', {}, 'No se pudo guardar. Inténtalo otra vez.');
          dialogoGuardar.puedeSalir = dialogoGuardar.modo === 'salir' && resultado?.motivo === 'carpeta';
          render(); return;
        }
        const eraSalir = true;
        ultimoAvisoGuardado = {
          tipo: 'guardada',
          nombre: resultado.nombre || nombre,
          donde: resultado.donde || t('este_aparato', {}, 'este aparato'),
          fichero: resultado.fichero ?? null,
        };
        dialogoGuardar = null;
        if (eraSalir) cerrarPartidaYVolver(ultimoAvisoGuardado); else render();
      } catch (_) {
  
        dialogoGuardar.error = t('no_se_pudo_guardar', {}, 'No se pudo guardar. Inténtalo otra vez.');
        render();
      }
    };
    confirmar.addEventListener('click', guardar);
    campo.addEventListener('keydown', (e) => {
      if (e?.key === 'Enter' || e?.keyCode === 13) { e.preventDefault?.(); guardar(); }
      else if (e?.key === 'Escape' || e?.keyCode === 27) { e.preventDefault?.(); dialogoGuardar = null; render(); }
    });
    const cancelar = doc.createElement('button');
    cancelar.setAttribute('data-accion', 'cancelar-guardar');
    cancelar.textContent = t('seguir_jugando', {}, 'Seguir jugando');
    cancelar.addEventListener('click', () => { dialogoGuardar = null; render(); });
    const salirSinGuardar = doc.createElement('button');
    salirSinGuardar.setAttribute('data-accion', 'salir-sin-guardar');
    salirSinGuardar.textContent = 'Salir sin guardar';
    salirSinGuardar.addEventListener('click', () => {
      ultimoAvisoGuardado = null;
      dialogoGuardar = null;
      cerrarPartidaYVolver();
    });
    dlg.append(titulo, texto, campo, donde, error, confirmar, salirSinGuardar, cancelar);
    if (dialogoGuardar.puedeSalir) {
      const salir = doc.createElement('button');
      salir.setAttribute('data-accion', 'salir-igualmente');
      salir.textContent = t('salir_igualmente', {}, 'Salir igualmente: queda guardada en este aparato');
      salir.addEventListener('click', () => {
        const nombre = dialogoGuardar.nombre || String(campo.value || '').trim();
        dialogoGuardar = null;
        cerrarPartidaYVolver({
          tipo: 'guardada',
          nombre,
          donde: 'este aparato',
          fichero: null,
        });

      });
      dlg.append(salir);
    }
    fondo.append(dlg);
    if (enfocarNombreAlPintar) {
      enfocarNombreAlPintar = false;
      const enfocar = () => { campo.focus?.(); campo.select?.(); };
      if (typeof doc?.defaultView?.requestAnimationFrame === 'function') doc.defaultView.requestAnimationFrame(enfocar); else enfocar();
    }
    return fondo;
  }
  if (typeof doc?.addEventListener === 'function') {
    doc.addEventListener('keydown', onEscapeKeyDown);
  }

  function alternarModoMover(figId) {
    limpiarAvisoMover();
    if (modoSeleccion?.plantilla?.tipo === 'mover') {
      modoSeleccion = null;
      render();
      return;
    }

    if (modoSeleccion && modoSeleccion.plantilla?.tipo !== 'mover') {
      figuraSeleccionadaDetalle = figId;
      verCartaDetalle = false;
      render();
      return;
    }

    const accionesInfo = typeof controlador?.acciones === 'function' ? controlador.acciones(figId) : { lista: [] };
    const listaAcc = accionesInfo?.lista ?? [];
    const moverAcc = listaAcc.find((a) => a.tipo === 'mover');
    const opcionesAlcanzables = (moverAcc?.parametro?.opciones?.length > 0)
      ? moverAcc.parametro.opciones
      : (typeof controlador?.alcanzables === 'function' ? controlador.alcanzables(figId) : []);

    if (moverAcc && moverAcc.habilitada && opcionesAlcanzables.length > 0) {
      modoSeleccion = {
        plantilla: moverAcc,
        parametro: {
          ...(moverAcc.parametro || {}),
          campo: 'ruta',
          tipo: 'casilla',
          opciones: opcionesAlcanzables,
        },
        seleccionMultiple: [],
        origen: 'figura',
        destinoPrevio: null,
      };
      figuraSeleccionadaDetalle = null;
      verCartaDetalle = false;
      render();
      return;
    } else {
      const tirarMov = listaAcc.find((a) => a.tipo === 'tirar_movimiento');
      if (tirarMov && tirarMov.habilitada) {
        avisoLocal = { tipo: 'info', texto: t('toca_tirar_movimiento', {}, 'Primero tira los dados de movimiento') };
      } else if (moverAcc && !moverAcc.habilitada) {
        avisoLocal = { tipo: 'info', texto: textoMotivo(moverAcc.motivo) };
      } else {
        avisoLocal = { tipo: 'info', texto: t('sin_movimiento_ahora', {}, 'Sin movimiento ahora') };
      }
      render();
      return;
    }
  }

  // Misiones que hay en la carpeta de la app (por api.ficheros): se añaden a la MISMA lista única, sin duplicar ids
  function anadirMisionesDeCarpeta() {
    const ficheros = opciones?.ficheros;
    if (typeof ficheros?.listar !== 'function' || typeof ficheros?.leer !== 'function') { cargaMisionesTerminada = true; return; }
    return ficheros.listar('misiones').then(async (archivos) => {
      carpetaSinLeer = false;
      if (!montada || !Array.isArray(archivos) || archivos.length === 0) return;
      const idsExistentes = new Set(paquetesLista.map((p) => p?.id).filter(Boolean));
      let anadidos = false;
      for (const arch of archivos) {
        const nombreFichero = typeof arch === 'string' ? arch : (arch?.fichero ?? arch?.nombre);
        if (!nombreFichero) continue;
        try {
          const contenido = await ficheros.leer('misiones', nombreFichero);
          const docMision = typeof contenido === 'string' ? JSON.parse(contenido) : contenido;
          if (docMision?.id && !idsExistentes.has(docMision.id)) {
            idsExistentes.add(docMision.id);
            anadidos = true;
            paquetesLista.push({
              id: docMision.id,
              titulo: tituloDeMision({ paquete: docMision, id: docMision.id, titulos: opciones?.titulos }),
              heroes: docMision.peticion?.heroes?.length ?? (Array.isArray(docMision.heroes) ? docMision.heroes.length : 4),
              dificultad: docMision.peticion?.dificultad ?? docMision.dificultad ?? null,
              tipo: docMision.peticion?.tipo ?? docMision.tipo ?? null,
              doc: docMision,
            });
          }
        } catch (_) {
          // un fichero ilegible no impide ver los demás
        }
      }
      if (anadidos && montada) render();
    }).catch(() => { carpetaSinLeer = true; }).finally(() => { cargaMisionesTerminada = true; if (montada) render(); });
  }

  // Carga asíncrona inicial de misiones (ejemplos, almacén y carpeta de la app)
  function refrescarMisiones() {
    if (typeof opciones?.listarPaquetes === 'function') {
      opciones.listarPaquetes().then((lista) => {
        if (!montada) return;
        paquetesLista = Array.isArray(lista) ? [...lista] : [];
        render();
        anadirMisionesDeCarpeta();
      }).catch(() => {
        anadirMisionesDeCarpeta();
      });
    } else {
      anadirMisionesDeCarpeta();
    }
  }
  refrescarMisiones();


  // Carga asíncrona inicial de partidas guardadas
  function refrescarPartidas() {
    if (typeof controlador?.listarPartidas === 'function') {
      partidasCargadas = false; // la lista vacía dice «Buscando…», no «no hay partidas», hasta que termine la lectura
      const turno = ++turnoRefrescoPartidas; // una lectura lenta que empezó ANTES de un guardado no puede pisar a la más nueva
      controlador.listarPartidas().then((lista) => {
        if (!montada || turno !== turnoRefrescoPartidas) return;
        partidasLista = Array.isArray(lista) ? lista : [];
        partidasCargadas = true;
        const hayPart = typeof controlador?.hayPartida === 'function' ? controlador.hayPartida() : false;
        if (!hayPart) render();
      }).catch(() => {
        if (turno !== turnoRefrescoPartidas) return;
        partidasCargadas = true;
        const hayPart = typeof controlador?.hayPartida === 'function' ? controlador.hayPartida() : false;
        if (montada && !hayPart) render();
      });
    } else partidasCargadas = true;
  }
  refrescarPartidas();

  // A8e: Selector de ficheros para importar misiones (creado una vez por montaje)
  const ficheros = opciones?.ficheros;
  if (typeof ficheros?.estado === 'function') {
    Promise.resolve(ficheros.estado()).then((estado) => {
      if (!montada) return;

      destinoDialogo = estado?.modo && estado.modo !== 'sin_elegir' ? estado.etiqueta : null;
    }).catch(() => {});
  }
  let selectorFicheros = null;
  let contenedorImportar = null;

  if (false && typeof ficheros?.dibujarSelector === 'function') {
    contenedorImportar = doc.createElement('div');
    contenedorImportar.setAttribute('data-jugar', 'importar');

    const resumir = (clase, docPaq) => {
      const titulo = typeof ficheros.nombreLegible === 'function'
        ? ficheros.nombreLegible('misiones', docPaq)
        : (docPaq?.titulo || t('mision_sin_titulo', {}, 'Misión sin título'));

      const partes = [];
      const pet = docPaq?.peticion;
      const numH = Array.isArray(pet?.heroes)
        ? pet.heroes.length
        : (typeof pet?.heroes === 'number' ? pet.heroes : null);
      if (numH !== null && numH !== undefined) {
        partes.push(cuantosHeroes(numH));
      }
      if (pet?.dificultad) {
        partes.push(String(pet.dificultad));
      }
      if (pet?.tipo) {
        partes.push(String(pet.tipo));
      }
      const detalle = partes.join(' · ');
      return { titulo, detalle };
    };

    const alElegir = (texto, fichero) => {

      try {
        const paqObj = JSON.parse(texto);
        paqueteImportado = paqObj;
        paqueteElegidoId = paqObj.id ?? 'importado';
        adaptarElegido = true;
        misionRecienElegida = true;
        const numH = paqObj.peticion?.heroes?.length ?? 4;
        avisoLocal = { tipo: 'info', texto: `Misión pensada para ${cuantosHeroes(numH)}` };
        render();
        if (typeof selectorFicheros?.actualizar === 'function') {
          selectorFicheros.actualizar();
        }
      } catch (err) {
  
        avisoLocal = { tipo: 'error', texto: 'Ese archivo no es una misión de DesHero válida.' };
        render();
      }
    };

    selectorFicheros = ficheros.dibujarSelector(contenedorImportar, {
      clase: 'misiones',
      titulo: 'Buscar un archivo de misión en este aparato…',
      resumir,
      alElegir,
      campoArchivo: 'archivo-paquete', // el campo de siempre: el «Buscar otro archivo…» sigue siendo el importador por archivo
    });
  }

  let rendercallCount = 0;

  // Renderizado completo de la pantalla
  function rutaPideMisionDeCampana() {
    const params = typeof opciones?.parametros === 'function'
      ? opciones.parametros()
      : (typeof ctx?.parametros === 'function' ? ctx.parametros() : {});
    if (params?.vista === 'partida' || params?.sub === 'partida') return false;
    const sub = params?.sub ?? params?.vista;
    return (typeof sub === 'string' && /(?:^|\/)campana\//.test(sub)) || Boolean(obtenerDatosCampanaRuta(params));
  }

  function partidaCargadaEsOtraMision() {
    if (typeof controlador?.campanaDePartida !== 'function') return false;
    const params = typeof opciones?.parametros === 'function'
      ? opciones.parametros()
      : (typeof ctx?.parametros === 'function' ? ctx.parametros() : {});
    const pedida = obtenerDatosCampanaRuta(params);
    if (!pedida) return false;
    const cargada = controlador.campanaDePartida();
    return !cargada || String(cargada.libro) !== String(pedida.libroId) || Number(cargada.mision) !== Number(pedida.orden);
  }

  // Solo una misión YA CERRADA (anotada en el libro) se puede soltar: nunca se pierde un resultado.
  function partidaCargadaTerminada() {
    try {
      const sit = typeof controlador?.situacion === 'function' ? controlador.situacion() : null;
      return Boolean(sit?.fin?.cerrada === true);
    } catch (_) {
      return false;
    }
  }

  // C1: según la misión, los textos hablan de la escalera o de las puertas del borde.
  function ajustarTextosAlTablero() {
    let tablero = null;
    try { tablero = typeof controlador?.estado === 'function' ? controlador.estado()?.tablero ?? null : null; } catch (_) { tablero = null; }
    usarPuertasDelBorde({ entrada: Boolean(tablero?.entrada), salida: Boolean(tablero?.salida) });
  }

  function abrirPartidaDeLaRuta() {
    const params = typeof opciones?.parametros === 'function'
      ? opciones.parametros()
      : (typeof ctx?.parametros === 'function' ? ctx.parametros() : {});
    const sub = params?.sub ?? params?.vista;
    const pedida = typeof sub === 'string' && sub.startsWith('continuar/') ? decodeURIComponent(sub.slice('continuar/'.length)) : null;
    if (!pedida) { partidaPedida = null; return false; }
    if (pedida === partidaPedida || typeof controlador?.continuar !== 'function') return false;
    partidaPedida = pedida;
    const irA = (vista) => (opciones?.fijarRuta ?? ctx?.fijarRuta)?.('jugar', vista);
    const noEsta = () => { avisoLocal = { tipo: 'error', texto: 'No encuentro la partida de esa misión. Elígela en la lista.' }; irA('continuar'); };
    ejecutarAccion(async () => {
      try {
        await controlador.continuar(pedida);
      } catch (_) {
        noEsta();
        return;
      }
      if (typeof controlador.hayPartida === 'function' && !controlador.hayPartida()) { noEsta(); return; }
      registroPlegado = true;
      avisoLocal = null;
      rutaPartidaFijada = true;
      irA('partida');
    });
    return true;
  }

  function render() {
    rendercallCount++;
    if (!montada || !doc) return;
    ajustarTextosAlTablero();

    raiz.setAttribute('data-jugar', 'raiz');
    let hayPart = typeof controlador?.hayPartida === 'function' ? controlador.hayPartida() : false;
    // 28/11/2026 (bucle de la misión 2): tras ganar una misión de campaña la partida terminada
    // seguía cargada y tapaba la ruta «nueva/campana/<libro>/<n>»: se volvía a ver la pantalla
    // de victoria y «Volver al libro» cerraba el círculo. Si la ruta pide una misión de campaña
    // y la partida cargada ya terminó, se suelta (su resultado ya está en el libro).
    // C1: tampoco puede taparla OTRA partida abierta (queda guardada y se puede continuar desde la lista).
    if (hayPart && rutaPideMisionDeCampana() && (partidaCargadaTerminada() || partidaCargadaEsOtraMision())) {
      try { controlador.cerrarPartida?.(); } catch (_) {}
      hayPart = typeof controlador?.hayPartida === 'function' ? controlador.hayPartida() : false;
      rutaPartidaFijada = false;
    }
    if (habiaPartidaPrevia && !hayPart) {
      jugadoresDisponiblesDatos = null;
      jugadoresEditados = false;
      jugadoresElegidos = null;
    }
    habiaPartidaPrevia = hayPart;

    // C1: «Continuar la partida de la misión N» del libro de campaña (#jugar/continuar/<partida>) abre ESA partida, no la lista general.
    if (abrirPartidaDeLaRuta()) return;

    if (hayPart) {
      if (!rutaPartidaFijada) { (opciones?.fijarRuta ?? ctx?.fijarRuta)?.('jugar', 'partida'); rutaPartidaFijada = true; }
      renderPartida();
    } else {
      raiz.removeAttribute('data-mesa');
      const params = typeof opciones?.parametros === 'function'
        ? opciones.parametros()
        : (typeof ctx?.parametros === 'function' ? ctx.parametros() : {});
      if (params?.vista === 'partida' || params?.sub === 'partida') {
        (opciones?.fijarRuta ?? ctx?.fijarRuta)?.('jugar', 'continuar');
        vistaEntradaForzada = 'continuar';
        avisoLocal = { tipo: 'info', texto: 'La partida no se ha perdido: está guardada. Elige cómo seguir.' };
      }
      const subActual = typeof opciones?.parametros === 'function'
        ? (opciones.parametros()?.sub ?? opciones.parametros()?.vista)
        : (typeof ctx?.parametros === 'function' ? (ctx.parametros()?.sub ?? ctx.parametros()?.vista) : (params?.sub ?? params?.vista));
      const vistaActual = typeof opciones?.parametros === 'function'
        ? opciones.parametros()?.vista
        : (typeof ctx?.parametros === 'function' ? ctx.parametros()?.vista : params?.vista);
      // La ruta nueva/campana abre «Partida nueva» en modo campaña (#jugar/nueva/campana/<libro_id>/<orden>)
      const esRutaCampana = (typeof subActual === 'string' && (
        subActual.includes('nueva/campana') ||
        subActual.includes('campana/') ||
        subActual.startsWith('nueva/campana') ||
        subActual.startsWith('campana/')
      )) || Boolean(obtenerDatosCampanaRuta(params));
      if (esRutaCampana) {
        renderNueva();
      } else if (vistaEntradaForzada === 'continuar' || (!vistaEntradaForzada && (vistaActual === 'continuar' || subActual === 'continuar'))) {
        renderContinuar();
      } else {
        renderNueva();
      }
    }
  }

  // Función auxiliar para ejecutar acciones protegiendo el montaje y capturando errores
  // 25/12/2026: «Equipar» abre la hoja de equipo con huecos. false si no se puede enseñar (un aliado): sale la lista de siempre.
  let hojaEquipar = null;
  function abrirHojaEquipar(actor) {
    if (typeof doc.body?.append !== 'function' || !controlador?.personajeEnPartida?.(actor)) return false;
    menuTurno = 'cerrado';
    categoriaMenu = null;
    render();
    hojaEquipar?.cerrar();
    hojaEquipar = abrirEquipar(doc, {
      personaje: () => controlador.personajeEnPartida(actor),
      figura: () => controlador.figura(actor),
      catalogo: () => controlador.estado().datos.catalogo,
      urlImagen: opciones?.urlMiniatura,
      bloqueo: () => (controlador.situacion()?.turno?.actor === actor ? '' : t('equipar_fuera_de_turno', {}, 'Solo se cambia el equipo en su turno.')),
      aplicar: (accion) => controlador.aplicar({ ...accion, actor }),
      textoRechazo: (r) => textoMotivo(r?.rechazo, r?.detalle),
      alCerrar: () => { hojaEquipar = null; if (montada) render(); },
    });
    return true;
  }

  function ejecutarAccion(fn) {
    avisoRetorno = null;
    try {
      const antes = rendercallCount;
      const res = fn();
      if (res && typeof res.then === 'function') {
        return res.then((r) => {
          if (!montada) return;
    
          if (r && r.aceptada === false) {
            const mot = r.rechazo;
            const msg = textoMotivo(mot, r.detalle) || r.mensaje || 'Acción rechazada';
            avisoLocal = { tipo: 'error', texto: msg };
            render();
          } else {
            // Siempre se repinta al terminar: la pila de rehacer se rellena DESPUÉS de avisar a los suscriptores (A8b: arreglo de rehacer)
            render();
          }
        }).catch((err) => {
          if (!montada) return; console.error('[DesHero] la acción falló:', err);
    
          avisoLocal = { tipo: 'error', texto: 'No se pudo completar la acción. Inténtalo otra vez.' };
          render();
        });
          render();

      }

      if (res && res.aceptada === false) {
        const mot = res.rechazo;
        const msg = textoMotivo(mot, res.detalle) || res.mensaje || 'Acción rechazada';
        avisoLocal = { tipo: 'error', texto: msg };
        render();
      } else {
        render();
      }
    } catch (err) { console.error('[DesHero] la acción falló:', err);

      avisoLocal = { tipo: 'error', texto: 'No se pudo completar la acción. Inténtalo otra vez.' };
      render();
    }
  }

  // «Todo en pantalla»: el turno de Zargon se juega solo. Tras deshacer no arranca hasta que se pulse (si no, no se podría volver atrás).
  const zargonVivo = crearZargonVivo({
    doc, t, coordenada: parseCoord, programar: opciones.programar ?? ((fn, ms) => setTimeout(fn, ms)), cancelar: opciones.cancelar ?? ((id) => clearTimeout(id)),
  });
  let zargonRetenido = false;
  function seguirEscenaViva(id) {
    if (!montada || controlador.escena()?.id !== id) return;
    Promise.resolve(controlador.continuarEscena()).catch((err) => console.error('[DesHero] no se pudo seguir el turno de Zargon:', err));
  }
  function arrancarZargonVivo() {
    if (!montada || zargonRetenido) return;
    ejecutarAccion(async () => {
      try {
        const r = await controlador.turnoDeZargon();
        if (r?.aceptada === false) zargonRetenido = true;
        return r;
      } catch (err) { zargonRetenido = true; throw err; }
    });
  }
  let escenaViva = null; // la escena que ya está en pantalla: un repintado no la vuelve a crear
  const relojesEscena = new Set(); // los de la tirada de movimiento y la Ráfaga: al salir de la partida se paran todos
  const pararRelojesEscena = () => { for (const id of relojesEscena) (opciones.cancelar ?? clearTimeout)(id); relojesEscena.clear(); };
  const programarTirada = (fn, ms) => {
    let id = null;
    id = (opciones.programar ?? setTimeout)(() => { relojesEscena.delete(id); fn(); }, ms);
    relojesEscena.add(id);
    return id;
  };

  // Suscripción al controlador
  let desuscribir = null;
  if (typeof controlador?.suscribir === 'function') {
    desuscribir = controlador.suscribir((notif) => {
      if (!montada) return;
      ajustarTextosAlTablero();

      if (notif?.tipo === 'rechazo') {
        avisoLocal = { tipo: 'error', texto: textoMotivo(notif.rechazo, notif.detalle) };
      } else if (notif?.tipo === 'cambio') {
        zargonRetenido = Boolean(notif.repeticion);
        if (!notif.repeticion) {
          const eventosObjetivo = (notif.eventos ?? []).filter((ev) => ev?.tipo === 'objetivo_avanzado' || ev?.tipo === 'objetivo_cumplido');
          const eventoEntrada = (notif.eventos ?? []).find((ev) => ev?.tipo === 'heroe_entra' || ev?.tipo === 'heroe_sin_sitio');
          if (eventoEntrada) {
            avisoLocal = { tipo: 'info', texto: frase(eventoEntrada, (id) => resolverNombreActor(id, controlador)) };
          }
          const cumplido = eventosObjetivo.find((ev) => ev.tipo === 'objetivo_cumplido');
          const avance = eventosObjetivo.find((ev) => ev.tipo === 'objetivo_avanzado');
          if (cumplido || avance) {
            const estadoObj = typeof controlador?.estadoObjetivo === 'function' ? controlador.estadoObjetivo() : null;
            const ev = cumplido || avance;
            const item = ev.rol === 'secundario'
              ? estadoObj?.secundarios?.find((sec) => sec.id === ev.id)
              : estadoObj?.principal;
            if (cumplido?.rol === 'principal') {
              avisoLocal = {
                tipo: 'info', duracion: 8000,
                texto: t('aviso_objetivo_cumplido', {}, '¡Objetivo cumplido! Ahora hay que salir por la escalera: que lleguen a ella los héroes que sigan vivos (cada uno puede salir de la partida desde la escalera).'),
              };
            } else if (cumplido?.rol === 'secundario') {
              const final = estadoObj?.principal?.cumplido
                ? ' ' + t('aviso_objetivo_secundario_salir', {}, 'Salid por la escalera.')
                : ' ' + t('aviso_objetivo_secundario_falta', { texto: estadoObj?.principal?.texto || t('objetivo_principal_generico', {}, 'cumplid el objetivo de la misión') }, `Todavía falta el objetivo principal: ${estadoObj?.principal?.texto || 'cumplid el objetivo de la misión'}.`);
              avisoLocal = { tipo: 'info', texto: t('aviso_objetivo_secundario_cumplido', { texto: item?.texto || t('objetivo_secundario_generico', {}, 'objetivo secundario') }, `¡Objetivo secundario cumplido: ${item?.texto || 'objetivo secundario'}!`) + final };
            } else if (avance) {
              avisoLocal = { tipo: 'info', texto: t('aviso_objetivo_avance', { resumen: item?.resumen || estadoObj?.principal?.resumen || t('objetivo_avance_generico', {}, 'avance registrado') }, `Objetivo: ${item?.resumen || estadoObj?.principal?.resumen || 'avance registrado'}.`) };
            }
          }
        }
        confirmandoAbandonar = false;
        confirmandoSalir = false;
        const sit = controlador.situacion ? controlador.situacion() : {};
        if (sit.pendiente?.tipo !== 'tirada') {
          tiradaRecordada = [];
        }

        // Seguir en modo mover tras mover aceptada (§2.4):
        // si el actor sigue siendo el mismo y la acción mover sigue habilitada con opciones,
        // la pantalla vuelve a entrar sola en modo mover (recalcula alcanzables con el movimiento que queda);
        // si no (movimiento agotado, turno cambiado, trampa, pendiente) sale del modo.
        if (modoSeleccion?.plantilla?.tipo === 'mover') {
          const actorActual = sit.turno?.actor ?? sit.actor;
          const actorPrevio = modoSeleccion.plantilla?.actor || ultimoHeroeQueJugo;
          if (
            actorActual &&
            (!actorPrevio || actorActual === actorPrevio) &&
            sit.fase === 'heroes' &&
            !sit.pendiente &&
            !sit.fin
          ) {
            const accionesNuevas = typeof controlador?.acciones === 'function'
              ? controlador.acciones(actorActual)
              : { lista: [] };
            const listaAcc = (accionesNuevas?.lista && accionesNuevas.lista.length > 0)
              ? accionesNuevas.lista
              : (controlador.acciones ? (controlador.acciones()?.lista ?? []) : []);
            const moverNuevo = listaAcc.find((a) => a.tipo === 'mover');
            const opcionesAlcanzables = (moverNuevo?.parametro?.opciones?.length > 0)
              ? moverNuevo.parametro.opciones
              : (typeof controlador?.alcanzables === 'function' ? controlador.alcanzables(actorActual) : []);

            if (moverNuevo && moverNuevo.habilitada && opcionesAlcanzables.length > 0) {
              modoSeleccion = {
                plantilla: moverNuevo,
                parametro: {
                  ...(moverNuevo.parametro || {}),
                  campo: 'ruta',
                  tipo: 'casilla',
                  opciones: opcionesAlcanzables,
                },
                seleccionMultiple: [],
                origen: modoSeleccion.origen || 'figura',
                destinoPrevio: null,
              };
            } else {
              modoSeleccion = null;
            }
          } else {
            modoSeleccion = null;
          }
        } else {
          modoSeleccion = null;
        }

        if (sit.fase === 'heroes' && sit.turno?.actor) {
          if (sit.turno.actor !== ultimoHeroeQueJugo) {
            heroeSeleccionadoHoja = null;
          }
          ultimoHeroeQueJugo = sit.turno.actor;
        }
      }
      render();
    });
  }

  // -------------------------------------------------------------
  // VISTA INICIO
  // -------------------------------------------------------------
  // Título legible de la misión elegida (la misma cadena que la cabecera de la partida).
  function tituloMisionElegida() {
    if (campanaDatos?.paquete) {
      return tituloDeMision({ paquete: campanaDatos.paquete, id: campanaDatos.paquete.id, titulos: opciones?.titulos });
    }
    const pq = paqueteImportado || paqueteCargado;
    const deLista = paquetesLista.find((p) => p.id === paqueteElegidoId);
    const id = paqueteElegidoId ?? pq?.id ?? deLista?.id;
    return tituloDeMision({ paquete: pq ?? deLista?.doc ?? deLista, id, titulos: opciones?.titulos });
  }
  function tituloMisionElegidaAntiguo() {
    const texto = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);
    const humanizar = (id) => (texto(id) ? String(id).trim().replace(/_/g, ' ') : null);
    const pq = paqueteImportado || paqueteCargado;
    const deLista = paquetesLista.find((p) => p.id === paqueteElegidoId);
    return texto(pq?.titulo) ?? texto(deLista?.titulo) ?? humanizar(pq?.id) ?? humanizar(deLista?.id) ?? humanizar(paqueteElegidoId) ?? null;
  }

  function prepararVistaEntrada(vistaActual) {
    const cambioDeVista = raiz.getAttribute('data-vista') !== vistaActual;
    raiz.setAttribute('data-vista', vistaActual);
    raiz.removeAttribute('data-modo');
    raiz.removeAttribute('data-seleccion');
    raiz.removeAttribute('data-con-barra');
    if (cambioDeVista) {
      try {
        const ventana = doc.defaultView ?? globalThis;
        if (typeof ventana?.scrollTo === 'function') ventana.scrollTo(0, 0);
      } catch (_) { /* DOM mínimo o ventana sin desplazamiento */ }
    }
  }

  function dibujarVolver() {
    const volver = doc.createElement('button');
    volver.className = 'btn-enlace';
    volver.setAttribute('data-accion', 'volver-juego');
    volver.textContent = 'Volver';
    volver.addEventListener('click', () => {
      const params = typeof opciones?.parametros === 'function'
        ? opciones.parametros()
        : (typeof ctx?.parametros === 'function' ? ctx.parametros() : {});
      const datosCampana = campanaDatos || obtenerDatosCampanaRuta(params);
      if (datosCampana) {
        (opciones?.navegar ?? ctx?.navegar)?.('campanas', { sub: `libro/${datosCampana.libroId}` });
      } else {
        opciones?.navegar?.('juego', { id: 'deshero' });
      }
    });
    return volver;
  }

  function dibujarAvisosEntrada() {
    const zona = doc.createElement('div');
    zona.setAttribute('data-zona', 'avisos');
    zona.setAttribute('role', 'status');
    zona.setAttribute('aria-live', 'polite');
    if (!avisoLocal) { zona.hidden = true; zona.setAttribute('hidden', ''); return zona; }
    const tipo = avisoLocal.tipo || 'info';
    zona.setAttribute('data-tipo', tipo);
    zona.className = `zona-aviso aviso-${tipo}`;
    const texto = doc.createElement('span');
    texto.className = 'aviso-texto';
    texto.textContent = avisoLocal.texto || '';
    zona.append(texto);
    if (tipo !== 'info') {
      const cerrar = doc.createElement('button');
      cerrar.setAttribute('data-accion', 'cerrar-aviso');
      cerrar.setAttribute('aria-label', 'Cerrar aviso');
      cerrar.textContent = '✕';
      cerrar.addEventListener('click', () => { avisoLocal = null; controlador?.limpiarAvisos?.(); render(); });
      zona.append(cerrar);
    }
    return zona;
  }

  function datosHeroesMision() {
    const mision = paqueteImportado || paqueteCargado || paquetesLista.find((p) => p.id === paqueteElegidoId) || {};
    const ids = Array.isArray(mision?.peticion?.heroes) ? mision.peticion.heroes : (Array.isArray(mision.heroes) ? mision.heroes : []);
    const catalogo = mision?.catalogo?.personajes ?? mision?.datos?.catalogo?.personajes ?? {};
    return ids.map((h) => typeof h === 'object' ? h : ({ id: h, ref: h, nombre: catalogo?.[h]?.nombre ?? String(h).replace(/_/g, ' ') }));
  }

  function elegirMision(paq, numH) {
    paqueteElegidoId = paq.id;
    paqueteImportado = null;
    paqueteCargado = null;
    adaptarElegido = true;
    misionRecienElegida = true;
    if (typeof controlador?.jugadoresDisponibles === 'function' && typeof opciones?.cargarPaquete !== 'function') {
      cargarDisponibles(paq);
    }
    render();
    if (typeof opciones?.cargarPaquete === 'function') {
      opciones.cargarPaquete(paq.id).then((obj) => {
        if (!montada) return;

        paqueteCargado = obj;
        if (typeof controlador?.jugadoresDisponibles === 'function') {
          cargarDisponibles(obj);
        } else {
          render();
        }
      }).catch(() => {
        if (!montada) return;
        avisoLocal = { tipo: 'error', texto: 'No se pudo abrir la misión elegida.' };
        render();
      });
    }
  }

  function dibujarTarjetaMision(paq, destino) {
    const tarjeta = doc.createElement('button');
    tarjeta.setAttribute('data-paquete', String(paq.id));
    tarjeta.setAttribute('role', 'radio');
    tarjeta.className = 'tarjeta-mision';
    const elegida = paq.id === paqueteElegidoId;
    tarjeta.setAttribute('aria-checked', elegida ? 'true' : 'false');
    const info = doc.createElement('span');
    info.className = 'tarjeta-mision-info';
    const titulo = doc.createElement('strong');
    titulo.className = 'tarjeta-mision-titulo';
    const tituloTexto = tituloDeMision({ paquete: paq?.doc ?? paq, id: paq.id, titulos: opciones?.titulos });
    titulo.textContent = tituloTexto;
    tarjeta.setAttribute('data-titulo', tituloTexto);
    const numH = Array.isArray(paq.heroes) ? paq.heroes.length : (Number(paq.heroes) || 4);
    const meta = doc.createElement('span');
    meta.className = 'tarjeta-mision-meta';
    const difTexto = traducirDificultad(paq.dificultad, opciones?.frases);
    meta.textContent = `${cuantosHeroes(numH)}${difTexto ? ` · ${difTexto}` : ''}`;
    const marca = doc.createElement('span');
    marca.className = 'tarjeta-mision-check';
    marca.setAttribute('aria-hidden', 'true');
    marca.textContent = '✓';
    info.append(titulo, meta);
    tarjeta.append(info, marca);
    tarjeta.addEventListener('click', () => elegirMision(paq, numH));
    destino.append(tarjeta);
  }

  // Dibuja los héroes de la misión y el selector de quién tira los dados.
  function dibujarBloqueHeroesYDados(tieneMision) {
    const tienePicker = typeof controlador?.jugadoresDisponibles === 'function';
    const paso = doc.createElement('section');
    paso.className = 'seccion-paso2';
    const titulo = doc.createElement('h2');
    titulo.textContent = tienePicker ? '2 · ¿Quién juega?' : '2 · Héroes y dados';
    paso.append(titulo);
    if (!tieneMision) {
      const bloqueado = doc.createElement('div');
      bloqueado.className = 'paso2-bloqueado';
      bloqueado.setAttribute('data-zona', 'paso2-bloqueado');
      bloqueado.textContent = 'Primero elige una misión.';
      paso.append(bloqueado);
      return paso;
    }

    if (tienePicker) {
      sincronizarPropuesta();
      const paqMision = campanaDatos?.paquete || paqueteImportado || paqueteCargado || paquetesLista.find((p) => p.id === paqueteElegidoId)?.doc || paquetesLista.find((p) => p.id === paqueteElegidoId);
      const nHeroesQJ = (jugadoresElegidos ?? []).length;
      let infAdaptQJ = null;
      let infAdaptDetalleQJ = null;
      if (paqMision && nHeroesQJ >= 1 && typeof controlador?.vistaPreviaAdaptacion === 'function') {
        try {
          infAdaptQJ = controlador.vistaPreviaAdaptacion(paqMision, nHeroesQJ, { adaptar: Boolean(adaptarElegido) });
          infAdaptDetalleQJ = infAdaptQJ?.aplicada
            ? infAdaptQJ
            : (controlador.vistaPreviaAdaptacion(paqMision, nHeroesQJ, { adaptar: true }) ?? infAdaptQJ);
        } catch (_) {
          infAdaptQJ = null;
          infAdaptDetalleQJ = null;
        }
      }
      const modeloQJ = {
        jugadores: jugadoresElegidos ?? [],
        guardados: jugadoresDisponiblesDatos?.guardados ?? [],
        deLaCampana: jugadoresDisponiblesDatos?.deLaCampana ?? [],
        reserva: jugadoresDisponiblesDatos?.reserva ?? [],
        nuevos: jugadoresDisponiblesDatos?.nuevos ?? [],
        catalogoListo: jugadoresDisponiblesDatos?.catalogoListo ?? true,
        sugeridos: obtenerSugeridosMision(),
        // Punto 10 (decisión del usuario 13/12/2026): cada héroe de la campaña lleva el nombre de la campaña en la que está.
        campanaNombre: campanaDatos?.libro?.nombre ?? null,
        pestana: pestanaCandidatos || (campanaDatos ? 'de-la-campana' : ((jugadoresDisponiblesDatos?.guardados?.length ?? 0) > 0 ? 'guardados' : 'nuevos')),
        enfocado: guardadoEnfocadoId,
        aviso: avisoQuienJuega,
        campana: campanaDatos ? {
          libro: campanaDatos.libroId,
          mision: campanaDatos.orden,
          yaCopiados: campanaDatos.yaCopiados,
        } : null,
        paquete: paqMision,
        adaptacion: infAdaptQJ,
        adaptacionDetalle: infAdaptDetalleQJ,
        adaptar: Boolean(adaptarElegido),
      };
      const ctxQJ = {
        guardados: [
          ...(jugadoresDisponiblesDatos?.guardados ?? []),
          ...(jugadoresDisponiblesDatos?.deLaCampana ?? []),
          ...(jugadoresDisponiblesDatos?.reserva ?? []),
        ],
        heroesBase: modeloQJ.nuevos.map((h) => h?.id).filter(Boolean),
        ...(campanaDatos ? {
          campana: campanaDatos.libroId,
          yaCopiados: campanaDatos.yaCopiados,
        } : {}),
      };
      const manejadoresQJ = {
        onMover: (clave, indice) => {
          jugadoresElegidos = moverJugador(jugadoresElegidos ?? [], clave, indice);
          jugadoresEditados = true;
          heroeEnfocadoOrden = clave;
          focoPendiente = { tipo: 'orden-heroe', id: clave };
          render();
        },
        onQuitar: (clave) => {
          jugadoresElegidos = quitarJugador(jugadoresElegidos ?? [], clave);
          jugadoresEditados = true;
          avisoQuienJuega = null;
          render();
        },
        onPestana: (pestana) => {
          pestanaElegidaPorUsuario = true;
          pestanaCandidatos = pestana;
          focoPendiente = { tipo: 'pestana', id: pestana };
          avisoQuienJuega = null;
          render();
        },
        onEnfocar: (guardadoId) => {
          guardadoEnfocadoId = guardadoId;
          focoPendiente = { tipo: 'guardado', id: guardadoId };
          avisoQuienJuega = null;
          render();
        },
        onAnadirGuardado: (guardado) => {
          const tipo = (campanaDatos && pestanaCandidatos === 'reserva') || guardado?.tipo === 'copia'
            ? 'copia'
            : 'guardado';
          const res = anadirJugador(jugadoresElegidos ?? [], { tipo, id: guardado.id, heroe_base: guardado.heroe_base }, ctxQJ);
          if (res.rechazo) {
            avisoQuienJuega = res.rechazo.texto;
          } else {
            jugadoresElegidos = res.jugadores;
            jugadoresEditados = true;
            avisoQuienJuega = null;
            focoPendiente = { tipo: 'orden-heroe', id: (tipo === 'copia' ? 'c:' : 'g:') + guardado.id };
          }
          render();
        },
        onAnadirCopia: (reservaHeroe) => {
          const res = anadirJugador(jugadoresElegidos ?? [], { tipo: 'copia', id: reservaHeroe.id, heroe_base: reservaHeroe.heroe_base }, ctxQJ);
          if (res.rechazo) {
            avisoQuienJuega = res.rechazo.texto;
          } else {
            jugadoresElegidos = res.jugadores;
            jugadoresEditados = true;
            avisoQuienJuega = null;
            focoPendiente = { tipo: 'orden-heroe', id: 'c:' + reservaHeroe.id };
          }
          render();
        },
        onCrear: (payload) => {
          const nuevo = {
            tipo: 'nuevo',
            heroe_base: payload.heroe_base,
            ...(payload.nombre ? { nombre: payload.nombre } : {}),
            ...(payload.jugador ? { jugador: payload.jugador } : {}),
          };
          const res = anadirJugador(jugadoresElegidos ?? [], nuevo, ctxQJ);
          if (res.rechazo) {
            avisoQuienJuega = res.rechazo.texto;
          } else {
            jugadoresElegidos = res.jugadores;
            jugadoresEditados = true;
            avisoQuienJuega = null;
            focoPendiente = { tipo: 'orden-heroe', id: 'n:' + payload.heroe_base };
          }
          render();
        },
        onAlternarAdaptar: () => {
          adaptarElegido = !adaptarElegido;
          render();
        },
      };
      const nodoQJ = dibujarQuienJuega(doc, modeloQJ, manejadoresQJ, opciones);
      paso.append(nodoQJ);

      const activo = doc.createElement('div');
      activo.className = 'paso2-activo';
      activo.setAttribute('data-zona', 'heroes-dados');

      const heroes = datosHeroesElegidos();
      const nombres = doc.createElement('p');
      nombres.className = 'texto-nombres-heroes';
      nombres.textContent = heroes.map((h) => (
        h.nombre
        || ((h.ref || h.heroe_base) && typeof controlador?.entrada === 'function' ? controlador.entrada(h.ref || h.heroe_base)?.nombre : null)
        || t('heroe_sin_nombre', {}, 'Héroe sin nombre')
      )).join(', ');

      const avatares = doc.createElement('div');
      avatares.className = 'fila-avatares';
      for (const heroe of heroes) {
        const nodoAvatar = dibujarAvatarHeroe(doc, heroe, opciones);
        avatares.append(nodoAvatar);
      }

      const rotulo = doc.createElement('strong');
      rotulo.className = 'rotulo-dados';
      rotulo.textContent = '¿Cómo vais a jugar?';

      const segmentos = dibujarSelectorDeModo();

      activo.append(avatares, nombres, rotulo, ...segmentos);

      if (!campanaDatos) {
        const btnPractica = doc.createElement('button');
        btnPractica.type = 'button';
        btnPractica.setAttribute('type', 'button');
        btnPractica.setAttribute('data-campo', 'practica');
        btnPractica.setAttribute('role', 'switch');
        btnPractica.setAttribute('aria-checked', practicaActiva ? 'true' : 'false');
        btnPractica.className = `interruptor-practica${practicaActiva ? ' activo' : ''}`;
        const txtP1 = doc.createElement('span');
        txtP1.className = 'practica-rotulo';
        txtP1.textContent = 'Partida de práctica: no guardar avances';
        const txtP2 = doc.createElement('small');
        txtP2.className = 'practica-aviso';
        txtP2.textContent = 'No se guarda lo que ganen los héroes.';
        btnPractica.append(txtP1, txtP2);
        btnPractica.addEventListener('click', () => {
          practicaActiva = !practicaActiva;
          render();
        });
        activo.append(btnPractica);
      }

      paso.append(activo);
      return paso;
    }

    const activo = doc.createElement('div');
    activo.className = 'paso2-activo';
    activo.setAttribute('data-zona', 'heroes-dados');
    const heroes = datosHeroesMision();
    const nombres = doc.createElement('p');
    nombres.className = 'texto-nombres-heroes';
    nombres.textContent = heroes.map((heroe) => (
      heroe.nombre
      || ((heroe.ref || heroe.heroe_base) && typeof controlador?.entrada === 'function' ? controlador.entrada(heroe.ref || heroe.heroe_base)?.nombre : null)
      || t('heroe_sin_nombre', {}, 'Héroe sin nombre')
    )).join(', ');
    const avatares = doc.createElement('div');
    avatares.className = 'fila-avatares';
    for (const heroe of heroes) {
      const nodoAvatar = dibujarAvatarHeroe(doc, heroe, opciones);
      avatares.append(nodoAvatar);
    }
    for (const heroe of (false ? heroes : [])) {
      const ruta = heroe.miniatura ?? heroe.imagen ?? `${heroe.ref ?? heroe.id}.png`;
      const url = opciones?.urlMiniatura?.(ruta);
      if (!url) continue;
      const img = doc.createElement('img');
      img.className = 'avatar';
      img.setAttribute('src', url);
      img.setAttribute('alt', heroe.nombre || String(heroe.id));
      img.setAttribute('width', '40');
      img.setAttribute('height', '40');
      avatares.append(img);
    }
    const rotulo = doc.createElement('strong');
    rotulo.className = 'rotulo-dados';
    rotulo.textContent = '¿Cómo vais a jugar?';
    const segmentos = dibujarSelectorDeModo();
    activo.append(avatares, nombres, rotulo, ...segmentos);

    paso.append(activo);
    return paso;
  }

  // Dibuja el estado de la misión y el botón que inicia la partida.
  function dibujarPieNueva(tieneMision, misiones) {
    const tienePicker = typeof controlador?.jugadoresDisponibles === 'function';
    const pie = doc.createElement('footer');
    pie.className = 'pie-fijo-nueva';
    const estado = doc.createElement('div');
    estado.className = 'texto-estado-pie';
    estado.setAttribute('data-zona', 'mision-elegida');
    estado.setAttribute('data-estado', tieneMision ? 'elegida' : 'sin-mision');
    estado.textContent = tieneMision
      ? `Misión elegida: «${tituloMisionElegida() || ''}».`
      : 'Elige una misión para poder empezar.';
    const empezar = doc.createElement('button');
    empezar.className = 'btn btn-principal btn-ancho';
    empezar.setAttribute('data-accion', 'nueva-partida');
    empezar.textContent = 'Empezar partida';

    let deshabilitado = !tieneMision;
    if (tienePicker && tieneMision) {
      if (!jugadoresElegidos || jugadoresElegidos.length === 0) {
        deshabilitado = true;
      } else {
        const ctxQJ = {
          guardados: [
            ...(Array.isArray(jugadoresDisponiblesDatos?.guardados) ? jugadoresDisponiblesDatos.guardados : []),
            ...(Array.isArray(jugadoresDisponiblesDatos?.deLaCampana) ? jugadoresDisponiblesDatos.deLaCampana : []),
            ...(Array.isArray(jugadoresDisponiblesDatos?.reserva) ? jugadoresDisponiblesDatos.reserva : []),
          ],
          heroesBase: (Array.isArray(jugadoresDisponiblesDatos?.nuevos) ? jugadoresDisponiblesDatos.nuevos : []).map((h) => h?.id).filter(Boolean),
          ...(campanaDatos ? {
            campana: campanaDatos.libroId,
            yaCopiados: campanaDatos.yaCopiados,
          } : {}),
        };
        const val = validarJugadores(jugadoresElegidos, ctxQJ);
        if (!val.ok) {
          deshabilitado = true;
        }
      }
    }
    empezar.disabled = deshabilitado;
    if (deshabilitado) empezar.setAttribute('disabled', '');
    empezar.addEventListener('click', () => {
      if (empezandoPartida) return;
      // 15/12/2026: el botón se apaga al pulsarlo para que una segunda pulsación no lance otra partida.
      empezar.disabled = true;
      empezar.setAttribute('disabled', '');
      empezar.textContent = 'Preparando la partida…';
      empezarPartidaElegida(tieneMision, misiones);
    });
    pie.append(estado, empezar);
    return pie;
  }

  // 15/12/2026: con dos pulsaciones seguidas de «Empezar partida» se lanzaban dos partidas y en campaña
  // se copiaba dos veces el mismo héroe. Mientras se prepara una, las demás pulsaciones no hacen nada.
  let empezandoPartida = false;
  async function empezarPartidaElegida(tieneMision, misiones) {
    if (!tieneMision || empezandoPartida) return;
    empezandoPartida = true;
    try {
      await empezarPartidaElegidaSinCerrojo(tieneMision, misiones);
    } finally {
      empezandoPartida = false;
    }
  }

  const idMisionElegida = () => (campanaDatos?.paquete ?? paqueteImportado ?? paqueteCargado)?.id ?? paqueteElegidoId;

  /** «Solo pantalla» elegido para otra misión no vale en una «En construcción»: ahí se empieza con el tablero y la app tira. */
  const modoParaEmpezar = () => (modoDadosElegido === 'pantalla' && !seJuegaSoloEnPantalla(idMisionElegida()) ? 'app' : modoDadosElegido);

  /** «¿Cómo vais a jugar?»: los botones y, si la misión aún necesita el tablero, el aviso. */
  function dibujarSelectorDeModo() {
    const elegido = modoParaEmpezar();
    const enConstruccion = !seJuegaSoloEnPantalla(idMisionElegida());
    const segmentos = doc.createElement('div');
    segmentos.className = 'control-segmentado';
    segmentos.setAttribute('data-campo', 'modo-dados');
    segmentos.setAttribute('role', 'radiogroup');
    segmentos.setAttribute('aria-label', 'Cómo vais a jugar');
    for (const [valor, texto] of OPCIONES_DE_MODO) {
      const boton = doc.createElement('button');
      boton.setAttribute('data-valor', valor);
      boton.setAttribute('role', 'radio');
      boton.className = `btn-segmento${elegido === valor ? ' activo' : ''}`;
      boton.setAttribute('aria-checked', elegido === valor ? 'true' : 'false');
      boton.textContent = texto;
      if (valor === 'pantalla' && enConstruccion) {
        boton.disabled = true;
        boton.setAttribute('disabled', '');
        const nota = doc.createElement('small');
        nota.className = 'modo-en-construccion';
        nota.textContent = 'En construcción';
        boton.append(nota);
      } else {
        boton.addEventListener('click', () => {
          modoDadosElegido = valor;
          render();
        });
      }
      segmentos.append(boton);
    }
    if (!enConstruccion) return [segmentos];
    const aviso = doc.createElement('p');
    aviso.className = 'practica-aviso';
    aviso.setAttribute('data-zona', 'aviso-solo-pantalla');
    aviso.textContent = 'Esta misión todavía necesita el tablero: tiene reglas que la app aún no aplica sola.';
    return [segmentos, aviso];
  }

  async function empezarPartidaElegidaSinCerrojo(tieneMision, misiones) {
    let mision = campanaDatos?.paquete || paqueteImportado || paqueteCargado;
    if (!mision && paqueteElegidoId) mision = await opciones?.cargarPaquete?.(paqueteElegidoId);
    if (!mision) mision = misiones.find((item) => item.id === paqueteElegidoId);
    if (!mision) {
      avisoLocal = { tipo: 'error', texto: 'No se pudo abrir la misión elegida.' };
      render();
      return;
    }
    const tienePicker = typeof controlador?.jugadoresDisponibles === 'function';
    if (tienePicker) {
      const payloadNueva = {
        paquete: mision,
        jugadores: (jugadoresElegidos || []).map((j) => {
          if (j.tipo === 'copia') {
            const item = { tipo: 'copia', id: j.id };
            if (j.heroe_base) item.heroe_base = j.heroe_base;
            return item;
          }
          if (j.tipo === 'guardado') {
            const item = { tipo: 'guardado', id: j.id };
            if (j.heroe_base) item.heroe_base = j.heroe_base;
            return item;
          }
          const item = { tipo: 'nuevo', heroe_base: j.heroe_base };
          if (typeof j.nombre === 'string' && j.nombre.trim()) item.nombre = j.nombre.trim();
          if (typeof j.jugador === 'string' && j.jugador.trim()) item.jugador = j.jugador.trim();
          return item;
        }),
        ajustes: ajustesDeModo(modoParaEmpezar()),
        adaptar: Boolean(adaptarElegido),
      };
      if (campanaDatos) {
        payloadNueva.campana = {
          libro: campanaDatos.libroId,
          mision: campanaDatos.orden,
          yaCopiados: campanaDatos.yaCopiados,
        };
      } else if (practicaActiva) {
        payloadNueva.practica = true;
      }
      try {
        await controlador.nueva(payloadNueva);
        registroPlegado = true;
        rutaPartidaFijada = true;
        opciones?.fijarRuta?.('jugar', 'partida');
        render();
      } catch (err) {
        // Un tropiezo interno no se enseña en jerga de programador.
        const interno = err instanceof TypeError || err instanceof ReferenceError;
        if (interno) console.error('[DesHero] no se pudo empezar la partida:', err);
        const motivo = (!interno && err?.message) || 'No se pudo empezar la partida. Vuelve atrás y elige la misión otra vez.';
        avisoLocal = { tipo: 'error', texto: motivo };
        avisoQuienJuega = motivo;
        render();
      }
    } else {
      ejecutarAccion(async () => {
        const payloadNueva = {
          paquete: mision,
          ajustes: ajustesDeModo(modoParaEmpezar()),
          adaptar: Boolean(adaptarElegido),
        };
        if (campanaDatos) {
          payloadNueva.campana = {
            libro: campanaDatos.libroId,
            mision: campanaDatos.orden,
            yaCopiados: campanaDatos.yaCopiados,
          };
        }
        await controlador.nueva(payloadNueva);
        registroPlegado = true;
        rutaPartidaFijada = true;
        opciones?.fijarRuta?.('jugar', 'partida');
      });
    }
  }

  function renderNueva() {
    prepararVistaEntrada('nueva');
    const volver = dibujarVolver();
    const titulo = doc.createElement('h1'); titulo.textContent = 'Partida nueva';
    const avisos = dibujarAvisosEntrada();

    const params = typeof opciones?.parametros === 'function'
      ? opciones.parametros()
      : (typeof ctx?.parametros === 'function' ? ctx.parametros() : {});
    const subMision = String(params?.sub ?? params?.vista ?? '').replace(/^#?\/?(?:jugar\/)?/, '');
    const matchMision = subMision.match(/^nueva\/mision\/(.+)$/);
    if (matchMision) {
      let idRuta = null;
      try { idRuta = decodeURIComponent(matchMision[1]); } catch { idRuta = matchMision[1]; }
      if (rutaMisionAplicada !== subMision) {
        const hallada = paquetesLista.find((p) => p?.id === idRuta);
        if (hallada) {
          paqueteElegidoId = hallada.id;
          paqueteCargado = hallada.doc ?? (typeof opciones?.cargarPaquete === 'function' ? null : hallada);
          paqueteImportado = null;
          misionRecienElegida = true;
          rutaMisionAplicada = subMision;
          avisoLocal = null;
          if (!hallada.doc && typeof opciones?.cargarPaquete === 'function') {
            // La lista solo guarda un resumen de cada misión: hay que abrir la misión entera.
            opciones.cargarPaquete(hallada.id).then((obj) => {
              if (!montada || paqueteElegidoId !== hallada.id || !obj) return;
              paqueteCargado = obj;
              if (typeof controlador?.jugadoresDisponibles === 'function') cargarDisponibles(obj);
              else render();
            }).catch(() => {
              if (!montada) return;
              avisoLocal = { tipo: 'error', texto: 'No se pudo abrir la misión elegida.' };
              render();
            });
          }
        } else if (cargaMisionesTerminada) {
          rutaMisionAplicada = subMision;
          avisoLocal = { tipo: 'error', texto: 'No encuentro esa misión' };
        }
      }
    } else if (rutaMisionAplicada) {
      rutaMisionAplicada = null;
    }
    // Entrada en modo campaña mediante la ruta nueva/campana/<libro_id>/<orden>
    const datosCampanaRuta = obtenerDatosCampanaRuta(params);

    if (datosCampanaRuta) {
      cargarCampanaRuta(datosCampanaRuta.libroId, datosCampanaRuta.orden);
    } else if (campanaDatos || estadoCargaCampana || rutaCampanaClave) {
      campanaDatos = null;
      estadoCargaCampana = null;
      rutaCampanaClave = null;
      errorCampanaTexto = null;
    }

    if (datosCampanaRuta && estadoCargaCampana === 'error') {
      const divError = doc.createElement('div');
      divError.className = 'bloque-campana-error';
      divError.setAttribute('data-campana-error', 'error');
      const h2Error = doc.createElement('h2');
      h2Error.textContent = 'No se pudo abrir la misión de la campaña';
      const pError = doc.createElement('p');
      pError.textContent = errorCampanaTexto || 'No se encontró el proveedor de campañas o falló la carga.';
      const btnVolver = doc.createElement('button');
      btnVolver.type = 'button';
      btnVolver.setAttribute('type', 'button');
      btnVolver.className = 'btn btn-principal';
      btnVolver.setAttribute('data-campana-accion', 'volver');
      btnVolver.textContent = 'Volver';
      btnVolver.addEventListener('click', () => {
        (opciones?.navegar ?? ctx?.navegar)?.('campanas');
      });
      divError.append(h2Error, pError, btnVolver);
      raiz.replaceChildren(volver, titulo, avisos, divError);
      return;
    }

    if (datosCampanaRuta && (estadoCargaCampana === 'cargando' || (!campanaDatos && cargandoCampana))) {
      const divCargando = doc.createElement('div');
      divCargando.className = 'bloque-campana-cargando';
      divCargando.setAttribute('data-campana-cargando', 'cargando');
      const pCargando = doc.createElement('p');
      pCargando.textContent = 'Cargando la misión de la campaña…';
      divCargando.append(pCargando);
      raiz.replaceChildren(volver, titulo, avisos, divCargando);
      return;
    }

    const grid = doc.createElement('div'); grid.className = 'grid-nueva';
    const paso1 = doc.createElement('section'); paso1.className = 'seccion-paso1';
    let unicas = [];

    if (campanaDatos) {
      const h2 = doc.createElement('h2');
      h2.textContent = '1 · Misión de la campaña';
      const tarjetaFija = doc.createElement('div');
      tarjetaFija.className = 'tarjeta-mision-fija';
      tarjetaFija.setAttribute('data-campana-mision', 'fija');

      const totalMisiones = Array.isArray(campanaDatos.libro?.misiones) ? campanaDatos.libro.misiones.length : (campanaDatos.orden || 1);
      const ordenSpan = doc.createElement('span');
      ordenSpan.className = 'tarjeta-mision-fija-orden';
      ordenSpan.setAttribute('data-campana-linea', 'orden');
      ordenSpan.textContent = `Misión ${campanaDatos.orden} de ${totalMisiones}`;

      const tituloMision = doc.createElement('strong');
      tituloMision.className = 'tarjeta-mision-fija-titulo';
      tituloMision.textContent = tituloMisionElegida();

      const numH = campanaDatos.paquete?.peticion?.heroes?.length ?? (Array.isArray(campanaDatos.paquete?.heroes) ? campanaDatos.paquete.heroes.length : 4);
      const difTexto = traducirDificultad(campanaDatos.paquete?.dificultad ?? campanaDatos.paquete?.peticion?.dificultad, opciones?.frases);
      const meta = doc.createElement('span');
      meta.className = 'tarjeta-mision-fija-meta';
      meta.textContent = `${cuantosHeroes(numH)}${difTexto ? ` · ${difTexto}` : ''}`;

      tarjetaFija.append(ordenSpan, tituloMision, meta);
      paso1.append(h2, tarjetaFija);
    } else {
      const h2 = doc.createElement('h2'); h2.textContent = '1 · Elige la misión';
      const lista = doc.createElement('div');
      lista.className = 'lista-misiones';
      lista.setAttribute('data-lista', 'paquetes');
      lista.setAttribute('role', 'radiogroup');
      lista.setAttribute('aria-label', 'Lista de misiones');
      unicas = [...new Map(paquetesLista.filter((p) => p?.id).map((p) => [p.id, p])).values()];
      // La misión con la que se llega (la recién creada) va la primera: escondida en «Ver las N restantes» parecía perdida.
      const idDeLaRuta = rutaMisionAplicada ? rutaMisionAplicada.replace(/^nueva\/mision\//, '') : null;
      const iRuta = idDeLaRuta ? unicas.findIndex((p) => encodeURIComponent(p.id) === idDeLaRuta || p.id === idDeLaRuta) : -1;
      if (iRuta > 0) unicas.unshift(...unicas.splice(iRuta, 1));
      for (const paq of unicas.slice(0, 3)) dibujarTarjetaMision(paq, lista);
      if (unicas.length > 3) {
        const detalles = doc.createElement('details'); detalles.className = 'detalles-misiones'; detalles.setAttribute('data-lista', 'paquetes-mas'); detalles.open = paquetesRestantesAbiertos;
        if (detalles.open) detalles.setAttribute('open', ''); detalles.addEventListener('toggle', () => { paquetesRestantesAbiertos = Boolean(detalles.open); });
        const resumen = doc.createElement('summary'); const n = unicas.length - 3; resumen.textContent = `Ver las ${n} misiones restantes`;
        const resto = doc.createElement('div'); resto.className = 'contenedor-misiones-scroll'; for (const paq of unicas.slice(3)) dibujarTarjetaMision(paq, resto);
        detalles.append(resumen, resto); lista.append(detalles);
      }
      paso1.append(h2, lista);
      if (carpetaSinLeer) {
        const aviso = doc.createElement('p');
        aviso.className = 'aviso-sin-carpeta';
        aviso.setAttribute('data-aviso', 'sin_carpeta_misiones');
        aviso.textContent = 'No encuentro la carpeta de misiones de la app (DesHero no responde). Solo se ven las misiones de ejemplo.';
        paso1.append(aviso);
      }
      const botonBuscar = doc.createElement('button');
      botonBuscar.type = 'button';
      botonBuscar.setAttribute('type', 'button');
      botonBuscar.className = 'btn-buscar-archivo';
      botonBuscar.textContent = 'Buscar un archivo de misión en este aparato…';
      const campoArchivo = doc.createElement('input');
      campoArchivo.type = 'file';
      campoArchivo.setAttribute('type', 'file');
      campoArchivo.setAttribute('accept', '.json,application/json');
      campoArchivo.setAttribute('data-campo', 'archivo-paquete');
      campoArchivo.className = 'sr-only';
      botonBuscar.addEventListener('click', () => {
        campoArchivo.click?.();
      });
      campoArchivo.addEventListener('change', () => {
        const archivo = campoArchivo.files?.[0];
        if (!archivo) return;
        const promesa = typeof archivo.text === 'function'
          ? archivo.text()
          : new Promise((resolve, reject) => {
              const lector = new FileReader();
              lector.onload = () => resolve(lector.result);
              lector.onerror = () => reject(lector.error);
              lector.readAsText(archivo);
            });

        promesa.then((texto) => {
          if (!montada) return;
          try {
            const mision = JSON.parse(texto);
            paqueteImportado = mision;
            paqueteElegidoId = mision.id || 'mision_importada';
            adaptarElegido = true;
            misionRecienElegida = true;
            const numH = mision.peticion?.heroes?.length ?? (Array.isArray(mision.heroes) ? mision.heroes.length : 4);
            avisoLocal = { tipo: 'info', texto: `Misión pensada para ${cuantosHeroes(numH)}` };
            if (typeof controlador?.jugadoresDisponibles === 'function') {
              cargarDisponibles(mision);
            }
            render();
          } catch (_) {
            avisoLocal = { tipo: 'error', texto: 'Ese archivo no es una misión de DesHero válida.' };
            render();
          }
        }).catch(() => {
          avisoLocal = { tipo: 'error', texto: 'No se pudo leer el archivo de misión.' };
          render();
        });
      });
      paso1.append(botonBuscar, campoArchivo);
    }

    const tiene = Boolean(paqueteElegidoId || paqueteImportado || campanaDatos?.paquete);
    if (!campanaDatos && tiene && typeof controlador?.jugadoresDisponibles === 'function' && !jugadoresDisponiblesDatos && !cargandoDisponibles) {
      const mision = paqueteImportado || paqueteCargado || unicas.find((p) => p.id === paqueteElegidoId);
      if (mision) cargarDisponibles(mision);
    }
    const paso2 = dibujarBloqueHeroesYDados(tiene);
    if (campanaDatos) {
      grid.append(paso1, paso2);
    } else {
      const acceso = opciones?.accesosJugar?.inventar ?? {};
      // A9a: si el acceso está activo, el botón abre el área Generar; si no (o sin datos), sigue «En construcción» como antes
      const activo = acceso.estado === 'activo' && typeof acceso.destino === 'string';
      const inventar = doc.createElement('article'); inventar.className = 'tarjeta tarjeta-inventar'; inventar.setAttribute('data-estado', activo ? 'activo' : 'en_construccion');
      const hi = doc.createElement('h2'); hi.textContent = acceso.titulo || 'Inventar una misión nueva';
      const pi = doc.createElement('p'); pi.textContent = acceso.texto || 'Responde unas preguntas y la app inventa la historia y la misión por ti.';
      const bi = doc.createElement('button'); bi.type = 'button'; bi.setAttribute('data-accion', 'inventar-mision');
      if (activo) {
        bi.textContent = acceso.boton || 'Crear una misión';
        bi.addEventListener('click', () => (opciones?.navegar ?? ctx?.navegar)?.(acceso.destino));
      } else {
        bi.disabled = true; bi.setAttribute('disabled', ''); bi.textContent = acceso.boton || 'Aún no se puede';
      }
      inventar.append(hi, pi, bi);
      grid.append(paso1, inventar, paso2);
    }
    const pie = dibujarPieNueva(tiene, unicas);
    const objetivoFoco = focoPendiente
      || (heroeEnfocadoOrden ? { tipo: 'orden-heroe', id: heroeEnfocadoOrden } : null)
      || capturarFocoActual();
    focoPendiente = null;
    heroeEnfocadoOrden = null;
    raiz.replaceChildren(volver, titulo, avisos, grid, pie);
    if (objetivoFoco) {
      const enfocar = () => {
        let itemEnfocar = null;
        if (objetivoFoco.tipo === 'guardado') {
          itemEnfocar = buscarPorAtributo(raiz, 'data-guardado', objetivoFoco.id);
        } else if (objetivoFoco.tipo === 'pestana') {
          itemEnfocar = buscarPorAtributo(raiz, 'data-pestana', objetivoFoco.id);
        } else if (objetivoFoco.tipo === 'orden-heroe') {
          itemEnfocar = buscarPorAtributo(raiz, 'data-orden-heroe', objetivoFoco.id);
        } else if (objetivoFoco.tipo === 'accion-clave') {
          itemEnfocar = buscarPorAtributos(raiz, 'data-accion', objetivoFoco.accion, 'data-clave', objetivoFoco.clave);
        } else if (objetivoFoco.tipo === 'accion') {
          itemEnfocar = buscarPorAtributo(raiz, 'data-accion', objetivoFoco.accion);
        }
        if (itemEnfocar && itemEnfocar.isConnected !== false) {
          try { itemEnfocar.focus?.(); } catch (_) {}
          try { if (doc) doc.activeElement = itemEnfocar; } catch (_) {}
        }
      };
      enfocar();
      const programar = doc?.defaultView?.requestAnimationFrame
        ?? (typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (typeof queueMicrotask === 'function' ? queueMicrotask : null));
      if (typeof programar === 'function') {
        try { programar(() => enfocar()); } catch (_) {}
      }
    }
  }

  // Dibuja las acciones de borrado confirmado de una partida.
  function dibujarConfirmacionBorrado(partida, nombre) {
    const confirmacion = doc.createElement('div');
    confirmacion.className = 'bloque-confirmar-borrado';
    const pregunta = doc.createElement('p');
    pregunta.textContent = `¿Borrar «${nombre}»? No se puede deshacer.`;
    const borrar = doc.createElement('button');
    borrar.setAttribute('data-accion', 'confirmar-borrar');
    borrar.textContent = 'Sí, borrar';
    borrar.addEventListener('click', () => ejecutarAccion(async () => {
      confirmandoBorrar = null;
      await controlador.borrarPartida(partida.id);
      refrescarPartidas();
    }));
    const conservar = doc.createElement('button');
    conservar.setAttribute('data-accion', 'cancelar-borrar');
    conservar.textContent = 'No, conservarla';
    conservar.addEventListener('click', () => {
      confirmandoBorrar = null;
      render();
    });
    confirmacion.append(pregunta, borrar, conservar);
    return confirmacion;
  }

  // Dibuja una partida guardada con su resumen y sus acciones.
  function dibujarTarjetaPartida(partida, destino) {
    const datos = formatearPartida(partida);
    const tarjeta = doc.createElement('article');
    tarjeta.className = 'tarjeta-guardada';
    tarjeta.setAttribute('data-partida', String(partida.id));
    const nombre = doc.createElement('strong');
    nombre.className = 'tarjeta-guardada-titulo';
    nombre.setAttribute('data-partida-campo', 'nombre');
    nombre.textContent = datos.nombre;
    if (partida?.campana) {
      const etiquetaCampana = doc.createElement('span');
      etiquetaCampana.className = 'etiqueta-campana';
      etiquetaCampana.setAttribute('data-campana-etiqueta', 'campana');
      const tituloCampana = typeof partida.campana_titulo === 'string' ? partida.campana_titulo.trim() : '';
      etiquetaCampana.textContent = tituloCampana ? `Campaña: ${tituloCampana}` : 'Campaña';
      if (tituloCampana) etiquetaCampana.classList.add('etiqueta-campana-con-titulo');
      nombre.append(etiquetaCampana);
    }
    const avatares = doc.createElement('div');
    avatares.className = 'fila-avatares';
    for (const heroe of (partida.heroes ?? [])) {
      const ficha = typeof heroe === 'string' ? partida.fichas_heroes?.[heroe] : null;
      const nodoAvatar = dibujarAvatarHeroe(doc, ficha ? { id: ficha, ref: ficha, nombre: heroe } : heroe, opciones);
      avatares.append(nodoAvatar);
    }
    for (const heroe of (false ? (partida.heroes ?? []) : [])) {
      const objeto = typeof heroe === 'object' ? heroe : { id: heroe, nombre: heroe };
      const url = opciones?.urlMiniatura?.(objeto.miniatura ?? `${objeto.ref ?? objeto.id}.png`);
      if (!url) continue;
      const img = doc.createElement('img');
      img.className = 'avatar';
      img.setAttribute('src', url);
      img.setAttribute('alt', objeto.nombre || String(objeto.id));
      img.setAttribute('width', '40');
      img.setAttribute('height', '40');
      avatares.append(img);
    }
    const mision = doc.createElement('div');
    mision.className = 'tarjeta-guardada-linea';
    mision.setAttribute('data-partida-campo', 'detalle');
    const numeroMision = Number(partida?.campana?.mision);
    const prefijoMision = Number.isInteger(numeroMision) && numeroMision >= 1 ? `Misión ${numeroMision}` : 'Misión';
    mision.textContent = datos.mision ? `${prefijoMision}: ${datos.mision}` : '';
    const ronda = doc.createElement('div');
    ronda.className = 'tarjeta-guardada-linea';
    ronda.textContent = `Ronda ${datos.ronda ?? 1} · ${datos.fase}`;
    const fecha = doc.createElement('div');
    fecha.className = 'tarjeta-guardada-linea';
    fecha.setAttribute('data-partida-campo', 'fecha');
    fecha.textContent = datos.fecha;
    const botones = doc.createElement('div');
    botones.className = 'tarjeta-guardada-botones';
    const continuar = doc.createElement('button');
    continuar.className = 'btn btn-principal';
    continuar.setAttribute('data-accion', 'continuar');
    continuar.textContent = 'Continuar';
    continuar.addEventListener('click', () => ejecutarAccion(async () => {
      await controlador.continuar(partida.id);
      registroPlegado = true;
      avisoLocal = null;
      rutaPartidaFijada = true;
      opciones?.fijarRuta?.('jugar', 'partida');
    }));
    botones.append(continuar);
    if (confirmandoBorrar === partida.id) {
      botones.append(dibujarConfirmacionBorrado(partida, datos.nombre));
    } else {
      const borrar = doc.createElement('button');
      borrar.className = 'btn btn-secundario';
      borrar.setAttribute('data-accion', 'borrar-partida');
      borrar.textContent = 'Borrar';
      borrar.addEventListener('click', () => {
        confirmandoBorrar = partida.id;
        render();
      });
      botones.append(borrar);
    }
    tarjeta.append(nombre, avatares, mision, ronda, fecha, botones);
    destino.append(tarjeta);
  }

  // Dibuja la lista vacía del paso Continuar.
  function dibujarContinuarVacio(lista) {
    const vacio = doc.createElement('div');
    vacio.className = 'bloque-vacio-guardadas';
    const url = opciones?.urlIcono?.('llave');
    if (url) {
      const img = doc.createElement('img');
      img.className = 'icono-vacio-guardadas';
      img.setAttribute('src', url);
      img.setAttribute('alt', 'Partida guardada');
      img.setAttribute('width', '64');
      img.setAttribute('height', '64');
      vacio.append(img);
    }
    const texto = doc.createElement('p');
    texto.textContent = 'Todavía no has guardado ninguna partida.';
    const nueva = doc.createElement('button');
    nueva.className = 'btn btn-principal';
    nueva.setAttribute('data-accion', 'partida-nueva');
    nueva.textContent = 'Empezar una partida nueva';
    nueva.addEventListener('click', () => opciones?.navegar?.('jugar', { vista: 'nueva' }));
    vacio.append(texto, nueva);
    lista.append(vacio);
  }

  function renderContinuar() {
    prepararVistaEntrada('continuar');
    const volver = dibujarVolver(); const titulo = doc.createElement('h1'); titulo.textContent = 'Continuar una partida'; const avisos = dibujarAvisosEntrada();
    const lista = doc.createElement('div'); lista.className = 'lista-guardadas'; lista.setAttribute('data-lista', 'partidas'); lista.setAttribute('data-lista-estado', partidasCargadas ? 'lista' : 'cargando');
    let botonSeguirUltima = null;
    if (!partidasCargadas) { const buscando = doc.createElement('p'); buscando.textContent = 'Buscando tus partidas…'; lista.append(buscando); }
    else if (!partidasLista.length) dibujarContinuarVacio(lista);
    else {
      const ordenadas = ordenarPartidas(partidasLista);
      const masReciente = ordenadas[0];
      if (masReciente) {
        const datosUltima = formatearPartida(masReciente);
        let fechaAmigable = formatearFechaAmigable(masReciente.modificada);
        if (!fechaAmigable) {
          if (masReciente.fecha) {
            fechaAmigable = String(masReciente.fecha).replace(/^Última vez:\s*/, '');
          } else if (datosUltima.fecha) {
            fechaAmigable = String(datosUltima.fecha).replace(/^Última vez:\s*/, '');
          }
        }
        const textoBoton = fechaAmigable
          ? `Seguir con: ${datosUltima.nombre} · ${fechaAmigable}`
          : `Seguir con: ${datosUltima.nombre}`;

        botonSeguirUltima = doc.createElement('button');
        botonSeguirUltima.setAttribute('data-accion', 'seguir-ultima');
        botonSeguirUltima.className = 'btn btn-principal btn-ancho btn-seguir-ultima';
        botonSeguirUltima.textContent = textoBoton;
        botonSeguirUltima.addEventListener('click', () => ejecutarAccion(async () => {
          await controlador.continuar(masReciente.id);
          registroPlegado = true;
          avisoLocal = null;
          rutaPartidaFijada = true;
          opciones?.fijarRuta?.('jugar', 'partida');
        }));
      }

      for (const part of partidasLista.slice(0, 5)) dibujarTarjetaPartida(part, lista);
      if (partidasLista.length > 5) {
        const resto = partidasLista.slice(5);
        const detalles = doc.createElement('details');
        detalles.setAttribute('data-lista', 'partidas-mas');
        detalles.open = partidasAnterioresAbiertas;
        if (detalles.open) detalles.setAttribute('open', '');
        detalles.addEventListener('toggle', () => {
          partidasAnterioresAbiertas = Boolean(detalles.open);
        });

        const resumen = doc.createElement('summary');
        resumen.textContent = resto.length === 1 ? 'Ver la anterior' : `Ver las ${resto.length} anteriores`;
        const contenido = doc.createElement('div');
        contenido.className = 'contenedor-misiones-scroll';
        for (const part of resto) dibujarTarjetaPartida(part, contenido);
        detalles.append(resumen, contenido);
        lista.append(detalles);
      }
    }
    const elementosVista = [volver, titulo, avisos];
    if (botonSeguirUltima) {
      elementosVista.push(botonSeguirUltima);
    }
    elementosVista.push(lista);
    raiz.replaceChildren(...elementosVista);
  }
  // -------------------------------------------------------------
  // VISTA PARTIDA
  // -------------------------------------------------------------
  function renderPartida() {
    const pasoEscena = typeof controlador?.escena === 'function' ? controlador.escena() : null;
    const veniaDelMenu = raiz.getAttribute('data-vista') !== 'partida'; // al entrar en la partida se sube al principio (si no, el usuario ve la mitad de abajo y no encuentra «Iniciar misión»)
    raiz.setAttribute('data-vista', 'partida');

    if (modoSeleccion) {
      raiz.setAttribute('data-modo', 'seleccion');
      if (modoSeleccion.plantilla?.tipo === 'mover') {
        raiz.setAttribute('data-seleccion', 'mover');
      } else {
        raiz.removeAttribute('data-seleccion');
      }
    } else {
      raiz.removeAttribute('data-modo');
      raiz.removeAttribute('data-seleccion');
    }

    let sit = typeof controlador?.situacion === 'function' ? controlador.situacion() : {};
    // El motor ya ha acabado el turno: mientras se ve, la pantalla no adelanta ni el final de la partida ni las preguntas.
    const mapaVivo = pasoEscena?.en_vivo ? (controlador.mapaDeEscena?.() ?? null) : null;
    const quedaPregunta = sit?.pendiente != null;
    const vivoDeZargon = Boolean(mapaVivo) && pasoEscena.en_vivo === 'zargon';
    // 28/12/2026: con tablero, el turno de Zargon también se cuenta sobre el mapa de ese momento, no sobre el del final.
    const mapaDelPaso = mapaVivo ?? (pasoEscena ? (controlador.mapaDeEscena?.() ?? null) : null);
    const cuerpoVisto = (h) => { const f = mapaDelPaso?.figuras?.find((x) => x.id === h?.id); return f && f.pc != null && f.pc !== h.pc ? { ...h, pc: f.pc, vivo: true } : h; };
    // La hoja del héroe tampoco se adelanta: su Cuerpo es el que tiene en la escena que se enseña.
    const controladorVisto = !mapaDelPaso ? controlador : Object.assign(Object.create(controlador), {
      heroes: () => controlador.heroes().map(cuerpoVisto),
      hoja: (id) => { const h = controlador.hoja?.(id); return h ? cuerpoVisto(h) : h; },
      figura: (id) => { const f = controlador.figura?.(id); return f ? cuerpoVisto(f) : f; },
    });
    if (vivoDeZargon) sit = { ...sit, fase: 'zargon', fin: null, pendiente: null, turno: { ...(sit.turno ?? {}), actor: pasoEscena.atacante?.id ?? null } };
    else if (mapaVivo) sit = { ...sit, fase: 'heroes', fin: null, pendiente: null };
    else if (mapaDelPaso) sit = { ...sit, fin: null, fase: sit.fase === 'terminada' ? 'heroes' : sit.fase };
    const esperaZargonVivo = !pasoEscena && sit.todo_en_pantalla === true && sit.fase === 'zargon' && !sit.pendiente && !sit.fin && !zargonRetenido;
    if (vivoDeZargon || esperaZargonVivo) raiz.setAttribute('data-zargon-vivo', 'true'); else raiz.removeAttribute('data-zargon-vivo');
    if (sit.fase !== 'preparacion') {
      seleccionMagia = {};
    }
    if (sit.fase !== 'heroes' || (modoUso && sit.turno?.actor !== modoUso.actor)) {
      modoUso = null;
    }
    const modelo = typeof controlador?.modeloTurno === 'function' ? controlador.modeloTurno() : null;

    if (sit.fase === 'heroes' && modelo != null) {
      raiz.setAttribute('data-con-barra', 'true');
    } else {
      raiz.removeAttribute('data-con-barra');
    }

    // A8o · MODO MESA: durante la misión el tablero llena la pantalla y todo lo demás va en la ventanita de juego
    const mesaActiva = sit.fase === 'heroes' || sit.fase === 'zargon';
    if (mesaActiva) {
      raiz.setAttribute('data-mesa', 'true');
    } else {
      raiz.removeAttribute('data-mesa');
      pestanaVentana = 'turno';
    }

    const fragmentos = [];
    let accionesDiferidas = null;

    // 1. Cabecera (data-zona="cabecera")
    const cabecera = doc.createElement('header');
    cabecera.setAttribute('data-zona', 'cabecera');
    cabecera.className = 'partida-cabecera';

    const h1Titulo = doc.createElement('h1');
    const paqActual = typeof controlador?.paquete === 'function' ? controlador.paquete() : null;
    h1Titulo.textContent = tituloDeMision({ paquete: sit.mision || paqActual, id: paqActual?.id || sit.mision?.id, titulos: opciones?.titulos });
    cabecera.append(h1Titulo);

    const divMeta = doc.createElement('div');
    divMeta.className = 'cabecera-meta';

    // Ronda
    const spanRonda = doc.createElement('span');
    spanRonda.setAttribute('data-valor', 'ronda');
    spanRonda.textContent = t('ronda', { n: sit.ronda ?? 1 }, `Ronda ${sit.ronda ?? 1}`);
    divMeta.append(spanRonda);

    // Fase
    const spanFase = doc.createElement('span');
    spanFase.setAttribute('data-valor', 'fase');
    spanFase.textContent = t(`fase_${sit.fase}`, {}, sit.fase ?? '');
    divMeta.append(spanFase);

    // Turno: «Turno de {nombre}» con el actor activo cuando es un héroe; «Turno de Zargon» en fase zargon
    const spanTurno = doc.createElement('span');
    spanTurno.setAttribute('data-valor', 'turno');
    let textoTurno = '';
    if (sit.fase === 'zargon') {
      textoTurno = t('turno_de', { nombre: 'Zargon' }, 'Turno de Zargon');
    } else if (sit.fase === 'preparacion' || sit.fase === 'terminada') {
      textoTurno = '';
    } else {
      const actId = sit.turno?.actor ?? sit.actor;
      const nomAct = resolverNombreActor(actId, controlador);
      textoTurno = t('turno_de', { nombre: nomAct || actId }, `Turno de ${nomAct || actId}`);
    }
    spanTurno.textContent = textoTurno;
    spanTurno.hidden = textoTurno === '';
    divMeta.append(spanTurno);

    if (sit.practica) {
      const pastilla = doc.createElement('span');
      pastilla.setAttribute('data-zona', 'pastilla-practica');
      pastilla.className = 'pastilla-practica';
      pastilla.textContent = 'Práctica';
      divMeta.append(pastilla);
    }

    // A8v: resumen del objetivo en la cabecera; no aparece antes de empezar ni después de terminar.
    if (sit.fase !== 'preparacion' && sit.fase !== 'terminada' && sit.fase !== 'fin') {
      const estadoObj = typeof controlador?.estadoObjetivo === 'function' ? controlador.estadoObjetivo() : null;
      const principal = estadoObj?.principal;
      if (principal) {
        const btnObjetivo = doc.createElement('button');
        btnObjetivo.setAttribute('type', 'button');
        btnObjetivo.setAttribute('data-zona', 'objetivo-estado');
        btnObjetivo.setAttribute('data-cumplido', String(principal.cumplido));
        btnObjetivo.className = 'pastilla-objetivo-estado';
        const textoObj = doc.createElement('span');
        textoObj.className = 'pastilla-objetivo-texto';
        textoObj.textContent = estadoObj.faltaSalir
          ? segunTablero('Objetivo cumplido · salid por la escalera')
          : principal.resumen;
        btnObjetivo.append(textoObj);
        const prog = principal.progreso;
        if (Number.isFinite(prog?.hecho) && Number.isFinite(prog?.total) && prog.total > 0) {
          const barra = doc.createElement('span');
          barra.className = 'pastilla-objetivo-barra';
          barra.setAttribute('aria-hidden', 'true');
          const relleno = doc.createElement('span');
          relleno.setAttribute('style', `width: ${Math.max(0, Math.min(100, (prog.hecho / prog.total) * 100))}%`);
          barra.append(relleno);
          btnObjetivo.append(barra);
        }
        btnObjetivo.addEventListener('click', () => {
          pestanaVentana = 'objetivo';
          render();
        });
        divMeta.append(btnObjetivo);
      }
    }

    // Indicador guardado
    const spanGuardado = doc.createElement('span');
    spanGuardado.setAttribute('data-valor', 'guardado');
    const avisosCtrl = typeof controlador?.avisos === 'function' ? controlador.avisos() : [];
    const hayAvisosCtrl = Array.isArray(avisosCtrl) && avisosCtrl.length > 0;
    spanGuardado.textContent = hayAvisosCtrl ? t('no_guardado', {}, 'Cambios no guardados') : 'Guardada';
    divMeta.append(spanGuardado);

    // A3h: Pastilla modo dados
    const btnModoDados = doc.createElement('button');
    btnModoDados.setAttribute('type', 'button');
    btnModoDados.setAttribute('role', 'button');
    btnModoDados.setAttribute('data-zona', 'modo-dados');
    btnModoDados.setAttribute('class', 'pastilla-modo-dados');
    btnModoDados.className = 'pastilla-modo-dados';
    const modoActualDados = sit.modo_dados === 'app' ? 'app' : 'mesa';
    btnModoDados.setAttribute('data-modo', modoActualDados);
    const textoModo = modoActualDados === 'app'
      ? t('dados_la_app', {}, 'Dados: la app')
      : t('dados_en_la_mesa', {}, 'Dados: en la mesa');
    const ahoraDesc = modoActualDados === 'app' ? 'la app' : 'en la mesa';
    btnModoDados.textContent = sit.todo_en_pantalla ? t('modo_solo_pantalla', {}, 'Solo pantalla') : textoModo;
    btnModoDados.setAttribute(
      'aria-label',
      t('cambiar_modo_dados_aria', { ahora: ahoraDesc }, `Cambiar el modo de dados (ahora: ${ahoraDesc})`)
    );
    if (sit.todo_en_pantalla) {
      btnModoDados.disabled = true;
      btnModoDados.setAttribute('disabled', '');
      btnModoDados.setAttribute('aria-label', t('modo_solo_pantalla_aria', {}, 'Se juega solo en la pantalla, sin tablero'));
    }
    btnModoDados.addEventListener('click', () => {
      const siguienteModo = modoActualDados === 'app' ? 'mesa' : 'app';
      ejecutarAccion(async () => {
        await controlador.ajustarDados(siguienteModo);
      });
    });
    divMeta.append(btnModoDados);

    cabecera.append(divMeta);

    // Botones de acción de cabecera
    const divBtnsCab = doc.createElement('div');
    divBtnsCab.className = 'cabecera-botones';

    const txtDeshacer = t('deshacer');
    const btnDeshacer = doc.createElement('button');
    btnDeshacer.setAttribute('data-accion', 'deshacer');
    btnDeshacer.setAttribute('aria-label', txtDeshacer);
    btnDeshacer.setAttribute('title', txtDeshacer);
    btnDeshacer.textContent = txtDeshacer;
    btnDeshacer.disabled = !sit.puede_deshacer;
    if (!sit.puede_deshacer) btnDeshacer.setAttribute('disabled', '');
    btnDeshacer.addEventListener('click', () => {
      ejecutarAccion(() => controlador.deshacer());
    });
    divBtnsCab.append(btnDeshacer);

    const txtRehacer = t('rehacer');
    const btnRehacer = doc.createElement('button');
    btnRehacer.setAttribute('data-accion', 'rehacer');
    btnRehacer.setAttribute('aria-label', txtRehacer);
    btnRehacer.setAttribute('title', txtRehacer);
    btnRehacer.textContent = txtRehacer;
    btnRehacer.disabled = !sit.puede_rehacer;
    if (!sit.puede_rehacer) btnRehacer.setAttribute('disabled', '');
    btnRehacer.addEventListener('click', () => {
      ejecutarAccion(() => controlador.rehacer());
    });
    divBtnsCab.append(btnRehacer);

    const btnGuardarSalir = doc.createElement('button');
    btnGuardarSalir.setAttribute('data-accion', 'guardar-salir');
    btnGuardarSalir.textContent = 'Guardar / Salir';
    btnGuardarSalir.addEventListener('click', () => abrirDialogoGuardar('salir'));
    divBtnsCab.append(btnGuardarSalir);
    cabecera.append(divBtnsCab);
    fragmentos.push(cabecera);

    if (avisoRetorno) {
      const retorno = doc.createElement('div');
      retorno.setAttribute('data-zona', 'aviso-retorno');
      retorno.setAttribute('role', 'status');
      retorno.className = 'aviso-retorno';
      const textoRetorno = doc.createElement('span');
      textoRetorno.textContent = avisoRetorno;
      const cerrarRetorno = doc.createElement('button');
      cerrarRetorno.setAttribute('data-accion', 'cerrar-retorno');
      cerrarRetorno.textContent = t('entendido', {}, 'Entendido');
      cerrarRetorno.addEventListener('click', () => { avisoRetorno = null; render(); });
      retorno.append(textoRetorno, cerrarRetorno);
      fragmentos.push(retorno);
    }

    // 2. Avisos (data-zona="avisos", siempre presente en el DOM)
    const elAviso = doc.createElement('div');
    elAviso.setAttribute('data-zona', 'avisos');
    elAviso.setAttribute('role', 'status');
    elAviso.setAttribute('aria-live', 'polite');
    elAviso.className = 'partida-avisos';

    const avisoAMostrar = avisoLocal || (hayAvisosCtrl ? { tipo: 'info', texto: avisosCtrl[avisosCtrl.length - 1] } : null);
    sincronizarAutocierreAviso(avisoAMostrar);
    if (avisoAMostrar) {
      elAviso.hidden = false;
      elAviso.removeAttribute('hidden');
      elAviso.setAttribute('data-tipo', avisoAMostrar.tipo || 'info');
      if ((avisoAMostrar.tipo || 'info') === 'info') {
        elAviso.setAttribute('data-autocierre', String(Number.isFinite(avisoAMostrar.duracion) ? avisoAMostrar.duracion : DURACION_AVISO_INFO_MS));
      }
      elAviso.className = `zona-aviso aviso-${avisoAMostrar.tipo || 'info'}`;

      const spanTxt = doc.createElement('span');
      spanTxt.textContent = avisoAMostrar.texto || '';
      elAviso.append(spanTxt);

      const btnCerrar = doc.createElement('button');
      btnCerrar.setAttribute('data-accion', 'cerrar-aviso');
      btnCerrar.setAttribute('aria-label', 'Cerrar aviso');
      btnCerrar.textContent = '✕';
      btnCerrar.addEventListener('click', () => {
        avisoLocal = null;
        if (typeof controlador?.limpiarAvisos === 'function') {
          controlador.limpiarAvisos();
        }
        render();
      });
      elAviso.append(btnCerrar);
    } else {
      elAviso.hidden = true;
      elAviso.setAttribute('hidden', '');
    }
    fragmentos.push(elAviso);

    // Franja de último suceso (data-zona="franja-ultimo", H34)
    const regEventosOrig = typeof controlador?.registro === 'function' ? (controlador.registroVisto?.() ?? controlador.registro()) : [];
    const regEventos = (regEventosOrig ?? []).map((entrada) => {
      if (!entrada?.eventos) return entrada;
      const eventosLimpios = entrada.eventos.map((ev) => {
        if (!ev || typeof ev !== 'object') return ev;
        let evClon = null;
        if (ev.tipo === 'mision_terminada' && ev.motivo === 'aliado_muerto' && !ev.nombre) {
          const aliados = typeof controlador?.aliadosDeMesa === 'function' ? controlador.aliadosDeMesa() : [];
          const nomAliado = aliados[0]?.nombre || 'El aliado';
          evClon = { ...ev, nombre: nomAliado };
        }
        if (typeof ev.que === 'string' && ev.que.includes('_')) {
          evClon = { ...ev, que: ev.que.replace(/_/g, ' ') };
        }
        if (typeof ev.declaracion === 'string' && ev.declaracion.includes('_')) {
          evClon = { ...(evClon ?? ev), declaracion: ev.declaracion.replace(/_/g, ' ') };
        }
        return evClon ?? ev;
      });
      return { ...entrada, eventos: eventosLimpios };
    });

    const franjaUltimo = dibujarFranjaUltimo(doc, {
      registro: regEventos,
      resolverNombre: (ref) => resolverNombreActor(ref, controlador),
      onAbrir: () => {
        registroPlegado = false;
        if (mesaActiva) {
          // A8o: el registro se abre en su pestaña, sin sacar al jugador del tablero
          pestanaVentana = 'registro';
          render();
          return;
        }
        render();
        const nodoReg = buscarZona(raiz, 'registro');
        if (typeof nodoReg?.scrollIntoView === 'function') {
          nodoReg.scrollIntoView();
        }
      },
    });
    fragmentos.push(franjaUltimo);

    // 3. Zona de acción (solo UNA de estas a la vez según situacion())
    // 27/12/2026: con una escena delante, los dados esperan: taparían la historia y su «Continuar» (y no se aceptan hasta pasarla).
    const escenaDelante = typeof controlador?.escena === 'function' && Boolean(controlador.escena());
    if (sit.pendiente?.tipo === 'tirada' && escenaDelante) {
      // nada: salen al pasar la escena
    } else if (sit.pendiente?.tipo === 'tirada') {
      const nomActorTirada = resolverNombreActor(sit.pendiente.actor, controlador);
      const zonaDados = dibujarZonaDados(doc, {
        sit,
        tiradaRecordada,
        nombreActor: nomActorTirada,
        onSeleccionarDado: (idx, valor) => {
          tiradaRecordada[idx] = valor;
          render();
        },
        onAportarTirada: (resultados) => {
          ejecutarAccion(async () => {
            tiradaRecordada = [];
            await controlador.tirada(resultados);
          });
        },
        onQueTireLaApp: () => {
          ejecutarAccion(async () => {
            tiradaRecordada = [];
            await controlador.ajustarDados('app');
          });
        },
      });
      fragmentos.push(zonaDados);
    } else if (sit.pendiente?.tipo === 'eleccion') {
      const zonaElec = dibujarZonaEleccion(doc, {
        sit,
        nombreActor: resolverNombreActor(sit.pendiente.actor, controlador),
        onElegir: (opcionId) => {
          ejecutarAccion(async () => {
            await controlador.eleccion(opcionId);
          });
  
        },
      });
      fragmentos.push(zonaElec);
    } else if (sit.fase === 'terminada' || sit.fin != null) {
      // Fin de misión
      const fin = sit.fin ?? {};
      const resFin = fin.resultado ?? 'victoria';

      const zonaFin = doc.createElement('div');
      zonaFin.setAttribute('data-zona', 'fin');
      zonaFin.setAttribute('data-resultado', resFin);
      zonaFin.className = `zona-fin fin-${resFin}`;

      const h2Fin = doc.createElement('h2');
      h2Fin.textContent = t(`fin_${resFin}`, {}, `Misión terminada (${resFin})`);
      zonaFin.append(h2Fin);

      // Héroes vivos y muertos
      const nombresVivos = (fin.heroes_vivos ?? []).map((id) => resolverNombreActor(id, controlador)).join(', ');
      const nombresMuertos = (fin.heroes_muertos ?? []).map((id) => resolverNombreActor(id, controlador)).join(', ');

      const pVivos = doc.createElement('p');
      pVivos.textContent = `Héroes con vida: ${nombresVivos || 'ninguno'}`;
      zonaFin.append(pVivos);

      const pMuertos = doc.createElement('p');
      pMuertos.textContent = `Héroes caídos: ${nombresMuertos || 'ninguno'}`;
      zonaFin.append(pMuertos);

      const textoMisionFin = paqActual?.texto ?? (typeof controlador?.texto === 'function' ? controlador.texto() : null);
      const bloquesFin = dibujarBloquesTextos(textoMisionFin, { fase: 'fin', doc });
      if (bloquesFin) {
        zonaFin.append(bloquesFin);
      }

      const dibujarRepartoSalida = () => {
        const bloque = doc.createElement('div');
        bloque.className = 'fin-reparto';
        const h3 = doc.createElement('h3');
        h3.textContent = 'Recompensas';
        bloque.append(h3);
        const ul = doc.createElement('ul');
        for (const id of fin.cobran ?? []) {
          const li = doc.createElement('li');
          li.textContent = `${resolverNombreActor(id, controlador)}: cobra su parte`;
          ul.append(li);
        }
        for (const id of fin.sin_recompensa ?? []) {
          const li = doc.createElement('li');
          li.textContent = `${resolverNombreActor(id, controlador)}: sin recompensa`;
          ul.append(li);
        }
        bloque.append(ul);
        zonaFin.append(bloque);
      };

      if (!fin.cerrada) {
        const pregunta = doc.createElement('p');
        const ultimo = fin.motivo === 'todos_salieron'
          || ((fin.heroes_salidos?.length ?? 0) > 0 && (fin.heroes_vivos ?? []).filter((id) => !(fin.heroes_salidos ?? []).includes(id)).length === 0);
        pregunta.textContent = `${ultimo ? 'Ha salido el último héroe de la partida. ' : ''}¿Terminar la misión?`;
        zonaFin.append(pregunta);
        // T8: si todos han salido sin cumplir el principal, avisar de que no hay recompensas de la partida.
        const principalCumplido = (fin.objetivos ?? []).some((o) => o?.rol === 'principal' && o.cumplido === true);
        const avisoSinPrincipal = ultimo ? textoAvisoFinSinPrincipal(principalCumplido) : '';
        if (avisoSinPrincipal) {
          const pAviso = doc.createElement('p');
          pAviso.setAttribute('data-zona', 'aviso-fin-sin-principal');
          pAviso.className = 'aviso-fin-sin-principal';
          pAviso.textContent = avisoSinPrincipal;
          zonaFin.append(pAviso);
        }
        const h3Objetivos = doc.createElement('h3');
        h3Objetivos.textContent = 'Objetivos';
        zonaFin.append(h3Objetivos);
        const ulObjetivos = doc.createElement('ul');
        for (const obj of fin.objetivos ?? []) {
          const li = doc.createElement('li');
          li.textContent = `${obj.cumplido ? '✔' : '✘'} Objetivo ${obj.rol}: ${obj.cumplido ? 'cumplido' : 'sin cumplir'}${obj.descripcion ? ` · ${obj.descripcion}` : ''}`;
          ulObjetivos.append(li);
        }
        zonaFin.append(ulObjetivos);
        dibujarRepartoSalida();

        const esPractica = Boolean(sit.practica || fin.practica);
        if (!esPractica) {
          const zonaHallazgos = doc.createElement('div');
          zonaHallazgos.setAttribute('data-zona', 'hallazgos');
          zonaHallazgos.className = 'fin-hallazgos';

          const h3Hallazgos = doc.createElement('h3');
          h3Hallazgos.textContent = t('hallazgos_titulo', {}, 'Hallazgos de la misión');
          zonaHallazgos.append(h3Hallazgos);

          const listaHallazgos = Array.isArray(fin.hallazgos) ? fin.hallazgos : [];
          const hayAlgo = listaHallazgos.some((h) => (h.oro ?? 0) > 0 || (Array.isArray(h.objetos) && h.objetos.length > 0));

          if (!hayAlgo) {
            const pVacio = doc.createElement('p');
            pVacio.textContent = t('hallazgos_vacio', {}, 'Nadie ha encontrado nada.');
            zonaHallazgos.append(pVacio);
          } else {
            const ulHallazgos = doc.createElement('ul');
            ulHallazgos.className = 'lista-hallazgos';
            for (const h of listaHallazgos) {
              const li = doc.createElement('li');
              li.setAttribute('data-hallazgo', h.heroe);
              const nom = resolverNombreActor(h.heroe, controlador);

              if (h.perdido || h.estado === 'muerto') {
                li.textContent = `${nom} (cayó): lo que llevaba se pierde`;
              } else {
                const tieneOro = (h.oro ?? 0) > 0;
                const objs = Array.isArray(h.objetos) ? h.objetos : [];
                const tieneObjs = objs.length > 0;

                if (!tieneOro && !tieneObjs) {
                  li.textContent = `${nom}: no ha encontrado nada`;
                } else {
                  let txt = `${nom}: ${h.oro ?? 0} de oro`;
                  if (tieneObjs) {
                    const nomsObjs = objs.map((ref) => resolverNombreActor(ref, controlador) || ref).join(', ');
                    txt += ` · objetos: ${nomsObjs}`;
                  }
                  li.textContent = txt;
                }
              }
              ulHallazgos.append(li);
            }
            zonaHallazgos.append(ulHallazgos);
          }
          zonaFin.append(zonaHallazgos);

          if (fin.hay_oro_que_repartir) {
            const zonaPregunta = doc.createElement('div');
            zonaPregunta.setAttribute('data-zona', 'pregunta-reparto-oro');
            zonaPregunta.className = 'fin-pregunta-reparto';

            const pPregunta = doc.createElement('p');
            pPregunta.className = 'texto-pregunta-reparto';
            pPregunta.textContent = t('pregunta_reparto_oro', {}, '¿El oro encontrado se reparte a partes iguales entre los supervivientes o cada uno se queda con el suyo?');
            zonaPregunta.append(pPregunta);

            const divBotones = doc.createElement('div');
            divBotones.className = 'botones-reparto-oro';

            const btnEquitativo = doc.createElement('button');
            btnEquitativo.setAttribute('data-accion', 'reparto-oro');
            btnEquitativo.setAttribute('data-valor', 'equitativo');
            btnEquitativo.textContent = t('reparto_oro_equitativo', {}, 'A partes iguales');

            const btnCadaUno = doc.createElement('button');
            btnCadaUno.setAttribute('data-accion', 'reparto-oro');
            btnCadaUno.setAttribute('data-valor', 'cada_uno');
            btnCadaUno.textContent = t('reparto_oro_cada_uno', {}, 'Cada uno el suyo');

            const modoActual = repartoOroElegido === 'equitativo' ? 'equitativo' : 'cada_uno';

            if (modoActual === 'equitativo') {
              btnEquitativo.setAttribute('aria-pressed', 'true');
              btnEquitativo.classList.add('activo');
              btnCadaUno.setAttribute('aria-pressed', 'false');
              btnCadaUno.classList.remove('activo');
            } else {
              btnCadaUno.setAttribute('aria-pressed', 'true');
              btnCadaUno.classList.add('activo');
              btnEquitativo.setAttribute('aria-pressed', 'false');
              btnEquitativo.classList.remove('activo');
            }

            btnEquitativo.addEventListener('click', () => {
              if (repartoOroElegido !== 'equitativo') {
                repartoOroElegido = 'equitativo';
                render();
              }
            });

            btnCadaUno.addEventListener('click', () => {
              if (repartoOroElegido !== 'cada_uno') {
                repartoOroElegido = 'cada_uno';
                render();
              }
            });

            divBotones.append(btnEquitativo);
            divBotones.append(btnCadaUno);
            zonaPregunta.append(divBotones);

            const previsto = typeof controlador?.repartoOroPrevisto === 'function'
              ? controlador.repartoOroPrevisto(modoActual)
              : { modo: modoActual, por_heroe: {} };

            const divPrevisto = doc.createElement('div');
            divPrevisto.className = 'vista-previa-reparto';
            for (const heroeId of fin.supervivientes ?? []) {
              const pPrev = doc.createElement('p');
              pPrev.setAttribute('data-previsto', heroeId);
              pPrev.className = 'linea-previsto';
              const nomHeroe = resolverNombreActor(heroeId, controlador);
              const oroRecibido = previsto?.por_heroe?.[heroeId]?.oro_recibido ?? 0;
              pPrev.textContent = `${nomHeroe} recibe ${oroRecibido} de oro`;
              divPrevisto.append(pPrev);
            }
            zonaPregunta.append(divPrevisto);

            zonaFin.append(zonaPregunta);
          }
        }

        const btnCerrarMision = doc.createElement('button');
        btnCerrarMision.setAttribute('data-accion', 'cerrar-mision');
        btnCerrarMision.textContent = 'Terminar la misión';
        btnCerrarMision.addEventListener('click', () => {
          ejecutarAccion(async () => {
            const reparto_oro = fin.hay_oro_que_repartir ? (repartoOroElegido ?? 'cada_uno') : 'cada_uno';
            await controlador.cerrarMision({ reparto_oro });
          });
        });

        zonaFin.append(btnCerrarMision);
        const btnVolver = doc.createElement('button');
        btnVolver.setAttribute('data-accion', 'volver-atras-fin');
        btnVolver.textContent = 'Volver atrás';
        btnVolver.addEventListener('click', () => ejecutarAccion(() => controlador.deshacer()));
        zonaFin.append(btnVolver);
      } else {
        dibujarRepartoSalida();
        const esPractica = Boolean(sit.practica || fin.practica);
        if (esPractica) {
          const zonaRec = doc.createElement('div');
          zonaRec.setAttribute('data-zona', 'recompensa');
          zonaRec.setAttribute('data-practica', 'si');
          zonaRec.className = 'zona-recompensa';
          const pPractica = doc.createElement('p');
          pPractica.textContent = 'Partida de práctica: no se guarda nada de lo que han ganado los héroes.';
          zonaRec.append(pPractica);
          zonaFin.append(zonaRec);
        } else {
          // Zona de recompensa sugerida
          const zonaRec = doc.createElement('div');
          zonaRec.setAttribute('data-zona', 'recompensa');
          zonaRec.className = 'zona-recompensa';

          const h3Rec = doc.createElement('h3');
          h3Rec.textContent = t('recompensa_sugerida');
          zonaRec.append(h3Rec);

          if ((fin.oro_hallado_total ?? 0) > 0) {
            const modo = fin.reparto_oro ?? fin.recompensa?.general?.reparto_oro ?? 'cada_uno';
            const pRep = doc.createElement('p');
            pRep.setAttribute('data-zona', 'hallazgos-repartidos');
            pRep.className = 'hallazgos-repartidos';
            pRep.textContent = modo === 'equitativo'
              ? t('hallazgos_repartidos_equitativo', {}, 'El oro encontrado se ha repartido a partes iguales entre los supervivientes.')
              : t('hallazgos_repartidos_cada_uno', {}, 'Cada uno se queda con el oro que ha encontrado.');
            zonaRec.append(pRep);
          }

          if (fin.recompensa?.general) {
            const rg = fin.recompensa.general;
            const pGeneral = doc.createElement('p');
            // A1b (14/12/2026): la paga «a repartir» del libro se divide entre los que cobran.
            const nCobran = Array.isArray(rg.heroes) ? rg.heroes.length : 0;
            const oroG = !rg.oro ? ''
              : (rg.reparto === 'equitativo' && nCobran > 1
                ? `Oro: ${rg.oro} a repartir entre ${nCobran} (${Math.floor(rg.oro / nCobran)} cada uno)`
                : `Oro: ${rg.oro}`);
            const objetosG = Array.isArray(rg.objetos) ? [...new Set(rg.objetos)] : [];
            const unoPorHeroe = objetosG.length < (rg.objetos?.length ?? 0); // el mismo repetido: Telor 12, un Anillo de Fortaleza para cada uno
            const objG = objetosG.length > 0 ? `${typeof controlador?.campana === 'function' && controlador.campana() ? (unoPorHeroe ? 'Un objeto para cada héroe (se reparten al anotar en el libro)' : 'Objetos para un héroe (lo elegís al anotar en el libro)') : 'Objetos'}: ${objetosG.map((ref) => resolverNombreActor(ref, controlador) || ref).join(', ')}` : '';
            const notasG = rg.notas ? `Notas: ${rg.notas}` : '';
            pGeneral.textContent = [oroG, objG, notasG].filter(Boolean).join(' · ');
            if (pGeneral.textContent) zonaRec.append(pGeneral);
          }

          if (fin.recompensa?.por_personaje) {
            const ulPjs = doc.createElement('ul');
            for (const [pjId, rec] of Object.entries(fin.recompensa.por_personaje)) {
              const liPj = doc.createElement('li');
              const nomPj = resolverNombreActor(pjId, controlador);
              let texto = `${nomPj || pjId}: ${rec?.oro ?? 0} oro`;
              if (Array.isArray(rec?.objetos) && rec.objetos.length > 0) {
                const nombresObjs = rec.objetos.map((ref) => resolverNombreActor(ref, controlador) || ref).join(', ');
                texto += ` · objetos: ${nombresObjs}`;
              }
              if (rec?.desglose && (rec.desglose.oro_hallado ?? 0) > 0) {
                texto += ` (recompensa ${rec.desglose.oro_final ?? 0} + hallado ${rec.desglose.oro_hallado})`;
              }
              liPj.textContent = texto;
              ulPjs.append(liPj);
            }
            zonaRec.append(ulPjs);
          }

          const datosCampanaPartida = typeof controlador?.campana === 'function' ? controlador.campana() : null;

          // 28/11/2026: si la misión no da nada, decirlo claro en vez de una lista de «0 oro».
          const totalRecompensa = Object.values(fin.recompensa?.por_personaje ?? {})
            .reduce((s, rec) => s + (Number(rec?.oro) || 0) + (Array.isArray(rec?.objetos) ? rec.objetos.length : 0), 0)
            + (Number(fin.recompensa?.general?.oro) || 0)
            + (Array.isArray(fin.recompensa?.general?.objetos) ? fin.recompensa.general.objetos.length : 0)
            + (Number(fin.oro_hallado_total) || 0);
          if (totalRecompensa === 0) {
            const pSinRec = doc.createElement('p');
            pSinRec.setAttribute('data-zona', 'sin-recompensa');
            pSinRec.className = 'sin-recompensa';
            pSinRec.textContent = 'Esta misión no da oro ni objetos al terminarla (así viene en el libro), y no habéis encontrado oro en los cofres. Solo se gana lo que se encuentra buscando tesoros.';
            zonaRec.append(pSinRec);
          }

          // En campaña la app SÍ lo anota en el libro: el aviso «debes anotarla tú» solo vale fuera de campaña.
          if (!datosCampanaPartida) {
            const pNoAuto = doc.createElement('p');
            pNoAuto.className = 'aviso-no-automatica';
            pNoAuto.textContent = t('recompensa_no_automatica');
            zonaRec.append(pNoAuto);
          }

          if (datosCampanaPartida) {
            const pAvisoCampana = doc.createElement('p');
            pAvisoCampana.className = 'fin-campana-aviso';
            pAvisoCampana.setAttribute('data-campana-zona', 'fin-aviso');
            pAvisoCampana.textContent = 'Se anotará en el libro de la campaña.';
            zonaRec.append(pAvisoCampana);

            const btnVolverLibro = doc.createElement('button');
            btnVolverLibro.className = 'btn btn-principal';
            btnVolverLibro.setAttribute('data-accion', 'volver-al-libro');
            btnVolverLibro.textContent = 'Volver al libro de la campaña';
            btnVolverLibro.addEventListener('click', () => {
              try { controlador.avisarCampana?.(); } catch (_) {}
              // La misión ya está anotada en el libro: se suelta la partida terminada para que
              // «Jugar misión N» abra la siguiente y no vuelva a esta pantalla (bucle 28/11/2026).
              try { controlador.cerrarPartida?.(); } catch (_) {}
              rutaPartidaFijada = false;
              const libroId = datosCampanaPartida.libro;
              const navegarFn = opciones?.navegar ?? ctx?.navegar;
              if (typeof navegarFn === 'function') {
                navegarFn('campanas', { sub: `libro/${libroId}` });
              }
            });
            zonaRec.append(btnVolverLibro);
          } else if (typeof opciones?.navegar === 'function') {
            const btnIrPjs = doc.createElement('button');
            btnIrPjs.setAttribute('data-accion', 'ir-a-personajes');
            btnIrPjs.textContent = t('ir_a_personajes');
            btnIrPjs.addEventListener('click', () => {
              opciones.navegar('personajes');
            });

            zonaRec.append(btnIrPjs);
          }

          zonaFin.append(zonaRec);
        }
      }

      fragmentos.push(zonaFin);
    } else if (sit.fase === 'zargon') {
      const zonaZargon = doc.createElement('div');
      zonaZargon.setAttribute('data-zona', 'zargon');
      zonaZargon.className = 'zona-zargon';

      const tituloZargon = doc.createElement('h2');
      tituloZargon.setAttribute('data-zargon', 'titulo');
      tituloZargon.textContent = t('zargon_titulo', {}, 'Turno de Zargon');
      zonaZargon.append(tituloZargon);

      // A8p (22/11/2026): UN solo botón. Con monstruos: se mueven y atacan uno tras otro, cada acción con su «Continuar» (hay un tablero y
      // figuras de verdad que mover), y al acabar empieza el siguiente turno. Sin monstruos a la vista: un aviso y un clic al siguiente turno.
      const sinMonstruos = sit.zargon?.resumen?.tipo === 'terminar_turno';
      const pProp = doc.createElement('p');
      pProp.setAttribute('data-zargon', 'aviso');
      pProp.textContent = sinMonstruos
        ? t('zargon_sin_monstruos_a_la_vista', {}, 'No hay ningún monstruo a la vista: Zargon no hace nada este turno.')
        : t('zargon_ayuda_un_clic', {}, 'Los monstruos se mueven y atacan uno detrás de otro. Tras cada acción pulsa «Continuar».');
      zonaZargon.append(pProp);

      const btnTurnoZ = doc.createElement('button');
      btnTurnoZ.setAttribute('data-accion', 'turno-zargon');
      btnTurnoZ.setAttribute('data-sin-monstruos', sinMonstruos ? 'true' : 'false');
      btnTurnoZ.textContent = sinMonstruos
        ? t('zargon_siguiente_turno', {}, 'Siguiente turno')
        : t('zargon_empezar_turno', {}, 'Empezar el turno de Zargon');
      btnTurnoZ.addEventListener('click', () => {
        ejecutarAccion(async () => {
          await controlador.turnoDeZargon();
        });
      });
      zonaZargon.append(btnTurnoZ);

      fragmentos.push(zonaZargon);
    } else if (sit.fase === 'preparacion') {
      const zonaPrep = doc.createElement('div');
      zonaPrep.setAttribute('data-zona', 'preparacion');
      zonaPrep.className = 'zona-preparacion';

      const h2Prep = doc.createElement('h2');
      h2Prep.textContent = t('fase_preparacion');
      zonaPrep.append(h2Prep);

      // A8o: lo primero que se ve al preparar es QUÉ hay que conseguir
      const aliadosPrep = typeof controlador?.aliadosDeMesa === 'function' ? controlador.aliadosDeMesa() : [];
      zonaPrep.append(dibujarObjetivo(doc, modeloObjetivo(paqActual, null, { aliados: aliadosPrep, controlador }), { controlador }));

      const pExplica = doc.createElement('p');
      pExplica.setAttribute('data-zona', 'explica-preparacion');
      pExplica.className = 'explica-preparacion';
      pExplica.textContent = controlador?.todoEnPantalla?.()
        ? t('explica_preparacion_pantalla', {}, 'Con los héroes listos, pulsa «Iniciar misión»: entran por la escalera y empieza el primer turno.')
        : t('explica_preparacion', {}, 'Cuando tengas el tablero montado en la mesa y los héroes listos, pulsa «Iniciar misión»: los héroes entran por la escalera y empieza el primer turno.');
      zonaPrep.append(pExplica);

      const textoMisionPrep = paqActual?.texto ?? (typeof controlador?.texto === 'function' ? controlador.texto() : null);
      const bloquesPrep = dibujarBloquesTextos(textoMisionPrep, { fase: 'preparacion', doc });
      if (bloquesPrep) {
        zonaPrep.append(bloquesPrep);
      }

      const reparto = typeof controlador?.repartoDeMagia === 'function'
        ? controlador.repartoDeMagia()
        : { completo: true, heroes: [] };

      let modeloMagia = null;
      if (reparto?.heroes?.length > 0) {
        modeloMagia = construirModeloMagia(reparto, seleccionMagia, { controlador });
        const nodoMagia = dibujarPreparacionMagia(doc, modeloMagia, {
          onAlternarGrupo(heroeId, grupoId) {
            if (!seleccionMagia[heroeId]) {
              seleccionMagia[heroeId] = { grupos: [], hechizos: [] };
            }
            if (!Array.isArray(seleccionMagia[heroeId].grupos)) {
              seleccionMagia[heroeId].grupos = [];
            }
            const idx = seleccionMagia[heroeId].grupos.indexOf(grupoId);
            if (idx >= 0) {
              seleccionMagia[heroeId].grupos.splice(idx, 1);
              render();
            } else {
              const hMod = (modeloMagia?.heroes ?? []).find((h) => h.heroe === heroeId);
              const gMod = (hMod?.grupos ?? []).find((g) => g.id === grupoId);
              if (gMod?.estado === 'bloqueado') return;
              seleccionMagia[heroeId].grupos.push(grupoId);
              render();
            }
          },
          onAlternarHechizo(heroeId, hechizoId) {
            if (!seleccionMagia[heroeId]) {
              seleccionMagia[heroeId] = { grupos: [], hechizos: [] };
            }
            if (!Array.isArray(seleccionMagia[heroeId].hechizos)) {
              seleccionMagia[heroeId].hechizos = [];
            }
            const idx = seleccionMagia[heroeId].hechizos.indexOf(hechizoId);
            if (idx >= 0) {
              seleccionMagia[heroeId].hechizos.splice(idx, 1);
              render();
            } else {
              const hMod = (modeloMagia?.heroes ?? []).find((h) => h.heroe === heroeId);
              const sMod = (hMod?.sueltos ?? []).find((s) => s.id === hechizoId);
              if (sMod?.estado === 'bloqueado') return;
              seleccionMagia[heroeId].hechizos.push(hechizoId);
              render();
            }
          },
          onConfirmar(heroeId, marcados) {
            avisoLocal = null;
            ejecutarAccion(async () => {
              delete seleccionMagia[heroeId];
              return controlador.aplicar({
                tipo: 'asignar_hechizos',
                actor: 'jugador',
                heroe: heroeId,
                ...(marcados?.grupos?.length ? { grupos: marcados.grupos } : {}),
                ...(marcados?.hechizos?.length ? { hechizos: marcados.hechizos } : {}),
              });
            });
          },
        });
        zonaPrep.append(nodoMagia);
      }

      // A3h2: Bloque «Orden de la mesa» con miniaturas de cartas
      const ordenHeroes = typeof controlador?.ordenDeMesa === 'function'
        ? controlador.ordenDeMesa()
        : [];
      const aliadosMesa = typeof controlador?.aliadosDeMesa === 'function'
        ? controlador.aliadosDeMesa()
        : [];
      if (ordenHeroes.length > 0) {
        const nodoOrden = dibujarOrdenMesa(doc, ordenHeroes, {
          onMover: (id, indice) => {
            const ids = ordenHeroes.map((h) => h.id);
            const nuevoOrden = reordenar(ids, id, indice);
            const cambiado = controlador.fijarOrdenDeMesa(nuevoOrden);
            if (cambiado) {
              heroeEnfocadoOrden = id;
              render();
            }
          },
        }, {
          ...opciones,
          controlador,
          aliados: aliadosMesa,
          sitiosEscalera: sit.sitiosEscalera,
          cartaHeroe: (h) => obtenerMiniaturaCartaHeroe(h),
          avatarHeroe: envolverAvatarHeroe,
          urlMiniatura: (ref) => {
            if (typeof opciones?.urlMiniatura === 'function') {
              return opciones.urlMiniatura(ref);
            }
            return typeof controlador?.miniatura === 'function' ? controlador.miniatura(ref) : null;
          },
        });
        zonaPrep.append(nodoOrden);
      }

      // Botón «Iniciar misión» visible fuera del <details>
      const btnIniciar = doc.createElement('button');
      btnIniciar.setAttribute('data-accion', 'iniciar_mision');
      btnIniciar.textContent = etiquetaAccion('iniciar_mision');
      if (!reparto.completo) {
        btnIniciar.disabled = true;
        btnIniciar.setAttribute('disabled', '');
      }
      btnIniciar.addEventListener('click', () => {
        if (btnIniciar.disabled) return;
        avisoLocal = null;
        ejecutarAccion(async () => {
          const ordenActual = typeof controlador?.ordenDeMesa === 'function'
            ? controlador.ordenDeMesa().map((h) => h.id)
            : null;
          if (ordenActual && ordenActual.length > 0) {
            controlador.fijarOrdenDeMesa(ordenActual);
          }
          await controlador.aplicar({
            tipo: 'iniciar_mision',
            actor: 'jugador',
            ...(ordenActual?.length ? { orden: ordenActual } : {}),
          });
        });

      });
      zonaPrep.append(btnIniciar);

      if (!reparto.completo) {
        const pBloqueado = doc.createElement('p');
        pBloqueado.setAttribute('data-zona', 'iniciar-bloqueado');
        pBloqueado.setAttribute('role', 'status');
        pBloqueado.className = 'explica-preparacion';
        const nombresFaltan = modeloMagia?.faltan?.join(', ') ?? '';
        pBloqueado.textContent = t(
          'preparacion_faltan_hechizos',
          { nombres: nombresFaltan },
          `Antes de empezar, elige los hechizos de: ${nombresFaltan}.`
        );
        zonaPrep.append(pBloqueado);
      }

      // Guía de preparación en <details> cerrado por defecto
      const detGuia = doc.createElement('details');
      detGuia.className = 'guia-desplegable';

      const sumGuia = doc.createElement('summary');
      sumGuia.textContent = t('guia_preparacion', {}, 'Guía de preparación');
      detGuia.append(sumGuia);

      const pasosGuia = paqActual?.guia_mesa?.pasos ?? [];
      const olGuia = doc.createElement('ol');
      olGuia.setAttribute('data-lista', 'guia');
      olGuia.className = 'guia-pasos';
      for (const paso of pasosGuia) {
        const li = doc.createElement('li');
        li.textContent = paso.texto ?? paso;
        olGuia.append(li);
      }
      detGuia.append(olGuia);

      zonaPrep.append(detGuia);

      fragmentos.push(zonaPrep);
    } else if (sit.fase === 'heroes') {
      const actId = sit.turno?.actor ?? sit.actor;
      if (entrarMoverTrasTirar && !pasoEscena) {
        if (sit.pendiente == null) {
          const accionesInfo = typeof controlador?.acciones === 'function' ? controlador.acciones(actId) : { lista: [] };
          const moverAcc = (accionesInfo?.lista ?? []).find((a) => a.tipo === 'mover');
          const opcionesAlcanzables = (moverAcc?.parametro?.opciones?.length > 0)
            ? moverAcc.parametro.opciones
            : (typeof controlador?.alcanzables === 'function' ? controlador.alcanzables(actId) : []);
          if (moverAcc && moverAcc.habilitada && opcionesAlcanzables.length > 0) {
            modoSeleccion = {
              plantilla: moverAcc,
              parametro: {
                ...(moverAcc.parametro || {}),
                campo: 'ruta',
                tipo: 'casilla',
                opciones: opcionesAlcanzables,
              },
              seleccionMultiple: [],
              origen: 'figura',
              destinoPrevio: null,
            };
            raiz.setAttribute('data-modo', 'seleccion');
            raiz.setAttribute('data-seleccion', 'mover');
            figuraSeleccionadaDetalle = null;
            verCartaDetalle = false;
            entrarMoverTrasTirar = false;
          } else {
            const tirarAcc = (accionesInfo?.lista ?? []).find((a) => a.tipo === 'tirar_movimiento');
            if (!tirarAcc) {
              entrarMoverTrasTirar = false;
            }
          }
        }
      }

      const modeloTurnoActual = typeof controlador?.modeloTurno === 'function' ? controlador.modeloTurno() : null;
      accionesDiferidas = dibujarZonaTurno(doc, {
        modelo: modeloTurnoActual,
        menu: menuTurno,
        categoria: categoriaMenu,
        modoSeleccion,
        modoUso,
        modoDados: sit.modo_dados,
        moverActivo: modoSeleccion?.plantilla?.tipo === 'mover',
        confirmandoAbandonar,
        confirmandoSalir,
        controlador,
        opciones: {
          ...opciones,
          avatarHeroe: envolverAvatarHeroe,
        },
        callbacks: {
          onAjustarDados: (modo) => {
            ejecutarAccion(async () => {
              await controlador.ajustarDados(modo);
            });
          },
          onMover: () => {
            menuTurno = 'cerrado';
            categoriaMenu = null;
            if (!modeloTurnoActual?.mover) return;
            if (modeloTurnoActual.mover.estado === 'tirar') {
              entrarMoverTrasTirar = true;
              ejecutarAccion(() => {
                const acc = modeloTurnoActual.mover.tirar
                  ? structuredClone(modeloTurnoActual.mover.tirar)
                  : { tipo: 'tirar_movimiento', actor: actId };
                delete acc.habilitada;
                delete acc.motivo;
                delete acc.grupo;
                delete acc.parametro;
                delete acc.indice;
                return controlador.aplicar(acc);
              });
              /*
                return controlador.aplicar(acc);
            });
              });
      
            */ } else if (modeloTurnoActual.mover.estado === 'moviendo') {
              alternarModoMover(actId);
            } else {
              avisoLocal = { tipo: 'info', texto: t('sin_movimiento_ahora', {}, 'Sin movimiento ahora') };
              render();
            }
          },
          onAbrirMenu: (m) => {
            menuTurno = m;
            categoriaMenu = null;
            render();
          },
          onCerrarMenu: () => {
            menuTurno = 'cerrado';
            categoriaMenu = null;
            render();
          },
          onCategoria: (clave) => {
            if (clave === 'equipar' && abrirHojaEquipar(actId)) return;
            categoriaMenu = clave;
            render();
          },
          onVolver: () => {
            categoriaMenu = null;
            render();
          },
          onItem: (item) => {
            menuTurno = 'cerrado';
            categoriaMenu = null;
            if (item?.tipo === 'equipar' && abrirHojaEquipar(actId)) return;
            if ((item?.tipo === 'lanzar_hechizo' || item?.tipo === 'activar_habilidad' || item?.tipo === 'lanzar_hechizo_categoria')) {
              modoUso = {
                tipo: item.tipo === 'activar_habilidad' ? 'activar_habilidad' : 'lanzar_hechizo',
                actor: item.actor || sit.turno?.actor || sit.actor,
                uso: null,
                objetivo: null,
              };
              menuTurno = 'cerrado';
              categoriaMenu = null;
              render();
              return;
            }
            if (item.parametro) {
              const plantilla = item.tipo === 'atacar'
                ? plantillaDeAtaque(item, item.actor || sit.turno?.actor || sit.actor) : { ...item };
              modoSeleccion = {
                plantilla,
                parametro: item.parametro,
                seleccionMultiple: [],
                origen: item.tipo === 'mover' ? 'boton' : 'parametro',
                destinoPrevio: null,
              };
              render();
            } else {
              ejecutarAccion(() => {
                const accion = structuredClone(item);
                delete accion.habilitada;
                delete accion.motivo;
                delete accion.grupo;
                delete accion.parametro;
                delete accion.indice;
                return controlador.aplicar(accion);
              });
            }
          },
          /*
                return controlador.aplicar(accion);
            });
              });
      
            }
          },
          */ onTerminar: (item) => {
            menuTurno = 'cerrado';
            categoriaMenu = null;
            ejecutarAccion(() => {
              const accion = item ? structuredClone(item) : { tipo: 'terminar_turno', actor: actId };
              delete accion.habilitada;
              delete accion.motivo;
              delete accion.grupo;
              delete accion.parametro;
              delete accion.indice;
              return controlador.aplicar(accion);
            });
    
          },
          onElegirHeroe: (accion) => {
            menuTurno = 'cerrado';
            categoriaMenu = null;
            ejecutarAccion(() => {
              const acc = structuredClone(accion);
              delete acc.habilitada;
              delete acc.motivo;
              delete acc.grupo;
              delete acc.parametro;
              delete acc.indice;
              return controlador.aplicar(acc);
            });
    
          },
          onAbandonar: () => {
            confirmandoAbandonar = true;
            render();
          },
          onConfirmarAbandonar: () => {
            confirmandoAbandonar = false;
            menuTurno = 'cerrado';
            categoriaMenu = null;
            ejecutarAccion(() => {
              return controlador.abandonar();
            });
    
          },
          onCancelarAbandonar: () => {
            confirmandoAbandonar = false;
            render();
          },
          onSalir: () => {
            confirmandoSalir = true;
            render();
          },
          onConfirmarSalir: () => {
            confirmandoSalir = false;
            menuTurno = 'cerrado';
            categoriaMenu = null;
            ejecutarAccion(() => controlador.salirDeLaPartida());
          },
          onCancelarSalir: () => {
            confirmandoSalir = false;
            render();
          },
          onSeleccionarObjetivo: (objId) => {
            // A8m: copia local; un doble toque ya no encuentra modoSeleccion a null
            const modo = modoSeleccion;
            if (modo?.plantilla?.tipo === 'atacar') {
              modo.plantilla.objetivo = objId;
              render();
            }
          },
          onConfirmarAtaque: (objId) => {
            const modo = modoSeleccion;
            if (!modo || modo.plantilla?.tipo !== 'atacar') return;
            confirmarAtaqueActual(objId);
          },
          onParametro: (valor) => {
            const modo = modoSeleccion;
            if (!modo) return;
            if (modo.plantilla?.tipo === 'atacar') {
              modo.plantilla.objetivo = valor;
              render();
            } else {
              ejecutarAccion(() => {
                const accion = controlador.completar(modo.plantilla, valor);
                modoSeleccion = null;
                if (!accion) return null;
                return controlador.aplicar(accion);
              });
            }
          },
          onToggleParametro: (valor) => {
            const modo = modoSeleccion;
            if (!modo || !Array.isArray(modo.seleccionMultiple)) return;
            if (modo.seleccionMultiple.includes(valor)) {
              modo.seleccionMultiple = modo.seleccionMultiple.filter((x) => x !== valor);
            } else {
              modo.seleccionMultiple.push(valor);
            }
            render();
          },
          onConfirmarParametro: () => {
            const modo = modoSeleccion;
            if (!modo) return;
            if (modo.plantilla?.tipo === 'atacar') {
              const target = modo.plantilla.objetivo;
              if (!target) return;
              ejecutarAccion(() => {
                const accion = controlador.completar(modo.plantilla, target);
                modoSeleccion = null;
                raiz.removeAttribute('data-seleccion');
                raiz.removeAttribute('data-modo');
                if (!accion) return null;
                return controlador.aplicar(accion);
              });
              return;
            }
            if (!Array.isArray(modo.seleccionMultiple) || modo.seleccionMultiple.length === 0) return;
            ejecutarAccion(() => {
              const accion = controlador.completar(modo.plantilla, modo.seleccionMultiple);
              modoSeleccion = null;
              if (!accion) return null;
              return controlador.aplicar(accion);
            });
          },
          onSeleccionarArma: (armaRef) => {
            const modo = modoSeleccion;
            if (modo?.plantilla?.tipo === 'atacar') {
              // «desarmado» (el Monje, «Artes marciales») se dice tal cual: sin decirlo, se atacaría con el arma de la mano
              modo.plantilla.arma = armaRef;
              delete modo.plantilla.modalidad;
              delete modo.plantilla.objetivo;
              if (typeof controlador?.analisisAtaque === 'function') {
                const actId = modo.plantilla.actor || sit.turno?.actor || sit.actor;
                const analisis = controlador.analisisAtaque({
                  actor: actId,
                  arma: armaRef,
                });
                const validos = (analisis?.objetivos ?? []).filter((o) => o.ok).map((o) => o.id);
                if (modo.parametro) {
                  modo.parametro.opciones = validos;
                }
              }
              render();
            }
          },
          onCancelarParametro: () => {
            modoSeleccion = null;
            raiz.removeAttribute('data-seleccion');
            raiz.removeAttribute('data-modo');
            render();
          },
          onUsoElegido: (id) => {
            const modo = modoUso;
            if (!modo) return;
            modoUso = { ...modo, uso: id, objetivo: null };
            render();
          },
          onUsoObjetivo: (id) => {
            const modo = modoUso;
            if (!modo) return;
            modoUso = { ...modo, objetivo: id };
            render();
          },
          onUsoCancelar: () => {
            const modo = modoUso;
            if (!modo) return;
            modoUso = null;
            render();
          },
          onUsoConfirmar: () => {
            confirmarUsoActual();
          },
        },
      });
    }

    // 4. Mapa (data-zona="mapa")
    const mapaModelo = mapaDelPaso ?? (typeof controlador?.mapa === 'function' ? controlador.mapa() : null);
    if (mapaVivo && zargonVivo.esNuevo(pasoEscena)) {
      if (pasoEscena.tipo === 'movimiento') seguirHeroeEn = pasoEscena.hasta;
      else if (pasoEscena.tipo === 'objetivo') seguirHeroeEn = mapaVivo.figuras.find((f) => f.id === pasoEscena.atacante?.id)?.pos ?? null;
    }
    const actorActivo = sit.turno?.actor ?? sit.actor;

    let posActiva = null;
    if (actorActivo && mapaModelo?.figuras) {
      const fAct = mapaModelo.figuras.find((f) => f.id === actorActivo && (f.bando === 'heroe' || f.bando === 'aliado'));
      if (fAct?.pos) posActiva = fAct.pos;
    }
    if (!posActiva && mapaModelo?.figuras) {
      const primerHeroe = mapaModelo.figuras.find((f) => (f.bando === 'heroe' || f.bando === 'aliado') && f.pos);
      if (primerHeroe?.pos) posActiva = primerHeroe.pos;
    }

    // un espejo o una trampilla saca al héroe lejos de la casilla tocada: el mapa va con él, aunque el turno ya sea de otro
    const sitios = (mapaModelo?.figuras ?? []).filter((f) => f.bando === 'heroe').map((f) => ({ id: f.id, pos: f.pos ?? null }));
    const salto = sitios.find((s) => haSaltado(ultimosSitios.find((u) => u.id === s.id), s));
    if (centradoInicialAplicado && salto) seguirHeroeEn = salto.pos;
    ultimosSitios = sitios;

    if (!centradoInicialAplicado && posActiva) {
      vista.celda = 48;
      vista.centrarEn = posActiva;
      centradoInicialAplicado = true;
    }

    function ejecutarMovimiento(pos) {
      const plantilla = modoSeleccion?.plantilla;
      if (!plantilla) return;
      seguirHeroeEn = pos;

      let accion;
      try {
        accion = controlador.completar(plantilla, pos);
      } catch (_) {
        // pulsación doble sobre una vista previa que ya se movió (el repintado tarda): no es un error, solo se avisa
        modoSeleccion = null;
        seguirHeroeEn = null;
        avisoLocal = { tipo: 'info', texto: t('casilla_ya_no_alcanzable', {}, 'Esa casilla ya no está a tu alcance') };
        render();
        return;
      }
      ejecutarAccion(() => controlador.aplicar(accion));
    }

    // A3g: hechizo o habilidad con objetivo: las figuras elegibles se marcan en el mapa y se eligen TOCÁNDOLAS (también en la lista)
    let modoMapaUso = null;
    if (modoUso && !modoSeleccion) {
      try {
        const du = datosHojaUso(controlador, modoUso.actor, modoUso.tipo, { uso: modoUso.uso, objetivo: modoUso.objetivo });
        const ids = (du.objetivos ?? []).map((o) => o.id);
        const tieneBloqueados = (du.bloqueados ?? []).length > 0;
        if (du.formaObjetivo === 'figura' && (ids.length > 0 || tieneBloqueados)) {
          const hostil = (du.analisisElegido?.objetivos ?? []).some((o) => o.bando === 'monstruo');
          modoMapaUso = {
            plantilla: { tipo: 'uso', actor: modoUso.actor, objetivo: modoUso.objetivo ?? null, marcado: hostil ? 'rojo' : 'verde' },
            parametro: { campo: 'objetivo', tipo: 'figura', opciones: ids },
            seleccionMultiple: [],
            uso: {
              trayectos: du.trayectos ?? {},
              bloqueados: du.bloqueados ?? [],
              inutiles: (du.objetivos ?? []).filter((o) => o?.util === false).map((o) => o.id),
            },
          };
        } else if (du.formaObjetivo === 'casilla') {
          modoMapaUso = {
            plantilla: { tipo: 'uso', actor: modoUso.actor, objetivo: modoUso.objetivo ?? null, marcado: 'verde' },
            parametro: { campo: 'casilla', tipo: 'casilla', opciones: (du.analisisElegido?.objetivos ?? []).map((o) => o.id) },
            seleccionMultiple: [],
          };
        }
      } catch (_) { /* sin marcas en el mapa: la lista de la hoja sigue valiendo */ }
    }
    const modoMapa = pasoEscena?.tipo === 'movimiento' && !mapaVivo
      ? {
          plantilla: { tipo: 'mover' },
          parametro: { opciones: [{ pos: pasoEscena.hasta, ruta: pasoEscena.ruta ?? [], coste: pasoEscena.gastadas ?? 0 }] },
          destinoPrevio: pasoEscena.hasta,
          seleccionMultiple: [],
        }
      : (modoSeleccion ?? modoMapaUso);
    const zonaMapa = dibujarZonaMapa(doc, {
      mapa: mapaModelo,
      suelos: controlador?.suelos?.() ?? null,
      losetas: new Map([...(controlador?.losetas?.() ?? [])].map(([pos, l]) => [pos, { ...l, url: opciones.urlGrafico?.(l.clave) ?? null }])),
      sit,
      vista,
      posActiva,
      reveladasPrevias,
      modoSeleccion: modoMapa,
      figuraSeleccionadaDetalle,
      verCartaDetalle,
      opciones,
      controlador,
      // A8o: en modo mesa el botón ⛶ del mapa pone TODA la pantalla (ventanita incluida) a pantalla completa del navegador
      alternarPantallaNavegador: mesaActiva ? alternarPantallaNavegador : null,
      enPantallaNavegador: mesaActiva ? enPantallaCompleta() : false,
      seguirEn: seguirHeroeEn,
      avisoMover,
      onLimpiarAvisoMover: limpiarAvisoMover,
      onSeguido: () => {
        seguirHeroeEn = null;
      },
      onVista: ({ celda, scrollLeft, scrollTop, leyenda }) => {
        vista.celda = celda;
        vista.scrollLeft = scrollLeft;
        vista.scrollTop = scrollTop;
        if (leyenda !== undefined) vista.leyenda = leyenda;
      },
      onCentrado: () => {
        vista.centrarEn = null;
      },
      onCeldaClick: (pos, tipo) => {
        if (tipo === 'mover' && modoSeleccion) {
          limpiarAvisoMover();
          const opcion = (modoSeleccion.parametro?.opciones ?? []).find((o) => o && o.pos === pos);
          if (!opcion) return;
          const coste = opcion.coste ?? 1;
          if (coste === 1) {
            ejecutarMovimiento(pos);
          } else {
            if (modoSeleccion.destinoPrevio === pos) {
              ejecutarMovimiento(pos);
            } else {
              modoSeleccion.destinoPrevio = pos;
              render();
            }
          }
        } else if (tipo === 'no_alcanzable') {
          const actId = sit.turno?.actor ?? sit.actor;
          if (typeof controlador?.motivoNoAlcanzable === 'function') {
            const motivo = controlador.motivoNoAlcanzable(pos, actId);
            fijarAvisoMover(motivo);
          }
        } else if (tipo === 'eleccion') {
          limpiarAvisoMover();
          ejecutarAccion(() => {
            return controlador.eleccion(pos);
          });
  
        } else if (tipo === 'parametro' && modoUso && !modoSeleccion) {
          // R19 Paso brumoso: el primer toque elige la casilla y el segundo en la misma confirma
          if (modoUso.objetivo === pos) {
            confirmarUsoActual();
            return;
          }
          modoUso = { ...modoUso, objetivo: pos };
          render();
        } else if (tipo === 'parametro' && modoSeleccion) {
          limpiarAvisoMover();
          if (modoSeleccion.parametro.multiple) {
            if (modoSeleccion.seleccionMultiple.includes(pos)) {
              modoSeleccion.seleccionMultiple = modoSeleccion.seleccionMultiple.filter((x) => x !== pos);
            } else {
              modoSeleccion.seleccionMultiple.push(pos);
            }
            render();
          } else {
            ejecutarAccion(() => {
              const accion = controlador.completar(modoSeleccion.plantilla, pos);
              modoSeleccion = null;
              return controlador.aplicar(accion);
            });
    
          }
        }
      },
      onFiguraClick: (figId, esElegible) => {
        if (modoSeleccion?.plantilla?.tipo === 'mover') {
          const actorAct = sit.turno?.actor ?? sit.actor;
          if (figId === actorAct) {
            limpiarAvisoMover();
            alternarModoMover(figId);
            return;
          }
          // Otra figura tocada en modo mover: explicar motivo de no alcanzable
          const fFig = (mapaModelo?.figuras ?? []).find((f) => f.id === figId);
          if (fFig?.pos && typeof controlador?.motivoNoAlcanzable === 'function') {
            const motivo = controlador.motivoNoAlcanzable(fFig.pos, actorAct);
            fijarAvisoMover(motivo);
            return;
          }
        }

        limpiarAvisoMover();
        const bloqueadoUso = modoMapaUso?.uso?.bloqueados?.find((b) => b && b.id === figId);
        if (modoUso && !modoSeleccion && bloqueadoUso) {
          avisoLocal = { tipo: 'info', texto: bloqueadoUso.texto };
          render();
          return;
        }
        if (modoUso && !modoSeleccion && esElegible) {
          const esInutil = (modoMapaUso?.uso?.inutiles ?? []).includes(figId);
          if (modoUso.objetivo === figId && !esInutil) {
            confirmarUsoActual();
            return;
          }
          modoUso = { ...modoUso, objetivo: figId };
          render();
          return;
        }
        if (esElegible && modoSeleccion && modoSeleccion.parametro?.campo !== 'ruta') {
          if (modoSeleccion.plantilla?.tipo === 'atacar') {
            if (modoSeleccion.plantilla.objetivo === figId) {
              confirmarAtaqueActual(figId);
              return;
            }
            modoSeleccion.plantilla.objetivo = figId;
            render();
            return;
          }
          if (modoSeleccion.parametro.multiple) {
            if (modoSeleccion.seleccionMultiple.includes(figId)) {
              modoSeleccion.seleccionMultiple = modoSeleccion.seleccionMultiple.filter((x) => x !== figId);
            } else {
              modoSeleccion.seleccionMultiple.push(figId);
            }
            render();
          } else {
            ejecutarAccion(() => {
              const accion = controlador.completar(modoSeleccion.plantilla, figId);
              modoSeleccion = null;
              return controlador.aplicar(accion);
            });
    
          }
          return;
        }

        // Si estamos en modo ataque y la figura NO es elegible:
        if (modoSeleccion && modoSeleccion.plantilla?.tipo === 'atacar') {
          let motivoInvalido = null;
          if (typeof controlador?.analisisAtaque === 'function') {
            const actAtaque = sit.turno?.actor ?? sit.actor;
            const analisis = controlador.analisisAtaque({
              actor: actAtaque,
              arma: modoSeleccion.plantilla?.arma,
            });
            const objInfo = (analisis?.objetivos ?? []).find((o) => o.id === figId);
            if (objInfo?.motivo) {
              motivoInvalido = objInfo.motivo;
            }
          }
          if (motivoInvalido) {
            avisoLocal = { tipo: 'info', texto: textoMotivo(motivoInvalido) };
            render();
            return;
          }
        }

        // Comprobar si es el héroe o aliado activo
        const actorAct = sit.turno?.actor ?? sit.actor;
        const fFig = (mapaModelo?.figuras ?? []).find((f) => f.id === figId);
        const esHeroeActivo = fFig && (fFig.bando === 'heroe' || fFig.bando === 'aliado') && fFig.id === actorAct;

        if (esHeroeActivo) {
          alternarModoMover(figId);
          return;
        }

        // Clic en otra figura (o no héroe activo): abrir o cerrar detalle (alterna)
        if (figuraSeleccionadaDetalle === figId) {
          figuraSeleccionadaDetalle = null;
          verCartaDetalle = false;
        } else {
          figuraSeleccionadaDetalle = figId;
          verCartaDetalle = false;
        }
        render();
      },
      onPuertaClick: (id, estado) => {
        limpiarAvisoMover();
        if (modoSeleccion && modoSeleccion.plantilla?.tipo !== 'mover') {
          return;
        }
        if (controlador?.esPuertaDeSalida?.(id) && !controlador.selloDePuertaAlLado?.(id)) {
          if (controlador.preguntaDeSalida?.()) {
            salidaPedida = true;
            render();
            return;
          }
          avisoLocal = {
            tipo: 'info',
            texto: t('salida_puerta_lejos', {}, 'Para salir por esta puerta, lleva al héroe a la casilla que tiene delante.'),
          };
          render();
          return;
        }
        const posibles = typeof controlador?.acciones === 'function' ? controlador.acciones() : { lista: [] };
        const item = (posibles.lista ?? []).find(
          // Campo misión 2 (29/11/2026): una puerta SECRETA ya descubierta también se abre tocándola (antes solo las normales: «la encuentro y no me deja pasar»)
          (a) => (a.tipo === 'abrir_puerta' || a.tipo === 'abrir_puerta_secreta') && String(a.puerta) === String(id)
        );
        if (item) {
          if (item.habilitada) {
            ejecutarAccion(() => {
              modoSeleccion = null;
              const accion = structuredClone(item);
              delete accion.habilitada;
              delete accion.motivo;
              delete accion.grupo;
              delete accion.parametro;
              return controlador.aplicar(accion);
            });
    
          } else {
            avisoLocal = { tipo: 'info', texto: textoMotivo(item.motivo) };
            render();
          }
        } else {
          if (estado === 'cerrada' || estado === 'secreta') {
            const sello = controlador?.selloDePuertaAlLado?.(id);
            avisoLocal = { tipo: 'info', texto: sello ? textoMotivo('puerta_sellada', sello.motivo) : t('puerta_lejos', {}, 'La puerta está lejos') };
            render();
          }
        }
      },
      onSalirMover: () => {
        limpiarAvisoMover();
        modoSeleccion = null;
        render();
      },
      onConfirmarMover: (pos) => {
        limpiarAvisoMover();
        ejecutarMovimiento(pos);
      },
      onCerrarDetalle: () => {
        limpiarAvisoMover();
        figuraSeleccionadaDetalle = null;
        verCartaDetalle = false;
        render();
      },
      onVerCarta: () => {
        limpiarAvisoMover();
        verCartaDetalle = !verCartaDetalle;
        render();
      },
    });

    if (mapaModelo?.casillas) {
      reveladasPrevias = new Set(
        mapaModelo.casillas.filter((c) => c.estado === 'revelada').map((c) => c.pos)
      );
    }
    fragmentos.push(zonaMapa);
    if (accionesDiferidas) {
      fragmentos.push(accionesDiferidas);
    }

    // 5. Registro de acciones (data-zona="registro")
    const zonaReg = dibujarZonaRegistro(doc, {
      registro: regEventos,
      registroPlegado: mesaActiva ? false : registroPlegado,
      controlador: {
        ...controlador,
        registro: () => regEventos,
      },
      resolverNombre: (ref) => resolverNombreActor(ref, controlador),
      onPlegar: () => {
        registroPlegado = !registroPlegado;
        render();
      },
    });

    // Saneamiento de nodos de texto para evitar textos técnicos con guion bajo (§7)
    function sanearNodosTexto(nodo) {
      if (!nodo) return;
      if (nodo.nodeType === 3 /* TEXT_NODE */) {
        if (nodo.textContent && nodo.textContent.includes('puertas_secretas')) {
          nodo.textContent = nodo.textContent.replace(/puertas_secretas/g, 'puertas secretas');
        }
      }
      const hijos = nodo.childNodes;
      if (hijos) {
        for (let i = 0; i < hijos.length; i++) {
          sanearNodosTexto(hijos[i]);
        }
      }
    }
    sanearNodosTexto(zonaReg);
    fragmentos.push(zonaReg);

    // 6. Hoja del héroe o aliado activo (data-zona="hoja")
    const heroesLista = typeof controladorVisto?.heroes === 'function' ? controladorVisto.heroes() : [];
    const aliadosMesaHoja = typeof controlador?.aliadosDeMesa === 'function' ? controlador.aliadosDeMesa() : [];
    const actorActivoHoja = sit.turno?.actor ?? sit.actor;
    const esAliadoActivo = actorActivoHoja && aliadosMesaHoja.some((a) => a.id === actorActivoHoja);

    let heroeIdHoja = null;

    if (esAliadoActivo) {
      if (heroeSeleccionadoHoja && heroesLista.some((h) => h.id === heroeSeleccionadoHoja)) {
        heroeIdHoja = heroeSeleccionadoHoja;
      } else {
        heroeIdHoja = actorActivoHoja;
      }
    } else if (sit.actor && heroesLista.some((h) => h.id === sit.actor)) {
      heroeIdHoja = sit.actor;
    } else if (heroeSeleccionadoHoja && heroesLista.some((h) => h.id === heroeSeleccionadoHoja)) {
      heroeIdHoja = heroeSeleccionadoHoja;
    } else if (ultimoHeroeQueJugo && heroesLista.some((h) => h.id === ultimoHeroeQueJugo)) {
      heroeIdHoja = ultimoHeroeQueJugo;
    } else if (heroesLista.length > 0) {
      heroeIdHoja = heroesLista[0].id;
    }

    const zonaHoja = dibujarZonaHoja(doc, {
      heroeId: heroeIdHoja,
      controlador: controladorVisto,
      sit,
      desplegablesAbiertos,
      cartaAbierta,
      onToggleCarta: () => {
        cartaAbierta = !cartaAbierta;
        render();
      },
      opciones,
      onSeleccionarHeroe: (nuevoHeroeId) => {
        heroeSeleccionadoHoja = nuevoHeroeId;
        render();
      },
      onToggleDesplegable: (clave) => {
        if (desplegablesAbiertos.has(clave)) {
          desplegablesAbiertos.delete(clave);
        } else {
          desplegablesAbiertos.add(clave);
        }
      },
      onIrPersonajes: () => {
        if (typeof opciones?.navegar === 'function') {
          opciones.navegar('personajes');
        }
      },
    });
    if (zonaHoja) {
      function buscarListaHeroes(nodo, nombreLista) {
        if (!nodo) return null;
        if (nodo.getAttribute?.('data-lista') === nombreLista) return nodo;
        for (const hijo of nodo.children ?? []) {
          const h = buscarListaHeroes(hijo, nombreLista);
          if (h) return h;
        }
        return null;
      }
      const filaH = buscarListaHeroes(zonaHoja, 'heroes');
      if (filaH && !filaH.getAttribute('data-zona')) {
        filaH.setAttribute('data-zona', 'heroes');
      }
    }
    fragmentos.push(zonaHoja);

    // A8o · MODO MESA: turno, héroe, registro y objetivo viajan en UNA ventana movible con pestañas pequeñas
    if (mesaActiva) {
      const tomar = (nombre) => {
        const i = fragmentos.findIndex((f) => f?.getAttribute?.('data-zona') === nombre);
        return i >= 0 ? fragmentos.splice(i, 1)[0] : null;
      };
      const nodoAcciones = tomar('acciones');
      const nodoEleccion = tomar('eleccion');
      const nodoZargon = tomar('zargon');
      const nodoRegistro = tomar('registro');
      const nodoHoja = tomar('hoja');

      const paneTurno = doc.createElement('div');
      paneTurno.className = 'vj-turno';
      const aTurno = [nodoEleccion, nodoZargon, nodoAcciones].filter(Boolean);
      if (aTurno.length > 0) {
        paneTurno.append(...aTurno);
      } else {
        const vacio = doc.createElement('p');
        vacio.className = 'vj-vacio';
        vacio.textContent = sit.pendiente?.tipo === 'tirada'
          ? 'Resuelve la tirada que te pide la pantalla.'
          : 'Ahora no hay nada que decidir.';
        paneTurno.append(vacio);
      }
      // si la partida pide una decisión, la pestaña del turno se abre sola
      if (sit.pendiente?.tipo === 'eleccion') pestanaVentana = 'turno';
      const turnoPideAtencion = sit.fase === 'zargon' || sit.pendiente?.tipo === 'eleccion';

      let estadoMision = null;
      try { estadoMision = typeof controlador?.estado === 'function' ? controlador.estado()?.mision ?? null : null; } catch (_) { estadoMision = null; }
      const aliadosMesaObj = typeof controlador?.aliadosDeMesa === 'function' ? controlador.aliadosDeMesa() : [];
      const modObjetivo = modeloObjetivo(paqActual, estadoMision, { aliados: aliadosMesaObj, controlador });
      const textoMisionVentana = paqActual?.texto ?? (typeof controlador?.texto === 'function' ? controlador.texto() : null);
      const nodoObj = dibujarObjetivo(doc, modObjetivo, { controlador, fase: 'objetivo', texto: textoMisionVentana });

      const ventanaJuego = dibujarVentanaJuego(doc, {
        paneles: [
          { id: 'turno', titulo: 'Turno', nodo: paneTurno, marca: pestanaVentana !== 'turno' && turnoPideAtencion ? '●' : '' },
          { id: 'heroe', titulo: 'Héroe', nodo: nodoHoja },
          { id: 'registro', titulo: 'Registro', nodo: nodoRegistro },
          { id: 'objetivo', titulo: 'Objetivo', nodo: nodoObj, marca: modObjetivo.cumplido === true ? '✓' : '' },
        ],
        activa: pestanaVentana,
        posicion: posVentana,
        tamano: tamVentana,
        onPestana: (id) => {
          pestanaVentana = id; // la ventana ya la ha cambiado ella sola: no hace falta redibujar el tablero
        },
        // la ventana se mueve y se agranda ella sola (en el DOM); aquí solo se recuerda para los redibujados
        onPosicion: (pos) => {
          posVentana = pos;
        },
        onTamano: (tam) => {
          tamVentana = tam;
        },
      });
      if (!vivoDeZargon && !esperaZargonVivo) fragmentos.push(ventanaJuego);
    }

    const dialogo = dibujarDialogoGuardar();
    if (dialogo) fragmentos.push(dialogo);
    const avisoGolpe = pasoEscena ? null : dibujarSegundoGolpe(); // primero se ve entera la tirada del golpe anterior
    segundoGolpeALaVista = avisoGolpe != null;
    if (avisoGolpe) {
      for (const fragmento of fragmentos) fragmento.setAttribute?.('inert', '');
      fragmentos.push(avisoGolpe);
    }
    const avisoSalida = (pasoEscena || avisoGolpe) ? null : dibujarPreguntaSalida(sit);
    salidaALaVista = avisoSalida != null;
    if (avisoSalida) {
      for (const fragmento of fragmentos) fragmento.setAttribute?.('inert', '');
      fragmentos.push(avisoSalida);
    }
    const sobreElMapa = Boolean(mapaVivo) && pasoSobreElMapa(pasoEscena);
    if (escenaViva && escenaViva.id !== pasoEscena?.id) { pararRelojesEscena(); escenaViva = null; } // los dados de la escena que se va
    if (pasoEscena && !sobreElMapa) {
      try {
        const esUltimaDeZargon = pasoEscena.indice != null && pasoEscena.indice === pasoEscena.total
          && typeof controlador?.cierreZargonPendiente === 'function' && controlador.cierreZargonPendiente()
          && !quedaPregunta; // si después hay que responder algo, el turno no se acaba aún
        const escenaVista = pasoEscena.id != null && escenaViva?.id === pasoEscena.id ? escenaViva.nodo : dibujarEscena(doc, pasoEscena, {
          ...opciones,
          ...(sit.todo_en_pantalla ? { sinTablero: true, tiradaMovimientoMs: zargonVivo.tiradaMovimientoMs(), programar: programarTirada } : {}),
          ...(mapaVivo ? { animacion: zargonVivo.animacion(), alTiro: (nodo, acabar) => zargonVivo.apuntar(pasoEscena, nodo, acabar) } : {}),
          ...(esUltimaDeZargon ? { etiquetaContinuar: t('zargon_siguiente_turno', {}, 'Siguiente turno') } : {}),
          entradaDe: (ref) => controlador.entrada(ref),
          hojaDe: (id) => controlador.hoja(id),
          urlGrafico: opciones.urlGrafico,
          // C1: la animación se dibuja sobre el suelo donde está pasando (hielo, río, sala, pasillo…).
          urlFondoEscena: (paso) => {
            const clave = controlador?.fondoEscena?.(paso);
            return clave ? (opciones.urlGrafico?.(clave) ?? null) : null;
          },
        }, {
          // Campo misión 2: solo avanza si sigue siendo ESTE paso (un temporizador o tecla de un dibujo anterior se saltaba el paso siguiente: «no se ve la tirada»)
          onContinuar: () => ejecutarAccion(() => {
            const vigente = typeof controlador?.escena === 'function' ? controlador.escena() : null;
            if (pasoEscena.id != null && vigente?.id !== pasoEscena.id) return null;
            return controlador.continuarEscena();
          }),
          // M10: la escena pregunta (cargar o dejar el oro): se cierra y se responde de una vez. Si la pregunta ya no está
          // abierta (se deshizo), solo se cierra.
          onElegir: (opcionId) => ejecutarAccion(async () => {
            const vigente = typeof controlador?.escena === 'function' ? controlador.escena() : null;
            if (pasoEscena.id != null && vigente?.id !== pasoEscena.id) return;
            await controlador.continuarEscena();
            const abierta = controlador.situacion()?.pendiente;
            if (abierta?.tipo === 'eleccion' && abierta.para === pasoEscena.eleccion?.para && abierta.actor === pasoEscena.eleccion?.actor) {
              await controlador.eleccion(opcionId);
            }
          }),
        });
        if (pasoEscena.tipo !== 'movimiento') {
          for (const fragmento of fragmentos) fragmento.setAttribute?.('inert', '');
        }
        if (mapaVivo && !pasoEsperaToque(pasoEscena)) escenaVista.setAttribute('data-en-vivo', 'true');
        escenaViva = mapaVivo || (pasoEscena.dados?.length > 0 && pasoEscena.tipo !== 'tirada_movimiento') ? { id: pasoEscena.id, nodo: escenaVista } : null; // sin volver a tirar los dados
        fragmentos.push(escenaVista);
      } catch (_) {
        avisoLocal = { tipo: 'error', texto: 'No se pudo mostrar esta parte de la jugada. Seguimos con la siguiente.' };
        Promise.resolve(controlador?.continuarEscena?.()).then(() => { if (montada) render(); }).catch(() => { if (montada) render(); });
      }
    }
    if (mapaVivo && !pasoEsperaToque(pasoEscena) && pasoEscena.tipo !== 'tirada_movimiento') {
      if (sobreElMapa) for (const fragmento of fragmentos) fragmento.setAttribute?.('inert', '');
      const quien = pasoEscena.atacante?.nombre ?? pasoEscena.actor?.nombre ?? (vivoDeZargon ? 'Zargon' : pasoEscena.defensor?.nombre ?? '');
      const n = pasoEscena.ruta?.length ?? 0;
      const mensaje = pasoEscena.tipo === 'movimiento' ? (n === 1 ? `${quien}: 1 casilla` : `${quien}: ${n} casillas`)
        : pasoEscena.tipo === 'inactivo' ? `${quien}: sin acción`
        : pasoEscena.tipo === 'objetivo' ? `${quien}: a por ${pasoEscena.defensor?.nombre ?? 'un héroe'}`
        : pasoEscena.defensor && pasoEscena.defensor.nombre !== quien ? `${quien} contra ${pasoEscena.defensor.nombre}` : quien;
      if (vivoDeZargon || !sobreElMapa) fragmentos.push(zargonVivo.dibujarBarra(mensaje));
    } else if (esperaZargonVivo) {
      fragmentos.push(zargonVivo.dibujarBarra(sit.zargon?.resumen?.tipo === 'terminar_turno' && !controlador.cierreZargonPendiente?.()
        && !(controlador.estado?.()?.turno?.monstruos_activados?.length > 0)
        ? t('zargon_sin_monstruos_a_la_vista', {}, 'No hay ningún monstruo a la vista: Zargon no hace nada este turno.')
        : t('zargon_titulo', {}, 'Turno de Zargon')));
    }
    raiz.replaceChildren(...fragmentos);
    if (mapaVivo) zargonVivo.ensenar(pasoEscena, raiz, () => seguirEscenaViva(pasoEscena.id));
    else if (esperaZargonVivo) zargonVivo.anunciar(`${sit.ronda}`, arrancarZargonVivo);
    else zargonVivo.parar();
    const idHeroeConFoco = heroeEnfocadoOrden || doc?.activeElement?.getAttribute?.('data-orden-heroe');
    if (idHeroeConFoco) {
      const idParaEnfocar = idHeroeConFoco;
      heroeEnfocadoOrden = null;
      const enfocar = () => {
        const itemEnfocar = buscarPorAtributo(raiz, 'data-orden-heroe', idParaEnfocar);
        if (itemEnfocar && itemEnfocar.isConnected !== false) {
          try { itemEnfocar.focus?.(); } catch (_) {}
          try { if (doc) doc.activeElement = itemEnfocar; } catch (_) {}
        }
      };
      enfocar();
      const programar = doc?.defaultView?.requestAnimationFrame
        ?? (typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (typeof queueMicrotask === 'function' ? queueMicrotask : null));
      if (typeof programar === 'function') {
        try {
          programar(() => enfocar());
        } catch (_) {}
      }
    }
    if (veniaDelMenu) {
      try { const ventana = doc.defaultView ?? globalThis; if (typeof ventana?.scrollTo === 'function') ventana.scrollTo(0, 0); } catch (_) { /* sin ventana */ }
    }
  }

  // «‹ Volver» de la barra de la app (decisión 142). Dentro de la partida NO se toca (esa pantalla no se guarda en el historial y tiene sus propias
  // preguntas de salir y guardar). En «Partida nueva»/«Continuar»: un paso atrás cancela la pregunta de «¿borrar esta partida?» o, si hay una misión
  // elegida (y no viene fijada por la campaña), la desmarca para volver a elegir misión. Sin nada que deshacer devuelve false y la barra sigue atrás.
  function volverUnPaso() {
    if (!montada) return false;
    if (typeof controlador?.hayPartida === 'function' && controlador.hayPartida()) return false;
    if (confirmandoBorrar !== null) {
      confirmandoBorrar = null;
      render();
      return true;
    }
    if (paqueteElegidoId !== null && rutaCampanaClave === null) {
      paqueteElegidoId = null;
      paqueteImportado = null;
      paqueteCargado = null;
      misionRecienElegida = false;
      jugadoresDisponiblesDatos = null;
      jugadoresElegidos = null;
      jugadoresEditados = false;
      pestanaElegidaPorUsuario = false;
      guardadoEnfocadoId = null;
      avisoQuienJuega = null;
      practicaActiva = false;
      render();
      return true;
    }
    return false;
  }
  const bajaVolver = ctx?.registrarVolver?.(volverUnPaso);
  // A8n3: con una partida en curso, el Atrás del navegador no la abandona (la guardia está en la navegación).
  const bajaRetener = ctx?.retenerAtras?.(() => controlador?.hayPartida?.() === true);

  // Render inicial
  render();

  // Función de desmontaje
  function desmontar() {
    montada = false;
    zargonVivo.parar();
    pararRelojesEscena();
    hojaEquipar?.cerrar();
    if (typeof bajaVolver === 'function') bajaVolver();
    if (typeof bajaRetener === 'function') bajaRetener();
    if (temporizadorAvisoInfo !== null) {
      cancelarAviso(temporizadorAvisoInfo);
      temporizadorAvisoInfo = null;
    }
    if (temporizadorAvisoMover) {
      clearTimeout(temporizadorAvisoMover);
      temporizadorAvisoMover = null;
    }
    if (typeof doc?.removeEventListener === 'function') {
      doc.removeEventListener('keydown', onEscapeKeyDown);
    }
    if (typeof desuscribir === 'function') {
      try {
        desuscribir();
      } catch (_) {}
    }
    if (typeof selectorFicheros?.desmontar === 'function') {
      try {
        selectorFicheros.desmontar();
      } catch (_) {}
    }
    raiz.replaceChildren();
    raiz.removeAttribute('data-jugar');
    raiz.removeAttribute('data-vista');
    raiz.removeAttribute('data-modo');
    raiz.removeAttribute('data-seleccion');
    raiz.removeAttribute('data-con-barra');
    raiz.removeAttribute('data-mesa');
    raiz.removeAttribute('data-zargon-vivo');
    if (enPantallaCompleta()) alternarPantallaNavegador();
  }

  return { desmontar };
}
