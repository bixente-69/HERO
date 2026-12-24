// 06_PERSONAJES · secciones_vista.js
// Vistas puras para las secciones de la hoja de personaje.
// Subconjunto de DOM de PANTALLA.md: createElement, createTextNode, append,
// replaceChildren, textContent, setAttribute/getAttribute/removeAttribute,
// className, classList, hidden, dataset, addEventListener, type, click.

import { textoMotivo, textoEvento } from './textos.js';

export function dibujarCabeceraPersonaje(doc, datos = {}, manejadores = {}) {
  const cab = doc.createElement('header');
  cab.className = 'cabecera-personaje';

  const filaNombre = doc.createElement('div');
  filaNombre.className = 'cabecera-fila-nombre';

  const elNombre = doc.createElement('h2');
  elNombre.setAttribute('data-valor', 'nombre');
  elNombre.textContent = datos.nombre || '';
  filaNombre.append(elNombre);

  const btnRenombrar = doc.createElement('button');
  btnRenombrar.type = 'button';
  btnRenombrar.setAttribute('type', 'button');
  btnRenombrar.setAttribute('data-accion', 'renombrar');
  btnRenombrar.setAttribute('aria-label', 'Renombrar');
  btnRenombrar.setAttribute('title', 'Renombrar');

  const icoRenom = doc.createElement('span');
  icoRenom.className = 'icono-renombrar';
  icoRenom.setAttribute('aria-hidden', 'true');
  icoRenom.textContent = '✎';

  const txtRenom = doc.createElement('span');
  txtRenom.className = 'texto-renombrar';
  txtRenom.textContent = 'Renombrar';

  btnRenombrar.append(icoRenom, txtRenom);
  btnRenombrar.addEventListener('click', () => {
    if (typeof manejadores.onToggleRenombrar === 'function') {
      manejadores.onToggleRenombrar();
    }
  });
  filaNombre.append(btnRenombrar);
  cab.append(filaNombre);

  const filaMeta = doc.createElement('div');
  filaMeta.className = 'cabecera-fila-meta';

  if (datos.clase) {
    const elClase = doc.createElement('span');
    elClase.className = 'clase-personaje';
    elClase.textContent = datos.clase;
    filaMeta.append(elClase);
  }

  if (datos.jugador) {
    const elJugador = doc.createElement('span');
    elJugador.className = 'jugador-personaje';
    elJugador.textContent = `Jugador: ${datos.jugador}`;
    filaMeta.append(elJugador);
  }

  const elEstado = doc.createElement('span');
  elEstado.setAttribute('data-valor', 'estado');
  const est = datos.estado || 'activo';
  elEstado.textContent = est.charAt(0).toUpperCase() + est.slice(1);
  filaMeta.append(elEstado);

  cab.append(filaMeta);

  if (datos.renombrando) {
    const divRenom = doc.createElement('div');
    divRenom.className = 'renombrar-panel';

    const inRenom = doc.createElement('input');
    inRenom.type = 'text';
    inRenom.setAttribute('type', 'text');
    inRenom.setAttribute('data-campo', 'nuevo-nombre');
    inRenom.value = datos.nuevoNombre !== undefined ? datos.nuevoNombre : (datos.nombre || '');
    inRenom.addEventListener('input', () => {
      if (typeof manejadores.onInputNuevoNombre === 'function') {
        manejadores.onInputNuevoNombre(inRenom.value);
      }
    });
    divRenom.append(inRenom);

    const btnGuardarNom = doc.createElement('button');
    btnGuardarNom.type = 'button';
    btnGuardarNom.setAttribute('type', 'button');
    btnGuardarNom.setAttribute('data-accion', 'guardar-nombre');
    btnGuardarNom.textContent = 'Guardar';
    btnGuardarNom.addEventListener('click', () => {
      const nom = (inRenom.value !== undefined ? String(inRenom.value) : (datos.nuevoNombre || '')).trim();
      if (nom && typeof manejadores.onGuardarNombre === 'function') {
        manejadores.onGuardarNombre(nom);
      }
    });
    divRenom.append(btnGuardarNom);
    cab.append(divRenom);
  }

  return cab;
}

export function dibujarFranjaMuerto(doc) {
  const franja = doc.createElement('div');
  franja.setAttribute('data-zona', 'muerto');
  franja.textContent = 'Este personaje ha muerto: ya no puede seguir en la campaña.';
  return franja;
}

