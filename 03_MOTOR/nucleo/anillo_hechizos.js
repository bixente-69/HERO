// anillo_hechizos.js — R20 (25/12/2026): el Anillo de Hechizos (premio de la misión 14).
// Carta: «permite que un Héroe lance un Hechizo dos veces (no simultáneamente). Al comienzo de una Misión, el portador de este Anillo
// debe declarar cuál de los Hechizos está alojado en el Anillo». Al empezar se le pregunta y ese hechizo queda con una segunda carta.
import { clonar, entradaCatalogo, figuraPorId } from './estado.js';

export const ANILLO_HECHIZOS = 'anillo_hechizos';
const refDe = (it) => (typeof it === 'string' ? it : (it?.ref ?? it?.id ?? null));

/** Como los demás anillos (R14), solo cuenta puesto. */
export function llevaAnilloHechizos(figura) {
  return (figura?.equipo ?? []).some((it) => refDe(it) === ANILLO_HECHIZOS && it?.equipado === true);
}

/** Pregunta qué hechizo guarda al primero de la cola que tenga dónde elegir. Se llama al acabar de empezar la misión. */
export function preguntarAnillo(ctx, cola = (ctx.estado.turno?.orden ?? []).filter((id) => llevaAnilloHechizos(figuraPorId(ctx.estado, id)))) {
  for (let i = 0; i < cola.length; i++) {
    const heroe = figuraPorId(ctx.estado, cola[i]);
    if (heroe?.bando !== 'heroe' || heroe.vivo === false) continue;
    const refs = [...new Set((heroe.hechizos ?? []).filter((h) => !h?.usado).map(refDe).filter(Boolean))];
    if (refs.length === 0) continue;
    ctx.estado.pendiente = {
      tipo: 'eleccion',
      para: 'anillo_hechizos',
      actor: heroe.id,
      opciones: refs.map((id) => ({ id, etiqueta: entradaCatalogo(ctx.estado, id)?.nombre ?? 'Hechizo sin nombre' })),
      contexto: { cola: cola.slice(i + 1) },
    };
    return;
  }
}

/** Resuelve la pregunta: el hechizo elegido queda dos veces en su mano y, si otro héroe lleva otro Anillo, le toca a él. */
export function resolverAnillo(ctx, { pendiente, accion }) {
  const heroe = figuraPorId(ctx.estado, pendiente.actor);
  const carta = (heroe?.hechizos ?? []).find((h) => refDe(h) === accion.opcion);
  if (!carta) ctx.rechazar('objetivo_invalido');
  heroe.hechizos.push(typeof carta === 'string' ? { ref: carta } : { ...clonar(carta), usado: false });
  ctx.emitir({ tipo: 'hechizos_asignados', heroe: heroe.id, hechizos: [accion.opcion], nota: 'Anillo de Hechizos' });
  preguntarAnillo(ctx, pendiente.contexto?.cola ?? []);
}
