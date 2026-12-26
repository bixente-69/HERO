/**
 * 12_CAMPANAS/controlador/campanas.js
 * Controlador de campañas sin DOM (A8g).
 * Módulo ES puro, sin reloj interno, sin dependencias de Node.
 */

import {
  PREFIJO_ID,
  FORMATO_LIBRO,
  VERSION_LIBRO,
  FORMATO_ARCHIVO,
  VERSION_ARCHIVO,
  FORMATO_CAMPANA,
  VERSION_CAMPANA,
  FORMATO_INDICE,
  VERSION_INDICE,
  ESTADOS,
  FASES,
  ESTADOS_HEROE,
  ESTADOS_MISION,
  RESULTADOS_MISION,
} from '../logica/constantes.js';

import {
  validarIndice,
  validarCampana,
  listarCampanas,
  misionDe,
} from '../logica/catalogo_campanas.js';

import {
  crearLibro,
  validarLibro,
  heroesActivos,
  registrarHeroes as logicaRegistrarHeroes,
  reconciliar as logicaReconciliar,
  marcarLanzada as logicaMarcarLanzada,
  deshacerLanzada as logicaDeshacerLanzada,
  recibirResultado as logicaRecibirResultado,
  idNuevoLibro,
  heroeSinEstrenar,
  tomarFoto,
  volverAFoto,
} from '../logica/libro.js';

import {
  propuestaDePremios as logicaPropuestaDePremios,
  aplicarFinDeMision as logicaAplicarFinDeMision,
} from '../logica/fin_mision.js';

import {
  pasarPorPueblo as logicaPasarPorPueblo,
  hayTiendas,
} from '../logica/pueblo.js';

import {
  aplicarCesta,
} from '../logica/tiendas.js';
import { comprobarExistencias } from '../logica/existencias.js';

import {
  cambiarPuesto,
  cederObjeto as logicaCederObjeto,
} from '../logica/inventario.js';

import {
  siguienteMision,
  puedeLanzar,
  resumenDeCampana,
} from '../logica/avance.js';

import {
  nombreFicheroCampana,
  exportarCampana,
  importarCampana,
} from '../logica/archivo.js';

import {
  copiaFueraDeCampana as copiaFueraDeCampanaDefault,
} from '../../06_PERSONAJES/index.js';

/**
 * Crea una nueva instancia del controlador de campañas.
 * @param {object} deps - Dependencias inyectadas: { almacen, ficheros, bus, leer, catalogo, ahora, personajesApi }.
 * @returns {object} Controlador de campañas.
 */