export function dibujarContadores(doc, datos = {}, manejadores = {}) {
  const contenedor = doc.createElement('div');
  contenedor.className = 'seccion-contadores';

  // Selector de cantidad común
  const zonaCantidad = doc.createElement('div');
  zonaCantidad.setAttribute('data-zona', 'cantidad');
  const lblCant = doc.createElement('span');
  lblCant.className = 'cantidad-label';
  lblCant.textContent = 'Cantidad';
  zonaCantidad.append(lblCant);

  const cantActual = datos.cantidadElegida || 1;
  for (let i = 1; i <= 6; i++) {
    const btnCant = doc.createElement('button');
    btnCant.type = 'button';
    btnCant.setAttribute('type', 'button');
    btnCant.setAttribute('data-cantidad', String(i));
    btnCant.textContent = String(i);
    btnCant.setAttribute('aria-pressed', cantActual === i ? 'true' : 'false');
    btnCant.addEventListener('click', () => {
      if (typeof manejadores.onElegirCantidad === 'function') {
        manejadores.onElegirCantidad(i);
      }
    });
    zonaCantidad.append(btnCant);
  }
  contenedor.append(zonaCantidad);

  const pcVal = datos.pc ?? 0;
  const pcMax = datos.pc_max ?? 0;
  const pmVal = datos.pm ?? 0;
  const pmMax = datos.pm_max ?? 0;
  const esMuerto = Boolean(datos.esMuerto);

  // Contador PC
  const contPc = doc.createElement('div');
  contPc.setAttribute('data-contador', 'pc');
  contPc.className = 'contador-tarjeta';

  // Fila 1: etiqueta a la izquierda y botones - + a la derecha
  const fila1Pc = doc.createElement('div');
  fila1Pc.className = 'contador-fila-cabecera';

  const titlePc = doc.createElement('span');
  titlePc.className = 'contador-label';
  titlePc.textContent = 'Puntos corporales';
  fila1Pc.append(titlePc);

  const botonesPc = doc.createElement('div');
  botonesPc.className = 'contador-botones';

  const btnRestarPc = doc.createElement('button');
  btnRestarPc.type = 'button';
  btnRestarPc.setAttribute('type', 'button');
  btnRestarPc.setAttribute('data-accion', 'restar');
  btnRestarPc.setAttribute('data-campo', 'pc');
  btnRestarPc.setAttribute('aria-label', 'Restar puntos corporales');
  btnRestarPc.textContent = '-';
  if (esMuerto) btnRestarPc.disabled = true;
  btnRestarPc.addEventListener('click', () => {
    if (typeof manejadores.onAjustar === 'function') {
      manejadores.onAjustar('pc', -cantActual, 'daño');
    }
  });
  botonesPc.append(btnRestarPc);

  const btnSumarPc = doc.createElement('button');
  btnSumarPc.type = 'button';
  btnSumarPc.setAttribute('type', 'button');
  btnSumarPc.setAttribute('data-accion', 'sumar');
  btnSumarPc.setAttribute('data-campo', 'pc');
  btnSumarPc.setAttribute('aria-label', 'Sumar puntos corporales');
  btnSumarPc.textContent = '+';
  if (esMuerto) btnSumarPc.disabled = true;
  btnSumarPc.addEventListener('click', () => {
    if (typeof manejadores.onAjustar === 'function') {
      manejadores.onAjustar('pc', cantActual, 'curación');
    }
  });
  botonesPc.append(btnSumarPc);
  fila1Pc.append(botonesPc);
  contPc.append(fila1Pc);

  // Fila 2: número (≈ 2rem) con «/ máx» y la barra fina al lado
  const fila2Pc = doc.createElement('div');
  fila2Pc.className = 'contador-fila-valores';

  const numBoxPc = doc.createElement('div');
  numBoxPc.className = 'contador-cifras';

  const valPc = doc.createElement('span');
  valPc.setAttribute('data-valor', 'pc');
  valPc.className = 'numero-enorme';
  valPc.textContent = String(pcVal);
  numBoxPc.append(valPc);

  const sepPc = doc.createElement('span');
  sepPc.textContent = ' / ';
  numBoxPc.append(sepPc);

  const valPcMax = doc.createElement('span');
  valPcMax.setAttribute('data-valor', 'pc_max');
  valPcMax.textContent = String(pcMax);
  numBoxPc.append(valPcMax);
  fila2Pc.append(numBoxPc);

  const barraPc = doc.createElement('div');
  barraPc.className = 'barra-progreso';
  const fillPc = doc.createElement('div');
  fillPc.className = 'barra-fill pc-fill';
  const pctPc = pcMax > 0 ? Math.max(0, Math.min(100, Math.round((pcVal / pcMax) * 100))) : 0;
  fillPc.setAttribute('style', `width: ${pctPc}%`);
  barraPc.append(fillPc);
  fila2Pc.append(barraPc);

  contPc.append(fila2Pc);
  contenedor.append(contPc);

  // Contador PM
  const contPm = doc.createElement('div');
  contPm.setAttribute('data-contador', 'pm');
  contPm.className = 'contador-tarjeta';

  // Fila 1: etiqueta a la izquierda y botones - + a la derecha
  const fila1Pm = doc.createElement('div');
  fila1Pm.className = 'contador-fila-cabecera';

  const titlePm = doc.createElement('span');
  titlePm.className = 'contador-label';
  titlePm.textContent = 'Puntos mentales';
  fila1Pm.append(titlePm);

  const botonesPm = doc.createElement('div');
  botonesPm.className = 'contador-botones';

  const btnRestarPm = doc.createElement('button');
  btnRestarPm.type = 'button';
  btnRestarPm.setAttribute('type', 'button');
  btnRestarPm.setAttribute('data-accion', 'restar');
  btnRestarPm.setAttribute('data-campo', 'pm');
  btnRestarPm.setAttribute('aria-label', 'Restar puntos mentales');
  btnRestarPm.textContent = '-';
  if (esMuerto) btnRestarPm.disabled = true;
  btnRestarPm.addEventListener('click', () => {
    if (typeof manejadores.onAjustar === 'function') {
      manejadores.onAjustar('pm', -cantActual, 'daño');
    }
  });
  botonesPm.append(btnRestarPm);

  const btnSumarPm = doc.createElement('button');
  btnSumarPm.type = 'button';
  btnSumarPm.setAttribute('type', 'button');
  btnSumarPm.setAttribute('data-accion', 'sumar');
  btnSumarPm.setAttribute('data-campo', 'pm');
  btnSumarPm.setAttribute('aria-label', 'Sumar puntos mentales');
  btnSumarPm.textContent = '+';
  if (esMuerto) btnSumarPm.disabled = true;
  btnSumarPm.addEventListener('click', () => {
    if (typeof manejadores.onAjustar === 'function') {
      manejadores.onAjustar('pm', cantActual, 'curación');
    }
  });
  botonesPm.append(btnSumarPm);
  fila1Pm.append(botonesPm);
  contPm.append(fila1Pm);

  // Fila 2: número (≈ 2rem) con «/ máx» y la barra fina al lado
  const fila2Pm = doc.createElement('div');
  fila2Pm.className = 'contador-fila-valores';

  const numBoxPm = doc.createElement('div');
  numBoxPm.className = 'contador-cifras';

  const valPm = doc.createElement('span');
  valPm.setAttribute('data-valor', 'pm');
  valPm.className = 'numero-enorme';
  valPm.textContent = String(pmVal);
  numBoxPm.append(valPm);

  const sepPm = doc.createElement('span');
  sepPm.textContent = ' / ';
  numBoxPm.append(sepPm);

  const valPmMax = doc.createElement('span');
  valPmMax.setAttribute('data-valor', 'pm_max');
  valPmMax.textContent = String(pmMax);
  numBoxPm.append(valPmMax);
  fila2Pm.append(numBoxPm);

  const barraPm = doc.createElement('div');
  barraPm.className = 'barra-progreso';
  const fillPm = doc.createElement('div');
  fillPm.className = 'barra-fill pm-fill';
  const pctPm = pmMax > 0 ? Math.max(0, Math.min(100, Math.round((pmVal / pmMax) * 100))) : 0;
  fillPm.setAttribute('style', `width: ${pctPm}%`);
  barraPm.append(fillPm);
  fila2Pm.append(barraPm);

  contPm.append(fila2Pm);
  contenedor.append(contPm);

  return contenedor;
}

