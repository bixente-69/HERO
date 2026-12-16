import { clonar } from './util.js';
import { efectosEquipo } from '../calculo/recalcular.js';
import { equiparAlAnadir } from '../calculo/equipo.js';

export const OPS_ESCRIBEN = ['crear', 'ajustar', 'anotar_tesoro', 'equipar', 'comprar', 'vender', 'ajustar_oro', 'anotar_mision', 'aplicar_recompensa', 'fijar_equipo', 'fijar_hechizos', 'restaurar', 'marcar_muerto', 'renombrar', 'borrar', 'borrar_historial'];
export const OPS_BLOQUEA_MUERTO = ['ajustar', 'anotar_tesoro', 'equipar', 'comprar', 'vender', 'ajustar_oro', 'anotar_mision', 'aplicar_recompensa', 'fijar_equipo', 'fijar_hechizos', 'restaurar', 'marcar_muerto'];
const OPS = new Set([...OPS_ESCRIBEN, 'sugerir_recompensa', 'exportar', 'importar']);
const RESULTADOS = new Set(['victoria', 'derrota', 'abandono']);

const esObjeto = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const texto = (v) => typeof v === 'string';
const listaTextos = (v) => Array.isArray(v) && v.every(texto);
const fallo = () => { throw new TypeError('operación de personaje mal formada'); };

export function comprobarOp(op) {
  if (!esObjeto(op) || !OPS.has(op.tipo)) fallo();
  const requeridoTexto = (k, noVacio = false) => {
    if (!texto(op[k]) || (noVacio && op[k].length === 0)) fallo();
  };
  if (op.tipo === 'crear') requeridoTexto('heroe_base');
  if (op.tipo === 'ajustar') { requeridoTexto('campo'); if (!Number.isInteger(op.delta)) fallo(); }
  if (op.tipo === 'ajustar_oro' && !Number.isInteger(op.delta)) fallo();
  if (op.tipo === 'equipar') { requeridoTexto('objeto'); if (op.equipado !== undefined && typeof op.equipado !== 'boolean') fallo(); }
  if (op.tipo === 'comprar') {
    if (!Array.isArray(op.articulos) || op.articulos.length === 0) fallo();
    for (const a of op.articulos) if (!esObjeto(a) || !texto(a.ref) || (a.cantidad !== undefined && (!Number.isInteger(a.cantidad) || a.cantidad < 1))) fallo();
  }
  if (op.tipo === 'vender') {
    if (!Array.isArray(op.articulos)) fallo();
    for (const a of op.articulos) if (!esObjeto(a) || !texto(a.ref)) fallo();
  }
  if (op.tipo === 'fijar_equipo') {
    if (!Array.isArray(op.equipo)) fallo();
    for (const a of op.equipo) {
      if (!esObjeto(a) || !texto(a.ref)) fallo();
      if (a.equipado !== undefined && typeof a.equipado !== 'boolean') fallo();
    }
  }
  if (op.tipo === 'anotar_mision') requeridoTexto('mision', true);
  if (op.tipo === 'restaurar' && !['pc', 'pm', 'hechizos', 'todo'].includes(op.que)) fallo();
  if (op.tipo === 'renombrar') requeridoTexto('nombre');
  if (op.tipo === 'borrar_historial' && op.indice !== undefined && (!Number.isInteger(op.indice) || op.indice < 0)) fallo();
  if (op.tipo === 'sugerir_recompensa' && !RESULTADOS.has(op.resultado)) fallo();
  if (op.tipo === 'importar' && !esObjeto(op.archivo)) fallo();
  for (const k of ['oro']) if (['anotar_tesoro', 'aplicar_recompensa'].includes(op.tipo) && op[k] !== undefined && (!Number.isInteger(op[k]) || op[k] < 0)) fallo();
  for (const k of ['objetos', 'hechizos', 'equipo_inicial']) if (op[k] !== undefined && !listaTextos(op[k])) fallo();
  return op;
}

export function rechazo(personaje, op, motivo) {
  return { personaje: clonar(personaje), eventos: [{ tipo: 'accion_rechazada', accion: op.tipo, actor: 'jugador', motivo }] };
}

export function fechaDe(personaje, opts = {}) {
  return typeof opts.fecha === 'string' ? opts.fecha : personaje?.modificado ?? personaje?.creado;
}

export function sinUndefined(obj) {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined));
}

export function registrar(personaje, entradaHistorial, fecha) {
  const copia = clonar(personaje);
  copia.historial = [...(copia.historial ?? []), sinUndefined({ fecha, ...entradaHistorial })];
  copia.modificado = fecha;
  return copia;
}

export function eventosDerivados(antes, despues, excluir = []) {
  const omitidas = new Set(['ataque_dados', 'defensa_dados', ...excluir]);
  const a = antes?.caracteristicas?.actuales ?? {};
  const d = despues?.caracteristicas?.actuales ?? {};
  return [...new Set([...Object.keys(a), ...Object.keys(d)])].sort()
    .filter((campo) => !omitidas.has(campo) && a[campo] !== d[campo])
    .map((campo) => ({ tipo: 'personaje_ajustado', campo, antes: a[campo], despues: d[campo], delta: d[campo] - a[campo] }));
}

export function eventoEquipo(personaje, catalogo) {
  const actuales = personaje.caracteristicas.actuales;
  return { tipo: 'equipo_cambiado', equipado: (personaje.equipo ?? []).filter((x) => x.equipado === true).map((x) => x.ref), arma: efectosEquipo(personaje, catalogo).mejorArma ?? null, ataque_dados: actuales.ataque_dados, defensa_dados: actuales.defensa_dados };
}

export function anadirEquipo(personaje, ref, cantidad, origen, catalogo) {
  const copia = clonar(personaje);
  copia.equipo ??= [];
  const existente = copia.equipo.find((x) => x.ref === ref);
  const n = cantidad ?? 1;
  if (existente) existente.cantidad = (existente.cantidad ?? 1) + n;
  else copia.equipo.push(sinUndefined({ ref, equipado: equiparAlAnadir(copia, ref, catalogo), origen, cantidad: n > 1 ? n : undefined }));
  return copia;
}
