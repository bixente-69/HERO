import { anadirJugador, claveDe, paraOrdenDeMesa, textoMotivo, validarJugadores } from '../controlador/quien_juega.js';
import { dibujarOrdenMesa } from './preparacion_vista.js';
import { dibujarBloqueAdaptacion } from './adaptacion_texto.js';

function nombreLegible(valor) {
  return typeof valor === 'string' ? valor.replace(/_/g, ' ').trim() : '';
}

function nombreJugador(jugador, modelo) {
  if (jugador?.tipo === 'guardado' || jugador?.tipo === 'copia') {
    const lista = [
      ...(Array.isArray(modelo.guardados) ? modelo.guardados : []),
      ...(Array.isArray(modelo.deLaCampana) ? modelo.deLaCampana : []),
      ...(Array.isArray(modelo.reserva) ? modelo.reserva : []),
    ];
    const guardado = lista.find((h) => h?.id === jugador.id);
    return guardado?.nombre || guardado?.titulo || nombreLegible(guardado?.heroe_base) || 'Héroe';
  }
  const nuevo = (modelo.nuevos ?? []).find((h) => h?.id === jugador?.heroe_base);
  return jugador?.nombre || nuevo?.nombre || nuevo?.titulo || nombreLegible(jugador?.heroe_base) || 'Héroe';
}

function contexto(modelo) {
  const todos = [
    ...(Array.isArray(modelo.guardados) ? modelo.guardados : []),
    ...(Array.isArray(modelo.deLaCampana) ? modelo.deLaCampana : []),
    ...(Array.isArray(modelo.reserva) ? modelo.reserva : []),
  ];
  const vistos = new Set();
  const guardados = todos.filter((h) => h?.id && !vistos.has(h.id) && vistos.add(h.id));
  const campanaId = typeof modelo.campana === 'object' && modelo.campana
    ? (modelo.campana.libro ?? null)
    : (typeof modelo.campana === 'string' ? modelo.campana : null);
  const yaCopiados = typeof modelo.campana === 'object' && Array.isArray(modelo.campana?.yaCopiados)
    ? modelo.campana.yaCopiados
    : [];
  return {
    guardados,
    heroesBase: (Array.isArray(modelo.nuevos) ? modelo.nuevos : []).map((h) => h?.id).filter(Boolean),
    ...(campanaId ? { campana: campanaId, yaCopiados } : {}),
  };
}

function respaldo(doc, nombre) {
  const nodo = doc.createElement('span');
  nodo.className = 'quien-juega-respaldo';
  nodo.setAttribute('data-miniatura', 'respaldo');
  nodo.textContent = (nombre || 'H').split(/\s+/).map((p) => p[0]).join('').slice(0, 2).toUpperCase();
  return nodo;
}

function miniatura(doc, heroe, opciones, nombre) {
  const ruta = heroe?.imagenes?.miniatura ?? heroe?.miniatura;
  const url = ruta && heroe?.miniatura_estado !== 'pendiente' ? opciones?.urlMiniatura?.(ruta) : null;
  if (!url) return respaldo(doc, nombre);
  const img = doc.createElement('img');
  img.setAttribute('src', url);
  img.setAttribute('alt', nombre ? `Miniatura de ${nombre}` : 'Miniatura de héroe');
  img.setAttribute('width', '48');
  img.setAttribute('height', '48');
  img.setAttribute('data-miniatura', 'imagen');
  img.addEventListener('error', () => {
    const padre = img.parentNode;
    const sustituto = respaldo(doc, nombre);
    if (typeof img.replaceWith === 'function') { try { img.replaceWith(sustituto); return; } catch (_) {} }
    if (padre && Array.isArray(padre.children)) {
      const i = padre.children.indexOf(img);
      if (i >= 0) { padre.children[i] = sustituto; sustituto.parentNode = padre; }
    }
  });
  return img;
}

