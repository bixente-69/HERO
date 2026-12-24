// 07_JUGAR · punto de entrada de la pieza `jugar@1` (A7). El núcleo llama a iniciar(api) y, al abrir el área Jugar, a montar(raiz, ctx).
// Esta pieza usa el motor REAL (api.proveedor('motor', 1)) y la lógica de personajes (api.proveedor('personaje', 1)); no calcula reglas.
import { crearControlador } from './controlador/partida.js';
import { crearVigilanteDeVersion } from './controlador/version_cargada.js';
import { montarJugar } from './pantalla/jugar.js';
import { configurar } from './pantalla/textos.js';
import { formatearPartida, ordenarPartidas, configurarTitulos, tituloDeMision, humanizarId } from './controlador/lista_partidas.js';

export const area = 'jugar';
let controlador = null;
let opcionesPantalla = null;
let errorCarga = null;

async function leerPorFetch(url) {
  const respuesta = await fetch(url);
  if (!respuesta.ok) throw new Error(`No se pudo cargar ${url} (${respuesta.status}).`);
  return respuesta.json();
}
/** Igual, pero preguntando siempre al servidor: para saber qué versión hay ahora mismo. */
async function leerSinCache(url) {
  const respuesta = await fetch(url, { cache: 'no-store' });
  if (!respuesta.ok) throw new Error(`No se pudo cargar ${url} (${respuesta.status}).`);
  return respuesta.json();
}
const aqui = (ruta) => new URL(ruta, import.meta.url).href;

/** URL (mismo origen) de un fichero del catálogo del kit; null si la ruta no es segura o no es un texto. */
function urlDelKit(base, ruta) {
  if (typeof ruta !== 'string' || !ruta || ruta.includes('..') || ruta.includes('\\') || /^[a-z]+:/i.test(ruta)) return null;
  return base + ruta.replace(/^\/+/, '');
}

/**
 * iniciar(api, opciones): opciones (todas opcionales, para pruebas): `leer(url)→json`, `importar(url)→módulo`,
 * `motor`, `personajes` (módulos ya cargados), `ahora`, `nuevoId`.
 */
export async function iniciar(api, opciones = {}) {
  controlador = null;
  errorCarga = null;
  try {
    await arrancar(api, opciones);
  } catch (error) {
    controlador = null;
    errorCarga = error?.message ?? String(error);
  }
}

