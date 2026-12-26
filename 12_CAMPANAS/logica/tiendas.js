/** Lógica pura de tiendas y cesta; el catálogo decide todo lo ofrecido. */
import { aplicarOp, claseAdmite, seAprende, esVendible, precioDeVenta, recalcular } from '../../06_PERSONAJES/index.js';

const CAMBIABLES = ['ataque', 'defensa', 'movimiento', 'pc', 'pm'];
const titulo = (id) => { const s = String(id ?? '').replaceAll('_', ' '); return s ? s[0].toUpperCase() + s.slice(1) : ''; };
const numero = (v) => Number.isFinite(v) ? v : 0;
const unidades = (p) => Number.isInteger(p?.cantidad) && p.cantidad > 0 ? p.cantidad : 1;
const lineasOp = (grupo) => Object.entries(grupo).map(([ref, cantidad]) => ({ ref, cantidad }));

function normalizar(cesta) {
  const grupo = (v) => Object.fromEntries(Object.entries(v && typeof v === 'object' ? v : {})
    .filter(([ref, n]) => ref && Number.isInteger(n) && n > 0).sort(([a], [b]) => a.localeCompare(b)));
  return { compras: grupo(cesta?.compras), ventas: grupo(cesta?.ventas) };
}

function rechazoDe(resultado) {
  return resultado?.rechazo ?? (resultado?.eventos ?? []).find((e) => e?.tipo === 'accion_rechazada')?.motivo ?? null;
}

const TEXTOS = {
  articulo_no_disponible: 'El artículo no está disponible.', articulo_no_vendible: 'El artículo no se puede vender.',
  objeto_no_poseido: 'No tienes ese artículo o no tienes tantas unidades.', valor_fuera_de_rango: 'La cantidad indicada no es válida.',
  personaje_invalido: 'El personaje no es válido.', personaje_muerto: 'El personaje está muerto.',
  fuera_de_fase: 'No se puede comerciar en esta fase.', oro_insuficiente: 'No hay oro suficiente.', no_puede_aprender: 'Este héroe no puede aprender hechizos.', ya_aprendido: 'Este héroe ya se sabe ese hechizo.',
};
const fallo = (motivo) => ({ ok: false, motivo, texto: TEXTOS[motivo] ?? 'No se ha podido completar la operación.' });

function cifras(personaje, catalogo) {
  const a = recalcular(personaje, catalogo)?.caracteristicas?.actuales ?? {};
  return { ataque: numero(a.ataque_dados), defensa: numero(a.defensa_dados), movimiento: numero(a.movimiento_dados),
    pc: numero(a.pc), pc_max: numero(a.pc_max), pm: numero(a.pm), pm_max: numero(a.pm_max) };
}

function inventario(personaje) {
  const mapa = new Map();
  for (const p of personaje?.equipo ?? []) if (typeof p?.ref === 'string') mapa.set(p.ref, (mapa.get(p.ref) ?? 0) + unidades(p));
  return mapa;
}

export { seAprende };

export function hayTiendas(catalogo) { return Object.values(catalogo?.equipo ?? {}).some(esVendible); }

export function seVendeEn(entrada, campana) {
  return entrada?.ambito_venta !== 'campana'
    || (typeof campana === 'string' && Array.isArray(entrada.campanas) && entrada.campanas.includes(campana));
}

