/**
 * 07_JUGAR/pantalla/hoja_elegir_vista.js
 * Vista genérica para elegir qué usar (arma, hechizo, objeto...) y contra quién (objetivo),
 * con confirmación en un único flujo vertical y compacto.
 *
 * Contrato de la vista genérica (ESPECIFICACIÓN A8m-E4):
 *
 * @param {object} doc - Documento DOM (mínimo, sin innerHTML ni querySelector).
 * @param {object} opciones - Configuración y callbacks de la hoja:
 *   - titulo {string}: Título de la acción (p. ej. «Atacar», «Lanzar hechizo»).
 *   - usos {Array<object>}: Opciones de uso disponibles. Cada elemento:
 *       {
 *         id {string}: Identificador del uso (ref de arma, id de hechizo, etc.).
 *         etiqueta {string}: Nombre legible del uso (p. ej. «Arco», «Espada corta», «Bola de fuego»).
 *         detalle {string} [opcional]: Texto explicativo en palabras (p. ej. «2 dados · a distancia»).
 *         icono {object|string} [opcional]: Nodo DOM o URL gráfica para miniatura/icono.
 *         habilitado {boolean} [opcional]: Si está disponible para usar ahora (defecto true).
 *         motivo {string} [opcional]: Frase explicativa si está bloqueado.
 *         modalidades {Array<string>} [opcional]: Modalidades admitidas (p. ej. ['cuerpo_a_cuerpo', 'diagonal']).
 *         dados {object} [opcional]: Mapeo de dados por modalidad.
 *         activa {boolean} [opcional]: Si está equipada/activa («En mano»).
 *       }
 *       Reglas para usos:
 *       - Lista VERTICAL (ancho completo, una fila por uso, sin scroll lateral;
 *         ningún contenedor con overflow-x ni flex-direction: row).
 *       - Con 1 solo uso, no se pide elegir: va preseleccionado y se muestra como cabecera.
 *   - usoElegido {string|null}: ID del uso actualmente seleccionado.
 *   - textoUso {string}: Título de la sección de usos (p. ej. «Elegir arma», «Hechizo»).
 *   - objetivos {Array<object>}: Lista de objetivos alcanzables. Cada elemento:
 *       {
 *         id {string}: Identificador del objetivo (id de figura, monstruo o héroe).
 *         nombre {string}: Nombre legible (p. ej. «Goblin 1», «Orco»).
 *         detalle {string} [opcional]: Distancia y dados (p. ej. «1 cas. · 2 dados»).
 *         miniatura {string} [opcional]: Nombre de archivo de miniatura en catálogo.
 *         modalidad {string} [opcional]: Modalidad aplicable ('cuerpo_a_cuerpo', 'diagonal', 'distancia'...).
 *       }
 *       Reglas para objetivos:
 *       - Recibe SOLO los atacables/aplicables (el filtrado lo hace quien llama; ok === true).
 *       - Si no hay ninguno, enseña textoSinObjetivos.
 *   - objetivoElegido {string|null}: ID del objetivo seleccionado.
 *   - textoSinObjetivos {string}: Frase si objetivos está vacío (p. ej. «Ningún enemigo está a tu alcance con esta arma.»).
 *   - textoConfirmar {string}: Texto en el botón de confirmación (p. ej. «Confirmar ataque»).
 *   - textoCancelar {string} [opcional]: Texto en el botón de cancelar (defecto «Cancelar»).
 *   - hayInvisibles {boolean} [opcional]: Si existen enemigos descartados (p. ej. sin línea de visión).
 *   - textoAyudaNoVisibles {string} [opcional]: Explicación plegada («¿Por qué no veo a todos los enemigos?»).
 *   - onUso {function(id)}: Invocado al seleccionar un uso.
 *   - onObjetivo {function(id)}: Invocado al seleccionar un objetivo.
 *   - onConfirmar {function()}: Invocado al pulsar confirmar.
 *   - onCancelar {function()}: Invocado al pulsar cancelar.
 *
 * Contrato de atributos data-* estables:
 *   - data-zona="hoja-elegir" (en la raíz del componente)
 *   - data-uso="{id}" (en cada fila o botón de uso)
 *   - data-objetivo="{id}" (en cada tarjeta/botón de objetivo)
 *   - data-accion="confirmar-elegir" (botón de confirmación; deshabilitado hasta tener uso y objetivo)
 *   - data-accion="cancelar-elegir" (botón de cancelación)
 *
 * Reutilización para Magia (tajo A3g):
 *   A3g suministra usos = hechizos del héroe y objetivos = figuras válidas para el hechizo.
 *   La vista gestiona la selección vertical, el objetivo y la confirmación idénticamente.
 *
 * Pura en DOM mínimo: sin red, sin node:, sin innerHTML, sin querySelector.
 */

import { t, textoMotivo } from './textos.js';
import { parseCoord } from './mapa_vista.js';
import { resolverNombreActor } from './turno_vista.js';

