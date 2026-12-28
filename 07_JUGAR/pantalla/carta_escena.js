import { modeloCartaGenerada, dibujarCartaGenerada, tipoDeCarta } from './carta_generada.js';

const limpio = (v, d = '') => v == null || v === '' || ['undefined', 'null'].includes(String(v)) ? d : String(v);
const numero = (v) => v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v);
const valor = (v) => v == null || v === '' ? null : (numero(v) ?? String(v));
const NOMBRES = { ataque: 'Ataque', defensa: 'Defensa', movimiento: 'Mov', pc: 'PC', pm: 'PM' };

function el(doc, tag, clase, attrs = {}) {
  const nodo = doc.createElement(tag);
  if (clase) nodo.className = clase;
  for (const [k, v] of Object.entries(attrs)) {
    if (v != null) nodo.setAttribute(k, String(v));
  }
  return nodo;
}

function llamar(fn, arg) {
  try { return typeof fn === 'function' ? fn(arg) : null; } catch (_) { return null; }
}

const frase = (opciones, clave, defecto, datos = {}) => String(
  opciones?.frases?.escena?.[clave] ?? opciones?.frases?.interfaz?.[`escena_${clave}`] ?? defecto,
).replace(/\{([a-z_]+)\}/g, (_, k) => limpio(datos[k]));

export function elegirCarta(entrada = {}) {
  const ruta = entrada?.carta || entrada?.imagenes?.carta_anverso || null;
  return ruta && entrada?.carta_estado !== 'pendiente' && !String(ruta).toLowerCase().includes('pendiente')
    ? { tipo: 'real', ruta }
    : { tipo: 'generada', ruta: null };
}

export function modeloCifras(figura = {}, entrada = {}, hoja = null) {
  const heroe = figura.bando === 'heroe' || tipoDeCarta(entrada) === 'heroe';
  const movHoja = numero(hoja?.dados?.movimiento);
  const stats = Array.isArray(entrada?.stats)
    ? entrada.stats.find((x) => x?.id === entrada.stats_vigentes || x?.fuente === entrada.stats_vigentes) || entrada.stats[0]
    : entrada?.stats;
  return {
    ataque: valor(figura.ataque_dados ?? stats?.ataque),
    defensa: valor(figura.defensa_dados ?? stats?.defensa),
    movimiento: heroe ? (movHoja != null && movHoja > 0 ? movHoja : null) : valor(stats?.movimiento),
    pc: valor(figura.pc_despues ?? figura.pc_antes ?? figura.pc),
    pm: valor(figura.pm_despues ?? figura.pm_antes ?? figura.pm),
    pcMax: numero(figura.pc_max),
    pmMax: numero(figura.pm_max),
    movimientoUnidad: heroe ? 'dados' : 'casillas',
  };
}

function chip(doc, clave, cifras, activo, opciones) {
  const v = cifras[clave];
  const maximo = clave === 'pc' ? cifras.pcMax : clave === 'pm' ? cifras.pmMax : null;
  const original = v == null ? '-' : String(v);
  const primerNumero = original.match(/\d+(?:[.,]\d+)?/u)?.[0] || null;
  const base = v == null ? '–' : numero(v) == null ? (primerNumero ? `${primerNumero}*` : '–') : String(v);
  const visible = ['pc', 'pm'].includes(clave) && v != null && maximo != null ? `${base}/${maximo}` : base;
  const nodo = el(doc, 'span', 'escena-cifra', {
    'data-cifra': clave,
    'data-valor': original,
    'data-resalte': activo ? 'true' : 'false',
  });
  let icono = null;
  try { icono = opciones.urlGrafico?.(`icono.${clave}`); } catch (_) { icono = null; }
  const nombre = NOMBRES[clave];
  if (icono) {
    nodo.setAttribute('aria-label', nombre);
    nodo.setAttribute('title', nombre);
  }
  const cabecera = el(doc, 'span', 'escena-cifra-cabecera');
  if (icono) cabecera.append(el(doc, 'img', 'escena-cifra-icono', { src: icono, alt: '', 'aria-hidden': 'true' }));
  const etiqueta = el(doc, 'small', `escena-cifra-etiqueta${icono ? ' visualmente-oculta' : ''}`);
  etiqueta.textContent = nombre;
  cabecera.append(etiqueta);
  nodo.append(cabecera);
  const num = el(doc, 'b', 'escena-cifra-valor');
  num.textContent = visible;
  nodo.append(num);
  const unidadClave = ['ataque', 'defensa'].includes(clave) ? 'dados' : clave === 'movimiento' ? cifras.movimientoUnidad : '';
  if (unidadClave) {
    const unidad = el(doc, 'small', 'escena-cifra-unidad');
    unidad.textContent = frase(opciones, `unidad_${unidadClave}`, unidadClave);
    nodo.append(unidad);
  }
  return nodo;
}