export function dibujarDados(doc, datos = {}, manejadores = {}) {
  const zonaDados = doc.createElement('div');
  zonaDados.className = 'zona-dados';

  const filaDados = doc.createElement('div');
  filaDados.className = 'dados-fila-resumen';

  const atqVal = datos.ataque ?? 0;
  const defVal = datos.defensa ?? 0;
  const movVal = datos.movimiento ?? 0;

  const dAtaque = doc.createElement('div');
  dAtaque.setAttribute('data-dado', 'ataque_dados');
  const lblAtq = doc.createElement('span');
  lblAtq.textContent = 'Ataque: ';
  dAtaque.append(lblAtq);
  const valAtq = doc.createElement('span');
  valAtq.setAttribute('data-valor', 'ataque_dados');
  valAtq.textContent = datos.ataque_texto ?? String(atqVal);
  dAtaque.append(valAtq);
  filaDados.append(dAtaque);

  const dDefensa = doc.createElement('div');
  dDefensa.setAttribute('data-dado', 'defensa_dados');
  const lblDef = doc.createElement('span');
  lblDef.textContent = 'Defensa: ';
  dDefensa.append(lblDef);
  const valDef = doc.createElement('span');
  valDef.setAttribute('data-valor', 'defensa_dados');
  valDef.textContent = String(defVal);
  dDefensa.append(valDef);
  filaDados.append(dDefensa);

  const dMov = doc.createElement('div');
  dMov.setAttribute('data-dado', 'movimiento_dados');
  const lblMov = doc.createElement('span');
  lblMov.textContent = 'Movimiento: ';
  dMov.append(lblMov);
  const valMov = doc.createElement('span');
  valMov.setAttribute('data-valor', 'movimiento_dados');
  valMov.textContent = String(movVal);
  dMov.append(valMov);
  filaDados.append(dMov);

  const btnDesglose = doc.createElement('button');
  btnDesglose.type = 'button';
  btnDesglose.setAttribute('type', 'button');
  btnDesglose.setAttribute('data-accion', 'ver-desglose');
  btnDesglose.textContent = datos.desgloseAbierto ? 'Ocultar desglose' : 'Ver desglose';
  btnDesglose.addEventListener('click', () => {
    if (typeof manejadores.onToggleDesglose === 'function') {
      manejadores.onToggleDesglose();
    }
  });
  filaDados.append(btnDesglose);
  zonaDados.append(filaDados);

  if (datos.desgloseAbierto) {
    const zonaDesglose = doc.createElement('div');
    zonaDesglose.setAttribute('data-zona', 'desglose');
    const desgloseData = datos.desglose || {};
    for (const [clave, item] of Object.entries(desgloseData)) {
      if (!item) continue;
      const divClave = doc.createElement('div');
      divClave.className = 'desglose-item';
      const titleKey = doc.createElement('strong');
      titleKey.textContent = `${clave}: ${item.total ?? ''}`;
      divClave.append(titleKey);

      if (Array.isArray(item.partes)) {
        const ulPartes = doc.createElement('ul');
        for (const parte of item.partes) {
          const liP = doc.createElement('li');
          const sign = parte.valor >= 0 ? '+' : '';
          liP.textContent = `${parte.texto}: ${sign}${parte.valor}`;
          ulPartes.append(liP);
        }
        divClave.append(ulPartes);
      }
      zonaDesglose.append(divClave);
    }
    zonaDados.append(zonaDesglose);
  }

  return zonaDados;
}

export function dibujarOro(doc, datos = {}, manejadores = {}) {
  const contOro = doc.createElement('div');
  contOro.setAttribute('data-contador', 'oro');

  const lblOro = doc.createElement('span');
  lblOro.textContent = 'Oro: ';
  contOro.append(lblOro);

  const valOro = doc.createElement('span');
  valOro.setAttribute('data-valor', 'oro');
  valOro.textContent = String(datos.oro ?? 0);
  contOro.append(valOro);

  const inOro = doc.createElement('input');
  inOro.type = 'number';
  inOro.setAttribute('type', 'number');
  inOro.min = '1';
  inOro.setAttribute('min', '1');
  inOro.setAttribute('data-campo', 'cantidad-oro');
  inOro.value = datos.cantidadOro || '10';
  inOro.addEventListener('input', () => {
    if (typeof manejadores.onInputOro === 'function') {
      manejadores.onInputOro(inOro.value);
    }
  });
  contOro.append(inOro);

  const esMuerto = Boolean(datos.esMuerto);

  const btnRestarOro = doc.createElement('button');
  btnRestarOro.type = 'button';
  btnRestarOro.setAttribute('type', 'button');
  btnRestarOro.setAttribute('data-accion', 'restar');
  btnRestarOro.setAttribute('data-campo', 'oro');
  btnRestarOro.setAttribute('aria-label', 'Restar oro');
  btnRestarOro.textContent = '-';
  if (esMuerto) btnRestarOro.disabled = true;
  btnRestarOro.addEventListener('click', () => {
    const cant = parseInt(inOro.value, 10) || 10;
    if (typeof manejadores.onAjustarOro === 'function') {
      manejadores.onAjustarOro(-cant, 'gasto');
    }
  });
  contOro.append(btnRestarOro);

  const btnSumarOro = doc.createElement('button');
  btnSumarOro.type = 'button';
  btnSumarOro.setAttribute('type', 'button');
  btnSumarOro.setAttribute('data-accion', 'sumar');
  btnSumarOro.setAttribute('data-campo', 'oro');
  btnSumarOro.setAttribute('aria-label', 'Sumar oro');
  btnSumarOro.textContent = '+';
  if (esMuerto) btnSumarOro.disabled = true;
  btnSumarOro.addEventListener('click', () => {
    const cant = parseInt(inOro.value, 10) || 10;
    if (typeof manejadores.onAjustarOro === 'function') {
      manejadores.onAjustarOro(cant, 'tesoro');
    }
  });
  contOro.append(btnSumarOro);

  return contOro;
}

