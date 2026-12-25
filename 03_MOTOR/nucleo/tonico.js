// Tónico de reflejos (R19, 25/12/2026): el héroe ve su tirada de defensa y decide si suma 1 escudo. Uno por ataque.
import { clonar, figuraPorId } from './estado.js';
import { estaDominada, estaInactiva } from './estados.js';
import { danoAnulado } from './inmunidad.js';
import { botinImpideActuar } from './botin.js';
import { cerrarDefensa } from './combate.js';

const EFECTO = 'escudo_tras_defensa';
const refDe = (it) => (typeof it === 'string' ? it : it?.ref ?? it?.id);

/** ¿Este objeto solo se usa después de una defensa? (no se puede beber por gusto) */
export function soloTrasDefensa(estado, ref) {
  return (estado?.datos?.catalogo?.efectos_motor?.[ref]?.efectos ?? []).some((e) => e?.tipo === EFECTO);
}

function tonicoDe(estado, figura) {
  const item = (figura?.equipo ?? []).find((it) => soloTrasDefensa(estado, refDe(it)) && (it?.cantidad ?? 1) >= 1);
  return item ? refDe(item) : null;
}

/** Abre la pregunta si el golpe va a hacer daño y puede usarlo. Devuelve true si queda preguntando. */
export function ofrecerTonico(ctx, figura, contexto, { escudos, dados }) {
  if (figura?.bando !== 'heroe' || figura.vivo === false || dados < 1 || contexto.golpes <= escudos) return false;
  if (ctx.estado.pendiente != null || figura.requisado) return false;
  const ref = tonicoDe(ctx.estado, figura);
  if (!ref || estaInactiva(ctx.estado, figura) || estaDominada(ctx.estado, figura) || botinImpideActuar(ctx.estado, figura)) return false;
  if (danoAnulado(ctx.estado, figura, { arma: contexto.arma ?? undefined })) return false;
  const quedan = contexto.golpes - escudos;
  ctx.estado.pendiente = {
    tipo: 'eleccion',
    para: 'tonico_reflejos',
    actor: figura.id,
    opciones: [
      { id: 'usar', etiqueta: `Usar el Tónico: el golpe pasa de ${quedan} a ${quedan - 1} de daño` },
      { id: 'no_usar', etiqueta: `Guardarlo: el golpe hace ${quedan} de daño` },
    ],
    contexto: { ...clonar(contexto), escudos, tonico: ref },
  };
  return true;
}

export function resolverTonico(ctx, { pendiente, accion }) {
  const { escudos, tonico, ...contexto } = clonar(pendiente.contexto);
  const figura = figuraPorId(ctx.estado, pendiente.actor);
  if (!figura) ctx.rechazar('no_encontrado');
  if (accion.opcion !== 'usar') return cerrarDefensa(ctx, contexto, escudos);
  const i = (figura.equipo ?? []).findIndex((it) => refDe(it) === tonico);
  if (i < 0) ctx.rechazar('objeto_no_poseido');
  if (figura.equipo[i]?.cantidad > 1) figura.equipo[i].cantidad -= 1;
  else figura.equipo.splice(i, 1);
  ctx.emitir({ tipo: 'pocion_bebida', actor: figura.id, pocion: tonico, efectos: [EFECTO] });
  return cerrarDefensa(ctx, contexto, escudos + 1);
}