export function traducirModalidad(modalidad) {
  if (modalidad === 'cuerpo_a_cuerpo' || modalidad === 'contacto') return 'cuerpo a cuerpo';
  if (modalidad === 'diagonal') return 'en diagonal';
  if (modalidad === 'distancia') return 'a distancia';
  if (modalidad === 'arrojada') return 'arrojada';
  if (modalidad === 'rapido' || modalidad === 'ataque_rapido') return 'rápido';
  return modalidad ? String(modalidad).replace(/_/g, ' ') : '';
}

// R23 (26/12/2026): aviso informativo cuando un tiro a distancia pierde 1 dado.
function textoTiroDificil(dificultad) {
  if (dificultad?.resta !== 1) return '';
  const causas = Array.isArray(dificultad.causas) ? dificultad.causas : [];
  const enemigoDelante = causas.includes('enemigo_delante');
  const medioCuerpo = causas.includes('medio_cuerpo');
  if (enemigoDelante && medioCuerpo) {
    return t('tiro_dificil_ambos', {}, 'Un dado menos: hay un enemigo delante y solo asoma medio cuerpo');
  }
  if (enemigoDelante) {
    return t('tiro_dificil_enemigo_delante', {}, 'Un dado menos: hay un enemigo delante');
  }
  if (medioCuerpo) {
    return t('tiro_dificil_medio_cuerpo', {}, 'Un dado menos: solo asoma medio cuerpo');
  }
  return '';
}

/**
 * Parte (a) de la arquitectura genérica de A8m-E4:
 * Prepara los datos concretos de usos (armas) y objetivos alcanzables (desde analisisAtaque)
 * para alimentar la vista genérica dibujarHojaElegir.
 */