export function dibujarEquipo(doc, datos = {}, manejadores = {}) {
  const secEquipo = doc.createElement('section');
  secEquipo.className = 'sec-equipo';

  const hEquipo = doc.createElement('h3');
  hEquipo.textContent = datos.conHuecos ? 'Añadir equipo' : 'Equipo';
  secEquipo.append(hEquipo);

  const ulEquipo = doc.createElement('ul');
  ulEquipo.setAttribute('data-lista', 'equipo');

  const equipoList = Array.isArray(datos.equipo) ? datos.equipo : [];
  const catEquipo = datos.catalogo?.equipo || {};
  const esMuerto = Boolean(datos.esMuerto);

  for (const eq of equipoList) {
    const ref = typeof eq === 'string' ? eq : (eq.ref || eq.id);
    const cantEq = typeof eq === 'object' && eq.cantidad ? eq.cantidad : 1;
    const estaEq = typeof eq === 'object' ? Boolean(eq.equipado) : false;

    const liEq = doc.createElement('li');
    liEq.setAttribute('data-equipo', String(ref));

    const catInfo = catEquipo[ref] || {};
    const nombreItem = catInfo.nombre || ref;
    const motivoNo = typeof manejadores.obtenerMotivoNoEquipable === 'function'
      ? manejadores.obtenerMotivoNoEquipable(ref)
      : null;

    const lblEq = doc.createElement('label');
    lblEq.className = 'label-equipar';

    const chk = doc.createElement('input');
    chk.type = 'checkbox';
    chk.setAttribute('type', 'checkbox');
    chk.setAttribute('data-accion', 'equipar');
    chk.checked = estaEq;

    if (esMuerto) {
      chk.disabled = true;
    }

    if (motivoNo !== null && !estaEq) {
      chk.disabled = true;
      liEq.setAttribute('data-estado', 'no_equipable');
    } else if (estaEq) {
      liEq.setAttribute('data-estado', 'equipado');
    } else {
      liEq.setAttribute('data-estado', 'guardado');
    }

    chk.addEventListener('change', () => {
      if (typeof manejadores.onEquipar === 'function') {
        manejadores.onEquipar(ref, chk.checked);
      }
    });
    lblEq.append(chk);

    const txtEq = doc.createElement('span');
    txtEq.className = 'equipo-nombre';
    txtEq.textContent = ` ${nombreItem}${cantEq > 1 ? ' ×' + cantEq : ''}`;
    lblEq.append(txtEq);

    if (catInfo.bonus || catInfo.defensa_dados) {
      const statsSpan = doc.createElement('span');
      statsSpan.className = 'item-stats';
      const statsArr = [];
      if (catInfo.defensa_dados) statsArr.push(`+${catInfo.defensa_dados} dado defensa`);
      if (catInfo.bonus) statsArr.push(`bonus ${catInfo.bonus}`);
      statsSpan.textContent = ` (${statsArr.join(', ')})`;
      lblEq.append(statsSpan);
    }

    if (motivoNo !== null && !estaEq) {
      const motSpan = doc.createElement('span');
      motSpan.className = 'motivo-no-equipable';
      motSpan.textContent = ` — ${textoMotivo(motivoNo)}`;
      lblEq.append(motSpan);
    }

    liEq.append(lblEq);
    ulEquipo.append(liEq);
  }
  // 23/12/2026: con la hoja de huecos, lo que lleva y su mochila se ven allí; esta lista queda para cuando no hay catálogo
  if (!datos.conHuecos) secEquipo.append(ulEquipo);

  // Panel Añadir objeto
  if (!datos.sinCatalogo) {
    const panelAnadir = doc.createElement('div');
    panelAnadir.setAttribute('data-panel', 'anadir');

    const selObjeto = doc.createElement('select');
    selObjeto.setAttribute('data-campo', 'objeto');

    const opcionesEq = Array.isArray(datos.opcionesEquipo) ? datos.opcionesEquipo : [];
    const ctrl = datos.controlador ?? manejadores.controlador;
    const admite = (id) => {
      if (typeof ctrl?.puedeLlevar === 'function') {
        return Boolean(ctrl.puedeLlevar(id));
      }
      if (typeof manejadores.puedeLlevar === 'function') {
        return Boolean(manejadores.puedeLlevar(id));
      }
      if (typeof ctrl?.motivoNoEquipable === 'function') {
        return ctrl.motivoNoEquipable(id) === null;
      }
      if (typeof manejadores.obtenerMotivoNoEquipable === 'function') {
        return manejadores.obtenerMotivoNoEquipable(id) === null;
      }
      if (typeof manejadores.motivoNoEquipable === 'function') {
        return manejadores.motivoNoEquipable(id) === null;
      }
      return true;
    };

    let equipables = [];
    let noEquipables = [];
    if (Array.isArray(datos.equipables) && Array.isArray(datos.noEquipables)) {
      equipables = datos.equipables;
      noEquipables = datos.noEquipables;
    } else {
      for (const opEq of opcionesEq) {
        if (admite(opEq.id)) {
          equipables.push(opEq);
        } else {
          noEquipables.push(opEq);
        }
      }
    }

    const formatearEtiquetaCategoria = (cat) => {
      const str = String(cat || 'otros').replace(/_/g, ' ');
      return str.charAt(0).toUpperCase() + str.slice(1);
    };

    const verTodo = Boolean(datos.verTodoEquipo);
    const disponibles = verTodo ? [...equipables, ...noEquipables] : equipables;
    let objSel = datos.objetoSeleccionado || '';
    if (!disponibles.some((o) => o.id === objSel)) {
      objSel = disponibles[0]?.id || '';
    }

    // Agrupar equipables por categoría
    const gruposMap = new Map();
    for (const item of equipables) {
      const cat = item.categoria || 'otros';
      if (!gruposMap.has(cat)) gruposMap.set(cat, []);
      gruposMap.get(cat).push(item);
    }

    // Ordenar alfabéticamente en español por nombre dentro de cada grupo
    for (const items of gruposMap.values()) {
      items.sort((a, b) => (a.nombre || a.id || '').localeCompare(b.nombre || b.id || '', 'es'));
    }

    // Ordenar los grupos por su etiqueta formateada
    const catKeys = [...gruposMap.keys()].sort((a, b) => {
      return formatearEtiquetaCategoria(a).localeCompare(formatearEtiquetaCategoria(b), 'es');
    });

    for (const cat of catKeys) {
      const items = gruposMap.get(cat);
      if (!items || items.length === 0) continue;
      const optgroup = doc.createElement('optgroup');
      const etiqueta = formatearEtiquetaCategoria(cat);
      optgroup.label = etiqueta;
      optgroup.setAttribute('label', etiqueta);

      for (const item of items) {
        const opt = doc.createElement('option');
        opt.value = item.id;
        opt.setAttribute('value', item.id);
        opt.className = 'opcion-equipable';
        opt.setAttribute('style', 'font-weight: 600;');
        const oroTxt = item.coste_oro ? ` · ${item.coste_oro} oro` : '';
        opt.textContent = `${item.nombre}${oroTxt}`;
        if (item.id === objSel) {
          opt.selected = true;
          opt.setAttribute('selected', 'selected');
        }
        optgroup.append(opt);
      }
      selObjeto.append(optgroup);
    }

    // Grupo de no equipables si verTodoEquipo está activo
    if (verTodo && noEquipables.length > 0) {
      const grpNo = doc.createElement('optgroup');
      grpNo.setAttribute('data-grupo', 'no-puede');
      grpNo.label = 'No puede llevarlo';
      grpNo.setAttribute('label', 'No puede llevarlo');

      const noEqSorted = [...noEquipables].sort((a, b) => (a.nombre || a.id || '').localeCompare(b.nombre || b.id || '', 'es'));
      for (const item of noEqSorted) {
        const opt = doc.createElement('option');
        opt.value = item.id;
        opt.setAttribute('value', item.id);
        opt.className = 'opcion-no-equipable';
        opt.setAttribute('style', 'opacity: 0.6; font-weight: normal;');
        const oroTxt = item.coste_oro ? ` · ${item.coste_oro} oro` : '';
        opt.textContent = `${item.nombre} (su clase no puede)${oroTxt}`;
        if (item.id === objSel) {
          opt.selected = true;
          opt.setAttribute('selected', 'selected');
        }
        grpNo.append(opt);
      }
      selObjeto.append(grpNo);
    }

    selObjeto.value = objSel;

    selObjeto.addEventListener('change', () => {
      const val = selObjeto.value;
      if (typeof manejadores.onChangeObjeto === 'function') {
        manejadores.onChangeObjeto(val);
      }
    });
    panelAnadir.append(selObjeto);

    // Casilla ver-todo-equipo si N > 0
    if (noEquipables.length > 0) {
      const lblVerTodo = doc.createElement('label');
      lblVerTodo.className = 'label-ver-todo-equipo';

      const chkVerTodo = doc.createElement('input');
      chkVerTodo.type = 'checkbox';
      chkVerTodo.setAttribute('type', 'checkbox');
      chkVerTodo.setAttribute('data-campo', 'ver-todo-equipo');
      chkVerTodo.checked = verTodo;
      const notificarCambio = () => {
        if (typeof manejadores.onToggleVerTodoEquipo === 'function') {
          manejadores.onToggleVerTodoEquipo(chkVerTodo.checked);
        }
      };
      chkVerTodo.addEventListener('change', notificarCambio);
      chkVerTodo.addEventListener('click', () => {
        if (chkVerTodo.checked === verTodo) {
          chkVerTodo.checked = !verTodo;
          notificarCambio();
        }
      });
      lblVerTodo.append(chkVerTodo);

      const txtVerTodo = doc.createElement('span');
      txtVerTodo.textContent = ` Ver también lo que no puede llevar (${noEquipables.length})`;
      lblVerTodo.append(txtVerTodo);

      panelAnadir.append(lblVerTodo);
    }

    const btnTeso = doc.createElement('button');
    btnTeso.type = 'button';
    btnTeso.setAttribute('type', 'button');
    btnTeso.setAttribute('data-accion', 'anotar-tesoro');
    btnTeso.textContent = 'Lo he encontrado';
    if (esMuerto) btnTeso.disabled = true;
    btnTeso.addEventListener('click', () => {
      const valObj = selObjeto.value || objSel || disponibles[0]?.id || '';
      if (valObj && typeof manejadores.onAnotarTesoro === 'function') {
        manejadores.onAnotarTesoro(valObj);
      }
    });
    panelAnadir.append(btnTeso);

    const btnComprar = doc.createElement('button');
    btnComprar.type = 'button';
    btnComprar.setAttribute('type', 'button');
    btnComprar.setAttribute('data-accion', 'comprar');
    btnComprar.textContent = 'Comprar';
    if (esMuerto) btnComprar.disabled = true;
    btnComprar.addEventListener('click', () => {
      const valObj = selObjeto.value || objSel || disponibles[0]?.id || '';
      if (valObj && typeof manejadores.onComprar === 'function') {
        manejadores.onComprar(valObj);
      }
    });
    panelAnadir.append(btnComprar);

    secEquipo.append(panelAnadir);
  }

  return secEquipo;
}

