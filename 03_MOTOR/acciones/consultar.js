import { clonar } from '../nucleo/estado.js';

export const tipo = 'consultar';
export const tanda = 'A3a';
export const exento = { pendiente: true, fin: true };

const SOBRES = Object.freeze([
  'notas_mision',
  'libro_misiones',
  'mapa',
  'carta',
  'hechizo',
  'trampa',
  'figura',
  'zona',
]);

const RESERVADOS = Object.freeze(['notas_mision', 'libro_misiones', 'trampa']);
const ACTORES_ESPECIALES = Object.freeze(['zargon', 'sistema', 'jugador']);

function figuraActor(estado, actor) {
  return (estado.figuras ?? []).find((figura) => figura?.id === actor) ?? null;
}

function contenidoCatalogo(ctx, accion) {
  if (accion.id === undefined) return undefined;
  const entrada = ctx.catalogo(accion.id);
  if (!entrada) ctx.rechazar('no_encontrado');
  return clonar(entrada);
}

export function aplicar(ctx, accion) {
  const actorEspecial = ACTORES_ESPECIALES.includes(accion.actor);
  const actorFigura = actorEspecial ? null : figuraActor(ctx.estado, accion.actor);
  if (!actorEspecial && !actorFigura) ctx.rechazar('no_encontrado');

  if (!SOBRES.includes(accion.sobre)) ctx.rechazar('no_encontrado');

  const reservado = RESERVADOS.includes(accion.sobre);
  if (reservado && (actorFigura?.bando === 'heroe' || actorFigura?.bando === 'aliado')) {
    ctx.rechazar('solo_zargon');
  }

  let contenido;
  if (accion.sobre === 'hechizo' || accion.sobre === 'carta' || accion.sobre === 'trampa') {
    contenido = contenidoCatalogo(ctx, accion);
  } else if (accion.sobre === 'figura' && accion.id !== undefined) {
    const figura = figuraActor(ctx.estado, accion.id);
    if (!figura) ctx.rechazar('no_encontrado');
    const actorHeroico = actorFigura?.bando === 'heroe' || actorFigura?.bando === 'aliado';
    if (actorHeroico && figura.oculto === true) ctx.rechazar('no_encontrado');
    contenido = clonar(figura);
  } else if ((accion.sobre === 'zona' || accion.sobre === 'notas_mision') && accion.id !== undefined) {
    const notas = ctx.estado.datos?.textos?.notas;
    if (notas && Object.prototype.hasOwnProperty.call(notas, accion.id)) {
      contenido = clonar(notas[accion.id]);
    }
  }

  const evento = {
    tipo: 'informacion_consultada',
    actor: accion.actor,
    sobre: accion.sobre,
    publico: !reservado,
  };
  if (accion.id !== undefined) evento.id = accion.id;
  if (contenido !== undefined) evento.contenido = contenido;
  ctx.emitir(evento);
}

export function plantillas(estado, actor) {
  let sobres;
  if (actor === 'zargon' || actor === 'jugador') {
    sobres = SOBRES;
  } else if (figuraActor(estado, actor)) {
    sobres = SOBRES.filter((sobre) => !RESERVADOS.includes(sobre));
  } else {
    return [];
  }
  return sobres.map((sobre) => ({ tipo, actor, sobre }));
}