function chip(doc, tipo, texto) {
  const nodo = doc.createElement('span');
  nodo.setAttribute('data-etiqueta', tipo);
  nodo.className = 'quien-juega-chip';
  nodo.textContent = texto;
  return nodo;
}

function construirDatosCarta(resumen, modelo = {}, opciones = {}) {
  const base = resumen?.heroe_base;
  const nuevo = (modelo?.nuevos ?? []).find((h) => h?.id === base);
  const cat = typeof opciones?.catalogoApp === 'function' ? opciones.catalogoApp() : (opciones?.catalogoApp ?? null);
  const entradaHeroe = cat?.personajes?.[base] ?? nuevo;

  const equipados = (resumen?.piezas || [])
    .filter((eq) => Boolean(eq?.equipado))
    .map((eq) => eq?.nombre || eq?.ref || '');

  return {
    id: resumen?.id ?? 'borrador',
    nombre: resumen?.nombre ?? entradaHeroe?.nombre ?? base ?? 'Héroe',
    titulo: resumen?.titulo ?? entradaHeroe?.titulo ?? null,
    clase: resumen?.clase ?? entradaHeroe?.clase_hq ?? entradaHeroe?.clase ?? null,
    heroe_base: base,
    estado: resumen?.estado ?? 'activo',
    imagenes: resumen?.imagenes ?? entradaHeroe?.imagenes ?? null,
    miniatura: resumen?.imagenes?.miniatura ?? entradaHeroe?.miniatura ?? null,
    miniatura_estado: resumen?.imagenes?.miniatura_estado ?? entradaHeroe?.miniatura_estado ?? null,
    habilidad: entradaHeroe?.habilidad ?? null,
    pc: resumen?.cifras?.pc ?? 0,
    pc_max: resumen?.cifras?.pc_max ?? 0,
    pm: resumen?.cifras?.pm ?? 0,
    pm_max: resumen?.cifras?.pm_max ?? 0,
    ataque: resumen?.cifras?.ataque_dados ?? 0,
    ...(resumen?.cifras?.ataque_texto ? { ataque_texto: resumen.cifras.ataque_texto } : {}),
    defensa: resumen?.cifras?.defensa_dados ?? 0,
    movimiento: resumen?.cifras?.movimiento_dados ?? 0,
    oro: resumen?.cifras?.oro ?? 0,
    equipados,
    desglose: resumen?.desglose ?? null,
  };
}

