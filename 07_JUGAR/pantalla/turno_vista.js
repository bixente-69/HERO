/**
 * 07_JUGAR/pantalla/turno_vista.js
 * Vista del turno simplificado de DesHero (A8d · E2):
 * - Barra fija de turno [data-zona="turno"] (Mover · Acción · Terminar · ⋯ Gratis)
 * - Panel de opciones [data-zona="menu-turno"] (Acción o Gratis)
 * - Hoja de selección de parámetro [data-zona="parametro"]
 * - Fondo transparente [data-zona="menu-fondo"]
 * Pura en DOM mínimo, sin innerHTML, sin dependencias externas.
 */

import { t, etiquetaAccion, textoMotivo, textoSalidaConfirmacion } from './textos.js';
import { parseCoord, rectanguloDeEnfoque } from './mapa_vista.js';
import { dibujarHojaElegir, prepararDatosAtaque, crearContenedorMiniaturaObjetivo } from './hoja_elegir_vista.js';
import { datosHojaUso, explicarMotivoUso } from './uso_vista.js';
export { rectanguloDeEnfoque };

/**
 * Resuelve el nombre legible de una figura, héroe, personaje o elemento de catálogo.
 * Limpia guiones bajos en el respaldo para evitar identificadores técnicos.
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

  if (typeof controlador?.heroes === 'function') {
    const hero = controlador.heroes().find((h) => h && (h.id === id || h.personaje === id));
    if (hero?.nombre) return hero.nombre;
    if (hero?.ref && typeof controlador?.nombre === 'function') {
      const nomRef = controlador.nombre(hero.ref);
      if (nomRef) return nomRef;
    }
  }

  if (typeof controlador?.hoja === 'function') {
    const h = controlador.hoja(id);
    if (h?.nombre) return h.nombre;
  }

  if (typeof controlador?.nombre === 'function') {
    const nom = controlador.nombre(id);
    if (nom) return nom;
  }

  if (typeof controlador?.entrada === 'function') {
    const ent = controlador.entrada(id);
    if (ent?.nombre) return ent.nombre;
    if (ent?.titulo) return ent.titulo;
  }

  return String(id).replace(/_/g, ' ');
}

/**
 * Helper para construir el texto descriptivo de una acción y sus variantes con parámetros.
 */
export function construirTextoAccion(item, controlador) {
  let texto = item.tipo === 'equipar' && item.equipado === false ? t('quitarse', {}, 'Quitarse') : etiquetaAccion(item.tipo);
  if (item.tipo === 'mirar' && item.direccion) {
    texto += ` (${item.direccion})`;
  } else if (item.tipo === 'abrir_puerta' && item.puerta) {
    const nom = resolverNombreActor(item.puerta, controlador);
    texto += ` (${nom || String(item.puerta).replace(/_/g, ' ')})`;
  } else if (item.tipo === 'abrir_puerta_secreta' && item.puerta) {
    const nom = resolverNombreActor(item.puerta, controlador);
    texto += ` (${nom || String(item.puerta).replace(/_/g, ' ')})`;
  } else if (item.tipo === 'cerrar_puerta' && item.puerta) {
    const nom = resolverNombreActor(item.puerta, controlador);
    texto += ` (${nom || String(item.puerta).replace(/_/g, ' ')})`;
  } else if (item.tipo === 'lanzar_hechizo' && item.hechizo) {
    const nom = resolverNombreActor(item.hechizo, controlador);
    texto += ` (${nom || String(item.hechizo).replace(/_/g, ' ')})`;
  } else if ((item.tipo === 'usar_objeto' || item.tipo === 'equipar' || item.tipo === 'dar_objeto') && item.objeto) {
    const nom = resolverNombreActor(item.objeto, controlador);
    texto += ` (${nom || String(item.objeto).replace(/_/g, ' ')})`;
  } else if (item.tipo === 'buscar_tesoro' && item.de) {
    texto = t('recoger_de_caido', { nombre: resolverNombreActor(item.de, controlador) }, 'Recoger las cosas del héroe caído');
  } else if (item.tipo === 'beber_pocion' && item.pocion) {
    // 25/12/2026: con dos pociones los botones salían iguales y no se sabía cuál era cada una.
    const nom = resolverNombreActor(item.pocion, controlador);
    texto += ` (${nom || String(item.pocion).replace(/_/g, ' ')})`;
  } else if (item.tipo === 'desactivar_trampa' && item.trampa) {
    if (controlador?.esBloqueCaido?.(item.trampa) === true) {
      // A8t (regla de la casa): un bloque ya caído no se desactiva, se despeja; el nombre ya está en la etiqueta
      return etiquetaAccion('despejar_bloque');
    }
    const nom = resolverNombreActor(item.trampa, controlador);
    texto += ` (${nom || String(item.trampa).replace(/_/g, ' ')})`;
  } else if (item.tipo === 'saltar_trampa' && item.trampa) {
    const nom = resolverNombreActor(item.trampa, controlador);
    texto += ` (${nom || String(item.trampa).replace(/_/g, ' ')})`;
  } else if (item.tipo === 'atacar' && item.arma) {
    const nom = resolverNombreActor(item.arma, controlador);
    texto += ` (${nom || String(item.arma).replace(/_/g, ' ')})`;
  }
  return texto;
}

export const NOMBRES_GRAFICO_MODALIDAD = {
  cuerpo_a_cuerpo: 'icono.modo_contacto',
  contacto: 'icono.modo_contacto',
  diagonal: 'icono.modo_diagonal',
  distancia: 'icono.modo_distancia',
  arrojada: 'icono.modo_arrojada',
  rapido: 'icono.modo_rapido',
  ataque_rapido: 'icono.modo_rapido',
};

export const ICONOS_MODALIDAD_SIMBOLO = {
  cuerpo_a_cuerpo: '⚔',
  contacto: '⚔',
  diagonal: '↗',
  distancia: '🏹',
  arrojada: '🎯',
  rapido: '⚡',
  ataque_rapido: '⚡',
};

export function crearRespaldoModalidad(doc, modalidad, textoMod) {
  const span = doc.createElement('span');
  span.className = 'icono-modo-respaldo';
  span.setAttribute('data-grafico', 'svg');
  span.setAttribute('aria-label', textoMod || modalidad);
  span.textContent = ICONOS_MODALIDAD_SIMBOLO[modalidad] || '⚔';
  return span;
}

