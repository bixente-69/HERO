// 06_PERSONAJES · equipo_huecos.js
// Hoja de equipo con huecos (23/12/2026, maqueta aprobada por Bixente): el héroe de su carta en grises, un hueco por tipo de
// objeto, las seis cifras con lo que las cambia y la mochila ordenada por tipos. Se arrastra (ratón, o dedo tras mantener pulsado)
// o se toca el objeto y luego el hueco. La usan la hoja de Personajes y la Armería.
// Solo dibuja y pide: qué cabe en cada hueco y qué se quita al ponerlo lo deciden 05_NUCLEO/src/huecos.js y la operación «equipar».

import { objetoLlevable, buscarEntrada, esPermanente } from '../calculo/catalogo.js';
import { claseAdmite } from '../calculo/equipo.js';
import { huecoDe, piezasPuestas, prohibeEscudo } from '../../05_NUCLEO/src/huecos.js';
import { ataquesDeFicha } from '../calculo/ataque_ficha.js';
import { desglose } from '../calculo/desglose.js';
import { textoDesglose } from './carta_vista.js';
import { SIN_NOMBRE_OBJETO } from './textos.js';

export const HUECOS = {
  cabeza: 'Cabeza', hombros: 'Hombros', capa: 'Capa', brazos: 'Brazos', guantes: 'Guantes', anillo1: 'Anillo',
  cuello: 'Cuello', cuerpo: 'Cuerpo', cintura: 'Cinturón', piernas: 'Piernas', pies: 'Pies', anillo2: 'Anillo',
  cerca: 'Arma de cerca', escudo: 'Escudo', lejos: 'A distancia',
};
const IZQUIERDA = ['cabeza', 'hombros', 'capa', 'brazos', 'guantes', 'anillo1'];
const DERECHA = ['cuello', 'cuerpo', 'cintura', 'piernas', 'pies', 'anillo2'];
const ARMAS = ['cerca', 'escudo', 'lejos'];

export const GRUPOS = { arma: 'Armas', armadura: 'Armaduras', ropa: 'Ropa', joya: 'Joyas', hechizo: 'Hechizos', pocion: 'Pociones', otros: 'Otros' };
const GRUPO_DE_HUECO = {
  cerca: 'arma', lejos: 'arma', cabeza: 'armadura', hombros: 'armadura', cuerpo: 'armadura', brazos: 'armadura', guantes: 'armadura',
  piernas: 'armadura', escudo: 'armadura', capa: 'ropa', cintura: 'ropa', pies: 'ropa', anillo: 'joya', cuello: 'joya',
};
const MAGICOS = new Set(['varita', 'vara', 'libro', 'pergamino']);

const tipoDe = (hueco) => (hueco === 'anillo1' || hueco === 'anillo2' ? 'anillo' : hueco);
const cantidadDe = (pieza) => (Number.isInteger(pieza?.cantidad) && pieza.cantidad > 0 ? pieza.cantidad : 1);

/** Grupo de la mochila al que va una entrada del catálogo. */
export function grupoDe(entrada, ref) {
  if (!entrada) return 'otros';
  if (entrada.categoria === 'pocion' || entrada.slot === 'pocion' || /^poci[oó]n$/.test(entrada.subtipo ?? '')) return 'pocion';
  const hueco = huecoDe(entrada, ref);
  if (hueco === 'cuerpo' && entrada.categoria === 'objeto') return 'ropa';
  if (hueco) return GRUPO_DE_HUECO[hueco] ?? 'otros';
  if (entrada.categoria === 'arma' || entrada.slot === 'arma' || entrada.slot === 'baculo') return 'arma';
  if (entrada.slot === 'joya') return 'joya';
  return MAGICOS.has(entrada.slot) ? 'hechizo' : 'otros';
}