function filaCifras(doc, cifras, resalte, opciones) {
  const fila = el(doc, 'div', 'escena-cifras', { 'data-escena': 'cifras' });
  for (const k of ['ataque', 'defensa', 'movimiento', 'pc', 'pm']) fila.append(chip(doc, k, cifras, resalte === k, opciones));
  return fila;
}

function contenidoCarta(doc, eleccion, entrada, figura, cifras, opciones) {
  if (eleccion.tipo === 'real') {
    const url = llamar(opciones.urlMiniatura, eleccion.ruta);
    const caja = el(doc, 'div', 'escena-carta-real', { 'data-carta': 'real', 'data-carta-tipo': tipoDeCarta(entrada) });
    caja.append(el(doc, 'img', 'escena-carta-entera', {
      src: url || eleccion.ruta,
      alt: `Carta de ${limpio(figura.nombre, 'Figura')}`,
      'data-escena': 'imagen',
    }));
    return caja;
  }
  const modelo = modeloCartaGenerada({
    ...entrada,
    id: entrada?.id || figura.ref || figura.id,
    nombre: entrada?.nombre || figura.nombre,
    tipo: entrada?.tipo || (figura.bando === 'heroe' ? 'heroe' : undefined),
  }, { cifras: { ataque: cifras.ataque, defensa: cifras.defensa, cuerpo: cifras.pc, mente: cifras.pm, movimiento: cifras.movimiento } });
  return dibujarCartaGenerada(doc, modelo, opciones);
}

function ponerInert(ctx, si, visor) {
  for (const nodo of ctx?.raiz?.children || []) {
    if (nodo === visor) continue;
    if (si) nodo.setAttribute?.('inert', '');
    else nodo.removeAttribute?.('inert');
  }
}