export function prepararDatosAtaque(controlador, actorId, plantilla = {}) {
  let armasHeroe = [];
  if (typeof controlador?.armasDelHeroe === 'function') {
    try {
      armasHeroe = controlador.armasDelHeroe(actorId);
    } catch (_) {}
  }
  if (!Array.isArray(armasHeroe) || armasHeroe.length === 0) {
    const armaActual = plantilla.arma || 'desarmado';
    armasHeroe = [{
      ref: armaActual,
      activa: true,
      usable: true,
      modalidades: ['cuerpo_a_cuerpo'],
      dados: {},
    }];
  }

  // Si solo hay una arma utilizable, va elegida
  const usables = armasHeroe.filter((a) => a && a.usable);
  let armaElegida = plantilla.arma || null;
  if (!armaElegida) {
    const activaUsable = armasHeroe.find((a) => a && a.activa && a.usable);
    // A8l (21/11/2026): si el arma en mano no tiene a quién atacar pero otra arma utilizable sí (arco contra un adyacente → espada corta), se elige esa.
    const tieneObjetivo = (ref) => {
      try {
        const an = controlador?.analisisAtaque?.({ actor: actorId, arma: ref });
        return Array.isArray(an?.objetivos) && an.objetivos.some((o) => o?.ok);
      } catch (_) {
        return false;
      }
    };
    // El Monje: antes pelear sin arma que sacar otra de la mochila (mismo orden que el motor)
    const enOrden = usables.some((a) => a.ref === 'desarmado')
      ? [...usables].sort((a, b) => (Boolean(b.puesta) - Boolean(a.puesta)) || ((b.ref === 'desarmado') - (a.ref === 'desarmado')))
      : usables;
    const alternativa = activaUsable && !tieneObjetivo(activaUsable.ref)
      ? enOrden.find((a) => a.ref !== activaUsable.ref && tieneObjetivo(a.ref))
      : null;
    if (alternativa) {
      armaElegida = alternativa.ref;
    } else if (activaUsable) {
      armaElegida = activaUsable.ref;
    } else if (usables.length === 1) {
      armaElegida = usables[0].ref;
    } else if (usables.length > 1) {
      armaElegida = usables[0].ref;
    } else if (armasHeroe.length > 0) {
      armaElegida = armasHeroe[0].ref;
    }
  }

  const objArmaElegida = armasHeroe.find((a) => a && a.ref === armaElegida) || armasHeroe[0];
  const modalidadElegida = null;

  const usos = armasHeroe.map((arma) => {
    const nomSinArma = arma.ref === 'desarmado' ? controlador?.nombreDeSinArma?.(actorId) ?? null : null;
    const nomArma = nomSinArma ?? resolverNombreActor(arma.ref, controlador);
    const modsArma = (Array.isArray(arma.modalidades) && arma.modalidades.length > 0)
      ? arma.modalidades
      : ['cuerpo_a_cuerpo'];
    const modDefecto = modsArma[0];
    const numDados = arma.dados?.[modDefecto] ?? (Object.values(arma.dados ?? {})[0] ?? null);
    const textoDados = numDados != null ? `${numDados} ${numDados === 1 ? 'dado' : 'dados'}` : '';
    // R13 (23/12/2026): si al lanzarla se tiran otros dados que en la mano, se dicen los dos.
    const alLanzar = arma.dados?.arrojada;
    const textoLanzar = alLanzar != null && alLanzar !== numDados ? `${alLanzar} al lanzarla` : '';
    const textoMod = modsArma.length === 1 ? traducirModalidad(modDefecto) : '';
    const detalleTexto = [textoDados, textoLanzar, textoMod].filter(Boolean).join(' · ');

    const entradaArma = typeof controlador?.entrada === 'function' ? controlador.entrada(arma.ref) : null;
    // A8l (21/11/2026): si el catálogo (o la copia que lleva la partida guardada) no dice la miniatura, se prueba la de nombre `miniaturas/<ref>.png`; si no existe, el propio tile cae al respaldo.
    const miniaturaArma = entradaArma?.miniatura || arma.miniatura || (arma.ref && arma.ref !== 'desarmado' ? `miniaturas/${arma.ref}.png` : null);

    return {
      id: arma.ref,
      etiqueta: nomArma,
      detalle: detalleTexto,
      miniatura: miniaturaArma,
      modalidad: modDefecto,
      modalidades: modsArma,
      dados: arma.dados ?? {},
      activa: Boolean(arma.activa),
      sinMano: nomSinArma != null, // «Artes marciales» no se lleva en la mano
      habilitado: arma.usable !== false,
      motivo: arma.motivo ? textoMotivo(arma.motivo) : null,
    };
  });

  let analisisAtq = null;
  if (typeof controlador?.analisisAtaque === 'function') {
    try {
      // Campo misión 2 (29/11/2026): «desarmado» es solo la ficha de la hoja, no un arma del catálogo: se analiza con los dados de la carta
      // (antes se pedía el análisis del arma «desarmado», salía sin objetivos y el Bárbaro sin espada no podía atacar)
      analisisAtq = controlador.analisisAtaque({
        actor: actorId,
        arma: armaElegida === 'desarmado' && !armasHeroe.some((a) => a.ref !== 'desarmado') ? null : armaElegida,
      });
    } catch (_) {}
  }

  let rawObjetivos = [];
  if (analisisAtq?.objetivos && Array.isArray(analisisAtq.objetivos)) {
    rawObjetivos = analisisAtq.objetivos;
  } else if (plantilla.parametro?.opciones) {
    rawObjetivos = plantilla.parametro.opciones.map((opt) => {
      const id = typeof opt === 'string' ? opt : (opt.id ?? opt.pos);
      return { id, ok: true, modalidad: null, motivo: null };
    });
  }

  // SOLO los objetivos atacables con ok === true (A8m-E4: nunca filas grises)
  const objetivosAtacables = rawObjetivos.filter((o) => o && o.ok === true);
  const hayInvisibles = rawObjetivos.some((o) => o && !o.ok);

  const objetivos = objetivosAtacables.map((o) => {
    const nomObj = resolverNombreActor(o.id, controlador);
    const figObj = typeof controlador?.figura === 'function' ? controlador.figura(o.id) : null;
    const minObj = figObj?.miniatura || null;

    let dist = o.distancia;
    if (dist == null && o.desde && o.hacia) {
      const cD = parseCoord(o.desde);
      const cH = parseCoord(o.hacia);
      if (cD && cH) dist = Math.max(Math.abs(cD.col - cH.col), Math.abs(cD.fila - cH.fila));
    }
    const dadosMod = o.dados ?? (analisisAtq?.dados?.[o.modalidad] ?? (o.modalidad === 'distancia' ? analisisAtq?.dados?.arrojada : null) ?? '');
    const textoDist = dist != null ? `${dist} cas.` : '';
    const textoDados = dadosMod ? `${dadosMod} ${dadosMod === 1 ? 'dado' : 'dados'}` : '';
    const detalle = [textoDist, textoDados].filter(Boolean).join(' · ');
    const aviso = textoTiroDificil(o.dificultad);

    return {
      id: o.id,
      nombre: nomObj,
      detalle,
      miniatura: minObj,
      modalidad: o.modalidad || null,
      ...(aviso ? { aviso, avisoDados: aviso } : {}),
    };
  });

  return {
    titulo: t('cat_atacar', {}, 'Atacar'),
    textoUso: t('selector_arma', {}, 'Arma y modalidad'),
    usos,
    usoElegido: armaElegida,
    modalidadElegida: null,
    objetivos,
    hayInvisibles,
    textoSinObjetivos: t('sin_enemigos_alcance', {}, 'Ningún enemigo está a tu alcance con esta arma.'),
    textoConfirmar: t('confirmar_ataque', {}, 'Confirmar ataque'),
    textoAyudaNoVisibles: t('ayuda_no_visibles', {}, 'Solo se muestran los enemigos a los que puedes atacar con esta arma. Los demás no están a tu alcance o no tienen línea de visión.'),
  };
}