/** Lo que lleva puesto por hueco y lo que queda en la mochila. Lo puesto que no cabe en un hueco se enseña en la mochila, sin perderse. */
export function repartirEquipo(personaje, catalogo) {
  const puestos = {};
  const mochila = new Map();
  const guardar = (ref, cantidad) => { if (cantidad > 0) mochila.set(ref, (mochila.get(ref) ?? 0) + cantidad); };
  const equipo = Array.isArray(personaje?.equipo) ? personaje.equipo : [];
  const enHueco = new Set();
  for (const p of piezasPuestas(equipo, (ref) => buscarEntrada(catalogo, ref))) {
    const hueco = p.hueco === 'anillo' ? p.sitio : p.hueco;
    if (hueco && !puestos[hueco]) { puestos[hueco] = p.ref; enHueco.add(p.i); }
  }
  equipo.forEach((pieza, i) => {
    if (typeof pieza?.ref === 'string' && pieza.ref) guardar(pieza.ref, cantidadDe(pieza) - (enHueco.has(i) ? 1 : 0));
  });
  return { puestos, mochila: [...mochila].map(([ref, cantidad]) => ({ ref, cantidad })) };
}

/** Las seis cifras de la hoja: { clave, nombre, base, total, texto }. */
export function cifrasDeHoja(pj, catalogo) {
  const personaje = { ...pj, equipo: Array.isArray(pj?.equipo) ? pj.equipo : [], caracteristicas: { ...pj?.caracteristicas, base: pj?.caracteristicas?.base ?? {}, ajustes: pj?.caracteristicas?.ajustes ?? {} } };
  const partes = desglose(personaje, catalogo);
  const ataques = ataquesDeFicha(personaje, catalogo);
  const deDesglose = (clave) => {
    const [carta, ...resto] = partes[clave]?.partes ?? [];
    return { base: carta?.valor ?? 0, total: partes[clave]?.total ?? 0, partes: resto.filter((p) => p.valor !== 0) };
  };
  const fila = (clave, nombre, d, vacio = '') => ({
    clave, nombre, base: d?.base ?? null, total: d?.total ?? null,
    texto: d ? (textoDesglose(d) || `carta ${d.base}`) : vacio,
  });
  return [
    fila('cerca', 'Ataque de cerca', ataques.cerca),
    fila('lejos', 'Ataque a distancia', ataques.lejos, 'sin arma a distancia'),
    fila('defensa', 'Defensa', deDesglose('defensa_dados')),
    fila('movimiento', 'Movimiento', deDesglose('movimiento_dados')),
    fila('pc', 'Puntos corporales', deDesglose('pc_max')),
    fila('pm', 'Puntos mentales', deDesglose('pm_max')),
  ];
}

export const crearEstadoHuecos = () => ({ de: null, sel: null, hueco: null, filtro: '', antes: null, texto: '', scroll: 0 });

function asegurarEstilos(doc) {
  const head = doc?.head;
  if (!head || Array.from(head.children ?? []).some((n) => n.id === 'equipo-huecos-estilo')) return;
  const link = doc.createElement('link');
  link.setAttribute('rel', 'stylesheet');
  link.id = 'equipo-huecos-estilo';
  link.setAttribute('href', new URL('./equipo_huecos.css', import.meta.url).href);
  head.append(link);
}

/**
 * @param {object} datos { personaje, catalogo, estado (crearEstadoHuecos, lo guarda quien llama), urlImagen(ruta), bloqueo (texto o ''), aviso,
 *   compacta (solo huecos y mochila, para la Armería, que ya enseña la carta y sus cifras) }
 * @param {object} manejadores { onPoner(ref, hueco), onQuitar(ref) }: quien llama aplica el cambio y vuelve a dibujar
 */
