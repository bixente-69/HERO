import { camposDesdeEsquema, valoresDe, construirEntrada, camposActivos, avisosPrevios, codigoDesdeNombre } from './formulario_esquema.js';
import { filtrarEntradas, resumenFiltros } from './filtros.js';
import { erroresPorCampo, fraseErrorImpresion } from './errores.js';
import { TEXTOS } from '../pantalla/textos.js';
import { imprimirHoja } from '../pantalla/imprimir_hoja.js';
import { cartasDeMisiones } from './cartas_mision.js';
import { construirPeticion } from './peticion_imagen.js';

// Clona defensivamente un estado para garantizar que no pueda ser mutado externamente por los oyentes.
function clonarEstado(e) {
  if (!e || typeof e !== 'object') return e;
  const copia = { ...e };

  if (Array.isArray(copia.catalogos)) {
    copia.catalogos = copia.catalogos.map((c) => ({ ...c }));
  }
  if (copia.meta && typeof copia.meta === 'object') {
    copia.meta = { ...copia.meta };
  }
  if (Array.isArray(copia.entradas)) {
    copia.entradas = copia.entradas.map((ent) => ({ ...ent }));
  }
  if (Array.isArray(copia.entradasFiltradas)) {
    copia.entradasFiltradas = copia.entradasFiltradas.map((ent) => ({ ...ent }));
  }
  if (copia.filtros && typeof copia.filtros === 'object') {
    copia.filtros = { ...copia.filtros };
  }
  if (copia.resumenFiltros && typeof copia.resumenFiltros === 'object') {
    copia.resumenFiltros = {
      ...copia.resumenFiltros,
      expansiones: Array.isArray(copia.resumenFiltros.expansiones)
        ? copia.resumenFiltros.expansiones.map((x) => ({ ...x }))
        : [],
      juegos: { ...(copia.resumenFiltros.juegos ?? {}) },
      capas: { ...(copia.resumenFiltros.capas ?? {}) }
    };
  }
  if (copia.entradaSeleccionada && typeof copia.entradaSeleccionada === 'object') {
    copia.entradaSeleccionada = { ...copia.entradaSeleccionada };
  }
  if (Array.isArray(copia.campos)) {
    copia.campos = copia.campos.map((c) => ({ ...c }));
  }
  if (Array.isArray(copia.grupos)) {
    copia.grupos = [...copia.grupos];
  }
  if (Array.isArray(copia.camposActivos)) {
    copia.camposActivos = copia.camposActivos.map((c) => ({ ...c }));
  }
  if (copia.valores && typeof copia.valores === 'object') {
    copia.valores = { ...copia.valores };
    for (const [k, v] of Object.entries(copia.valores)) {
      if (Array.isArray(v)) {
        copia.valores[k] = [...v];
      } else if (v && typeof v === 'object') {
        copia.valores[k] = { ...v };
      }
    }
  }
  if (copia.base && typeof copia.base === 'object') {
    copia.base = { ...copia.base };
  }
  if (Array.isArray(copia.avisos)) {
    copia.avisos = copia.avisos.map((a) => ({ ...a }));
  }
  if (copia.errores && typeof copia.errores === 'object') {
    copia.errores = { ...copia.errores };
    for (const [k, lista] of Object.entries(copia.errores)) {
      if (Array.isArray(lista)) {
        copia.errores[k] = lista.map((err) => ({ ...err }));
      }
    }
  }
  if (Array.isArray(copia.marcadas)) copia.marcadas = [...copia.marcadas];
  if (copia.impresion && typeof copia.impresion === 'object') copia.impresion = { ...copia.impresion };
  if (copia.imagenes && typeof copia.imagenes === 'object') copia.imagenes = { ...copia.imagenes };

  return copia;
}