export function crearGraficoModalidad(doc, modalidad, opciones = {}, textoMod = '') {
  const nombreGrafico = NOMBRES_GRAFICO_MODALIDAD[modalidad] || `icono.modo_${modalidad}`;
  let url = null;
  if (typeof opciones?.urlGrafico === 'function') {
    try {
      url = opciones.urlGrafico(nombreGrafico);
    } catch (_) {}
  }

  const contenedor = doc.createElement('span');
  contenedor.className = 'icono-modo-contenedor';

  if (url) {
    contenedor.setAttribute('data-grafico', 'imagen');
    contenedor.classList.add('con-imagen');
    const img = doc.createElement('img');
    img.className = 'icono-modo-img';
    img.setAttribute('src', url);
    img.setAttribute('alt', textoMod || modalidad);
    img.addEventListener('error', () => {
      contenedor.setAttribute('data-grafico', 'svg');
      contenedor.classList.remove('con-imagen');
      const respaldo = crearRespaldoModalidad(doc, modalidad, textoMod);
      if (typeof contenedor.replaceChildren === 'function') {
        contenedor.replaceChildren(respaldo);
      } else {
        if (typeof img.remove === 'function') img.remove();
        contenedor.append(respaldo);
      }
    });
    contenedor.append(img);
    return contenedor;
  }

  contenedor.setAttribute('data-grafico', 'svg');
  const respaldo = crearRespaldoModalidad(doc, modalidad, textoMod);
  contenedor.append(respaldo);
  return contenedor;
}

/** Lo que dice la carta de un objeto, o '' si no se sabe. */
function textoDeObjeto(ref, controlador) {
  try { return String(controlador?.entrada?.(ref)?.texto_carta ?? ''); } catch (_) { return ''; }
}

function obtenerTextoMotivoCategoria(cat, controlador = null, actor = null) {
  const motivo = cat?.motivo;
  if (cat?.clave === 'abandonar') {
    return t('motivo_abandonar_lejos');
  }
  if (cat?.clave === 'descansar') {
    if (!cat.items || cat.items.length === 0 || motivo === 'no_disponible_ahora') {
      return t('motivo_descansar_no');
    }
    return textoMotivo(cat.items[0]?.motivo ?? motivo);
  }
  if ((cat?.clave === 'lanzar_hechizo' || cat?.clave === 'activar_habilidad') && !cat?.habilitada) {
    if (motivo === 'accion_ya_usada') {
      return textoMotivo('accion_ya_usada');
    }
    const actorId = (typeof actor === 'object' && actor !== null ? actor.actor : actor)
      ?? (typeof controlador?.actorActivo === 'function' ? controlador.actorActivo() : null);
    try {
      const lista = cat.clave === 'lanzar_hechizo'
        ? controlador?.usosHechizo?.(actorId)
        : controlador?.usosHabilidad?.(actorId);
      if (Array.isArray(lista) && lista.length > 0) {
        const noPasivo = lista.find((a) => !a.pasiva && a.usable === false);
        const analisis = noPasivo ?? (lista.every((a) => a.pasiva) ? lista[0] : null);
        if (analisis) {
          const nombreActor = resolverNombreActor(actorId, controlador);
          return explicarMotivoUso(analisis, nombreActor);
        }
      }
    } catch (_) {}
    if (cat.clave === 'activar_habilidad') {
      return t('motivo_habilidad_no_disponible');
    }
    return textoMotivo(motivo);
  }
  if (motivo === 'sin_objetos_de_uso') {
    return t('motivo_sin_objetos_de_uso');
  }
  if (motivo === 'sin_objetivos') {
    return t('motivo_sin_objetivos');
  }
  if (motivo === 'enemigo_en_diagonal') {
    const lista = Array.isArray(cat?.enemigos_en_diagonal) ? cat.enemigos_en_diagonal : [];
    const nombres = lista.map((e) => e?.nombre ?? e?.id).filter(Boolean).join(' y ');
    const base = lista.length > 1
      ? t('motivo_enemigos_en_diagonal', { nombre: nombres })
      : t('motivo_enemigo_en_diagonal', { nombre: nombres });
    const resto = Number(cat?.movimiento_restante ?? 0);
    const salida = resto > 0
      ? t(resto === 1 ? 'motivo_diagonal_mover_uno' : 'motivo_diagonal_mover', { n: resto })
      : t('motivo_diagonal_sin_mover');
    return `${base} ${salida}`.trim();
  }
  if (motivo === 'no_disponible_ahora') {
    return t('motivo_no_disponible_ahora');
  }
  return textoMotivo(motivo);
}

// El repintado completo de la pantalla tarda 0,3-0,6 s en un móvil: al elegir una opción el menú se oculta al instante
// (sin esperar al repintado) para que el toque se note y no se pueda pulsar dos veces.
function ocultarMenuYa(panel, fondo) {
  for (const nodo of [panel, fondo]) {
    if (!nodo) continue;
    nodo.hidden = true;
    nodo.setAttribute('hidden', '');
    nodo.setAttribute('style', 'display: none;');
  }
}