export function dibujarHojaElegir(doc, opciones = {}) {
  const {
    titulo = 'Elegir',
    avisoGeneral = null,
    usos = [],
    usoElegido = null,
    textoUso = 'Elegir qué usar',
    objetivos = [],
    bloqueados = [],
    objetivoElegido = null,
    sinObjetivo = null,
    textoSinObjetivos = 'Sin objetivos disponibles',
    textoConfirmar = 'Confirmar',
    textoConfirmarInutil,
    textoCancelar = 'Cancelar',
    hayInvisibles = false,
    textoAyudaNoVisibles = null,
    onUso,
    onObjetivo,
    onConfirmar,
    onCancelar,
    opciones: optsExtra = {},
  } = opciones;

  const hoja = doc.createElement('div');
  hoja.setAttribute('data-zona', 'hoja-elegir');
  hoja.className = 'hoja-elegir zona-parametro zona-atacar-hoja';

  // 1. Título principal
  const h3Titulo = doc.createElement('h3');
  h3Titulo.className = 'hoja-elegir-titulo';
  h3Titulo.textContent = titulo;
  hoja.append(h3Titulo);

  // 1b. Aviso general opcional justo debajo del título
  if (typeof avisoGeneral === 'string' && avisoGeneral.length > 0) {
    const pAviso = doc.createElement('p');
    pAviso.className = 'hoja-elegir-aviso-general';
    pAviso.setAttribute('data-zona', 'aviso-general');
    pAviso.textContent = avisoGeneral;
    hoja.append(pAviso);
  }

  // 2. Usos (armas, hechizos...)
  const listaUsosArr = Array.isArray(usos) ? usos : [];
  const hayUnSoloUso = listaUsosArr.length === 1;

  if (hayUnSoloUso) {
    // Con 1 solo uso no se pide elegir: va preseleccionado y se muestra como cabecera
    const u = listaUsosArr[0];
    const cabUso = doc.createElement('div');
    cabUso.className = 'hoja-elegir-uso-cabecera uso-fila uso-fijo arma-tarjeta';
    cabUso.setAttribute('data-uso', String(u.id));
    cabUso.setAttribute('data-arma', String(u.id));
    cabUso.setAttribute('data-fijo', 'true');
    cabUso.setAttribute('data-selector', 'arma');
    cabUso.setAttribute('data-zona', 'selector-arma');
    cabUso.setAttribute('data-accion', 'seleccionar-arma');
    cabUso.setAttribute('data-activa', u.activa ? 'true' : 'false');
    cabUso.setAttribute('data-usable', u.habilitado !== false ? 'true' : 'false');

    if (u.habilitado === false) {
      cabUso.setAttribute('data-estado', 'bloqueada');
      if (u.motivo) {
        cabUso.setAttribute('title', u.motivo);
      }
    }

    if (u.activa && !u.sinMano) {
      const marcaEnMano = doc.createElement('span');
      marcaEnMano.className = 'arma-marca-en-mano';
      marcaEnMano.setAttribute('data-valor', 'en-mano');
      marcaEnMano.textContent = 'En mano';
      cabUso.append(marcaEnMano);
    }

    // Tile de miniatura o icono (si no hay, no se dibuja tile)
    const contMin = crearTileUso(doc, u, opciones);
    if (contMin) {
      cabUso.append(contMin);
    }

    const cuerpoUso = doc.createElement('div');
    cuerpoUso.className = 'uso-cuerpo baldosa-cuerpo';

    const spanNom = doc.createElement('div');
    spanNom.className = 'uso-nombre arma-nombre';
    spanNom.textContent = u.etiqueta;
    cuerpoUso.append(spanNom);

    if (u.detalle) {
      const spanDet = doc.createElement('div');
      spanDet.className = 'uso-detalle';
      spanDet.textContent = u.detalle;
      cuerpoUso.append(spanDet);
    }

    if (typeof u.descripcion === 'string' && u.descripcion.length > 0) {
      const pDesc = doc.createElement('p');
      pDesc.className = 'uso-descripcion';
      pDesc.setAttribute('data-valor', 'descripcion-uso');
      pDesc.textContent = u.descripcion;
      cuerpoUso.append(pDesc);
    }

    if (u.habilitado === false && u.motivo) {
      const spanMotivo = doc.createElement('div');
      spanMotivo.className = 'motivo-bloqueo';
      spanMotivo.setAttribute('data-valor', 'motivo');
      spanMotivo.textContent = u.motivo;
      cuerpoUso.append(spanMotivo);
    }

    cabUso.append(cuerpoUso);

    hoja.append(cabUso);
  } else if (listaUsosArr.length > 1) {
    // Varios usos: componente DESPLEGABLE VERTICAL
    const secUsos = doc.createElement('div');
    secUsos.className = 'hoja-elegir-seccion-usos selector-arma';
    secUsos.setAttribute('data-selector', 'arma');
    secUsos.setAttribute('data-zona', 'selector-arma');

    const titSec = doc.createElement('div');
    titSec.className = 'hoja-elegir-subtitulo selector-arma-titulo';
    titSec.textContent = textoUso;
    secUsos.append(titSec);

    const objUsoElegido = (usoElegido != null ? listaUsosArr.find((u) => u && u.id === usoElegido) : null)
      || listaUsosArr.find((u) => u && u.activa)
      || null;

    const details = doc.createElement('details');
    details.className = 'hoja-elegir-desplegable';
    details.setAttribute('data-zona', 'desplegable-usos');

    const summary = doc.createElement('summary');
    summary.className = 'hoja-elegir-desplegable-cabecera';
    summary.setAttribute('data-accion', 'abrir-desplegable');

    if (objUsoElegido) {
      const tileElegido = crearTileUso(doc, objUsoElegido, opciones);
      if (tileElegido) {
        summary.append(tileElegido);
      }

      const cuerpoSummary = doc.createElement('div');
      cuerpoSummary.className = 'uso-cuerpo';

      const nomSummary = doc.createElement('div');
      nomSummary.className = 'uso-nombre';
      nomSummary.textContent = objUsoElegido.etiqueta;
      cuerpoSummary.append(nomSummary);

      if (objUsoElegido.detalle) {
        const detSummary = doc.createElement('div');
        detSummary.className = 'uso-detalle';
        detSummary.textContent = objUsoElegido.detalle;
        cuerpoSummary.append(detSummary);
      }
      summary.append(cuerpoSummary);
    } else {
      const cuerpoSummary = doc.createElement('div');
      cuerpoSummary.className = 'uso-cuerpo';

      const nomSummary = doc.createElement('div');
      nomSummary.className = 'uso-nombre';
      nomSummary.textContent = textoUso;
      cuerpoSummary.append(nomSummary);
      summary.append(cuerpoSummary);
    }

    const flecha = doc.createElement('span');
    flecha.className = 'desplegable-flecha';
    flecha.setAttribute('aria-hidden', 'true');
    flecha.textContent = '▾';
    summary.append(flecha);

    // Soporte para entornos DOM mínimos que no emulan la apertura nativa de details al clickar summary
    summary.addEventListener('click', () => {
      if (typeof details.open !== 'boolean') {
        if (details.getAttribute('open') != null) {
          details.removeAttribute('open');
        } else {
          details.setAttribute('open', '');
        }
      }
    });

    details.append(summary);

    const listaUsos = doc.createElement('div');
    listaUsos.className = 'hoja-elegir-lista-usos selector-arma-lista';

    for (const u of listaUsosArr) {
      const itemUso = doc.createElement('button');
      itemUso.setAttribute('type', 'button');
      itemUso.className = 'hoja-elegir-uso-item arma-tarjeta uso-tarjeta';
      itemUso.setAttribute('data-uso', String(u.id));
      itemUso.setAttribute('data-arma', String(u.id));
      itemUso.setAttribute('data-accion', 'seleccionar-arma');
      itemUso.setAttribute('data-usable', u.habilitado !== false ? 'true' : 'false');
      itemUso.setAttribute('data-activa', u.activa ? 'true' : 'false');

      const esElegido = Boolean(objUsoElegido && objUsoElegido.id === u.id);
      if (esElegido) {
        itemUso.setAttribute('data-elegido', 'true');
        itemUso.setAttribute('aria-pressed', 'true');
        itemUso.classList.add('activa', 'seleccionado');
      }

      if (u.activa && !u.sinMano) {
        const marcaEnMano = doc.createElement('span');
        marcaEnMano.className = 'arma-marca-en-mano';
        marcaEnMano.setAttribute('data-valor', 'en-mano');
        marcaEnMano.textContent = 'En mano';
        itemUso.append(marcaEnMano);
      }

      const tileItem = crearTileUso(doc, u, opciones);
      if (tileItem) {
        itemUso.append(tileItem);
      }

      const cuerpoUso = doc.createElement('div');
      cuerpoUso.className = 'uso-cuerpo baldosa-cuerpo';

      const spanNom = doc.createElement('div');
      spanNom.className = 'uso-nombre arma-nombre';
      spanNom.textContent = u.etiqueta;
      cuerpoUso.append(spanNom);

      if (u.detalle) {
        const spanDet = doc.createElement('div');
        spanDet.className = 'uso-detalle';
        spanDet.textContent = u.detalle;
        cuerpoUso.append(spanDet);
      }

      if (u.habilitado === false) {
        itemUso.disabled = true;
        itemUso.setAttribute('disabled', '');
        itemUso.setAttribute('data-estado', 'bloqueada');
        if (u.motivo) {
          itemUso.setAttribute('title', u.motivo);
          const spanMotivo = doc.createElement('div');
          spanMotivo.className = 'motivo-bloqueo';
          spanMotivo.setAttribute('data-valor', 'motivo');
          spanMotivo.textContent = u.motivo;
          cuerpoUso.append(spanMotivo);
        }
      } else {
        itemUso.addEventListener('click', () => {
          details.removeAttribute('open');
          onUso?.(u.id);
        });
      }

      itemUso.append(cuerpoUso);
      listaUsos.append(itemUso);
    }

    details.append(listaUsos);
    secUsos.append(details);

    // Descripción del uso elegido (FUERA del details, debajo)
    if (objUsoElegido && typeof objUsoElegido.descripcion === 'string' && objUsoElegido.descripcion.length > 0) {
      const pDesc = doc.createElement('p');
      pDesc.className = 'uso-descripcion';
      pDesc.setAttribute('data-valor', 'descripcion-uso');
      pDesc.textContent = objUsoElegido.descripcion;
      secUsos.append(pDesc);
    }

    hoja.append(secUsos);
  }

  // 3. Objetivos
  // El uso efectivo se calcula antes de pintar objetivos para que un segundo toque
  // pueda compartir exactamente la misma confirmación que el botón inferior.
  const usoEfectivo = hayUnSoloUso
    ? listaUsosArr[0]?.id
    : ((usoElegido != null ? listaUsosArr.find((u) => u && u.id === usoElegido) : null)
      || listaUsosArr.find((u) => u && u.activa))?.id ?? null;
  const puedeConfirmarObjetivo = Boolean(usoEfectivo && objetivoElegido);

  const secObj = doc.createElement('div');
  secObj.className = 'hoja-elegir-seccion-objetivos';
  secObj.setAttribute('data-zona', 'lista-objetivos');

  const listaObjetivosArr = Array.isArray(objetivos) ? objetivos : [];

  if (listaObjetivosArr.length === 0) {
    if (sinObjetivo) {
      const pSinObj = doc.createElement('p');
      pSinObj.className = 'hoja-elegir-sin-objetivo';
      pSinObj.setAttribute('data-zona', 'sin-objetivo-necesario');
      pSinObj.textContent = sinObjetivo.texto || '';
      secObj.append(pSinObj);
    } else {
      const pVacio = doc.createElement('p');
      pVacio.className = 'hoja-elegir-sin-objetivos sin-objetivos-aviso';
      pVacio.setAttribute('data-zona', 'sin-objetivos');
      pVacio.textContent = textoSinObjetivos;
      secObj.append(pVacio);
    }
  } else {
    const listaObj = doc.createElement('div');
    listaObj.className = 'hoja-elegir-lista-objetivos lista-objetivos-ataque';

    for (const obj of listaObjetivosArr) {
      const btnObj = doc.createElement('button');
      btnObj.setAttribute('type', 'button');
      btnObj.className = 'hoja-elegir-objetivo-item objetivo-tarjeta';
      btnObj.setAttribute('data-objetivo', String(obj.id));
      btnObj.setAttribute('data-opcion', String(obj.id));
      btnObj.setAttribute('data-objetivo-tarjeta', 'true');
      btnObj.setAttribute('data-alcanzable', 'true');

      if (obj.util === false) {
        btnObj.setAttribute('data-util', 'false');
        btnObj.classList.add('objetivo-inutil');
      }

      const esSeleccionado = (objetivoElegido === obj.id);
      if (esSeleccionado) {
        btnObj.setAttribute('data-seleccionada', 'true');
        btnObj.setAttribute('aria-pressed', 'true');
        btnObj.classList.add('seleccionada');
      }

      // Miniatura / inicial
      const contMinObj = crearContenedorMiniaturaObjetivo(doc, obj.nombre, obj.miniatura, optsExtra);
      btnObj.append(contMinObj);

      // Info del objetivo
      const infoObj = doc.createElement('div');
      infoObj.className = 'objetivo-info';

      const filaSup = doc.createElement('div');
      filaSup.className = 'objetivo-fila-superior';

      if (obj.modalidad) {
        const circuloMod = doc.createElement('span');
        circuloMod.className = 'objetivo-circulo-modalidad';
        circuloMod.setAttribute('data-modalidad', obj.modalidad);
        filaSup.append(circuloMod);
      }

      const spanNombre = doc.createElement('span');
      spanNombre.className = 'objetivo-nombre';
      spanNombre.textContent = obj.nombre;
      filaSup.append(spanNombre);

      if (obj.detalle) {
        const spanDistDados = doc.createElement('span');
        spanDistDados.className = 'objetivo-dist-dados';
        spanDistDados.textContent = obj.detalle;
        filaSup.append(spanDistDados);
      }

      infoObj.append(filaSup);

      // Aviso informativo de dados (R23): no marca el objetivo como inútil ni cambia el botón de confirmar.
      const textoAvisoDados = obj.util !== false
        ? String(obj.avisoDados ?? obj.aviso ?? '').trim()
        : '';
      if (textoAvisoDados) {
        btnObj.classList.add('con-aviso-dados');
        const spanAvisoDados = doc.createElement('span');
        spanAvisoDados.className = 'objetivo-aviso-dados';
        spanAvisoDados.setAttribute('data-aviso-dados', 'true');
        spanAvisoDados.textContent = textoAvisoDados;
        infoObj.append(spanAvisoDados);
      }

      btnObj.append(infoObj);

      btnObj.addEventListener('click', () => {
        if (esSeleccionado && puedeConfirmarObjetivo && obj.util !== false) {
          onConfirmar?.();
        } else {
          onObjetivo?.(obj.id);
        }
      });

      listaObj.append(btnObj);
    }

    secObj.append(listaObj);
  }

  // Texto plegado opcional «¿Por qué no veo a todos los enemigos?»
  if (hayInvisibles || textoAyudaNoVisibles) {
    const detailsAyuda = doc.createElement('details');
    detailsAyuda.className = 'hoja-elegir-ayuda-plegada';
    detailsAyuda.setAttribute('data-zona', 'ayuda-no-visibles');
    const summaryAyuda = doc.createElement('summary');
    summaryAyuda.textContent = t('por_que_no_veo_enemigos', {}, '¿Por qué no veo a todos los enemigos?');
    detailsAyuda.append(summaryAyuda);
    const pAyuda = doc.createElement('p');
    pAyuda.textContent = textoAyudaNoVisibles ||
      t('ayuda_no_visibles', {}, 'Solo se muestran los enemigos a los que puedes atacar con esta arma. Los demás no están a tu alcance o no tienen línea de visión.');
    detailsAyuda.append(pAyuda);
    secObj.append(detailsAyuda);
  }

  // A3g · visión: objetivos bloqueados (sin línea de visión / fuera de alcance)
  const listaBloqueadosArr = Array.isArray(bloqueados) ? bloqueados : [];
  if (listaBloqueadosArr.length > 0) {
    const secBloqueados = doc.createElement('div');
    secBloqueados.className = 'hoja-elegir-seccion-bloqueados objetivos-bloqueados';
    secBloqueados.setAttribute('data-zona', 'objetivos-bloqueados');

    const titBloq = doc.createElement('div');
    titBloq.className = 'hoja-elegir-subtitulo objetivos-bloqueados-titulo';
    titBloq.textContent = t('uso_bloqueados_titulo', {}, 'No los ves desde aquí');
    secBloqueados.append(titBloq);

    const listaBloq = doc.createElement('div');
    listaBloq.className = 'hoja-elegir-lista-bloqueados lista-bloqueados';

    for (const b of listaBloqueadosArr) {
      const fila = doc.createElement('div');
      fila.className = 'hoja-elegir-bloqueado-item objetivo-bloqueado-fila';
      fila.setAttribute('data-bloqueado', 'true');
      fila.setAttribute('data-objetivo-id', String(b.id));

      const spanNombre = doc.createElement('span');
      spanNombre.className = 'bloqueado-nombre';
      spanNombre.textContent = b.nombre || String(b.id);
      fila.append(spanNombre);

      const spanMotivo = doc.createElement('span');
      spanMotivo.className = 'bloqueado-motivo';
      spanMotivo.setAttribute('data-valor', 'motivo');
      spanMotivo.textContent = b.texto || '';
      fila.append(spanMotivo);

      listaBloq.append(fila);
    }

    secBloqueados.append(listaBloq);
    secObj.append(secBloqueados);
  }

  hoja.append(secObj);

  // Aviso de objetivo inútil (si el objetivo elegido tiene util === false)
  const objElegido = listaObjetivosArr.find((o) => o && o.id === objetivoElegido);
  const esObjetivoInutil = Boolean(objElegido && objElegido.util === false);

  if (esObjetivoInutil) {
    const divAvisoInutil = doc.createElement('div');
    divAvisoInutil.className = 'hoja-elegir-aviso-inutil';
    divAvisoInutil.setAttribute('data-zona', 'aviso-inutil');
    divAvisoInutil.setAttribute('role', 'alert');

    const spanIcono = doc.createElement('span');
    spanIcono.className = 'aviso-inutil-icono';
    spanIcono.setAttribute('aria-hidden', 'true');
    spanIcono.textContent = '⚠';
    divAvisoInutil.append(spanIcono);

    const textoAviso = (objElegido.aviso && String(objElegido.aviso).trim().length > 0)
      ? objElegido.aviso
      : t('aviso_objetivo_inutil', {}, 'Esto no serviría de nada.');
    const spanTexto = doc.createElement('span');
    spanTexto.className = 'aviso-inutil-texto';
    spanTexto.textContent = textoAviso;
    divAvisoInutil.append(spanTexto);

    hoja.append(divAvisoInutil);
  }

  // 4. Botones de confirmación y cancelación
  const divBotones = doc.createElement('div');
  divBotones.className = 'hoja-elegir-botones';

  const btnConfirmar = doc.createElement('button');
  btnConfirmar.setAttribute('type', 'button');
  btnConfirmar.setAttribute('data-accion', 'confirmar-elegir');
  btnConfirmar.className = 'btn-confirmar-elegir btn-confirmar-ataque';

  if (esObjetivoInutil) {
    btnConfirmar.setAttribute('data-inutil', 'true');
    btnConfirmar.textContent = textoConfirmarInutil || t('confirmar_inutil', {}, 'Usar igualmente');
  } else {
    btnConfirmar.textContent = textoConfirmar;
  }

  const noRequiereObjetivo = Boolean(sinObjetivo && listaObjetivosArr.length === 0);
  const puedeConfirmar = noRequiereObjetivo
    ? Boolean(usoEfectivo)
    : Boolean(usoEfectivo && objetivoElegido);

  if (!puedeConfirmar) {
    btnConfirmar.disabled = true;
    btnConfirmar.setAttribute('disabled', '');
  } else {
    btnConfirmar.addEventListener('click', () => {
      onConfirmar?.();
    });
  }
  divBotones.append(btnConfirmar);

  const btnCancelar = doc.createElement('button');
  btnCancelar.setAttribute('type', 'button');
  btnCancelar.setAttribute('data-accion', 'cancelar-elegir');
  btnCancelar.className = 'btn-cancelar-elegir btn-cancelar-ataque';
  btnCancelar.textContent = textoCancelar;
  btnCancelar.addEventListener('click', () => {
    onCancelar?.();
  });
  divBotones.append(btnCancelar);

  if (puedeConfirmar && !esObjetivoInutil && !noRequiereObjetivo) {
    const pista = doc.createElement('span');
    pista.setAttribute('data-zona', 'pista-segundo-toque');
    pista.className = 'pista-segundo-toque';
    const esAtaque = /ataque|atacar/i.test(String(textoConfirmar || ''));
    pista.textContent = esAtaque
      ? t('pista_segundo_toque', {}, 'Toca otra vez al enemigo para atacar.')
      : t('pista_segundo_toque_generica', {}, 'Toca otra vez para confirmar.');
    divBotones.append(pista);
  }

  hoja.append(divBotones);

  return hoja;
}

