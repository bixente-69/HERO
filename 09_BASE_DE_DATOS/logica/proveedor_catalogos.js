/**
 * Proveedor de catálogos VIVOS (A10b, contrato catalogos@1).
 * Guarda UN objeto `{ [catalogo]: { [id]: entrada } }` con el catálogo del kit más lo que el usuario edita; siempre el mismo objeto,
 * que `refrescar()` actualiza EN SITIO para que quien guardó la referencia al arrancar (Personajes, Jugar, Campañas) vea lo nuevo.
 * Base de la versión de Gemini (J1, 30/11/2026); la ronda de arreglo la hizo Claude (Gemini dejó de responder): `async`, carga y refresco
 * separados, refrescos desordenados y ids como `__proto__`.
 */
export function crearProveedorCatalogos({ fetchFn = globalThis.fetch, base = '', excluir = ['historias', 'losetas'] } = {}) {
  let catalogo = null;      // el objeto vivo (misma identidad siempre)
  let cargaInicial = null;  // promesa de la primera carga en curso
  let pedidos = 0;          // número de refrescos pedidos
  let aplicado = 0;         // el más reciente de los refrescos ya aplicados

  // Un id del usuario no puede ser `__proto__` (asignarlo cambiaría el prototipo): se salta.
  const idValido = (id) => typeof id === 'string' && id !== '' && id !== '__proto__';

  async function pedirJson(url) {
    const respuesta = await fetchFn(url, { cache: 'no-cache' });
    if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);
    const tipo = respuesta.headers?.get?.('content-type') ?? '';
    if (!tipo.toLowerCase().includes('application/json')) throw new Error('respuesta no JSON');
    return respuesta.json();
  }

  /** Pide TODO al servidor y devuelve el objeto nuevo; si cualquier petición falla, lanza (nada se aplica a medias). */
  async function obtenerDatos() {
    const lista = await pedirJson(`${base}/api/basedatos`);
    if (!Array.isArray(lista?.catalogos)) throw new Error('lista de catálogos inválida');
    const ids = lista.catalogos.map((c) => c?.id).filter((id) => idValido(id) && !excluir.includes(id));
    const piezas = await Promise.all(ids.map(async (id) => {
      const datos = await pedirJson(`${base}/catalogos/catalogo_${encodeURIComponent(id)}.json`);
      if (!Array.isArray(datos?.entradas)) throw new Error(`catálogo ${id} inválido`);
      const entradas = {};
      for (const entrada of datos.entradas) {
        if (idValido(entrada?.id)) entradas[entrada.id] = entrada;
      }
      return [id, entradas];
    }));
    const nuevo = {};
    for (const [id, entradas] of piezas) nuevo[id] = entradas;
    return nuevo;
  }

  /** Actualiza `destino` en sitio (conserva su identidad y la de cada catálogo que siga existiendo). Síncrono: todo de golpe. */
  function aplicarEnSitio(destino, origen) {
    for (const id of Object.keys(destino)) {
      if (!Object.hasOwn(origen, id)) delete destino[id];
    }
    for (const id of Object.keys(origen)) {
      if (!Object.hasOwn(destino, id)) { destino[id] = origen[id]; continue; }
      const actuales = destino[id];
      const nuevas = origen[id];
      for (const entrada of Object.keys(actuales)) {
        if (!Object.hasOwn(nuevas, entrada)) delete actuales[entrada];
      }
      for (const entrada of Object.keys(nuevas)) actuales[entrada] = nuevas[entrada];
    }
  }

  function cargarPrimeraVez() {
    if (!cargaInicial) {
      cargaInicial = obtenerDatos()
        .then((datos) => { if (catalogo === null) catalogo = datos; return catalogo; })
        .catch(() => null)
        .then((resultado) => { cargaInicial = null; return resultado; });
    }
    return cargaInicial;
  }

  /** El catálogo vivo (siempre el mismo objeto) o `null` si no se pudo cargar (las piezas usan entonces su respaldo). */
  async function catalogoExtracto() {
    return catalogo ?? cargarPrimeraVez();
  }

  /** Vuelve a pedir todo y lo aplica en sitio, de golpe y solo si todo salió bien. Nunca lanza. */
  async function refrescar() {
    const mio = ++pedidos;
    try {
      const datos = await obtenerDatos();
      if (catalogo === null) {
        catalogo = datos;
        aplicado = mio;
      } else if (mio > aplicado) {
        aplicarEnSitio(catalogo, datos); // un refresco más antiguo que otro ya aplicado no pisa lo más reciente
        aplicado = mio;
      }
      return { ok: true };
    } catch (error) {
      return { ok: false, error: String(error?.message ?? error).slice(0, 200) };
    }
  }

  return { catalogoExtracto, refrescar };
}
