const ID = /^[a-z][a-z0-9_]*$/;
const FECHA = /^[0-9]{4}-[0-9]{2}-[0-9]{2}(T[0-9:.]+Z?)?$/;
const SISTEMAS = new Set(['deshero', 'herodes', 'heroquest']);
const ESTADOS = new Set(['activo', 'muerto', 'retirado']);
const ORIGENES = new Set(['inicial', 'tesoro', 'compra', 'recompensa', 'otro']);
const RESULTADOS = new Set(['victoria', 'derrota', 'abandono']);
import { SITIOS_ANILLO } from '../../05_NUCLEO/src/huecos.js';
import { ORIGEN_RE } from './origen.js';

function objeto(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
function clavesExtra(v, permitidas, ruta, errores) {
  if (objeto(v)) for (const k of Object.keys(v)) if (!permitidas.has(k)) errores.push(`${ruta}: clave no permitida ${k}`);
}
function texto(v, ruta, errores, noVacio = false) {
  if (typeof v !== 'string' || (noVacio && v.length < 1)) errores.push(`${ruta}: debe ser texto${noVacio ? ' no vacío' : ''}`);
}
function id(v, ruta, errores) {
  if (typeof v !== 'string' || v.length > 64 || !ID.test(v)) errores.push(`${ruta}: id no válido`);
}
function enteroMin(v, ruta, errores, min = 0) {
  if (!Number.isInteger(v) || v < min) errores.push(`${ruta}: debe ser entero mayor o igual que ${min}`);
}
function fecha(v, ruta, errores) {
  if (typeof v !== 'string' || !FECHA.test(v)) errores.push(`${ruta}: fecha no válida`);
}
function cifras(v, ruta, errores) {
  if (!objeto(v)) { errores.push(`${ruta}: debe ser objeto`); return; }
  for (const [k, valor] of Object.entries(v)) {
    if (k === 'ataque_por_modalidad' && objeto(valor)) {
      for (const [modalidad, dados] of Object.entries(valor)) enteroMin(dados, `${ruta}.${k}.${modalidad}`, errores);
    } else enteroMin(valor, `${ruta}.${k}`, errores);
  }
}

export function validarPersonaje(p) {
  const errores = [];
  if (!objeto(p)) return ['personaje: debe ser objeto'];
  const permitidas = new Set(['formato', 'version', 'id', 'nombre', 'jugador', 'heroe_base', 'clase', 'origen', 'sistema', 'caracteristicas', 'equipo', 'huecos_al_dia', 'hechizos', 'habilidades', 'oro', 'misiones_hechas', 'estado', 'notas', 'creado', 'modificado', 'historial']);
  const obligatorias = ['formato', 'version', 'id', 'nombre', 'heroe_base', 'sistema', 'caracteristicas', 'estado', 'creado', 'historial'];
  clavesExtra(p, permitidas, 'personaje', errores);
  for (const k of obligatorias) if (!Object.hasOwn(p, k)) errores.push(`personaje.${k}: campo obligatorio`);
  if (p.formato !== 'deshero_personaje') errores.push('personaje.formato: valor no válido');
  enteroMin(p.version, 'personaje.version', errores, 1);
  id(p.id, 'personaje.id', errores); texto(p.nombre, 'personaje.nombre', errores, true); id(p.heroe_base, 'personaje.heroe_base', errores);
  if (Object.hasOwn(p, 'jugador')) texto(p.jugador, 'personaje.jugador', errores);
  if (Object.hasOwn(p, 'clase')) texto(p.clase, 'personaje.clase', errores, true);
  if (Object.hasOwn(p, 'origen') && (typeof p.origen !== 'string' || !ORIGEN_RE.test(p.origen))) errores.push('personaje.origen: valor no válido');
  if (!SISTEMAS.has(p.sistema)) errores.push('personaje.sistema: valor no válido');
  if (!objeto(p.caracteristicas)) errores.push('personaje.caracteristicas: debe ser objeto');
  else {
    clavesExtra(p.caracteristicas, new Set(['base', 'actuales', 'ajustes']), 'personaje.caracteristicas', errores);
    for (const k of ['base', 'actuales']) if (!Object.hasOwn(p.caracteristicas, k)) errores.push(`personaje.caracteristicas.${k}: campo obligatorio`);
    cifras(p.caracteristicas.base, 'personaje.caracteristicas.base', errores);
    cifras(p.caracteristicas.actuales, 'personaje.caracteristicas.actuales', errores);
    if (Object.hasOwn(p.caracteristicas, 'ajustes')) {
      if (!objeto(p.caracteristicas.ajustes)) errores.push('personaje.caracteristicas.ajustes: debe ser objeto');
      else for (const [k, v] of Object.entries(p.caracteristicas.ajustes)) { id(k, `personaje.caracteristicas.ajustes.${k}`, errores); if (!Number.isInteger(v)) errores.push(`personaje.caracteristicas.ajustes.${k}: debe ser entero`); }
    }
  }
  validarListaObjetos(p.equipo, 'personaje.equipo', new Set(['ref', 'equipado', 'hueco', 'cantidad', 'origen', 'nota']), ['ref'], errores, (v, ruta) => {
    id(v.ref, `${ruta}.ref`, errores);
    if (Object.hasOwn(v, 'equipado') && typeof v.equipado !== 'boolean') errores.push(`${ruta}.equipado: debe ser booleano`);
    if (Object.hasOwn(v, 'hueco') && !SITIOS_ANILLO.includes(v.hueco)) errores.push(`${ruta}.hueco: valor no válido`);
    if (Object.hasOwn(v, 'cantidad')) enteroMin(v.cantidad, `${ruta}.cantidad`, errores, 1);
    if (Object.hasOwn(v, 'origen') && !ORIGENES.has(v.origen)) errores.push(`${ruta}.origen: valor no válido`);
    if (Object.hasOwn(v, 'nota')) texto(v.nota, `${ruta}.nota`, errores);
  });
  if (Object.hasOwn(p, 'huecos_al_dia') && typeof p.huecos_al_dia !== 'boolean') errores.push('personaje.huecos_al_dia: debe ser booleano');
  validarListaObjetos(p.hechizos, 'personaje.hechizos', new Set(['ref', 'usado', 'grupo']), ['ref'], errores, (v, ruta) => {
    id(v.ref, `${ruta}.ref`, errores);
    if (Object.hasOwn(v, 'usado') && typeof v.usado !== 'boolean') errores.push(`${ruta}.usado: debe ser booleano`);
    if (Object.hasOwn(v, 'grupo')) id(v.grupo, `${ruta}.grupo`, errores);
  });
  if (Object.hasOwn(p, 'habilidades')) {
    if (!Array.isArray(p.habilidades)) errores.push('personaje.habilidades: debe ser lista');
    else p.habilidades.forEach((v, i) => id(v, `personaje.habilidades[${i}]`, errores));
  }
  if (Object.hasOwn(p, 'oro')) enteroMin(p.oro, 'personaje.oro', errores);
  validarListaObjetos(p.misiones_hechas, 'personaje.misiones_hechas', new Set(['mision', 'resultado', 'fecha', 'oro_ganado']), ['mision'], errores, (v, ruta) => {
    texto(v.mision, `${ruta}.mision`, errores, true);
    if (Object.hasOwn(v, 'resultado') && !RESULTADOS.has(v.resultado)) errores.push(`${ruta}.resultado: valor no válido`);
    if (Object.hasOwn(v, 'fecha')) fecha(v.fecha, `${ruta}.fecha`, errores);
    if (Object.hasOwn(v, 'oro_ganado')) enteroMin(v.oro_ganado, `${ruta}.oro_ganado`, errores);
  });
  if (!ESTADOS.has(p.estado)) errores.push('personaje.estado: valor no válido');
  if (Object.hasOwn(p, 'notas')) texto(p.notas, 'personaje.notas', errores);
  fecha(p.creado, 'personaje.creado', errores); if (Object.hasOwn(p, 'modificado')) fecha(p.modificado, 'personaje.modificado', errores);
  validarListaObjetos(p.historial, 'personaje.historial', new Set(['fecha', 'tipo', 'campo', 'antes', 'despues', 'delta', 'motivo', 'nota']), ['fecha', 'tipo'], errores, (v, ruta) => {
    fecha(v.fecha, `${ruta}.fecha`, errores); texto(v.tipo, `${ruta}.tipo`, errores, true);
    for (const k of ['campo', 'motivo', 'nota']) if (Object.hasOwn(v, k)) texto(v[k], `${ruta}.${k}`, errores);
    if (Object.hasOwn(v, 'delta') && !Number.isInteger(v.delta)) errores.push(`${ruta}.delta: debe ser entero`);
  });
  return errores;
}

function validarListaObjetos(lista, ruta, permitidas, obligatorias, errores, validar) {
  if (lista === undefined) return;
  if (!Array.isArray(lista)) { errores.push(`${ruta}: debe ser lista`); return; }
  lista.forEach((v, i) => {
    const item = `${ruta}[${i}]`;
    if (!objeto(v)) { errores.push(`${item}: debe ser objeto`); return; }
    clavesExtra(v, permitidas, item, errores);
    for (const k of obligatorias) if (!Object.hasOwn(v, k)) errores.push(`${item}.${k}: campo obligatorio`);
    validar(v, item);
  });
}
