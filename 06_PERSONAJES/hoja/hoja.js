// 06_PERSONAJES · hoja.js
// Pantalla principal de Personajes (A8c).
// ESM sin dependencias, subconjunto de DOM de PANTALLA.md.
// Código limpio A8c: subconjunto DOM estándar y lectura de propiedades en eventos.

import { dibujarCarta } from './carta_vista.js';
import { dibujarSelectorPersonajes, dibujarPanelNuevo } from './selector_vista.js';
import { crearEstadoHuecos, dibujarHojaEquipo } from './equipo_huecos.js';
import { SIN_NOMBRE, SIN_NOMBRE_OBJETO } from './textos.js';
import {
  dibujarCabeceraPersonaje,
  dibujarFranjaMuerto,
  dibujarContadores,
  dibujarDados,
  dibujarOro,
  dibujarEquipo,
  dibujarHechizos,
  dibujarHabilidades,
  dibujarMisiones,
  dibujarRecompensa,
  dibujarHistorial,
  dibujarAcciones
} from './secciones_vista.js';
import { ataqueGuardadoAlDia, textoAtaquePersonaje } from '../calculo/ataque_ficha.js';

function buscarEn(nodo, attr, val) {
  if (!nodo) return null;
  if (nodo.getAttribute?.(attr) === String(val)) return nodo;
  for (const hijo of nodo.children ?? []) {
    const hallado = buscarEn(hijo, attr, val);
    if (hallado) return hallado;
  }
  return null;
}

function buscarEnTodos(nodo, attr, val) {
  const salida = [];
  if (!nodo) return salida;
  if (nodo.getAttribute?.(attr) === String(val)) salida.push(nodo);
  for (const hijo of nodo.children ?? []) {
    salida.push(...buscarEnTodos(hijo, attr, val));
  }
  return salida;
}

function asegurarEstilosHoja(doc) {
  const head = doc?.head || doc?.defaultView?.document?.head || (typeof document !== 'undefined' ? document?.head : null);
  if (!head) return;
  const yaExiste = Array.from(head.children || []).some(
    (c) => c.getAttribute?.('id') === 'hoja-estilo' || c.id === 'hoja-estilo'
  );
  if (!yaExiste) {
    const link = doc.createElement('link');
    link.setAttribute('rel', 'stylesheet');
    link.setAttribute('id', 'hoja-estilo');
    link.id = 'hoja-estilo';
    link.setAttribute('href', new URL('./estilo.css', import.meta.url).href);
    head.append(link);
  }
  const yaExisteResumen = Array.from(head.children || []).some(
    (c) => c.getAttribute?.('id') === 'resumen-estilo' || c.id === 'resumen-estilo'
  );
  if (!yaExisteResumen) {
    const linkR = doc.createElement('link');
    linkR.setAttribute('rel', 'stylesheet');
    linkR.setAttribute('id', 'resumen-estilo');
    linkR.id = 'resumen-estilo';
    linkR.setAttribute('href', new URL('./resumen.css', import.meta.url).href);
    head.append(linkR);
  }
}