export function dibujarHojaEquipo(doc, datos = {}, manejadores = {}) {
  asegurarEstilos(doc);
  const { personaje, catalogo, urlImagen, bloqueo = '' } = datos;
  const estado = datos.estado ?? crearEstadoHuecos();
  if (estado.de !== personaje.id) Object.assign(estado, crearEstadoHuecos(), { de: personaje.id });

  const { puestos, mochila } = repartirEquipo(personaje, catalogo);
  const cifras = cifrasDeHoja(personaje, catalogo);
  const heroe = catalogo?.personajes?.[personaje.heroe_base] ?? {};
  const entradas = new Map();
  const entradaDe = (ref) => {
    if (!entradas.has(ref)) entradas.set(ref, objetoLlevable(catalogo, ref) ?? buscarEntrada(catalogo, ref) ?? catalogo?.hechizos?.[ref] ?? null);
    return entradas.get(ref);
  };
  const nombreDe = (ref) => entradaDe(ref)?.nombre ?? SIN_NOMBRE_OBJETO;
  const esHechizo = (ref) => Boolean(catalogo?.hechizos?.[ref]);
  const tipoObjeto = (ref) => (esHechizo(ref) || !esPermanente(entradaDe(ref)) ? null : huecoDe(entradaDe(ref), ref));
  const puedeUsar = (ref) => esHechizo(ref) || claseAdmite(personaje, ref, catalogo);
  const dondeEsta = (ref) => Object.keys(puestos).find((h) => puestos[h] === ref) ?? null;
  const cabe = (ref, hueco) => tipoObjeto(ref) === tipoDe(hueco) && puedeUsar(ref);

  // La mochila: lo que no lleva puesto y los hechizos que tiene
  const cosas = [
    ...mochila.map((m) => ({ ...m, grupo: grupoDe(entradaDe(m.ref), m.ref) })),
    ...(Array.isArray(personaje.hechizos) ? personaje.hechizos : []).map((h) => ({ ref: h.ref, cantidad: 1, grupo: 'hechizo', usado: h.usado === true })),
  ];
  const orden = (lista) => [...lista].sort((a, b) => Number(!puedeUsar(a.ref)) - Number(!puedeUsar(b.ref)) || nombreDe(a.ref).localeCompare(nombreDe(b.ref), 'es'));

  if (estado.sel && !dondeEsta(estado.sel) && !cosas.some((c) => c.ref === estado.sel)) estado.sel = null;
  // Con la tienda guardando se dibuja con bloqueo y aún sin el cambio: se cuenta cuando ya está hecho
  if (estado.antes && !bloqueo) contarCambio();

  function contarCambio() {
    const { cifras: previas, puestos: huecosAntes } = estado.antes;
    estado.antes = null;
    const ahora = Object.values(puestos), antes = Object.values(huecosAntes);
    const entra = Object.keys(puestos).filter((h) => puestos[h] !== huecosAntes[h] && !antes.includes(puestos[h]));
    const sale = antes.filter((ref) => !ahora.includes(ref));
    if (entra.length === 0 && sale.length === 0) return;
    const frases = entra.map((h) => `${nombreDe(puestos[h])}: ya está en «${HUECOS[h]}».`);
    if (sale.length) frases.push(`${sale.map(nombreDe).join(' y ')} ${sale.length > 1 ? 'van' : 'va'} a la mochila.`);
    for (const c of cifras) {
      const p = previas.find((x) => x.clave === c.clave);
      if (p && p.total !== c.total) frases.push(`${c.nombre}: ${p.total ?? '–'} → ${c.total ?? '–'}.`);
    }
    estado.texto = frases.join(' ');
    // Si lo que vuelve a la mochila no es del grupo que se está mirando, se enseñan todos
    if (estado.filtro && sale.some((ref) => grupoDe(entradaDe(ref), ref) !== estado.filtro)) estado.filtro = '';
  }

  const nodo = (tag, clase, texto) => {
    const n = doc.createElement(tag);
    if (clase) n.className = clase;
    if (texto !== undefined) n.textContent = texto;
    return n;
  };
  const focos = new Map();
  const boton = (clase, foco, al) => {
    const b = nodo('button', clase);
    b.type = 'button';
    b.setAttribute('type', 'button');
    b.addEventListener('click', (ev) => { if (arrastre.mudo) { ev?.preventDefault?.(); return; } al(); });
    if (foco) focos.set(foco, b);
    return b;
  };
  const icono = (tipo) => {
    const n = nodo('span', 'eh-icono');
    n.setAttribute('data-icono', tipo);
    n.setAttribute('aria-hidden', 'true');
    return n;
  };
  function imagen(ref) {
    const e = entradaDe(ref);
    const marco = nodo('span', 'eh-mini');
    const respaldo = nodo('span', 'eh-respaldo', nombreDe(ref).slice(0, 2).toUpperCase());
    const ruta = e?.miniatura && e.miniatura_estado !== 'pendiente' && typeof urlImagen === 'function' ? urlImagen(e.miniatura) : null;
    if (ruta) {
      const img = nodo('img');
      img.setAttribute('src', ruta);
      img.setAttribute('alt', '');
      img.setAttribute('draggable', 'false');
      respaldo.hidden = true;
      marco.classList.add('eh-con-dibujo');
      img.addEventListener('error', () => { img.hidden = true; respaldo.hidden = false; marco.classList.remove('eh-con-dibujo'); });
      marco.append(img);
    }
    marco.append(respaldo);
    return marco;
  }

  function pedir(fn) {
    estado.antes = { cifras, puestos: { ...puestos } };
    estado.texto = '';
    estado.enfocar = true;
    fn();
  }
  const motivo = (ref) => {
    if (bloqueo) return bloqueo;
    if (!puedeUsar(ref)) return `${personaje.nombre} no puede usar ${nombreDe(ref)}.`;
    if (!tipoObjeto(ref)) return `${nombreDe(ref)}: no ocupa hueco, se usa desde la mochila.`;
    return '';
  };
  function poner(ref, hueco) {
    const tipo = tipoObjeto(ref);
    let texto = motivo(ref);
    if (!texto && hueco && tipoDe(hueco) !== tipo) texto = `${nombreDe(ref)} va en «${HUECOS[tipo] ?? HUECOS[`${tipo}1`]}», no en «${HUECOS[hueco]}».`;
    if (!texto && dondeEsta(ref) && !mochila.some((m) => m.ref === ref)) { render(); return; }
    if (texto) { estado.texto = texto; render(); return; }
    estado.sel = ref;
    estado.hueco = null;
    pedir(() => manejadores.onPoner?.(ref, tipo === 'anillo' ? hueco : undefined));
  }
  function quitar(ref) {
    if (bloqueo) { estado.texto = bloqueo; render(); return; }
    estado.hueco = null;
    pedir(() => manejadores.onQuitar?.(ref));
  }

  // ---------- Dibujo ----------
  const raiz = nodo('section', 'eh');
  raiz.setAttribute('data-zona', 'hoja-equipo');
  raiz.setAttribute('aria-label', `Equipo de ${personaje.nombre}`);
  let huecosDom = [], bolsaDom = null;

  function dibujarHueco(h) {
    const ref = puestos[h];
    const tachado = h === 'escudo' && !ref && Boolean(puestos.cerca && prohibeEscudo(entradaDe(puestos.cerca)));
    const b = boton('eh-hueco', `h:${h}`, () => {
      if (estado.sel && !dondeEsta(estado.sel) && (cabe(estado.sel, h) || !ref)) { poner(estado.sel, h); return; }
      if (ref) { estado.sel = estado.sel === ref ? null : ref; estado.hueco = null; } else { estado.sel = null; estado.hueco = estado.hueco === h ? null : h; }
      estado.texto = '';
      render();
    });
    b.setAttribute('data-hueco', h);
    if (ref) b.setAttribute('data-equipo', ref);
    b.setAttribute('data-lleno', ref ? 'si' : 'no');
    b.setAttribute('aria-label', `${HUECOS[h]}: ${ref ? nombreDe(ref) : tachado ? 'libre, pero su arma no deja llevar escudo' : 'libre'}`);
    if (tachado) b.classList.add('eh-tachado');
    if ((ref && ref === estado.sel) || estado.hueco === h) b.classList.add('eh-marcado');
    if (estado.sel && !dondeEsta(estado.sel) && !bloqueo && cabe(estado.sel, h)) b.classList.add('eh-valido');
    const caja = nodo('span', 'eh-caja');
    caja.append(ref ? imagen(ref) : icono(tipoDe(h)));
    b.append(caja, nodo('span', 'eh-rotulo', HUECOS[h]));
    if (ref && !bloqueo) preparar(b, ref);
    huecosDom.push(b);
    return b;
  }

  function dibujarRetrato() {
    const r = nodo('div', 'eh-retrato');
    const clase = String(personaje.clase ?? heroe.clase_hq ?? '').replace(/\s*[(/].*$/, '');
    const cinta = nodo('span', 'eh-cinta', clase);
    cinta.setAttribute('aria-hidden', 'true');
    const ruta = heroe.imagenes?.arte && typeof urlImagen === 'function' ? urlImagen(heroe.imagenes.arte) : null;
    const respaldo = nodo('span', 'eh-retrato-respaldo', personaje.nombre);
    if (clase) r.append(cinta);
    if (ruta) {
      const img = nodo('img');
      img.setAttribute('src', ruta);
      img.setAttribute('alt', `${heroe.nombre ?? personaje.nombre}, dibujo de su carta en grises`);
      img.setAttribute('draggable', 'false');
      respaldo.hidden = true;
      img.addEventListener('error', () => { img.hidden = true; respaldo.hidden = false; });
      r.append(img);
    }
    r.append(respaldo);
    if (clase) r.append(nodo('span', 'eh-cinta eh-cinta-letra', clase));
    return r;
  }

  function dibujarCifras() {
    const dl = nodo('dl', 'eh-cifras');
    for (const c of cifras) {
      const fila = nodo('div');
      fila.setAttribute('data-cifra-hoja', c.clave);
      if (c.total !== null && c.total !== c.base) fila.setAttribute('data-sentido', c.total > c.base ? 'sube' : 'baja');
      const dt = nodo('dt', '', c.nombre);
      dt.append(nodo('span', '', c.texto));
      fila.append(dt, nodo('dd', '', c.total === null ? '–' : String(c.total)));
      dl.append(fila);
    }
    return dl;
  }

  function dibujarDetalle() {
    const pie = nodo('div', 'eh-pie');
    const aviso = nodo('div', 'eh-aviso', datos.aviso || estado.texto || bloqueo);
    aviso.setAttribute('data-zona', 'aviso-hueco');
    aviso.setAttribute('role', 'status');
    aviso.setAttribute('aria-live', 'polite');
    const cerrar = () => {
      const b = boton('eh-boton', 'cerrar', () => { estado.sel = null; estado.hueco = null; estado.texto = ''; render(); });
      b.setAttribute('data-accion', 'cerrar-objeto');
      b.textContent = 'Cerrar';
      return b;
    };
    pie.append(aviso);
    pie.hidden = !aviso.textContent && !estado.sel && !estado.hueco;
    if (!estado.sel && !estado.hueco) return pie;
    const ficha = nodo('div', 'eh-ficha');
    ficha.setAttribute('data-zona', 'ficha-objeto');
    const cuerpo = nodo('div');
    const botones = nodo('div', 'eh-botones');
    if (estado.hueco) {
      const caja = nodo('span', 'eh-caja');
      caja.append(icono(tipoDe(estado.hueco)));
      const sirven = orden(cosas.filter((c) => cabe(c.ref, estado.hueco)));
      cuerpo.append(nodo('h4', '', `${HUECOS[estado.hueco]}, libre`), nodo('p', '', sirven.length ? 'En la mochila hay esto para este hueco:' : 'En la mochila no hay nada para este hueco.'));
      if (!bloqueo) for (const c of sirven) {
        const hueco = estado.hueco;
        const b = boton('eh-boton', `p:${c.ref}`, () => poner(c.ref, hueco));
        b.setAttribute('data-accion', 'ponerselo');
        b.setAttribute('data-ref', c.ref);
        b.textContent = nombreDe(c.ref);
        botones.append(b);
      }
      ficha.append(caja, cuerpo);
    } else {
      const ref = estado.sel, e = entradaDe(ref), puesto = dondeEsta(ref);
      cuerpo.append(nodo('h4', '', nombreDe(ref)), nodo('p', 'eh-texto', e?.texto_carta || e?.efecto || e?.descripcion || 'Su carta no trae texto en el catálogo.'));
      const no = puesto ? '' : motivo(ref);
      if (no && no !== bloqueo && !esHechizo(ref)) cuerpo.append(nodo('p', puedeUsar(ref) ? 'eh-pista' : 'eh-no', puedeUsar(ref) ? 'No ocupa hueco: se usa desde la mochila.' : no));
      if (cosas.find((c) => c.ref === ref)?.usado) cuerpo.append(nodo('p', 'eh-no', 'Gastado en esta misión.'));
      if (!bloqueo && (puesto || !no)) {
        const b = boton('eh-boton eh-principal', 'accion', () => (puesto ? quitar(ref) : poner(ref)));
        b.setAttribute('data-accion', puesto ? 'quitarselo' : 'ponerselo');
        b.setAttribute('data-ref', ref);
        b.textContent = puesto ? 'Quitárselo' : 'Ponérselo';
        botones.append(b);
      }
      ficha.append(imagen(ref), cuerpo);
    }
    botones.append(cerrar());
    cuerpo.append(botones);
    pie.append(ficha);
    return pie;
  }

  function dibujarMochila() {
    const caja = nodo('div', 'eh-mochila');
    caja.setAttribute('data-zona', 'mochila');
    caja.append(nodo('h4', '', 'Mochila'), nodo('p', 'eh-pista', 'Arrastra un objeto a su hueco, o tócalo para ver su carta.'));
    const cuenta = (lista) => lista.reduce((s, c) => s + c.cantidad, 0);
    const hay = Object.keys(GRUPOS).filter((g) => cosas.some((c) => c.grupo === g));
    if (estado.filtro && !hay.includes(estado.filtro)) estado.filtro = '';
    if (hay.length > 1) {
      const filtros = nodo('div', 'eh-filtros');
      filtros.setAttribute('role', 'group');
      filtros.setAttribute('aria-label', 'Ver un tipo de objeto');
      for (const g of ['', ...hay]) {
        const b = boton('eh-boton', `f:${g}`, () => { estado.filtro = g; estado.scroll = 0; render(); });
        b.setAttribute('data-filtro', g || 'todo');
        b.setAttribute('aria-pressed', g === estado.filtro ? 'true' : 'false');
        b.append(doc.createTextNode(`${g ? GRUPOS[g] : 'Todo'} `), nodo('span', '', String(cuenta(g ? cosas.filter((c) => c.grupo === g) : cosas))));
        filtros.append(b);
      }
      caja.append(filtros);
    }
    const bolsa = nodo('div', 'eh-bolsa');
    if (cosas.length === 0) bolsa.append(nodo('p', '', 'La mochila está vacía.'));
    for (const g of hay.filter((x) => !estado.filtro || x === estado.filtro)) {
      const grupo = nodo('section');
      grupo.setAttribute('data-grupo-mochila', g);
      grupo.setAttribute('aria-label', GRUPOS[g]);
      const rejilla = nodo('div', 'eh-rejilla');
      for (const c of orden(cosas.filter((x) => x.grupo === g))) {
        const b = boton('eh-objeto', `o:${c.ref}`, () => { estado.sel = estado.sel === c.ref ? null : c.ref; estado.hueco = null; estado.texto = ''; render(); });
        b.setAttribute(g === 'hechizo' && esHechizo(c.ref) ? 'data-hechizo' : 'data-equipo', c.ref);
        const puede = puedeUsar(c.ref);
        if (!puede) b.classList.add('eh-vedado');
        if (c.usado) b.classList.add('eh-gastado');
        if (c.ref === estado.sel) b.classList.add('eh-marcado');
        if (estado.hueco && cabe(c.ref, estado.hueco)) b.classList.add('eh-valido');
        b.setAttribute('aria-label', `${nombreDe(c.ref)}${c.cantidad > 1 ? `, ${c.cantidad}` : ''}${puede ? '' : ', no puede usarlo'}${c.usado ? ', gastado' : ''}`);
        const foto = nodo('span', 'eh-foto');
        foto.append(imagen(c.ref));
        if (c.cantidad > 1) foto.append(nodo('b', 'eh-cantidad', `×${c.cantidad}`));
        b.append(foto, nodo('span', 'eh-rotulo', nombreDe(c.ref)));
        if (!bloqueo && !esHechizo(c.ref)) preparar(b, c.ref);
        rejilla.append(b);
      }
      grupo.append(nodo('h5', '', GRUPOS[g]), rejilla);
      bolsa.append(grupo);
    }
    bolsa.addEventListener('scroll', () => { estado.scroll = bolsa.scrollTop; });
    caja.append(bolsa);
    bolsaDom = caja;
    caja.bolsa = bolsa;
    return caja;
  }

  function render() {
    const activo = doc.activeElement;
    const foco = [...focos].find(([, n]) => n === activo)?.[0] ?? null;
    focos.clear();
    huecosDom = [];
    const hoja = nodo('div', 'eh-hoja');
    const columnas = nodo('div', 'eh-cuerpo');
    const izquierda = nodo('div', 'eh-columna'), derecha = nodo('div', 'eh-columna'), centro = nodo('div', 'eh-heroe'), armas = nodo('div', 'eh-armas');
    if (datos.compacta) {
      const todos = nodo('div', 'eh-todos');
      todos.append(...[...ARMAS, ...IZQUIERDA, ...DERECHA].map(dibujarHueco));
      hoja.append(todos);
    } else {
      izquierda.append(...IZQUIERDA.map(dibujarHueco));
      centro.append(dibujarRetrato(), dibujarCifras());
      derecha.append(...DERECHA.map(dibujarHueco));
      armas.append(...ARMAS.map(dibujarHueco));
      columnas.append(izquierda, centro, derecha);
      hoja.append(columnas, armas);
    }
    const dentro = nodo('div', 'eh-dentro');
    dentro.append(hoja, dibujarDetalle(), dibujarMochila());
    raiz.replaceChildren(dentro);
    if (bolsaDom?.bolsa) bolsaDom.bolsa.scrollTop = estado.scroll;
    if (foco) (focos.get(foco) ?? focos.get('accion'))?.focus?.({ preventScroll: true });
  }

  // ---------- Arrastre: el ratón al moverse; el dedo, tras mantener pulsado (así se puede desplazar la página) ----------
  const arrastre = { mudo: false };
  function preparar(boton_, ref) {
    boton_.addEventListener('pointerdown', (ev) => {
      if (ev.button || arrastre.actual) return;
      const g = { ref, el: boton_, id: ev.pointerId, x: ev.clientX, y: ev.clientY, x0: ev.clientX, y0: ev.clientY, dedo: ev.pointerType !== 'mouse', activo: false, sobre: null };
      arrastre.actual = g;
      const ventana = doc.defaultView;
      const oyentes = [
        ['pointermove', (e) => { if (e.pointerId === g.id) mover(e); }],
        ['pointerup', (e) => { if (e.pointerId === g.id) soltar(true); }],
        ['pointercancel', (e) => { if (e.pointerId === g.id) soltar(false); }],
        ['touchmove', (e) => { if (g.activo) e.preventDefault(); }, { passive: false }],
        ['contextmenu', (e) => { if (g.dedo) e.preventDefault(); }],
        ['keydown', (e) => { if (e.key === 'Escape' && g.activo) { e.preventDefault(); e.stopPropagation(); soltar(false); } }, true],
      ];
      for (const [tipo, fn, op] of oyentes) ventana.addEventListener(tipo, fn, op);
      const empezar = () => {
        g.activo = true;
        g.vuelo = nodo('div', 'eh eh-vuelo');
        g.vuelo.append(imagen(ref));
        (raiz.closest?.('dialog') ?? doc.body).append(g.vuelo); // un diálogo abierto tapa todo lo que no esté dentro
        boton_.classList.add('eh-origen');
        raiz.classList.add('eh-arrastrando');
        for (const h of huecosDom) h.classList.toggle('eh-valido', cabe(ref, h.getAttribute('data-hueco')));
        if (dondeEsta(ref)) bolsaDom.classList.add('eh-valido');
        colocar();
        const paso = () => {
          if (!g.activo || arrastre.actual !== g) return;
          const v = g.y < 70 ? -9 : g.y > ventana.innerHeight - 70 ? 9 : 0;
          if (v && !g.sobre?.getAttribute('data-hueco')) { (raiz.closest?.('dialog') ?? ventana).scrollBy(0, v); colocar(); }
          ventana.requestAnimationFrame(paso);
        };
        ventana.requestAnimationFrame(paso);
      };
      const buscar = (x, y) => doc.elementFromPoint(x, y)?.closest?.('.eh-hueco, .eh-mochila') ?? null;
      const colocar = () => {
        g.vuelo.style.transform = `translate(${g.x - 36}px, ${g.y - (g.dedo ? 68 : 36)}px)`;
        const n = (g.dedo ? buscar(g.x, g.y - 32) : null) ?? buscar(g.x, g.y);
        g.sobre = n && raiz.contains(n) ? n : null;
        for (const h of huecosDom) h.classList.toggle('eh-sobre', h === g.sobre);
      };
      const mover = (e) => {
        g.x = e.clientX; g.y = e.clientY;
        if (g.activo) { colocar(); return; }
        if (Math.hypot(g.x - g.x0, g.y - g.y0) <= (g.dedo ? 10 : 5)) return;
        if (g.dedo) soltar(false); else empezar();
      };
      const soltar = (vale) => {
        ventana.clearTimeout(g.espera);
        for (const [tipo, fn, op] of oyentes) ventana.removeEventListener(tipo, fn, op);
        arrastre.actual = null;
        if (!g.activo) return;
        g.activo = false;
        g.vuelo.remove();
        raiz.classList.remove('eh-arrastrando');
        // El navegador manda un clic al soltar: ese no cuenta
        arrastre.mudo = true;
        ventana.setTimeout(() => { arrastre.mudo = false; }, 60);
        const destino = vale && raiz.isConnected ? g.sobre : null;
        if (destino?.getAttribute('data-hueco')) poner(ref, destino.getAttribute('data-hueco'));
        else if (destino && dondeEsta(ref) && boton_.getAttribute('data-hueco')) quitar(ref);
        else render();
      };
      if (g.dedo) g.espera = ventana.setTimeout(() => { empezar(); ventana.navigator?.vibrate?.(15); }, 230);
    });
  }

  render();
  // Tras un cambio quien llama dibuja la pieza de nuevo: el foco del teclado sigue en el botón del objeto
  if (estado.enfocar) {
    estado.enfocar = false;
    doc.defaultView?.requestAnimationFrame?.(() => { if (raiz.isConnected && (!doc.activeElement || doc.activeElement === doc.body)) focos.get('accion')?.focus?.({ preventScroll: true }); });
  }
  return raiz;
}