export function dibujarHechizos(doc, datos = {}) {
  const hechizos = Array.isArray(datos.hechizos) ? datos.hechizos : [];
  if (hechizos.length === 0) return null;

  const secHech = doc.createElement('section');
  secHech.className = 'sec-hechizos';

  const hHech = doc.createElement('h3');
  hHech.textContent = 'Hechizos';
  secHech.append(hHech);

  const ulHech = doc.createElement('ul');
  ulHech.setAttribute('data-lista', 'hechizos');

  for (const h of hechizos) {
    const ref = typeof h === 'string' ? h : (h.ref || h.id);
    const liH = doc.createElement('li');
    liH.setAttribute('data-hechizo', String(ref));
    const nomH = typeof h === 'object' ? (h.nombre || ref) : ref;
    const grpH = typeof h === 'object' && h.grupo ? ` (${h.grupo})` : '';
    const gastH = typeof h === 'object' && h.usado ? ' — gastado' : '';
    liH.textContent = `${nomH}${grpH}${gastH}`;
    ulHech.append(liH);
  }

  secHech.append(ulHech);
  return secHech;
}

export function dibujarHabilidades(doc, datos = {}) {
  const habilidades = Array.isArray(datos.habilidades) ? datos.habilidades : [];
  if (habilidades.length === 0) return null;

  const secHab = doc.createElement('section');
  secHab.className = 'sec-habilidades';

  const hHab = doc.createElement('h3');
  hHab.textContent = 'Habilidades';
  secHab.append(hHab);

  const ulHab = doc.createElement('ul');
  ulHab.setAttribute('data-lista', 'habilidades');

  for (const habId of habilidades) {
    const liHab = doc.createElement('li');
    const fmtHab = String(habId).replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
    liHab.textContent = fmtHab;
    ulHab.append(liHab);
  }

  secHab.append(ulHab);
  return secHab;
}