export function crearControladorCampanas({
  almacen = null,
  ficheros = null,
  bus = null,
  leer = null,
  catalogo = {},
  ahora = null,
  personajesApi = null,
  propias = null,
} = {}) {
  const mapaFicherosLibro = new Map();

  function obtenerFecha() {
    if (typeof ahora === 'function') {
      const v = ahora();
      if (v instanceof Date && !Number.isNaN(v.getTime())) {
        const a = v.getFullYear();
        const m = String(v.getMonth() + 1).padStart(2, '0');
        const d = String(v.getDate()).padStart(2, '0');
        return `${a}-${m}-${d}`;
      }
      if (typeof v === 'string') {
        const match = v.match(/^(\d{4}-\d{2}-\d{2})/);
        if (match) return match[1];
      }
    } else if (typeof ahora === 'string') {
      const match = ahora.match(/^(\d{4}-\d{2}-\d{2})/);
      if (match) return match[1];
    }
    return new Date().toISOString().slice(0, 10);
  }

  async function leerFicheroEstatico(relLimpia) {
    if (!leer || typeof leer !== 'function') {
      throw new Error('No se ha proporcionado la función leer.');
    }
    const url = new URL('../../04_DATOS/campanas/' + relLimpia, import.meta.url).href;
    try {
      return await leer(url);
    } catch (err) {
      try {
        return await leer('04_DATOS/campanas/' + relLimpia);
      } catch (_) {
        throw err;
      }
    }
  }

  async function leerDatos(rutaRelativa) {
    const relLimpia = String(rutaRelativa || '').replace(/^\/+/, '');

    // Lectura de campañas propias creadas por el usuario (§3b y §7)
    if (relLimpia.startsWith('propias/')) {
      if (propias && typeof propias.leer === 'function') {
        return await propias.leer(relLimpia);
      }
      throw new Error(`No se pudo leer la campaña propia '${relLimpia}'.`);
    }

    // Índice de campañas: mezcla el estático con las propias sin duplicar ids (§7)
    if (relLimpia === 'indice.json') {
      const docEstatico = await leerFicheroEstatico('indice.json');
      const campanasEstaticas = Array.isArray(docEstatico?.campanas) ? docEstatico.campanas : [];
      const idsVistos = new Set(campanasEstaticas.map((c) => c?.id).filter(Boolean));
      const combinadas = [...campanasEstaticas];

      if (propias && typeof propias.indice === 'function') {
        try {
          const resPropias = await propias.indice();
          const listaPropias = Array.isArray(resPropias)
            ? resPropias
            : (Array.isArray(resPropias?.campanas) ? resPropias.campanas : []);
          for (const entrada of listaPropias) {
            if (entrada && typeof entrada.id === 'string' && entrada.id && !idsVistos.has(entrada.id)) {
              idsVistos.add(entrada.id);
              combinadas.push(entrada);
            }
          }
        } catch (_) {
          // Si no hay servidor o la llamada lanza/devuelve basura, no rompe la lista
        }
      }

      return {
        ...docEstatico,
        campanas: combinadas,
      };
    }

    return await leerFicheroEstatico(relLimpia);
  }

  async function obtenerPersonajesDeCampana(libroId) {
    if (!almacen || typeof almacen.listar !== 'function') return [];
    try {
      const ids = (await almacen.listar('personajes')) ?? [];
      const prefijo = 'campana:' + libroId;
      const res = [];
      for (const id of ids) {
        try {
          const p = await almacen.cargar('personajes', id);
          if (p && p.origen === prefijo) {
            res.push(p);
          }
        } catch (_) {}
      }
      return res;
    } catch (_) {
      return [];
    }
  }

  async function guardarEnDisco(libro, pjs) {
    if (!ficheros || typeof ficheros.guardar !== 'function') return;
    try {
      const fecha = obtenerFecha();
      const personajesDocs = pjs ?? (await obtenerPersonajesDeCampana(libro.id));
      const sobre = exportarCampana({ libro, personajes: personajesDocs, fecha });
      let ocupados = [];
      if (typeof ficheros.listar === 'function') {
        try {
          const lista = await ficheros.listar('campanas');
          ocupados = Array.isArray(lista)
            ? lista.map((x) => (typeof x === 'string' ? x : (x?.fichero ?? x?.nombre ?? ''))).filter(Boolean)
            : [];
        } catch (_) {}
      }
      let nombreFichero = mapaFicherosLibro.get(libro.id);
      if (!nombreFichero) {
        nombreFichero = nombreFicheroCampana(libro, fecha, ocupados);
        mapaFicherosLibro.set(libro.id, nombreFichero);
      }
      try {
        await ficheros.guardar('campanas', nombreFichero, sobre);
      } catch (err1) {
        try {
          const texto = typeof sobre === 'string' ? sobre : JSON.stringify(sobre, null, 2);
          // A5 (15/12/2026): el núcleo pone él solo «deshero-…-<fecha>.json»; aquí va el nombre de la
          // campaña, nunca un nombre de fichero (si no, crecía «deshero-deshero-deshero-campana-…»).
          const nombreCampana = `campana ${libro?.nombre || libro?.campana_id || 'sin nombre'}`;
          const destino = await ficheros.guardar('campanas', { nombre: nombreCampana, id: libro.id, texto, fecha });
          if (typeof destino?.fichero === 'string') mapaFicherosLibro.set(libro.id, destino.fichero);
        } catch (_) {}
      }
    } catch (_) {}
  }

  // 28/11/2026: al recuperar un libro desde su fichero de D:\DESHERO APP\campanas, traer también
  // sus héroes (el fichero los lleva en `personajes`). Antes solo se recuperaba el libro y, en un
  // navegador que no los tuviera, la campaña salía con códigos («pj_brynn_02») y sin héroes.
  // Solo se añaden los que faltan: nunca se pisa un héroe que ya exista en este aparato.
  async function restaurarPersonajesDeFichero(doc, libroId) {
    if (!almacen || typeof almacen.guardar !== 'function' || typeof almacen.cargar !== 'function') return;
    const lista = Array.isArray(doc?.personajes) ? doc.personajes : [];
    for (const p of lista) {
      if (!p || typeof p.id !== 'string' || p.origen !== `campana:${libroId}`) continue;
      try {
        const existente = await almacen.cargar('personajes', p.id);
        if (existente) continue;
      } catch (_) {}
      try {
        await almacen.guardar('personajes', p.id, p);
        bus?.emitir?.('personaje_cambiado', p);
      } catch (_) {}
    }
  }

  async function obtenerLibro(libroId) {
    if (!libroId || typeof libroId !== 'string') return null;
    if (almacen && typeof almacen.cargar === 'function') {
      try {
        const doc = await almacen.cargar('campanas', libroId);
        if (doc && doc.id === libroId) return doc;
      } catch (_) {}
    }
    if (ficheros && typeof ficheros.listar === 'function' && typeof ficheros.leer === 'function') {
      try {
        const archivos = (await ficheros.listar('campanas')) ?? [];
        for (const arch of archivos) {
          const nombre = typeof arch === 'string' ? arch : (arch?.fichero ?? arch?.nombre);
          if (!nombre) continue;
          try {
            const raw = await ficheros.leer('campanas', nombre);
            const doc = typeof raw === 'string' ? JSON.parse(raw) : raw;
            const l = doc?.libro?.id ? doc.libro : (doc?.id === libroId ? doc : null);
            if (l && l.id === libroId) {
              mapaFicherosLibro.set(libroId, nombre);
              try { await almacen?.guardar?.('campanas', l.id, l); } catch (_) {}
              await restaurarPersonajesDeFichero(doc, l.id);
              return l;
            }
          } catch (_) {}
        }
      } catch (_) {}
    }
    return null;
  }

  async function indice() {
    try {
      const doc = await leerDatos('indice.json');
      const defectos = validarIndice(doc);
      if (defectos.length > 0) {
        return { ok: false, texto: 'El índice de campañas contiene defectos de formato.' };
      }
      return doc;
    } catch (err) {
      return { ok: false, texto: 'No se pudo leer el índice de campañas.' };
    }
  }

  async function campana(id) {
    if (!id || typeof id !== 'string') {
      return { ok: false, texto: 'Identificador de campaña no válido.' };
    }
    try {
      let ruta = id;
      let entradaIndice = null;
      try {
        const idx = await leerDatos('indice.json');
        if (Array.isArray(idx?.campanas)) {
          const entrada = idx.campanas.find((c) => c && c.id === id);
          if (entrada) {
            entradaIndice = entrada;
            if (entrada.ruta) {
              ruta = entrada.ruta;
            }
          }
        }
      } catch (_) {}

      const doc = await leerDatos(ruta + '/campana.json');
      const defectos = validarCampana(doc);
      if (defectos.length > 0) {
        return { ok: false, texto: 'Los datos de la campaña no son válidos.' };
      }
      if (entradaIndice) {
        if (entradaIndice.titulo_provisional !== undefined) {
          doc.titulo_provisional = entradaIndice.titulo_provisional;
        }
        if (entradaIndice.misiones_redactadas !== undefined) {
          doc.misiones_redactadas = entradaIndice.misiones_redactadas;
        }
        if (entradaIndice.hay_anterior !== undefined) {
          doc.hay_anterior = entradaIndice.hay_anterior;
        }
      }
      return doc;
    } catch (err) {
      return { ok: false, texto: 'No se pudo cargar la campaña solicitada.' };
    }
  }

  async function libros() {
    const mapa = new Map();

    if (almacen && typeof almacen.listar === 'function') {
      try {
        const ids = (await almacen.listar('campanas')) ?? [];
        for (const id of ids) {
          try {
            const doc = await almacen.cargar('campanas', id);
            if (doc && doc.id) {
              mapa.set(doc.id, doc);
            }
          } catch (_) {}
        }
      } catch (_) {}
    }

    if (ficheros && typeof ficheros.listar === 'function' && typeof ficheros.leer === 'function') {
      try {
        const archivos = (await ficheros.listar('campanas')) ?? [];
        for (const arch of archivos) {
          const nombre = typeof arch === 'string' ? arch : (arch?.fichero ?? arch?.nombre);
          if (!nombre) continue;
          try {
            const raw = await ficheros.leer('campanas', nombre);
            const doc = typeof raw === 'string' ? JSON.parse(raw) : raw;
            const l = doc?.libro?.id ? doc.libro : (doc?.id ? doc : null);
            if (l && l.id) {
              mapaFicherosLibro.set(l.id, nombre);
              await restaurarPersonajesDeFichero(doc, l.id);
              if (!mapa.has(l.id)) {
                mapa.set(l.id, l);
                try { await almacen?.guardar?.('campanas', l.id, l); } catch (_) {}
              } else {
                const existente = mapa.get(l.id);
                const fechaFichero = l.modificado || l.creado || '';
                const fechaExistente = existente?.modificado || existente?.creado || '';
                if (fechaFichero > fechaExistente) {
                  mapa.set(l.id, l);
                  try { await almacen?.guardar?.('campanas', l.id, l); } catch (_) {}
                }
              }
            }
          } catch (_) {}
        }
      } catch (_) {}
    }

    const lista = Array.from(mapa.values());
    lista.sort((a, b) => {
      const fa = a?.modificado || a?.creado || '';
      const fb = b?.modificado || b?.creado || '';
      return fb.localeCompare(fa);
    });
    return lista;
  }

  async function crear(campanaId, nombre) {
    if (!campanaId || typeof campanaId !== 'string') {
      return { ok: false, texto: 'Identificador de campaña no válido.' };
    }
    try {
      const campanaDoc = await campana(campanaId);
      if (!campanaDoc || campanaDoc.ok === false) {
        return { ok: false, texto: 'No se encontró la campaña para crear el libro.' };
      }

      const existentes = [];
      if (almacen && typeof almacen.listar === 'function') {
        try {
          const ids = (await almacen.listar('campanas')) ?? [];
          existentes.push(...ids);
        } catch (_) {}
      }

      const fecha = obtenerFecha();
      const res = crearLibro({ campana: campanaDoc, nombre, fecha, existentes });
      if (!res.ok) {
        return { ok: false, motivo: res.motivo, texto: res.texto };
      }

      const nuevoLibro = res.libro;
      if (almacen && typeof almacen.guardar === 'function') {
        await almacen.guardar('campanas', nuevoLibro.id, nuevoLibro);
      }
      await guardarEnDisco(nuevoLibro, []);

      return { ok: true, libro: nuevoLibro };
    } catch (err) {
      return { ok: false, texto: err?.message || 'No se pudo crear el libro de campaña.' };
    }
  }

  async function libro(id) {
    if (!id || typeof id !== 'string') {
      return { ok: false, texto: 'Identificador de libro no válido.' };
    }
    try {
      const doc = await obtenerLibro(id);
      if (!doc) {
        return { ok: false, texto: 'No se encontró el libro de campaña solicitado.' };
      }
      return doc;
    } catch (err) {
      return { ok: false, texto: err?.message || 'No se pudo cargar el libro de campaña.' };
    }
  }

  async function personajes(libroId) {
    if (!libroId || typeof libroId !== 'string') return [];
    try {
      const personajesCampana = await obtenerPersonajesDeCampana(libroId);
      const libroDoc = await obtenerLibro(libroId);
      if (libroDoc) {
        const resReconciliar = logicaReconciliar(libroDoc, personajesCampana);
        if (resReconciliar.ok && JSON.stringify(resReconciliar.libro.heroes) !== JSON.stringify(libroDoc.heroes)) {
          if (almacen?.guardar) {
            await almacen.guardar('campanas', resReconciliar.libro.id, resReconciliar.libro);
          }
          await guardarEnDisco(resReconciliar.libro, personajesCampana);
        }
      }
      return personajesCampana;
    } catch (_) {
      return [];
    }
  }

  async function personajesDeCampana(libroId) {
    return personajes(libroId);
  }

  async function paqueteDeMision(libroId, orden) {
    if (!libroId || typeof libroId !== 'string') {
      return { ok: false, texto: 'Identificador de libro no válido.' };
    }
    try {
      const l = await obtenerLibro(libroId);
      if (!l) {
        return { ok: false, texto: 'No se encontró el libro de campaña.' };
      }

      const campanaDoc = await campana(l.campana_id);
      if (!campanaDoc || campanaDoc.ok === false) {
        return { ok: false, texto: 'No se encontró la campaña del libro.' };
      }

      const ordenObjetivo = Number.isInteger(orden) && orden >= 1 ? orden : l.actual;
      const m = (campanaDoc.misiones ?? []).find((x) => x && x.orden === ordenObjetivo);
      if (!m || !m.paquete) {
        return { ok: false, texto: `No se encontró la misión ${ordenObjetivo} en la campaña.` };
      }

      let rutaCampana = campanaDoc.id;
      try {
        const idx = await leerDatos('indice.json');
        if (Array.isArray(idx?.campanas)) {
          const ent = idx.campanas.find((c) => c && c.id === campanaDoc.id);
          if (ent?.ruta) rutaCampana = ent.ruta;
        }
      } catch (_) {}

      const paquete = await leerDatos(rutaCampana + '/' + m.paquete);
      return paquete;
    } catch (err) {
      return { ok: false, texto: 'No se pudo cargar el paquete de la misión.' };
    }
  }

  async function marcarLanzada(arg1, arg2, arg3) {
    let libroId, orden, partida;
    if (typeof arg1 === 'object' && arg1 !== null) {
      if (arg1.libroId || arg1.libro) {
        libroId = arg1.libroId || arg1.libro;
        orden = arg1.orden;
        partida = arg1.partida;
      } else if (arg1.id) {
        libroId = arg1.id;
        orden = typeof arg2 === 'object' ? arg2?.orden : arg2;
        partida = typeof arg2 === 'object' ? arg2?.partida : arg3;
      }
    } else {
      libroId = arg1;
      if (typeof arg2 === 'object' && arg2 !== null) {
        orden = arg2.orden;
        partida = arg2.partida;
      } else {
        orden = arg2;
        partida = arg3;
      }
    }

    if (!libroId || typeof libroId !== 'string') {
      return { ok: false, texto: 'Identificador de libro no válido.' };
    }

    try {
      const l = await obtenerLibro(libroId);
      if (!l) {
        return { ok: false, texto: 'No se encontró el libro de campaña.' };
      }

      const ordenNum = Number.isInteger(orden) ? orden : l.actual;
      const fecha = obtenerFecha();
      const res = logicaMarcarLanzada(l, { orden: ordenNum, partida, fecha });
      if (!res.ok) {
        return { ok: false, motivo: res.motivo, texto: res.texto };
      }

      if (almacen && typeof almacen.guardar === 'function') {
        await almacen.guardar('campanas', res.libro.id, res.libro);
      }
      await guardarEnDisco(res.libro);

      return { ok: true, libro: res.libro };
    } catch (err) {
      return { ok: false, texto: err?.message || 'No se pudo marcar la misión como lanzada.' };
    }
  }

  async function cancelarLanzamiento(libroId) {
    try {
      const l = await obtenerLibro(libroId);
      if (!l) return { ok: false, texto: 'No se encontró el libro de campaña.' };
      const res = logicaDeshacerLanzada(l, { fecha: obtenerFecha() });
      if (!res.ok) return { ok: false, motivo: res.motivo, texto: res.texto };
      if (almacen && typeof almacen.guardar === 'function') await almacen.guardar('campanas', res.libro.id, res.libro);
      await guardarEnDisco(res.libro);
      return { ok: true, libro: res.libro };
    } catch (err) {
      return { ok: false, texto: err?.message || 'No se pudo deshacer el lanzamiento de la misión.' };
    }
  }

  async function reiniciarMision(libroId) {
    try {
      const l = await obtenerLibro(libroId);
      if (!l) return { ok: false, texto: 'No se encontró el libro de campaña.' };
      const orden = l.actual;
      const partida = l.misiones?.find((m) => m.orden === orden)?.partida ?? null;
      const res = logicaDeshacerLanzada(l, { fecha: obtenerFecha(), motivo: 'reinicio' });
      if (!res.ok) return { ok: false, motivo: res.motivo, texto: res.texto };
      const candidatos = (l.heroes ?? []).filter((h) => h?.entrada === orden && heroeSinEstrenar(l, h.personaje));
      const quitados = [];
      for (const h of candidatos) {
        const p = await almacen?.cargar?.('personajes', h.personaje);
        quitados.push(p?.nombre || 'Héroe');
        await almacen?.borrar?.('personajes', h.personaje);
      }
      res.libro.heroes = (res.libro.heroes ?? []).filter((h) => !candidatos.some((c) => c.personaje === h.personaje));
      if (almacen && typeof almacen.guardar === 'function') await almacen.guardar('campanas', res.libro.id, res.libro);
      await guardarEnDisco(res.libro);
      if (partida && bus && typeof bus.emitir === 'function') {
        try {
          await bus.emitir('campana_mision_reiniciada', { libro: libroId, mision: orden, partida });
        } catch (_) {}
      }
      return { ok: true, libro: res.libro, quitados };
    } catch (_) {
      return { ok: false, texto: 'No se pudo reiniciar la misión. Inténtalo de nuevo.' };
    }
  }

  async function fotografiar(libroId, orden) {
    try {
      const l = await obtenerLibro(libroId);
      if (!l) return { ok: false, texto: 'No se encontró el libro de campaña.' };
      if (l.fase === 'jugando' && l.actual === orden) return { ok: true, libro: l };
      const personajes = [];
      for (const h of l.heroes ?? []) {
        const p = await almacen?.cargar?.('personajes', h.personaje);
        if (p) personajes.push(p);
      }
      const nuevo = tomarFoto(l, { mision: orden, personajes, fecha: obtenerFecha() });
      await almacen?.guardar?.('campanas', libroId, nuevo);
      await guardarEnDisco(nuevo, personajes);
      return { ok: true, libro: nuevo };
    } catch (_) {
      return { ok: false, texto: 'No se pudo guardar el inicio de la misión.' };
    }
  }

  async function volverAMision(libroId, mision) {
    try {
      const l = await obtenerLibro(libroId);
      if (!l) return { ok: false, texto: 'No se encontró el libro de campaña.' };
      const foto = (l.fotos ?? []).find((item) => item?.mision === mision);
      const res = volverAFoto(l, mision, { fecha: obtenerFecha() });
      if (!res.ok) return res;
      const partida = l.misiones?.find((item) => item?.orden === l.actual)?.partida ?? null;
      if (l.fase === 'jugando') {
        await bus?.emitir?.('campana_mision_reiniciada', { libro: libroId, mision: l.actual, partida });
      }
      const idsFoto = new Set((foto.personajes ?? []).map((p) => p?.id).filter(Boolean));
      for (const p of foto.personajes ?? []) {
        await almacen?.guardar?.('personajes', p.id, p);
        await bus?.emitir?.('personaje_cambiado', p);
      }
      const quitados = [];
      for (const p of await obtenerPersonajesDeCampana(libroId)) {
        if (!idsFoto.has(p.id)) {
          quitados.push(p.nombre || 'Héroe');
          await almacen?.borrar?.('personajes', p.id);
        }
      }
      await almacen?.guardar?.('campanas', libroId, res.libro);
      await guardarEnDisco(res.libro, foto.personajes ?? []);
      return { ok: true, libro: res.libro, quitados };
    } catch (_) {
      return { ok: false, texto: 'No se pudo volver a esa misión.' };
    }
  }

  async function quitarHeroe(libroId, personajeId) {
    try {
      const l = await obtenerLibro(libroId);
      if (!l) return { ok: false, texto: 'No se encontró el libro de campaña.' };
      if (l.fase === 'jugando') return { ok: false, texto: 'Primero reinicia o termina la misión en curso.' };
      const entrada = (l.heroes ?? []).find((h) => h?.personaje === personajeId);
      if (!entrada || entrada.estado !== ESTADOS_HEROE.ACTIVO) {
        return { ok: false, texto: 'Este héroe ya no está en la campaña.' };
      }
      const p = await almacen?.cargar?.('personajes', personajeId);
      const nombre = p?.nombre || 'Héroe';
      const fecha = obtenerFecha();
      // 15/12/2026 (pueblo y tiendas, fase 1): quien ya jugó no se borra; se RETIRA del libro
      // (deja de ir a misiones, pueblo y tiendas, y no cuenta como caído). Caso real: dos Syrus desde la M6.
      if (!heroeSinEstrenar(l, personajeId)) {
        const jugadas = (l.misiones ?? [])
          .filter((m) => m?.anotada === true && (m.participantes ?? []).includes(personajeId))
          .map((m) => m.orden).filter((n) => Number.isInteger(n) && n >= 1);
        const ultima = jugadas.length ? Math.max(...jugadas) : (Number.isInteger(l.actual) && l.actual > 1 ? l.actual - 1 : null);
        const nuevo = structuredClone(l);
        nuevo.modificado = fecha;
        const h = nuevo.heroes.find((x) => x?.personaje === personajeId);
        h.estado = ESTADOS_HEROE.RETIRADO;
        h.retiro = { mision: ultima, fecha };
        nuevo.historial = [...(nuevo.historial ?? []), { fecha, tipo: 'heroe_retirado', nota: `${nombre} se retira de la campaña.` }];
        // Su hoja pasa a «retirado» para que «¿Quién juega?» no la vuelva a proponer.
        if (p && typeof p === 'object') await almacen?.guardar?.('personajes', personajeId, { ...p, estado: 'retirado', modificado: fecha });
        await almacen?.guardar?.('campanas', libroId, nuevo);
        await guardarEnDisco(nuevo);
        return { ok: true, libro: nuevo, retirado: true };
      }
      const nuevo = structuredClone(l);
      nuevo.modificado = fecha;
      nuevo.heroes = (nuevo.heroes ?? []).filter((h) => h?.personaje !== personajeId);
      nuevo.historial = [...(nuevo.historial ?? []), { fecha, tipo: 'heroe_quitado', nota: `${nombre} sale de la campaña.` }];
      await almacen?.borrar?.('personajes', personajeId);
      await almacen?.guardar?.('campanas', libroId, nuevo);
      await guardarEnDisco(nuevo);
      return { ok: true, libro: nuevo };
    } catch (_) {
      return { ok: false, texto: 'No se pudo quitar al héroe de la campaña.' };
    }
  }

  async function recibirResultado(payload) {
    if (!payload || typeof payload !== 'object' || !payload.libro) {
      return { ok: false, texto: 'El resultado recibido no es válido.' };
    }

    try {
      const l = await obtenerLibro(payload.libro);
      if (!l) {
        return { ok: false, texto: 'No se encontró el libro de campaña para registrar el resultado.' };
      }

      const fecha = obtenerFecha();
      const res = logicaRecibirResultado(l, payload, { fecha });
      if (!res.ok) {
        return { ok: false, motivo: res.motivo, texto: res.texto };
      }

      if (almacen && typeof almacen.guardar === 'function') {
        await almacen.guardar('campanas', res.libro.id, res.libro);
      }
      await guardarEnDisco(res.libro);

      return { ok: true, libro: res.libro };
    } catch (err) {
      return { ok: false, texto: err?.message || 'No se pudo registrar el resultado de la misión.' };
    }
  }

  async function propuestaDePremios(libroId) {
    if (!libroId || typeof libroId !== 'string') {
      return { ok: false, texto: 'Identificador de libro no válido.' };
    }

    try {
      const l = await obtenerLibro(libroId);
      if (!l) {
        return { ok: false, texto: 'No se encontró el libro de campaña.' };
      }

      const pjs = await personajes(libroId);
      const res = logicaPropuestaDePremios({ libro: l, personajes: pjs, catalogo });
      return { ok: true, premios: res.premios, elegibles: res.elegibles };
    } catch (err) {
      return { ok: false, texto: err?.message || 'No se pudo generar la propuesta de premios.' };
    }
  }

  async function anotar(libroId, premios = []) {
    if (!libroId || typeof libroId !== 'string') {
      return { ok: false, texto: 'Identificador de libro no válido.' };
    }

    try {
      const l = await obtenerLibro(libroId);
      if (!l) {
        return { ok: false, texto: 'No se encontró el libro de campaña.' };
      }

      const pjs = await personajes(libroId);
      const fecha = obtenerFecha();
      const res = logicaAplicarFinDeMision({ libro: l, personajes: pjs, premios, catalogo, fecha });
      if (!res.ok) {
        return { ok: false, motivo: res.motivo, texto: res.texto };
      }

      if (almacen && typeof almacen.guardar === 'function') {
        for (const p of res.personajes ?? []) {
          await almacen.guardar('personajes', p.id, p);
          bus?.emitir?.('personaje_cambiado', p);
        }
        await almacen.guardar('campanas', res.libro.id, res.libro);
      } else if (bus && typeof bus.emitir === 'function') {
        for (const p of res.personajes ?? []) {
          bus.emitir('personaje_cambiado', p);
        }
      }

      await guardarEnDisco(res.libro, res.personajes);

      return { ok: true, libro: res.libro, personajes: res.personajes, eventos: res.eventos };
    } catch (err) {
      return { ok: false, texto: err?.message || 'No se pudo anotar la misión en el libro.' };
    }
  }

  async function pueblo(libroId) {
    if (!libroId || typeof libroId !== 'string') {
      return { ok: false, texto: 'Identificador de libro no válido.' };
    }

    try {
      const l = await obtenerLibro(libroId);
      if (!l) {
        return { ok: false, texto: 'No se encontró el libro de campaña.' };
      }

      const pjs = await personajes(libroId);
      const fecha = obtenerFecha();
      const res = logicaPasarPorPueblo({ libro: l, personajes: pjs, catalogo, fecha });
      if (!res.ok) {
        return { ok: false, motivo: res.motivo, texto: res.texto };
      }

      if (almacen && typeof almacen.guardar === 'function') {
        for (const p of res.personajes ?? []) {
          await almacen.guardar('personajes', p.id, p);
          bus?.emitir?.('personaje_cambiado', p);
        }
        await almacen.guardar('campanas', res.libro.id, res.libro);
      } else if (bus && typeof bus.emitir === 'function') {
        for (const p of res.personajes ?? []) {
          bus.emitir('personaje_cambiado', p);
        }
      }

      await guardarEnDisco(res.libro, res.personajes);

      return { ok: true, libro: res.libro, personajes: res.personajes, informe: res.informe };
    } catch (err) {
      return { ok: false, texto: err?.message || 'No se pudo realizar el paso por el pueblo.' };
    }
  }

  async function seguir(libroId) {
    if (!libroId || typeof libroId !== 'string') {
      return { ok: false, texto: 'Identificador de libro no válido.' };
    }

    try {
      const l = await obtenerLibro(libroId);
      if (!l) {
        return { ok: false, texto: 'No se encontró el libro de campaña.' };
      }

      if (l.fase === 'pueblo') {
        return await pueblo(libroId);
      }

      return { ok: true, libro: l, siguiente: siguienteMision(l) };
    } catch (err) {
      return { ok: false, texto: err?.message || 'No se pudo avanzar en la campaña.' };
    }
  }

  async function copiaAMisHeroes(libroId, personajeId) {
    if (!personajeId || typeof personajeId !== 'string') {
      return { ok: false, texto: 'Identificador de personaje no válido.' };
    }

    try {
      if (!almacen || typeof almacen.cargar !== 'function') {
        return { ok: false, texto: 'No hay almacenamiento disponible.' };
      }

      const pj = await almacen.cargar('personajes', personajeId);
      if (!pj) {
        return { ok: false, texto: 'No se encontró el personaje solicitado.' };
      }
      if (pj.estado === 'muerto') {
        return { ok: false, texto: 'No se puede copiar un personaje muerto a Mis héroes.' };
      }

      const copiaFn = personajesApi?.copiaFueraDeCampana ?? copiaFueraDeCampanaDefault;
      const existentes = (await almacen.listar('personajes')) ?? [];
      const fecha = obtenerFecha();
      const copia = copiaFn(pj, { existentes, fecha });

      await almacen.guardar('personajes', copia.id, copia);
      bus?.emitir?.('personaje_cambiado', copia);

      return { ok: true, personaje: copia, id: copia.id };
    } catch (err) {
      return { ok: false, texto: err?.message || 'No se pudo copiar el personaje.' };
    }
  }

  async function borrar(libroId) {
    if (!libroId || typeof libroId !== 'string') {
      return { ok: false, texto: 'Identificador de libro no válido.' };
    }

    try {
      const libroDoc = await obtenerLibro(libroId);
      if (!libroDoc) {
        return { ok: false, texto: 'No se encontró el libro de campaña a borrar.' };
      }

      if (almacen && typeof almacen.borrar === 'function') {
        try { await almacen.borrar('campanas', libroId); } catch (_) {}
        try {
          const ids = (await almacen.listar('personajes')) ?? [];
          const prefijo = 'campana:' + libroId;
          for (const id of ids) {
            try {
              const p = await almacen.cargar('personajes', id);
              if (p && p.origen === prefijo) {
                await almacen.borrar('personajes', id);
              }
            } catch (_) {}
          }
        } catch (_) {}
      }

      if (ficheros && typeof ficheros.borrar === 'function') {
        const nombreFichero = mapaFicherosLibro.get(libroId);
        if (nombreFichero) {
          try { await ficheros.borrar('campanas', nombreFichero); } catch (_) {}
          mapaFicherosLibro.delete(libroId);
        }
        if (typeof ficheros.listar === 'function' && typeof ficheros.leer === 'function') {
          try {
            const archivos = (await ficheros.listar('campanas')) ?? [];
            for (const arch of archivos) {
              const nombre = typeof arch === 'string' ? arch : (arch?.fichero ?? arch?.nombre);
              if (!nombre) continue;
              try {
                const raw = await ficheros.leer('campanas', nombre);
                const doc = typeof raw === 'string' ? JSON.parse(raw) : raw;
                const idDoc = doc?.libro?.id || doc?.id;
                if (idDoc === libroId) {
                  await ficheros.borrar('campanas', nombre);
                }
              } catch (_) {}
            }
          } catch (_) {}
        }
      }

      return { ok: true };
    } catch (err) {
      return { ok: false, texto: err?.message || 'No se pudo borrar la campaña.' };
    }
  }

  async function borrarPropia(id) {
    if (!id || typeof id !== 'string') {
      return { ok: false, texto: 'Identificador de campaña no válido.' };
    }
    try {
      const campanaDoc = await campana(id);
      if (!campanaDoc || campanaDoc.ok === false) {
        return { ok: false, texto: 'No se encontró la campaña solicitada.' };
      }
      if (campanaDoc.grupo !== 'mias') {
        return { ok: false, texto: 'Solo se pueden borrar campañas de tipo «Mía».' };
      }
      if (!propias || typeof propias.borrar !== 'function') {
        return { ok: false, texto: 'No hay conexión con el almacén de campañas propias.' };
      }
      const res = await propias.borrar(id);
      if (res && res.ok === false) {
        return { ok: false, texto: res.texto || res.mensaje || 'No se pudo borrar la campaña propia.' };
      }
      return { ok: true, borrada: true };
    } catch (err) {
      return { ok: false, texto: err?.message || 'No se pudo borrar la campaña propia.' };
    }
  }

  async function exportar(libroId) {
    if (!libroId || typeof libroId !== 'string') {
      return { ok: false, texto: 'Identificador de libro no válido.' };
    }

    try {
      const l = await obtenerLibro(libroId);
      if (!l) {
        return { ok: false, texto: 'No se encontró el libro de campaña a exportar.' };
      }

      const pjs = await personajes(libroId);
      const fecha = obtenerFecha();
      const sobre = exportarCampana({ libro: l, personajes: pjs, fecha });
      return sobre;
    } catch (err) {
      return { ok: false, texto: err?.message || 'No se pudo exportar la campaña.' };
    }
  }

  async function importar(sobre) {
    if (!sobre || typeof sobre !== 'object') {
      return { ok: false, texto: 'El sobre de campaña no es válido.' };
    }

    try {
      const res = importarCampana(sobre);
      if (!res.ok) {
        return { ok: false, motivo: res.motivo, texto: res.texto };
      }

      if (almacen && typeof almacen.guardar === 'function') {
        await almacen.guardar('campanas', res.libro.id, res.libro);
        for (const p of res.personajes ?? []) {
          await almacen.guardar('personajes', p.id, p);
          bus?.emitir?.('personaje_cambiado', p);
        }
      } else if (bus && typeof bus.emitir === 'function') {
        for (const p of res.personajes ?? []) {
          bus.emitir('personaje_cambiado', p);
        }
      }

      await guardarEnDisco(res.libro, res.personajes);

      return { ok: true, libro: res.libro, personajes: res.personajes };
    } catch (err) {
      return { ok: false, texto: err?.message || 'No se pudo importar la campaña.' };
    }
  }

  async function registrarHeroes(libroId, listaHeroes = [], opciones = {}) {
    if (!libroId || typeof libroId !== 'string') {
      return { ok: false, texto: 'Identificador de libro no válido.' };
    }

    try {
      const l = await obtenerLibro(libroId);
      if (!l) {
        return { ok: false, texto: 'No se encontró el libro de campaña.' };
      }

      const res = logicaRegistrarHeroes(l, listaHeroes, opciones);
      if (!res.ok) {
        return { ok: false, motivo: res.motivo, texto: res.texto };
      }

      if (almacen && typeof almacen.guardar === 'function') {
        await almacen.guardar('campanas', res.libro.id, res.libro);
      }
      await guardarEnDisco(res.libro);

      return { ok: true, libro: res.libro };
    } catch (err) {
      return { ok: false, texto: err?.message || 'No se pudieron registrar los héroes en el libro.' };
    }
  }

  async function comprarYVender(libroId, personajeId, cesta) {
    if (!libroId || typeof libroId !== 'string') {
      return { ok: false, texto: 'Identificador de libro no válido.' };
    }
    if (!personajeId || typeof personajeId !== 'string') {
      return { ok: false, texto: 'Identificador de personaje no válido.' };
    }

    try {
      const l = await obtenerLibro(libroId);
      if (!l) {
        return { ok: false, texto: 'No se encontró el libro de campaña.' };
      }

      if (l.fase === 'jugando') {
        return { ok: false, motivo: 'fuera_de_fase', texto: 'Con una misión en juego no se puede comprar.' };
      }

      // No reconciliar ni guardar nada antes de validar la cesta: cualquier
      // rechazo de la operación debe dejar almacén y disco intactos.
      const pjs = await obtenerPersonajesDeCampana(libroId);
      let p = pjs.find((x) => x && x.id === personajeId);

      if (!p) {
        let enAlmacen = null;
        if (almacen && typeof almacen.cargar === 'function') {
          try {
            enAlmacen = await almacen.cargar('personajes', personajeId);
          } catch (_) {}
        }
        if (!enAlmacen) {
          return { ok: false, motivo: 'personaje_no_encontrado', texto: 'No se encontró el personaje.' };
        }
        if (enAlmacen.origen !== 'campana:' + libroId) {
          return { ok: false, motivo: 'heroe_no_pertenece', texto: 'El héroe no pertenece a este libro de campaña.' };
        }
        p = enAlmacen;
      }

      if (p.origen !== 'campana:' + libroId) {
        return { ok: false, motivo: 'heroe_no_pertenece', texto: 'El héroe no pertenece a este libro de campaña.' };
      }

      const entradaLibro = Array.isArray(l.heroes)
        ? l.heroes.find((h) => h && h.personaje === personajeId)
        : null;

      if (p.muerto === true || p.estado === 'muerto' || entradaLibro?.estado === 'caido') {
        return { ok: false, motivo: 'personaje_muerto', texto: 'El héroe está muerto o no está activo en esta campaña.' };
      }

      if (entradaLibro && entradaLibro.estado !== 'activo') {
        return { ok: false, motivo: 'personaje_no_activo', texto: 'El héroe no está activo en esta campaña.' };
      }

      const fecha = obtenerFecha();
      const resCesta = aplicarCesta(p, cesta, catalogo, { fecha, campana: l.campana_id });
      if (!resCesta.ok) {
        return { ok: false, motivo: resCesta.motivo, texto: resCesta.texto };
      }
      // Cartas contadas: si otro héroe se llevó la última, no se guarda nada.
      const resCartas = comprobarExistencias(l, cesta, catalogo, pjs);
      if (!resCartas.ok) {
        const nombre = catalogo?.equipo?.[resCartas.ref]?.nombre ?? 'ese artículo';
        return { ok: false, motivo: resCartas.motivo, texto: resCartas.quedan > 0 ? `De ${nombre} solo quedan ${resCartas.quedan} en la tienda.` : `No quedan cartas de ${nombre} en la tienda.` };
      }

      const nuevoPersonaje = resCesta.personaje;
      const nuevosPersonajes = pjs.map((x) => (x.id === nuevoPersonaje.id ? nuevoPersonaje : x));
      if (!nuevosPersonajes.some((x) => x.id === nuevoPersonaje.id)) {
        nuevosPersonajes.push(nuevoPersonaje);
      }

      if (almacen && typeof almacen.guardar === 'function') {
        await almacen.guardar('personajes', nuevoPersonaje.id, nuevoPersonaje);
        bus?.emitir?.('personaje_cambiado', nuevoPersonaje);
      } else if (bus && typeof bus.emitir === 'function') {
        bus.emitir('personaje_cambiado', nuevoPersonaje);
      }

      await guardarEnDisco(l, nuevosPersonajes);

      return {
        ok: true,
        personaje: nuevoPersonaje,
        personajes: nuevosPersonajes,
        resumen: resCesta.resumen,
        eventos: resCesta.eventos,
      };
    } catch (err) {
      return { ok: false, texto: err?.message || 'No se pudo realizar la compra y venta en las tiendas.' };
    }
  }

  /** Enciende o apaga «Jugamos con cartas físicas» en esta campaña. */
  async function contarCartas(libroId, contar) {
    try {
      const l = await obtenerLibro(libroId);
      if (!l) return { ok: false, texto: 'No se encontró el libro de campaña.' };
      const nuevo = { ...l, cartas_contadas: contar === true };
      await almacen?.guardar?.('campanas', libroId, nuevo);
      await guardarEnDisco(nuevo);
      return { ok: true, libro: nuevo };
    } catch (_) {
      return { ok: false, texto: 'No se pudo guardar el cambio.' };
    }
  }

  async function heroeActivoDelLibro(libroDoc, personajeId, personajesCampana) {
    const entrada = Array.isArray(libroDoc?.heroes)
      ? libroDoc.heroes.find((heroe) => (heroe?.personaje ?? heroe?.id) === personajeId)
      : null;
    if (!entrada || entrada.estado !== 'activo') {
      return { ok: false, texto: 'Ese héroe no está activo en esta campaña.' };
    }
    let personaje = personajesCampana.find((candidato) => candidato?.id === personajeId) ?? null;
    if (!personaje && almacen?.cargar) {
      try { personaje = await almacen.cargar('personajes', personajeId); } catch (_) {}
    }
    if (!personaje) return { ok: false, texto: 'No se encontró al héroe.' };
    if (personaje.origen !== `campana:${libroDoc.id}`) {
      return { ok: false, texto: 'Ese héroe no pertenece a esta campaña.' };
    }
    if (personaje.muerto === true || personaje.estado === 'muerto') {
      return { ok: false, texto: 'Ese héroe ya no está activo en esta campaña.' };
    }
    return { ok: true, personaje };
  }

  function sustituirPersonajes(personajesCampana, cambios) {
    const porId = new Map(cambios.map((personaje) => [personaje.id, personaje]));
    const resultado = personajesCampana.map((personaje) => porId.get(personaje.id) ?? personaje);
    for (const personaje of cambios) {
      if (!resultado.some((existente) => existente.id === personaje.id)) resultado.push(personaje);
    }
    return resultado;
  }

  async function equiparEnPueblo(libroId, personajeId, ref, puesto, hueco) {
    if (typeof libroId !== 'string' || !libroId) return { ok: false, texto: 'No se encontró la campaña.' };
    if (typeof personajeId !== 'string' || !personajeId) return { ok: false, texto: 'No se encontró al héroe.' };
    try {
      const l = await obtenerLibro(libroId);
      if (!l) return { ok: false, texto: 'No se encontró el libro de campaña.' };
      if (l.fase === 'jugando') {
        return { ok: false, texto: 'Con una misión en juego no se puede cambiar el equipo.' };
      }
      const personajesCampana = await obtenerPersonajesDeCampana(libroId);
      const hallado = await heroeActivoDelLibro(l, personajeId, personajesCampana);
      if (!hallado.ok) return hallado;
      const res = cambiarPuesto(hallado.personaje, ref, puesto, catalogo, { fecha: obtenerFecha(), ...(hueco ? { hueco } : {}) });
      if (!res.ok) return res;

      const nuevosPersonajes = sustituirPersonajes(personajesCampana, [res.personaje]);
      await almacen?.guardar?.('personajes', res.personaje.id, res.personaje);
      bus?.emitir?.('personaje_cambiado', res.personaje);
      await guardarEnDisco(l, nuevosPersonajes);
      return {
        ok: true,
        personaje: res.personaje,
        personajes: nuevosPersonajes,
        cambios: res.cambios,
        texto: res.texto,
      };
    } catch (_) {
      return { ok: false, texto: 'No se pudo cambiar el equipo.' };
    }
  }

  async function cederObjeto(libroId, deId, aId, ref) {
    if (typeof libroId !== 'string' || !libroId) return { ok: false, texto: 'No se encontró la campaña.' };
    if (typeof deId !== 'string' || !deId || typeof aId !== 'string' || !aId) {
      return { ok: false, texto: 'No se encontró a uno de los héroes.' };
    }
    if (deId === aId) return { ok: false, texto: 'No puede darse un objeto a sí mismo.' };
    try {
      const l = await obtenerLibro(libroId);
      if (!l) return { ok: false, texto: 'No se encontró el libro de campaña.' };
      if (l.fase === 'jugando') {
        return { ok: false, texto: 'Con una misión en juego no se pueden entregar objetos.' };
      }
      const personajesCampana = await obtenerPersonajesDeCampana(libroId);
      const [origen, destino] = await Promise.all([
        heroeActivoDelLibro(l, deId, personajesCampana),
        heroeActivoDelLibro(l, aId, personajesCampana),
      ]);
      if (!origen.ok) return origen;
      if (!destino.ok) return destino;
      const res = logicaCederObjeto(origen.personaje, destino.personaje, ref, catalogo, { fecha: obtenerFecha() });
      if (!res.ok) return res;

      const nuevosPersonajes = sustituirPersonajes(personajesCampana, [res.de, res.a]);
      await almacen?.guardar?.('personajes', res.de.id, res.de);
      await almacen?.guardar?.('personajes', res.a.id, res.a);
      bus?.emitir?.('personaje_cambiado', res.de);
      bus?.emitir?.('personaje_cambiado', res.a);
      await guardarEnDisco(l, nuevosPersonajes);
      return { ok: true, de: res.de, a: res.a, personajes: nuevosPersonajes, texto: res.texto };
    } catch (_) {
      return { ok: false, texto: 'No se pudo entregar el objeto.' };
    }
  }

  function catalogoEquipo() {
    return catalogo;
  }

  let promesaDatosTiendas = null;
  async function datosTiendas() {
    if (!promesaDatosTiendas) {
      promesaDatosTiendas = (async () => {
        try {
          if (typeof leer !== 'function') {
            return { tiendas: {}, categorias: {} };
          }
          const url = new URL('../datos/tiendas.json', import.meta.url).href;
          const doc = await leer(url);
          if (doc && typeof doc === 'object') {
            return doc;
          }
          return { tiendas: {}, categorias: {} };
        } catch (_) {
          return { tiendas: {}, categorias: {} };
        }
      })();
    }
    return promesaDatosTiendas;
  }

  return {
    indice,
    campana,
    libros,
    crear,
    libro,
    personajes,
    personajesDeCampana,
    paqueteDeMision,
    marcarLanzada,
    cancelarLanzamiento,
    reiniciarMision,
    fotografiar,
    volverAMision,
    quitarHeroe,
    recibirResultado,
    propuestaDePremios,
    anotar,
    pueblo,
    seguir,
    copiaAMisHeroes,
    borrar,
    borrarPropia,
    exportar,
    importar,
    registrarHeroes,
    comprarYVender,
    contarCartas,
    equiparEnPueblo,
    cederObjeto,
    catalogoEquipo,
    datosTiendas,
    leerDatos,
  };
}

export const crearControlador = crearControladorCampanas;
