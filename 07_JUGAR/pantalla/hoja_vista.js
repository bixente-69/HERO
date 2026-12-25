/**
 * 07_JUGAR/pantalla/hoja_vista.js
 * Vista de la hoja del héroe activo en la partida: PC, PM, dados, equipo, hechizos y habilidades.
 * Sin DOM global, sin red, sin node:.
 */

import { t, frasesActuales } from './textos.js';

function nombreRef(controlador, item, claveDefecto, textoDefecto) {
  if (item?.nombre) return item.nombre;
  const ref = item?.ref;
  const ent = ref && typeof controlador?.entrada === 'function' ? controlador.entrada(ref) : null;
  if (ent?.nombre) return ent.nombre;
  return t(claveDefecto, {}, textoDefecto);
}

/**
 * Dibuja la zona de estados/efectos activos de un héroe.
 * @param {object} doc - Documento DOM mínimo.
 * @param {object} h - Datos de la hoja del héroe.
 * @returns {object|null} Nodo DOM de estados activos o null si no hay estados.
 */
export function dibujarEstadosActivos(doc, h) {
  let lista = [];
  if (Array.isArray(h?.estados_activos)) {
    lista = h.estados_activos;
  } else if (Array.isArray(h?.estados) && h.estados.length > 0) {
    lista = h.estados.map((st) => {
      const ref = typeof st === 'string' ? st : (st?.ref ? String(st.ref) : '');
      const nombre = ref ? ref.replace(/_/g, ' ') : '';
      return {
        ref,
        nombre,
        modificadores: [],
        duracion: null,
        rompe_con: [],
        restante: null,
      };
    });
  }

  if (lista.length === 0) {
    return null;
  }

  const cont = doc.createElement('div');
  cont.setAttribute('data-zona', 'estados-activos');
  cont.className = 'hoja-estados-activos';

  const divTitulo = doc.createElement('div');
  divTitulo.className = 'hoja-estados-titulo';
  divTitulo.textContent = t('estados_titulo', {}, 'Efectos activos');
  cont.append(divTitulo);

  const interfaz = frasesActuales()?.interfaz;

  for (const st of lista) {
    const ref = st.ref ? String(st.ref) : '';
    let nombre = st.nombre;
    if (!nombre || typeof nombre !== 'string') {
      nombre = ref ? ref.replace(/_/g, ' ') : '';
    }

    const divEstado = doc.createElement('div');
    divEstado.className = 'hoja-estado-activo';
    divEstado.setAttribute('data-estado', ref);

    const bNombre = doc.createElement('b');
    bNombre.className = 'hoja-estado-nombre';
    bNombre.setAttribute('data-parte', 'nombre');
    bNombre.textContent = nombre;
    divEstado.append(bNombre);

    // Modificadores
    const frasesMod = [];
    if (Array.isArray(st.modificadores)) {
      for (const m of st.modificadores) {
        if (!m || typeof m !== 'object') continue;
        if (m.inactivo === true) {
          frasesMod.push(t('estado_mod_inactivo', {}, 'no puede actuar'));
        } else if (m.dominado === true) {
          frasesMod.push(t('estado_mod_dominado', {}, 'lo controla Zargon'));
        } else if (m.ataque_de_cerca) {
          frasesMod.push(t('estado_mod_ataque_de_cerca', {}, '+1 dado con el arma de cerca'));
        } else if (m.guarda_muerte) {
          frasesMod.push(t('estado_mod_guarda_muerte', {}, 'si cae a 0, se queda con 1 punto de Cuerpo'));
        } else if (m.vinculo_protector) {
          frasesMod.push(t('estado_mod_vinculo_protector', {}, 'el siguiente daño se reparte con quien leyó el pergamino'));
        } else if (m.atravesar && typeof m.atravesar === 'object') {
          for (const k of ['paredes', 'monstruos', 'mobiliario']) {
            if (m.atravesar[k] === true) {
              const defAtrav = k === 'paredes' ? 'puede atravesar paredes' : (k === 'monstruos' ? 'puede atravesar monstruos' : 'puede atravesar muebles');
              frasesMod.push(t('estado_mod_atravesar_' + k, {}, defAtrav));
            }
          }
        } else if (m.campo && m.op) {
          const c = String(m.campo);
          const esSingular = typeof m.valor === 'number' && Math.abs(m.valor) === 1 && (m.op === 'suma' || m.op === 'fija');
          let campoTexto = null;
          if (esSingular) {
            const claveUno = 'estado_campo_' + c + '_uno';
            if (interfaz && typeof interfaz[claveUno] === 'string') {
              campoTexto = t(claveUno);
            }
          }
          if (!campoTexto) {
            const claveNormal = 'estado_campo_' + c;
            if (interfaz && typeof interfaz[claveNormal] === 'string') {
              campoTexto = t(claveNormal);
            } else {
              campoTexto = c.replace(/_/g, ' ');
            }
          }

          if (m.op === 'suma' && typeof m.valor === 'number') {
            const signo = m.valor >= 0 ? '+' : '−';
            const n = Math.abs(m.valor);
            frasesMod.push(t('estado_mod_suma', { signo, n, campo: campoTexto }, `${signo}${n} ${campoTexto}`));
          } else if (m.op === 'fija' && typeof m.valor === 'number') {
            frasesMod.push(t('estado_mod_fija', { campo: campoTexto, n: m.valor }, `${campoTexto}: siempre ${m.valor}`));
          } else if (m.op === 'doble') {
            frasesMod.push(t('estado_mod_doble', { campo: campoTexto }, `el doble de ${campoTexto}`));
          }
        }
      }
    }

    if (frasesMod.length > 0) {
      const spanEfecto = doc.createElement('span');
      spanEfecto.className = 'hoja-estado-efecto';
      spanEfecto.setAttribute('data-parte', 'efecto');
      spanEfecto.textContent = frasesMod.join(', ');
      divEstado.append(spanEfecto);
    }

    // Duración / rotura
    const frasesDura = [];
    if (Array.isArray(st.rompe_con)) {
      for (const motivo of st.rompe_con) {
        const fraseMotivo = t('estado_rompe_' + motivo, {}, '');
        if (fraseMotivo) {
          frasesDura.push(fraseMotivo);
        }
      }
    }
    if (frasesDura.length === 0) {
      if (typeof st.duracion === 'string') {
        const fraseDur = t('estado_dur_' + st.duracion, {}, '');
        if (fraseDur) {
          frasesDura.push(fraseDur);
        }
      } else if (st.duracion && typeof st.duracion === 'object' && Number.isInteger(st.duracion.turnos)) {
        const n = Number.isInteger(st.restante) ? st.restante : st.duracion.turnos;
        const fraseDur = n === 1 ? t('estado_dur_turnos_uno', {}, 'dura 1 turno') : t('estado_dur_turnos', { n }, `dura ${n} turnos`);
        if (fraseDur) {
          frasesDura.push(fraseDur);
        }
      }
    }

    if (frasesDura.length > 0) {
      const spanDura = doc.createElement('span');
      spanDura.className = 'hoja-estado-dura';
      spanDura.setAttribute('data-parte', 'dura');
      spanDura.textContent = frasesDura.join(' · ');
      divEstado.append(spanDura);
    }

    cont.append(divEstado);
  }

  return cont;
}