// Helpers puros auxiliares para DOM mínimo

function resolverUrlMiniatura(archivoMin, opciones = {}) {
  const fnMin = typeof opciones.urlMiniatura === 'function'
    ? opciones.urlMiniatura
    : (typeof opciones.opciones?.urlMiniatura === 'function' ? opciones.opciones.urlMiniatura : null);
  let url = null;
  if (fnMin && archivoMin) {
    try { url = fnMin(archivoMin); } catch (_) {}
  }
  if (!url && archivoMin) {
    const nomArch = String(archivoMin).replace(/^(\/?catalogos\/)?(miniaturas\/)?/, '');
    url = `/HERO/catalogos/miniaturas/${nomArch}`;
  }
  return url;
}

function resolverUrlGrafico(nombreGrafico, opciones = {}) {
  const fnGraf = typeof opciones.urlGrafico === 'function'
    ? opciones.urlGrafico
    : (typeof opciones.opciones?.urlGrafico === 'function' ? opciones.opciones.urlGrafico : null);
  let url = null;
  if (fnGraf && nombreGrafico) {
    try { url = fnGraf(nombreGrafico); } catch (_) {}
  }
  return url;
}

function crearTileUso(doc, u, opciones = {}) {
  if (!u) return null;

  let urlFinal = null;
  let ancho = '48';
  let alto = '48';

  if (u.miniatura) {
    const urlMin = resolverUrlMiniatura(u.miniatura, opciones);
    if (urlMin) {
      urlFinal = urlMin;
      ancho = '48';
      alto = '48';
    }
  }

  if (!urlFinal && u.icono) {
    const urlIcono = resolverUrlGrafico(u.icono, opciones);
    if (urlIcono) {
      urlFinal = urlIcono;
      ancho = '40';
      alto = '40';
    }
  }

  if (!urlFinal) return null;

  const cont = doc.createElement('div');
  cont.className = 'arma-miniatura-contenedor';
  cont.setAttribute('data-miniatura', 'imagen');

  const img = doc.createElement('img');
  img.className = 'arma-miniatura-img';
  img.setAttribute('src', urlFinal);
  img.setAttribute('alt', u.etiqueta || '');
  img.setAttribute('width', ancho);
  img.setAttribute('height', alto);

  img.addEventListener('error', () => {
    if (typeof cont.remove === 'function') {
      cont.remove();
    } else if (cont.parentNode && Array.isArray(cont.parentNode.children)) {
      const idx = cont.parentNode.children.indexOf(cont);
      if (idx >= 0) cont.parentNode.children.splice(idx, 1);
      cont.parentNode = null;
    }
  });

  cont.append(img);
  return cont;
}