function crearControlModoDados(doc, controlador, callbacks, modoForzado) {
  const modoActual = modoForzado
    ?? (typeof controlador?.situacion === 'function' ? controlador.situacion()?.modo_dados : null)
    ?? 'mesa';

  const cont = doc.createElement('div');
  cont.setAttribute('data-campo', 'modo-dados-partida');
  cont.setAttribute('role', 'radiogroup');
  cont.setAttribute('aria-label', t('modo_dados_titulo', {}, 'Modo de dados'));
  cont.className = 'menu-modo-dados';

  const filaBotones = doc.createElement('div');
  filaBotones.className = 'modo-dados-segmento';

  // Botón mesa
  const btnMesa = doc.createElement('button');
  btnMesa.setAttribute('type', 'button');
  btnMesa.setAttribute('data-valor', 'mesa');
  btnMesa.setAttribute('role', 'radio');
  btnMesa.setAttribute('aria-checked', modoActual === 'mesa' ? 'true' : 'false');
  btnMesa.className = 'btn-modo-dados';
  btnMesa.textContent = t('modo_dados_en_mesa', {}, 'En la mesa');
  btnMesa.addEventListener('click', () => {
    if (modoActual !== 'mesa') {
      if (typeof callbacks?.onAjustarDados === 'function') {
        callbacks.onAjustarDados('mesa');
      } else if (typeof controlador?.ajustarDados === 'function') {
        controlador.ajustarDados('mesa');
      }
    }
  });
  filaBotones.append(btnMesa);

  // Botón app
  const btnApp = doc.createElement('button');
  btnApp.setAttribute('type', 'button');
  btnApp.setAttribute('data-valor', 'app');
  btnApp.setAttribute('role', 'radio');
  btnApp.setAttribute('aria-checked', modoActual === 'app' ? 'true' : 'false');
  btnApp.className = 'btn-modo-dados';
  btnApp.textContent = t('modo_dados_la_app', {}, 'La app');
  btnApp.addEventListener('click', () => {
    if (modoActual !== 'app') {
      if (typeof callbacks?.onAjustarDados === 'function') {
        callbacks.onAjustarDados('app');
      } else if (typeof controlador?.ajustarDados === 'function') {
        controlador.ajustarDados('app');
      }
    }
  });
  filaBotones.append(btnApp);

  cont.append(filaBotones);

  const pExplica = doc.createElement('p');
  pExplica.className = 'modo-dados-explicacion';
  pExplica.textContent = t('modo_dados_explica', {}, 'Elige si tiras los dados en la mesa o si los tira la app.');
  cont.append(pExplica);

  return cont;
}

function crearZonaMas(doc, modelo, confirmandoAbandonar, confirmandoSalir, callbacks, controlador) {
  if (!modelo?.abandonar && !modelo?.salir) return null;
  const zonaMas = doc.createElement('div');
  zonaMas.setAttribute('data-zona', 'mas');
  zonaMas.className = 'menu-zona-mas';

  if (confirmandoSalir) {
    const div = doc.createElement('div');
    div.className = 'confirmacion-abandonar confirmacion-salir';
    const actor = modelo.actor;
    const nombre = resolverNombreActor(actor, controlador);
    const mision = controlador?.situacion?.()?.mision;
    const texto = doc.createElement('p');
    texto.textContent = textoSalidaConfirmacion({
      nombre,
      principalCumplido: mision?.objetivo?.cumplido === true,
      secundariosPendientes: (mision?.secundarios ?? []).filter((s) => s?.cumplido !== true).length,
    });
    div.append(texto);
    const confirmar = doc.createElement('button');
    confirmar.setAttribute('data-accion', 'confirmar-salir');
    confirmar.className = 'boton-confirmar-abandonar';
    confirmar.textContent = 'Confirmar salida';
    confirmar.addEventListener('click', () => callbacks?.onConfirmarSalir?.());
    div.append(confirmar);
    const cancelar = doc.createElement('button');
    cancelar.setAttribute('data-accion', 'cancelar-salir');
    cancelar.className = 'boton-cancelar-abandonar';
    cancelar.textContent = t('cancelar');
    cancelar.addEventListener('click', () => callbacks?.onCancelarSalir?.());
    div.append(cancelar);
    zonaMas.append(div);
  } else if (confirmandoAbandonar) {
    const divConfAb = doc.createElement('div');
    divConfAb.className = 'confirmacion-abandonar';

    const btnConfAb = doc.createElement('button');
    btnConfAb.setAttribute('data-accion', 'confirmar-abandonar');
    btnConfAb.className = 'boton-confirmar-abandonar';
    btnConfAb.textContent = `${t('confirmar')} abandonar`;
    btnConfAb.addEventListener('click', () => {
      callbacks?.onConfirmarAbandonar?.();
    });
    divConfAb.append(btnConfAb);

    const btnCancAb = doc.createElement('button');
    btnCancAb.setAttribute('data-accion', 'cancelar-abandonar');
    btnCancAb.className = 'boton-cancelar-abandonar';
    btnCancAb.textContent = t('cancelar');
    btnCancAb.addEventListener('click', () => {
      callbacks?.onCancelarAbandonar?.();
    });
    divConfAb.append(btnCancAb);

    zonaMas.append(divConfAb);
  } else {
    if (modelo.salir) {
      const contSalir = doc.createElement('div');
      contSalir.className = 'menu-baldosa-contenedor';
      const btnSalir = doc.createElement('button');
      btnSalir.setAttribute('data-accion', 'salir_de_la_partida');
      btnSalir.setAttribute('data-icono', 'salir');
      btnSalir.className = 'menu-baldosa baldosa-salir';
      if (modelo.salir.indice !== undefined) btnSalir.setAttribute('data-indice', String(modelo.salir.indice));
      const cuerpo = doc.createElement('div');
      cuerpo.className = 'baldosa-cuerpo';
      const etiqueta = doc.createElement('span');
      etiqueta.className = 'baldosa-etiqueta';
      etiqueta.textContent = 'Salir de la partida';
      cuerpo.append(etiqueta);
      btnSalir.addEventListener('click', () => callbacks?.onSalir?.());
      btnSalir.append(cuerpo);
      contSalir.append(btnSalir);
      zonaMas.append(contSalir);
    }
    const divBaldosaAb = doc.createElement('div');
    divBaldosaAb.className = 'menu-baldosa-contenedor';

    const btnAb = doc.createElement('button');
    btnAb.setAttribute('data-accion', 'abandonar_mision');
    if (modelo.abandonar.indice !== undefined) {
      btnAb.setAttribute('data-indice', String(modelo.abandonar.indice));
    }
    btnAb.setAttribute('data-icono', 'abandonar');
    btnAb.className = 'menu-baldosa baldosa-abandonar';

    const divCuerpoAb = doc.createElement('div');
    divCuerpoAb.className = 'baldosa-cuerpo';

    const spanTxtAb = doc.createElement('span');
    spanTxtAb.className = 'baldosa-etiqueta';
    spanTxtAb.textContent = t('cat_abandonar', {}, 'Abandonar misión');
    divCuerpoAb.append(spanTxtAb);

    if (!modelo.abandonar.habilitada) {
      btnAb.disabled = true;
      btnAb.setAttribute('disabled', '');
      btnAb.setAttribute('data-estado', 'bloqueada');

      const spanMotivoAb = doc.createElement('span');
      spanMotivoAb.setAttribute('data-valor', 'motivo');
      spanMotivoAb.className = 'motivo-bloqueo';
      spanMotivoAb.textContent = t('motivo_abandonar_lejos');
      divCuerpoAb.append(spanMotivoAb);
    } else {
      btnAb.addEventListener('click', () => {
        callbacks?.onAbandonar?.();
      });
    }

    btnAb.append(divCuerpoAb);
    divBaldosaAb.append(btnAb);
    zonaMas.append(divBaldosaAb);
  }

  return zonaMas;
}