export function listarTiendas(catalogo, datos = {}, opciones = {}) {
  const mapa = new Map();
  const filtrarCampana = Object.prototype.hasOwnProperty.call(opciones, 'campana');
  for (const [ref, e] of Object.entries(catalogo?.equipo ?? {})) {
    if (!esVendible(e) || (Array.isArray(e.sistemas) && !e.sistemas.includes('deshero'))) continue;
    if (filtrarCampana && !seVendeEn(e, opciones.campana)) continue;
    const tienda = String(e.tienda); const categoria = String(e.categoria ?? '');
    if (!categoria) continue;
    if (!mapa.has(tienda)) mapa.set(tienda, new Map());
    if (!mapa.get(tienda).has(categoria)) mapa.get(tienda).set(categoria, []);
    mapa.get(tienda).get(categoria).push({ ref, nombre: e.nombre ?? titulo(ref), precio: e.coste_oro, categoria,
      texto: e.texto_carta ?? '', miniatura: e.miniatura ?? null, expansion: e.expansion ?? null });
  }
  return [...mapa.entries()].map(([id, cats]) => {
    const meta = datos?.tiendas?.[id] ?? {};
    const secciones = [...cats.entries()].map(([categoria, articulos]) => {
      const m = datos?.categorias?.[categoria] ?? {};
      articulos.sort((a, b) => a.precio - b.precio || a.nombre.localeCompare(b.nombre) || a.ref.localeCompare(b.ref));
      return { categoria, nombre: m.nombre ?? titulo(categoria), orden: Number.isFinite(m.orden) ? m.orden : 1000, articulos };
    }).sort((a, b) => a.orden - b.orden || a.categoria.localeCompare(b.categoria));
    return { id, nombre: meta.nombre ?? titulo(id), lema: meta.lema ?? '', grafico: meta.grafico ?? null,
      orden: Number.isFinite(meta.orden) ? meta.orden : 1000, secciones };
  }).sort((a, b) => a.orden - b.orden || a.id.localeCompare(b.id));
}

export function puedeUsar(personaje, ref, catalogo) {
  const e = catalogo?.equipo?.[ref];
  if (seAprende(e) && (personaje?.hechizos ?? []).some((h) => h?.ref === ref)) {
    return { puede: false, motivo: 'ya_aprendido', texto: `${personaje?.nombre || 'Este héroe'} ya se sabe este hechizo.` };
  }
  if (!e || claseAdmite(personaje, ref, catalogo)) return { puede: true };
  if (seAprende(e)) return { puede: false, motivo: 'clase', texto: `${personaje?.nombre || 'Este héroe'} no puede aprender hechizos.` };
  return { puede: false, motivo: 'clase', texto: `${personaje?.nombre || 'Este héroe'} no puede usar ${e.nombre || 'este artículo'}: su clase no lo permite.` };
}

export function vendibles(personaje, catalogo) {
  const mapa = new Map();
  for (const p of personaje?.equipo ?? []) {
    const e = catalogo?.equipo?.[p?.ref]; if (!esVendible(e)) continue;
    const v = mapa.get(p.ref) ?? { ref: p.ref, nombre: e.nombre ?? titulo(p.ref), cantidad: 0,
      precio: precioDeVenta(e), equipado: false, miniatura: e.miniatura ?? null };
    v.cantidad += unidades(p); v.equipado ||= p.equipado === true; mapa.set(p.ref, v);
  }
  return [...mapa.values()].sort((a, b) => a.nombre.localeCompare(b.nombre) || a.ref.localeCompare(b.ref));
}

export function cestaVacia() { return { compras: {}, ventas: {} }; }
export function vaciarCesta() { return cestaVacia(); }
export function cestaEstaVacia(cesta) { const c = normalizar(cesta); return !Object.keys(c.compras).length && !Object.keys(c.ventas).length; }

export function cambiarCompra(cesta, ref, delta) {
  const c = normalizar(cesta); const n = Math.max(0, Math.min(99, (c.compras[ref] ?? 0) + (Number.isInteger(delta) ? delta : 0)));
  if (n) c.compras[ref] = n; else delete c.compras[ref]; return c;
}

export function cambiarVenta(cesta, ref, delta, personaje, catalogo) {
  const c = normalizar(cesta); const max = vendibles(personaje, catalogo).find((v) => v.ref === ref)?.cantidad ?? 0;
  const n = Math.max(0, Math.min(max, (c.ventas[ref] ?? 0) + (Number.isInteger(delta) ? delta : 0)));
  if (n) c.ventas[ref] = n; else delete c.ventas[ref]; return c;
}