export function dibujarMisiones(doc, datos = {}, manejadores = {}) {
  const secMis = doc.createElement('section');
  secMis.className = 'sec-misiones';

  const hMis = doc.createElement('h3');
  hMis.textContent = 'Misiones hechas';
  secMis.append(hMis);

  const ulMis = doc.createElement('ul');
  ulMis.setAttribute('data-lista', 'misiones');
  const misionesList = Array.isArray(datos.misiones) ? datos.misiones : [];

  for (const m of misionesList) {
    const liM = doc.createElement('li');
    if (typeof m === 'object' && m !== null) {
      const txtMision = m.mision || m.nombre || '';
      const txtRes = m.resultado ? ` — ${m.resultado}` : '';
      const txtFecha = m.fecha ? ` (${m.fecha})` : '';
      liM.textContent = `${txtMision}${txtRes}${txtFecha}`;
    } else {
      liM.textContent = String(m);
    }
    ulMis.append(liM);
  }
  secMis.append(ulMis);

  // Formulario misión
  const panelMis = doc.createElement('div');
  panelMis.setAttribute('data-panel', 'mision');

  const inMis = doc.createElement('input');
  inMis.type = 'text';
  inMis.setAttribute('type', 'text');
  inMis.setAttribute('data-campo', 'mision');
  inMis.placeholder = 'Nombre de la misión';
  inMis.value = datos.misionNombre || '';
  inMis.addEventListener('input', () => {
    if (typeof manejadores.onInputMisionNombre === 'function') {
      manejadores.onInputMisionNombre(inMis.value);
    }
  });
  panelMis.append(inMis);

  const selRes = doc.createElement('select');
  selRes.setAttribute('data-campo', 'resultado');
  const resActual = datos.misionResultado || 'victoria';
  for (const rVal of ['victoria', 'derrota', 'abandono']) {
    const optR = doc.createElement('option');
    optR.value = rVal;
    optR.setAttribute('value', rVal);
    optR.textContent = rVal.charAt(0).toUpperCase() + rVal.slice(1);
    if (resActual === rVal) {
      optR.selected = true;
      optR.setAttribute('selected', 'selected');
    }
    selRes.append(optR);
  }
  selRes.value = resActual;
  selRes.addEventListener('change', () => {
    if (typeof manejadores.onChangeMisionResultado === 'function') {
      manejadores.onChangeMisionResultado(selRes.value);
    }
  });
  panelMis.append(selRes);

  const inOroGanado = doc.createElement('input');
  inOroGanado.type = 'number';
  inOroGanado.setAttribute('type', 'number');
  inOroGanado.min = '0';
  inOroGanado.setAttribute('min', '0');
  inOroGanado.setAttribute('data-campo', 'oro_ganado');
  inOroGanado.placeholder = 'Oro ganado (opcional)';
  inOroGanado.value = datos.misionOro || '';
  inOroGanado.addEventListener('input', () => {
    if (typeof manejadores.onInputMisionOro === 'function') {
      manejadores.onInputMisionOro(inOroGanado.value);
    }
  });
  panelMis.append(inOroGanado);

  const notaMis = doc.createElement('p');
  notaMis.className = 'nota-mision';
  notaMis.textContent = 'Anotar la misión no suma el oro: aplica la recompensa aparte';
  panelMis.append(notaMis);

  const esMuerto = Boolean(datos.esMuerto);

  const btnAnotarMis = doc.createElement('button');
  btnAnotarMis.type = 'button';
  btnAnotarMis.setAttribute('type', 'button');
  btnAnotarMis.setAttribute('data-accion', 'anotar-mision');
  btnAnotarMis.textContent = 'Anotar misión';
  if (esMuerto) btnAnotarMis.disabled = true;
  btnAnotarMis.addEventListener('click', () => {
    const misVal = (inMis.value !== undefined ? String(inMis.value) : (datos.misionNombre || '')).trim();
    if (!misVal) return;
    const resVal = selRes.value || resActual || 'victoria';
    const oroRaw = (inOroGanado.value !== undefined ? String(inOroGanado.value) : (datos.misionOro || '')).trim();
    const payload = { mision: misVal, resultado: resVal };
    if (oroRaw !== '') {
      const valO = parseInt(oroRaw, 10);
      if (!isNaN(valO)) payload.oro_ganado = valO;
    }
    if (typeof manejadores.onAnotarMision === 'function') {
      manejadores.onAnotarMision(payload);
    }
  });
  panelMis.append(btnAnotarMis);

  secMis.append(panelMis);
  return secMis;
}

export function dibujarRecompensa(doc, datos = {}, manejadores = {}) {
  const recompensa = datos.recompensa || null;
  const secRec = doc.createElement('section');
  secRec.setAttribute('data-zona', 'recompensa');

  if (!recompensa) {
    secRec.hidden = true;
    return secRec;
  }

  const hRec = doc.createElement('h3');
  hRec.textContent = 'Recompensa sugerida';
  secRec.append(hRec);

  const detailsRec = doc.createElement('p');
  const partesRec = [];
  if (recompensa.oro !== undefined) partesRec.push(`${recompensa.oro} oro`);
  if (recompensa.objetos && recompensa.objetos.length) partesRec.push(`Objetos: ${recompensa.objetos.join(', ')}`);
  if (recompensa.hechizos && recompensa.hechizos.length) partesRec.push(`Hechizos: ${recompensa.hechizos.join(', ')}`);
  detailsRec.textContent = partesRec.join(' · ');
  secRec.append(detailsRec);

  const notaRec = doc.createElement('p');
  notaRec.className = 'nota-recompensa';
  notaRec.textContent = 'La app no aplica nada por sí sola: tú decides';
  secRec.append(notaRec);

  const esMuerto = Boolean(datos.esMuerto);

  const btnAplicarRec = doc.createElement('button');
  btnAplicarRec.type = 'button';
  btnAplicarRec.setAttribute('type', 'button');
  btnAplicarRec.setAttribute('data-accion', 'aplicar-recompensa');
  btnAplicarRec.textContent = 'Aplicar recompensa';
  if (esMuerto) btnAplicarRec.disabled = true;
  btnAplicarRec.addEventListener('click', () => {
    if (typeof manejadores.onAplicarRecompensa === 'function') {
      manejadores.onAplicarRecompensa(recompensa);
    }
  });
  secRec.append(btnAplicarRec);

  const btnDescartarRec = doc.createElement('button');
  btnDescartarRec.type = 'button';
  btnDescartarRec.setAttribute('type', 'button');
  btnDescartarRec.setAttribute('data-accion', 'descartar-recompensa');
  btnDescartarRec.textContent = 'Descartar';
  if (esMuerto) btnDescartarRec.disabled = true;
  btnDescartarRec.addEventListener('click', () => {
    if (typeof manejadores.onDescartarRecompensa === 'function') {
      manejadores.onDescartarRecompensa();
    }
  });
  secRec.append(btnDescartarRec);

  return secRec;
}

