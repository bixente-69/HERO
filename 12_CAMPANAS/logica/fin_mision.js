/**
 * 12_CAMPANAS/logica/fin_mision.js
 * Cierre de misión, asignación de premios y avance de campaña (A8g).
 * Módulo ES puro, sin DOM, sin reloj, sin dependencias de Node.
 */

import {
  aplicarOp,
  claseAdmite,
  motivoNoEquipable,
  buscarEntrada,
  seAprende,
} from '../../06_PERSONAJES/index.js';
import { cabeSinQuitarNada } from '../../05_NUCLEO/src/huecos.js';
import {
  ESTADOS,
  FASES,
  ESTADOS_HEROE,
  ESTADOS_MISION,
  RESULTADOS_MISION,
  TEXTOS_HISTORIAL,
} from './constantes.js';


/** Lo hallado llega de la partida sin decir si está puesto: es que está en la mochila (si no, la hoja supondría lo de antes de la misión). */
const conPuestoClaro = (pieza) => (typeof pieza === 'string' ? { ref: pieza, equipado: false } : { ...pieza, equipado: pieza?.equipado === true });

/**
 * Las operaciones de 06 rechazan con un evento `accion_rechazada` (y devuelven el personaje sin tocar),
 * no con una propiedad `rechazo`: se mira el evento.
 */
function rechazoDe(resultado) {
  if (resultado?.rechazo) return resultado.rechazo;
  const evento = (resultado?.eventos ?? []).find((e) => e?.tipo === 'accion_rechazada');
  return evento ? (evento.motivo ?? 'operacion_rechazada') : null;
}