export function dibujarQuienJuega(doc, modelo = {}, manejadores = {}, opciones = {}) {
  const raiz = doc.createElement('div');
  raiz.setAttribute('data-zona', 'quien-juega');
  raiz.className = 'quien-juega';
  const esCampana = Boolean(modelo.campana);
  const jugadores = Array.isArray(modelo.jugadores) ? modelo.jugadores : [];
  const guardados = Array.isArray(modelo.guardados) ? modelo.guardados : [];
  const deLaCampana = Array.isArray(modelo.deLaCampana) ? modelo.deLaCampana : (esCampana ? guardados : []);
  const reserva = Array.isArray(modelo.reserva) ? modelo.reserva : [];
  const nuevos = Array.isArray(modelo.nuevos) ? modelo.nuevos : [];
  const orden = paraOrdenDeMesa(jugadores, (j) => nombreJugador(j, modelo));

  const mesa = doc.createElement('div');
  mesa.setAttribute('data-zona', 'mesa-jugadores');
  const nodoOrden = dibujarOrdenMesa(doc, orden, { onMover: manejadores.onMover }, {
    ...opciones,
    titulo: 'Orden de comienzo',
    explica: 'Arrastra las cartas o usa las flechas para cambiar el orden.',
    avatarHeroe: (h) => {
      const jugador = jugadores.find((j) => claveDe(j) === h.id);
      let datos = null;
      if (jugador?.tipo === 'guardado' || jugador?.tipo === 'copia') {
        const lista = [...guardados, ...deLaCampana, ...reserva];
        datos = lista.find((g) => g.id === jugador.id);
      } else {
        datos = nuevos.find((n) => n.id === jugador?.heroe_base);
      }
      return miniatura(doc, datos, opciones, h.nombre);
    },
    extraItem: (h) => {
      const jugador = jugadores.find((j) => claveDe(j) === h.id);
      const extra = doc.createElement('div');
      extra.className = 'quien-juega-puesto-extra';
      if (jugador?.de_mision) extra.append(chip(doc, 'mision', 'De la misión'));
      if (jugador?.tipo === 'copia') {
        extra.append(chip(doc, 'copia', 'Copia'));
      } else if (jugador?.tipo === 'guardado') {
        const nombreCampana = typeof modelo.campanaNombre === 'string' ? modelo.campanaNombre.trim() : '';
        const etiqueta = esCampana
          ? (nombreCampana ? `En la campaña «${nombreCampana}»` : 'De la campaña')
          : 'Guardado';
        extra.append(chip(doc, 'guardado', etiqueta));
      } else {
        extra.append(chip(doc, 'nuevo', 'Nuevo'));
      }
      const quitar = doc.createElement('button');
      quitar.type = 'button';
      quitar.setAttribute('type', 'button');
      quitar.setAttribute('data-accion', 'quitar-jugador');
      quitar.setAttribute('data-clave', h.id);
      quitar.setAttribute('aria-label', `Quitar a ${h.nombre || 'este héroe'} de la partida`);
      quitar.textContent = '✕';
      quitar.addEventListener('pointerdown', (e) => e.stopPropagation?.());
      quitar.addEventListener('click', (e) => { e.stopPropagation?.(); manejadores.onQuitar?.(h.id); });
      extra.append(quitar);
      return extra;
    },
  });
  mesa.append(nodoOrden);
  raiz.append(mesa);

  const estado = doc.createElement('p');
  estado.setAttribute('data-zona', 'juegan-n');
  estado.setAttribute('role', 'status');
  const sugeridos = Number(modelo.sugeridos);
  if (jugadores.length === 0) estado.textContent = 'Elige al menos un héroe para empezar.';
  else {
    estado.textContent = jugadores.length === 1 ? 'Juega 1 héroe.' : `Juegan ${jugadores.length} héroes.`;
    if (Number.isFinite(sugeridos) && sugeridos >= 0 && sugeridos !== jugadores.length) estado.textContent += ` La misión está pensada para ${sugeridos}.`;
  }
  raiz.append(estado);

  // A8f: Bloque de adaptación al número de héroes
  let infAdapt = modelo.adaptacion ?? null;
  const nHeroes = jugadores.length;
  const ctrlAdapt = opciones?.controlador ?? modelo?.controlador;
  const paqAdapt = modelo.paquete ?? opciones?.paquete;
  if (!infAdapt && nHeroes >= 1 && paqAdapt && typeof ctrlAdapt?.vistaPreviaAdaptacion === 'function') {
    try {
      infAdapt = ctrlAdapt.vistaPreviaAdaptacion(paqAdapt, nHeroes, { adaptar: modelo.adaptar !== false });
    } catch (_) {
      infAdapt = null;
    }
  }

  if (infAdapt && (infAdapt.aplicada || infAdapt.motivo === 'desactivada')) {
    const pensada = infAdapt.pensada_para ?? (Number.isFinite(sugeridos) ? sugeridos : 4);
    if (nHeroes >= 1 && nHeroes !== pensada) {
      let infDetalle = modelo.adaptacionDetalle ?? infAdapt;
      if (!modelo.adaptacionDetalle && !infDetalle.aplicada && paqAdapt && typeof ctrlAdapt?.vistaPreviaAdaptacion === 'function') {
        try {
          infDetalle = ctrlAdapt.vistaPreviaAdaptacion(paqAdapt, nHeroes, { adaptar: true }) ?? infAdapt;
        } catch (_) {}
      }
      raiz.append(dibujarBloqueAdaptacion(doc, infAdapt, {
        adaptar: modelo.adaptar,
        adaptacionDetalle: infDetalle,
      }, {
        onAlternarAdaptar: manejadores.onAlternarAdaptar,
      }));
    }
  }

  const confirmar = doc.createElement('p');
  confirmar.setAttribute('data-zona', 'confirmar-orden');
  confirmar.textContent = '¿Es este el orden correcto? Si no, arrastra las cartas para cambiarlo.';
  // con un solo puesto no hay orden que confirmar: el párrafo ni existe
  if (jugadores.length >= 2) raiz.append(confirmar);

  const avisos = doc.createElement('div');
  avisos.setAttribute('data-zona', 'avisos-jugadores');
  avisos.setAttribute('role', 'alert');
  const erroresPorPuesto = validarJugadores(jugadores, contexto(modelo)).errores.filter((e) => e.puesto >= 0 && e.motivo !== 'sin_jugadores');
  avisos.textContent = modelo.aviso || erroresPorPuesto.map((e) => e.texto).join(' ');
  raiz.append(avisos);

  const tabs = doc.createElement('div');
  tabs.setAttribute('data-zona', 'origen-candidatos');
  tabs.setAttribute('role', 'tablist');

  let pestanas;
  let activa;
  if (esCampana) {
    // 28/11/2026: la pestaña «Ya en esta campaña» solo sale si la campaña ya tiene héroes.
    pestanas = [
      ...(deLaCampana.length ? ['de-la-campana'] : []),
      'reserva',
      ...(modelo.catalogoListo === false ? [] : ['nuevos']),
    ];
    const pDeseada = modelo.pestana === 'guardados' ? 'de-la-campana' : modelo.pestana;
    if (pestanas.includes(pDeseada)) {
      activa = pDeseada;
    } else {
      activa = deLaCampana.length ? 'de-la-campana' : (reserva.length || !pestanas.includes('nuevos') ? 'reserva' : 'nuevos');
    }
  } else {
    pestanas = modelo.catalogoListo === false ? ['guardados'] : ['guardados', 'nuevos'];
    activa = pestanas.includes(modelo.pestana) ? modelo.pestana : (guardados.length ? 'guardados' : 'nuevos');
  }

  pestanas.forEach((id, indice) => {
    const boton = doc.createElement('button');
    boton.type = 'button';
    boton.setAttribute('type', 'button');
    boton.setAttribute('data-pestana', id);
    boton.setAttribute('role', 'tab');
    boton.setAttribute('aria-selected', activa === id ? 'true' : 'false');
    if (id === 'de-la-campana') {
      boton.textContent = `Ya en esta campaña (${deLaCampana.length})`;
    } else if (id === 'reserva') {
      boton.textContent = `Traer uno de Mis héroes (${reserva.length})`;
    } else if (id === 'guardados') {
      boton.textContent = `Mis héroes (${guardados.length})`;
    } else {
      boton.textContent = 'Crear uno nuevo';
    }
    boton.addEventListener('click', () => manejadores.onPestana?.(id));
    boton.addEventListener('keydown', (e) => {
      const delta = (e.key === 'ArrowRight' || e.key === 'Right') ? 1 : ((e.key === 'ArrowLeft' || e.key === 'Left') ? -1 : 0);
      if (delta) { e.preventDefault?.(); manejadores.onPestana?.(pestanas[(indice + delta + pestanas.length) % pestanas.length]); }
    });
    tabs.append(boton);
  });
  raiz.append(tabs);

  if (esCampana) {
    const avisoCopia = doc.createElement('p');
    avisoCopia.setAttribute('data-campana-aviso', 'copia');
    avisoCopia.className = 'quien-juega-aviso-copia';
    avisoCopia.textContent = 'En la campaña juega una copia; tu héroe original no cambia.';
    raiz.append(avisoCopia);
  }

  if (activa === 'de-la-campana') {
    const panel = doc.createElement('section');
    panel.setAttribute('data-zona', 'candidatos-de-la-campana');
    panel.setAttribute('data-campana-zona', 'de-la-campana');
    if (!deLaCampana.length) {
      const vacio = doc.createElement('p');
      vacio.setAttribute('data-vacio', 'de-la-campana');
      vacio.textContent = 'Esta campaña aún no tiene héroes. Elige uno en «Mis héroes» para copiarlo o crea uno en «Nuevos».';
      panel.append(vacio);
    } else {
      const enfocado = deLaCampana.find((h) => h.id === modelo.enfocado) ?? deLaCampana[0];
      const tira = doc.createElement('div');
      tira.setAttribute('data-zona', 'elegir-guardado');
      tira.setAttribute('role', 'radiogroup');
      tira.setAttribute('aria-label', 'Elegir un héroe de la campaña');
      deLaCampana.forEach((h, indice) => {
        const boton = doc.createElement('button');
        boton.type = 'button'; boton.setAttribute('type', 'button');
        boton.setAttribute('data-guardado', h.id);
        boton.setAttribute('role', 'radio');
        boton.setAttribute('aria-checked', h.id === enfocado.id ? 'true' : 'false');
        boton.append(miniatura(doc, h, opciones, h.nombre), doc.createTextNode(h.nombre || 'Héroe'));
        boton.addEventListener('click', () => manejadores.onEnfocar?.(h.id));
        boton.addEventListener('keydown', (e) => {
          const delta = (e.key === 'ArrowRight' || e.key === 'Right') ? 1 : ((e.key === 'ArrowLeft' || e.key === 'Left') ? -1 : 0);
          if (delta) { e.preventDefault?.(); manejadores.onEnfocar?.(deLaCampana[(indice + delta + deLaCampana.length) % deLaCampana.length].id); }
        });
        tira.append(boton);
      });
      panel.append(tira);
      const carta = doc.createElement('div'); carta.setAttribute('data-zona', 'carta-grande');
      if (typeof opciones.dibujarCarta === 'function') {
        try {
          const datosCarta = construirDatosCarta(enfocado, modelo, opciones);
          carta.append(opciones.dibujarCarta(doc, datosCarta, { urlImagen: opciones.urlImagen ?? opciones.urlMiniatura }));
        } catch (_) {}
      }
      panel.append(carta);
      const resumen = doc.createElement('div'); resumen.setAttribute('data-zona', 'resumen');
      if (typeof opciones.dibujarResumenHeroe === 'function') {
        try {
          resumen.append(opciones.dibujarResumenHeroe(doc, enfocado, { compacto: true, urlImagen: opciones.urlImagen ?? opciones.urlMiniatura }));
        } catch (_) {}
      }
      panel.append(resumen);
      const resultado = anadirJugador(jugadores, { tipo: 'guardado', id: enfocado.id, heroe_base: enfocado.heroe_base }, contexto(modelo));
      const motivo = resultado.rechazo?.texto || '';
      const anadir = doc.createElement('button'); anadir.type = 'button'; anadir.setAttribute('type', 'button');
      anadir.setAttribute('data-accion', 'anadir-guardado'); anadir.textContent = 'Añadir a la partida';
      anadir.disabled = Boolean(motivo); if (motivo) anadir.setAttribute('disabled', '');
      anadir.addEventListener('click', () => manejadores.onAnadirGuardado?.(enfocado));
      panel.append(anadir);
      if (motivo) { const p = doc.createElement('p'); p.setAttribute('data-motivo', 'guardado'); p.textContent = motivo; panel.append(p); }
    }
    raiz.append(panel);
  } else if (activa === 'reserva') {
    const panel = doc.createElement('section');
    panel.setAttribute('data-zona', 'candidatos-reserva');
    panel.setAttribute('data-campana-zona', 'reserva');
    if (!reserva.length) {
      const vacio = doc.createElement('p');
      vacio.setAttribute('data-vacio', 'reserva');
      vacio.textContent = 'No hay héroes en «Mis héroes» disponibles para copiar a esta campaña.';
      panel.append(vacio);
    } else {
      const enfocado = reserva.find((h) => h.id === modelo.enfocado) ?? reserva[0];
      const tira = doc.createElement('div');
      tira.setAttribute('data-zona', 'elegir-reserva');
      tira.setAttribute('role', 'radiogroup');
      tira.setAttribute('aria-label', 'Elegir un héroe de Mis héroes para copiar');
      reserva.forEach((h, indice) => {
        const boton = doc.createElement('button');
        boton.type = 'button'; boton.setAttribute('type', 'button');
        boton.setAttribute('data-guardado', h.id);
        boton.setAttribute('data-reserva', h.id);
        boton.setAttribute('role', 'radio');
        boton.setAttribute('aria-checked', h.id === enfocado.id ? 'true' : 'false');
        // 28/11/2026: sin nota en cada botón (repetía 13 veces la frase que ya sale bajo las pestañas).
        boton.append(miniatura(doc, h, opciones, h.nombre), doc.createTextNode(h.nombre || 'Héroe'));
        boton.addEventListener('click', () => manejadores.onEnfocar?.(h.id));
        boton.addEventListener('keydown', (e) => {
          const delta = (e.key === 'ArrowRight' || e.key === 'Right') ? 1 : ((e.key === 'ArrowLeft' || e.key === 'Left') ? -1 : 0);
          if (delta) { e.preventDefault?.(); manejadores.onEnfocar?.(reserva[(indice + delta + reserva.length) % reserva.length].id); }
        });
        tira.append(boton);
      });
      panel.append(tira);
      const carta = doc.createElement('div'); carta.setAttribute('data-zona', 'carta-grande');
      if (typeof opciones.dibujarCarta === 'function') {
        try {
          const datosCarta = construirDatosCarta(enfocado, modelo, opciones);
          carta.append(opciones.dibujarCarta(doc, datosCarta, { urlImagen: opciones.urlImagen ?? opciones.urlMiniatura }));
        } catch (_) {}
      }
      panel.append(carta);
      const resumen = doc.createElement('div'); resumen.setAttribute('data-zona', 'resumen');
      if (typeof opciones.dibujarResumenHeroe === 'function') {
        try {
          resumen.append(opciones.dibujarResumenHeroe(doc, enfocado, { compacto: true, urlImagen: opciones.urlImagen ?? opciones.urlMiniatura }));
        } catch (_) {}
      }
      panel.append(resumen);

      const notaAbajo = doc.createElement('p');
      notaAbajo.setAttribute('data-campana-nota', 'copia');
      notaAbajo.className = 'quien-juega-nota-copia';
      notaAbajo.textContent = 'Se copiará: el original no cambia';
      panel.append(notaAbajo);

      const resultado = anadirJugador(jugadores, { tipo: 'copia', id: enfocado.id, heroe_base: enfocado.heroe_base }, contexto(modelo));
      const motivo = resultado.rechazo?.texto || '';
      const anadir = doc.createElement('button'); anadir.type = 'button'; anadir.setAttribute('type', 'button');
      anadir.setAttribute('data-accion', 'anadir-guardado');
      anadir.setAttribute('data-campana-accion', 'copia');
      anadir.textContent = 'Añadir a la partida';
      anadir.disabled = Boolean(motivo); if (motivo) anadir.setAttribute('disabled', '');
      anadir.addEventListener('click', () => {
        if (typeof manejadores.onAnadirCopia === 'function') {
          manejadores.onAnadirCopia(enfocado);
        } else {
          manejadores.onAnadirGuardado?.({ ...enfocado, tipo: 'copia' });
        }
      });
      panel.append(anadir);
      if (motivo) { const p = doc.createElement('p'); p.setAttribute('data-motivo', 'guardado'); p.textContent = motivo; panel.append(p); }
    }
    raiz.append(panel);
  } else if (activa === 'guardados') {
    const panel = doc.createElement('section');
    panel.setAttribute('data-zona', 'candidatos-guardados');
    if (!guardados.length) {
      const vacio = doc.createElement('p');
      vacio.setAttribute('data-vacio', 'guardados');
      vacio.textContent = 'Todavía no tienes héroes guardados. Crea uno en «Nuevos».';
      panel.append(vacio);
    } else {
      const enfocado = guardados.find((h) => h.id === modelo.enfocado) ?? guardados[0];
      const tira = doc.createElement('div');
      tira.setAttribute('data-zona', 'elegir-guardado');
      tira.setAttribute('role', 'radiogroup');
      tira.setAttribute('aria-label', 'Elegir uno de mis héroes');
      guardados.forEach((h, indice) => {
        const boton = doc.createElement('button');
        boton.type = 'button'; boton.setAttribute('type', 'button');
        boton.setAttribute('data-guardado', h.id);
        boton.setAttribute('role', 'radio');
        boton.setAttribute('aria-checked', h.id === enfocado.id ? 'true' : 'false');
        boton.append(miniatura(doc, h, opciones, h.nombre), doc.createTextNode(h.nombre || 'Héroe'));
        boton.addEventListener('click', () => manejadores.onEnfocar?.(h.id));
        boton.addEventListener('keydown', (e) => {
          const delta = (e.key === 'ArrowRight' || e.key === 'Right') ? 1 : ((e.key === 'ArrowLeft' || e.key === 'Left') ? -1 : 0);
          if (delta) { e.preventDefault?.(); manejadores.onEnfocar?.(guardados[(indice + delta + guardados.length) % guardados.length].id); }
        });
        tira.append(boton);
      });
      panel.append(tira);
      const carta = doc.createElement('div'); carta.setAttribute('data-zona', 'carta-grande');
      if (typeof opciones.dibujarCarta === 'function') {
        try {
          const datosCarta = construirDatosCarta(enfocado, modelo, opciones);
          carta.append(opciones.dibujarCarta(doc, datosCarta, { urlImagen: opciones.urlImagen ?? opciones.urlMiniatura }));
        } catch (_) {}
      }
      panel.append(carta);
      const resumen = doc.createElement('div'); resumen.setAttribute('data-zona', 'resumen');
      if (typeof opciones.dibujarResumenHeroe === 'function') {
        try {
          resumen.append(opciones.dibujarResumenHeroe(doc, enfocado, { compacto: true, urlImagen: opciones.urlImagen ?? opciones.urlMiniatura }));
        } catch (_) {}
      }
      panel.append(resumen);
      const resultado = anadirJugador(jugadores, { tipo: 'guardado', id: enfocado.id, heroe_base: enfocado.heroe_base }, contexto(modelo));
      const motivo = resultado.rechazo?.texto || '';
      const anadir = doc.createElement('button'); anadir.type = 'button'; anadir.setAttribute('type', 'button');
      anadir.setAttribute('data-accion', 'anadir-guardado'); anadir.textContent = 'Añadir a la partida';
      anadir.disabled = Boolean(motivo); if (motivo) anadir.setAttribute('disabled', '');
      anadir.addEventListener('click', () => manejadores.onAnadirGuardado?.(enfocado));
      panel.append(anadir);
      if (motivo) { const p = doc.createElement('p'); p.setAttribute('data-motivo', 'guardado'); p.textContent = motivo; panel.append(p); }
    }
    raiz.append(panel);
  } else {
    const panel = doc.createElement('section'); panel.setAttribute('data-zona', 'candidatos-nuevos');
    if (typeof opciones.dibujarPanelCreacion === 'function') {
      panel.append(opciones.dibujarPanelCreacion(doc, {
        heroes: nuevos, sinCatalogo: modelo.catalogoListo === false, resumenBase: opciones.resumenBaseHeroe,
        catalogo: opciones.catalogoApp, urlImagen: opciones.urlMiniatura,
      }, { onCrear: manejadores.onCrear, onCancelar: () => manejadores.onPestana?.(esCampana ? 'de-la-campana' : 'guardados') }));
    }
    raiz.append(panel);
  }
  return raiz;
}

export { textoMotivo };
