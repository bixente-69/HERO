import {
  comprobarBando,
  obtenerFiguraActor,
} from '../nucleo/comprobaciones.js';
import { comprobarTurnoDeFigura } from '../nucleo/turno.js';
import { asegurarBase, buscarEnCatalogo, itemsEquipados, puedeEquipar, recalcularDados } from '../nucleo/equipo.js';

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

  const itemEnEquipo = equipoLista[indiceItem];

  const catalogo = ctx.estado?.datos?.catalogo ?? {};
  const teniaBaseDeclarada = figura.base && typeof figura.base === 'object';
  asegurarBase(catalogo, figura);

  const desequipar = accion.equipado === false;

  if (desequipar) {
    if (figura.arma === objetoId) {
      figura.arma = null;
    }
    if (typeof itemEnEquipo === 'object' && itemEnEquipo !== null) {
      itemEnEquipo.equipado = false;
    } else {
      equipoLista[indiceItem] = { ref: objetoId, equipado: false };
    }
    if ('equipado' in figura) {
      delete figura.equipado;
    }
    recalcularDados(ctx, figura);
    if (!ctx.eventos.some((e) => e.tipo === 'equipo_cambiado')) {
      ctx.emitir({
        tipo: 'equipo_cambiado',
        figura: figura.id,
        equipado: itemsEquipados(figura),
        arma: figura.arma ?? null,
        ataque_dados: figura.ataque_dados,
        defensa_dados: figura.defensa_dados,
      });
    }
    return;
  }

  const puede = puedeEquipar(ctx.estado, figura, objetoId);
  if (!puede.ok) {
    const restringida = buscarEnCatalogo(catalogo, objetoId);
    const motivo = teniaBaseDeclarada && restringida?.origen != null ? 'arma_no_permitida' : (puede.motivo ?? 'no_puede_equipar');
    ctx.rechazar(motivo);
  }

  const entrada = buscarEnCatalogo(catalogo, objetoId);
  const esArma = entrada?.categoria === 'arma' || entrada?.tipo === 'arma';

  if (esArma) {
    if (figura.arma && figura.arma !== objetoId) {
      const armaVieja = equipoLista.find((it) => (
        (typeof it === 'string' ? it : (it?.ref ?? it?.id)) === figura.arma
      ));
      if (armaVieja && typeof armaVieja === 'object') {
        armaVieja.equipado = false;
      } else if (armaVieja) {
        const idxVieja = equipoLista.indexOf(armaVieja);
        if (idxVieja >= 0) equipoLista[idxVieja] = { ref: figura.arma, equipado: false };
      }
    }
    figura.arma = objetoId;
  }

  if (typeof itemEnEquipo === 'object' && itemEnEquipo !== null) {
    itemEnEquipo.equipado = true;
  } else {
    equipoLista[indiceItem] = { ref: objetoId, equipado: true };
  }
  if ('equipado' in figura) {
    delete figura.equipado;
  }

  recalcularDados(ctx, figura);

  if (!ctx.eventos.some((e) => e.tipo === 'equipo_cambiado')) {
    ctx.emitir({
      tipo: 'equipo_cambiado',
      figura: figura.id,
      equipado: itemsEquipados(figura),
      arma: figura.arma ?? null,
      ataque_dados: figura.ataque_dados,
      defensa_dados: figura.defensa_dados,
    });
  }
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
