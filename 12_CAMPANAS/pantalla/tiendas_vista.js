import { dibujarCarta } from '../../06_PERSONAJES/index.js';
import { urlsKit } from '../../05_NUCLEO/src/urls_kit.js';
import { listarTiendas, puedeUsar, vendibles, cestaVacia, cambiarCompra, cambiarVenta, calcularCesta, simularCesta } from '../logica/tiendas.js';
import { datosDeCarta, urlImagenCatalogo } from './datos_carta.js';
import { TXT_TIENDAS as T } from './textos_tiendas.js';
import { animarVenta } from './tiendas_animacion.js';
import { inventarioDeHeroe } from '../logica/inventario.js';

const numero = (v) => Number.isFinite(v) ? v : 0;
const iniciales = (s) => String(s || 'H').split(/\s+/).slice(0, 2).map((x) => x[0]).join('').toUpperCase();

function imagenConRespaldo(doc, url, nombre, atributo, valor = 'imagen') {
  const respaldo = doc.createElement('span'); respaldo.setAttribute('data-miniatura', 'respaldo');
  respaldo.textContent = iniciales(nombre); respaldo.hidden = Boolean(url);
  if (!url) return [respaldo];
  const img = doc.createElement('img'); img.setAttribute(atributo, valor); img.setAttribute('src', url); img.setAttribute('alt', '');
  img.addEventListener('error', () => { img.hidden = true; respaldo.hidden = false; });
  return [img, respaldo];
}