/**
 * Dibuja la zona de la hoja del héroe activo.
 * @param {object} doc - Documento DOM mínimo.
 * @param {object} params - Configuración y datos.
 * @returns {object} Nodo data-zona="hoja"
 */
export function dibujarZonaHoja(doc, {
  heroeId,
  controlador,
  sit,
  desplegablesAbiertos = new Set(),
  opciones = {},
  cartaAbierta = false,
  onToggleCarta,
  onSeleccionarHeroe,
  onToggleDesplegable,
  onIrPersonajes,
}) {
  const contHoja = doc.createElement('div');
  contHoja.setAttribute('data-zona', 'hoja');

  // 1. Fila de héroes
  const filaHeroes = doc.createElement('div');
  filaHeroes.setAttribute('data-lista', 'heroes');
  filaHeroes.className = 'hoja-heroes-fila';

  const aliadosMesa = typeof controlador?.aliadosDeMesa === 'function' ? controlador.aliadosDeMesa() : [];
  const heroes = typeof controlador?.heroes === 'function' ? controlador.heroes() : [];
  for (const hFig of heroes) {
    const btnHero = doc.createElement('button');
    btnHero.setAttribute('data-heroe', String(hFig.id));
    if (hFig.id === heroeId) {
      btnHero.setAttribute('aria-current', 'true');
    }
    const pcActual = hFig.pc ?? 0;
    const refHero = hFig.ref || (typeof controlador?.figura === 'function' ? controlador.figura(hFig.id)?.ref : null);
    const entHero = refHero && typeof controlador?.entrada === 'function' ? controlador.entrada(refHero) : null;
    const esAliadoFig = hFig.bando === 'aliado' || aliadosMesa.some((a) => a.id === hFig.id);
    const defectoHero = esAliadoFig
      ? t('aliado_sin_nombre', {}, 'Aliado sin nombre')
      : t('heroe_sin_nombre', {}, 'Héroe sin nombre');
    btnHero.textContent = `${hFig.nombre || entHero?.nombre || defectoHero} (${pcActual} PC)`;
    if (hFig.fuera) {
      btnHero.setAttribute('data-fuera', hFig.fuera);
      btnHero.className = 'heroe-fuera';
      const etiqueta = hFig.fuera === 'espera'
        ? 'Esperando para entrar'
        : `Salió de la partida · ${hFig.cobra ? 'cobra' : 'sin recompensa'}`;
      btnHero.textContent += ` · ${etiqueta}`;
    }
    btnHero.addEventListener('click', () => {
      if (typeof onSeleccionarHeroe === 'function') {
        onSeleccionarHeroe(hFig.id);
      }
    });
    filaHeroes.append(btnHero);
  }
  contHoja.append(filaHeroes);

  if (!heroeId) {
    return contHoja;
  }

  const esAliado = aliadosMesa.some((a) => a.id === heroeId);

  const fig = typeof controlador?.figura === 'function' ? controlador.figura(heroeId) : null;
  const ent = fig?.ref && typeof controlador?.entrada === 'function' ? controlador.entrada(fig.ref) : null;

  let h = typeof controlador?.hoja === 'function' ? controlador.hoja(heroeId) : null;
  if (!h && esAliado && fig) {
    h = {
      id: fig.id,
      nombre: fig.nombre || ent?.nombre || t('aliado_sin_nombre', {}, 'Aliado sin nombre'),
      pc: fig.pc ?? 0,
      pc_max: fig.pc_max ?? fig.pc ?? 0,
      pm: null,
      pm_max: null,
      dados: {
        ataque: fig.ataque_dados ?? ent?.stats?.ataque ?? 0,
        defensa: fig.defensa_dados ?? ent?.stats?.defensa ?? 0,
        movimiento: fig.movimiento_dados ?? ent?.stats?.movimiento ?? 2,
      },
      equipo: [],
      hechizos: [],
      habilidades: [],
      estados_activos: [],
    };
  }

  if (!h) {
    return contHoja;
  }

  if (esAliado) {
    h.pm = null;
    h.pm_max = null;
    h.hechizos = [];
    if (!h.dados) h.dados = {};
    if (!h.dados.movimiento) {
      h.dados.movimiento = fig?.movimiento_dados ?? ent?.stats?.movimiento ?? 2;
    }
  }

  const nombreHoja = h.nombre || ent?.nombre || (
    esAliado
      ? t('aliado_sin_nombre', {}, 'Aliado sin nombre')
      : t('heroe_sin_nombre', {}, 'Héroe sin nombre')
  );

  // Carta del héroe o aliado (A8c: compacta siempre visible + grande si cartaAbierta)
  if (typeof opciones?.dibujarCartaCompacta === 'function' && typeof opciones?.dibujarCarta === 'function') {
    const estadoCarta = cartaAbierta ? 'abierta' : 'cerrada';
    contHoja.setAttribute('data-estado-carta', estadoCarta);

    const equipados = Array.isArray(h.equipo)
      ? h.equipo.filter((item) => item?.equipado).map((item) => nombreRef(controlador, item, 'objeto_sin_nombre', 'Objeto')).filter(Boolean)
      : [];

    const datosCarta = {
      id: h.id,
      nombre: nombreHoja,
      titulo: ent?.titulo,
      clase: esAliado ? '' : h.clase,
      heroe_base: fig?.ref,
      estado: 'activo',
      imagenes: ent?.imagenes,
      miniatura: ent?.miniatura,
      miniatura_estado: ent?.miniatura_estado,
      habilidad: ent?.habilidad,
      pc: h.pc,
      pc_max: h.pc_max,
      pm: esAliado ? null : h.pm,
      pm_max: esAliado ? null : h.pm_max,
      ataque: h.dados?.ataque ?? 0,
      ...(h.dados?.ataque_texto ? { ataque_texto: h.dados.ataque_texto } : {}),
      defensa: h.dados?.defensa ?? 0,
      movimiento: esAliado ? (h.dados?.movimiento || fig?.movimiento_dados || 2) : (h.dados?.movimiento ?? 0),
      oro: esAliado ? null : h.oro,
      equipados: esAliado ? [] : equipados,
      desglose: esAliado ? null : (h.desglose ?? null),
    };

    const cartaCompacta = opciones.dibujarCartaCompacta(doc, datosCarta, {
      urlImagen: opciones.urlMiniatura,
      onAbrir: onToggleCarta,
      abierta: Boolean(cartaAbierta),
    });

    if (esAliado && cartaCompacta) {
      function quitarElementoPm(nodo) {
        if (!nodo) return;
        const hijos = Array.from(nodo.children ?? []); // en el DOM real `children` es una HTMLCollection, no un array
        for (const hijo of hijos) {
          const clase = hijo.className || '';
          if (hijo.classList?.contains?.('carta-compacta-pm') || (typeof clase === 'string' && clase.includes('carta-compacta-pm'))) {
            if (typeof hijo.remove === 'function') {
              hijo.remove();
            } else if (nodo.removeChild) {
              try { nodo.removeChild(hijo); } catch (_) {}
            } else if (Array.isArray(nodo.children)) {
              const idx = nodo.children.indexOf(hijo);
              if (idx !== -1) nodo.children.splice(idx, 1);
            }
          } else {
            quitarElementoPm(hijo);
          }
        }
      }
      quitarElementoPm(cartaCompacta);
    }

    contHoja.append(cartaCompacta);

    if (cartaAbierta) {
      const cartaGrande = opciones.dibujarCarta(doc, datosCarta, {
        urlImagen: opciones.urlMiniatura,
      });
      contHoja.append(cartaGrande);
    }

    const zonaEstados = dibujarEstadosActivos(doc, h);
    if (zonaEstados) {
      contHoja.append(zonaEstados);
    }

    if (!esAliado && (typeof opciones?.navegar === 'function' || typeof onIrPersonajes === 'function')) {
      const btnNavegar = doc.createElement('button');
      btnNavegar.setAttribute('data-accion', 'ir-a-personajes');
      btnNavegar.textContent = t('ir_a_personajes', {}, 'Abrir mi hoja completa');
      btnNavegar.addEventListener('click', () => {
        if (typeof onIrPersonajes === 'function') {
          onIrPersonajes();
        } else if (typeof opciones?.navegar === 'function') {
          opciones.navegar('personajes');
        }
      });
      contHoja.append(btnNavegar);
    }

    return contHoja;
  }

  // 2. Cabecera del personaje
  const cabecera = doc.createElement('div');
  cabecera.className = 'hoja-cabecera';

  const h3Nombre = doc.createElement('h3');
  h3Nombre.className = 'hoja-nombre';
  h3Nombre.textContent = nombreHoja;
  cabecera.append(h3Nombre);

  if (h.clase) {
    const spanClase = doc.createElement('span');
    spanClase.className = 'hoja-clase';
    spanClase.textContent = h.clase;
    cabecera.append(spanClase);
  }
  contHoja.append(cabecera);

  // 3. Contadores PC y PM con barras
  const contStats = doc.createElement('div');
  contStats.className = 'hoja-stats';

  // PC
  const contPc = doc.createElement('div');
  contPc.className = 'stat-barra stat-pc';

  const lblPc = doc.createElement('span');
  lblPc.className = 'stat-etiqueta';
  lblPc.textContent = `${t('hoja_pc')}: `;
  contPc.append(lblPc);

  const spanPc = doc.createElement('span');
  spanPc.setAttribute('data-valor', 'pc');
  spanPc.className = 'stat-numero';
  spanPc.textContent = String(h.pc ?? 0);
  contPc.append(spanPc);

  const sepPc = doc.createElement('span');
  sepPc.textContent = ' / ';
  contPc.append(sepPc);

  const spanPcMax = doc.createElement('span');
  spanPcMax.setAttribute('data-valor', 'pc_max');
  spanPcMax.className = 'stat-numero';
  spanPcMax.textContent = String(h.pc_max ?? h.pc ?? 0);
  contPc.append(spanPcMax);

  const trackPc = doc.createElement('div');
  trackPc.className = 'barra-progreso';
  const fillPc = doc.createElement('div');
  fillPc.className = 'barra-fill pc-fill';
  const pcMax = h.pc_max ?? h.pc ?? 0;
  const pctPc = pcMax > 0 ? Math.max(0, Math.min(100, Math.round(((h.pc ?? 0) / pcMax) * 100))) : 0;
  fillPc.setAttribute('style', `width: ${pctPc}%;`);
  trackPc.append(fillPc);
  contPc.append(trackPc);

  contStats.append(contPc);

  // PM (solo héroes, no aliados)
  if (!esAliado) {
    const contPm = doc.createElement('div');
    contPm.className = 'stat-barra stat-pm';

    const lblPm = doc.createElement('span');
    lblPm.className = 'stat-etiqueta';
    lblPm.textContent = `${t('hoja_pm')}: `;
    contPm.append(lblPm);

    const spanPm = doc.createElement('span');
    spanPm.setAttribute('data-valor', 'pm');
    spanPm.className = 'stat-numero';
    spanPm.textContent = String(h.pm ?? 0);
    contPm.append(spanPm);

    const sepPm = doc.createElement('span');
    sepPm.textContent = ' / ';
    contPm.append(sepPm);

    const spanPmMax = doc.createElement('span');
    spanPmMax.setAttribute('data-valor', 'pm_max');
    spanPmMax.className = 'stat-numero';
    spanPmMax.textContent = String(h.pm_max ?? h.pm ?? 0);
    contPm.append(spanPmMax);

    const trackPm = doc.createElement('div');
    trackPm.className = 'barra-progreso';
    const fillPm = doc.createElement('div');
    fillPm.className = 'barra-fill pm-fill';
    const pmMax = h.pm_max ?? h.pm ?? 0;
    const pctPm = pmMax > 0 ? Math.max(0, Math.min(100, Math.round(((h.pm ?? 0) / pmMax) * 100))) : 0;
    fillPm.setAttribute('style', `width: ${pctPm}%;`);
    trackPm.append(fillPm);
    contPm.append(trackPm);

    contStats.append(contPm);
  }
  contHoja.append(contStats);

  // 4. Dados
  const contDados = doc.createElement('div');
  contDados.className = 'hoja-dados';

  const spanAtq = doc.createElement('span');
  spanAtq.textContent = `${t('hoja_ataque')}: ${h.dados?.ataque ?? 0}`;
  contDados.append(spanAtq);

  const spanDef = doc.createElement('span');
  spanDef.textContent = `${t('hoja_defensa')}: ${h.dados?.defensa ?? 0}`;
  contDados.append(spanDef);

  const spanMov = doc.createElement('span');
  spanMov.textContent = `${t('hoja_movimiento')}: ${h.dados?.movimiento ?? 0}`;
  contDados.append(spanMov);

  contHoja.append(contDados);

  // 5. Oro
  const contOtros = doc.createElement('div');
  contOtros.className = 'hoja-otros';

  const spanOro = doc.createElement('span');
  spanOro.className = 'hoja-oro';
  spanOro.textContent = `${t('hoja_oro')}: ${h.oro ?? 0}`;
  contOtros.append(spanOro);
  contHoja.append(contOtros);

  const zonaEstados = dibujarEstadosActivos(doc, h);
  if (zonaEstados) {
    contHoja.append(zonaEstados);
  }

  // 6. Desplegables de equipo, hechizos y habilidades
  const contListas = doc.createElement('div');
  contListas.className = 'hoja-listas';

  // Equipo
  const detEquipo = doc.createElement('details');
  detEquipo.className = 'hoja-desplegable';
  if (desplegablesAbiertos.has('equipo')) {
    detEquipo.setAttribute('open', '');
  }
  const sumEquipo = doc.createElement('summary');
  sumEquipo.textContent = t('hoja_equipo');
  sumEquipo.addEventListener('click', () => {
    if (typeof onToggleDesplegable === 'function') {
      onToggleDesplegable('equipo');
    }
  });
  detEquipo.append(sumEquipo);

  const ulEquipo = doc.createElement('ul');
  ulEquipo.setAttribute('data-lista', 'equipo');
  ulEquipo.className = 'lista-items';
  for (const item of h.equipo ?? []) {
    const li = doc.createElement('li');
    li.setAttribute('data-equipo', String(item.ref));
    const nom = nombreRef(controlador, item, 'objeto_sin_nombre', 'Objeto');
    const eqTag = item.equipado ? ' [equipado]' : '';
    const cantTag = item.cantidad > 1 ? ` ×${item.cantidad}` : '';
    li.textContent = `${nom}${eqTag}${cantTag}`;
    ulEquipo.append(li);
  }
  detEquipo.append(ulEquipo);
  contListas.append(detEquipo);

  // Hechizos (solo héroes con hechizos)
  if (!esAliado && Array.isArray(h.hechizos) && h.hechizos.length > 0) {
    const detHechizos = doc.createElement('details');
    detHechizos.className = 'hoja-desplegable';
    if (desplegablesAbiertos.has('hechizos')) {
      detHechizos.setAttribute('open', '');
    }
    const sumHechizos = doc.createElement('summary');
    sumHechizos.textContent = t('hoja_hechizos');
    sumHechizos.addEventListener('click', () => {
      if (typeof onToggleDesplegable === 'function') {
        onToggleDesplegable('hechizos');
      }
    });
    detHechizos.append(sumHechizos);

    const ulHechizos = doc.createElement('ul');
    ulHechizos.setAttribute('data-lista', 'hechizos');
    ulHechizos.className = 'lista-items';
    for (const hechizo of h.hechizos ?? []) {
      const li = doc.createElement('li');
      li.setAttribute('data-hechizo', String(hechizo.ref));
      const nom = nombreRef(controlador, hechizo, 'hechizo_sin_nombre', 'Hechizo');
      const grpTag = hechizo.grupo ? ` (${hechizo.grupo})` : '';
      const usTag = hechizo.usado ? ' [usado]' : '';
      li.textContent = `${nom}${grpTag}${usTag}`;
      ulHechizos.append(li);
    }
    detHechizos.append(ulHechizos);
    contListas.append(detHechizos);
  }

  // Habilidades
  const detHab = doc.createElement('details');
  detHab.className = 'hoja-desplegable';
  if (desplegablesAbiertos.has('habilidades')) {
    detHab.setAttribute('open', '');
  }
  const sumHab = doc.createElement('summary');
  sumHab.textContent = t('hoja_habilidades');
  sumHab.addEventListener('click', () => {
    if (typeof onToggleDesplegable === 'function') {
      onToggleDesplegable('habilidades');
    }
  });
  detHab.append(sumHab);

  const ulHab = doc.createElement('ul');
  ulHab.setAttribute('data-lista', 'habilidades');
  ulHab.className = 'lista-items';
  for (const hab of h.habilidades ?? []) {
    const li = doc.createElement('li');
    li.setAttribute('data-habilidad', String(hab.ref));
    li.textContent = nombreRef(controlador, hab, 'habilidad_sin_nombre', 'Habilidad');
    ulHab.append(li);
  }
  detHab.append(ulHab);
  contListas.append(detHab);

  contHoja.append(contListas);

  // 7. Botón «Ir a Personajes» si existe navegar (solo héroes, no aliados)
  if (!esAliado && typeof opciones?.navegar === 'function') {
    const btnNavegar = doc.createElement('button');
    btnNavegar.setAttribute('data-accion', 'ir-a-personajes');
    btnNavegar.textContent = t('ir_a_personajes', {}, 'Abrir mi hoja completa');
    btnNavegar.addEventListener('click', () => {
      if (typeof onIrPersonajes === 'function') {
        onIrPersonajes();
      } else {
        opciones.navegar('personajes');
      }
    });
    contHoja.append(btnNavegar);
  }

  return contHoja;
}
