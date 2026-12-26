import { hayTiendas } from '../logica/pueblo.js';
import { resumenTaberna, fichaTaberna } from '../logica/taberna.js';
import { nombreObjeto } from '../logica/nombre_objeto.js';
import { cuentasDelPueblo } from '../logica/cuentas.js';
import { dibujarCarta } from '../../06_PERSONAJES/index.js';
import { datosDeCarta, urlImagenCatalogo } from './datos_carta.js';
import { siguienteMision } from '../logica/avance.js';
import { dibujarTiendas } from './tiendas_vista.js';
import { elegirVariante, NOMBRE_PUEBLO_POR_DEFECTO } from './graficos_pueblo.js';

export const TXB2 = {
  cargando: 'Llegando al pueblo…', errorCargar: 'No se pudo cargar la vista del pueblo.',
  seccionRecuperacion: 'Tras el descanso', seccionTaberna: 'Taberna: quién sigue',
  elegirSustituto: 'Elegir sustituto para la siguiente misión', etiquetaPc: 'Puntos de Cuerpo (PC)',
  etiquetaPm: 'Puntos de Mente (PM)', hechizosDevueltos: (n) => `Hechizos devueltos: ${n ?? 0}`,
  seccionTiendas: 'Tiendas del pueblo', tiendasPronto: 'Tiendas: llegarán pronto',
  tiendasDetalle: 'Los mercaderes y artesanos abrirán sus puestos en próximas aventuras.',
  seguirSiguiente: 'Seguir con la misión siguiente', terminarCampana: 'Terminar la campaña',
  avanzando: 'Avanzando en la campaña…', errorAvanzar: 'No se pudo avanzar en la campaña.',
  volverLibro: 'Volver al libro de campaña', volverPlaza: 'Volver a la plaza',
};

const SITIOS = [
  { id: 'taberna', nombre: 'Taberna', linea: 'Quién sigue y quién cayó', grafico: 'taberna.interior' },
  { id: 'armeria', nombre: 'Armería', linea: 'Armas y armaduras', grafico: 'tienda.armeria' },
  { id: 'alquimista', nombre: 'Choza del alquimista', linea: 'Pociones y remedios', grafico: 'tienda.alquimista' },
];

function asegurarEstilos(doc) {
  const head = doc?.head || doc?.defaultView?.document?.head;
  if (!head) return;
  for (const [id, archivo] of [['campanas-fin-estilo', './fin.css'], ['campanas-tiendas-estilo', './tiendas.css']]) {
    if (Array.from(head.children || []).some((n) => n.getAttribute?.('id') === id)) continue;
    const link = doc.createElement('link'); link.setAttribute('rel', 'stylesheet'); link.setAttribute('id', id);
    link.setAttribute('href', new URL(archivo, import.meta.url).href); head.append(link);
  }
}

function nombreHeroe(pj, id) {
  if (typeof pj?.nombre === 'string' && pj.nombre) return pj.nombre;
  const limpio = String(id || '').replace(/^(pj_|heroe_)/, '').replace(/_\d+$/, '').replace(/_/g, ' ').trim();
  return limpio ? limpio.charAt(0).toUpperCase() + limpio.slice(1) : 'Héroe';
}

function imagen(doc, variante, clase = '') {
  if (!variante) return null;
  const img = doc.createElement('img'); img.setAttribute('src', variante.url); img.setAttribute('alt', '');
  img.setAttribute('data-grafico', variante.nombre); img.className = clase;
  img.addEventListener('error', () => { img.hidden = true; }); return img;
}