function esObjeto(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

/**
 * Obtiene el título legible de la misión para el historial y registro.
 */
function obtenerTituloMision(libro, orden, catalogo, payload) {
  if (payload?.titulo && typeof payload.titulo === 'string') return payload.titulo;
  if (payload?.titulo_mision && typeof payload.titulo_mision === 'string') return payload.titulo_mision;
  if (catalogo?.campanas?.[libro?.campana_id]?.misiones) {
    const m = catalogo.campanas[libro.campana_id].misiones.find((x) => x.orden === orden);
    if (m?.titulo) return m.titulo;
  }
  if (catalogo?.misiones?.[orden]?.titulo) return catalogo.misiones[orden].titulo;
  return `Misión ${orden}`;
}

/**
 * Genera la propuesta automática de asignación de premios de la recompensa (§5).
 * Usa libro.resultado_pendiente.
 * @param {object} params - { libro, personajes, catalogo }.
 * @returns {object} { premios: [{ objeto, para }], elegibles: { [objeto]: [id] } }.
 */
export function propuestaDePremios({ libro, personajes = [], catalogo = {} } = {}) {
  if (!libro || typeof libro !== 'object') throw new TypeError('libro debe ser un objeto');
  const payload = libro.resultado_pendiente;
  if (!payload || payload.resultado !== RESULTADOS_MISION.VICTORIA || !Array.isArray(payload.premios) || payload.premios.length === 0) {
    return { premios: [], elegibles: {} };
  }

  const docsMap = new Map((personajes ?? []).map((p) => [p?.id, p]));
  const heroesPayload = new Map((payload.heroes ?? []).map((h) => [h.personaje, h]));

  // Héroes elegibles: activos en el libro, entraron, vivos y cobran, en el orden del libro
  const elegiblesActivos = (libro.heroes ?? [])
    .filter((h) => h.estado === ESTADOS_HEROE.ACTIVO)
    .map((h) => h.personaje)
    .filter((id) => {
      const hp = heroesPayload.get(id);
      return hp && hp.vivo === true && hp.entro === true && hp.cobra === true;
    });

  const elegibles = {};
  const premiosPropuestos = [];

  let turno = 0;
  const conCopia = new Map(); // objeto repetido (uno para cada héroe) -> quienes ya tienen el suyo

  for (const objeto of payload.premios) {
    const entradaObj = buscarEntrada(catalogo, objeto);
    let candidatos;
    if (!entradaObj) {
      // Sin restricciones conocidas en el catálogo: todos los activos que cobran son candidatos
      candidatos = elegiblesActivos;
    } else {
      // Filtrar candidatos cuya clase admite el objeto
      candidatos = elegiblesActivos.filter((id) => {
        const pj = docsMap.get(id);
        if (!pj) return false;
        return claseAdmite(pj, objeto, catalogo);
      });
    }

    elegibles[objeto] = structuredClone(candidatos);
    const yaTienen = conCopia.get(objeto) ?? new Set();
    conCopia.set(objeto, yaTienen);
    candidatos = candidatos.filter((id) => !yaTienen.has(id));

    if (candidatos.length === 0) {
      premiosPropuestos.push({ objeto, para: null });
    } else {
      // Preferencia: quienes puedan ponérselo sin quitarse nada (R14: su hueco libre y sin choques)
      const puedenEquipar = candidatos.filter((id) => {
        const pj = docsMap.get(id);
        if (!pj) return false;
        const equipo = [...(pj.equipo ?? []), { ref: objeto, equipado: false }];
        return motivoNoEquipable({ ...pj, equipo }, objeto, catalogo) === null
          && cabeSinQuitarNada(equipo, objeto, (ref) => buscarEntrada(catalogo, ref));
      });

      const preferidos = puedenEquipar.length > 0 ? puedenEquipar : candidatos;
      const elegido = preferidos[(yaTienen.size > 0 ? 0 : turno) % preferidos.length];
      yaTienen.add(elegido);
      premiosPropuestos.push({ objeto, para: elegido });
      turno += 1;
    }
  }

  return { premios: premiosPropuestos, elegibles };
}

/**
 * Aplica el fin de misión al libro y a los personajes participantes (§5).
 * Usa libro.resultado_pendiente.
 * @param {object} params - { libro, personajes, premios, catalogo, fecha }.
 * @returns {object} { ok: true, libro, personajes, eventos } o { ok: false, motivo, texto }.
 */
export function aplicarFinDeMision({ libro, personajes = [], premios = [], catalogo = {}, fecha } = {}) {
  if (!libro || typeof libro !== 'object') throw new TypeError('libro debe ser un objeto');
  if (typeof fecha !== 'string' || !fecha.trim()) throw new TypeError('fecha es obligatoria');

  if (libro.fase !== 'por_anotar') {
    return {
      ok: false,
      motivo: 'fase_incorrecta',
      texto: 'No se puede aplicar el fin de misión: el libro no está en la fase por_anotar.',
    };
  }

  const payload = libro.resultado_pendiente;
  if (!payload || typeof payload !== 'object') {
    return {
      ok: false,
      motivo: 'fase_incorrecta',
      texto: 'No hay ningún resultado de misión pendiente de anotar en el libro.',
    };
  }

  // Normalizar premios: lista de { objeto, para }
  const listaPremios = Array.isArray(premios)
    ? premios
    : (esObjeto(premios)
      ? Object.entries(premios).map(([objeto, para]) => ({ objeto, para }))
      : []);

  const heroesPayload = new Map((payload.heroes ?? []).map((h) => [h.personaje, h]));
  const elegiblesActivos = new Set(
    (libro.heroes ?? [])
      .filter((h) => h.estado === ESTADOS_HEROE.ACTIVO)
      .map((h) => h.personaje)
      .filter((id) => {
        const hp = heroesPayload.get(id);
        return hp && hp.vivo === true && hp.entro === true && hp.cobra === true;
      })
  );

  // Validación de premios si hubo victoria
  if (payload.resultado === RESULTADOS_MISION.VICTORIA && Array.isArray(payload.premios)) {
    const { elegibles: mapaElegibles } = propuestaDePremios({ libro, personajes, catalogo });
    const vistas = new Map(); // cuántas copias de cada objeto se han comprobado ya
    const repartidas = new Map(); // objeto -> héroes que ya tienen su copia
    for (const objRef of payload.premios) {
      const refSegura = typeof objRef === 'string' ? objRef : 'desconocido';
      const copia = vistas.get(objRef) ?? 0;
      vistas.set(objRef, copia + 1);
      const asignacion = listaPremios.filter((p) => p.objeto === objRef)[copia];
      if (!asignacion) {
        return {
          ok: false,
          motivo: 'premios_invalidos',
          texto: `Falta asignar el objeto de recompensa «${refSegura}».`,
        };
      }
      const elegiblesObj = mapaElegibles[objRef] ?? [];
      const suyos = repartidas.get(objRef) ?? new Set();
      repartidas.set(objRef, suyos);
      if (asignacion.para && suyos.has(asignacion.para)) {
        return {
          ok: false,
          motivo: 'premios_invalidos',
          texto: `«${refSegura}» es uno para cada héroe: no se le pueden dar dos al mismo.`,
        };
      }
      if (asignacion.para) suyos.add(asignacion.para);
      if (elegiblesObj.length > copia) {
        if (!asignacion.para || !elegiblesActivos.has(asignacion.para)) {
          return {
            ok: false,
            motivo: 'premios_invalidos',
            texto: `El héroe asignado para «${refSegura}» no es elegible o no está vivo.`,
          };
        }
      } else if (asignacion.para !== null) {
        return {
          ok: false,
          motivo: 'premios_invalidos',
          texto: `No hay héroes elegibles para recibir el objeto «${refSegura}».`,
        };
      }
    }
    // Ni un objeto de más: solo cuentan las asignaciones de lo que la misión da.
    if (listaPremios.some((p) => p?.para && listaPremios.filter((q) => q?.para && q.objeto === p.objeto).length > (vistas.get(p.objeto) ?? 0))) {
      return { ok: false, motivo: 'premios_invalidos', texto: 'Se están repartiendo más objetos de los que da la misión.' };
    }
  }

  const docsMap = new Map((personajes ?? []).map((p) => [p.id, structuredClone(p)]));
  const personajesAfectados = [];
  const eventos = [];
  const nuevoLibro = structuredClone(libro);
  const tituloMision = obtenerTituloMision(libro, payload.mision, catalogo, payload);

  for (const heroPayload of payload.heroes ?? []) {
    // 1. Héroe con entro === false: no se toca
    if (heroPayload.entro === false) {
      continue;
    }

    // 2. Vivo que entró
    if (heroPayload.vivo === true) {
      let pj = docsMap.get(heroPayload.personaje);
      if (!pj) continue;

      // La primera elección de magia de la campaña queda fijada en la hoja.
      const hechizosRecibidos = Array.isArray(heroPayload.hechizos_elegidos) ? heroPayload.hechizos_elegidos : [];
      const hechizosElegidos = [...new Set(hechizosRecibidos
        .filter((ref) => typeof ref === 'string' && ref.length > 0))];
      if (hechizosElegidos.length > 0 && !(pj.hechizos ?? []).some((h) => !seAprende(buscarEntrada(catalogo, h?.ref)))) { // los aprendidos en la tienda no son su elección
        const resHechizos = aplicarOp(
          pj,
          { tipo: 'fijar_hechizos', hechizos: hechizosElegidos },
          catalogo,
          { fecha }
        );
        if (rechazoDe(resHechizos)) {
          return {
            ok: false,
            motivo: rechazoDe(resHechizos),
            texto: 'Error al guardar los hechizos elegidos por el personaje.',
          };
        }
        pj = resHechizos.personaje;
        eventos.push(...(resHechizos.eventos ?? []));
      }

      // 2a. fijar_equipo
      const resFijar = aplicarOp(
        pj,
        { tipo: 'fijar_equipo', equipo: (heroPayload.equipo_final ?? []).map(conPuestoClaro) },
        catalogo,
        { fecha }
      );
      if (rechazoDe(resFijar)) {
        return {
          ok: false,
          motivo: rechazoDe(resFijar),
          texto: 'Error al fijar el equipo final del personaje.',
        };
      }
      pj = resFijar.personaje;
      eventos.push(...(resFijar.eventos ?? []));

      // 2b. aplicar_recompensa (solo victoria entrega objetos de premio)
      const misPremios = payload.resultado === RESULTADOS_MISION.VICTORIA
        ? listaPremios.filter((p) => p.para === pj.id).map((p) => p.objeto)
        : [];
      const oroTotal = heroPayload.oro_total ?? heroPayload.oro_hallado ?? 0;

      if (oroTotal > 0 || misPremios.length > 0) {
        const opRecompensa = {
          tipo: 'aplicar_recompensa',
          oro: oroTotal > 0 ? oroTotal : undefined,
          objetos: misPremios.length > 0 ? misPremios : undefined,
        };
        const resRec = aplicarOp(pj, opRecompensa, catalogo, { fecha });
        if (rechazoDe(resRec)) {
          return {
            ok: false,
            motivo: rechazoDe(resRec),
            texto: 'Error al aplicar la recompensa al personaje.',
          };
        }
        pj = resRec.personaje;
        eventos.push(...(resRec.eventos ?? []));
      }

      // 2c. anotar_mision
      const opAnotar = {
        tipo: 'anotar_mision',
        mision: tituloMision,
        resultado: payload.resultado,
        oro_ganado: oroTotal,
      };
      const resAnotar = aplicarOp(pj, opAnotar, catalogo, { fecha });
      if (rechazoDe(resAnotar)) {
        return {
          ok: false,
          motivo: rechazoDe(resAnotar),
          texto: 'Error al anotar la misión en el historial del personaje.',
        };
      }
      pj = resAnotar.personaje;
      eventos.push(...(resAnotar.eventos ?? []));

      docsMap.set(pj.id, pj);
      personajesAfectados.push(pj);
    } else {
      // 3. Caído (vivo === false)
      let pj = docsMap.get(heroPayload.personaje);
      if (!pj) continue;

      // 3a. anotar_mision con nota «cayó en la misión»
      const opAnotar = {
        tipo: 'anotar_mision',
        mision: tituloMision,
        resultado: payload.resultado,
        nota: 'cayó en la misión',
      };
      const resAnotar = aplicarOp(pj, opAnotar, catalogo, { fecha });
      if (rechazoDe(resAnotar)) {
        return {
          ok: false,
          motivo: rechazoDe(resAnotar),
          texto: 'Error al anotar la misión en el héroe caído.',
        };
      }
      pj = resAnotar.personaje;
      eventos.push(...(resAnotar.eventos ?? []));

      // 3b. marcar_muerto
      const opMuerto = { tipo: 'marcar_muerto' };
      const resMuerto = aplicarOp(pj, opMuerto, catalogo, { fecha });
      if (rechazoDe(resMuerto)) {
        return {
          ok: false,
          motivo: rechazoDe(resMuerto),
          texto: 'Error al marcar muerto al héroe caído.',
        };
      }
      pj = resMuerto.personaje;
      eventos.push(...(resMuerto.eventos ?? []));

      docsMap.set(pj.id, pj);
      personajesAfectados.push(pj);

      // En el libro: estado 'caido', caida: { mision, titulo }
      const heroeLibro = nuevoLibro.heroes.find((h) => h.personaje === pj.id);
      if (heroeLibro) {
        heroeLibro.estado = ESTADOS_HEROE.CAIDO;
        heroeLibro.caida = { mision: payload.mision, titulo: tituloMision };
      }
    }
  }

  // 4. Actualizar misión en el libro
  const mision = nuevoLibro.misiones.find((m) => m.orden === payload.mision);
  if (mision) {
    mision.intentos = (mision.intentos || 0) + 1;
    mision.resultado = payload.resultado;
    mision.partida = payload.partida ?? null;
    mision.participantes = (payload.heroes ?? [])
      .filter((h) => h.entro)
      .map((h) => h.personaje);

    if (payload.resultado === RESULTADOS_MISION.VICTORIA) {
      mision.estado = ESTADOS_MISION.HECHA;
      mision.fecha = fecha;
      mision.anotada = true;
      mision.premios = {};
      for (const p of listaPremios) {
        if (p.para) mision.premios[p.objeto] = p.para;
      }

      // Añadir pistas nuevas sin repetir
      if (Array.isArray(payload.pistas) && payload.pistas.length > 0) {
        const pistasSet = new Set([...(nuevoLibro.pistas ?? []), ...payload.pistas]);
        nuevoLibro.pistas = [...pistasSet];
      }

      // Siguiente misión pendiente
      const pendientes = nuevoLibro.misiones.filter((m) => m.estado === ESTADOS_MISION.PENDIENTE);
      if (pendientes.length === 0) {
        nuevoLibro.estado = 'terminada';
      } else {
        const siguiente = pendientes.find((m) => m.orden > payload.mision) || pendientes[0];
        nuevoLibro.actual = siguiente.orden;
      }
    } else {
      mision.estado = ESTADOS_MISION.PENDIENTE;
      mision.anotada = false;
      mision.premios = {};
      // Derrota o abandono: actual no cambia
    }
  }

  // 5. Transición a pueblo y registro en historial
  nuevoLibro.fase = 'pueblo';
  nuevoLibro.resultado_pendiente = null;
  nuevoLibro.modificado = fecha;

  let textoHistorial;
  if (payload.resultado === RESULTADOS_MISION.VICTORIA) {
    textoHistorial = `${TEXTOS_HISTORIAL.mision_victoria} ${payload.mision}: ${tituloMision}`;
  } else if (payload.resultado === RESULTADOS_MISION.DERROTA) {
    textoHistorial = `${TEXTOS_HISTORIAL.mision_derrota} ${payload.mision}: ${tituloMision}`;
  } else {
    textoHistorial = `${TEXTOS_HISTORIAL.mision_abandono} ${payload.mision}: ${tituloMision}`;
  }

  nuevoLibro.historial.push({
    fecha,
    tipo: `fin_mision_${payload.resultado}`,
    mision: payload.mision,
    nota: textoHistorial,
  });

  return {
    ok: true,
    libro: nuevoLibro,
    personajes: personajesAfectados,
    eventos,
  };
}
