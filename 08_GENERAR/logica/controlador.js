import { valoresPorDefecto, valoresAlAzar, validar, peticionDe } from './formulario.js';
import { valoresCampana, validarCampana, peticionCampana } from './formulario_campana.js';
import { resumenDe } from './resumen.js';
import { resumenCampanaDe } from './resumen_campana.js';
import { planoDe } from './plano.js';
import { peticionDeRedaccion } from './peticion_redaccion.js';
import { sondeoCampanaTrabajo, cancelarCampanaTrabajo } from './campana_flujo.js';
import { crearControladorRedactor } from './controlador_redactor.js';

// Clona defensivamente un estado para garantizar que no pueda ser mutado externamente.
function clonarEstado(e) {
  if (!e || typeof e !== 'object') return e;
  const copia = { ...e };
  if (copia.valores && typeof copia.valores === 'object') {
    copia.valores = {
      ...copia.valores,
      heroes: Array.isArray(copia.valores.heroes) ? [...copia.valores.heroes] : copia.valores.heroes,
      expansiones: Array.isArray(copia.valores.expansiones)
        ? [...copia.valores.expansiones]
        : copia.valores.expansiones
    };
  }
  if (copia.errores && typeof copia.errores === 'object') {
    copia.errores = { ...copia.errores };
  }
  if (copia.trabajo && typeof copia.trabajo === 'object') {
    copia.trabajo = {
      ...copia.trabajo,
      progreso: copia.trabajo.progreso ? { ...copia.trabajo.progreso } : copia.trabajo.progreso
    };
  }
  if (copia.guardado && typeof copia.guardado === 'object') {
    copia.guardado = { ...copia.guardado };
  }
  if (copia.piezas && Array.isArray(copia.piezas)) {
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
  if (copia.resumen && typeof copia.resumen === 'object') {
    copia.resumen = {
      ...copia.resumen,
      tema: copia.resumen.tema ? { ...copia.resumen.tema } : copia.resumen.tema,
      dificultad: copia.resumen.dificultad ? { ...copia.resumen.dificultad } : copia.resumen.dificultad,
      villano: copia.resumen.villano ? { ...copia.resumen.villano } : copia.resumen.villano,
      heroes: Array.isArray(copia.resumen.heroes)
        ? copia.resumen.heroes.map((h) => ({ ...h }))
        : copia.resumen.heroes,
      misiones: Array.isArray(copia.resumen.misiones)
        ? copia.resumen.misiones.map((m) => ({
            ...m,
            tipo: m.tipo ? { ...m.tipo } : m.tipo,
            protagonista: m.protagonista ? { ...m.protagonista } : m.protagonista,
            jefe: m.jefe ? { ...m.jefe } : m.jefe
          }))
        : copia.resumen.misiones,
      avisos: Array.isArray(copia.resumen.avisos) ? [...copia.resumen.avisos] : copia.resumen.avisos
    };
  }
  return copia;
}

// Normaliza una ruta o subruta textual eliminando prefijos de hash o barras redundantes.
function normalizarSubRuta(r) {
  if (typeof r === 'object' && r !== null) {
    if (typeof r.parametros === 'function') {
      r = r.parametros()?.sub ?? '';
    } else {
      r = r.ruta ?? r.sub ?? '';
    }
  }
  if (typeof r !== 'string') return '';
  let limpia = r.trim().replace(/^[#/]+/, '').replace(/\/+$/, '');
  if (limpia.startsWith('generar/')) {
    limpia = limpia.slice(8);
  } else if (limpia === 'generar') {
    limpia = '';
  }
  return limpia.replace(/^[#/]+/, '').replace(/\/+$/, '');
}

// Crea la máquina de estados y controlador del flujo de generación de misiones y campañas.
export function crearControladorGenerar({
  cliente,
  propias,
  azar = Math.random,
  ahora = Date.now,
  esperar = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  tiempoCampanaMs = 600000,
  portapapeles,
  navegar,
  fijarRuta
} = {}) {
  let estado = { fase: 'cargando' };
  let opciones = null;
  let origen = 'a_mi_gusto';
  let previaAnterior = null;
  let previaAnteriorCampana = null;
  let canceladoCampana = false;
  let trabajoCampanaEnCurso = false;
  let ultimoValoresCampana = null;
  let ultimoModoCampana = 'guiada';
  let ultimoValoresFormulario = null;
  let generacionActual = 0; // A10b-3: cada «Generar» lleva su número; si se vuelve atrás mientras trabaja, su resultado se descarta
  const oyentes = new Set();

  const fasesRedactor = new Set([
    'redactar_cargando',
    'redactar',
    'libro_cargando',
    'libro'
  ]);

  const redactor = crearControladorRedactor({
    propias,
    navegar,
    fijarRuta: notificarRuta
  });

  redactor.suscribir((stRedactor) => {
    if (fasesRedactor.has(stRedactor?.fase) || (estado && fasesRedactor.has(estado?.fase))) {
      emitir(stRedactor);
    }
  });

  // Actualiza el estado interno y notifica a todos los observadores registrados con copias defensivas.
  function emitir(nuevoEstado) {
    estado = clonarEstado(nuevoEstado);
    const paraOyentes = clonarEstado(estado);
    for (const fn of [...oyentes]) {
      fn(paraOyentes);
    }
    return estado;
  }

  // Notifica la ruta activa al enrutador externo si está configurado.
  function notificarRuta(sub) {
    if (typeof fijarRuta === 'function') {
      try {
        fijarRuta(sub);
      } catch (_) {}
    }
  }

  // Transiciona a la fase de error adaptando el mensaje si ocurre durante la generación de misiones o campañas.
  function error(err, volverA) {
    const esCampana = volverA === 'campana_formulario' || volverA === 'campana_previa';
    const mensajeOcupado = esCampana
      ? 'Ya se está montando otra cosa; espera a que termine.'
      : 'Ya se está montando otra misión; espera a que termine.';

    const mensaje =
      err?.codigo === 'ocupado' || err?.estado === 409
        ? mensajeOcupado
        : (err?.mensaje ?? 'No se pudo completar la operación.');

    return emitir({
      fase: 'error',
      codigo: err?.codigo ?? (err?.estado === 409 ? 'ocupado' : 'error'),
      mensaje,
      volverA
    });
  }

  // Gestiona la apertura de pantallas a partir de una subruta normalizada.
  async function abrirSubRuta(sub) {
    const s = normalizarSubRuta(sub);
    if (s.startsWith('redactar/')) {
      const id = s.slice('redactar/'.length);
      return abrirRedactor(id);
    }
    if (s.startsWith('libro/')) {
      const id = s.slice('libro/'.length);
      return abrirLibro(id);
    }
    if (s === 'campana') {
      return abrirCampana();
    }
    if (s === 'campana/guiada') {
      return abrirCampanaGuiada();
    }
    if (s === 'campana/aleatoria') {
      return abrirCampanaAleatoria();
    }
    if (s === 'sorprendeme') {
      return abrirSorprendeme();
    }
    if (s === 'a-mi-gusto' || s === 'a_mi_gusto') {
      return abrirAMiGusto();
    }
    return estado;
  }

  // Controla la inicialización única o compartida entre llamadas concurrentes.
  let iniciando = null;
  function iniciar(rutaInicial) {
    if (iniciando) {
      if (rutaInicial) {
        return iniciando.then(() => abrirSubRuta(rutaInicial));
      }
      return iniciando;
    }
    iniciando = iniciarDeVerdad(rutaInicial).then((resultado) => {
      const fasesEstables = new Set(['portada', 'campana_elegir', 'campana_formulario', 'formulario']);
      if (!fasesEstables.has(resultado?.fase)) {
        iniciando = null;
      }
      return resultado;
    });
    return iniciando;
  }

  // Realiza la comprobación de estado de la API y carga inicial de catálogos y opciones vivas.
  async function iniciarDeVerdad(rutaInicial) {
    emitir({ fase: 'cargando' });
    const est = await cliente.estado();

    if (!est.disponible) {
      const motivosSinServidor = new Set(['sin_servidor', 'api_apagada', 'unidad_c']);
      if (motivosSinServidor.has(est.motivo)) {
        return emitir({
          fase: 'sin_servidor',
          mensaje: est.mensaje
        });
      }
      return emitir({
        fase: 'sin_python',
        mensaje: est.mensaje,
        motivo: est.motivo
      });
    }

    try {
      opciones = await cliente.opciones();
      emitir({
        fase: 'portada',
        opciones
      });
      if (rutaInicial) {
        return abrirSubRuta(rutaInicial);
      }
      return estado;
    } catch (e) {
      return error(e, 'portada');
    }
  }

  // Abre la pantalla de selección de modalidad de campaña.
  async function abrirCampana() {
    notificarRuta('campana');
    return emitir({
      fase: 'campana_elegir',
      opciones
    });
  }

  // Abre el formulario para diseñar una campaña en modalidad guiada.
  async function abrirCampanaGuiada() {
    notificarRuta('campana/guiada');
    ultimoModoCampana = 'guiada';
    ultimoValoresCampana = valoresCampana(opciones, 'guiada', azar);
    return emitir({
      fase: 'campana_formulario',
      modo: 'guiada',
      opciones,
      valores: ultimoValoresCampana,
      errores: {}
    });
  }

  // Abre el formulario para diseñar una campaña en modalidad aleatoria.
  async function abrirCampanaAleatoria() {
    notificarRuta('campana/aleatoria');
    ultimoModoCampana = 'aleatoria';
    ultimoValoresCampana = valoresCampana(opciones, 'aleatoria', azar);
    return emitir({
      fase: 'campana_formulario',
      modo: 'aleatoria',
      opciones,
      valores: ultimoValoresCampana,
      errores: {}
    });
  }

  // Ejecuta la generación de campaña en segundo plano y coordina el sondeo de progreso.
  async function generarCampana() {
    const v = estado.valores;
    const modo = estado.modo;
    const val = validarCampana(v, opciones, modo);

    if (!val.ok) {
      return emitir({
        ...estado,
        errores: val.errores
      });
    }

    trabajoCampanaEnCurso = true;
    canceladoCampana = false;
    ultimoValoresCampana = v;
    ultimoModoCampana = modo;

    let resCampana;
    try {
      const peticion = peticionCampana(v, modo);
      resCampana = await cliente.campana(peticion);
    } catch (e) {
      trabajoCampanaEnCurso = false;
      if (
        e?.codigo === 'expansiones_insuficientes' ||
        (e?.codigo === 'peticion_invalida' && e?.campo === 'expansiones')
      ) {
        return emitir({
          fase: 'campana_formulario',
          modo,
          opciones,
          valores: v,
          errores: {
            expansiones: e.mensaje
          }
        });
      }
      return error(e, 'campana_formulario');
    }

    const trabajoId = resCampana?.trabajo;
    emitir({
      fase: 'campana_trabajando',
      modo,
      opciones,
      valores: v,
      trabajo: {
        id: trabajoId,
        estado: resCampana?.estado ?? 'trabajando',
        progreso: resCampana?.progreso ?? { hecho: 0, total: (v.misiones ?? 5) + 2, texto: '' },
        segundos: resCampana?.segundos ?? 0
      },
      cancelando: false
    });

    try {
      const resultado = await sondeoCampanaTrabajo({
        cliente,
        trabajoId,
        modo,
        valores: v,
        opciones,
        esperar,
        emitir,
        esCancelado: () => canceladoCampana,
        ahora,
        tiempoCampanaMs
      });
      return resultado ?? estado;
    } finally {
      trabajoCampanaEnCurso = false;
    }
  }

  // Ejecuta la generación de misión suelta o campaña según la fase de formulario activa.
  async function generar() {
    if (estado.fase === 'generando' || estado.fase === 'campana_trabajando' || trabajoCampanaEnCurso) {
      return estado;
    }

    if (estado.fase === 'campana_formulario') {
      return generarCampana();
    }

    if (estado.fase !== 'formulario') {
      return estado;
    }

    const v = estado.valores;
    const modo = estado.modo;
    const val = validar(v, opciones);

    if (!val.ok) {
      return emitir({
        ...estado,
        errores: val.errores
      });
    }

    ultimoValoresFormulario = v;

    const marcaTiempo = typeof ahora === 'function' ? ahora() : ahora;
    emitir({
      fase: 'generando',
      modo,
      opciones,
      valores: v,
      inicio: Number(marcaTiempo)
    });

    const miGeneracion = ++generacionActual;
    try {
      const generacion = await cliente.generar(peticionDe(v));
      if (miGeneracion !== generacionActual) return estado; // el jugador volvió atrás: este resultado ya no se enseña
      return emitir({
        fase: 'previa',
        modo,
        opciones,
        generacion,
        resumen: resumenDe(generacion, opciones),
        plano: planoDe(generacion.paquete),
        guardado: null,
        copiado: false
      });
    } catch (e) {
      if (miGeneracion !== generacionActual) return estado;
      if (
        e?.codigo === 'expansiones_insuficientes' ||
        (e?.codigo === 'peticion_invalida' && e?.campo === 'expansiones')
      ) {
        return emitir({
          fase: 'formulario',
          modo,
          opciones,
          valores: v,
          errores: {
            expansiones: e.mensaje
          }
        });
      }
      return error(e, 'formulario');
    }
  }

  // Abre la modalidad Sorpréndeme generando de forma inmediata con valores al azar.
  async function abrirSorprendeme() {
    origen = 'sorprendeme';
    emitir({
      fase: 'formulario',
      modo: origen,
      opciones,
      valores: valoresAlAzar(opciones, azar),
      errores: {}
    });
    return generar();
  }

  // Abre la pantalla del formulario con valores por defecto para configurar la misión a gusto.
  async function abrirAMiGusto() {
    origen = 'a_mi_gusto';
    return emitir({
      fase: 'formulario',
      modo: origen,
      opciones,
      valores: valoresPorDefecto(opciones, azar),
      errores: {}
    });
  }

  // Modifica un campo del formulario activo y reinicia cualquier error previo de ese campo.
  async function cambiar(campo, valor) {
    if (estado.fase === 'campana_formulario') {
      const camposCampana = ['misiones', 'heroes', 'tema', 'dificultad', 'semilla', 'nombre', 'expansiones'];
      if (!camposCampana.includes(campo)) {
        return estado;
      }
      const nuevosValores = {
        ...estado.valores,
        [campo]: campo === 'heroes' || campo === 'expansiones' ? [...(valor ?? [])] : valor
      };
      const nuevosErrores = { ...estado.errores };
      delete nuevosErrores[campo];
      ultimoValoresCampana = nuevosValores;
      return emitir({
        ...estado,
        valores: nuevosValores,
        errores: nuevosErrores
      });
    }

    const camposValidos = ['heroes', 'tipo', 'tema', 'dificultad', 'semilla', 'expansiones'];
    if (estado.fase !== 'formulario' || !camposValidos.includes(campo)) {
      return estado;
    }

    const nuevosValores = {
      ...estado.valores,
      [campo]: campo === 'heroes' || campo === 'expansiones' ? [...(valor ?? [])] : valor
    };
    const nuevosErrores = {
      ...estado.errores,
      [campo]: undefined
    };
    ultimoValoresFormulario = nuevosValores;

    return emitir({
      ...estado,
      valores: nuevosValores,
      errores: nuevosErrores
    });
  }

  // Cancela un trabajo de generación de campaña o acción del redactor en curso.
  async function cancelar() {
    if (fasesRedactor.has(estado.fase)) {
      return redactor.cancelar();
    }
    if (estado.fase !== 'campana_trabajando' || estado.cancelando) {
      return estado;
    }
    canceladoCampana = true;
    const trabajoId = estado.trabajo?.id;
    emitir({
      ...estado,
      cancelando: true
    });
    if (trabajoId) {
      await cancelarCampanaTrabajo({ cliente, trabajoId });
    }
    return emitir({
      fase: 'campana_formulario',
      modo: estado.modo,
      opciones,
      valores: estado.valores,
      errores: {}
    });
  }

  // Solicita otra misión o campaña conservando los parámetros elegidos y limpiando el código de semilla.
  async function otraDistinta() {
    if (estado.fase === 'campana_previa') {
      return emitir({
        fase: 'campana_formulario',
        modo: estado.modo,
        opciones,
        valores: {
          ...estado.valores,
          semilla: ''
        },
        errores: {}
      });
    }

    if (estado.fase !== 'previa') {
      return estado;
    }
    if (estado.modo === 'sorprendeme') {
      return abrirSorprendeme();
    }

    const peticionPaquete = estado.generacion?.paquete?.peticion ?? {};
    const expansionesConservadas = Array.isArray(peticionPaquete.expansiones)
      ? [...peticionPaquete.expansiones]
      : Array.isArray(estado.valores?.expansiones)
        ? [...estado.valores.expansiones]
        : Array.isArray(ultimoValoresFormulario?.expansiones)
          ? [...ultimoValoresFormulario.expansiones]
          : [];

    const v = {
      ...valoresPorDefecto(opciones, azar),
      ...peticionDe(peticionPaquete),
      semilla: '',
      heroes: [...(peticionPaquete.heroes ?? [])],
      expansiones: expansionesConservadas
    };
    ultimoValoresFormulario = v;

    return emitir({
      fase: 'formulario',
      modo: 'a_mi_gusto',
      opciones,
      valores: v,
      errores: {}
    });
  }

  // Guarda en disco la misión o campaña generada y opcionalmente navega a su sección de juego.
  async function guardar({ jugar = false, nombre_corto } = {}) {
    if (estado.fase === 'campana_previa') {
      previaAnteriorCampana = estado;
      emitir({
        fase: 'campana_guardando',
        modo: estado.modo,
        opciones,
        valores: estado.valores,
        generacion: estado.generacion,
        resumen: estado.resumen
      });

      try {
        const nombreFinal = nombre_corto !== undefined ? nombre_corto : estado.valores?.nombre;
        const res = await cliente.guardarCampana({
          ticket: previaAnteriorCampana.generacion?.ticket,
          ...(nombreFinal ? { nombre_corto: nombreFinal } : {})
        });

        const nuevoEstado = emitir({
          fase: 'campana_previa',
          modo: previaAnteriorCampana.modo,
          opciones,
          valores: previaAnteriorCampana.valores,
          generacion: previaAnteriorCampana.generacion,
          resumen: previaAnteriorCampana.resumen,
          guardado: {
            fichero: res.fichero,
            id: res.id,
            repetida: Boolean(res.repetida)
          }
        });

        if (jugar) {
          const sub = res.id;
          if (typeof navegar === 'function') {
            navegar('campanas', { sub });
          } else if (typeof fijarRuta === 'function') {
            fijarRuta('campanas', sub);
          }
        }

        return nuevoEstado;
      } catch (e) {
        return error(e, 'campana_previa');
      }
    }

    if (estado.fase !== 'previa') {
      return estado;
    }

    previaAnterior = estado;
    emitir({
      fase: 'guardando',
      modo: estado.modo,
      opciones,
      generacion: estado.generacion,
      resumen: estado.resumen,
      plano: estado.plano
    });

    try {
      const g = await cliente.guardar({
        ticket: previaAnterior.generacion.ticket,
        nombre_corto
      });
      const nuevoEstado = emitir({
        ...previaAnterior,
        guardado: {
          fichero: g.fichero,
          id: g.id
        }
      });

      if (jugar) {
        const sub = `nueva/mision/${encodeURIComponent(g.id)}`;
        if (typeof navegar === 'function') {
          navegar('jugar', { sub });
        } else if (typeof fijarRuta === 'function') {
          fijarRuta('jugar', sub);
        }
      }

      return nuevoEstado;
    } catch (e) {
      return error(e, 'previa');
    }
  }

  // Copia la petición de redacción literaria al portapapeles del sistema (solo misiones individuales).
  async function copiarPeticion() {
    if (estado.fase !== 'previa' || !portapapeles?.escribir) {
      return { ok: false };
    }

    try {
      const texto = peticionDeRedaccion(estado.generacion, {
        fichero: estado.guardado?.fichero
      });
      await portapapeles.escribir(texto);
      emitir({
        ...estado,
        copiado: true
      });
      return { ok: true };
    } catch {
      return { ok: false };
    }
  }

  // Abre el redactor de textos de una campaña indicada por su ID.
  async function abrirRedactor(id) {
    return redactor.abrirRedactor(id);
  }

  // Abre el visor del libro para leer e imprimir de una campaña indicada por su ID.
  async function abrirLibro(id) {
    return redactor.abrirLibro(id);
  }

  // Navega hacia la pantalla de redacción de textos para la campaña recién guardada.
  function irARedactar() {
    const id = estado.guardado?.id;
    if (!id) return estado;
    const sub = `redactar/${encodeURIComponent(id)}`;
    if (typeof navegar === 'function') {
      navegar('generar', { sub });
    } else if (typeof fijarRuta === 'function') {
      fijarRuta('generar', sub);
    }
    return abrirRedactor(id);
  }

  // Regresa a la pantalla o fase anterior adecuada según el estado activo.
  async function volver() {
    if (fasesRedactor.has(estado.fase)) {
      redactor.cancelar();
      return emitir({
        fase: 'portada',
        opciones
      });
    }
    if (estado.fase === 'campana_trabajando') {
      return cancelar();
    }
    if (estado.fase === 'campana_previa') {
      return emitir({
        fase: 'campana_formulario',
        modo: estado.modo,
        opciones,
        valores: estado.valores,
        errores: {}
      });
    }
    if (estado.fase === 'campana_formulario') {
      return emitir({
        fase: 'campana_elegir',
        opciones
      });
    }
    if (estado.fase === 'campana_elegir') {
      return emitir({
        fase: 'portada',
        opciones
      });
    }

    if (estado.fase === 'generando' || estado.fase === 'previa') {
      // A10b-3: de la vista previa (o mientras se monta) se vuelve a lo que el jugador rellenó; en «Sorpréndeme» no hay formulario que enseñar.
      if (estado.fase === 'generando') generacionActual += 1;
      if (estado.modo === 'sorprendeme') {
        return emitir({ fase: 'portada', opciones });
      }
      return emitir({
        fase: 'formulario',
        modo: estado.modo ?? origen,
        opciones,
        valores: estado.valores ?? ultimoValoresFormulario ?? valoresPorDefecto(opciones, azar),
        errores: {}
      });
    }

    if (estado.fase === 'error') {
      if (estado.volverA === 'campana_previa' && previaAnteriorCampana) {
        return emitir(previaAnteriorCampana);
      }
      if (estado.volverA === 'campana_formulario') {
        const modo = estado.modo ?? ultimoModoCampana ?? 'guiada';
        const valores = estado.valores ?? ultimoValoresCampana ?? valoresCampana(opciones, modo, azar);
        return emitir({
          fase: 'campana_formulario',
          modo,
          opciones,
          valores,
          errores: {}
        });
      }
      if (estado.volverA === 'previa' && previaAnterior) {
        return emitir(previaAnterior);
      }
      if (estado.volverA === 'formulario') {
        const valores = estado.valores ?? ultimoValoresFormulario ?? valoresPorDefecto(opciones, azar);
        return emitir({
          fase: 'formulario',
          modo: origen,
          opciones,
          valores,
          errores: {}
        });
      }
    }

    return emitir({
      fase: 'portada',
      opciones
    });
  }

  // «‹ Volver» de la barra de la app (decisión 142): da UN paso atrás dentro de Generar y devuelve true. Devuelve false cuando no hay nada atrás
  // (portada y pantallas de aviso), y entonces la barra lleva a la pantalla anterior de la app. Redactar y libro se abren desde otras pantallas
  // (Campañas o el guardado de una campaña): se deja Generar en su portada y se devuelve false para que la barra siga a la pantalla de donde se vino.
  function volverUnPaso() {
    const fase = estado.fase;
    if (fase === 'cargando' || fase === 'sin_servidor' || fase === 'sin_python' || fase === 'portada') return false;
    if (fase === 'guardando' || fase === 'campana_guardando') return true; // se está guardando: es un instante
    if (fasesRedactor.has(fase)) {
      redactor.cancelar();
      emitir({ fase: 'portada', opciones });
      return false;
    }
    void volver();
    return true;
  }

  // Devuelve una copia defensiva del estado reactivo actual.
  function actual() {
    return clonarEstado(estado);
  }

  // Suscribe una función de devolución que se llamará ante cualquier cambio de estado.
  function suscribir(fn) {
    oyentes.add(fn);
    return () => {
      oyentes.delete(fn);
    };
  }

  return {
    iniciar,
    abrirSorprendeme,
    abrirAMiGusto,
    abrirCampana,
    abrirCampanaGuiada,
    abrirCampanaAleatoria,
    cambiar,
    generar,
    otraDistinta,
    guardar,
    cancelar,
    copiarPeticion,
    volver,
    volverUnPaso,
    actual,
    suscribir,
    abrirRedactor,
    abrirLibro,
    irARedactar,
    elegirPieza: (p) => redactor.elegirPieza(p),
    pegar: (t) => redactor.pegar(t),
    revisar: () => redactor.revisar(),
    aplicar: () => redactor.aplicar(),
    deshacer: () => redactor.deshacer(),
    guardarLibro: (f) => redactor.guardarLibro(f)
  };
}