export function dibujarPueblo(raiz, contexto = {}) {
  const doc = contexto.doc ?? raiz?.ownerDocument ?? globalThis.document;
  const controlador = contexto.controlador; const ctx = contexto.ctx;
  const navegar = contexto.navegar ?? ctx?.navegar ?? (() => {});
  const params = typeof contexto.parametros === 'function' ? contexto.parametros() : (contexto.parametros ?? (typeof ctx?.parametros === 'function' ? ctx.parametros() : {}));
  const libroId = params?.libro ?? params?.id ?? null;
  const urlGrafico = contexto.urlGrafico ?? ctx?.urlGrafico;
  const azar = typeof contexto.aleatorio === 'function' ? contexto.aleatorio : Math.random;
  asegurarEstilos(doc);

  let desmontado = false; let estado = 'cargando'; let error = ''; let sitio = null;
  let libroDoc = null; let campanaDoc = null; let personajes = []; let informe = [];
  let catalogo = null; let datos = {}; let procesando = false; let graficos = null;
  let entradaPueblo = []; let heroeReciente = null; let nodoCuentas = null;
  let cesion = null; let mensajeCesion = ''; let procesandoCesion = false;
  const baja = contexto.ctx?.registrarPasoAtras?.(() => {
    if (sitio) { sitio = null; heroeReciente = null; render(); return true; }
    return false;
  });

  const ir = (area, sub) => { try { navegar(area, sub); } catch (_) { try { navegar(area, { sub }); } catch (_) {} } };
  const boton = (accion, texto, fn, clase = 'camp-pueblo-btn') => {
    const b = doc.createElement('button'); b.type = 'button'; b.setAttribute('type', 'button'); b.setAttribute('data-accion', accion);
    b.className = clase; b.textContent = texto; b.addEventListener('click', fn); return b;
  };

  async function cargar() {
    try {
      if (!controlador || !libroId) throw new Error(TXB2.errorCargar);
      libroDoc = await controlador.libro(libroId);
      if (!libroDoc || libroDoc.ok === false) throw new Error(libroDoc?.texto || TXB2.errorCargar);
      if (libroDoc.campana_id) { try { campanaDoc = await controlador.campana(libroDoc.campana_id); } catch (_) {} }
      const estadoPrevio = libroDoc.estado;
      let personajesPueblo = [];
      if (libroDoc.fase === 'pueblo') {
        try {
          const res = await controlador.pueblo(libroId);
          if (res?.ok) { libroDoc = res.libro ?? libroDoc; if (estadoPrevio === 'terminada') libroDoc.estado = 'terminada'; personajesPueblo = res.personajes ?? []; informe = res.informe ?? []; }
        } catch (_) {}
      }
      let todos = [];
      try { todos = await controlador.personajes?.(libroId) ?? []; } catch (_) {}
      const combinados = new Map((Array.isArray(todos) ? todos : []).filter((p) => p?.id).map((p) => [p.id, p]));
      for (const p of Array.isArray(personajesPueblo) ? personajesPueblo : []) if (p?.id) combinados.set(p.id, p);
      personajes = [...combinados.values()];
      if (!Array.isArray(personajes)) personajes = []; if (!Array.isArray(informe)) informe = [];
      const activosEntrada = new Set((libroDoc.heroes ?? []).filter((h) => h.estado === 'activo').map((h) => h.personaje ?? h.id));
      entradaPueblo = structuredClone(personajes.filter((p) => activosEntrada.has(p.id)));
      if (!informe.length) for (const h of (libroDoc.heroes ?? []).filter((x) => x.estado === 'activo')) {
        const pj = personajes.find((p) => p.id === h.personaje); const a = pj?.caracteristicas?.actuales ?? {};
        const pc = a.pc ?? pj?.pc ?? 0; const pm = a.pm ?? pj?.pm ?? 0;
        informe.push({ personaje: h.personaje, pc: { antes: pc, despues: a.pc_max ?? pj?.pc_max ?? pc }, pm: { antes: pm, despues: a.pm_max ?? pj?.pm_max ?? pm }, hechizos_devueltos: 0 });
      }
      catalogo = controlador.catalogoEquipo?.() ?? null; datos = await controlador.datosTiendas?.() ?? {};
      graficos = { pueblo: elegirVariante('pueblo.exterior', urlGrafico, azar) };
      for (const s of SITIOS) graficos[s.id] = elegirVariante(s.grafico, urlGrafico, azar);
      estado = 'listo';
    } catch (e) { estado = 'error'; error = e?.message || TXB2.errorCargar; }
    if (!desmontado) render();
  }

  async function avanzar(fin, destino = null) {
    if (procesando) return; procesando = true; render();
    try {
      if (fin) ir('campanas', `libro/${libroId}/final`);
      else { try { await controlador.seguir?.(libroId); } catch (_) {} ir(destino ? 'jugar' : 'campanas', destino || `libro/${libroId}`); }
    } catch (e) { procesando = false; error = e?.message || TXB2.errorAvanzar; render(); }
  }

  function mezclarPersonajes(nuevos) {
    const mapa = new Map(personajes.filter((p) => p?.id).map((p) => [p.id, p]));
    for (const p of Array.isArray(nuevos) ? nuevos : []) if (p?.id) mapa.set(p.id, p);
    personajes = [...mapa.values()];
  }

  async function confirmarCesion(deId, aId, ref) {
    if (procesandoCesion) return;
    procesandoCesion = true; mensajeCesion = ''; render();
    try {
      const res = await controlador.cederObjeto?.(libroId, deId, aId, ref);
      if (res?.ok) {
        const devueltos = Array.isArray(res.personajes) ? res.personajes : [res.de, res.a];
        mezclarPersonajes(devueltos);
      }
      mensajeCesion = res?.texto || (res?.ok ? 'Objeto entregado.' : 'No se pudo entregar el objeto.');
    } catch (_) {
      mensajeCesion = 'No se pudo entregar el objeto.';
    }
    cesion = null; procesandoCesion = false; render();
  }

  function dibujarInforme() {
    const details = doc.createElement('details'); details.open = true; details.setAttribute('open', ''); details.className = 'camp-pueblo-descanso';
    const sum = doc.createElement('summary'); sum.textContent = TXB2.seccionRecuperacion; details.append(sum);
    const sec = doc.createElement('section'); sec.setAttribute('data-zona', 'informe-pueblo'); sec.className = 'camp-pueblo-seccion-informe';
    const grid = doc.createElement('div'); grid.className = 'camp-pueblo-grid-heroes';
    for (const item of informe) {
      const art = doc.createElement('article'); art.setAttribute('data-heroe', item.personaje || ''); art.setAttribute('data-zona', 'heroe-pueblo'); art.className = 'camp-pueblo-heroe-tarjeta';
      const h3 = doc.createElement('h3'); h3.textContent = nombreHeroe(personajes.find((p) => p.id === item.personaje), item.personaje); art.append(h3);
      for (const clave of ['pc', 'pm']) { const d = doc.createElement('div'); d.setAttribute('data-campo', clave); d.className = 'camp-pueblo-recurso'; d.textContent = `${clave === 'pc' ? TXB2.etiquetaPc : TXB2.etiquetaPm}: ${item[clave]?.antes ?? 0} → ${item[clave]?.despues ?? 0}`; art.append(d); }
      const hechizos = doc.createElement('div'); hechizos.setAttribute('data-campo', 'hechizos-devueltos'); hechizos.textContent = TXB2.hechizosDevueltos(item.hechizos_devueltos); art.append(hechizos); grid.append(art);
    }
    sec.append(grid); details.append(sec); return details;
  }

  function dibujarTaberna() {
    const resumen = resumenTaberna(libroDoc, personajes, catalogo); const sec = doc.createElement('section'); sec.setAttribute('data-zona', 'taberna'); sec.setAttribute('data-hueco', resumen.hayHueco ? 'si' : 'no'); sec.className = 'camp-pueblo-seccion-taberna';
    const h2 = doc.createElement('h2'); h2.textContent = TXB2.seccionTaberna; const p = doc.createElement('p'); p.textContent = resumen.texto; const rejilla = doc.createElement('div'); rejilla.className = 'camp-taberna-cartas';
    for (const h of resumen.heroes) {
      const heroeLibro = (libroDoc.heroes ?? []).find((x) => (x.personaje ?? x.id) === h.id) ?? {}; const personaje = personajes.find((x) => x.id === h.id) ?? { id: h.id, nombre: h.nombre };
      const ficha = fichaTaberna(heroeLibro, personaje, catalogo); const art = doc.createElement('article'); art.setAttribute('data-zona', 'carta-taberna'); art.setAttribute('data-heroe', h.id || ''); art.setAttribute('data-estado', h.estado); art.className = `camp-taberna-carta${h.estado === 'activo' ? '' : ' camp-taberna-gris'}`;
      if (h.estado === 'activo') {
        const visual = doc.createElement('div'); visual.className = 'camp-taberna-carta-visual'; visual.append(dibujarCarta(doc, datosDeCarta(personaje, catalogo), { urlImagen: urlImagenCatalogo })); art.append(visual);
        const lineaEstado = doc.createElement('p'); lineaEstado.textContent = h.texto; art.append(lineaEstado);
        const equipo = Array.isArray(personaje?.equipo) ? personaje.equipo : [];
        for (const [titulo, llevaPuesto] of [['Lleva', true], ['Guarda', false]]) {
          const piezas = equipo.filter((pieza) => (pieza?.equipado === true) === llevaPuesto);
          const grupo = doc.createElement('div'); grupo.className = 'camp-taberna-equipo';
          const encabezado = doc.createElement('p'); encabezado.textContent = `${titulo}: ${piezas.length ? '' : 'Nada'}`; grupo.append(encabezado);
          for (const pieza of piezas) {
            const fila = doc.createElement('div'); fila.className = 'camp-taberna-objeto';
            const nombre = doc.createElement('span'); const cantidad = Number.isInteger(pieza?.cantidad) ? pieza.cantidad : 1;
            nombre.textContent = `${nombreObjeto(pieza?.ref, catalogo)}${cantidad > 1 ? ` ×${cantidad}` : ''}`;
            const dar = boton('ceder-objeto', 'Dar a un compañero', () => { cesion = { deId: h.id, ref: pieza.ref }; mensajeCesion = ''; render(); }, 'camp-pueblo-btn camp-taberna-dar');
            dar.setAttribute('data-ref', pieza.ref); dar.disabled = procesandoCesion; fila.append(nombre, dar); grupo.append(fila);
          }
          art.append(grupo);
        }
        if (cesion?.deId === h.id) {
          const elegir = doc.createElement('div'); elegir.setAttribute('data-zona', 'elegir-companero'); elegir.className = 'camp-taberna-elegir';
          const pregunta = doc.createElement('p'); pregunta.textContent = '¿A quién se lo da?'; elegir.append(pregunta);
          for (const companero of resumen.heroes.filter((otro) => otro.estado === 'activo' && otro.id !== h.id)) {
            const destino = boton('ceder-a', companero.nombre, () => confirmarCesion(h.id, companero.id, cesion.ref), 'camp-pueblo-btn');
            destino.setAttribute('data-heroe', companero.id); destino.disabled = procesandoCesion; elegir.append(destino);
          }
          const cancelar = boton('cancelar-cesion', 'Cancelar', () => { cesion = null; mensajeCesion = ''; render(); }, 'camp-pueblo-btn camp-pueblo-btn-volver');
          cancelar.disabled = procesandoCesion; elegir.append(cancelar); art.append(elegir);
        }
        const historia = doc.createElement('details'); historia.setAttribute('data-zona', 'historia-heroe'); const sum = doc.createElement('summary'); sum.textContent = 'Su historia'; historia.append(sum);
        for (const m of ficha.historia) { const linea = doc.createElement('p'); linea.textContent = `${m.mision || 'Misión'} · ${m.resultado || 'sin resultado'} · ${m.oro} de oro`; historia.append(linea); } art.append(historia);
      } else {
        if (h.estado === 'caido') { const lapida = doc.createElement('div'); lapida.setAttribute('data-zona', 'lapida'); lapida.className = 'camp-taberna-lapida'; const rip = doc.createElement('strong'); rip.textContent = 'RIP'; const variante = urlGrafico?.('icono.lapida'); if (variante) { const img = doc.createElement('img'); img.src = variante; img.alt = ''; img.className = 'camp-taberna-lapida-img'; img.addEventListener('error', () => { img.hidden = true; }); lapida.append(img); } lapida.append(rip); art.append(lapida); }
        const nombre = doc.createElement('h3'); nombre.textContent = h.nombre; const texto = doc.createElement('p'); texto.textContent = h.texto; art.append(nombre, texto);
        if (h.estado === 'caido') { const mision = ficha.caida?.mision; const titulo = ficha.caida?.titulo; const caida = doc.createElement('p'); caida.textContent = `Cayó en la misión ${mision ?? '?'}${titulo && titulo !== `Misión ${mision}` ? ` · «${titulo}»` : ''}`; art.append(caida); }
      }
      rejilla.append(art);
    }
    sec.append(h2, p);
    if (mensajeCesion) { const aviso = doc.createElement('p'); aviso.setAttribute('data-zona', 'aviso-cesion'); aviso.setAttribute('role', 'status'); aviso.textContent = mensajeCesion; sec.append(aviso); }
    sec.append(rejilla); const orden = siguienteMision(libroDoc);
    if (resumen.hayHueco && orden != null && libroDoc?.estado !== 'terminada') sec.append(boton('elegir-sustituto', TXB2.elegirSustituto, () => avanzar(false, `nueva/campana/${libroId}/${orden}`)));
    return sec;
  }

  function dibujarLibroCuentas() {
    const sec = doc.createElement('section'); sec.setAttribute('data-zona', 'libro-cuentas'); sec.className = 'camp-cuentas'; const h2 = doc.createElement('h2'); h2.textContent = 'Libro de cuentas'; sec.append(h2);
    const ids = new Set((libroDoc.heroes ?? []).filter((h) => h.estado === 'activo').map((h) => h.personaje ?? h.id));
    for (const fila of cuentasDelPueblo(entradaPueblo, personajes.filter((p) => ids.has(p.id)), catalogo)) {
      const art = doc.createElement('article'); art.setAttribute('data-heroe', fila.id); if (fila.id === heroeReciente) art.setAttribute('data-recien', 'si');
      const nombre = doc.createElement('h3'); nombre.textContent = fila.nombre; const antes = doc.createElement('p'); antes.textContent = `Al entrar: ${fila.oroAntes} oro · ${fila.objetosAntes} objetos`; const ahora = doc.createElement('p'); ahora.textContent = `Ahora: ${fila.oroAhora} oro · ${fila.objetosAhora} objetos`; art.append(nombre, antes, ahora);
      if (fila.ganados.length) { const linea = doc.createElement('p'); linea.textContent = `Ha comprado: ${fila.ganados.join(', ')}`; art.append(linea); }
      if (fila.perdidos.length) { const linea = doc.createElement('p'); linea.textContent = `Ha vendido: ${fila.perdidos.join(', ')}`; art.append(linea); } sec.append(art);
    }
    return sec;
  }

  function actualizarLibroCuentas() {
    if (!nodoCuentas?.parentNode) return; const padre = nodoCuentas.parentNode; const nuevo = dibujarLibroCuentas();
    if (typeof padre.replaceChild === 'function') padre.replaceChild(nuevo, nodoCuentas);
    else { const i = padre.children.indexOf(nodoCuentas); if (i >= 0) { padre.children[i] = nuevo; nuevo.parentNode = padre; nodoCuentas.parentNode = null; } }
    nodoCuentas = nuevo;
  }

  function tiendasPronto() {
    const sec = doc.createElement('section'); sec.setAttribute('data-zona', 'tiendas'); sec.className = 'camp-pueblo-seccion-tiendas';
    const h2 = doc.createElement('h2'); h2.textContent = TXB2.seccionTiendas; const strong = doc.createElement('strong'); strong.textContent = TXB2.tiendasPronto; const p = doc.createElement('p'); p.textContent = TXB2.tiendasDetalle; sec.append(h2, strong, p); return sec;
  }

  function cabeceraGrafica(variante, nombre, clase, zona = null) {
    const header = doc.createElement('header'); header.className = clase; if (zona) header.setAttribute('data-zona', zona);
    const img = imagen(doc, variante, 'camp-pueblo-fondo-img'); if (img) header.append(img);
    const capa = doc.createElement('div'); capa.className = 'camp-pueblo-cabecera-texto'; const h = doc.createElement('h1'); h.textContent = nombre; capa.append(h); header.append(capa); return { header, capa, h };
  }

  function renderPlaza(cont) {
    const plaza = doc.createElement('section'); plaza.setAttribute('data-zona', 'plaza'); plaza.className = 'camp-pueblo-plaza';
    const nombre = campanaDoc?.pueblo || NOMBRE_PUEBLO_POR_DEFECTO; const cab = cabeceraGrafica(graficos.pueblo, nombre, 'camp-pueblo-portada', 'fondo-pueblo');
    cab.h.setAttribute('data-campo', 'nombre-pueblo'); const sub = doc.createElement('p'); const siguiente = siguienteMision(libroDoc);
    sub.textContent = `${campanaDoc?.titulo || 'La campaña'} · ${siguiente == null ? 'la campaña ha terminado' : `descansáis antes de la misión ${siguiente}`}`; cab.capa.append(sub); plaza.append(cab.header);
    const resumen = resumenTaberna(libroDoc, personajes, catalogo); const grid = doc.createElement('div'); grid.className = 'camp-pueblo-sitios';
    for (const s of SITIOS) { const b = boton('entrar-sitio', '', () => { sitio = s.id; heroeReciente = null; render(); }, 'camp-pueblo-sitio-btn'); b.setAttribute('data-sitio', s.id); const img = imagen(doc, graficos[s.id], 'camp-pueblo-sitio-miniatura'); if (img) b.append(img); const nom = doc.createElement('strong'); nom.textContent = s.nombre; const linea = doc.createElement('span'); linea.textContent = s.linea; b.append(nom, linea); if (s.id === 'taberna' && resumen.hayHueco) { const aviso = doc.createElement('em'); aviso.textContent = 'Hay un hueco en el grupo'; b.append(aviso); } grid.append(b); }
    plaza.append(grid, dibujarInforme()); const acciones = doc.createElement('div'); acciones.className = 'camp-pueblo-acciones';
    const misiones = Array.isArray(libroDoc.misiones) ? libroDoc.misiones : []; const fin = libroDoc.estado === 'terminada' || (misiones.length > 0 && misiones.every((m) => m.estado === 'hecha')) || siguiente === null;
    const principal = boton(fin ? 'terminar-campana' : 'seguir-mision', procesando ? TXB2.avanzando : (fin ? TXB2.terminarCampana : TXB2.seguirSiguiente), () => avanzar(fin), 'camp-pueblo-btn camp-pueblo-btn-principal'); principal.disabled = procesando;
    acciones.append(principal, boton('volver-libro', TXB2.volverLibro, () => ir('campanas', `libro/${libroId}`), 'camp-pueblo-btn camp-pueblo-btn-volver')); plaza.append(acciones); cont.append(plaza);
  }

  function renderSitio(cont) {
    const meta = SITIOS.find((s) => s.id === sitio); const sec = doc.createElement('section'); sec.setAttribute('data-zona', 'sitio'); sec.setAttribute('data-sitio', sitio); sec.className = 'camp-pueblo-sitio';
    const cab = cabeceraGrafica(graficos[sitio], meta.nombre, 'camp-pueblo-sitio-cabecera'); cab.capa.append(boton('volver-plaza', TXB2.volverPlaza, () => { sitio = null; render(); })); sec.append(cab.header);
    if (sitio === 'taberna') sec.append(dibujarTaberna());
    else {
      const ids = new Set((libroDoc.heroes ?? []).filter((h) => h.estado === 'activo').map((h) => h.personaje ?? h.id)); const activos = personajes.filter((p) => ids.has(p.id));
      nodoCuentas = dibujarLibroCuentas(); sec.append(nodoCuentas);
      if (hayTiendas(catalogo) && activos.length) sec.append(dibujarTiendas(doc, { controlador, libroId, libro: libroDoc, campana: libroDoc.campana_id, personajes: activos, catalogo, datos, soloTienda: sitio, urlGrafico, urlMiniatura: contexto.urlMiniatura ?? ctx?.urlMiniatura, alCambiarLibro(nuevo) { libroDoc = nuevo; }, alActualizar(actualizados) { const previos = personajes; personajes = personajes.map((p) => actualizados.find((n) => n.id === p.id) ?? p); heroeReciente = personajes.find((p) => JSON.stringify(p) !== JSON.stringify(previos.find((a) => a.id === p.id)))?.id ?? null; actualizarLibroCuentas(); } }).elemento);
      else sec.append(tiendasPronto());
    }
    cont.append(sec);
  }

  function render() {
    if (desmontado || !raiz) return; const cont = doc.createElement('div'); cont.setAttribute('data-campanas', 'raiz'); cont.setAttribute('data-vista', 'pueblo'); cont.className = 'camp-pueblo-vista';
    if (estado === 'cargando') { const p = doc.createElement('p'); p.textContent = TXB2.cargando; cont.append(p); }
    else if (estado === 'error') { const aviso = doc.createElement('div'); aviso.setAttribute('data-zona', 'avisos'); const p = doc.createElement('p'); p.textContent = error || TXB2.errorCargar; aviso.append(p, boton('volver-libro', TXB2.volverLibro, () => ir('campanas', `libro/${libroId}`))); cont.append(aviso); }
    else if (sitio) renderSitio(cont); else renderPlaza(cont); raiz.replaceChildren(cont);
  }

  cargar();
  return { desmontar() { desmontado = true; baja?.(); try { raiz.replaceChildren(); } catch (_) {} } };
}