/**
 * Dibuja la zona de acciones y barra de turno según A8d.
 * @param {object} doc - Documento DOM mínimo
 * @param {object} params - Parámetros de estado y callbacks
 * @returns {object} Nodo DOM con data-zona="acciones"
 */
export function dibujarZonaTurno(doc, params = {}) {
  const {
    modelo,
    menu = 'cerrado',
    categoria = null,
    modoSeleccion = null,
    modoUso = null,
    moverActivo = false,
    confirmandoAbandonar = false,
    confirmandoSalir = false,
    controlador = null,
    opciones = {},
    callbacks = {},
  } = params;

  const zonaAcciones = doc.createElement('div');
  zonaAcciones.setAttribute('data-zona', 'acciones');
  zonaAcciones.className = 'zona-acciones';

  if (!modelo) {
    return zonaAcciones;
  }

  // (1) BARRA FIJA DE TURNO [data-zona="turno"]
  const barra = doc.createElement('nav');
  barra.setAttribute('data-zona', 'turno');
  barra.setAttribute('data-estado-turno', modelo.estado ?? 'turno');
  barra.setAttribute('data-menu', menu ?? 'cerrado');
  barra.className = 'zona-turno';

  if (modelo.estado === 'elegir_heroe') {
    const spanTitulo = doc.createElement('span');
    spanTitulo.className = 'turno-elegir-titulo';
    spanTitulo.textContent = t('elegir_heroe_titulo');
    barra.append(spanTitulo);

    for (const el of modelo.elegir ?? []) {
      const btnHeroe = doc.createElement('button');
      btnHeroe.setAttribute('data-heroe', el.heroe);
      btnHeroe.setAttribute('data-accion', 'empezar_turno');
      btnHeroe.className = 'opcion-turno opcion-elegir-heroe';
      btnHeroe.textContent = t('turno_de_heroe', { nombre: el.nombre }, 'Turno de ' + el.nombre);
      btnHeroe.addEventListener('click', () => {
        callbacks?.onElegirHeroe?.(el.accion);
      });
      barra.append(btnHeroe);
    }
  } else {
    // 1. Mover
    const btnMover = doc.createElement('button');
    btnMover.setAttribute('data-opcion-turno', 'mover');
    if (modelo.mover?.estado === 'tirar') {
      btnMover.setAttribute('data-accion', 'tirar_movimiento');
      if (modelo.mover?.tirar?.indice !== undefined) {
        btnMover.setAttribute('data-indice', String(modelo.mover.tirar.indice));
      }
    } else if (modelo.mover?.estado === 'moviendo') {
      btnMover.setAttribute('data-accion', 'mover');
      if (modelo.mover?.mover?.indice !== undefined) {
        btnMover.setAttribute('data-indice', String(modelo.mover.mover.indice));
      }
    }
    btnMover.className = 'opcion-turno opcion-mover';
    btnMover.setAttribute('aria-pressed', moverActivo ? 'true' : 'false');

    const spanEtqMover = doc.createElement('span');
    spanEtqMover.setAttribute('class', 'turno-etiqueta');
    spanEtqMover.className = 'turno-etiqueta';
    spanEtqMover.textContent = t('turno_mover', {}, 'Mover');
    btnMover.append(spanEtqMover);

    const spanSubMover = doc.createElement('span');
    spanSubMover.setAttribute('data-valor', 'turno-sub');
    spanSubMover.className = 'turno-sub';
    let txtSubMover = '';
    const estMover = modelo.mover?.estado;
    if (estMover === 'tirar') {
      txtSubMover = t('sub_mover_tirar');
    } else if (estMover === 'moviendo') {
      txtSubMover = t('sub_mover_quedan', { n: modelo.mover?.restante ?? 0 });
    } else {
      txtSubMover = t('sub_mover_ninguno');
    }
    spanSubMover.textContent = txtSubMover;
    btnMover.append(spanSubMover);

    btnMover.addEventListener('click', () => {
      callbacks?.onMover?.();
    });
    barra.append(btnMover);

    // 2. Acción
    const btnAccion = doc.createElement('button');
    btnAccion.setAttribute('data-opcion-turno', 'accion');
    btnAccion.setAttribute('data-accion', 'abrir-menu-accion');
    btnAccion.className = 'opcion-turno opcion-accion';
    btnAccion.setAttribute('aria-expanded', menu === 'accion' ? 'true' : 'false');

    const spanEtqAccion = doc.createElement('span');
    spanEtqAccion.setAttribute('class', 'turno-etiqueta');
    spanEtqAccion.className = 'turno-etiqueta';
    spanEtqAccion.textContent = t('turno_accion', {}, 'Acción');
    btnAccion.append(spanEtqAccion);

    const spanSubAccion = doc.createElement('span');
    spanSubAccion.setAttribute('data-valor', 'turno-sub');
    spanSubAccion.className = 'turno-sub';
    // «Elige una» solo si hay algo que elegir; si no, lo dice (el panel enseña el motivo de cada opción)
    // 21/12/2026: con la Varita de Celeridad, gastada la acción en un hechizo aún queda otro: se dice en el botón (antes, «Ya usada»).
    const quedaHechizo = modelo.accion?.usada
      && (modelo.accion.categorias ?? []).some((c) => c.clave === 'lanzar_hechizo' && c.habilitada);
    // 23/12/2026 (R12): lo mismo con «Azote de Orcos», que ataca dos veces a los orcos.
    const quedaAtaque = modelo.accion?.usada
      && (modelo.accion.categorias ?? []).some((c) => c.clave === 'atacar' && c.habilitada);
    spanSubAccion.textContent = modelo.accion?.usada
      ? (quedaAtaque ? t('sub_accion_otro_ataque', {}, 'Ataca otra vez') : quedaHechizo ? t('sub_accion_otro_hechizo', {}, 'Lanza otro hechizo') : t('sub_accion_usada'))
      : (modelo.accion?.habilitada === false
        ? (modelo.accion?.pista === 'diagonal'
          ? t('sub_accion_diagonal', {}, 'Enemigo en diagonal')
          : modelo.accion?.pista === 'botin'
            ? t('sub_accion_botin', {}, 'Llevas el oro')
            : t('sub_accion_bloqueada', {}, 'Sin opciones ahora'))
        : t('sub_accion_elige'));
    btnAccion.append(spanSubAccion);

    // El botón NUNCA se desactiva: aunque ahora no se pueda hacer nada, el panel enseña cada opción con el motivo en una frase clara.
    if (!modelo.accion?.habilitada) {
      btnAccion.setAttribute('data-estado', 'bloqueada');
      if (!modelo.accion?.usada) btnAccion.setAttribute('title', t('acciones_ahora_no', {}, 'Ahora no se puede hacer ninguna acción: toca para ver por qué'));
    }

    btnAccion.addEventListener('click', () => {
      if (menu === 'accion') {
        callbacks?.onCerrarMenu?.();
      } else {
        callbacks?.onAbrirMenu?.('accion');
      }
    });
    barra.append(btnAccion);

    // 3. Terminar turno
    const btnTerminar = doc.createElement('button');
    btnTerminar.setAttribute('data-opcion-turno', 'terminar');
    btnTerminar.setAttribute('data-accion', 'terminar_turno');
    if (modelo.terminar?.indice !== undefined) {
      btnTerminar.setAttribute('data-indice', String(modelo.terminar.indice));
    }
    btnTerminar.className = 'opcion-turno opcion-terminar';

    const spanEtqTerminar = doc.createElement('span');
    spanEtqTerminar.setAttribute('class', 'turno-etiqueta');
    spanEtqTerminar.className = 'turno-etiqueta';
    spanEtqTerminar.textContent = t('turno_terminar', {}, 'Terminar turno');
    btnTerminar.append(spanEtqTerminar);

    const spanSubTerminar = doc.createElement('span');
    spanSubTerminar.setAttribute('data-valor', 'turno-sub');
    spanSubTerminar.className = 'turno-sub';
    spanSubTerminar.textContent = t('sub_terminar');
    btnTerminar.append(spanSubTerminar);

    if (modelo.terminar && !modelo.terminar.habilitada) {
      btnTerminar.disabled = true;
      btnTerminar.setAttribute('disabled', '');
      btnTerminar.setAttribute('data-estado', 'bloqueada');
    }

    btnTerminar.addEventListener('click', () => {
      if (btnTerminar.disabled) return;
      callbacks?.onTerminar?.(modelo.terminar);
    });
    barra.append(btnTerminar);

    // 4. Gratis (⋯)
    const btnGratis = doc.createElement('button');
    btnGratis.setAttribute('data-opcion-turno', 'gratis');
    btnGratis.setAttribute('aria-label', t('turno_gratis_aria', {}, 'Gratis y más'));
    btnGratis.setAttribute('title', t('turno_gratis_aria', {}, 'Gratis y más'));
    btnGratis.className = 'opcion-turno opcion-gratis';
    btnGratis.textContent = '⋯';
    btnGratis.setAttribute('aria-expanded', menu === 'gratis' ? 'true' : 'false');

    btnGratis.addEventListener('click', () => {
      if (btnGratis.disabled) return;
      if (menu === 'gratis') {
        callbacks?.onCerrarMenu?.();
      } else {
        callbacks?.onAbrirMenu?.('gratis');
      }
    });
    barra.append(btnGratis);
  }

  zonaAcciones.append(barra);

  const esModoParametro = Boolean(modoSeleccion && modoSeleccion.plantilla?.tipo !== 'mover');

  // (3) Si estamos en modo selección que no sea mover, mostrar hoja fija inferior de parámetro o hoja compacta genérica de atacar
  if (esModoParametro) {
    const esAtacar = modoSeleccion.plantilla.tipo === 'atacar';
    if (esAtacar) {
      delete modoSeleccion.plantilla.modalidad;
      const actId = modoSeleccion.plantilla.actor || modelo?.actor || null;
      const datosAtaque = prepararDatosAtaque(controlador, actId, modoSeleccion.plantilla);
      if (!modoSeleccion.plantilla.arma && datosAtaque.usoElegido) {
        modoSeleccion.plantilla.arma = datosAtaque.usoElegido;
      }

      const hojaElegir = dibujarHojaElegir(doc, {
        ...datosAtaque,
        usoElegido: modoSeleccion.plantilla.arma || datosAtaque.usoElegido,
        objetivoElegido: modoSeleccion.plantilla.objetivo || null,
        opciones,
        controlador,
        onUso: (armaRef) => {
          callbacks?.onSeleccionarArma?.(armaRef);
        },
        onObjetivo: (objId) => {
          if (typeof callbacks?.onSeleccionarObjetivo === 'function') {
            callbacks.onSeleccionarObjetivo(objId);
          } else if (typeof callbacks?.onParametro === 'function') {
            callbacks.onParametro(objId);
          }
        },
        onConfirmar: () => {
          if (typeof callbacks?.onConfirmarAtaque === 'function') {
            callbacks.onConfirmarAtaque(modoSeleccion.plantilla.objetivo);
          } else if (typeof callbacks?.onConfirmarParametro === 'function') {
            callbacks.onConfirmarParametro();
          }
        },
        onCancelar: () => {
          callbacks?.onCancelarParametro?.();
        },
      });
      zonaAcciones.append(hojaElegir);
    } else {
      const zonaParam = doc.createElement('div');
      zonaParam.setAttribute('data-zona', 'parametro');
      zonaParam.className = 'zona-parametro';

      const h3P = doc.createElement('h3');
      h3P.textContent = etiquetaAccion(modoSeleccion.plantilla.tipo);
      zonaParam.append(h3P);

      // 13/12/2026 · Dar objeto lucido: qué objeto se da, a quién (tarjeta con miniatura) y el héroe brilla en el tablero
      const esPasarBotin = modoSeleccion.plantilla.tipo === 'pasar_botin'; // M10: el oro de Ollar, con las mismas tarjetas
      const esDarObjeto = esPasarBotin || modoSeleccion.plantilla.tipo === 'dar_objeto';
      if (esDarObjeto) {
        zonaParam.setAttribute('data-modo', 'dar-objeto');
        const refObj = modoSeleccion.plantilla.objeto;
        if (refObj) {
          const nomObj = resolverNombreActor(refObj, controlador);
          const spanObj = doc.createElement('span');
          spanObj.className = 'dar-objeto-que';
          spanObj.textContent = ` · ${nomObj}`;
          h3P.append(spanObj);
        }
        const pAyuda = doc.createElement('p');
        pAyuda.className = 'dar-objeto-ayuda';
        pAyuda.textContent = esPasarBotin
          ? t('pasar_botin_ayuda', {}, '¿A quién le pasas el oro? Mientras lo lleve, solo podrá moverse.')
          : t('dar_objeto_ayuda', {}, '¿A quién se lo das? Pasa el ratón por encima para verlo en el tablero.');
        zonaParam.append(pAyuda);
      }

      if (modoSeleccion.plantilla.tipo === 'usar_objeto') {
        const refUso = modoSeleccion.plantilla.objeto;
        h3P.textContent = resolverNombreActor(refUso, controlador) || h3P.textContent;
        const pUso = doc.createElement('p');
        pUso.className = 'dar-objeto-ayuda';
        pUso.textContent = textoDeObjeto(refUso, controlador);
        if (pUso.textContent) zonaParam.append(pUso);
      }

      const opcionesParam = modoSeleccion.parametro?.opciones ?? [];

      if (opcionesParam.length === 0) {
        const pVacio = doc.createElement('p');
        pVacio.textContent = t('sin_objetivos', {}, 'Sin objetivos válidos');
        zonaParam.append(pVacio);
      } else {
        const divOpciones = doc.createElement('div');
        divOpciones.className = 'opciones-parametro';

        const esMultiple = Boolean(modoSeleccion.parametro?.multiple);

        // Dos esqueletos se llaman igual: si el nombre se repite, se añade su casilla.
        const nombres = opcionesParam.map((o) => (typeof o === 'string' ? resolverNombreActor(o, controlador) : null));
        for (const opt of opcionesParam) {
          const optId = typeof opt === 'string' ? opt : (opt.pos ?? opt.id);
          const btnOpt = doc.createElement('button');
          btnOpt.setAttribute('data-opcion', String(optId));

          let etiquetaOpt = optId;
          if (typeof opt === 'object' && opt.pos && opt.coste !== undefined) {
            etiquetaOpt = `${opt.pos} (${opt.coste})`;
          } else {
            etiquetaOpt = resolverNombreActor(optId, controlador);
            const casilla = nombres.filter((n) => n === etiquetaOpt).length > 1 ? controlador?.figura?.(optId)?.pos : null;
            if (casilla) etiquetaOpt = `${etiquetaOpt} (${casilla})`;
          }
          if (esDarObjeto) {
            pintarCompaneroDarObjeto(doc, btnOpt, optId, etiquetaOpt, modoSeleccion.plantilla.actor, controlador, opciones);
          } else {
            btnOpt.textContent = etiquetaOpt;
          }

          if (esMultiple) {
            const estaSel = (modoSeleccion.seleccionMultiple ?? []).includes(optId);
            btnOpt.setAttribute('aria-pressed', estaSel ? 'true' : 'false');
            btnOpt.addEventListener('click', () => {
              callbacks?.onToggleParametro?.(optId);
            });
          } else {
            btnOpt.addEventListener('click', () => {
              callbacks?.onParametro?.(optId);
            });
          }

          divOpciones.append(btnOpt);
        }
        zonaParam.append(divOpciones);

        if (esMultiple) {
          const btnConfP = doc.createElement('button');
          btnConfP.setAttribute('data-accion', 'confirmar-parametro');
          btnConfP.textContent = t('confirmar');
          const cantSel = (modoSeleccion.seleccionMultiple ?? []).length;
          btnConfP.disabled = cantSel === 0;
          if (cantSel === 0) {
            btnConfP.setAttribute('disabled', '');
          }
          btnConfP.addEventListener('click', () => {
            callbacks?.onConfirmarParametro?.();
          });
          zonaParam.append(btnConfP);
        }
      }

      const btnCancP = doc.createElement('button');
      btnCancP.setAttribute('type', 'button');
      btnCancP.setAttribute('data-accion', 'cancelar-parametro');
      btnCancP.className = 'btn-cancelar-ataque';
      btnCancP.textContent = t('cancelar');
      btnCancP.addEventListener('click', () => {
        callbacks?.onCancelarParametro?.();
      });
      zonaParam.append(btnCancP);

      zonaAcciones.append(zonaParam);
    }
  } else if (modoUso) {
    const datosUso = datosHojaUso(controlador, modoUso.actor, modoUso.tipo, {
      uso: modoUso.uso,
      objetivo: modoUso.objetivo,
    });
    const objetivoValido = (datosUso.objetivos ?? []).some((o) => o.id === modoUso.objetivo)
      ? modoUso.objetivo
      : null;

    const hojaElegir = dibujarHojaElegir(doc, {
      ...datosUso,
      bloqueados: datosUso.bloqueados,
      objetivoElegido: objetivoValido ?? datosUso.objetivoElegido,
      opciones,
      controlador,
      onUso: (id) => callbacks?.onUsoElegido?.(id),
      onObjetivo: (id) => callbacks?.onUsoObjetivo?.(id),
      onConfirmar: () => callbacks?.onUsoConfirmar?.(),
      onCancelar: () => callbacks?.onUsoCancelar?.(),
    });
    zonaAcciones.append(hojaElegir);
  } else if (menu !== 'cerrado') {
    // (2) Fondo transparente para cerrar el menú al tocar fuera
    const fondo = doc.createElement('div');
    fondo.setAttribute('data-zona', 'menu-fondo');
    fondo.className = 'menu-fondo';
    fondo.addEventListener('click', () => {
      callbacks?.onCerrarMenu?.();
    });
    zonaAcciones.append(fondo);

    // Panel de menú
    const panel = doc.createElement('div');
    panel.setAttribute('data-zona', 'menu-turno');
    panel.setAttribute('data-menu', menu);
    panel.setAttribute('data-nivel', categoria ? '2' : '1');
    panel.className = 'menu-turno';

    if (!categoria) {
      // NIVEL 1: Categorías
      const cabecera = doc.createElement('div');
      cabecera.className = 'menu-cabecera';

      const h3Titulo = doc.createElement('h3');
      h3Titulo.className = 'menu-titulo';
      h3Titulo.textContent = menu === 'accion' ? t('menu_accion_titulo') : t('menu_gratis_titulo');
      cabecera.append(h3Titulo);

      const btnCerrar = doc.createElement('button');
      btnCerrar.setAttribute('data-accion', 'cerrar-menu');
      btnCerrar.setAttribute('aria-label', t('cerrar_menu'));
      btnCerrar.setAttribute('title', t('cerrar_menu'));
      btnCerrar.className = 'menu-cerrar';
      btnCerrar.textContent = '✕';
      btnCerrar.addEventListener('click', () => {
        callbacks?.onCerrarMenu?.();
      });
      cabecera.append(btnCerrar);
      panel.append(cabecera);

      const grid = doc.createElement('div');
      grid.className = 'menu-grid';

      const categorias = modelo[menu]?.categorias ?? [];
      for (const cat of categorias) {
        const divBaldosa = doc.createElement('div');
        divBaldosa.className = 'menu-baldosa-contenedor';

        const btnBaldosa = doc.createElement('button');
        btnBaldosa.setAttribute('data-icono', cat.clave);
        btnBaldosa.className = 'menu-baldosa';

        const items = cat.items ?? [];
        const esAtacarDirecto = cat.clave === 'atacar';
        const esUsoDirecto = cat.clave === 'lanzar_hechizo' || cat.clave === 'activar_habilidad';
        const variasVariantes = !esAtacarDirecto && !esUsoDirecto && items.length > 1;

        btnBaldosa.setAttribute('data-categoria', cat.clave);
        if (items.length === 1) {
          btnBaldosa.setAttribute('data-accion', items[0].tipo);
          if (items[0].indice !== undefined) {
            btnBaldosa.setAttribute('data-indice', String(items[0].indice));
          }
        } else if (!variasVariantes) {
          btnBaldosa.setAttribute('data-accion', cat.tipo ?? cat.clave);
        }

        const divCuerpo = doc.createElement('div');
        divCuerpo.className = 'baldosa-cuerpo';

        const spanTexto = doc.createElement('span');
        spanTexto.className = 'baldosa-etiqueta';
        if (cat.clave === 'otras') {
          spanTexto.textContent = etiquetaAccion(cat.tipo ?? cat.clave);
        } else {
          spanTexto.textContent = t('cat_' + cat.clave, {}, etiquetaAccion(cat.clave));
        }
        divCuerpo.append(spanTexto);

        if (!cat.habilitada) {
          btnBaldosa.disabled = true;
          btnBaldosa.setAttribute('disabled', '');
          btnBaldosa.setAttribute('data-estado', 'bloqueada');

          const spanMotivo = doc.createElement('span');
          spanMotivo.setAttribute('data-valor', 'motivo');
          spanMotivo.className = 'motivo-bloqueo';
          spanMotivo.textContent = obtenerTextoMotivoCategoria(cat, controlador, modelo?.actor);
          divCuerpo.append(spanMotivo);
        } else {
          if (cat.clave === 'descansar') {
            const spanAyuda = doc.createElement('span');
            spanAyuda.setAttribute('data-valor', 'ayuda-descansar');
            spanAyuda.setAttribute('class', 'ayuda-descansar');
            spanAyuda.className = 'ayuda-descansar';
            spanAyuda.textContent = t('ayuda_descansar');
            divCuerpo.append(spanAyuda);
          }

          if (esAtacarDirecto) {
            btnBaldosa.addEventListener('click', () => {
              ocultarMenuYa(panel, fondo);
              callbacks?.onItem?.(items[0]);
            });
          } else if (esUsoDirecto) {
            btnBaldosa.addEventListener('click', () => {
              ocultarMenuYa(panel, fondo);
              callbacks?.onItem?.(items[0] ?? { tipo: cat.tipo, actor: modelo.actor });
            });
          } else if (variasVariantes) {
            btnBaldosa.addEventListener('click', () => {
              callbacks?.onCategoria?.(cat.clave);
            });
          } else if (items.length === 1) {
            btnBaldosa.addEventListener('click', () => {
              ocultarMenuYa(panel, fondo);
              callbacks?.onItem?.(items[0]);
            });
          }
        }

        btnBaldosa.append(divCuerpo);
        divBaldosa.append(btnBaldosa);
        grid.append(divBaldosa);
      }

      // A3h: Control segmentado modo dados en el menú Gratis (⋯)
      if (menu === 'gratis') {
        const controlDados = controlador?.todoEnPantalla?.() ? null : crearControlModoDados(doc, controlador, callbacks, params?.modoDados);
        if (controlDados) grid.append(controlDados);
      }

      // Al final de gratis: Abandonar misión dentro de data-zona="mas"
      if (menu === 'gratis' && (modelo.abandonar || modelo.salir)) {
        const zonaMas = crearZonaMas(doc, modelo, confirmandoAbandonar, confirmandoSalir, callbacks, controlador);
        if (zonaMas) grid.append(zonaMas);
      }

      panel.append(grid);
    } else {
      // NIVEL 2: Variantes de la categoría elegida
      const cabeceraNivel2 = doc.createElement('div');
      cabeceraNivel2.className = 'menu-cabecera';

      const btnVolver = doc.createElement('button');
      btnVolver.setAttribute('data-accion', 'volver-menu');
      btnVolver.className = 'menu-volver';
      btnVolver.textContent = t('volver_menu', {}, 'Volver');
      btnVolver.addEventListener('click', () => {
        callbacks?.onVolver?.();
      });
      cabeceraNivel2.append(btnVolver);

      const h3TituloNivel2 = doc.createElement('h3');
      h3TituloNivel2.className = 'menu-titulo';
      h3TituloNivel2.textContent = t('cat_' + categoria, {}, etiquetaAccion(categoria));
      cabeceraNivel2.append(h3TituloNivel2);

      const btnCerrar2 = doc.createElement('button');
      btnCerrar2.setAttribute('data-accion', 'cerrar-menu');
      btnCerrar2.setAttribute('aria-label', t('cerrar_menu'));
      btnCerrar2.setAttribute('title', t('cerrar_menu'));
      btnCerrar2.className = 'menu-cerrar';
      btnCerrar2.textContent = '✕';
      btnCerrar2.addEventListener('click', () => {
        callbacks?.onCerrarMenu?.();
      });
      cabeceraNivel2.append(btnCerrar2);
      panel.append(cabeceraNivel2);

      const listaVariantes = doc.createElement('div');
      listaVariantes.className = 'menu-variantes';

      const catActiva = (modelo[menu]?.categorias ?? []).find((c) => c.clave === categoria);
      const itemsVar = catActiva?.items ?? [];

      for (const item of itemsVar) {
        const divItem = doc.createElement('div');
        divItem.className = 'menu-variante-contenedor';

        const btnItem = doc.createElement('button');
        btnItem.setAttribute('data-accion', item.tipo);
        btnItem.setAttribute('data-indice', String(item.indice));
        btnItem.setAttribute('data-icono', categoria);
        btnItem.className = 'menu-baldosa baldosa-variante';

        const divCuerpo = doc.createElement('div');
        divCuerpo.className = 'baldosa-cuerpo';

        const spanTxt = doc.createElement('span');
        spanTxt.className = 'baldosa-etiqueta';
        // R21: junto a un héroe caído, «Buscar tesoro» pregunta dónde: en la sala o entre sus cosas.
        spanTxt.textContent = item.tipo === 'buscar_tesoro' && !item.de ? t('buscar_en_la_sala', {}, 'Buscar en la sala') : construirTextoAccion(item, controlador);
        divCuerpo.append(spanTxt);
        // R19: sin su texto no se sabía qué hacía cada frasco antes de gastarlo
        const textoObjeto = item.tipo === 'usar_objeto' ? textoDeObjeto(item.objeto, controlador) : '';
        if (textoObjeto) {
          const spanQueHace = doc.createElement('span');
          spanQueHace.className = 'ayuda-descansar';
          spanQueHace.setAttribute('data-valor', 'texto-objeto');
          spanQueHace.textContent = textoObjeto;
          divCuerpo.append(spanQueHace);
        }

        if (!item.habilitada) {
          btnItem.disabled = true;
          btnItem.setAttribute('disabled', '');
          btnItem.setAttribute('data-estado', 'bloqueada');

          const spanMotivo = doc.createElement('span');
          spanMotivo.setAttribute('data-valor', 'motivo');
          spanMotivo.className = 'motivo-bloqueo';
          spanMotivo.textContent = textoMotivo(item.motivo);
          divCuerpo.append(spanMotivo);
        } else {
          btnItem.addEventListener('click', () => {
            ocultarMenuYa(panel, fondo);
            callbacks?.onItem?.(item);
          });
        }

        btnItem.append(divCuerpo);
        divItem.append(btnItem);
        listaVariantes.append(divItem);
      }

      panel.append(listaVariantes);
    }

    zonaAcciones.append(panel);
  }

  return zonaAcciones;
}

