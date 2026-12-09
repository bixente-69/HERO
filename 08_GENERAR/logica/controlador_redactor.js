/**
 * 08_GENERAR/logica/controlador_redactor.js
 * Controlador observable sin DOM para la redacción literaria y visor/exportación del libro (§5.2).
 * Módulo puro ES; inyecta fachada de propias y garantiza inmutabilidad por copia defensiva.
 */

import { peticionCampana as peticionCampanaDefecto } from './peticion_campana.js';
import { revisarTexto as revisarTextoDefecto, piezasDe as piezasDeDefecto } from './textos_pegados.js';

// Clona defensivamente un estado para garantizar inmutabilidad frente a mutaciones externas.
function clonarEstado(e) {
  if (!e || typeof e !== 'object') return e;
  const copia = { ...e };

  if (Array.isArray(copia.piezas)) {
    copia.piezas = copia.piezas.map((p) => ({ ...p }));
  }
  if (copia.revision && typeof copia.revision === 'object') {
    copia.revision = {
      ...copia.revision,
      problemas: Array.isArray(copia.revision.problemas) ? [...copia.revision.problemas] : [],
      avisos: Array.isArray(copia.revision.avisos) ? [...copia.revision.avisos] : [],
      cambios: Array.isArray(copia.revision.cambios) ? copia.revision.cambios.map((c) => ({ ...c })) : []
    };
  }
  if (copia.hecho && typeof copia.hecho === 'object') {
    copia.hecho = { ...copia.hecho };
  }
  if (copia.guardado && typeof copia.guardado === 'object') {
    copia.guardado = { ...copia.guardado };
  }
  if (copia.errores && typeof copia.errores === 'object') {
    copia.errores = { ...copia.errores };
  }
  return copia;
}

