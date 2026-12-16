/**
 * 07_JUGAR/pantalla/preparacion_vista.js
 * Pantalla para el paso «Elegir hechizos» de la preparación de la misión (A3g · E2a).
 *
 * Exporta:
 *   - construirModeloMagia(reparto, seleccion, opciones): función pura que calcula el estado de cada opción.
 *   - dibujarPreparacionMagia(doc, modelo, callbacks): renderiza el componente en DOM mínimo.
 *
 * DOM mínimo puro.
 */

import { t } from './textos.js';

/**
 * Capitaliza el primer carácter de una cadena.
 * @param {string} str
 * @returns {string}
 */
function capitalizarInicial(str) {
  if (!str) return '';
  const s = String(str);
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/**
 * Une una lista de nombres con comas y la conjunción 'o' (o 'u' si empieza por o).
 * @param {string[]} lista
 * @returns {string}
 */
function unirConO(lista) {
  if (!lista || lista.length === 0) return '';
  if (lista.length === 1) return lista[0];
  const ult = lista[lista.length - 1];
  const conj = /^[oóOÓ]/i.test(ult.trim()) ? ' u ' : ' o ';
  return lista.slice(0, -1).join(', ') + conj + ult;
}

function nombreCatalogoHeroe(ref, opciones = {}) {
  if (!ref) return null;
  if (typeof opciones?.nombreHeroe === 'function') {
    const nom = opciones.nombreHeroe(ref);
    if (nom) return nom;
  }
  if (typeof opciones?.controlador?.entrada === 'function') {
    const nom = opciones.controlador.entrada(ref)?.nombre;
    if (nom) return nom;
  }
  if (typeof opciones?.entrada === 'function') {
    const nom = opciones.entrada(ref)?.nombre;
    if (nom) return nom;
  }
  const cat = opciones?.catalogo?.personajes?.[ref];
  if (cat?.nombre) return cat.nombre;
  return null;
}

/**
 * Resuelve el nombre legible de un héroe a partir de su identificador o referencia.
 * @param {Map<string, string>} mapaNombres
 * @param {string} id
 * @returns {string}
 */
function resolverNombreHeroe(mapaNombres, id) {
  if (!id) return t('heroe_sin_nombre', {}, 'Héroe sin nombre');
  if (mapaNombres.has(id)) return mapaNombres.get(id);
  return t('heroe_sin_nombre', {}, 'Héroe sin nombre');
}

/**
 * Construye el modelo para la pantalla de preparación de magia.
 * Función pura: no muta reparto ni seleccion; mismas entradas => mismo resultado;
 * conserva el orden recibido de los héroes y sus opciones.
 *
 * @param {object} reparto - Datos de repartoDeMagia calculados por el motor.
 * @param {object} [seleccion={}] - Mapa de selecciones pendientes: { [heroeId]: { grupos: [], hechizos: [] } }
 * @param {object} [opciones={}] - Opciones adicionales: { nombreEscuela?: (id) => string }
 * @returns {object} Modelo preparado para la vista.
 */
export function construirModeloMagia(reparto, seleccion = {}, opciones = {}) {
  const heroesEntrada = Array.isArray(reparto?.heroes) ? reparto.heroes : [];
  if (heroesEntrada.length === 0) {
    return {
      completo: true,
      faltan: [],
      heroes: [],
    };
  }

  const nombreEscuela = typeof opciones?.nombreEscuela === 'function'
    ? opciones.nombreEscuela
    : ((id) => t(`escuela_${id}`, {}, capitalizarInicial(id)));
  let idsMagiaCampana = [];
  try { idsMagiaCampana = opciones?.controlador?.heroesConMagiaGuardada?.() ?? []; } catch (_) {}
  const magiaDeCampana = new Set(Array.isArray(idsMagiaCampana) ? idsMagiaCampana : []);

  // Mapa para resolver nombres de héroes por heroe, id o ref
  const mapaNombresHeroes = new Map();
  for (const h of heroesEntrada) {
    const nom = h.nombre || nombreCatalogoHeroe(h.ref, opciones) || nombreCatalogoHeroe(h.heroe, opciones) || t('heroe_sin_nombre', {}, 'Héroe sin nombre');
    if (h.heroe) mapaNombresHeroes.set(h.heroe, nom);
    if (h.id) mapaNombresHeroes.set(h.id, nom);
    if (h.ref) mapaNombresHeroes.set(h.ref, nom);
  }

  // Comprueba si otro héroe tiene marcado un grupo sin confirmar
  function getOtroMarcandoGrupo(grupoId, esteHeroeId, esteHeroeRef) {
    if (!seleccion || typeof seleccion !== 'object') return null;
    for (const otro of heroesEntrada) {
      const otroHeroeId = otro.heroe ?? otro.id;
      const otroRef = otro.ref;
      if (otroHeroeId === esteHeroeId || (otroRef && otroRef === esteHeroeRef)) {
        continue;
      }
      const selOtro = seleccion[otroHeroeId] ?? (otroRef ? seleccion[otroRef] : null);
      const gruposOtro = selOtro?.grupos;
      if (Array.isArray(gruposOtro) && gruposOtro.includes(grupoId)) {
        return otro.nombre ?? resolverNombreHeroe(mapaNombresHeroes, otroHeroeId);
      }
    }
    return null;
  }

  const heroesModelo = [];

  for (const h of heroesEntrada) {
    const heroeId = h.heroe ?? h.id ?? h.ref;
    const heroeRef = h.ref ?? null;
    const heroeNombre = h.nombre || resolverNombreHeroe(mapaNombresHeroes, heroeId);
    const esCompleto = Boolean(h.completo);

    const cupoGrupos = h.cupo?.grupos ?? 0;
    const cupoSueltos = h.cupo?.sueltos ?? 0;
    const faltanGrupos = h.faltan?.grupos ?? (esCompleto ? 0 : cupoGrupos);
    const faltanSueltos = h.faltan?.sueltos ?? (esCompleto ? 0 : cupoSueltos);

    const hechosGruposTotal = Array.isArray(h.hechos?.grupos)
      ? h.hechos.grupos.length
      : Math.max(0, cupoGrupos - faltanGrupos);
    const hechosSueltosTotal = Array.isArray(h.hechos?.sueltos)
      ? h.hechos.sueltos.length
      : Math.max(0, cupoSueltos - faltanSueltos);

    // 1. CupoTexto
    let textoGrupos = '';
    if (cupoGrupos > 0) {
      const parteLlevas = hechosGruposTotal > 0 ? ` (llevas ${hechosGruposTotal} de ${cupoGrupos})` : '';
      const defecto = cupoGrupos === 1
        ? `Elige 1 grupo de hechizos${parteLlevas}`
        : `Elige ${cupoGrupos} grupos de hechizos${parteLlevas}`;
      textoGrupos = t(
        'magia_cupo_grupos',
        { total: cupoGrupos, llevas: hechosGruposTotal, faltan: faltanGrupos },
        defecto
      );
    }

    let textoSueltos = '';
    if (cupoSueltos > 0) {
      let parteEscuelas = '';
      const gruposSueltos = h.cupo?.grupos_sueltos;
      if (Array.isArray(gruposSueltos) && gruposSueltos.length > 0) {
        const nombresEsc = gruposSueltos.map(nombreEscuela);
        parteEscuelas = ` de ${unirConO(nombresEsc)}`;
      }
      const parteLlevas = ` (llevas ${hechosSueltosTotal} de ${cupoSueltos})`;
      const defecto = cupoSueltos === 1
        ? `Elige 1 hechizo suelto${parteEscuelas}${parteLlevas}`
        : `Elige ${cupoSueltos} hechizos sueltos${parteEscuelas}${parteLlevas}`;
      textoSueltos = t(
        'magia_cupo_sueltos',
        { total: cupoSueltos, llevas: hechosSueltosTotal, faltan: faltanSueltos, escuelas: parteEscuelas.trim() },
        defecto
      );
    }

    let cupoTexto = '';
    if (textoGrupos && textoSueltos) {
      cupoTexto = `${textoGrupos} · ${textoSueltos}`;
    } else {
      cupoTexto = textoGrupos || textoSueltos || '';
    }

    // 2. Selección pendiente del héroe (filtrada a opciones válidas y elegibles)
    const selHeroe = seleccion[heroeId] ?? (heroeRef ? seleccion[heroeRef] : null) ?? {};
    const rawGrupos = Array.isArray(selHeroe.grupos) ? selHeroe.grupos : [];
    const rawHechizos = Array.isArray(selHeroe.hechizos) ? selHeroe.hechizos : [];

    // Conjunto de grupos que realmente eran elegibles para este héroe
    const gruposElegiblesIds = new Set(
      (h.grupos ?? [])
        .filter((g) => {
          if (g.elegido) return false;
          if (g.tomado_por) return false;
          if (g.motivo === 'hechizo_ya_repartido') return false;
          if (getOtroMarcandoGrupo(g.id, heroeId, heroeRef) !== null) return false;
          if (g.elegible === false && g.motivo !== 'cupo_de_magia_superado') return false;
          return true;
        })
        .map((g) => g.id)
    );

    const marcadosGrupos = [];
    if (!esCompleto && faltanGrupos > 0) {
      for (const gid of rawGrupos) {
        if (gruposElegiblesIds.has(gid) && !marcadosGrupos.includes(gid)) {
          if (marcadosGrupos.length < faltanGrupos) {
            marcadosGrupos.push(gid);
          }
        }
      }
    }

    // Conjunto de sueltos que eran elegibles para este héroe
    const sueltosElegiblesIds = new Set(
      (h.sueltos ?? [])
        .filter((s) => !s.elegido && (s.elegible !== false || s.motivo === 'cupo_de_magia_superado'))
        .map((s) => s.id)
    );

    const marcadosHechizos = [];
    if (!esCompleto && faltanSueltos > 0) {
      for (const hid of rawHechizos) {
        if (sueltosElegiblesIds.has(hid) && !marcadosHechizos.includes(hid)) {
          if (marcadosHechizos.length < faltanSueltos) {
            marcadosHechizos.push(hid);
          }
        }
      }
    }

    const marcados = {
      grupos: marcadosGrupos,
      hechizos: marcadosHechizos,
    };

    // 3. Resolución de grupos con sus estados y motivos
    const gruposModelo = (h.grupos ?? []).map((g) => {
      let estado;
      let motivo = null;

      const yaElegido = Boolean(g.elegido || (h.hechos?.grupos ?? []).includes(g.id));

      if (yaElegido) {
        estado = 'elegido';
      } else if (marcadosGrupos.includes(g.id)) {
        estado = 'marcado';
      } else if (g.tomado_por || g.motivo === 'hechizo_ya_repartido') {
        estado = 'bloqueado';
        const tomadorId = g.tomado_por;
        const tomadorNom = resolverNombreHeroe(mapaNombresHeroes, tomadorId);
        motivo = `Ya lo tiene ${tomadorNom}`;
      } else {
        const otroMarcando = getOtroMarcandoGrupo(g.id, heroeId, heroeRef);
        if (otroMarcando) {
          estado = 'bloqueado';
          motivo = `Lo está eligiendo ${otroMarcando}`;
        } else if (
          marcadosGrupos.length >= faltanGrupos ||
          g.motivo === 'cupo_de_magia_superado' ||
          faltanGrupos === 0
        ) {
          estado = 'bloqueado';
          motivo = 'Ya has elegido los que te tocan';
        } else if (g.elegible === false) {
          estado = 'bloqueado';
          motivo = g.motivo ?? 'Ya has elegido los que te tocan';
        } else {
          estado = 'elegible';
        }
      }

      return {
        id: g.id,
        nombre: nombreEscuela(g.id),
        hechizos: (g.hechizos ?? []).map((hech) => ({
          id: hech.id,
          nombre: hech.nombre,
        })),
        estado,
        motivo,
      };
    });

    // 4. Resolución de sueltos con sus estados y motivos
    const sueltosModelo = (h.sueltos ?? []).map((s) => {
      let estado;
      let motivo = null;

      const yaElegido = Boolean(
        s.elegido ||
        (h.hechos?.sueltos ?? []).includes(s.id) ||
        (h.hechos?.hechizos ?? []).includes(s.id)
      );

      if (yaElegido) {
        estado = 'elegido';
      } else if (marcadosHechizos.includes(s.id)) {
        estado = 'marcado';
      } else if (
        marcadosHechizos.length >= faltanSueltos ||
        s.motivo === 'cupo_de_magia_superado' ||
        faltanSueltos === 0
      ) {
        estado = 'bloqueado';
        motivo = 'Ya has elegido los que te tocan';
      } else if (s.elegible === false) {
        estado = 'bloqueado';
        motivo = s.motivo ?? 'Ya has elegido los que te tocan';
      } else {
        estado = 'elegible';
      }

      return {
        id: s.id,
        nombre: s.nombre,
        escuela: nombreEscuela(s.grupo ?? s.escuela),
        estado,
        motivo,
      };
    });

    // 5. Hechizos confirmados (elegidos)
    const mapaNombresHechizos = new Map();
    for (const g of h.grupos ?? []) {
      for (const hech of g.hechizos ?? []) {
        if (hech?.id && hech?.nombre) {
          mapaNombresHechizos.set(hech.id, hech.nombre);
        }
      }
    }
    for (const s of h.sueltos ?? []) {
      if (s?.id && s?.nombre) {
        mapaNombresHechizos.set(s.id, s.nombre);
      }
    }

    function resolverNombreHechizo(id) {
      if (mapaNombresHechizos.has(id)) {
        return mapaNombresHechizos.get(id);
      }
      const limpio = String(id).replace(/_/g, ' ');
      return limpio.charAt(0).toUpperCase() + limpio.slice(1);
    }

    const elegidos = (h.hechos?.hechizos ?? []).map(resolverNombreHechizo);

    // 6. Puede confirmar
    const puedeConfirmar = Boolean(
      !esCompleto &&
      marcadosGrupos.length === faltanGrupos &&
      marcadosHechizos.length === faltanSueltos
    );

    heroesModelo.push({
      heroe: heroeId,
      nombre: heroeNombre,
      completo: esCompleto,
      magiaDeCampana: magiaDeCampana.has(heroeId),
      cupoTexto,
      grupos: gruposModelo,
      sueltos: sueltosModelo,
      marcados,
      puedeConfirmar,
      elegidos,
    });
  }

  // Héroes pendientes de completar
  const faltanNombres = heroesModelo
    .filter((h) => !h.completo)
    .map((h) => h.nombre);

  const completo = faltanNombres.length === 0;

  return {
    completo,
    faltan: faltanNombres,
    heroes: heroesModelo,
  };
}

/**
 * Renderiza la interfaz de preparación de magia en DOM mínimo.
 *
 * @param {object} doc - Documento DOM (createElement, setAttribute, append, textContent, addEventListener).
 * @param {object} modelo - Modelo generado por construirModeloMagia.
 * @param {object} [callbacks={}] - Callbacks: onAlternarGrupo, onAlternarHechizo, onConfirmar.
 * @returns {object} Nodo raíz del componente.
 */
export function dibujarPreparacionMagia(doc, modelo, callbacks = {}) {
  const seccion = doc.createElement('section');
  seccion.setAttribute('data-zona', 'magia-preparacion');
  seccion.className = 'magia-preparacion';

  // Título y explicación
  const h3 = doc.createElement('h3');
  h3.textContent = t('magia_titulo', {}, 'Elige los hechizos');
  seccion.append(h3);

  const pExplica = doc.createElement('p');
  pExplica.setAttribute('data-zona', 'magia-explica');
  pExplica.textContent = t(
    'magia_explica',
    {},
    'Cada grupo son 3 hechizos del mismo elemento y no se repiten entre héroes.'
  );
  seccion.append(pExplica);

  // Por cada héroe
  for (const heroe of modelo?.heroes ?? []) {
    const divHeroe = doc.createElement('div');
    divHeroe.setAttribute('data-heroe', heroe.heroe);
    divHeroe.setAttribute('data-magia-completa', heroe.completo ? 'true' : 'false');
    divHeroe.className = 'magia-heroe';

    const h4 = doc.createElement('h4');
    h4.textContent = heroe.nombre;
    divHeroe.append(h4);

    const pCupo = doc.createElement('p');
    pCupo.setAttribute('data-valor', 'cupo');
    pCupo.textContent = heroe.cupoTexto;
    divHeroe.append(pCupo);

    if (heroe.completo) {
      if (heroe.magiaDeCampana) {
        const pCampana = doc.createElement('p');
        pCampana.setAttribute('data-valor', 'magia-campana');
        pCampana.textContent = t(
          'magia_guardada_campana',
          { nombre: heroe.nombre },
          `${heroe.nombre} ya sabe sus hechizos de la campaña.`
        );
        divHeroe.append(pCampana);
      }
      const pElegida = doc.createElement('p');
      pElegida.setAttribute('data-valor', 'magia-elegida');
      pElegida.textContent = `Hechizos: ${heroe.elegidos.join(', ')}`;
      divHeroe.append(pElegida);
    } else {
      // Lista de grupos
      if (Array.isArray(heroe.grupos) && heroe.grupos.length > 0) {
        const divGrupos = doc.createElement('div');
        divGrupos.setAttribute('data-lista', 'magia-grupos');
        divGrupos.className = 'magia-lista-grupos';

        for (const g of heroe.grupos) {
          const btn = doc.createElement('button');
          btn.setAttribute('type', 'button');
          btn.setAttribute('data-grupo', g.id);
          btn.setAttribute('data-estado', g.estado);
          btn.setAttribute(
            'aria-pressed',
            g.estado === 'marcado' || g.estado === 'elegido' ? 'true' : 'false'
          );
          btn.className = 'magia-boton-grupo';

          if (g.estado === 'bloqueado') {
            btn.disabled = true;
            btn.setAttribute('disabled', '');
          }

          const spanNombre = doc.createElement('span');
          spanNombre.className = 'magia-grupo-nombre';
          spanNombre.textContent = g.nombre;

          if (g.estado === 'marcado' || g.estado === 'elegido') {
            const marcaCheck = doc.createElement('span');
            marcaCheck.className = 'magia-check';
            marcaCheck.setAttribute('aria-hidden', 'true');
            marcaCheck.textContent = ' ✓';
            spanNombre.append(marcaCheck);
          }
          btn.append(spanNombre);

          const spanHechizos = doc.createElement('span');
          spanHechizos.className = 'magia-grupo-hechizos';
          spanHechizos.textContent = (g.hechizos ?? []).map((h) => h.nombre).join(', ');
          btn.append(spanHechizos);

          if (g.estado === 'bloqueado' && g.motivo) {
            const spanMotivo = doc.createElement('span');
            spanMotivo.className = 'magia-grupo-motivo';
            spanMotivo.textContent = g.motivo;
            btn.append(spanMotivo);
          }

          btn.addEventListener('click', () => {
            if (btn.disabled || g.estado === 'bloqueado') return;
            callbacks.onAlternarGrupo?.(heroe.heroe, g.id);
          });

          divGrupos.append(btn);
        }

        divHeroe.append(divGrupos);
      }

      // Lista de hechizos sueltos
      if (Array.isArray(heroe.sueltos) && heroe.sueltos.length > 0) {
        const divSueltos = doc.createElement('div');
        divSueltos.setAttribute('data-lista', 'magia-sueltos');
        divSueltos.className = 'magia-lista-sueltos';

        for (const s of heroe.sueltos) {
          const btn = doc.createElement('button');
          btn.setAttribute('type', 'button');
          btn.setAttribute('data-hechizo', s.id);
          btn.setAttribute('data-estado', s.estado);
          btn.setAttribute(
            'aria-pressed',
            s.estado === 'marcado' || s.estado === 'elegido' ? 'true' : 'false'
          );
          btn.className = 'magia-boton-suelto';

          if (s.estado === 'bloqueado') {
            btn.disabled = true;
            btn.setAttribute('disabled', '');
          }

          const spanNombre = doc.createElement('span');
          spanNombre.className = 'magia-suelto-nombre';
          spanNombre.textContent = s.nombre;

          if (s.estado === 'marcado' || s.estado === 'elegido') {
            const marcaCheck = doc.createElement('span');
            marcaCheck.className = 'magia-check';
            marcaCheck.setAttribute('aria-hidden', 'true');
            marcaCheck.textContent = ' ✓';
            spanNombre.append(marcaCheck);
          }
          btn.append(spanNombre);

          if (s.escuela) {
            const spanEscuela = doc.createElement('span');
            spanEscuela.className = 'magia-suelto-escuela';
            spanEscuela.textContent = s.escuela;
            btn.append(spanEscuela);
          }

          if (s.estado === 'bloqueado' && s.motivo) {
            const spanMotivo = doc.createElement('span');
            spanMotivo.className = 'magia-suelto-motivo';
            spanMotivo.textContent = s.motivo;
            btn.append(spanMotivo);
          }

          btn.addEventListener('click', () => {
            if (btn.disabled || s.estado === 'bloqueado') return;
            callbacks.onAlternarHechizo?.(heroe.heroe, s.id);
          });

          divSueltos.append(btn);
        }

        divHeroe.append(divSueltos);
      }

      // Botón confirmar del héroe
      const btnConfirmar = doc.createElement('button');
      btnConfirmar.setAttribute('type', 'button');
      btnConfirmar.setAttribute('data-accion', 'confirmar-magia');
      btnConfirmar.setAttribute('data-heroe', heroe.heroe);
      btnConfirmar.className = 'magia-boton-confirmar';
      btnConfirmar.textContent = `Confirmar hechizos de ${heroe.nombre}`;

      if (!heroe.puedeConfirmar) {
        btnConfirmar.disabled = true;
        btnConfirmar.setAttribute('disabled', '');
      }

      btnConfirmar.addEventListener('click', () => {
        if (btnConfirmar.disabled || !heroe.puedeConfirmar) return;
        callbacks.onConfirmar?.(heroe.heroe, {
          grupos: [...(heroe.marcados?.grupos ?? [])],
          hechizos: [...(heroe.marcados?.hechizos ?? [])],
        });
      });

      divHeroe.append(btnConfirmar);
    }

    seccion.append(divHeroe);
  }

  // Resumen final
  const pResumen = doc.createElement('p');
  pResumen.setAttribute('data-zona', 'magia-resumen');
  pResumen.setAttribute('data-completo', modelo?.completo ? 'true' : 'false');
  if (modelo?.completo) {
    pResumen.textContent = 'Todos los hechizos están elegidos.';
  } else {
    const listaFaltan = (modelo?.faltan ?? []).join(', ');
    pResumen.textContent = `Faltan por elegir: ${listaFaltan}.`;
  }
  seccion.append(pResumen);

  return seccion;
}

/**
 * Reordena una lista de identificadores moviendo el id dado a la posición indiceDestino.
 * Función pura: no muta el array recibido, acota el índice destino al rango válido
 * y devuelve el mismo orden si el id no existe.
 *
 * @param {string[]} ids - Lista original de identificadores.
 * @param {string} id - Identificador que se traslada.
 * @param {number} indiceDestino - Índice de destino deseado.
 * @returns {string[]} Nuevo array con el orden resultante.
 */
export function reordenar(ids, id, indiceDestino) {
  if (!Array.isArray(ids)) return [];
  const copia = [...ids];
  const indiceOrigen = copia.indexOf(id);
  if (indiceOrigen === -1) return copia;
  if (copia.length <= 1) return copia;

  const destinoNum = Number.isFinite(Number(indiceDestino)) ? Number(indiceDestino) : 0;
  const idxAcotado = Math.max(0, Math.min(copia.length - 1, destinoNum));
  if (idxAcotado === indiceOrigen) return copia;

  const [elemento] = copia.splice(indiceOrigen, 1);
  copia.splice(idxAcotado, 0, elemento);
  return copia;
}

/**
 * Calcula de forma pura el índice del hueco o casilla más cercano a las coordenadas (x, y).
 * Funciona tanto con una sola fila continua como con la fila partida en varias líneas (flex-wrap).
 *
 * @param {Array<{left: number, top: number, right: number, bottom: number}>} rectangulos - Rectángulos de las cartas en orden visual.
 * @param {number} x - Coordenada horizontal del punto.
 * @param {number} y - Coordenada vertical del punto.
 * @returns {number} Índice de la carta más cercana (0 a rectangulos.length - 1).
 */
export function indiceDestino(rectangulos, x, y) {
  if (!Array.isArray(rectangulos) || rectangulos.length === 0) return 0;
  if (rectangulos.length === 1) return 0;

  // 1. Agrupar rectángulos en filas según su posición vertical
  const filas = [];
  let filaActual = null;

  for (let i = 0; i < rectangulos.length; i++) {
    const r = rectangulos[i];
    const top = Number(r?.top ?? 0);
    const bottom = Number(r?.bottom ?? (top + 100));
    const left = Number(r?.left ?? 0);
    const right = Number(r?.right ?? (left + 84));
    const item = { indice: i, left, top, right, bottom, cx: (left + right) / 2, cy: (top + bottom) / 2 };

    if (!filaActual) {
      filaActual = { top, bottom, items: [item] };
      filas.push(filaActual);
    } else {
      const altoFila = Math.max(1, filaActual.bottom - filaActual.top);
      const saltoVertical = top >= filaActual.bottom - altoFila * 0.2;
      const saltoIzquierda = left < filaActual.items[filaActual.items.length - 1].left;

      if (saltoVertical || saltoIzquierda) {
        filaActual = { top, bottom, items: [item] };
        filas.push(filaActual);
      } else {
        filaActual.top = Math.min(filaActual.top, top);
        filaActual.bottom = Math.max(filaActual.bottom, bottom);
        filaActual.items.push(item);
      }
    }
  }

  // 2. Elegir la fila más cercana verticalmente a y
  let mejorFila = filas[0];
  let mejorDistanciaY = Infinity;

  for (const fila of filas) {
    let dy = 0;
    if (y < fila.top) {
      dy = fila.top - y;
    } else if (y > fila.bottom) {
      dy = y - fila.bottom;
    } else {
      dy = 0;
    }
    const centroY = (fila.top + fila.bottom) / 2;
    const distTotalY = dy * 1000 + Math.abs(y - centroY);

    if (distTotalY < mejorDistanciaY) {
      mejorDistanciaY = distTotalY;
      mejorFila = fila;
    }
  }

  // 3. Dentro de la fila elegida, buscar el elemento más cercano a x
  let mejorItem = mejorFila.items[0];
  let mejorDistanciaX = Infinity;

  for (const item of mejorFila.items) {
    const dist = Math.abs(x - item.cx);
    if (dist < mejorDistanciaX) {
      mejorDistanciaX = dist;
      mejorItem = item;
    }
  }

  return mejorItem.indice;
}

/**
 * Renderiza el bloque «Orden de la mesa» de la preparación de la misión (A3h2).
 * Fila de miniaturas de cartas arrastrables, sin ▲▼ ni invertir. Al final los aliados no arrastrables.
 *
 * @param {object} doc - Documento DOM.
 * @param {Array<{id: string, nombre: string, ref?: string}>} ordenHeroes - Lista ordenada de héroes.
 * @param {object} [callbacks={}] - Callbacks: onMover(id, indice).
 * @param {object} [opciones={}] - Opciones: cartaHeroe, avatarHeroe, aliados.
 * @returns {object} Nodo raíz del componente [data-zona="orden-mesa"].
 */
export function dibujarOrdenMesa(doc, ordenHeroes = [], callbacks = {}, opciones = {}) {
  const seccion = doc.createElement('section');
  seccion.setAttribute('data-zona', 'orden-mesa');
  seccion.setAttribute('class', 'orden-mesa-bloque');
  seccion.className = 'orden-mesa-bloque';

  const h3 = doc.createElement('h3');
  h3.textContent = typeof opciones?.titulo === 'string'
    ? opciones.titulo
    : t('orden_mesa_titulo', {}, 'Orden de la mesa');
  seccion.append(h3);

  const pExplica = doc.createElement('p');
  pExplica.setAttribute('class', 'orden-mesa-explica');
  pExplica.className = 'orden-mesa-explica';
  pExplica.textContent = typeof opciones?.explica === 'string'
    ? opciones.explica
    : t(
      'orden_mesa_explica',
      {},
      'Así jugarán, de izquierda a derecha. Arrastra una carta para cambiarla de sitio; al pulsar «Iniciar misión» el orden queda fijo.'
    );
  seccion.append(pExplica);

  const lista = doc.createElement('div');
  lista.setAttribute('role', 'list');
  lista.setAttribute('class', 'orden-mesa-lista');
  lista.className = 'orden-mesa-lista';

  const n = ordenHeroes.length;
  const itemsHeroe = [];

  for (let i = 0; i < n; i++) {
    const h = ordenHeroes[i];
    const item = doc.createElement('div');
    item.setAttribute('data-orden-heroe', h.id);
    item.setAttribute('role', 'listitem');
    item.setAttribute('tabindex', '0');
    item.setAttribute('class', 'orden-carta-item');
    item.className = 'orden-carta-item';

    // Puesto: 1.º, 2.º...
    const spanPuesto = doc.createElement('span');
    spanPuesto.setAttribute('class', 'orden-carta-puesto');
    spanPuesto.className = 'orden-carta-puesto';
    spanPuesto.textContent = `${i + 1}.º`;
    item.append(spanPuesto);

    // Miniatura de la carta / avatar
    const contMin = doc.createElement('div');
    contMin.setAttribute('class', 'orden-carta-miniatura-contenedor');
    contMin.className = 'orden-carta-miniatura-contenedor';

    let nodoCarta = null;
    if (typeof opciones?.cartaHeroe === 'function') {
      try { nodoCarta = opciones.cartaHeroe(h); } catch (_) {}
    }
    if (!nodoCarta && typeof opciones?.avatarHeroe === 'function') {
      try { nodoCarta = opciones.avatarHeroe(h); } catch (_) {}
    }
    const nomHeroeOrden = h.nombre || nombreCatalogoHeroe(h.ref || h.heroe_base, opciones) || t('heroe_sin_nombre', {}, 'Héroe sin nombre');

    if (nodoCarta) {
      contMin.append(nodoCarta);
    } else {
      const respaldo = doc.createElement('span');
      respaldo.setAttribute('class', 'orden-carta-respaldo');
      respaldo.className = 'orden-carta-respaldo';
      respaldo.setAttribute('data-miniatura', 'respaldo');
      respaldo.textContent = nomHeroeOrden ? nomHeroeOrden.slice(0, 2).toUpperCase() : '?';
      contMin.append(respaldo);
    }
    item.append(contMin);

    // Nombre
    const spanNombre = doc.createElement('span');
    spanNombre.setAttribute('class', 'orden-carta-nombre');
    spanNombre.className = 'orden-carta-nombre';
    spanNombre.textContent = nomHeroeOrden;
    item.append(spanNombre);

    if (typeof opciones?.extraItem === 'function') {
      let extra = null;
      try { extra = opciones.extraItem(h); } catch (_) {}
      if (extra) item.append(extra);
    }

    // Navegación por teclado (← / → mueven una posición)
    item.addEventListener('keydown', (e) => {
      const key = e.key || e.code;
      if (key === 'ArrowLeft' || key === 'Left' || e.keyCode === 37) {
        e.preventDefault?.();
        if (i > 0) {
          callbacks?.onMover?.(h.id, i - 1);
        }
      } else if (key === 'ArrowRight' || key === 'Right' || e.keyCode === 39) {
        e.preventDefault?.();
        if (i < n - 1) {
          callbacks?.onMover?.(h.id, i + 1);
        }
      }
    });

    // Arrastre con puntero (ratón o táctil)
    let arrastrando = false;
    let startX = 0;
    let startY = 0;
    let rects = [];

    // las cartas reales son <img>: sin esto el navegador arranca su arrastre nativo de imagen y cancela el nuestro (visto en el navegador real)
    item.addEventListener('dragstart', (e) => { e.preventDefault?.(); });
    item.addEventListener('pointerdown', (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      arrastrando = true;
      startX = e.clientX ?? 0;
      startY = e.clientY ?? 0;
      try { item.setPointerCapture?.(e.pointerId); } catch (_) {}
      item.classList.add('orden-carta-arrastrando');
      item.setAttribute('data-arrastrando', 'true');

      rects = itemsHeroe.map((it, idx) => {
        if (typeof it.getBoundingClientRect === 'function') {
          const r = it.getBoundingClientRect();
          if (r && (r.width > 0 || r.right > r.left)) {
            return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
          }
        }
        return { left: idx * 100, top: 0, right: idx * 100 + 84, bottom: 118 };
      });
    });

    item.addEventListener('pointermove', (e) => {
      if (!arrastrando) return;
      const x = e.clientX ?? 0;
      const y = e.clientY ?? 0;
      const dx = x - startX;
      const dy = y - startY;
      if (item.style) {
        item.style.transform = `translate(${dx}px, ${dy}px)`;
        item.style.zIndex = '50';
      }
    });

    const terminarArrastre = (e, aplicar) => {
      if (!arrastrando) return;
      arrastrando = false;
      try { item.releasePointerCapture?.(e?.pointerId); } catch (_) {}
      item.classList.remove('orden-carta-arrastrando');
      item.removeAttribute('data-arrastrando');
      if (item.style) {
        item.style.transform = '';
        item.style.zIndex = '';
      }
      if (aplicar && rects.length > 0) {
        const x = e?.clientX ?? startX;
        const y = e?.clientY ?? startY;
        const minL = Math.min(...rects.map((r) => r.left)) - 100;
        const maxR = Math.max(...rects.map((r) => r.right)) + 100;
        const minT = Math.min(...rects.map((r) => r.top)) - 100;
        const maxB = Math.max(...rects.map((r) => r.bottom)) + 100;
        const fuera = x < minL || x > maxR || y < minT || y > maxB;
        if (!fuera) {
          const destIdx = indiceDestino(rects, x, y);
          if (destIdx !== i) {
            callbacks?.onMover?.(h.id, destIdx);
          }
        }
      }
    };

    item.addEventListener('pointerup', (e) => terminarArrastre(e, true));
    item.addEventListener('pointercancel', (e) => terminarArrastre(e, false));

    itemsHeroe.push(item);
    lista.append(item);
  }

  // Aliados de misión (no arrastrables, atenuados)
  const aliados = Array.isArray(opciones?.aliados)
    ? opciones.aliados
    : (Array.isArray(opciones?.aliadosDeMesa) ? opciones.aliadosDeMesa : []);

  for (const a of aliados) {
    const itemAliado = doc.createElement('div');
    itemAliado.setAttribute('data-orden-aliado', a.id);
    itemAliado.setAttribute('role', 'listitem');
    itemAliado.setAttribute('class', 'orden-carta-item orden-carta-aliado');
    itemAliado.className = 'orden-carta-item orden-carta-aliado';

    const spanEtiqueta = doc.createElement('span');
    spanEtiqueta.setAttribute('class', 'orden-carta-etiqueta-aliado');
    spanEtiqueta.className = 'orden-carta-etiqueta-aliado';
    spanEtiqueta.textContent = t('orden_mesa_aliado_etiqueta', {}, 'Al final, antes de Zargon');
    itemAliado.append(spanEtiqueta);

    const contMinA = doc.createElement('div');
    contMinA.setAttribute('class', 'orden-carta-miniatura-contenedor');
    contMinA.className = 'orden-carta-miniatura-contenedor';

    let nodoCartaA = null;
    if (typeof opciones?.cartaHeroe === 'function') {
      try { nodoCartaA = opciones.cartaHeroe(a); } catch (_) {}
    }
    if (!nodoCartaA && typeof opciones?.avatarHeroe === 'function') {
      try { nodoCartaA = opciones.avatarHeroe(a); } catch (_) {}
    }
    const nomAliadoOrden = a.nombre || nombreCatalogoHeroe(a.ref || a.heroe_base, opciones) || t('aliado_sin_nombre', {}, 'Aliado sin nombre');

    if (nodoCartaA) {
      contMinA.append(nodoCartaA);
    } else {
      const respA = doc.createElement('span');
      respA.setAttribute('class', 'orden-carta-respaldo');
      respA.className = 'orden-carta-respaldo';
      respA.setAttribute('data-miniatura', 'respaldo');
      respA.textContent = nomAliadoOrden ? nomAliadoOrden.slice(0, 2).toUpperCase() : '?';
      contMinA.append(respA);
    }
    itemAliado.append(contMinA);

    const spanNombreA = doc.createElement('span');
    spanNombreA.setAttribute('class', 'orden-carta-nombre');
    spanNombreA.className = 'orden-carta-nombre';
    spanNombreA.textContent = nomAliadoOrden;
    itemAliado.append(spanNombreA);

    lista.append(itemAliado);
  }

  seccion.append(lista);
  const sitios = opciones?.sitiosEscalera == null ? Number.NaN : Number(opciones.sitiosEscalera);
  if (Number.isFinite(sitios) && sitios >= 0 && ordenHeroes.length > sitios) {
    const aviso = doc.createElement('p');
    aviso.className = 'orden-mesa-espera';
    aviso.textContent = `La escalera tiene ${sitios} sitios: empiezan los ${sitios} primeros del orden; el resto espera fuera y entra por la escalera, por orden, cuando haya sitio.`;
    seccion.append(aviso);
  }
  return seccion;
}