export function dibujarHistorial(doc, datos = {}, manejadores = {}) {
  const secHist = doc.createElement('section');
  secHist.className = 'sec-historial';

  const hHist = doc.createElement('h3');
  hHist.textContent = 'Historial';
  secHist.append(hHist);

  const ulHist = doc.createElement('ul');
  ulHist.setAttribute('data-lista', 'historial');
  const hist = Array.isArray(datos.historial) ? datos.historial : [];

  if (hist.length === 0) {
    ulHist.setAttribute('data-vacia', 'true');
    const liVacio = doc.createElement('li');
    liVacio.setAttribute('data-vacia', 'true');
    liVacio.textContent = 'Sin anotaciones';
    ulHist.append(liVacio);
  } else {
    const inicio = Math.max(0, hist.length - 10);
    for (let i = hist.length - 1; i >= inicio; i -= 1) {
      const ent = hist[i];
      const realIndex = i;
      const liH = doc.createElement('li');
      liH.className = 'historial-fila';

      let txtH = textoEvento(ent);
      if (ent.fecha) txtH = `[${ent.fecha}] ${txtH}`;
      if (ent.campo !== undefined && ent.antes !== undefined && ent.despues !== undefined) {
        txtH += ` (${ent.campo}: ${ent.antes} → ${ent.despues})`;
      }

      const spanTxt = doc.createElement('span');
      spanTxt.className = 'historial-texto';
      spanTxt.textContent = txtH;
      liH.append(spanTxt);

      const btnBorrar = doc.createElement('button');
      btnBorrar.type = 'button';
      btnBorrar.setAttribute('type', 'button');
      btnBorrar.setAttribute('data-accion', 'borrar-entrada');
      btnBorrar.setAttribute('data-indice', String(realIndex));
      btnBorrar.setAttribute('aria-label', 'Borrar esta anotación');
      btnBorrar.className = 'boton-borrar-entrada';
      btnBorrar.textContent = '✕';
      btnBorrar.addEventListener('click', () => {
        if (typeof manejadores.onBorrarEntrada === 'function') {
          manejadores.onBorrarEntrada(realIndex);
        }
      });
      liH.append(btnBorrar);

      ulHist.append(liH);
    }
  }
  secHist.append(ulHist);

  if (hist.length > 10) {
    const elMas = doc.createElement('div');
    elMas.setAttribute('data-zona', 'historial-mas');
    elMas.className = 'historial-mas';
    const nMas = hist.length - 10;
    elMas.textContent = `… y ${nMas} anotaciones más antiguas`;
    secHist.append(elMas);
  }

  const esMuerto = Boolean(datos.esMuerto);
  const opInversa = datos.opInversa || null;

  const zonaAccionesHist = doc.createElement('div');
  zonaAccionesHist.className = 'historial-acciones';

  const btnDeshacer = doc.createElement('button');
  btnDeshacer.type = 'button';
  btnDeshacer.setAttribute('type', 'button');
  btnDeshacer.setAttribute('data-accion', 'deshacer');
  btnDeshacer.textContent = 'Deshacer';
  if (esMuerto || !opInversa || hist.length === 0) {
    btnDeshacer.disabled = true;
  }
  btnDeshacer.addEventListener('click', () => {
    if (opInversa && typeof manejadores.onDeshacer === 'function') {
      manejadores.onDeshacer(opInversa);
    }
  });
  zonaAccionesHist.append(btnDeshacer);

  if (!datos.confirmandoVaciar) {
    const btnVaciar = doc.createElement('button');
    btnVaciar.type = 'button';
    btnVaciar.setAttribute('type', 'button');
    btnVaciar.setAttribute('data-accion', 'vaciar-historial');
    btnVaciar.className = 'boton-peligro';
    btnVaciar.textContent = 'Vaciar historial';
    if (hist.length === 0) {
      btnVaciar.disabled = true;
    }
    btnVaciar.addEventListener('click', () => {
      if (hist.length > 0 && typeof manejadores.onPedirConfirmarVaciar === 'function') {
        manejadores.onPedirConfirmarVaciar();
      }
    });
    zonaAccionesHist.append(btnVaciar);
  }
  secHist.append(zonaAccionesHist);

  if (datos.confirmandoVaciar) {
    const panelVaciar = doc.createElement('div');
    panelVaciar.setAttribute('data-panel', 'vaciar-historial');
    panelVaciar.className = 'panel-confirmacion-borrar';

    const pAviso = doc.createElement('p');
    pAviso.textContent = `¿Borrar las ${hist.length} anotaciones del historial? No se puede deshacer; las cifras de la hoja no cambian.`;
    panelVaciar.append(pAviso);

    const btnConfVaciar = doc.createElement('button');
    btnConfVaciar.type = 'button';
    btnConfVaciar.setAttribute('type', 'button');
    btnConfVaciar.setAttribute('data-accion', 'confirmar-vaciar-historial');
    btnConfVaciar.className = 'boton-peligro';
    btnConfVaciar.textContent = 'Sí, vaciar';
    btnConfVaciar.addEventListener('click', () => {
      if (typeof manejadores.onConfirmarVaciar === 'function') {
        manejadores.onConfirmarVaciar();
      }
    });
    panelVaciar.append(btnConfVaciar);

    const btnCancVaciar = doc.createElement('button');
    btnCancVaciar.type = 'button';
    btnCancVaciar.setAttribute('type', 'button');
    btnCancVaciar.setAttribute('data-accion', 'cancelar-vaciar-historial');
    btnCancVaciar.textContent = 'No, conservar';
    btnCancVaciar.addEventListener('click', () => {
      if (typeof manejadores.onCancelarVaciar === 'function') {
        manejadores.onCancelarVaciar();
      }
    });
    panelVaciar.append(btnCancVaciar);

    secHist.append(panelVaciar);
  }

  return secHist;
}