// Crea la máquina de estados y controlador del redactor literario y visor del libro.
export function crearControladorRedactor({
  propias,
  peticionCampana = peticionCampanaDefecto,
  revisarTexto = revisarTextoDefecto,
  piezasDe = piezasDeDefecto,
  navegar,
  fijarRuta
} = {}) {
  let estado = { fase: 'portada' };
  let abortCtrl = null;
  const oyentes = new Set();

  // Emite un nuevo estado inmutable y notifica a todos los oyentes registrados.
  function emitir(nuevoEstado) {
    estado = clonarEstado(nuevoEstado);
    const paraOyentes = clonarEstado(estado);
    for (const fn of [...oyentes]) {
      fn(paraOyentes);
    }
    return estado;
  }

  // Notifica la subruta actual al enrutador externo si está configurado.
  function notificarRuta(sub) {
    if (typeof fijarRuta === 'function') {
      try {
        fijarRuta(sub);
      } catch (_) {}
    }
  }

  // Aborta la petición asíncrona en curso si existe un AbortController activo.
  function abortarEnCurso() {
    if (abortCtrl) {
      abortCtrl.abort();
      abortCtrl = null;
    }
  }

  // Genera un nuevo AbortController para vincular a una llamada en segundo plano.
  function nuevoAbortController() {
    abortarEnCurso();
    abortCtrl = new AbortController();
    return abortCtrl;
  }

  // Gestiona errores del servidor o red adaptándolos a las fases específicas del sistema.
  function manejarError(err, volverA) {
    if (err?.codigo === 'sin_servidor' || err?.estado === 0) {
      return emitir({
        fase: 'sin_servidor',
        mensaje: err?.mensaje ?? 'Generar solo funciona en el ordenador donde abres DesHero con el doble clic.'
      });
    }
    if (err?.codigo === 'sin_python') {
      return emitir({
        fase: 'sin_python',
        mensaje: err?.mensaje ?? 'No se encontró Python en el equipo.'
      });
    }
    const esOcupado = err?.codigo === 'ocupado' || err?.estado === 409;
    const mensaje = esOcupado
      ? 'Ya se está montando otra cosa; espera a que termine.'
      : (err?.mensaje ?? 'No se pudo completar la operación.');
    return emitir({
      fase: 'error',
      codigo: esOcupado ? 'ocupado' : (err?.codigo ?? 'error'),
      mensaje,
      volverA
    });
  }

  // Abre la pantalla del redactor cargando el informe de textos de la campaña indicada.
  async function abrirRedactor(id) {
    if (!id) return estado;
    abortarEnCurso();
    emitir({ fase: 'redactar_cargando', id });
    notificarRuta(`redactar/${encodeURIComponent(id)}`);

    const ctrl = nuevoAbortController();
    try {
      const informe = await propias.redaccion(id, { signal: ctrl.signal });
      const piezas = piezasDe(informe);
      const pieza = 'campana';
      const peticion = peticionCampana(informe, pieza);

      return emitir({
        fase: 'redactar',
        id,
        informe,
        pieza,
        piezas,
        peticion,
        pegado: '',
        revision: null,
        trabajando: null,
        hecho: null,
        hay_anterior: Boolean(informe?.hay_anterior),
        errores: {}
      });
    } catch (err) {
      if (ctrl.signal.aborted) return estado;
      return manejarError(err, 'portada');
    }
  }

  // Cambia la pieza seleccionada (campaña o número de misión) y recalcula la petición.
  function elegirPieza(p) {
    if (estado.fase !== 'redactar' || estado.trabajando !== null) {
      return estado;
    }
    const peticion = peticionCampana(estado.informe, p);
    return emitir({
      ...estado,
      pieza: p,
      peticion,
      pegado: '',
      revision: null,
      hecho: null,
      errores: {}
    });
  }

  // Actualiza el texto pegado realizando una comprobación preliminar local según §4.
  function pegar(texto) {
    if (estado.fase !== 'redactar' || estado.trabajando !== null) {
      return estado;
    }
    const pegado = String(texto ?? '');
    const rev = revisarTexto(pegado, estado.informe);
    return emitir({
      ...estado,
      pegado,
      revision: null,
      hecho: null,
      errores: rev.ok ? {} : { pegado: rev.problemas[0] }
    });
  }

  // Revisa el texto pegado primero en el cliente y luego en el servidor local.
  async function revisar() {
    if (estado.fase !== 'redactar' || estado.trabajando !== null) {
      return estado;
    }

    if (!estado.pegado || !estado.pegado.trim()) {
      return emitir({
        ...estado,
        revision: {
          ok: false,
          problemas: ['El texto pegado está vacío; pega el JSON con los textos redactados.'],
          avisos: [],
          cambios: [],
          iguales: 0
        },
        hecho: null
      });
    }

    const revLocal = revisarTexto(estado.pegado, estado.informe);
    if (!revLocal.ok) {
      return emitir({
        ...estado,
        revision: {
          ok: false,
          problemas: revLocal.problemas,
          avisos: [],
          cambios: [],
          iguales: 0
        },
        hecho: null
      });
    }

    emitir({ ...estado, trabajando: 'revisando', hecho: null });
    const ctrl = nuevoAbortController();

    try {
      const res = await propias.validarTextos(estado.id, estado.pegado, { signal: ctrl.signal });
      return emitir({
        ...estado,
        trabajando: null,
        revision: {
          ok: Boolean(res?.ok),
          problemas: Array.isArray(res?.problemas) ? res.problemas : [],
          avisos: Array.isArray(res?.avisos) ? res.avisos : [],
          cambios: Array.isArray(res?.cambios) ? res.cambios : [],
          iguales: res?.iguales ?? 0
        }
      });
    } catch (err) {
      if (ctrl.signal.aborted) return estado;
      const esOcupado = err?.codigo === 'ocupado' || err?.estado === 409;
      const mensaje = esOcupado
        ? 'Ya se está montando otra cosa; espera a que termine.'
        : (err?.mensaje ?? 'Error al revisar los textos en el servidor.');
      return emitir({
        ...estado,
        trabajando: null,
        revision: {
          ok: false,
          problemas: [mensaje],
          avisos: [],
          cambios: [],
          iguales: 0
        }
      });
    }
  }

  // Aplica los textos revisados de forma atómica en el documento de campaña y recarga el informe.
  async function aplicar() {
    if (estado.fase !== 'redactar' || estado.trabajando !== null) {
      return estado;
    }
    if (!estado.revision?.ok) {
      return estado;
    }

    emitir({ ...estado, trabajando: 'aplicando', hecho: null });
    const ctrl = nuevoAbortController();

    try {
      const res = await propias.aplicarTextos(estado.id, estado.pegado, { signal: ctrl.signal });
      const nuevoInf = await propias.redaccion(estado.id, { signal: ctrl.signal });
      const piezas = piezasDe(nuevoInf);
      const peticion = peticionCampana(nuevoInf, estado.pieza);
      const nCambios = Array.isArray(res?.cambios) ? res.cambios.length : (res?.cambios ?? 1);

      return emitir({
        ...estado,
        informe: nuevoInf,
        piezas,
        peticion,
        pegado: '',
        revision: null,
        trabajando: null,
        hecho: { aplicado: true, cambios: nCambios },
        hay_anterior: Boolean(res?.hay_anterior ?? nuevoInf?.hay_anterior ?? true),
        errores: {}
      });
    } catch (err) {
      if (ctrl.signal.aborted) return estado;
      return emitir({
        ...estado,
        trabajando: null,
        errores: { aplicar: err?.mensaje ?? 'No se pudieron aplicar los textos.' }
      });
    }
  }

  // Deshace la última redacción restaurando la copia de seguridad anterior del documento.
  async function deshacer() {
    if (estado.fase !== 'redactar' || estado.trabajando !== null || !estado.hay_anterior) {
      return estado;
    }

    emitir({ ...estado, trabajando: 'deshaciendo', hecho: null });
    const ctrl = nuevoAbortController();

    try {
      const res = await propias.deshacerTextos(estado.id, { signal: ctrl.signal });
      const nuevoInf = await propias.redaccion(estado.id, { signal: ctrl.signal });
      const piezas = piezasDe(nuevoInf);
      const peticion = peticionCampana(nuevoInf, estado.pieza);

      return emitir({
        ...estado,
        informe: nuevoInf,
        piezas,
        peticion,
        pegado: '',
        revision: null,
        trabajando: null,
        hecho: { deshecho: true },
        hay_anterior: Boolean(res?.hay_anterior ?? nuevoInf?.hay_anterior ?? false),
        errores: {}
      });
    } catch (err) {
      if (ctrl.signal.aborted) return estado;
      return emitir({
        ...estado,
        trabajando: null,
        errores: { deshacer: err?.mensaje ?? 'No se pudo deshacer la redacción.' }
      });
    }
  }

  // Abre la pantalla del libro para leer e imprimir, cargando su vista previa en HTML.
  async function abrirLibro(id) {
    if (!id) return estado;
    abortarEnCurso();
    emitir({ fase: 'libro_cargando', id });
    notificarRuta(`libro/${encodeURIComponent(id)}`);

    const ctrl = nuevoAbortController();
    try {
      // Uno detrás de otro: el servidor solo hace una cosa pesada a la vez y en paralelo el segundo recibiría 409 «ocupado».
      const inf = await propias.redaccion(id, { signal: ctrl.signal }).catch(() => null);
      const resHtml = await propias.libro(id, { formato: 'html', accion: 'ver' }, { senal: ctrl.signal });
      const html = typeof resHtml === 'string' ? resHtml : (resHtml?.html ?? '');
      const titulo = inf?.titulo || inf?.campana?.titulo || id;

      return emitir({
        fase: 'libro',
        id,
        titulo,
        html,
        cargando: false,
        haciendoPdf: false,
        guardado: null,
        avisoPdf: null
      });
    } catch (err) {
      if (ctrl.signal.aborted) return estado;
      return manejarError(err, 'portada');
    }
  }

  // Guarda en disco una copia del libro completo en formato HTML o PDF.
  async function guardarLibro(formato) {
    if (estado.fase !== 'libro' || estado.cargando || estado.haciendoPdf) {
      return estado;
    }

    if (formato === 'pdf') {
      emitir({ ...estado, haciendoPdf: true, avisoPdf: null, guardado: null });
    } else {
      emitir({ ...estado, cargando: true, avisoPdf: null, guardado: null });
    }

    const ctrl = nuevoAbortController();
    try {
      const res = await propias.libro(estado.id, { formato, accion: 'guardar' }, { senal: ctrl.signal });
      return emitir({
        ...estado,
        cargando: false,
        haciendoPdf: false,
        guardado: {
          formato: res?.formato ?? formato,
          fichero: res?.fichero ?? ''
        },
        avisoPdf: null
      });
    } catch (err) {
      if (ctrl.signal.aborted) return estado;
      const esSinEdge =
        err?.codigo === 'sin_edge' ||
        err?.motivo === 'sin_edge' ||
        String(err?.mensaje || '').includes('sin_edge');
      const avisoPdf = esSinEdge
        ? 'Este ordenador no tiene Microsoft Edge: no se puede hacer el PDF. ' +
          'Puedes guardar el libro y imprimirlo desde el navegador.'
        : (err?.mensaje ?? 'No se pudo guardar el libro.');
      return emitir({
        ...estado,
        cargando: false,
        haciendoPdf: false,
        avisoPdf
      });
    }
  }

  // Cancela la petición asíncrona activa abortando la llamada y restableciendo indicadores.
  function cancelar() {
    abortarEnCurso();
    if (estado.fase === 'redactar' && estado.trabajando !== null) {
      return emitir({ ...estado, trabajando: null });
    }
    if (estado.fase === 'libro' && (estado.cargando || estado.haciendoPdf)) {
      return emitir({ ...estado, cargando: false, haciendoPdf: false });
    }
    return estado;
  }

  // Regresa a la vista anterior cancelando cualquier trabajo pendiente.
  function volver() {
    cancelar();
    if (typeof navegar === 'function') {
      navegar('generar');
    }
    return estado;
  }

  // Devuelve una copia defensiva inmutable del estado reactivo actual.
  function actual() {
    return clonarEstado(estado);
  }

  // Suscribe una función observadora que será invocada ante cada transición de estado.
  function suscribir(fn) {
    oyentes.add(fn);
    return () => {
      oyentes.delete(fn);
    };
  }

  return {
    abrirRedactor,
    elegirPieza,
    pegar,
    revisar,
    aplicar,
    deshacer,
    abrirLibro,
    guardarLibro,
    cancelar,
    volver,
    actual,
    suscribir
  };
}