function descargarArchivo(doc, arch) {
  if (!arch || !arch.texto) return;
  if (typeof globalThis.URL?.createObjectURL === 'function') {
    try {
      const blob = new Blob([arch.texto], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = doc.createElement('a');
      a.setAttribute('download', arch.nombre || 'personaje.deshero.json');
      a.setAttribute('href', url);
      a.click();
      URL.revokeObjectURL(url);
    } catch (_) {}
  }
}

export function montarHoja(raiz, { controlador, ctx, urlImagen, ficheros } = {}) {
  const doc = raiz.ownerDocument;
  asegurarEstilosHoja(doc);

  const ficherosInstancia = ficheros ?? ctx?.ficheros ?? (typeof controlador?.ficheros === 'function' ? controlador.ficheros() : null);

  const resolverUrlImagen = typeof urlImagen === 'function'
    ? urlImagen
    : (typeof ctx?.urlImagen === 'function' ? ctx.urlImagen : null);

  let desmontado = false;
  let cantidadElegida = 1;
  let panelNuevoAbierto = false, desgloseAbierto = false;
  let confirmandoMuerte = false, confirmandoBorrar = false;
  let confirmandoVaciar = false;
  let verTodoEquipo = false;
  let renombrando = false, listaAbierta = false;
  let ladoCarta = 'anverso';

  let crearNombre = '', crearJugador = '', crearHeroe = '';
  let nuevoNombreInput = '', cantidadOroInput = '10';
  let objetoSeleccionado = '';
  const estadoHuecos = crearEstadoHuecos();
  let misionNombre = '', misionResultado = 'victoria', misionOro = '';
  let enfocarHeroe = false;
  let desplazarANuevoAlAbrir = false;

  // A8e: Selector de importar y estado de exportación con ficheros
  let contenedorImportarPersonaje = null;
  let selectorImportarPersonaje = null;
  let importarAbierto = false;

  const resumirPersonaje = (clase, docP) => {
    const p = docP?.personaje ?? docP ?? {};
    const nombre = docP?.personaje?.nombre ?? docP?.nombre ?? (typeof ficherosInstancia?.nombreLegible === 'function' ? ficherosInstancia.nombreLegible('personajes', docP) : SIN_NOMBRE);
    const titulo = nombre || SIN_NOMBRE;

    const partes = [];
    const claseHeroe = p.clase ?? p.heroe ?? p.heroe_base;
    if (claseHeroe) {
      partes.push(String(claseHeroe));
    }
    if (p.nivel !== undefined && p.nivel !== null) {
      partes.push(`nivel ${p.nivel}`);
    }
    const detalle = partes.join(' · ');
    return { titulo, detalle };
  };

  if (typeof ficherosInstancia?.dibujarSelector === 'function') {
    contenedorImportarPersonaje = doc.createElement('div');
    contenedorImportarPersonaje.className = 'ficheros-importar-personaje';

    selectorImportarPersonaje = ficherosInstancia.dibujarSelector(contenedorImportarPersonaje, {
      clase: 'personajes',
      titulo: 'Importar personaje',
      resumir: resumirPersonaje,
      alElegir: (texto) => {
        let res = null;
        if (typeof controlador?.importarTexto === 'function') {
          res = controlador.importarTexto(texto);
        }
        if (res?.aceptada !== false) {
          importarAbierto = false;
        }
        if (typeof selectorImportarPersonaje?.actualizar === 'function') {
          selectorImportarPersonaje.actualizar();
        }
        render();
      },
    });
  }

  let textoAvisoExportar = null;
  let mostrarPanelFicheros = false;
  let panelFicherosEl = null;
  let selectorPanelFicheros = null;
  let desengancharSelector = null;

  async function bajarCopia(nombre, texto) {
    if (typeof ficherosInstancia?.bajar === 'function') {
      try {
        await ficherosInstancia.bajar(nombre, texto);
        return;
      } catch (_) {}
    }
    descargarArchivo(doc, { nombre, texto });
  }

  function cerrarPanelFicheros() {
    mostrarPanelFicheros = false;
    if (desengancharSelector) {
      desengancharSelector();
      desengancharSelector = null;
    }
    if (selectorPanelFicheros) {
      try { selectorPanelFicheros.desmontar?.(); } catch (_) {}
      selectorPanelFicheros = null;
    }
    panelFicherosEl = null;
  }

  function engancharReintento(act) {
    if (desengancharSelector) desengancharSelector();

    let reintentando = false;
    const comprobarYReintentar = async () => {
      if (reintentando || !mostrarPanelFicheros) return;
      reintentando = true;
      try {
        const est = typeof ficherosInstancia?.estado === 'function' ? await ficherosInstancia.estado() : null;
        if (!est) return;
        const hayCarpeta = est.modo === 'interno' ||
          (est.modo === 'disco' && (est.permiso === 'concedido' || est.permiso === 'granted' || est.permiso === null));
        if (hayCarpeta && mostrarPanelFicheros) {
          await intentarGuardarPersonaje(act);
        }
      } catch (_) {
      } finally {
        reintentando = false;
      }
    };

    const origElegir = ficherosInstancia?.elegirCarpeta;
    const origInterno = ficherosInstancia?.usarInterno;
    const origPermiso = ficherosInstancia?.darPermiso;

    if (typeof origElegir === 'function') {
      ficherosInstancia.elegirCarpeta = async (...args) => {
        const res = await origElegir.apply(ficherosInstancia, args);
        await comprobarYReintentar();
        return res;
      };
    }
    if (typeof origInterno === 'function') {
      ficherosInstancia.usarInterno = async (...args) => {
        const res = await origInterno.apply(ficherosInstancia, args);
        await comprobarYReintentar();
        return res;
      };
    }
    if (typeof origPermiso === 'function') {
      ficherosInstancia.darPermiso = async (...args) => {
        const res = await origPermiso.apply(ficherosInstancia, args);
        await comprobarYReintentar();
        return res;
      };
    }

    const onPanelClick = () => {
      Promise.resolve().then(comprobarYReintentar);
    };
    if (panelFicherosEl) {
      panelFicherosEl.addEventListener('click', onPanelClick);
    }

    desengancharSelector = () => {
      if (origElegir) ficherosInstancia.elegirCarpeta = origElegir;
      if (origInterno) ficherosInstancia.usarInterno = origInterno;
      if (origPermiso) ficherosInstancia.darPermiso = origPermiso;
      if (panelFicherosEl) panelFicherosEl.removeEventListener('click', onPanelClick);
      desengancharSelector = null;
    };
  }

  function abrirPanelFicheros(act) {
    mostrarPanelFicheros = true;
    if (!panelFicherosEl) {
      panelFicherosEl = doc.createElement('div');
      panelFicherosEl.setAttribute('data-hoja', 'panel-ficheros');

      if (typeof ficherosInstancia?.dibujarSelector === 'function') {
        selectorPanelFicheros = ficherosInstancia.dibujarSelector(panelFicherosEl, {
          clase: 'personajes',
          titulo: 'Elegir dónde guardar',
          resumir: resumirPersonaje,
          alElegir: (texto) => {
            if (typeof controlador?.importarTexto === 'function') {
              controlador.importarTexto(texto);
            }
          },
        });
      }
    }
    engancharReintento(act);
    render();
  }

  async function intentarGuardarPersonaje(act) {
    let resp = null;
    if (typeof controlador?.pedir === 'function') resp = controlador.pedir({ tipo: 'exportar' });
    if (resp && resp.aceptada === false) return;
    const arch = typeof controlador?.archivoDescargable === 'function' ? controlador.archivoDescargable() : null;
    if (!arch || !arch.texto) return;

    const fechaHoy = typeof controlador?.hoy === 'function' ? controlador.hoy() : new Date().toISOString().slice(0, 10);
    const nomLegible = typeof ficherosInstancia?.nombreLegible === 'function'
      ? ficherosInstancia.nombreLegible('personajes', act)
      : (act.nombre || SIN_NOMBRE);
    const nomFichero = typeof ficherosInstancia?.nombreFichero === 'function'
      ? ficherosInstancia.nombreFichero(nomLegible, fechaHoy)
      : (arch.nombre || `${act.id}.deshero.json`);

    try {
      const resGuardar = await ficherosInstancia.guardar('personajes', {
        nombre: nomLegible,
        id: act.id,
        texto: arch.texto,
      });
      const estado = typeof ficherosInstancia.estado === 'function' ? await ficherosInstancia.estado() : {};
      const etiqueta = estado?.etiqueta ?? '';
      let donde = etiqueta;
      if (etiqueta.startsWith('carpeta')) {
        donde = `en ${etiqueta}`;
      }
      textoAvisoExportar = `Guardado: ${resGuardar?.fichero ?? nomFichero}${donde ? ` (${donde})` : ''}`;
      cerrarPanelFicheros();
      render();
      if (typeof selectorImportarPersonaje?.actualizar === 'function') {
        selectorImportarPersonaje.actualizar();
      }
    } catch (err) {
      const codigo = err?.codigo;
      if (codigo === 'carpeta_sin_elegir' || codigo === 'carpeta_sin_permiso') {
        abrirPanelFicheros(act);
      } else {
        bajarCopia(nomFichero, arch.texto);
      }
    }
  }

  function render() {
    if (desmontado) return;

    raiz.setAttribute('data-hoja', 'raiz');
    const sinCat = typeof controlador?.sinCatalogo === 'function' ? controlador.sinCatalogo() : false;
    const cargando = typeof controlador?.cargando === 'function' ? controlador.cargando() : false;

    if (cargando) raiz.setAttribute('data-estado-hoja', 'cargando');
    else if (sinCat) raiz.setAttribute('data-estado-hoja', 'sin_catalogo');
    else raiz.setAttribute('data-estado-hoja', 'lista');

    const fragmentos = [];

    // 1. Aviso
    const aviso = typeof controlador?.aviso === 'function' ? controlador.aviso() : null;
    if (aviso) {
      const elAviso = doc.createElement('div');
      elAviso.setAttribute('data-zona', 'aviso');
      elAviso.setAttribute('data-tipo', aviso.tipo || 'info');
      elAviso.setAttribute('role', 'status');
      elAviso.setAttribute('aria-live', 'polite');

      const txt = doc.createElement('span');
      txt.textContent = aviso.texto || '';
      elAviso.append(txt);

      const btnCerrar = doc.createElement('button');
      btnCerrar.type = 'button';
      btnCerrar.setAttribute('type', 'button');
      btnCerrar.setAttribute('data-accion', 'cerrar-aviso');
      btnCerrar.setAttribute('aria-label', 'Cerrar aviso');
      btnCerrar.textContent = '✕';
      btnCerrar.addEventListener('click', () => {
        if (typeof controlador?.limpiarAviso === 'function') controlador.limpiarAviso();
        render();
      });
      elAviso.append(btnCerrar);
      fragmentos.push(elAviso);
    }

    // 2. Selector de personajes
    const lista = typeof controlador?.lista === 'function' ? (controlador.lista() || []) : [];
    const idActivo = typeof controlador?.idActivo === 'function' ? controlador.idActivo() : null;
    const activo = typeof controlador?.activo === 'function' ? controlador.activo() : null;
    const catalogo = typeof controlador?.catalogo === 'function' ? controlador.catalogo() : null;

    const nodoSelector = dibujarSelectorPersonajes(
      doc,
      {
        lista,
        idActivo,
        activo,
        abierta: listaAbierta,
        importarAbierto,
        sinCatalogo: sinCat,
        urlImagen: resolverUrlImagen,
        catalogo,
        nodoImportarFicheros: contenedorImportarPersonaje,
      },
      {
        onElegir(id) {
          listaAbierta = false;
          confirmandoBorrar = false;
          confirmandoVaciar = false;
          textoAvisoExportar = null;
          cerrarPanelFicheros();
          if (typeof controlador.elegir === 'function') controlador.elegir(id);
        },
        onToggleLista(ab) { listaAbierta = ab; if (ab) panelNuevoAbierto = false; },
        onToggleImportar(ab) { importarAbierto = ab; },
        onNuevo() {
          panelNuevoAbierto = !panelNuevoAbierto;
          if (panelNuevoAbierto) {
            listaAbierta = false;
            desplazarANuevoAlAbrir = true;
          }
          render();
        },
        onImportar(texto) {
          let res = null;
          if (typeof controlador.importarTexto === 'function') {
            res = controlador.importarTexto(texto);
          }
          if (res?.aceptada !== false) {
            importarAbierto = false;
          }
          render();
        }
      }
    );
    fragmentos.push(nodoSelector);

    // 3. Panel de creación de nuevo personaje
    if (panelNuevoAbierto) {
      const heroes = !sinCat && typeof controlador.heroesDisponibles === 'function' ? (controlador.heroesDisponibles() || []) : [];
      if (!crearHeroe && heroes.length > 0) crearHeroe = heroes[0].id;

      const nodoPanelNuevo = dibujarPanelNuevo(
        doc,
        {
          heroes,
          heroe: crearHeroe,
          nombre: crearNombre,
          jugador: crearJugador,
          urlImagen: resolverUrlImagen,
          resumenBase: (ref) => typeof controlador.resumenBase === 'function' ? controlador.resumenBase(ref) : null,
          entradaCatalogo: (ref) => typeof controlador.entradaCatalogo === 'function' ? controlador.entradaCatalogo(ref) : (catalogo?.personajes?.[ref] ?? null),
          catalogo,
          sinCatalogo: sinCat,
        },
        {
          onChangeHeroe(val) { crearHeroe = val; enfocarHeroe = true; },
          onInputNombre(val) { crearNombre = val; },
          onInputJugador(val) { crearJugador = val; },
          onCrear(payload) {
            panelNuevoAbierto = false; crearNombre = ''; crearJugador = ''; crearHeroe = '';
            if (typeof controlador.pedir === 'function') {
              const op = { tipo: 'crear', ...payload };
              // El bus real valida los mensajes antes de entregarlos. Las claves
              // opcionales ausentes se omiten: no deben viajar con valor undefined.
              if (op.nombre === undefined) delete op.nombre;
              if (op.jugador === undefined) delete op.jugador;
              controlador.pedir(op);
            }
          },
          onCancelar() { panelNuevoAbierto = false; render(); }
        }
      );
      fragmentos.push(nodoPanelNuevo);
    }

    // 4. Panel sustituir (si hay importación pendiente con id duplicado)
    const pendiente = typeof controlador.pendienteSustituir === 'function' ? controlador.pendienteSustituir() : null;
    if (pendiente) {
      const panelSust = doc.createElement('div');
      panelSust.setAttribute('data-panel', 'sustituir');

      const txtSust = doc.createElement('p');
      txtSust.textContent = 'Ya tienes un personaje guardado con ese nombre. ¿Quieres sustituirlo?';
      panelSust.append(txtSust);

      const btnSust = doc.createElement('button');
      btnSust.type = 'button';
      btnSust.setAttribute('type', 'button');
      btnSust.setAttribute('data-accion', 'sustituir');
      btnSust.textContent = 'Sustituir';
      btnSust.addEventListener('click', () => {
        if (typeof controlador.confirmarSustituir === 'function') controlador.confirmarSustituir();
      });
      panelSust.append(btnSust);

      const btnNoSust = doc.createElement('button');
      btnNoSust.type = 'button';
      btnNoSust.setAttribute('type', 'button');
      btnNoSust.setAttribute('data-accion', 'no-sustituir');
      btnNoSust.textContent = 'Cancelar';
      btnNoSust.addEventListener('click', () => {
        if (typeof controlador.limpiarAviso === 'function') controlador.limpiarAviso();
        render();
      });
      panelSust.append(btnNoSust);
      fragmentos.push(panelSust);
    }

    // 5. Carta del personaje activo y secciones
    if (activo) {
      const card = doc.createElement('div');
      card.setAttribute('data-carta', String(activo.id));

      const esMuerto = activo.estado === 'muerto';
      const carac = activo.caracteristicas || {}, actuales = carac.actuales || activo.actuales || {}, base = carac.base || activo.base || {};
      const pcVal = actuales.pc ?? activo.pc ?? 0, pcMaxVal = actuales.pc_max ?? base.pc_max ?? activo.pc_max ?? 0;
      const pmVal = actuales.pm ?? activo.pm ?? 0, pmMaxVal = actuales.pm_max ?? base.pm_max ?? activo.pm_max ?? 0;
      const oroVal = activo.oro ?? actuales.oro ?? 0;
      const atqVal = ataqueGuardadoAlDia(activo, catalogo) ?? actuales.ataque_dados ?? base.ataque_dados ?? activo.ataque_dados ?? 0;
      const atqTexto = textoAtaquePersonaje(activo, catalogo);
      const defVal = actuales.defensa_dados ?? base.defensa_dados ?? activo.defensa_dados ?? 0;
      const movVal = actuales.movimiento_dados ?? base.movimiento_dados ?? activo.movimiento_dados ?? 0;

      // Cabecera
      card.append(dibujarCabeceraPersonaje(
        doc,
        { nombre: activo.nombre, clase: activo.clase, jugador: activo.jugador, estado: activo.estado, renombrando, nuevoNombre: nuevoNombreInput },
        {
          onToggleRenombrar() {
            renombrando = !renombrando;
            if (renombrando) nuevoNombreInput = activo.nombre || '';
            render();
          },
          onInputNuevoNombre(val) { nuevoNombreInput = val; },
          onGuardarNombre(nom) {
            renombrando = false;
            if (nom && typeof controlador.pedir === 'function') controlador.pedir({ tipo: 'renombrar', nombre: nom });
          }
        }
      ));

      if (esMuerto) card.append(dibujarFranjaMuerto(doc));

      // Hoja de equipo: huecos, héroe en grises con sus cifras y mochila
      if (!sinCat) {
        const cambiar = (op) => {
          const res = typeof controlador.pedir === 'function' ? controlador.pedir(op) : null;
          if (res?.aceptada === false) render();
        };
        card.append(dibujarHojaEquipo(
          doc,
          {
            personaje: activo, catalogo, estado: estadoHuecos, urlImagen: resolverUrlImagen,
            bloqueo: esMuerto ? 'Ha muerto: ya no puede cambiar su equipo.' : '',
            aviso: aviso?.tipo === 'error' ? aviso.texto : '',
          },
          {
            onPoner(objeto, hueco) { cambiar({ tipo: 'equipar', objeto, equipado: true, ...(hueco ? { hueco } : {}) }); },
            onQuitar(objeto) { cambiar({ tipo: 'equipar', objeto, equipado: false }); },
          }
        ));
      }

      // Estructura de cuerpo para la carta y secciones
      const cuerpo = doc.createElement('div');
      cuerpo.className = 'cuerpo-personaje';

      // Columna izquierda: LA CARTA
      const colCarta = doc.createElement('div');
      colCarta.className = 'columna-carta';

      let entradaHeroe = typeof controlador.entradaCatalogo === 'function' ? controlador.entradaCatalogo(activo.heroe_base) : null;
      if (!entradaHeroe && catalogo?.personajes) entradaHeroe = catalogo.personajes[activo.heroe_base] || null;

      const equipadosNombres = (activo.equipo || [])
        .filter((eq) => typeof eq === 'object' && Boolean(eq.equipado))
        .map((eq) => {
          const ref = eq.ref || eq.id;
          return catalogo?.equipo?.[ref]?.nombre || catalogo?.mobiliario_tesoros_elementos?.[ref]?.nombre || SIN_NOMBRE_OBJETO;
        });

      const datosCarta = {
        id: activo.id, nombre: activo.nombre, titulo: entradaHeroe?.titulo, clase: activo.clase,
        heroe_base: activo.heroe_base, estado: activo.estado, imagenes: entradaHeroe?.imagenes,
        carta: entradaHeroe?.carta, carta_estado: entradaHeroe?.carta_estado,
        miniatura: entradaHeroe?.miniatura, miniatura_estado: entradaHeroe?.miniatura_estado,
        habilidad: entradaHeroe?.habilidad, pc: pcVal, pc_max: pcMaxVal, pm: pmVal, pm_max: pmMaxVal,
        ataque: atqVal, ataque_texto: atqTexto, defensa: defVal, movimiento: movVal, oro: oroVal, equipados: equipadosNombres
      };

      colCarta.append(dibujarCarta(doc, datosCarta, {
        urlImagen: resolverUrlImagen,
        lado: ladoCarta,
        onVoltear(nuevoLado) { ladoCarta = nuevoLado; }
      }));
      cuerpo.append(colCarta);

      // Columna derecha: demás secciones
      const colSecciones = doc.createElement('div');
      colSecciones.className = 'columna-secciones';

      // Contadores PC / PM y Selector de Cantidad
      colSecciones.append(dibujarContadores(
        doc,
        { cantidadElegida, pc: pcVal, pc_max: pcMaxVal, pm: pmVal, pm_max: pmMaxVal, esMuerto },
        {
          onElegirCantidad(i) { cantidadElegida = i; render(); },
          onAjustar(campo, delta, motivo) {
            if (typeof controlador.pedir === 'function') controlador.pedir({ tipo: 'ajustar', campo, delta, motivo });
          }
        }
      ));

      // Dados y Desglose
      const desgloseData = typeof controlador.desglose === 'function' ? controlador.desglose() : {};
      colSecciones.append(dibujarDados(
        doc,
        { ataque: atqVal, ataque_texto: atqTexto, defensa: defVal, movimiento: movVal, desgloseAbierto, desglose: desgloseData },
        { onToggleDesglose() { desgloseAbierto = !desgloseAbierto; render(); } }
      ));

      // Oro
      colSecciones.append(dibujarOro(
        doc,
        { oro: oroVal, cantidadOro: cantidadOroInput, esMuerto },
        {
          onInputOro(val) { cantidadOroInput = val; },
          onAjustarOro(delta, motivo) {
            if (typeof controlador.pedir === 'function') controlador.pedir({ tipo: 'ajustar_oro', delta, motivo });
          }
        }
      ));

      // Equipo y Añadir Objeto
      const opcionesEq = typeof controlador?.opcionesEquipo === 'function' ? (controlador.opcionesEquipo() || []) : [];
      const admiteObjeto = (id) => {
        if (typeof controlador?.puedeLlevar === 'function') {
          return Boolean(controlador.puedeLlevar(id));
        }
        if (typeof controlador?.motivoNoEquipable === 'function') {
          return controlador.motivoNoEquipable(id) === null;
        }
        return true;
      };
      const equipables = [];
      const noEquipables = [];
      for (const opEq of opcionesEq) {
        if (admiteObjeto(opEq.id)) {
          equipables.push(opEq);
        } else {
          noEquipables.push(opEq);
        }
      }
      const disponibles = verTodoEquipo ? [...equipables, ...noEquipables] : equipables;
      if (!disponibles.some((o) => o.id === objetoSeleccionado)) {
        objetoSeleccionado = disponibles[0]?.id || '';
      }

      colSecciones.append(dibujarEquipo(
        doc,
        {
          controlador,
          conHuecos: !sinCat,
          equipo: activo.equipo,
          catalogo,
          sinCatalogo: sinCat,
          esMuerto,
          opcionesEquipo: opcionesEq,
          equipables,
          noEquipables,
          verTodoEquipo,
          objetoSeleccionado
        },
        {
          controlador,
          puedeLlevar(ref) {
            return admiteObjeto(ref);
          },
          obtenerMotivoNoEquipable(ref) {
            return typeof controlador.motivoNoEquipable === 'function' ? controlador.motivoNoEquipable(ref) : null;
          },
          onEquipar(objeto, equipado) {
            if (typeof controlador.pedir === 'function') controlador.pedir({ tipo: 'equipar', objeto, equipado });
          },
          onChangeObjeto(val) { objetoSeleccionado = val; },
          onToggleVerTodoEquipo(val) {
            if (verTodoEquipo === val) return;
            verTodoEquipo = val;
            render();
          },
          onAnotarTesoro(objeto) {
            if (typeof controlador.pedir === 'function') controlador.pedir({ tipo: 'anotar_tesoro', objeto });
          },
          onComprar(objeto) {
            if (typeof controlador.pedir === 'function') controlador.pedir({ tipo: 'comprar', articulos: [{ ref: objeto }] });
          }
        }
      ));

      // Hechizos y Habilidades
      const nodoHechizos = sinCat ? dibujarHechizos(doc, { hechizos: activo.hechizos }) : null; // con catálogo salen en la mochila, con dibujo y efecto
      if (nodoHechizos) colSecciones.append(nodoHechizos);
      const nodoHabilidades = dibujarHabilidades(doc, { habilidades: activo.habilidades });
      if (nodoHabilidades) colSecciones.append(nodoHabilidades);

      // Misiones hechas
      const misionesList = activo.misiones || activo.misiones_hechas || [];
      colSecciones.append(dibujarMisiones(
        doc,
        { misiones: misionesList, misionNombre, misionResultado, misionOro, esMuerto },
        {
          onInputMisionNombre(val) { misionNombre = val; },
          onChangeMisionResultado(val) { misionResultado = val; },
          onInputMisionOro(val) { misionOro = val; },
          onAnotarMision(payload) {
            misionNombre = ''; misionOro = '';
            if (typeof controlador.pedir === 'function') controlador.pedir({ tipo: 'anotar_mision', ...payload });
          }
        }
      ));

      // Recompensa sugerida
      const recompensa = typeof controlador.recompensaSugerida === 'function' ? controlador.recompensaSugerida() : null;
      colSecciones.append(dibujarRecompensa(
        doc,
        { recompensa, esMuerto },
        {
          onAplicarRecompensa(rec) {
            const op = { tipo: 'aplicar_recompensa' };
            if (rec.oro !== undefined && rec.oro !== null) op.oro = rec.oro;
            if (Array.isArray(rec.objetos) && rec.objetos.length > 0) op.objetos = rec.objetos;
            if (Array.isArray(rec.hechizos) && rec.hechizos.length > 0) op.hechizos = rec.hechizos;
            if (typeof controlador.pedir === 'function') controlador.pedir(op);
            if (typeof controlador.descartarRecompensa === 'function') controlador.descartarRecompensa();
          },
          onDescartarRecompensa() {
            if (typeof controlador.descartarRecompensa === 'function') controlador.descartarRecompensa();
          }
        }
      ));

      // Historial
      const hist = activo.historial || [];
      const ultimaEntrada = hist.length > 0 ? hist[hist.length - 1] : null;
      const opInversa = (ultimaEntrada && typeof controlador.inversaDe === 'function')
        ? controlador.inversaDe(ultimaEntrada)
        : null;
      colSecciones.append(dibujarHistorial(
        doc,
        { historial: hist, opInversa, esMuerto, confirmandoVaciar },
        {
          onDeshacer(op) { if (typeof controlador.pedir === 'function') controlador.pedir(op); },
          onBorrarEntrada(indice) {
            if (typeof controlador.pedir === 'function') controlador.pedir({ tipo: 'borrar_historial', indice });
          },
          onPedirConfirmarVaciar() { confirmandoVaciar = true; render(); },
          onConfirmarVaciar() {
            confirmandoVaciar = false;
            if (typeof controlador.pedir === 'function') controlador.pedir({ tipo: 'borrar_historial' });
          },
          onCancelarVaciar() { confirmandoVaciar = false; render(); }
        }
      ));

      // Acciones (restaurar, marcar muerto, borrar, exportar)
      colSecciones.append(dibujarAcciones(
        doc,
        {
          nombre: activo.nombre,
          clase: activo.clase,
          esMuerto,
          confirmandoMuerte,
          confirmandoBorrar,
          conFicheros: Boolean(ficherosInstancia),
          avisoExportar: textoAvisoExportar,
          panelFicherosElemento: mostrarPanelFicheros ? panelFicherosEl : null,
        },
        {
          onRestaurar(que) {
            if (typeof controlador.pedir === 'function') controlador.pedir({ tipo: 'restaurar', que });
          },
          onPedirConfirmarMuerte() { confirmandoMuerte = true; render(); },
          onConfirmarMuerte() {
            confirmandoMuerte = false;
            if (typeof controlador.pedir === 'function') controlador.pedir({ tipo: 'marcar_muerto' });
          },
          onCancelarMuerte() { confirmandoMuerte = false; render(); },
          onPedirConfirmarBorrar() { confirmandoBorrar = true; render(); },
          onConfirmarBorrar() {
            confirmandoBorrar = false;
            if (typeof controlador.pedir === 'function') controlador.pedir({ tipo: 'borrar' });
          },
          onCancelarBorrar() { confirmandoBorrar = false; render(); },
          onExportar() {
            if (!ficherosInstancia) {
              let resp = null;
              if (typeof controlador.pedir === 'function') resp = controlador.pedir({ tipo: 'exportar' });
              if (resp && resp.aceptada === false) return;
              const arch = typeof controlador.archivoDescargable === 'function' ? controlador.archivoDescargable() : null;
              descargarArchivo(doc, arch);
            } else {
              intentarGuardarPersonaje(activo);
            }
          },
          onDescargarPersonaje() {
            if (!ficherosInstancia) return;
            let resp = null;
            if (typeof controlador?.pedir === 'function') resp = controlador.pedir({ tipo: 'exportar' });
            if (resp && resp.aceptada === false) return;
            const arch = typeof controlador?.archivoDescargable === 'function' ? controlador.archivoDescargable() : null;
            if (!arch || !arch.texto) return;

            const fechaHoy = typeof controlador?.hoy === 'function' ? controlador.hoy() : new Date().toISOString().slice(0, 10);
            const nomLegible = typeof ficherosInstancia?.nombreLegible === 'function'
              ? ficherosInstancia.nombreLegible('personajes', activo)
              : (activo.nombre || SIN_NOMBRE);
            const nomFichero = typeof ficherosInstancia?.nombreFichero === 'function'
              ? ficherosInstancia.nombreFichero(nomLegible, fechaHoy)
              : (arch.nombre || `${activo.id}.deshero.json`);

            bajarCopia(nomFichero, arch.texto);
          }
        }
      ));

      cuerpo.append(colSecciones);
      card.append(cuerpo);
      fragmentos.push(card);
    }

    raiz.replaceChildren(...fragmentos);

    if (desplazarANuevoAlAbrir) {
      const panelCreacion = buscarEn(raiz, 'data-hoja', 'creacion');
      // "auto" evita animaciones y respeta también prefers-reduced-motion.
      panelCreacion?.scrollIntoView?.({ block: 'start', behavior: 'auto' });
      desplazarANuevoAlAbrir = false;
    }

    if (enfocarHeroe) {
      const selHeroeEnTree = buscarEn(raiz, 'data-campo', 'heroe');
      selHeroeEnTree?.focus?.();
      enfocarHeroe = false;
    }
  }

  render();

  // «‹ Volver» de la barra de la app (decisión 142): cierra UNA cosa de las que hay abiertas (confirmaciones, renombrar, hoja de «Nuevo personaje»,
  // ficheros, importar, lista de personajes, desglose) y devuelve true; sin nada abierto devuelve false y la barra vuelve a la pantalla anterior.
  function volverUnPaso() {
    if (desmontado) return false;
    if (confirmandoMuerte) confirmandoMuerte = false;
    else if (confirmandoBorrar) confirmandoBorrar = false;
    else if (confirmandoVaciar) confirmandoVaciar = false;
    else if (renombrando) renombrando = false;
    else if (panelNuevoAbierto) panelNuevoAbierto = false;
    else if (mostrarPanelFicheros) cerrarPanelFicheros();
    else if (importarAbierto) importarAbierto = false;
    else if (listaAbierta) listaAbierta = false;
    else if (estadoHuecos.sel || estadoHuecos.hueco) { estadoHuecos.sel = null; estadoHuecos.hueco = null; }
    else if (desgloseAbierto) desgloseAbierto = false;
    else return false;
    render();
    return true;
  }
  const bajaVolver = ctx?.registrarVolver?.(volverUnPaso);

  const desuscrito = typeof controlador.suscribir === 'function'
    ? controlador.suscribir(() => { render(); })
    : null;

  return {
    desmontar() {
      desmontado = true;
      if (typeof bajaVolver === 'function') bajaVolver();
      cerrarPanelFicheros();
      if (selectorImportarPersonaje) {
        try { selectorImportarPersonaje.desmontar?.(); } catch (_) {}
        selectorImportarPersonaje = null;
      }
      if (typeof desuscrito === 'function') {
        desuscrito();
      } else if (desuscrito && typeof desuscrito.baja === 'function') {
        desuscrito.baja();
      } else if (desuscrito && typeof desuscrito.unsubscribe === 'function') {
        desuscrito.unsubscribe();
      }
      if (typeof raiz.replaceChildren === 'function') {
        raiz.replaceChildren();
      }
    }
  };
}