export function dibujarCartaEscena(doc, figura = {}, rol, activo, opciones = {}, ctx = {}) {
  const entrada = llamar(opciones.entradaDe, figura.ref) || {};
  // Hasta que se ve el golpe, la carta entera enseña el Cuerpo de antes (28/12/2026: el corazón se adelantaba a los dados).
  const cifras = modeloCifras(ctx.mostrarAntes ? { ...figura, pc_despues: figura.pc_antes ?? figura.pc_despues } : figura, entrada, llamar(opciones.hojaDe, figura.id));
  const resalte = ctx.tipo === 'ataque' && rol === 'atacante' ? 'ataque' : ctx.tipo === 'defensa' && rol === 'defensor' ? 'defensa' : null;
  const antes = numero(figura.pc_antes ?? figura.pc_despues ?? figura.pc) ?? 0;
  const despues = numero(figura.pc_despues ?? figura.pc_antes ?? figura.pc) ?? antes;
  const max = Math.max(1, numero(figura.pc_max) ?? antes ?? 1);
  const articulo = el(doc, 'article', 'escena-carta', {
    'data-escena': rol,
    'data-bando': limpio(figura.bando, 'figura'),
    'data-activo': activo ? 'true' : 'false',
  });
  const nombreFigura = limpio(figura.nombre, 'Figura');
  const eleccion = elegirCarta(entrada);
  const boton = el(doc, 'button', 'escena-abrir-carta', {
    type: 'button',
    'data-accion': 'abrir-carta',
    'aria-label': frase(opciones, 'abrir_carta', 'Ver la carta de {nombre} a pantalla completa', { nombre: nombreFigura }),
  });
  boton.append(contenidoCarta(doc, eleccion, entrada, figura, cifras, opciones));
  articulo.append(boton);
  const nombre = el(doc, 'div', 'escena-carta-nombre', { 'data-escena': 'nombre' });
  nombre.textContent = limpio(figura.nombre, entrada.nombre || 'Figura');
  articulo.append(nombre, filaCifras(doc, cifras, resalte, opciones));
  const fila = el(doc, 'div', 'escena-pc-fila');
  const visiblePc = ctx.mostrarAntes ? antes : despues;
  const pc = el(doc, 'div', 'escena-pc-num', { 'data-escena': 'pc', 'data-pc': visiblePc, 'data-pc-antes': antes, 'data-pc-despues': despues, 'data-pc-max': max });
  pc.textContent = `PC ${visiblePc}/${max}`;
  const barra = el(doc, 'div', 'escena-pc-barra', { 'data-escena': 'barra-pc', role: 'meter', 'aria-valuemin': 0, 'aria-valuemax': max, 'aria-valuenow': visiblePc });
  const relleno = el(doc, 'i', despues < antes ? 'baja' : despues > antes ? 'sube' : '', { 'data-pc-relleno': 'true', style: `width:${Math.max(0, Math.min(100, 100 * visiblePc / max))}%` });
  barra.append(relleno);
  fila.append(pc, barra);
  articulo.append(fila);
  const delta = el(doc, 'div', 'escena-delta', { 'data-escena': 'delta', 'aria-hidden': 'true' });
  delta.textContent = despues === antes ? '' : `${despues > antes ? '+' : '−'}${Math.abs(despues - antes)}`;
  articulo.append(delta);
  const visor = el(doc, 'div', 'escena-visor', { 'data-zona': 'visor-carta', 'data-visor-de': rol, role: 'dialog', 'aria-modal': 'true', 'aria-label': `Carta de ${nombreFigura}`, hidden: '' });
  visor.hidden = true;
  const panel = el(doc, 'div', 'escena-visor-panel');
  const grande = el(doc, 'div', 'escena-visor-carta');
  grande.append(contenidoCarta(doc, eleccion, entrada, figura, cifras, opciones));
  const titulo = el(doc, 'h3');
  titulo.textContent = nombreFigura;
  const cerrar = el(doc, 'button', 'escena-cerrar-carta', { type: 'button', 'data-accion': 'cerrar-carta' });
  cerrar.textContent = frase(opciones, 'cerrar', 'Cerrar');
  panel.append(grande, titulo, filaCifras(doc, cifras, resalte, opciones), cerrar);
  visor.append(panel);
  const cierra = () => {
    visor.hidden = true;
    visor.setAttribute('hidden', '');
    ponerInert(ctx, false, visor);
    articulo.removeAttribute('data-visor-abierto');
  };
  boton.addEventListener('click', () => {
    visor.hidden = false;
    visor.removeAttribute('hidden');
    ponerInert(ctx, true, visor);
    articulo.setAttribute('data-visor-abierto', 'true');
    cerrar.focus?.();
  });
  cerrar.addEventListener('click', cierra);
  visor.addEventListener('click', (evento) => { if (evento.target === visor) cierra(); });
  const teclado = (evento) => { if ((evento.key === 'Escape' || evento.code === 'Escape') && !visor.hidden) { evento.preventDefault?.(); cierra(); } };
  doc.addEventListener?.('keydown', teclado);
  visor.addEventListener('keydown', teclado);
  return { c: articulo, pc, barra, relleno, delta, antes, despues, max, visor };
}