/**
 * 13/12/2026 · Dar objeto: el botón de cada compañero es una tarjeta (miniatura + nombre + dónde está y su vida)
 * y, al pasar el ratón o el foco, ese héroe brilla en el tablero ([data-figura][data-resaltado="entrega"]).
 */
function pintarCompaneroDarObjeto(doc, btn, id, nombre, actorId, controlador, opciones) {
  btn.classList.add('companero-dar');
  const fig = typeof controlador?.figura === 'function' ? controlador.figura(id) : null;
  const actor = actorId && typeof controlador?.figura === 'function' ? controlador.figura(actorId) : null;
  let archivoMin = fig?.miniatura || null;
  if (!archivoMin && fig?.ref) {
    let ent = null;
    try { ent = typeof controlador?.entrada === 'function' ? controlador.entrada(fig.ref) : null; } catch (_) {}
    archivoMin = ent?.miniatura || `miniaturas/${fig.ref}.png`;
  }
  btn.append(crearContenedorMiniaturaObjetivo(doc, nombre, archivoMin, opciones || {}));
  const texto = doc.createElement('span');
  texto.className = 'companero-dar-texto';
  const nom = doc.createElement('span');
  nom.className = 'companero-dar-nombre';
  nom.textContent = nombre;
  texto.append(nom);
  const partes = [];
  const a = parseCoord(actor?.pos), b = parseCoord(fig?.pos);
  if (a && b) {
    const pegado = Math.abs(a.col - b.col) + Math.abs(a.fila - b.fila) === 1;
    const nomActor = actor ? resolverNombreActor(actor.id, controlador) : '';
    partes.push(pegado
      ? t('dar_objeto_al_lado', { heroe: nomActor }, `Al lado de ${nomActor}`)
      : t('dar_objeto_misma_sala', {}, 'En la misma sala'));
  }
  if (Number.isFinite(fig?.pc)) {
    partes.push(Number.isFinite(fig?.pc_max) ? `Vida ${fig.pc}/${fig.pc_max}` : `Vida ${fig.pc}`);
  }
  if (partes.length) {
    const det = doc.createElement('span');
    det.className = 'companero-dar-detalle';
    det.textContent = partes.join(' · ');
    texto.append(det);
  }
  btn.append(texto);
  const resaltar = (si) => {
    for (const el of doc.querySelectorAll?.('[data-resaltado="entrega"]') ?? []) el.removeAttribute('data-resaltado');
    if (!si) return;
    for (const el of doc.querySelectorAll?.(`[data-figura="${String(id).replace(/"/g, '')}"]`) ?? []) el.setAttribute('data-resaltado', 'entrega');
  };
  btn.addEventListener('mouseenter', () => resaltar(true));
  btn.addEventListener('focus', () => resaltar(true));
  btn.addEventListener('mouseleave', () => resaltar(false));
  btn.addEventListener('blur', () => resaltar(false));
}
