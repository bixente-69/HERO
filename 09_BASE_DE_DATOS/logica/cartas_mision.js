// Qué cartas hacen falta para una misión o campaña: figuras, héroes (si se piden), hechizos y objetos, sin repetir.
// Módulo puro: recibe las misiones y el catálogo vivo (kit + lo del usuario); la copia de la misión solo completa lo que falte.

const esObjeto = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const lista = (v) => (Array.isArray(v) ? v : []);
const idDe = (v) => (typeof v === 'string' ? v : (esObjeto(v) && typeof (v.id ?? v.ref) === 'string' ? (v.id ?? v.ref) : null));
const entradaDe = (mapa, id) => (esObjeto(mapa) && Object.prototype.hasOwnProperty.call(mapa, id) && esObjeto(mapa[id]) ? mapa[id] : null);
const CIFRAS = ['movimiento', 'ataque', 'defensa', 'cuerpo', 'mente'];
const fichaCompleta = (stats) => esObjeto(stats) && CIFRAS.every((k) => stats[k] !== null && stats[k] !== undefined);
const GRUPOS = ['figuras', 'heroes', 'hechizos', 'objetos'];
// Las figuras traen sus hechizos escritos por su nombre («Miedo (dos veces)»), no por código.
const SUELTAS = new Set(['de', 'del', 'el', 'la', 'en']);
const llano = (s) => String(s).replace(/\([^)]*\)/gu, ' ').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().split(/\s+/u).filter((p) => p && !SUELTAS.has(p)).join(' ');
/** Código del hechizo que se llama así (o tiene ese apodo): primero el de su bando y, antes que un pergamino, el hechizo. */
function hechizoPorNombre(mapas, nombre, bando) {
  const buscado = llano(nombre);
  const halladas = mapas.flatMap((m) => (esObjeto(m) ? Object.entries(m) : []))
    .filter(([, e]) => esObjeto(e) && [e.nombre, ...lista(e.alias)].some((n) => typeof n === 'string' && llano(n) === buscado));
  halladas.sort(([ia, a], [ib, b]) => Number(a.tipo !== bando) - Number(b.tipo !== bando) || Number(ia.includes('pergamino')) - Number(ib.includes('pergamino')));
  return halladas[0]?.[0] ?? null;
}

/** Ids de las figuras de una misión, en orden. El segundo dato dice si hay que avisar cuando no tienen carta. */
function figurasDe(paquete, plan) {
  const dibujos = plan.app?.claves_quest?.monsters;
  const zonas = lista(plan.zonas).flatMap((z) => (esObjeto(z?.contenido) ? [z.contenido.id, ...lista(z.contenido.ids)] : []));
  const aliados = Array.isArray(plan.pnj) ? plan.pnj : [plan.pnj];
  return [
    ...[plan.jefe, ...lista(plan.jefes_extra), ...lista(plan.enemigos)].map((v) => [idDe(v), true]),
    ...lista(paquete.quest?.monsters).map((m) => [typeof m?.kind !== 'string' ? null : (typeof dibujos?.[m.kind] === 'string' ? dibujos[m.kind] : m.kind), true]),
    ...zonas.map((v) => [idDe(v), false]), // en una zona puede haber otras cosas además de figuras
    [idDe(plan.monstruo_errante), true],
    ...aliados.map((v) => [idDe(v), true]),
  ];
}

export function cartasDeMisiones(paquetes, { catalogos = {}, incluirHeroes = false } = {}) {
  const grupos = Object.fromEntries(GRUPOS.map((g) => [g, new Map()]));
  const sinFicha = new Set();
  const resolver = (paquete, catalogo, id) => entradaDe(catalogos?.[catalogo], id) ?? entradaDe(paquete.catalogo?.[catalogo], id);
  const meter = (grupo, catalogo, id, entrada) => {
    const clave = `${catalogo}/${id}`;
    if (!GRUPOS.some((g) => grupos[g].has(clave))) grupos[grupo].set(clave, { catalogo, id, entrada: { ...structuredClone(entrada), id } });
  };
  const anadir = (paquete, grupo, catalogo, valor, avisar = true) => {
    const id = idDe(valor);
    if (!id) return;
    const entrada = resolver(paquete, catalogo, id);
    if (entrada) meter(grupo, catalogo, id, entrada); else if (avisar) sinFicha.add(id);
  };

  const anadirHechizo = (paquete, valor, bando) => {
    const dicho = idDe(valor);
    if (!dicho) return;
    const id = resolver(paquete, 'hechizos', dicho) ? dicho : hechizoPorNombre([catalogos?.hechizos, paquete.catalogo?.hechizos], dicho, bando);
    anadir(paquete, 'hechizos', 'hechizos', id ?? dicho);
  };

  for (const paquete of lista(paquetes)) {
    if (!esObjeto(paquete)) continue;
    const plan = esObjeto(paquete.plan) ? paquete.plan : {};
    for (const [id, avisar] of figurasDe(paquete, plan)) {
      if (!id) continue;
      const catalogo = ['enemigos', 'personajes'].find((c) => resolver(paquete, c, id));
      if (!catalogo) { if (avisar) sinFicha.add(id); continue; }
      const viva = entradaDe(catalogos?.[catalogo], id);
      const deMision = entradaDe(paquete.catalogo?.[catalogo], id);
      const entrada = structuredClone(viva ?? deMision);
      // Igual que al jugar: la ficha diseñada para la misión se conserva mientras el catálogo no tenga las cifras completas.
      if (viva && deMision?._ficha_propia === true && !fichaCompleta(viva.stats)) {
        entrada.stats = structuredClone(deMision.stats);
        entrada._ficha_propia = true;
      }
      meter('figuras', catalogo, id, entrada);
      for (const h of [...lista(entrada.hechizos), ...lista(deMision?.hechizos)]) anadirHechizo(paquete, h, catalogo === 'enemigos' ? 'terror' : 'heroico');
    }
    // En la recompensa van también pistas de la historia, que no son cartas: lo que no es equipo no se avisa.
    for (const o of [...lista(plan.recompensa?.objetos), ...lista(plan.recompensa?.arrastra)]) anadir(paquete, 'objetos', 'equipo', o, false);
    if (incluirHeroes && esObjeto(plan.app?.heroes)) {
      for (const [id, datos] of Object.entries(plan.app.heroes)) {
        anadir(paquete, 'heroes', 'personajes', id);
        for (const o of lista(datos?.equipo)) anadir(paquete, 'objetos', 'equipo', o);
        for (const h of lista(datos?.hechizos)) anadirHechizo(paquete, h, 'heroico');
      }
    }
  }

  return {
    lista: GRUPOS.flatMap((g) => [...grupos[g].values()]),
    resumen: Object.fromEntries(GRUPOS.map((g) => [g, grupos[g].size])),
    sinFicha: [...sinFicha],
  };
}