export function calcularCesta(personaje, cesta, catalogo) {
  const c = normalizar(cesta); const lineas = []; let gastos = 0; let ingresos = 0;
  for (const [ref, cantidad] of Object.entries(c.compras)) { const e = catalogo?.equipo?.[ref]; const unitario = esVendible(e) ? e.coste_oro : 0;
    const total = unitario * cantidad; gastos += total; lineas.push({ tipo: 'compra', ref, nombre: e?.nombre ?? titulo(ref), cantidad, unitario, total }); }
  for (const [ref, cantidad] of Object.entries(c.ventas)) { const e = catalogo?.equipo?.[ref]; const unitario = precioDeVenta(e) ?? 0;
    const total = unitario * cantidad; ingresos += total; lineas.push({ tipo: 'venta', ref, nombre: e?.nombre ?? titulo(ref), cantidad, unitario, total }); }
  const oroAntes = numero(personaje?.oro); const oroDespues = oroAntes - gastos + ingresos; const alcanza = oroDespues >= 0;
  return { oroAntes, gastos, ingresos, oroDespues, alcanza, vacia: cestaEstaVacia(c), falta: alcanza ? 0 : -oroDespues, lineas };
}

export function simularCesta(personaje, cesta, catalogo) {
  const c = normalizar(cesta); const balance = calcularCesta(personaje, c, catalogo); let p = structuredClone(personaje);
  const ventas = lineasOp(c.ventas); const compras = lineasOp(c.compras);
  if (ventas.length) { const r = aplicarOp(p, { tipo: 'vender', articulos: ventas }, catalogo, {}); if (!rechazoDe(r)) p = r.personaje; }
  if (compras.length) { if (numero(p.oro) < balance.gastos) p.oro = balance.gastos;
    const r = aplicarOp(p, { tipo: 'comprar', articulos: compras }, catalogo, {}); if (!rechazoDe(r)) p = r.personaje; }
  p.oro = balance.oroDespues; p = recalcular(p, catalogo);
  const antes = cifras(personaje, catalogo); const despues = cifras(p, catalogo);
  const cambios = CAMBIABLES.filter((k) => antes[k] !== despues[k]).map((clave) => ({ clave, antes: antes[clave], despues: despues[clave],
    sentido: despues[clave] > antes[clave] ? 'sube' : despues[clave] < antes[clave] ? 'baja' : 'igual' }));
  const a = inventario(personaje); const d = inventario(p);
  return { ok: true, personaje: p, antes, despues, cambios,
    nuevos: [...d.keys()].filter((ref) => !a.has(ref)).sort(), quitados: [...a.keys()].filter((ref) => !d.has(ref)).sort() };
}

export function aplicarCesta(personaje, cesta, catalogo, { fecha, campana } = {}) {
  const c = normalizar(cesta); if (cestaEstaVacia(c)) return { ok: false, motivo: 'cesta_vacia', texto: 'La cesta está vacía.' };
  const filtrarCampana = Object.prototype.hasOwnProperty.call(arguments[3] ?? {}, 'campana');
  if (filtrarCampana && Object.keys(c.compras).some((ref) => !seVendeEn(catalogo?.equipo?.[ref], campana))) return fallo('articulo_no_disponible');
  const b = calcularCesta(personaje, c, catalogo);
  if (!b.alcanza) return { ok: false, motivo: 'oro_insuficiente', texto: `Te faltan ${b.falta} monedas de oro.` };
  let p = structuredClone(personaje); const eventos = [];
  const ejecutar = (tipo, grupo) => { const articulos = lineasOp(grupo); if (!articulos.length) return null;
    const r = aplicarOp(p, { tipo, articulos }, catalogo, { fecha }); const motivo = rechazoDe(r); if (motivo) return motivo;
    p = r.personaje; eventos.push(...(r.eventos ?? [])); return null; };
  const rv = ejecutar('vender', c.ventas); if (rv) return fallo(rv);
  const rc = ejecutar('comprar', c.compras); if (rc) return fallo(rc);
  return { ok: true, personaje: p, eventos, resumen: { gastos: b.gastos, ingresos: b.ingresos, oroAntes: b.oroAntes, oroDespues: p.oro } };
}