async function arrancar(api, opciones) {
  try { await api?.graficos?.cargar?.(); } catch (_) {}
  const leer = opciones.leer ?? leerPorFetch;
  const leerVersion = opciones.leer ?? leerSinCache;
  const comprobarVersion = crearVigilanteDeVersion(() => leerVersion(aqui('../05_NUCLEO/datos/version.json')));
  const importar = opciones.importar ?? ((url) => import(url));
  const motor = opciones.motor ?? api?.proveedor?.('motor', 1) ?? await importar(aqui('../03_MOTOR/index.js'));
  const personajes = opciones.personajes ?? api?.proveedor?.('personaje', 1) ?? await importar(aqui('../06_PERSONAJES/index.js'));
  const [efectos, habilidades, frases, titulos, lista, estiloTablero, accesosJugar] = await Promise.all([
    leer(aqui('../03_MOTOR/datos/efectos_motor.json')),
    leer(aqui('../03_MOTOR/datos/habilidades_motor.json')),
    leer(aqui('./datos/frases.json')),
    leer(aqui('./datos/titulos.json')).catch(() => ({})),
    leer(aqui('./datos/paquetes.json')).catch(() => ({ paquetes: [] })),
    leer(aqui('./datos/tablero_estilo.json')).catch(() => null),
    leer(aqui('./datos/accesos_jugar.json')).catch(() => ({ inventar: null })),
  ]);
  configurar(frases);
  configurarTitulos(titulos);
  const ajustes = api?.ajustes?.obtener?.() ?? {};
  controlador = crearControlador({
    motor,
    personajes,
    solapamiento: { efectos, habilidades },
    almacen: api?.almacen,
    bus: api?.bus,
    ficheros: opciones.ficheros ?? api?.ficheros,
    ahora: opciones.ahora,
    nuevoId: opciones.nuevoId,
    comprobarVersion,
    escenas: ajustes.escenas_combate !== false,
    catalogoApp: () => personajes?.controladorActual?.()?.catalogo?.() ?? null,
    // Campo misión 4: al continuar, completar el objetivo con lo que diga la misión de la campaña (arcones a la escalera)
    campanas: () => {
      if (typeof opciones.campanas === 'function') return opciones.campanas();
      if (opciones.campanas) return opciones.campanas;
      try { return api?.proveedor?.('campanas', 1) ?? null; } catch (_) { return null; }
    },
  });
  if (api?.bus && typeof api.bus.escuchar === 'function') {
    api.bus.escuchar('campana_mision_reiniciada', async (payload) => {
      try {
        if (payload?.partida) await controlador?.borrarPartida?.(payload.partida);
      } catch (_) {}
    });
  }
  const ejemplos = Array.isArray(lista?.paquetes) ? lista.paquetes : [];
  const ficherosObj = opciones.ficheros ?? api?.ficheros ?? null;
  opcionesPantalla = {
    urlGrafico: (nombre) => api?.graficos?.grafico?.(nombre) ?? null,
    async listarPaquetes() {
      const resultado = [];
      const idsVistos = new Set();
      for (const p of ejemplos) {
        if (!p?.id || idsVistos.has(p.id)) continue;
        idsVistos.add(p.id);
        resultado.push({
          id: p.id,
          titulo: tituloDeMision({ paquete: p, id: p.id, titulos }),
          heroes: p.heroes,
          dificultad: p.dificultad,
          tipo: p.tipo,
        });
      }
      try {
        for (const id of (await api?.almacen?.listar?.('paquetes')) ?? []) {
          if (idsVistos.has(id)) continue;
          const doc = await api.almacen.cargar('paquetes', id);
          if (doc?.id) {
            idsVistos.add(doc.id);
            resultado.push({
              id: doc.id,
              titulo: tituloDeMision({ paquete: doc, id: doc.id, titulos }),
              heroes: doc.peticion?.heroes?.length ?? (Array.isArray(doc.heroes) ? doc.heroes.length : (Number(doc.heroes) || 4)),
              dificultad: doc.peticion?.dificultad ?? doc.dificultad ?? null,
              tipo: doc.peticion?.tipo ?? doc.tipo ?? null,
            });
          }
        }
      } catch { /* sin almacén: solo los ejemplos */ }
      if (typeof ficherosObj?.listar === 'function' && typeof ficherosObj?.leer === 'function') {
        try {
          const archivos = (await ficherosObj.listar('misiones')) ?? [];
          for (const arch of archivos) {
            const nombreFichero = typeof arch === 'string' ? arch : (arch?.fichero ?? arch?.nombre);
            if (!nombreFichero) continue;
            try {
              const contenido = await ficherosObj.leer('misiones', nombreFichero);
              const doc = typeof contenido === 'string' ? JSON.parse(contenido) : contenido;
              if (doc?.id && !idsVistos.has(doc.id)) {
                idsVistos.add(doc.id);
                resultado.push({
                  id: doc.id,
                  titulo: tituloDeMision({ paquete: doc, id: doc.id, titulos }),
                  heroes: doc.peticion?.heroes?.length ?? (Array.isArray(doc.heroes) ? doc.heroes.length : (Number(doc.heroes) || 4)),
                  dificultad: doc.peticion?.dificultad ?? doc.dificultad ?? null,
                  tipo: doc.peticion?.tipo ?? doc.tipo ?? null,
                  archivo: nombreFichero,
                });
              }
            } catch { /* ignorar fichero no legible */ }
          }
        } catch { /* sin ficheros */ }
      }
      return resultado;
    },
    async cargarPaquete(id) {
      const ejemplo = ejemplos.find((p) => p.id === id);
      if (ejemplo) return leer(aqui(ejemplo.archivo));
      try {
        const doc = await api?.almacen?.cargar?.('paquetes', id);
        if (doc) return doc;
      } catch (_) {}
      if (typeof ficherosObj?.listar === 'function' && typeof ficherosObj?.leer === 'function') {
        try {
          const archivos = (await ficherosObj.listar('misiones')) ?? [];
          for (const arch of archivos) {
            const nombreFichero = typeof arch === 'string' ? arch : (arch?.fichero ?? arch?.nombre);
            if (!nombreFichero) continue;
            try {
              const contenido = await ficherosObj.leer('misiones', nombreFichero);
              const doc = typeof contenido === 'string' ? JSON.parse(contenido) : contenido;
              if (doc?.id === id) return doc;
            } catch (_) {}
          }
        } catch (_) {}
      }
      throw new Error('Paquete no encontrado');
    },
    ficheros: ficherosObj,
    dibujarCarta: typeof personajes?.dibujarCarta === 'function' ? personajes.dibujarCarta : undefined,
    dibujarCartaCompacta: typeof personajes?.dibujarCartaCompacta === 'function' ? personajes.dibujarCartaCompacta : undefined,
    dibujarResumenHeroe: typeof personajes?.dibujarResumenHeroe === 'function' ? personajes.dibujarResumenHeroe : undefined,
    dibujarPanelCreacion: typeof personajes?.dibujarPanelCreacion === 'function' ? personajes.dibujarPanelCreacion : undefined,
    resumenBaseHeroe: (ref) => personajes?.controladorActual?.()?.resumenBase?.(ref) ?? null,
    catalogoApp: () => personajes?.controladorActual?.()?.catalogo?.() ?? null,
    modoDadosPorDefecto: api?.ajustes?.obtener?.()?.dados_heroes === 'app' ? 'app' : 'mesa',
    navegar: api?.navegar ? (areaDestino) => api.navegar(areaDestino) : undefined,
    // A8a: las imágenes del kit (catálogo e iconos del generador) las sirve 05_NUCLEO/servidor.mjs en solo lectura.
    urlMiniatura: (ruta) => urlDelKit(estiloTablero?.ruta_catalogos ?? '/HERO/catalogos/', ruta),
    urlIcono: (nombre) => (typeof nombre === 'string' && Array.isArray(estiloTablero?.iconos) && estiloTablero.iconos.includes(nombre)
      ? `${estiloTablero.ruta_iconos ?? '/HERO/generador/icons/'}${nombre}.png` : null),
    estiloTablero: estiloTablero ?? null,
    frases,
    titulos,
    accesosJugar,
    // A8g · Campañas: proveedor para obtener libro y paquete de misión
    // Ruta en modo campaña: nueva/campana/<libro_id>/<orden> (#jugar/nueva/campana/<libro_id>/<orden>)
    campanas: typeof opciones.campanas === 'function' ? opciones.campanas : (opciones.campanas ? () => opciones.campanas : (() => { try { return api?.proveedor?.('campanas', 1) ?? null; } catch (_) { return null; } })),
  };
}

