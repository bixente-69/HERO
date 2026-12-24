import { figuraPorId } from '../nucleo/estado.js';
import { anunciarEquipo, buscarEnCatalogo, ponerse, puedeEquipar } from '../nucleo/equipo.js';

export const tipo = 'elegir_equipo';
export const tanda = 'A3d';

export function aplicar(ctx, accion) {
  const fase = ctx.estado.turno?.fase;
  const misionEstado = ctx.estado.mision?.estado;
  if (fase !== 'preparacion' && misionEstado !== 'preparacion') {
    ctx.rechazar('fuera_de_fase');
  }

  const heroeId = accion.heroe ?? accion.actor;
  if (accion.actor !== 'jugador' && accion.actor !== heroeId) {
    ctx.rechazar('no_permitido_a_figura');
  }

  const heroe = figuraPorId(ctx.estado, heroeId);
  if (!heroe || heroe.bando !== 'heroe') {
    ctx.rechazar('no_encontrado');
  }

  const objetos = Array.isArray(accion.objetos)
    ? accion.objetos
    : (accion.objeto ? [accion.objeto] : []);
  if (objetos.length === 0) {
    ctx.rechazar('objetivo_invalido');
  }

  const catalogo = ctx.estado.datos?.catalogo ?? {};
  const entHeroe = heroe.ref ? buscarEnCatalogo(catalogo, heroe.ref) : null;
  const permitidos = (
    heroe.equipo_inicial_ids
    ?? heroe.equipo_inicial_de
    ?? entHeroe?.equipo_inicial_ids
    ?? entHeroe?.equipo_inicial_de
    ?? entHeroe?.equipo_inicial
  );

  if (Array.isArray(permitidos)) {
    for (const objId of objetos) {
      if (!permitidos.includes(objId)) {
        ctx.rechazar('no_puede_equipar');
      }
    }
  } else {
    for (const objId of objetos) {
      const puede = puedeEquipar(ctx.estado, heroe, objId);
      if (!puede.ok) {
        ctx.rechazar(puede.motivo ?? 'no_puede_equipar');
      }
    }
  }

  if (!Array.isArray(heroe.equipo)) {
    heroe.equipo = [];
  }

  const desplazados = [];
  for (const objId of objetos) {
    heroe.equipo.push({ ref: objId, equipado: false });
    desplazados.push(...ponerse(catalogo, heroe, objId)); // R14: uno por hueco, y lo que choque a la mochila
  }

  ctx.emitir({
    tipo: 'equipo_asignado',
    heroe: heroe.id,
    objetos: [...objetos],
  });

  anunciarEquipo(ctx, heroe, desplazados);
}

export function plantillas(estado, actor) {
  const fase = estado?.turno?.fase;
  if (fase !== 'preparacion' && estado?.mision?.estado !== 'preparacion') return [];
  const heroes = (estado?.figuras ?? []).filter((f) => f && f.bando === 'heroe');
  const plantillasLista = [];
  for (const h of heroes) {
    if (actor === 'jugador' || actor === h.id) {
      plantillasLista.push({ tipo, actor, heroe: h.id, objetos: [] });
    }
  }
  return plantillasLista;
}

export function objetivos(estado, accion) {
  return [];
}
