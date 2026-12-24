import {
  comprobarBando,
  obtenerFiguraActor,
} from '../nucleo/comprobaciones.js';
import { comprobarTurnoDeFigura } from '../nucleo/turno.js';
import { anunciarEquipo, asegurarBase, buscarEnCatalogo, itemsEquipados, ponerse, puedeEquipar, quitarse } from '../nucleo/equipo.js';

export const tipo = 'equipar';
export const tanda = 'A3d';

export function aplicar(ctx, accion) {
  const figura = obtenerFiguraActor(ctx);
  comprobarBando(ctx, figura, ['heroe', 'aliado']);
  if (figura.requisado) ctx.rechazar('equipo_requisado');

  if (ctx.estado.turno?.fase === 'heroes') {
    comprobarTurnoDeFigura(ctx, figura);
  } else if (ctx.estado.turno?.fase !== 'preparacion') {
    ctx.rechazar('fuera_de_fase');
  }

  const objetoId = accion.objeto;
  if (!objetoId || typeof objetoId !== 'string') {
    ctx.rechazar('objetivo_invalido');
  }

  const equipoLista = Array.isArray(figura.equipo) ? figura.equipo : [];
  const indiceItem = equipoLista.findIndex((it) => (
    (typeof it === 'string' ? it : (it?.ref ?? it?.id)) === objetoId
  ));
  if (indiceItem < 0) {
    ctx.rechazar('objeto_no_poseido');
  }

  const catalogo = ctx.estado?.datos?.catalogo ?? {};
  const teniaBaseDeclarada = figura.base && typeof figura.base === 'object';
  asegurarBase(catalogo, figura);

  const desequipar = accion.equipado === false;

  if (desequipar) {
    quitarse(catalogo, figura, objetoId);
    anunciarEquipo(ctx, figura);
    return;
  }

  const puede = puedeEquipar(ctx.estado, figura, objetoId);
  if (!puede.ok) {
    const restringida = buscarEnCatalogo(catalogo, objetoId);
    const motivo = teniaBaseDeclarada && restringida?.origen != null ? 'arma_no_permitida' : (puede.motivo ?? 'no_puede_equipar');
    ctx.rechazar(motivo);
  }

  // R14: lo que ocupaba su hueco, o choca por carta, pasa a la mochila y el evento lo dice.
  anunciarEquipo(ctx, figura, ponerse(catalogo, figura, objetoId, accion.hueco));
}

export function plantillas(estado, actor) {
  const figura = (estado?.figuras ?? []).find((f) => f && f.id === actor);
  if (!figura || !Array.isArray(figura.equipo)) return [];
  const equipados = itemsEquipados(figura);
  const plantillasLista = [];
  for (const it of figura.equipo) {
    const ref = typeof it === 'string' ? it : (it?.ref ?? it?.id);
    if (ref) {
      const estaEquipado = equipados.includes(ref);
      plantillasLista.push({
        tipo,
        actor,
        objeto: ref,
        equipado: !estaEquipado,
      });
    }
  }
  return plantillasLista;
}

export function objetivos(estado, accion) {
  return [];
}
