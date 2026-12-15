// Pieza «Base de datos» (A10, contrato basedatos@1): ver y añadir figuras, PNJ, muebles, trampas, hechizos, equipo y losetas.
import { crearCliente, ErrorBaseDatos } from './logica/cliente.js';
import { crearControlador } from './logica/controlador.js';
import { crearProveedorCatalogos } from './logica/proveedor_catalogos.js';
import { crearFuentes } from './logica/fuentes_mision.js';
import { dibujar } from './pantalla/vistas.js';

export const area = 'base_de_datos';

// A10b (decisión 137, contrato catalogos@1): esta pieza da al resto de la app el catálogo VIVO (kit + lo que edita el usuario). Es el MISMO
// objeto siempre y `refrescarCatalogos()` lo actualiza en sitio, así Personajes, Jugar y Campañas (que guardan la referencia al arrancar) lo ven al instante.
const proveedorCatalogos = crearProveedorCatalogos({ fetchFn: (...args) => globalThis.fetch(...args) }); // fetch se resuelve al usarlo (no al cargar el módulo)
export const catalogoExtracto = () => proveedorCatalogos.catalogoExtracto();
export const refrescarCatalogos = () => proveedorCatalogos.refrescar();

let cliente = null;
let controlador = null;
let inicializado = false;
let cartas = null;
let plantillasImagen = null;
let cargaPlantillas = null;

function cargarPlantillasImagen() {
  if (plantillasImagen) return Promise.resolve(plantillasImagen);
  if (!cargaPlantillas && typeof globalThis.fetch === 'function') {
    cargaPlantillas = Promise.resolve()
      .then(() => globalThis.fetch(new URL('./datos/peticion_imagen.json', import.meta.url).href))
      .then((r) => (r?.ok ? r.json() : null))
      .then((d) => { if (d && typeof d === 'object') plantillasImagen = d; return plantillasImagen; })
      .catch(() => null)
      .finally(() => { cargaPlantillas = null; });
  }
  return cargaPlantillas ?? Promise.resolve(null);
}

// Crea el cliente y el controlador y registra la pantalla en el núcleo.
export function iniciar(api, opciones = {}) {
  cartas = opciones.cartas ?? api?.cartas ?? null;
  if (cartas?.cargar) Promise.resolve(cartas.cargar()).catch(() => {});
  plantillasImagen = opciones.plantillasImagen ?? null;
  void cargarPlantillasImagen();
  cliente = opciones.cliente ?? crearCliente(opciones.clienteOpciones);
  controlador = crearControlador({
    cliente,
    alCambiarCatalogo: refrescarCatalogos,
    cartas,
    catalogoVivo: catalogoExtracto,
    fuentes: crearFuentes({ propias: api?.propias }),
    plantillasImagen: opciones.plantillasImagen ?? cargarPlantillasImagen,
  });
  inicializado = false;
  api?.registrarProveedor?.(area, 1, { montar });
  return controlador;
}

// Dibuja la pantalla en `raiz`; la primera vez carga los catálogos. Devuelve { desmontar }.
export function montar(raiz, ctx) {
  if (cartas?.cargar) Promise.resolve(cartas.cargar()).catch(() => {});
  void cargarPlantillasImagen();
  if (!inicializado) {
    inicializado = true;
    controlador.inicializar();
  }
  // La ficha enseña el nombre de otras piezas (hechizos, equipo, héroes) y no su código: usa el catálogo vivo de la app.
  let vivo = null;
  Promise.resolve(catalogoExtracto()).then((x) => { vivo = x; }).catch(() => {});
  const nombreDe = (catalogo, id) => vivo?.[catalogo]?.[id]?.nombre ?? null;
  const normalizarNombrePieza = (texto) => String(texto ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
  const nombreDePieza = (id) => {
    if (!vivo || id == null) return null;
    const buscado = String(id);
    for (const catalogo of Object.keys(vivo)) {
      const seccion = vivo[catalogo];
      if (!seccion || typeof seccion !== 'object') continue;
      if (Array.isArray(seccion)) {
        const encontrada = seccion.find((p) => p && String(p.id) === buscado);
        if (encontrada) return encontrada.nombre ?? null;
      } else if (seccion[buscado]) {
        return seccion[buscado].nombre ?? null;
      }
    }
    return null;
  };
  const piezaDeNombre = (texto) => {
    if (!vivo || texto == null) return null;
    const buscado = normalizarNombrePieza(texto);
    if (!buscado) return null;
    for (const catalogo of Object.keys(vivo)) {
      const seccion = vivo[catalogo];
      if (!seccion || typeof seccion !== 'object') continue;
      if (Array.isArray(seccion)) {
        for (const pieza of seccion) {
          if (pieza && normalizarNombrePieza(pieza.nombre ?? '') === buscado) return pieza.id ?? null;
        }
      } else {
        for (const [idPieza, pieza] of Object.entries(seccion)) {
          if (pieza && normalizarNombrePieza(pieza.nombre ?? '') === buscado) return idPieza;
        }
      }
    }
    return null;
  };
  const deps = { entradasDe: (catalogo) => cliente.entradas(catalogo), cartas, nombreDe, nombreDePieza, piezaDeNombre, ...(ctx?.dependencias ?? {}) };
  // «‹ Volver» de la barra de la app (decisión 142): primero cierra la ficha o el formulario; en la lista vuelve a la pantalla anterior.
  const bajaVolver = ctx?.registrarVolver?.(() => controlador.volverUnPaso());
  const pantalla = dibujar(raiz, controlador, deps);
  return {
    ...pantalla,
    desmontar() {
      if (typeof bajaVolver === 'function') bajaVolver();
      pantalla.desmontar();
    },
  };
}

// ---- Contrato catalogos@1 (04_DATOS\esquemas\CONTRATOS.md y 05_NUCLEO\contrato_nucleo.json: listarCatalogos, leerEntrada, guardarEntrada) ----
const clienteDe = () => (cliente ??= crearCliente());

/** Ids de los catálogos que sirve el servidor. */
export async function listarCatalogos() {
  const r = await clienteDe().catalogos();
  return (r?.catalogos ?? []).map((c) => c.id);
}

/** La entrada VIVA (kit + lo del usuario) o null. */
export async function leerEntrada(catalogo, id) {
  const vivo = await catalogoExtracto();
  return vivo?.[catalogo]?.[id] ?? null;
}

/** Valida como el validador del kit y guarda en la capa del usuario (nueva o edición). Devuelve la lista de errores: vacía = guardada. */
export async function guardarEntrada(catalogo, entrada) {
  const comoErrores = (e) => (Array.isArray(e?.errores) && e.errores.length > 0
    ? e.errores
    : [{ campo: '', tipo: e?.codigo ?? 'error', mensaje: e?.mensaje ?? 'No se pudo guardar.' }]);
  try {
    const cli = clienteDe();
    const modo = (await leerEntrada(catalogo, entrada?.id)) ? 'editar' : 'nueva';
    const v = await cli.validar(catalogo, { entrada, modo });
    if (v && v.valida === false) return comoErrores(v);
    await cli.guardar(catalogo, { entrada, modo });
    await refrescarCatalogos();
    return [];
  } catch (e) {
    return comoErrores(e);
  }
}

export { crearControlador, crearCliente, ErrorBaseDatos };