export function dibujarTiendas(doc, opciones = {}) {
  const controlador = opciones.controlador ?? {};
  const catalogo = opciones.catalogo ?? {};
  const todasLasTiendas = Object.prototype.hasOwnProperty.call(opciones, 'campana')
    ? listarTiendas(catalogo, opciones.datos ?? {}, { campana: opciones.campana })
    : listarTiendas(catalogo, opciones.datos ?? {});
  const tiendas = typeof opciones.soloTienda === 'string'
    ? todasLasTiendas.filter((tienda) => tienda.id === opciones.soloTienda)
    : todasLasTiendas;
  let personajes = Array.isArray(opciones.personajes) ? opciones.personajes : [];
  let heroeId = personajes[0]?.id ?? '';
  let cesta = cestaVacia(); let procesando = false; let aviso = '';
  let procesandoEquipo = false; let cambioEquipo = null; let avisoEquipo = '';
  // Campo misión 3 (29/11/2026): las descripciones se cortaban a 3 líneas sin forma de leerlas; al tocarlas (o «ver más») se despliegan enteras
  const desplegadas = new Set();
  const seccionesAbiertas = new Set();
  const primeraSeccion = tiendas[0]?.secciones?.[0];
  if (primeraSeccion) seccionesAbiertas.add(`${tiendas[0].id}:${primeraSeccion.categoria}`);
  const tiendasAbiertas = new Set(tiendas[0] ? [tiendas[0].id] : []);
  let venderAbierto = false;
  const elemento = doc.createElement('section'); elemento.setAttribute('data-zona', 'tiendas'); elemento.className = 'tiendas';
  elemento.removeAttribute('data-animacion');
  const mini = (ref) => opciones.urlMiniatura?.(ref) ?? urlsKit.miniatura(String(ref ?? '').replace(/^miniaturas\//, '').replace(/\.png$/i, ''));
  const grafico = (rol) => opciones.urlGrafico?.(rol) ?? null;
  const moneda = () => {
    const url = grafico('icono.moneda');
    if (url) { const img = doc.createElement('img'); img.setAttribute('data-grafico', 'icono.moneda'); img.setAttribute('src', url); img.setAttribute('alt', 'monedas'); return img; }
    const s = doc.createElement('span'); s.className = 'tiendas-moneda-css'; s.textContent = '●'; return s;
  };
  const actual = () => personajes.find((p) => p.id === heroeId) ?? personajes[0];

  function descripcionPlegable(ref, texto) {
    const p = doc.createElement('p'); p.className = 'ti-descripcion'; p.textContent = texto;
    if (texto.length <= 90) return p;
    const abierta = desplegadas.has(ref);
    p.setAttribute('data-plegable', 'si'); p.setAttribute('data-abierta', abierta ? 'si' : 'no');
    p.setAttribute('role', 'button'); p.setAttribute('tabindex', '0'); p.setAttribute('aria-expanded', abierta ? 'true' : 'false');
    const marca = doc.createElement('span'); marca.className = 'ti-ver-mas'; marca.setAttribute('aria-hidden', 'true'); marca.textContent = abierta ? T.verMenos : T.verMas;
    const alternar = (ev) => { ev?.preventDefault?.(); if (desplegadas.has(ref)) desplegadas.delete(ref); else desplegadas.add(ref); render(); };
    p.addEventListener('click', alternar);
    p.addEventListener('keydown', (ev) => { if (ev?.key === 'Enter' || ev?.key === ' ') alternar(ev); });
    const caja = doc.createElement('div'); caja.className = 'ti-descripcion-caja'; caja.append(p, marca);
    marca.addEventListener('click', alternar);
    // Si el texto cabe entero en sus 3 líneas, no hace falta «ver más» (se mide ya en pantalla; sin medidas —pruebas— se deja)
    const raf = doc.defaultView?.requestAnimationFrame;
    if (!abierta && typeof raf === 'function') raf(() => {
      if (p.isConnected && p.clientHeight > 0 && p.scrollHeight <= p.clientHeight + 1) { marca.hidden = true; p.setAttribute('data-plegable', 'cabe'); p.removeAttribute('role'); p.removeAttribute('tabindex'); }
    });
    return caja;
  }

  function boton(accion, texto, fn, desactivado = false, titulo = '') {
    const b = doc.createElement('button'); b.type = 'button'; b.setAttribute('type', 'button'); b.setAttribute('data-accion', accion);
    b.textContent = texto; b.disabled = desactivado; if (desactivado) b.setAttribute('disabled', 'disabled');
    if (titulo) b.setAttribute('title', titulo); b.addEventListener('click', fn); return b;
  }

  async function cambiarEquipo(ref, estabaPuesto) {
    if (procesandoEquipo || procesando) return;
    procesandoEquipo = true; cambioEquipo = null; avisoEquipo = ''; render();
    try {
      const res = await controlador.equiparEnPueblo?.(opciones.libroId, heroeId, ref, !estabaPuesto);
      if (!res?.ok) {
        avisoEquipo = res?.texto || T.errorEquipo;
      } else {
        personajes = personajes.map((personaje) => (
          (Array.isArray(res.personajes) ? res.personajes.find((nuevo) => nuevo?.id === personaje.id) : null)
          ?? (personaje.id === heroeId ? (res.personaje ?? personaje) : personaje)
        ));
        cambioEquipo = { cambios: Array.isArray(res.cambios) ? res.cambios : [], texto: res.texto || T.equipoCambiado };
        opciones.alActualizar?.(personajes);
      }
    } catch (_) {
      avisoEquipo = T.errorEquipo;
    }
    procesandoEquipo = false; render();
  }

  function render() {
    const pj = actual();
    elemento.replaceChildren();
    const cab = doc.createElement('header'); const h2 = doc.createElement('h2'); h2.textContent = T.titulo;
    const sub = doc.createElement('p'); sub.textContent = T.subtitulo; cab.append(h2, sub); elemento.append(cab);
    if (!pj) { const p = doc.createElement('p'); p.textContent = T.sinHeroes; elemento.append(p); return; }

    const heroes = doc.createElement('div'); heroes.setAttribute('data-zona', 'tiendas-heroes');
    let oroElegido = null;
    for (const h of personajes) {
      const b = boton('elegir-heroe', '', () => { if (h.id !== heroeId) { heroeId = h.id; cesta = cestaVacia(); aviso = ''; cambioEquipo = null; avisoEquipo = ''; render(); } });
      b.setAttribute('data-heroe', h.id); b.setAttribute('aria-pressed', h.id === heroeId ? 'true' : 'false');
      const nom = doc.createElement('strong'); nom.textContent = h.nombre || 'Héroe';
      const oro = doc.createElement('span'); oro.setAttribute('data-campo', 'oro-heroe'); oro.setAttribute('data-valor', String(numero(h.oro))); oro.textContent = String(numero(h.oro));
      if (h.id === heroeId) oroElegido = oro;
      b.append(nom, oro, moneda()); heroes.append(b);
    }
    elemento.append(heroes);

    const cuerpo = doc.createElement('div'); cuerpo.className = 'tiendas-columnas';
    const catalogoZona = doc.createElement('div'); catalogoZona.setAttribute('data-zona', 'tiendas-catalogo');
    tiendas.forEach((t) => {
      const det = doc.createElement('details'); det.setAttribute('data-tienda', t.id);
      const tiendaAbierta = tiendasAbiertas.has(t.id);
      det.open = tiendaAbierta;
      if (tiendaAbierta) det.setAttribute('open', ''); else det.removeAttribute('open');
      det.addEventListener('toggle', () => { if (det.open) tiendasAbiertas.add(t.id); else tiendasAbiertas.delete(t.id); });
      const sum = doc.createElement('summary');
      // P3: dentro de un sitio del pueblo la imagen ya está en su cabecera; aquí no se repite
      const url = typeof opciones.soloTienda === 'string' ? null : grafico(t.grafico || `tienda.${t.id}`);
      if (url) { const img = doc.createElement('img'); img.setAttribute('data-grafico', t.grafico || `tienda.${t.id}`); img.setAttribute('src', url); img.setAttribute('alt', ''); img.addEventListener('error', () => { img.hidden = true; }); sum.append(img); }
      const titulo = doc.createElement('strong'); titulo.textContent = t.nombre; const lema = doc.createElement('span'); lema.textContent = t.lema || ''; sum.append(titulo, lema); det.append(sum);
      for (const sec of t.secciones) {
        const claveSeccion = `${t.id}:${sec.categoria}`;
        const contieneCesta = sec.articulos.some((a) => (cesta.compras?.[a.ref] ?? 0) > 0);
        if (contieneCesta) seccionesAbiertas.add(claveSeccion);
        const abierta = contieneCesta || seccionesAbiertas.has(claveSeccion);
        const s = doc.createElement('section'); s.setAttribute('data-seccion', sec.categoria); const h4 = doc.createElement('h4');
        const plegar = boton('plegar-seccion', `${abierta ? '▾' : '▸'} ${sec.nombre} · ${sec.articulos.length}`, () => {
          if (contieneCesta) return;
          if (seccionesAbiertas.has(claveSeccion)) seccionesAbiertas.delete(claveSeccion); else seccionesAbiertas.add(claveSeccion);
          render();
        });
        const etiquetaPlegar = plegar.textContent; plegar.textContent = ''; const minis = doc.createElement('span'); minis.className = 'ti-seccion-minis';
        for (const articulo of sec.articulos.slice(0, 3)) minis.append(...imagenConRespaldo(doc, mini(articulo.miniatura || articulo.ref), articulo.nombre, 'data-miniatura-seccion'));
        const etiqueta = doc.createElement('span'); etiqueta.textContent = etiquetaPlegar; plegar.append(minis, etiqueta);
        plegar.setAttribute('aria-expanded', abierta ? 'true' : 'false'); h4.append(plegar);
        const ul = doc.createElement('ul');
        ul.hidden = !abierta; if (!abierta) ul.setAttribute('hidden', '');
        for (const a of sec.articulos) {
          const uso = puedeUsar(pj, a.ref, catalogo); const li = doc.createElement('li'); li.setAttribute('data-articulo', a.ref); li.setAttribute('data-disponible', uso.puede ? 'si' : 'no');
          li.append(...imagenConRespaldo(doc, mini(a.miniatura || a.ref), a.nombre, 'data-miniatura'));
          const info = doc.createElement('div'); info.className = 'ti-info';
          const n = doc.createElement('strong'); n.textContent = a.nombre; const desc = descripcionPlegable(a.ref, a.texto || '');
          const precio = doc.createElement('span'); precio.setAttribute('data-campo', 'precio'); precio.setAttribute('data-valor', String(a.precio)); precio.textContent = String(a.precio); precio.append(moneda());
          const cant = doc.createElement('span'); cant.setAttribute('data-campo', 'cantidad-compra'); cant.textContent = String(cesta.compras?.[a.ref] ?? 0);
          const mas = boton('comprar-mas', '＋', () => { cesta = cambiarCompra(cesta, a.ref, 1); render(); }, !uso.puede, uso.texto || '');
          info.append(n, precio, desc); const acciones = doc.createElement('div'); acciones.className = 'ti-acciones';
          if ((cesta.compras?.[a.ref] ?? 0) > 0) acciones.append(boton('comprar-menos', '−', () => { cesta = cambiarCompra(cesta, a.ref, -1); render(); }));
          acciones.append(cant, mas); li.append(info, acciones);
          if (!uso.puede) { const m = doc.createElement('p'); m.setAttribute('data-campo', 'motivo'); m.textContent = uso.texto || T.noPuedeUsar(pj.nombre, a.nombre); li.append(m); }
          ul.append(li);
        }
        s.append(h4, ul); det.append(s);
      }
      catalogoZona.append(det);
    });
    const disponibles = vendibles(pj, catalogo)
      .map((a) => ({ ...a, enCesta: cesta.ventas?.[a.ref] ?? 0, queda: Math.max(0, numero(a.cantidad) - (cesta.ventas?.[a.ref] ?? 0)) }))
      .filter((a) => a.queda > 0);
    const vender = doc.createElement('details'); vender.setAttribute('data-zona', 'tiendas-vender');
    const abrirVender = venderAbierto || Object.values(cesta.ventas ?? {}).some((n) => n > 0);
    vender.open = abrirVender;
    if (abrirVender) vender.setAttribute('open', ''); else vender.removeAttribute('open');
    vender.addEventListener('toggle', () => { venderAbierto = Boolean(vender.open); });
    const vs = doc.createElement('summary'); const urlBolsa = grafico('icono.bolsa_oro');
    if (urlBolsa) { const img = doc.createElement('img'); img.setAttribute('data-grafico', 'icono.bolsa_oro'); img.setAttribute('src', urlBolsa); img.setAttribute('alt', ''); img.addEventListener('error', () => { img.hidden = true; }); vs.append(img); }
    const textoVender = doc.createElement('strong'); textoVender.textContent = T.vender;
    const cantidadVendibles = doc.createElement('span'); cantidadVendibles.setAttribute('data-campo', 'cantidad-vendibles'); cantidadVendibles.textContent = String(disponibles.reduce((total, a) => total + a.queda, 0));
    vs.append(textoVender, cantidadVendibles); vender.append(vs);
    if (!disponibles.length) { const p = doc.createElement('p'); p.textContent = T.vacioVender; vender.append(p); }
    else { const ul = doc.createElement('ul'); for (const a of disponibles) {
      const li = doc.createElement('li'); li.setAttribute('data-venta', a.ref); li.append(...imagenConRespaldo(doc, mini(a.miniatura || a.ref), a.nombre, 'data-miniatura'));
      const info = doc.createElement('div'); info.className = 'ti-info'; const n = doc.createElement('strong'); n.textContent = a.nombre; const tiene = doc.createElement('span'); tiene.className = 'ti-descripcion'; tiene.textContent = T.tienes(a.queda);
      const pr = doc.createElement('span'); pr.setAttribute('data-campo', 'precio-venta'); pr.setAttribute('data-valor', String(a.precio)); pr.textContent = String(a.precio); pr.append(moneda());
      const cv = doc.createElement('span'); cv.setAttribute('data-campo', 'cantidad-venta'); cv.textContent = String(a.enCesta);
      info.append(n, pr, tiene); const acciones = doc.createElement('div'); acciones.className = 'ti-acciones';
      if (a.enCesta > 0) acciones.append(boton('vender-menos', '−', () => { cesta = cambiarVenta(cesta, a.ref, -1, pj, catalogo); render(); }));
      acciones.append(cv, boton('vender-mas', '＋', () => { cesta = cambiarVenta(cesta, a.ref, 1, pj, catalogo); render(); }, a.queda <= 0)); li.append(info, acciones);
      if (a.equipado) { const e = doc.createElement('em'); e.textContent = T.puesto; li.append(e); } ul.append(li);
    } vender.append(ul); }
    catalogoZona.append(vender); cuerpo.append(catalogoZona);

    const balance = calcularCesta(pj, cesta, catalogo); const sim = simularCesta(pj, cesta, catalogo);
    const aside = doc.createElement('aside'); aside.setAttribute('data-zona', 'tiendas-cesta');
    aside.append(dibujarCarta(doc, datosDeCarta(sim.personaje, catalogo), { urlImagen: urlImagenCatalogo }));
    const cambios = doc.createElement('div'); cambios.setAttribute('data-zona', 'cifras-cambian');
    for (const c of sim.cambios) { const d = doc.createElement('span'); d.setAttribute('data-cifra', c.clave); d.setAttribute('data-sentido', c.sentido); d.textContent = `${T.cifras[c.clave] || c.clave}: ${c.antes} → ${c.despues} ${c.sentido === 'sube' ? '▲' : '▼'}`; cambios.append(d); } aside.append(cambios);
    const inventario = doc.createElement('section'); inventario.setAttribute('data-zona', 'inventario'); inventario.className = 'ti-inventario'; inventario.setAttribute('title', T.ayudaInventario);
    const tituloInventario = doc.createElement('h3'); tituloInventario.textContent = T.inventario; tituloInventario.setAttribute('title', T.ayudaInventario); inventario.append(tituloInventario);
    for (const fila of inventarioDeHeroe(pj, catalogo)) {
      const item = doc.createElement('div'); item.setAttribute('data-inventario', fila.ref); item.className = 'ti-inventario-fila';
      const nombre = doc.createElement('strong'); nombre.textContent = `${fila.nombre}${fila.cantidad > 1 ? ` ×${fila.cantidad}` : ''}`;
      const estadoPieza = doc.createElement('span'); estadoPieza.className = 'ti-inventario-estado'; estadoPieza.setAttribute('data-puesto', fila.puesto ? 'si' : 'no'); estadoPieza.textContent = fila.puesto ? T.loLlevaPuesto : T.enMochila;
      item.append(nombre, estadoPieza);
      if (fila.sePuedePoner) {
        const accion = boton('poner-quitar', fila.puesto ? T.quitarselo : T.ponerselo, () => cambiarEquipo(fila.ref, fila.puesto), procesandoEquipo, T.ayudaInventario);
        accion.setAttribute('data-ref', fila.ref); accion.setAttribute('data-puesto', fila.puesto ? 'si' : 'no'); item.append(accion);
      }
      inventario.append(item);
    }
    aside.append(inventario);
    if (cambioEquipo) {
      const zonaCambio = doc.createElement('div'); zonaCambio.setAttribute('data-zona', 'cambio-equipo'); zonaCambio.setAttribute('role', 'status');
      if (cambioEquipo.cambios.length) for (const cambio of cambioEquipo.cambios) {
        const linea = doc.createElement('p'); linea.setAttribute('data-sentido', cambio.sentido);
        linea.textContent = `${T.cifras[cambio.clave] || cambio.clave}: ${cambio.antes} → ${cambio.despues} ${cambio.sentido === 'sube' ? '▲' : '▼'} (${cambio.por})`;
        zonaCambio.append(linea);
      } else zonaCambio.textContent = cambioEquipo.texto;
      aside.append(zonaCambio);
    }
    if (avisoEquipo) { const zonaAviso = doc.createElement('div'); zonaAviso.setAttribute('data-zona', 'aviso-equipo'); zonaAviso.setAttribute('role', 'status'); zonaAviso.textContent = avisoEquipo; aside.append(zonaAviso); }
    const lineas = doc.createElement('ul'); for (const l of balance.lineas) {
      const li = doc.createElement('li'); li.setAttribute('data-linea', l.tipo); li.setAttribute('data-ref', l.ref);
      const ln = doc.createElement('span'); ln.className = 'ti-linea-nombre'; ln.textContent = `${l.nombre} ×${l.cantidad}`;
      const importe = doc.createElement('span'); importe.className = 'ti-linea-importe'; importe.textContent = `${l.tipo === 'compra' ? '−' : '+'}${l.total}`;
      li.append(ln, importe);
      if (l.tipo === 'venta') {
        const deshacer = boton('deshacer-venta', T.deshacerVenta, () => { cesta = cambiarVenta(cesta, l.ref, -1, pj, catalogo); render(); }, false, T.deshacerVentaTitulo);
        deshacer.setAttribute('data-ref', l.ref);
        li.append(deshacer);
      }
      lineas.append(li);
    } aside.append(lineas);
    const bal = doc.createElement('div'); bal.setAttribute('data-campo', 'balance'); bal.setAttribute('data-estado', balance.vacia ? 'vacia' : balance.alcanza ? 'alcanza' : 'falta'); bal.textContent = T.balance(balance.oroAntes, balance.oroDespues); bal.append(moneda()); aside.append(bal);
    const motivoCorto = balance.vacia ? T.cestaVacia : !balance.alcanza ? T.falta(balance.falta) : '';
    const motivo = doc.createElement('p'); motivo.setAttribute('data-campo', 'motivo-confirmar'); motivo.textContent = motivoCorto;
    let confirmar; let confirmarRapido;
    const confirmarCompra = async (origen) => {
      if (procesando || balance.vacia || !balance.alcanza) return; procesando = true;
      for (const b of [confirmar, confirmarRapido]) { if (b) { b.disabled = true; b.setAttribute('disabled', 'disabled'); } }
      const res = await controlador.comprarYVender?.(opciones.libroId, heroeId, cesta);
      if (!res?.ok) { procesando = false; aviso = T.error(res?.texto); render(); return; }
      const nombres = (tipo) => balance.lineas.filter((l) => l.tipo === tipo).map((l) => l.nombre);
      aviso = T.hecho(nombres('compra'), nombres('venta'), res.resumen?.oroDespues ?? res.personaje?.oro);
      // 15/12/2026: el controlador devuelve TODOS los héroes de la campaña (también caídos y repetidos); en la tienda
      // solo siguen los que entraron (los activos que le pasó el pueblo). Antes aparecían caídos y Syrus repetidos.
      cesta = cestaVacia(); personajes = personajes.map((p) => (Array.isArray(res.personajes) ? res.personajes.find((n) => n?.id === p.id) : null) ?? (p.id === heroeId ? (res.personaje ?? p) : p));
      const primeraCompra = balance.lineas.find((l) => l.tipo === 'compra');
      const filaCompra = primeraCompra ? Array.from(elemento.querySelectorAll?.('[data-articulo]') ?? []).find((n) => n.getAttribute?.('data-articulo') === primeraCompra.ref) : null;
      await animarVenta(doc, { seccion: elemento, oro: oroElegido, origen, botones: [confirmar, confirmarRapido], origenObjeto: filaCompra, destinoObjeto: aside }, { ...balance, articulo: primeraCompra ? { nombre: primeraCompra.nombre, url: mini(primeraCompra.ref) } : null, oroDespues: res.resumen?.oroDespues ?? res.personaje?.oro, urlGrafico: opciones.urlGrafico });
      procesando = false; opciones.alActualizar?.(personajes); render();
    };
    confirmar = boton('confirmar-cesta', procesando ? T.confirmando : T.confirmar, (evento) => confirmarCompra(evento?.currentTarget ?? confirmar), procesando || balance.vacia || !balance.alcanza);
    aside.append(motivo, confirmar, boton('vaciar-cesta', T.vaciar, () => { cesta = cestaVacia(); render(); }, balance.vacia || procesando));
    cuerpo.append(aside); elemento.append(cuerpo);

    const barra = doc.createElement('div'); barra.setAttribute('data-zona', 'cesta-barra'); barra.setAttribute('data-estado', balance.vacia ? 'vacia' : 'activa');
    const totalArticulos = balance.lineas.reduce((total, linea) => total + numero(linea.cantidad), 0);
    const cuentaBarra = doc.createElement('strong'); cuentaBarra.setAttribute('data-campo', 'barra-articulos'); cuentaBarra.textContent = T.articulosEnCesta(totalArticulos);
    const balanceBarra = doc.createElement('span'); balanceBarra.setAttribute('data-campo', 'barra-balance'); balanceBarra.setAttribute('data-estado', balance.vacia ? 'vacia' : balance.alcanza ? 'alcanza' : 'falta'); balanceBarra.textContent = T.balance(balance.oroAntes, balance.oroDespues); balanceBarra.append(moneda());
    const accionesBarra = doc.createElement('div'); accionesBarra.className = 'ti-barra-acciones';
    const verCesta = boton('ver-cesta', T.verCesta, () => {
      const reducir = doc?.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
      aside.scrollIntoView?.(reducir ? { block: 'start' } : { behavior: 'smooth', block: 'start' });
    });
    confirmarRapido = boton('confirmar-rapido', procesando ? T.confirmando : T.confirmar, (evento) => confirmarCompra(evento?.currentTarget ?? confirmarRapido), procesando || balance.vacia || !balance.alcanza, motivoCorto);
    accionesBarra.append(verCesta, confirmarRapido); barra.append(cuentaBarra, balanceBarra, accionesBarra);
    if (motivoCorto) { const razon = doc.createElement('span'); razon.setAttribute('data-campo', 'motivo-confirmar-rapido'); razon.textContent = motivoCorto; barra.append(razon); }
    elemento.append(barra);
    const avisos = doc.createElement('div'); avisos.setAttribute('data-zona', 'tiendas-avisos'); avisos.setAttribute('role', 'status'); avisos.textContent = aviso; elemento.append(avisos);
  }
  render();
  return { elemento, actualizar(nuevos) { personajes = Array.isArray(nuevos) ? nuevos : personajes; if (!personajes.some((p) => p.id === heroeId)) heroeId = personajes[0]?.id ?? ''; render(); }, desmontar() { elemento.replaceChildren(); } };
}