export function montar(raiz, ctx) {
  if (controlador) {
    const opciones = {
      ...(opcionesPantalla ?? {}),
      parametros: () => ctx?.parametros?.() ?? {},
      navegar: (destino, parametros) => ctx?.navegar?.(destino, parametros),
      fijarRuta: (destino, sub) => ctx?.fijarRuta?.(destino, sub),
    };
    return montarJugar(raiz, { controlador, ctx, opciones });
  }
  const parrafo = raiz.ownerDocument.createElement('p');
  parrafo.setAttribute('data-jugar', 'sin-datos');
  parrafo.textContent = errorCarga ? 'No se pudieron cargar los datos del juego.' : 'La pantalla de juego no está iniciada.';
  raiz.append(parrafo);
  return { desmontar() { raiz.replaceChildren(); } };
}

export function controladorActual() { return controlador; }

/** Resumen ligero consumido por el paso 2 del núcleo. */
export async function resumenPartidas() {
  if (!controlador?.listarPartidas) return { n: 0, ultima: null };
  const partidas = await controlador.listarPartidas();
  const ordenadas = ordenarPartidas(Array.isArray(partidas) ? partidas : []);
  const reciente = ordenadas[0];
  const ultima = reciente ? formatearPartida(reciente) : null;
  return {
    n: ordenadas.length,
    ultima: ultima ? { nombre: ultima.nombre, ronda: Number(reciente?.ronda ?? 0) } : null,
  };
}
