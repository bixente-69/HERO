// inmediatas.js — lo que un suceso de la misión provoca «en el acto», aunque sea el turno de un héroe (26/12/2026): un monstruo que
// sorprende, unos espectros que atacan al aparecer, una estatua que lanza un hechizo o un puzle que hay que resolver en pantalla.
// Los sucesos (momentos.js) lo apuntan en `mision.inmediatas`; aquí se vacía la cola, de uno en uno. Si algo deja una pregunta abierta
// (los dados de defensa, cómo se salva un héroe), el resto espera a que se conteste.
import { figuraPorId } from './estado.js';
import { evaluarAlcanceAtaque } from './combate.js';
import { atacarComoErrante } from '../acciones/atacar.js';
import { planDeMonstruo } from './zargon_ia.js';
import { aplicarEfectos } from './efectos.js';
import { estaInactiva } from './estados.js';
import { sacarNumero } from './rng.js';

const enPie = (f) => Boolean(f) && f.vivo !== false && f.pos != null;

/** El monstruo hace su turno ya: va a por el héroe que lo ha provocado (o el que tenga a mano) y le ataca. No gasta nada del turno del héroe. */
function sorprender(ctx, { figura: id, heroe: idHeroe }) {
  const monstruo = figuraPorId(ctx.estado, id);
  if (!enPie(monstruo) || estaInactiva(ctx.estado, monstruo)) return;
  const heroe = figuraPorId(ctx.estado, idHeroe);
  if (enPie(heroe) && evaluarAlcanceAtaque(ctx.estado, monstruo, heroe, null).ok && atacarComoErrante(ctx, monstruo, heroe)) return;
  // Se planea solo contra quien lo ha provocado; si no llega a él, contra el que tenga más cerca.
  const soloEl = enPie(heroe)
    ? { ...ctx.estado, figuras: ctx.estado.figuras.map((f) => (f.id !== heroe.id && (f.bando === 'heroe' || f.bando === 'aliado') ? { ...f, no_objetivo: true } : f)) }
    : ctx.estado;
  let plan = planDeMonstruo(soloEl, id);
  if (!plan.ataca) {
    const otro = planDeMonstruo(ctx.estado, id);
    if (otro.ataca || !plan.objetivo || plan.motivo) plan = otro;
  }
  if (!plan.objetivo || plan.motivo) return;
  if (plan.ruta.length > 0) {
    const desde = monstruo.pos;
    monstruo.pos = plan.ruta.at(-1);
    ctx.emitir({ tipo: 'movimiento_realizado', actor: id, desde, hasta: monstruo.pos, ruta: [...plan.ruta], gastadas: plan.ruta.length, restante: 0 });
  }
  if (plan.ataca) atacarComoErrante(ctx, monstruo, figuraPorId(ctx.estado, plan.objetivo));
}

/** Una pieza de la sala (la estatua del templo) lanza un hechizo de Terror al azar. La lanza una figura que no está en el tablero. */
function conjurar(ctx, { hechizos, desde, nombre, heroe: idHeroe }) {
  const heroe = figuraPorId(ctx.estado, idHeroe);
  const saben = (hechizos ?? []).filter((ref) => ctx.estado.datos?.catalogo?.efectos_motor?.[ref]);
  if (!enPie(heroe) || saben.length === 0) return;
  // El mismo hechizo no se repite sobre quien ya lo sufre (se perdería).
  const nuevos = saben.filter((ref) => !(heroe.estados ?? []).some((e) => (e?.origen ?? e?.ref ?? e?.id) === ref));
  const lista = nuevos.length ? nuevos : saben;
  const hechizo = lista[Math.min(lista.length - 1, Math.floor(sacarNumero(ctx.estado.rng) * lista.length))];
  const id = `conjuro_${desde}`;
  if (!figuraPorId(ctx.estado, id)) {
    const mueble = (ctx.estado.tablero?.muebles ?? []).find((m) => m?.pos === desde);
    ctx.estado.figuras.push({ id, bando: 'pnj', ref: mueble?.ref ?? 'estatua', nombre: nombre ?? 'La estatua', pos: null, vivo: true, oculto: true });
  }
  ctx.emitir({ tipo: 'hechizo_lanzado', actor: id, hechizo, objetivos: [heroe.id], desde: 'carta', pm_gastados: 0 });
  aplicarEfectos(ctx, { origenId: hechizo, lanzador: id, objetivos: [heroe.id], contexto: { origen: 'hechizo' } });
}

const permutaciones = (lista) => (lista.length <= 1 ? [lista]
  : lista.flatMap((x, i) => permutaciones([...lista.slice(0, i), ...lista.slice(i + 1)]).map((resto) => [x, ...resto])));

/** Pregunta en qué orden se colocan las piezas. Contesta el héroe que lo ha provocado o, si ha caído, el primero en pie. */
function preguntarPuzle(ctx, puzle) {
  const figuras = ctx.estado.figuras ?? [];
  const quien = [figuraPorId(ctx.estado, puzle.heroe), ...figuras.filter((f) => f?.bando === 'heroe')].find(enPie);
  if (!quien) return;
  const etiqueta = new Map(puzle.piezas.map((p) => [p.id, p.etiqueta]));
  ctx.estado.pendiente = {
    tipo: 'eleccion',
    para: 'puzle_orden',
    actor: quien.id,
    opciones: [
      ...permutaciones(puzle.piezas.map((p) => p.id)).map((orden) => ({ id: orden.join('+'), etiqueta: orden.map((id) => etiqueta.get(id)).join(' · ') })),
      { id: 'dejar', etiqueta: 'Ahora no' },
    ],
    contexto: { puzle: puzle.id, orden: [...puzle.orden], ...(puzle.pregunta ? { pregunta: puzle.pregunta } : {}) },
  };
}

function resolverPuzle(ctx, { pendiente, accion }) {
  const { puzle, orden } = pendiente.contexto;
  const resultado = accion.opcion === 'dejar' ? 'dejado' : (accion.opcion === orden.join('+') ? 'acierto' : 'fallo');
  ctx.emitir({ tipo: 'puzle_resuelto', puzle, heroe: pendiente.actor, resultado });
}

const HACER = { atacar: sorprender, activar: sorprender, hechizo: conjurar, puzle: preguntarPuzle };

/** Vacía la cola mientras no haya una pregunta abierta. Devuelve si ha hecho algo. */
export function resolverInmediatas(ctx) {
  const mision = ctx.estado.mision;
  if (!Array.isArray(mision?.inmediatas) || mision.inmediatas.length === 0) return false;
  let hecho = false;
  while (mision.inmediatas.length > 0 && ctx.estado.pendiente == null) {
    if (ctx.estado.fin != null || (mision.estado !== undefined && mision.estado !== 'en_curso')) { mision.inmediatas = []; break; }
    const siguiente = mision.inmediatas.shift();
    HACER[siguiente?.tipo]?.(ctx, siguiente);
    hecho = true;
  }
  if (mision.inmediatas.length === 0) delete mision.inmediatas;
  return hecho;
}

export const resolutores = { puzle_orden: resolverPuzle };

