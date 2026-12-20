/**
 * 03_MOTOR/nucleo/botin.js — botín pesado que la misión ofrece cargar al entrar en una sala (19/12/2026, regla de la casa R10:
 * el oro de la veta de Ollar, M10). Todo sale de los datos de la misión, nada está cableado:
 *   momento = { cuando: { tipo: 'ofrecer_botin', casillas: ['P5'], sala: true }, repite: true,
 *               efectos: [{ tipo: 'ofrecer_botin', botin: { id, nombre, marca, sin_accion, defensa_dados, opcion_cargar, opcion_dejar, aviso_mesa } }] }
 *   objetivo.alternativa = { tipo: 'salir_con_botin', botin: id }: también se gana si todos los héroes vivos están en la salida y uno lo lleva.
 * - Hay UNA carga para todo el grupo: se ofrece una vez por entrada a cada héroe que entra, mientras nadie la lleve.
 * - La lleva `figura.botin`. No es oro de la hoja ni tesoro hallado. Al soltarla (o al morir) vuelve a la sala y se ofrece de nuevo.
 * - Quien la lleva solo se mueve (y abre puertas), la suelta o se la pasa a un héroe contiguo; defiende con `defensa_dados`. Lo demás se
 *   rechaza en el núcleo (`accionBloqueadaPorBotin`). El motor lo aplica solo si la app tira los dados (`ajustes.dados_heroes === 'app'`,
 *   el modo de ESE momento). Al soltarla o pasarla vuelve a poder hacerlo todo en el acto.
 * Distinto de `figura.carga` (nucleo/carga.js), que es un mueble que el objetivo manda sacar.
 */
import { enDestinoDeSalida } from './escalera.js';
import { puedePasar } from '../geometria/geometria.js';

export const MOTIVO_BOTIN = 'botin_impide_atacar';
/** Lo que no puede hacer quien lleva la carga. Moverse, saltar una trampa a la vista, las puertas, mirar y terminar el turno sí puede. */
const ACCIONES_BLOQUEADAS = new Set([
  'atacar', 'lanzar_hechizo', 'activar_habilidad', 'buscar_tesoro', 'buscar_trampas', 'buscar_puertas_secretas',
  'declarar_desactivacion', 'desactivar_trampa', 'beber_pocion', 'usar_objeto', 'dar_objeto', 'recoger', 'equipar', 'descansar',
]);
const SIN_CONTACTO = new Set(['fuera_del_tablero', 'no_adyacente', 'puerta_cerrada', 'pared']);

function dadosEnLaApp(estado) {
  return (estado?.ajustes?.dados_heroes ?? 'mesa') === 'app';
}

/** `sin_ataque` es como lo llamaba la 0.35.0: las partidas guardadas con ella siguen la regla de ahora. */
function quitaAcciones(botin) {
  return botin?.sin_accion === true || botin?.sin_ataque === true;
}

/** ¿La carga deja a esta figura sin acciones ahora mismo (solo moverse)? */
export function botinImpideActuar(estado, figura) {
  return quitaAcciones(figura?.botin) && dadosEnLaApp(estado);
}

/** ¿Esta acción concreta está prohibida por la carga? */
export function accionBloqueadaPorBotin(estado, figura, tipo) {
  return ACCIONES_BLOQUEADAS.has(tipo) && botinImpideActuar(estado, figura);
}

/** Dados de defensa que deja la carga (0 con el oro de Ollar) o null si no cambia nada. */
export function defensaConBotin(estado, figura) {
  const n = figura?.botin?.defensa_dados;
  return Number.isInteger(n) && n >= 0 && dadosEnLaApp(estado) ? n : null;
}

/** La carga que ofrece un momento de la misión, o null. */
export function botinDeMomento(momento) {
  return (momento?.efectos ?? []).find((e) => e?.tipo === 'ofrecer_botin')?.botin ?? null;
}

/** El héroe vivo que lleva la carga (aunque ya haya salido con ella), o null. */
export function portadorDeBotin(estado, id) {
  return (estado?.figuras ?? []).find((f) => f?.bando === 'heroe' && f.vivo !== false && f.botin?.id === id) ?? null;
}

/** ¿La cargó alguien alguna vez en esta misión? */
export function botinCogido(estado, id) {
  return estado?.mision?.botines?.[id]?.cogido === true;
}

function registro(estado, id) {
  const botines = estado.mision.botines ?? {};
  estado.mision.botines = botines;
  if (!botines[id]) botines[id] = { dentro: [], cola: [], cogido: false };
  return botines[id];
}

/**
 * Apunta quién ha entrado en la sala desde la última vez y devuelve a qué héroe toca ofrecérsela ahora, o null.
 * Si hay otra pregunta abierta (unos dados de la mesa), el que entró espera en la cola y se le ofrece en cuanto se resuelva.
 */
export function heroeParaOfrecer(estado, momento, dentro) {
  const botin = botinDeMomento(momento);
  if (!botin?.id || !estado?.mision) return null;
  if (dentro.length === 0 && !estado.mision.botines?.[botin.id]) return null;
  const reg = registro(estado, botin.id);
  const nuevos = dentro.filter((id) => !reg.dentro.includes(id));
  reg.cola = [...reg.cola.filter((id) => dentro.includes(id)), ...nuevos.filter((id) => !reg.cola.includes(id))];
  reg.dentro = [...dentro];
  if (estado.mision.estado !== 'en_curso' || estado.fin != null || portadorDeBotin(estado, botin.id)) {
    reg.cola = [];
    return null;
  }
  if (estado.pendiente != null) return null;
  return reg.cola[0] ?? null;
}