export function dibujarAcciones(doc, datos = {}, manejadores = {}) {
  const secAcc = doc.createElement('section');
  secAcc.setAttribute('data-zona', 'acciones');

  const hAcc = doc.createElement('h3');
  hAcc.textContent = 'Acciones';
  secAcc.append(hAcc);

  const esMuerto = Boolean(datos.esMuerto);

  const grpRestaurar = doc.createElement('div');
  grpRestaurar.className = 'grupo-restaurar';

  const accionesRestaurar = [
    { clave: 'pc', accion: 'restaurar-pc', texto: 'Restaurar PC' },
    { clave: 'pm', accion: 'restaurar-pm', texto: 'Restaurar PM' },
    { clave: 'hechizos', accion: 'restaurar-hechizos', texto: 'Restaurar hechizos' },
    { clave: 'todo', accion: 'restaurar-todo', texto: 'Restaurar todo' }
  ];

  for (const item of accionesRestaurar) {
    const btn = doc.createElement('button');
    btn.type = 'button';
    btn.setAttribute('type', 'button');
    btn.setAttribute('data-accion', item.accion);
    btn.textContent = item.texto;
    if (esMuerto) btn.disabled = true;
    btn.addEventListener('click', () => {
      if (typeof manejadores.onRestaurar === 'function') {
        manejadores.onRestaurar(item.clave);
      }
    });
    grpRestaurar.append(btn);
  }
  secAcc.append(grpRestaurar);

  // Marcar muerto (confirmación en línea)
  const divMuerto = doc.createElement('div');
  divMuerto.className = 'zona-marcar-muerto';
  if (!datos.confirmandoMuerte) {
    const btnMarcarM = doc.createElement('button');
    btnMarcarM.type = 'button';
    btnMarcarM.setAttribute('type', 'button');
    btnMarcarM.setAttribute('data-accion', 'marcar-muerto');
    btnMarcarM.textContent = 'Marcar como muerto';
    if (esMuerto) btnMarcarM.disabled = true;
    btnMarcarM.addEventListener('click', () => {
      if (typeof manejadores.onPedirConfirmarMuerte === 'function') {
        manejadores.onPedirConfirmarMuerte();
      }
    });
    divMuerto.append(btnMarcarM);
  } else {
    const spanConf = doc.createElement('span');
    spanConf.textContent = '¿Confirmar muerte? ';
    divMuerto.append(spanConf);

    const btnConfM = doc.createElement('button');
    btnConfM.type = 'button';
    btnConfM.setAttribute('type', 'button');
    btnConfM.setAttribute('data-accion', 'confirmar-muerto');
    btnConfM.textContent = 'Sí, confirmar';
    btnConfM.addEventListener('click', () => {
      if (typeof manejadores.onConfirmarMuerte === 'function') {
        manejadores.onConfirmarMuerte();
      }
    });
    divMuerto.append(btnConfM);

    const btnCancM = doc.createElement('button');
    btnCancM.type = 'button';
    btnCancM.setAttribute('type', 'button');
    btnCancM.setAttribute('data-accion', 'cancelar-muerto');
    btnCancM.textContent = 'Cancelar';
    btnCancM.addEventListener('click', () => {
      if (typeof manejadores.onCancelarMuerte === 'function') {
        manejadores.onCancelarMuerte();
      }
    });
    divMuerto.append(btnCancM);
  }
  secAcc.append(divMuerto);

  // NUEVO A8c: Borrar personaje (confirmación en línea)
  const divBorrar = doc.createElement('div');
  divBorrar.className = 'zona-borrar';

  if (!datos.confirmandoBorrar) {
    const btnBorrar = doc.createElement('button');
    btnBorrar.type = 'button';
    btnBorrar.setAttribute('type', 'button');
    btnBorrar.setAttribute('data-accion', 'borrar');
    btnBorrar.className = 'boton-peligro';
    btnBorrar.textContent = 'Borrar personaje';
    btnBorrar.addEventListener('click', () => {
      if (typeof manejadores.onPedirConfirmarBorrar === 'function') {
        manejadores.onPedirConfirmarBorrar();
      }
    });
    divBorrar.append(btnBorrar);
  } else {
    const panelBorrar = doc.createElement('div');
    panelBorrar.setAttribute('data-panel', 'borrar');
    panelBorrar.className = 'panel-confirmacion-borrar';

    const pAviso = doc.createElement('p');
    const nomP = datos.nombre || '';
    const clsP = datos.clase ? ` (${datos.clase})` : '';
    pAviso.textContent = `¿Borrar a «${nomP}»${clsP}? Se pierde su hoja y su historial y no se puede deshacer. Si quieres conservarlo, exporta antes el archivo.`;
    panelBorrar.append(pAviso);

    const btnConfB = doc.createElement('button');
    btnConfB.type = 'button';
    btnConfB.setAttribute('type', 'button');
    btnConfB.setAttribute('data-accion', 'confirmar-borrar');
    btnConfB.className = 'boton-peligro';
    btnConfB.textContent = 'Sí, borrar';
    btnConfB.addEventListener('click', () => {
      if (typeof manejadores.onConfirmarBorrar === 'function') {
        manejadores.onConfirmarBorrar();
      }
    });
    panelBorrar.append(btnConfB);

    const btnCancB = doc.createElement('button');
    btnCancB.type = 'button';
    btnCancB.setAttribute('type', 'button');
    btnCancB.setAttribute('data-accion', 'cancelar-borrar');
    btnCancB.textContent = 'No, conservar';
    btnCancB.addEventListener('click', () => {
      if (typeof manejadores.onCancelarBorrar === 'function') {
        manejadores.onCancelarBorrar();
      }
    });
    panelBorrar.append(btnCancB);

    divBorrar.append(panelBorrar);
  }
  secAcc.append(divBorrar);

  // Exportar personaje
  const divExport = doc.createElement('div');
  divExport.className = 'zona-exportar';

  const btnExport = doc.createElement('button');
  btnExport.type = 'button';
  btnExport.setAttribute('type', 'button');
  btnExport.setAttribute('data-accion', 'exportar');
  btnExport.textContent = 'Exportar';
  btnExport.addEventListener('click', () => {
    if (typeof manejadores.onExportar === 'function') {
      manejadores.onExportar();
    }
  });
  divExport.append(btnExport);

  if (datos.conFicheros) {
    const btnDescargar = doc.createElement('button');
    btnDescargar.type = 'button';
    btnDescargar.setAttribute('type', 'button');
    btnDescargar.setAttribute('data-accion', 'descargar-personaje');
    btnDescargar.textContent = 'Descargar copia';
    btnDescargar.addEventListener('click', () => {
      if (typeof manejadores.onDescargarPersonaje === 'function') {
        manejadores.onDescargarPersonaje();
      }
    });
    divExport.append(btnDescargar);
  }

  const spanNoteExp = doc.createElement('span');
  spanNoteExp.className = 'nota-exportar';
  spanNoteExp.textContent = ' Guarda el archivo para llevar tu personaje a otro aparato';
  divExport.append(spanNoteExp);

  if (datos.avisoExportar) {
    const elAvisoExp = doc.createElement('div');
    elAvisoExp.setAttribute('data-hoja', 'aviso-exportar');
    elAvisoExp.setAttribute('role', 'status');
    elAvisoExp.textContent = datos.avisoExportar;
    divExport.append(elAvisoExp);
  }

  if (datos.panelFicherosElemento) {
    divExport.append(datos.panelFicherosElemento);
  }

  secAcc.append(divExport);

  return secAcc;
}