function crearContenedorMiniatura(doc, nombre, archivoMin, optsExtra = {}) {
  return crearTileUso(doc, { etiqueta: nombre, miniatura: archivoMin }, optsExtra);
}

export function crearContenedorMiniaturaObjetivo(doc, nombre, archivoMin, optsExtra = {}) {
  const cont = doc.createElement('div');
  cont.className = 'objetivo-miniatura-contenedor';

  const palabras = String(nombre || '?').trim().split(/\s+/);
  const iniciales = palabras.length >= 2
    ? (palabras[0].charAt(0) + palabras[1].charAt(0)).toUpperCase()
    : String(nombre || '?').slice(0, 2).toUpperCase();

  let url = null;
  if (typeof optsExtra.urlMiniatura === 'function' && archivoMin) {
    try { url = optsExtra.urlMiniatura(archivoMin); } catch (_) {}
  }
  if (!url && archivoMin) {
    const nomArch = String(archivoMin).replace(/^(\/?catalogos\/)?(miniaturas\/)?/, '');
    url = `/HERO/catalogos/miniaturas/${nomArch}`;
  }

  if (url) {
    cont.setAttribute('data-miniatura', 'imagen');
    const img = doc.createElement('img');
    img.className = 'objetivo-miniatura-img';
    img.setAttribute('src', url);
    img.setAttribute('alt', nombre);
    img.addEventListener('error', () => {
      cont.setAttribute('data-miniatura', 'respaldo');
      const spanIni = doc.createElement('span');
      spanIni.className = 'objetivo-miniatura-respaldo';
      spanIni.textContent = iniciales;
      if (typeof cont.replaceChildren === 'function') {
        cont.replaceChildren(spanIni);
      } else {
        if (typeof img.remove === 'function') img.remove();
        cont.append(spanIni);
      }
    });
    cont.append(img);
  } else {
    cont.setAttribute('data-miniatura', 'respaldo');
    const spanIni = doc.createElement('span');
    spanIni.className = 'objetivo-miniatura-respaldo';
    spanIni.textContent = iniciales;
    cont.append(spanIni);
  }

  return cont;
}