/** Abre la pregunta «¿lo cargas?» para ese héroe. */
export function ofrecerBotin(ctx, momentoId, botin, heroeId) {
  const reg = registro(ctx.estado, botin.id);
  reg.cola = reg.cola.filter((id) => id !== heroeId);
  const opciones = [
    { id: 'cargar', etiqueta: botin.opcion_cargar ?? `Cargar con ${botin.nombre}` },
    { id: 'dejar', etiqueta: botin.opcion_dejar ?? 'Dejarlo' },
  ];
  ctx.estado.pendiente = { tipo: 'eleccion', para: 'botin', actor: heroeId, opciones, contexto: { momento: momentoId } };
  return { tipo: 'ofrecer_botin', botin: botin.id, heroe: heroeId, opciones: opciones.map((o) => ({ ...o })) };
}

/** Resuelve la pregunta: la carga o la deja (y queda para el siguiente que entre). */
export function resolverBotin(ctx, { pendiente, accion }) {
  const momento = (ctx.estado.mision?.momentos ?? []).find((m) => m?.id === pendiente.contexto?.momento);
  const botin = botinDeMomento(momento);
  const heroe = (ctx.estado.figuras ?? []).find((f) => f?.id === pendiente.actor);
  if (!botin || !heroe) ctx.rechazar('no_encontrado');
  if (accion.opcion !== 'cargar') {
    ctx.emitir({ tipo: 'botin_rechazado', actor: heroe.id, botin: botin.id, nombre: botin.nombre });
    return;
  }
  if (heroe.vivo === false || heroe.botin || portadorDeBotin(ctx.estado, botin.id)) ctx.rechazar('objetivo_invalido');
  heroe.botin = { id: botin.id, nombre: botin.nombre };
  if (botin.marca) heroe.botin.marca = botin.marca;
  if (quitaAcciones(botin)) heroe.botin.sin_accion = true;
  if (Number.isInteger(botin.defensa_dados)) heroe.botin.defensa_dados = botin.defensa_dados;
  const reg = registro(ctx.estado, botin.id);
  reg.cogido = true;
  reg.cola = [];
  ctx.emitir({ tipo: 'botin_cogido', actor: heroe.id, botin: botin.id, nombre: botin.nombre, ...avisoDeMesa(ctx.estado, botin.id) });
}

/** Con los dados en la mesa la regla la aplican los jugadores: se les recuerda a quien coge la carga y a quien la recibe. */
function avisoDeMesa(estado, id) {
  if (dadosEnLaApp(estado)) return {};
  const momento = (estado.mision?.momentos ?? []).find((m) => botinDeMomento(m)?.id === id);
  const aviso = botinDeMomento(momento)?.aviso_mesa;
  if (!aviso) return {};
  return { aviso, ...(momento.imagen ? { imagen: momento.imagen } : {}) };
}

/** Héroes vivos a los que el portador puede pasar la carga: los que tiene pegados (no en diagonal), sin pared ni puerta cerrada en medio. */
export function receptoresDeBotin(estado, figura) {
  if (!figura?.botin || !figura.pos) return [];
  return (estado?.figuras ?? [])
    .filter((f) => f?.bando === 'heroe' && f.id !== figura.id && f.vivo !== false && f.pos && !f.botin)
    .filter((f) => !SIN_CONTACTO.has(puedePasar(estado, figura.pos, f.pos).motivo))
    .map((f) => f.id);
}

/** La carga cambia de manos: las restricciones van con ella y quien la da queda libre. */
export function pasarBotin(ctx, de, a) {
  a.botin = de.botin;
  delete de.botin;
  const { id, nombre } = a.botin;
  ctx.emitir({ tipo: 'botin_pasado', de: de.id, a: a.id, botin: id, nombre, ...avisoDeMesa(ctx.estado, id) });
}

/** La carga vuelve a su sala: la suelta quien la lleva, o se le cae al morir. */
export function soltarBotin(ctx, figura, motivo) {
  if (!figura?.botin) return false;
  const { id, nombre } = figura.botin;
  delete figura.botin;
  ctx.emitir({ tipo: 'botin_soltado', actor: figura.id, botin: id, nombre, motivo });
  return true;
}

/**
 * Segunda forma de ganar (`objetivo.alternativa`): todos los héroes vivos en la escalera o la salida (o ya fuera) y uno con la carga.
 * Da el objetivo por cumplido; la victoria la decide después la regla normal de comprobarFin.
 */
export function cumplirAlternativa(ctx) {
  const objetivo = ctx.estado.mision?.objetivo;
  const alternativa = objetivo?.alternativa;
  if (alternativa?.tipo !== 'salir_con_botin' || objetivo.cumplido === true) return false;
  const vivos = (ctx.estado.figuras ?? []).filter((f) => f?.bando === 'heroe' && f.vivo !== false);
  if (!portadorDeBotin(ctx.estado, alternativa.botin)) return false;
  if (!vivos.every((h) => h.fuera === 'salio' || h.fuera === 'espera' || enDestinoDeSalida(ctx.estado, h))) return false;
  objetivo.cumplido = true;
  objetivo.cumplido_por = 'alternativa';
  // Quien salió antes que el resto lo hizo sin el objetivo cumplido: ahora sí cobra, como todos.
  for (const h of vivos) if (h.fuera === 'salio') h.cobra = true;
  ctx.emitir({ tipo: 'objetivo_cumplido', objetivo: objetivo.tipo, rol: 'principal' });
  return true;
}