// Crea el controlador de la pantalla de base de datos orquestando flujos, formularios y sincronización.
export function crearControlador({ cliente, alCambiarCatalogo, cartas, imprimir = imprimirHoja, catalogoVivo, fuentes, plantillasImagen } = {}) {
  let estado = {
    fase: 'cargando',
    disponible: true,
    catalogos: [],
    catalogoActivo: null,
    meta: null,
    entradas: [],
    entradasFiltradas: [],
    filtros: {
      texto: '',
      expansion: '',
      juego: '',
      capa: 'todo'
    },
    resumenFiltros: {
      total: 0,
      kit: 0,
      usuario: 0,
      expansiones: [],
      juegos: { deshero: 0, herodes: 0 },
      capas: { kit: 0, usuario: 0 }
    },
    entradaSeleccionada: null,
    modoFormulario: null,
    campos: [],
    grupos: [],
    camposActivos: [],
    valores: {},
    base: null,
    avisos: [],
    errores: {},
    valido: null,
    guardando: false,
    validando: false,
    hayAnterior: false,
    borrandoId: null,
    subiendoMiniatura: false,
    mensajeExito: null,
    error: null,
    visorAbierto: false,
    imagenCarta: { guardando: false, resultado: '', error: '', url: '' },
    imagenes: { ocupado: false, pendiente: null, mensaje: '', error: '', puedeDeshacer: false, peticion: '' },
    marcadas: [],
    impresion: { abierta: false, alcance: 'filtro', copias: 1, imprimiendo: false, resultado: '', error: '' }
  };

  const oyentes = new Set();
  let peticionActual = 0;
  let peticionMision = 0;
  let imagenPendiente = null;
  let plantillasCache = plantillasImagen && typeof plantillasImagen === 'object' ? plantillasImagen : null;
  let cargaPlantillas = null;

  // El «Deshacer» de imágenes anula el último cambio, sea de la ficha que sea: solo se ofrece en la ficha donde se hizo.
  let fichaCambiada = '';
  const imagenesLimpio = (id = '') => ({
    ocupado: false,
    pendiente: null,
    mensaje: '',
    error: '',
    puedeDeshacer: Boolean(id) && fichaCambiada === `${estado.catalogoActivo}/${id}`,
    peticion: ''
  });

  async function leerPlantillasPorDefecto() {
    const url = new URL('../datos/peticion_imagen.json', import.meta.url);
    if (url.protocol === 'file:') {
      try {
        const { readFile } = await import('node:fs/promises');
        return JSON.parse(await readFile(url, 'utf8'));
      } catch { /* sigue al respaldo con fetch */ }
    }
    if (typeof globalThis.fetch === 'function') {
      try {
        const resp = await globalThis.fetch(url.href);
        if (resp?.ok) return await resp.json();
      } catch { /* sin plantillas disponibles */ }
    }
    return null;
  }

  async function obtenerPlantillas() {
    if (plantillasCache) return plantillasCache;
    if (!cargaPlantillas) {
      cargaPlantillas = Promise.resolve()
        .then(() => (typeof plantillasImagen === 'function' ? plantillasImagen() : leerPlantillasPorDefecto()))
        .then((datos) => {
          if (datos && typeof datos === 'object') plantillasCache = datos;
          return plantillasCache;
        })
        .catch(() => null)
        .finally(() => { cargaPlantillas = null; });
    }
    return cargaPlantillas;
  }

  // Notifica el nuevo estado a todos los observadores registrados entregando copias defensivas.
  function emitir(nuevoParcial) {
    estado = clonarEstado({ ...estado, ...nuevoParcial });
    const paraOyentes = clonarEstado(estado);
    for (const fn of [...oyentes]) {
      try {
        fn(paraOyentes);
      } catch (_) {}
    }
    return estado;
  }

  // Suscribe una función observadora devolviendo el método de cancelación de la suscripción.
  function suscribir(fn) {
    if (typeof fn === 'function') {
      oyentes.add(fn);
      fn(clonarEstado(estado));
    }
    return () => {
      oyentes.delete(fn);
    };
  }

  // Devuelve una copia serializable del estado interno actual.
  function obtenerEstado() {
    return clonarEstado(estado);
  }

  // Recarga las entradas del catálogo activo desde el servidor manteniendo los filtros aplicados.
  async function recargarEntradas(catId = estado.catalogoActivo) {
    if (!cliente || !catId) return;
    try {
      const resp = await cliente.entradas(catId);
      const entradas = Array.isArray(resp?.entradas) ? resp.entradas : (Array.isArray(resp) ? resp : []);
      const entradasFiltradas = filtrarEntradas(entradas, estado.filtros);
      const resumen = resumenFiltros(entradas);

      emitir({
        entradas,
        entradasFiltradas,
        resumenFiltros: resumen
      });
    } catch (err) {
      emitir({ error: err.mensaje || TEXTOS.errorGeneral });
    }
  }

  // Selecciona un catálogo, carga sus metadatos declarativos y sincroniza sus entradas iniciales.
  async function seleccionarCatalogo(catId) {
    if (!cliente || !catId) return;
    const seq = ++peticionActual;
    emitir({ fase: 'cargando', catalogoActivo: catId, error: null, mensajeExito: null });

    try {
      const catInfo = (estado.catalogos || []).find((c) => c.id === catId);
      let meta = catInfo?._meta ?? catInfo ?? {};
      if (['hechizos', 'equipo'].includes(catId) && typeof cliente.metaCatalogo === 'function') {
        try {
          const completa = await cliente.metaCatalogo(catId);
          if (completa) meta = { ...meta, ...completa };
        } catch (_) { /* la ficha sigue funcionando sin la regla ampliada */ }
      }
      const resp = await cliente.entradas(catId);
      if (seq !== peticionActual) return;

      const entradas = Array.isArray(resp?.entradas) ? resp.entradas : (Array.isArray(resp) ? resp : []);
      const { campos, grupos } = camposDesdeEsquema(meta, entradas);
      const filtrosLimpios = { texto: '', expansion: '', juego: '', capa: 'todo' };
      const entradasFiltradas = filtrarEntradas(entradas, filtrosLimpios);
      const resumen = resumenFiltros(entradas);

      emitir({
        fase: 'listado',
        catalogoActivo: catId,
        meta,
        campos,
        grupos,
        entradas,
        entradasFiltradas,
        filtros: filtrosLimpios,
        resumenFiltros: resumen,
        entradaSeleccionada: null,
        modoFormulario: null,
        borrandoId: null,
        error: null,
        marcadas: [],
        impresion: { ...estado.impresion, abierta: false },
        visorAbierto: false,
        imagenCarta: { guardando: false, resultado: '', error: '', url: '' },
        imagenes: imagenesLimpio()
      });
      imagenPendiente = null;
    } catch (err) {
      if (seq !== peticionActual) return;
      emitir({
        fase: 'error',
        error: err.mensaje || TEXTOS.errorGeneral
      });
    }
  }

  // Inicializa el controlador cargando el catálogo disponible y seleccionando la primera pestaña.
  async function inicializar() {
    if (!cliente) return;
    void obtenerPlantillas();
    const seq = ++peticionActual;
    emitir({ fase: 'cargando', error: null });

    try {
      const infoEstado = await cliente.estado();
      if (seq !== peticionActual) return;

      if (!infoEstado?.disponible) {
        emitir({
          disponible: false,
          fase: 'listado',
          error: infoEstado?.mensaje || TEXTOS.sinServidor
        });
        return;
      }

      const respCatalogos = await cliente.catalogos();
      if (seq !== peticionActual) return;

      const lista = Array.isArray(respCatalogos?.catalogos)
        ? respCatalogos.catalogos
        : (Array.isArray(respCatalogos) ? respCatalogos : []);

      emitir({ catalogos: lista, disponible: true });

      const primerEditable = lista.find((c) => c.editable !== false) || lista[0];
      if (primerEditable?.id) {
        await seleccionarCatalogo(primerEditable.id);
      } else {
        emitir({ fase: 'listado', error: TEXTOS.sinCatalogos });
      }
    } catch (err) {
      if (seq !== peticionActual) return;
      emitir({
        fase: 'error',
        error: err.mensaje || TEXTOS.errorGeneral
      });
    }
  }

  // Actualiza los criterios de filtro y recalcula la lista visible y el resumen agregado.
  function fijarFiltro(parcial = {}) {
    const nuevosFiltros = { ...estado.filtros, ...parcial };
    const entradasFiltradas = filtrarEntradas(estado.entradas, nuevosFiltros);
    const resumen = resumenFiltros(estado.entradas);

    emitir({
      filtros: nuevosFiltros,
      entradasFiltradas,
      resumenFiltros: resumen
    });
  }

  function marcar(id, marcada = true) {
    const conjunto = new Set(estado.marcadas ?? []);
    if (marcada) conjunto.add(id); else conjunto.delete(id);
    emitir({ marcadas: [...conjunto] });
  }

  function quitarMarcas() { emitir({ marcadas: [] }); }
  function abrirVisor() { emitir({ visorAbierto: true }); }
  function cerrarVisor() { emitir({ visorAbierto: false }); }

  function abrirImpresion(alcance = estado.fase === 'ficha' ? 'ficha' : ((estado.marcadas?.length ?? 0) ? 'marcadas' : 'filtro')) {
    emitir({ impresion: { ...estado.impresion, abierta: true, alcance, copias: 1, imprimiendo: false, resultado: '', error: '' } });
  }

  function cerrarImpresion() {
    emitir({ impresion: { ...estado.impresion, abierta: false, error: '', resultado: '' } });
  }

  async function configurarImpresion(parcial = {}) {
    const max = cartas?.formato?.()?.limites?.copias_max ?? 1;
    const copias = parcial.copias === undefined ? estado.impresion.copias : Math.max(1, Math.min(max, Number(parcial.copias) || 1));
    emitir({ impresion: { ...estado.impresion, ...parcial, copias } });
    if (parcial.alcance === 'mision' && !estado.impresion.fuentes && fuentes?.listar) {
      emitir({ impresion: { ...estado.impresion, cargando: true, error: '' } });
      try {
        const lista = await fuentes.listar();
        emitir({ impresion: { ...estado.impresion, fuentes: lista, cargando: false, error: '' } });
      } catch (_) {
        emitir({ impresion: { ...estado.impresion, fuentes: [], cargando: false, error: TEXTOS.errorListaMisiones } });
      }
    }
    if ((Object.prototype.hasOwnProperty.call(parcial, 'fuente') || Object.prototype.hasOwnProperty.call(parcial, 'incluirHeroes')) && fuentes?.paquetes) {
      const seq = ++peticionMision;
      const clave = Object.prototype.hasOwnProperty.call(parcial, 'fuente') ? parcial.fuente : estado.impresion.fuente;
      const incluirHeroes = Object.prototype.hasOwnProperty.call(parcial, 'incluirHeroes') ? Boolean(parcial.incluirHeroes) : Boolean(estado.impresion.incluirHeroes);
      emitir({ impresion: { ...estado.impresion, fuente: clave, incluirHeroes, mision: null, cargando: Boolean(clave), error: '' } });
      if (!clave) return;
      try {
        const paquetes = await fuentes.paquetes(clave);
        const catalogos = await catalogoVivo();
        if (seq !== peticionMision) return;
        emitir({ impresion: { ...estado.impresion, fuente: clave, incluirHeroes, mision: cartasDeMisiones(paquetes, { catalogos, incluirHeroes }), cargando: false, error: '' } });
      } catch (_) {
        if (seq !== peticionMision) return;
        emitir({ impresion: { ...estado.impresion, fuente: clave, incluirHeroes, mision: null, cargando: false, error: TEXTOS.errorLeerMision } });
      }
    }
  }

  function entradasParaImprimir() {
    const alcance = estado.impresion?.alcance;
    if (alcance === 'mision') return estado.impresion.mision?.lista ?? [];
    if (alcance === 'ficha') return estado.entradaSeleccionada ? [estado.entradaSeleccionada] : [];
    if (alcance === 'marcadas') {
      const ids = new Set(estado.marcadas ?? []);
      return (estado.entradas ?? []).filter((e) => ids.has(e.id));
    }
    return estado.entradasFiltradas ?? [];
  }

  async function construirHoja({ documento, origen = globalThis.location?.origin, urlMiniatura, urlCarta } = {}) {
    const formato = cartas?.formato?.();
    const modelos = entradasParaImprimir().map((e) => estado.impresion?.alcance === 'mision'
      ? cartas.cartaDe(e.catalogo === 'equipo' && e.entrada?.texto_carta == null && e.entrada?.texto != null
        ? { ...e.entrada, texto_carta: e.entrada.texto }
        : e.entrada, { catalogo: e.catalogo })
      : cartas.cartaDe(e, { catalogo: estado.catalogoActivo })).filter(Boolean);
    if (!formato || modelos.length === 0) throw new Error('pdf_vacio');
    const css = await cartas.cssDeCartas();
    return cartas.hojaDeCartas(modelos, {
      documento, formato, css, copias: estado.impresion.copias, origen,
      urlMiniatura, urlCarta, marcas: true, titulo: TEXTOS.titulo
    });
  }

  async function hacerPdf({ documento, origen = globalThis.location?.origin, urlMiniatura, urlCarta } = {}) {
    if (!cartas || !cliente?.imprimirCartas || estado.impresion?.imprimiendo) return;
    if (!cartas.formato?.() || entradasParaImprimir().length === 0) {
      emitir({ impresion: { ...estado.impresion, error: TEXTOS.errorPdfVacio } }); return;
    }
    emitir({ impresion: { ...estado.impresion, imprimiendo: true, error: '', resultado: '' } });
    try {
      const html = await construirHoja({ documento, origen, urlMiniatura, urlCarta });
      const nombre = estado.impresion.alcance === 'mision' ? (String(estado.impresion.fuente).startsWith('campana:') ? 'campana' : 'mision') : estado.catalogoActivo;
      const r = await cliente.imprimirCartas({ html, nombre });
      const nombrePdf = r?.nombre || 'carta.pdf';
      emitir({ impresion: { ...estado.impresion, imprimiendo: false, nombrePdf,
        urlPdf: cliente.urlPdf?.(nombrePdf) || `/api/basedatos/cartas/pdf/${encodeURIComponent(nombrePdf)}`,
        resultado: TEXTOS.pdfListoAbrir(nombrePdf), error: '' } });
    } catch (error) {
      emitir({ impresion: { ...estado.impresion, imprimiendo: false, resultado: '', error: fraseErrorImpresion(error) } });
    }
  }

  async function imprimirAhora({ documento, origen = globalThis.location?.origin, urlMiniatura, urlCarta } = {}) {
    if (!cartas || estado.impresion?.imprimiendo) return;
    emitir({ impresion: { ...estado.impresion, imprimiendo: true, nombrePdf: '', error: '', resultado: '' } });
    try {
      const html = await construirHoja({ documento, origen, urlMiniatura, urlCarta });
      await imprimir(documento, html);
      emitir({ impresion: { ...estado.impresion, imprimiendo: false, resultado: TEXTOS.impresionLista, error: '' } });
    } catch {
      emitir({ impresion: { ...estado.impresion, imprimiendo: false, resultado: '', error: TEXTOS.errorImprimirAhora } });
    }
  }

  // Abre la ficha detallada de una figura seleccionada por su identificador.
  function verFicha(id) {
    const entrada = (estado.entradas || []).find((e) => e.id === id);
    if (!entrada) return;
    imagenPendiente = null;
    emitir({
      fase: 'ficha',
      entradaSeleccionada: entrada,
      error: null,
      mensajeExito: null,
      imagenCarta: { guardando: false, resultado: '', error: '', url: '' },
      imagenes: imagenesLimpio(entrada.id)
    });
  }

  // Cierra la ficha y regresa al listado general de figuras.
  function cerrarFicha() {
    imagenPendiente = null;
    emitir({
      fase: 'listado',
      entradaSeleccionada: null,
      borrandoId: null,
      error: null,
      mensajeExito: null,
      imagenCarta: { guardando: false, resultado: '', error: '', url: '' },
      imagenes: imagenesLimpio()
    });
  }

  const entradaLimpia = (entrada) => Object.fromEntries(Object.entries(entrada ?? {}).filter(([k]) => !k.startsWith('_')));
  async function guardarEntradaDeFicha(entrada) {
    const resp = await cliente.guardar(estado.catalogoActivo, { entrada, modo: 'editar' });
    const avisoCatalogo = await avisarCambioDeCatalogo();
    await recargarEntradas(estado.catalogoActivo);
    const nueva = (estado.entradas ?? []).find((x) => x.id === entrada.id) || entrada;
    return { resp, avisoCatalogo, nueva };
  }

  async function guardarComoImagen({ documento, origen = globalThis.location?.origin, urlMiniatura, urlCarta } = {}) {
    if (!cartas || !cliente?.guardarImagenCarta || estado.imagenCarta?.guardando || !estado.entradaSeleccionada) return;
    const entrada = estado.entradaSeleccionada;
    const carta = cartas.cartaDe(entrada, { catalogo: estado.catalogoActivo });
    const formato = cartas.formato?.();
    if (!carta || !formato) return;
    const congelar = entrada._capa === 'usuario' && ['enemigos', 'personajes'].includes(estado.catalogoActivo);
    emitir({ imagenCarta: { guardando: true, resultado: '', error: '', url: '' } });
    try {
      const css = await cartas.cssDeCartas();
      const html = cartas.paginaDeCarta(carta, { documento, formato, css, origen, urlMiniatura, urlCarta });
      const r = await cliente.guardarImagenCarta({ html, nombre: entrada.id, congelar });
      let nueva = entrada; let avisoCatalogo = null;
      if (congelar && r?.carta) {
        ({ nueva, avisoCatalogo } = await guardarEntradaDeFicha({ ...entradaLimpia(entrada), carta: r.carta, carta_estado: 'generada' }));
      }
      emitir({ entradaSeleccionada: nueva, hayAnterior: congelar && r?.carta ? true : estado.hayAnterior, error: avisoCatalogo,
        imagenCarta: { guardando: false, resultado: congelar && r?.carta ? TEXTOS.imagenGuardadaComoCarta : TEXTOS.imagenGuardada, error: '', url: cliente.urlImagen?.(r?.nombre) || '', nombre: r?.nombre } });
    } catch (error) {
      const porCodigo = { sin_edge: TEXTOS.errorSinNavegadorImagen, ocupado: TEXTOS.errorOcupadoImagen, plazo: TEXTOS.errorPlazoImagen };
      emitir({ imagenCarta: { guardando: false, resultado: '', url: '', error: porCodigo[error?.codigo] || TEXTOS.errorGuardarImagen } });
    }
  }

  async function quitarImagenGuardada() {
    if (!cliente || !estado.entradaSeleccionada || estado.imagenCarta?.guardando) return;
    emitir({ imagenCarta: { guardando: true, resultado: '', error: '', url: '' } });
    try {
      const entrada = entradaLimpia(estado.entradaSeleccionada);
      delete entrada.carta; delete entrada.carta_estado;
      const { nueva, avisoCatalogo } = await guardarEntradaDeFicha(entrada);
      emitir({ entradaSeleccionada: nueva, hayAnterior: true, error: avisoCatalogo, imagenCarta: { guardando: false, resultado: '', error: '', url: '' } });
    } catch (_) {
      emitir({ imagenCarta: { guardando: false, resultado: '', url: '', error: TEXTOS.errorGuardarImagen } });
    }
  }

  // Inicia el formulario para crear una figura completamente nueva.
  function iniciarCreacion() {
    const valores = valoresDe({}, estado.campos);
    const activos = camposActivos(estado.campos, valores);
    const avisos = avisosPrevios(estado.campos, valores);

    emitir({
      fase: 'formulario',
      modoFormulario: 'nueva',
      base: null,
      valores,
      camposActivos: activos,
      avisos,
      errores: {},
      valido: null,
      error: null,
      mensajeExito: null
    });
  }

  // Devuelve la entrada con sus valores originales cuando tiene imágenes propias aplicadas.
  function entradaOriginal(entrada) {
    if (!entrada || typeof entrada !== 'object') return entrada;
    const copia = { ...entrada };
    if (entrada._original && typeof entrada._original === 'object') {
      for (const [clave, valor] of Object.entries(entrada._original)) {
        if (valor === null) delete copia[clave];
        else copia[clave] = valor;
      }
    }
    delete copia._original;
    delete copia._propias;
    return copia;
  }

  // Inicia la edición de una figura propia o activa la copia si es una figura del kit.
  function iniciarEdicion(id) {
    const entrada = (estado.entradas || []).find((e) => e.id === id);
    if (!entrada) return;

    if (entrada._capa === 'kit') {
      iniciarCopia(id);
      return;
    }

    const original = entradaOriginal(entrada);
    const valores = valoresDe(original, estado.campos);
    if (original.carta !== undefined && valores.carta === undefined) valores.carta = original.carta;
    if (original.carta_estado !== undefined && valores.carta_estado === undefined) valores.carta_estado = original.carta_estado;
    const activos = camposActivos(estado.campos, valores);
    const avisos = avisosPrevios(estado.campos, valores);

    emitir({
      fase: 'formulario',
      modoFormulario: 'editar',
      base: original,
      valores,
      camposActivos: activos,
      avisos,
      errores: {},
      valido: null,
      error: null,
      mensajeExito: null
    });
  }

  // Inicia la creación de una copia editable con un identificador derivado a partir de una figura base.
  function iniciarCopia(id) {
    const entrada = (estado.entradas || []).find((e) => e.id === id);
    if (!entrada) return;

    const valores = valoresDe(entrada, estado.campos);
    valores.id = `${entrada.id}_copia`;
    if (entrada.carta !== undefined && valores.carta === undefined) valores.carta = entrada.carta;
    if (entrada.carta_estado !== undefined && valores.carta_estado === undefined) valores.carta_estado = entrada.carta_estado;
    const activos = camposActivos(estado.campos, valores);
    const avisos = avisosPrevios(estado.campos, valores);

    emitir({
      fase: 'formulario',
      modoFormulario: 'nueva',
      base: entrada,
      valores,
      camposActivos: activos,
      avisos,
      errores: {},
      valido: null,
      error: null,
      mensajeExito: null
    });
  }

  // Cierra el formulario descartando los cambios y regresa a la vista anterior.
  function cerrarFormulario() {
    emitir({
      fase: estado.entradaSeleccionada ? 'ficha' : 'listado',
      modoFormulario: null,
      valores: {},
      base: null,
      errores: {},
      avisos: [],
      valido: null,
      error: null
    });
  }

  // Actualiza el valor de un campo en el formulario recalculando campos activos y avisos previos.
  let codigoPropuesto = '';
  function cambiarCampo(ruta, valor) {
    const nuevosValores = { ...estado.valores, [ruta]: valor };
    // En una ficha nueva el código interno se rellena solo con el nombre, salvo que la persona haya escrito el suyo.
    const actual = estado.valores?.id ?? '';
    if (ruta === 'nombre' && estado.modoFormulario === 'nueva' && (estado.campos ?? []).some((c) => c.ruta === 'id')
      && (actual === '' || actual === codigoPropuesto)) {
      codigoPropuesto = codigoDesdeNombre(valor, (estado.entradas ?? []).map((e) => e.id));
      nuevosValores.id = codigoPropuesto;
    }
    const activos = camposActivos(estado.campos, nuevosValores);
    const avisos = avisosPrevios(estado.campos, nuevosValores);

    const nuevosErrores = { ...estado.errores };
    delete nuevosErrores[ruta];

    emitir({
      valores: nuevosValores,
      camposActivos: activos,
      avisos,
      errores: nuevosErrores,
      valido: null
    });
  }

  // Añade un nuevo elemento al final de un campo de tipo lista en el formulario.
  function anadirElementoLista(ruta, valorInicial = '') {
    const listaActual = Array.isArray(estado.valores[ruta]) ? estado.valores[ruta] : [];
    const nuevaLista = [...listaActual, valorInicial];
    cambiarCampo(ruta, nuevaLista);
  }

  // Elimina un elemento de un campo de tipo lista según su posición de índice.
  function quitarElementoLista(ruta, indice) {
    const listaActual = Array.isArray(estado.valores[ruta]) ? estado.valores[ruta] : [];
    const nuevaLista = listaActual.filter((_, i) => i !== indice);
    cambiarCampo(ruta, nuevaLista);
  }

  // Modifica el valor de un elemento específico dentro de un campo de tipo lista.
  function cambiarElementoLista(ruta, indice, nuevoValor) {
    const listaActual = Array.isArray(estado.valores[ruta]) ? estado.valores[ruta] : [];
    const nuevaLista = listaActual.map((item, i) => (i === indice ? nuevoValor : item));
    cambiarCampo(ruta, nuevaLista);
  }

  // Solicita la validación formal de los datos del formulario al servidor sin persistir cambios.
  async function validar() {
    if (!cliente || !estado.catalogoActivo) return;
    const seq = ++peticionActual;
    emitir({ validando: true, error: null, mensajeExito: null });

    try {
      const entrada = construirEntrada(estado.campos, estado.valores, estado.base);
      const resp = await cliente.validar(estado.catalogoActivo, {
        entrada,
        modo: estado.modoFormulario || 'nueva'
      });
      if (seq !== peticionActual) return;

      if (resp?.valida) {
        emitir({
          validando: false,
          valido: true,
          errores: {},
          mensajeExito: TEXTOS.validaExito
        });
      } else {
        const agrupados = erroresPorCampo(resp?.errores, estado.campos);
        emitir({
          validando: false,
          valido: false,
          errores: agrupados,
          error: TEXTOS.conErrores
        });
      }
    } catch (err) {
      if (seq !== peticionActual) return;
      const agrupados = erroresPorCampo(err.errores, estado.campos);
      emitir({
        validando: false,
        valido: false,
        errores: agrupados,
        error: err.mensaje || TEXTOS.noSePudoGuardar
      });
    }
  }

  // Guarda en disco la figura editada o creada tras superar la validación atómica en el servidor.
  // A10b (decisión 137): tras CADA cambio hecho en el servidor (guardar, borrar, deshacer) se vuelve a pedir el catálogo vivo que usan Jugar,
  // Personajes y Campañas, aunque el usuario ya haya cambiado de pantalla. Devuelve null si fue bien o el aviso en llano si no se pudo.
  async function avisarCambioDeCatalogo() {
    if (typeof alCambiarCatalogo !== 'function') return null;
    try {
      const r = await alCambiarCatalogo();
      return r && r.ok === false ? TEXTOS.catalogoNoActualizado : null;
    } catch (_) {
      return TEXTOS.catalogoNoActualizado;
    }
  }

  async function guardar() {
    if (!cliente || !estado.catalogoActivo) return;
    const seq = ++peticionActual;
    emitir({ guardando: true, error: null, mensajeExito: null });

    try {
      const entrada = construirEntrada(estado.campos, estado.valores, estado.base);
      const resp = await cliente.guardar(estado.catalogoActivo, {
        entrada,
        modo: estado.modoFormulario || 'nueva'
      });
      const avisoCatalogo = await avisarCambioDeCatalogo();
      if (seq !== peticionActual) return;

      await recargarEntradas(estado.catalogoActivo);
      if (seq !== peticionActual) return;

      const idGuardado = resp?.id || entrada.id;
      const entradaActualizada = (estado.entradas || []).find((e) => e.id === idGuardado) || entrada;

      emitir({
        guardando: false,
        fase: 'ficha',
        modoFormulario: null,
        entradaSeleccionada: entradaActualizada,
        hayAnterior: resp?.hay_anterior ?? true,
        mensajeExito: TEXTOS.guardadaExito,
        errores: {},
        valido: true,
        error: avisoCatalogo
      });
    } catch (err) {
      if (seq !== peticionActual) return;
      const agrupados = erroresPorCampo(err.errores, estado.campos);
      emitir({
        guardando: false,
        errores: agrupados,
        valido: false,
        error: err.mensaje || TEXTOS.noSePudoGuardar
      });
    }
  }

  // Restaura el catálogo a la versión anterior revirtiendo la última escritura realizada.
  async function deshacer() {
    if (!cliente || !estado.catalogoActivo) return;
    const seq = ++peticionActual;
    emitir({ cargando: true, error: null, mensajeExito: null });

    try {
      await cliente.deshacer(estado.catalogoActivo);
      const avisoCatalogo = await avisarCambioDeCatalogo();
      if (seq !== peticionActual) return;

      await recargarEntradas(estado.catalogoActivo);
      if (seq !== peticionActual) return;

      emitir({
        hayAnterior: false,
        mensajeExito: TEXTOS.deshechoExito,
        fase: 'listado',
        entradaSeleccionada: null,
        error: avisoCatalogo
      });
    } catch (err) {
      if (seq !== peticionActual) return;
      emitir({
        error: err.mensaje || TEXTOS.nadaQueDeshacer
      });
    }
  }

  // Activa el primer paso de confirmación de borrado para una figura del usuario.
  function pedirBorrar(id) {
    emitir({
      borrandoId: id,
      error: null,
      mensajeExito: null
    });
  }

  // Cancela la petición de borrado pendiente sin eliminar la figura.
  function cancelarBorrar() {
    emitir({
      borrandoId: null
    });
  }

  // Confirma y ejecuta en el servidor el borrado definitivo de la figura seleccionada.
  async function confirmarBorrar() {
    const id = estado.borrandoId;
    if (!cliente || !estado.catalogoActivo || !id) return;
    const seq = ++peticionActual;

    try {
      await cliente.borrar(estado.catalogoActivo, id);
      const avisoCatalogo = await avisarCambioDeCatalogo();
      if (seq !== peticionActual) return;

      await recargarEntradas(estado.catalogoActivo);
      if (seq !== peticionActual) return;

      emitir({
        borrandoId: null,
        entradaSeleccionada: null,
        fase: 'listado',
        mensajeExito: TEXTOS.borradaExito,
        error: avisoCatalogo
      });
    } catch (err) {
      if (seq !== peticionActual) return;
      emitir({
        borrandoId: null,
        error: err.mensaje || TEXTOS.errorGeneral
      });
    }
  }

  // Sube una imagen de miniatura y asigna su ruta resultante y estado adaptado en el formulario.
  async function subirMiniatura(cuerpo, tipoMime = 'image/png') {
    if (!cliente) return;
    const seq = ++peticionActual;
    emitir({ subiendoMiniatura: true, error: null });

    try {
      const resp = await cliente.subirMiniatura(cuerpo, tipoMime);
      if (seq !== peticionActual) return;

      const nuevosValores = {
        ...estado.valores,
        miniatura: resp?.miniatura || '',
        miniatura_estado: 'adaptada'
      };

      emitir({
        subiendoMiniatura: false,
        valores: nuevosValores
      });
    } catch (err) {
      if (seq !== peticionActual) return;
      emitir({
        subiendoMiniatura: false,
        error: err.mensaje || TEXTOS.errorGeneral
      });
    }
  }

  // Sube una imagen propia para el dibujo o la carta de la ficha actual.
  async function ejecutarCambioImagen(tipo, cuerpo, mime = 'image/png') {
    const entrada = estado.entradaSeleccionada;
    const catId = estado.catalogoActivo;
    if (!cliente?.subirImagen || !entrada || !catId) return;
    const seq = ++peticionActual;
    emitir({
      imagenes: { ...estado.imagenes, ocupado: true, pendiente: null, mensaje: '', error: '', peticion: '' }
    });
    try {
      await cliente.subirImagen(catId, entrada.id, tipo, cuerpo, mime);
      fichaCambiada = `${catId}/${entrada.id}`;
      const avisoCatalogo = await avisarCambioDeCatalogo();
      if (seq !== peticionActual) return;
      await recargarEntradas(catId);
      if (seq !== peticionActual) return;
      const recargada = (estado.entradas || []).find((e) => e.id === entrada.id) || entrada;
      emitir({
        fase: 'ficha',
        entradaSeleccionada: recargada,
        error: avisoCatalogo,
        imagenes: {
          ocupado: false,
          pendiente: null,
          mensaje: TEXTOS.imagenCambiada,
          error: '',
          puedeDeshacer: true,
          peticion: ''
        }
      });
    } catch (err) {
      if (seq !== peticionActual) return;
      emitir({
        imagenes: {
          ...estado.imagenes,
          ocupado: false,
          pendiente: null,
          mensaje: '',
          error: err?.mensaje || TEXTOS.errorGeneral
        }
      });
    }
  }

  // Cambia la imagen propia de la ficha o pide confirmación si ya existía una de ese tipo.
  async function cambiarImagen(tipo, cuerpo, mime = 'image/png') {
    if (!cliente || !estado.entradaSeleccionada || !estado.catalogoActivo || estado.imagenes?.ocupado) return;
    if (tipo !== 'miniatura' && tipo !== 'carta') return;
    if (estado.entradaSeleccionada._propias?.[tipo]) {
      imagenPendiente = { tipo, cuerpo, mime };
      emitir({
        imagenes: { ...estado.imagenes, pendiente: tipo, mensaje: '', error: '', peticion: '' }
      });
      return;
    }
    imagenPendiente = null;
    await ejecutarCambioImagen(tipo, cuerpo, mime);
  }

  // Confirma la sustitución cuando ya había una imagen propia de ese tipo.
  async function confirmarImagen() {
    const pendiente = imagenPendiente;
    const tipo = pendiente?.tipo ?? estado.imagenes?.pendiente;
    if (!pendiente || !tipo || estado.imagenes?.ocupado) return;
    imagenPendiente = null;
    await ejecutarCambioImagen(tipo, pendiente.cuerpo, pendiente.mime);
  }

  // Descarta la sustitución pendiente de una imagen propia.
  function cancelarImagen() {
    imagenPendiente = null;
    emitir({
      imagenes: { ...estado.imagenes, pendiente: null, error: '' }
    });
  }

  // Quita la imagen propia del tipo indicado para volver a la original de la ficha.
  async function volverImagenOriginal(tipo) {
    const entrada = estado.entradaSeleccionada;
    const catId = estado.catalogoActivo;
    if (!cliente?.quitarImagen || !entrada || !catId || estado.imagenes?.ocupado) return;
    if (tipo !== 'miniatura' && tipo !== 'carta') return;
    imagenPendiente = null;
    const seq = ++peticionActual;
    emitir({
      imagenes: { ...estado.imagenes, ocupado: true, pendiente: null, mensaje: '', error: '', peticion: '' }
    });
    try {
      await cliente.quitarImagen(catId, entrada.id, tipo);
      fichaCambiada = `${catId}/${entrada.id}`;
      const avisoCatalogo = await avisarCambioDeCatalogo();
      if (seq !== peticionActual) return;
      await recargarEntradas(catId);
      if (seq !== peticionActual) return;
      const recargada = (estado.entradas || []).find((e) => e.id === entrada.id) || entrada;
      emitir({
        fase: 'ficha',
        entradaSeleccionada: recargada,
        error: avisoCatalogo,
        imagenes: {
          ocupado: false,
          pendiente: null,
          mensaje: TEXTOS.imagenOriginal,
          error: '',
          puedeDeshacer: true,
          peticion: ''
        }
      });
    } catch (err) {
      if (seq !== peticionActual) return;
      emitir({
        imagenes: {
          ...estado.imagenes,
          ocupado: false,
          pendiente: null,
          mensaje: '',
          error: err?.mensaje || TEXTOS.errorGeneral
        }
      });
    }
  }

  // Deshace el último cambio realizado en imágenes propias.
  async function deshacerImagen() {
    if (!cliente?.deshacerImagenes || estado.imagenes?.ocupado) return;
    const entrada = estado.entradaSeleccionada;
    const catId = estado.catalogoActivo;
    imagenPendiente = null;
    const seq = ++peticionActual;
    emitir({
      imagenes: { ...estado.imagenes, ocupado: true, pendiente: null, mensaje: '', error: '', peticion: '' }
    });
    try {
      await cliente.deshacerImagenes();
      fichaCambiada = '';
      const avisoCatalogo = await avisarCambioDeCatalogo();
      if (seq !== peticionActual) return;
      await recargarEntradas(catId);
      if (seq !== peticionActual) return;
      const recargada = entrada ? ((estado.entradas || []).find((e) => e.id === entrada.id) || entrada) : null;
      emitir({
        fase: recargada ? 'ficha' : estado.fase,
        entradaSeleccionada: recargada,
        error: avisoCatalogo,
        imagenes: {
          ocupado: false,
          pendiente: null,
          mensaje: TEXTOS.imagenDeshecha,
          error: '',
          puedeDeshacer: false,
          peticion: ''
        }
      });
    } catch (err) {
      if (seq !== peticionActual) return;
      emitir({
        imagenes: {
          ...estado.imagenes,
          ocupado: false,
          pendiente: null,
          mensaje: '',
          error: err?.mensaje || TEXTOS.nadaQueDeshacer
        }
      });
    }
  }

  // Rellena la plantilla de petición de imagen para la ficha actual y la deja en el estado.
  function pedirImagen(tipo) {
    const entrada = estado.entradaSeleccionada;
    const catId = estado.catalogoActivo;
    if (!entrada) return '';
    if (plantillasCache) {
      const texto = construirPeticion(plantillasCache, entrada, catId, tipo);
      emitir({ imagenes: { ...estado.imagenes, peticion: texto, error: '' } });
      return texto;
    }
    return obtenerPlantillas().then((p) => {
      const texto = construirPeticion(p, entrada, catId, tipo);
      if (estado.entradaSeleccionada?.id === entrada.id) {
        emitir({ imagenes: { ...estado.imagenes, peticion: texto, error: '' } });
      }
      return texto;
    });
  }

  // Un paso atrás DENTRO de la pantalla (lo usa el «‹ Volver» de la barra de la app): formulario → ficha/lista, ficha → lista.
  // Devuelve true si había algo que cerrar; false si ya está en la lista (entonces la barra vuelve a la pantalla anterior).
  function volverUnPaso() {
    if (estado.visorAbierto) { cerrarVisor(); return true; }
    if (estado.impresion?.abierta) { cerrarImpresion(); return true; }
    if (estado.fase === 'formulario') { cerrarFormulario(); return true; }
    if (estado.fase === 'ficha') { cerrarFicha(); return true; }
    return false;
  }

  return {
    suscribir,
    obtenerEstado,
    inicializar,
    volverUnPaso,
    seleccionarCatalogo,
    fijarFiltro,
    marcar,
    quitarMarcas,
    abrirVisor,
    cerrarVisor,
    abrirImpresion,
    cerrarImpresion,
    configurarImpresion,
    entradasParaImprimir,
    hacerPdf,
    imprimirAhora,
    guardarComoImagen,
    quitarImagenGuardada,
    verFicha,
    cerrarFicha,
    iniciarCreacion,
    iniciarEdicion,
    iniciarCopia,
    copiarComoMia: iniciarCopia,
    cerrarFormulario,
    cambiarCampo,
    anadirElementoLista,
    quitarElementoLista,
    cambiarElementoLista,
    validar,
    guardar,
    deshacer,
    pedirBorrar,
    cancelarBorrar,
    confirmarBorrar,
    subirMiniatura,
    cambiarImagen,
    confirmarImagen,
    cancelarImagen,
    volverImagenOriginal,
    deshacerImagen,
    pedirImagen
  };
}
