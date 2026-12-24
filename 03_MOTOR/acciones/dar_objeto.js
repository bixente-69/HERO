import {
  comprobarBando,
  obtenerFiguraActor,
} from '../nucleo/comprobaciones.js';
import { figuraPorId } from '../nucleo/estado.js';
import { contiguas } from '../nucleo/combate.js';
import { zonaDeBusqueda } from '../nucleo/zona.js';
import { asegurarBase, quitarse, recalcularDados } from '../nucleo/equipo.js';
import {
  anotarObjetoHallado,
  quitarObjetoHallado,
} from '../nucleo/hallazgos.js';

export const tipo = 'dar_objeto';
export const tanda = 'A3d';

export function aplicar(ctx, accion) {
  const figura = obtenerFiguraActor(ctx);
  comprobarBando(ctx, figura, ['heroe', 'aliado']);
  if (figura.requisado) ctx.rechazar('equipo_requisado');

  // no_es_su_turno si el que da no tiene el turno
  if (ctx.estado.turno?.fase !== 'heroes' || ctx.estado.turno?.actor !== figura.id) {
    ctx.rechazar('no_es_su_turno');
  }

  const destId = accion.a ?? accion.destinatario;
  if (!destId || destId === figura.id) {
    ctx.rechazar('objetivo_invalido');
  }

  const destinatario = figuraPorId(ctx.estado, destId);
  if (!destinatario || destinatario.vivo === false || destinatario.bando !== 'heroe') {
    ctx.rechazar('objetivo_invalido');
  }
  if (destinatario.requisado) ctx.rechazar('equipo_requisado');

  const esAdyacente = contiguas(figura, destinatario);
  const zona = zonaDeBusqueda(ctx.estado, figura);
  const enMismaZona = Boolean(
    zona?.casillas
    && destinatario.pos
    && zona.casillas.includes(destinatario.pos)
  );

  if (!esAdyacente && !enMismaZona) {
    ctx.rechazar('objetivo_invalido');
  }

  const objetoId = accion.objeto;
  if (!objetoId || typeof objetoId !== 'string') {
    ctx.rechazar('objetivo_invalido');
  }

  const equipoGiver = Array.isArray(figura.equipo) ? figura.equipo : [];
  const esEse = (it) => (typeof it === 'string' ? it : (it?.ref ?? it?.id)) === objetoId;
  // Si tiene dos iguales, da el de la mochila y no el que lleva puesto.
  let indiceItem = equipoGiver.findIndex((it) => esEse(it) && it?.equipado !== true);
  if (indiceItem < 0) indiceItem = equipoGiver.findIndex(esEse);
  if (indiceItem < 0) {
    ctx.rechazar('objeto_no_poseido');
  }

  const itemDar = equipoGiver[indiceItem];
  if (typeof itemDar === 'object' && typeof itemDar.cantidad === 'number' && itemDar.cantidad <= 0) {
    ctx.rechazar('objeto_no_poseido');
  }

  const catalogo = ctx.estado?.datos?.catalogo ?? {};
  asegurarBase(catalogo, figura);
  asegurarBase(catalogo, destinatario);

  if (typeof itemDar === 'object' && typeof itemDar.cantidad === 'number' && itemDar.cantidad > 1) {
    itemDar.cantidad -= 1; // le queda otro: el que lleve puesto sigue puesto
  } else {
    if (itemDar?.equipado === true || !equipoGiver.some((it, i) => i !== indiceItem && esEse(it))) quitarse(catalogo, figura, objetoId);
    figura.equipo.splice(indiceItem, 1);
  }
  recalcularDados(ctx, figura);

  // Añadir al destinatario (desequipado)
  if (!Array.isArray(destinatario.equipo)) {
    destinatario.equipo = [];
  }
  const itemExistente = destinatario.equipo.find((it) => (
    (typeof it === 'string' ? it : (it?.ref ?? it?.id)) === objetoId
  ));
  if (itemExistente && typeof itemExistente === 'object' && typeof itemExistente.cantidad === 'number') {
    itemExistente.cantidad += 1;
  } else {
    destinatario.equipo.push({ ref: objetoId, equipado: false });
  }
  if ('equipado' in destinatario) {
    delete destinatario.equipado;
  }
  recalcularDados(ctx, destinatario);

  if (quitarObjetoHallado(figura, objetoId)) {
    anotarObjetoHallado(destinatario, objetoId);
  }

  ctx.emitir({
    tipo: 'objeto_transferido',
    de: figura.id,
    a: destId,
    objeto: objetoId,
  });
}

export function plantillas(estado, actor) {
  const figura = (estado?.figuras ?? []).find((f) => f && f.id === actor);
  if (!figura || !Array.isArray(figura.equipo)) return [];
  const plantillasLista = [];
  for (const it of figura.equipo) {
    const ref = typeof it === 'string' ? it : (it?.ref ?? it?.id);
    if (ref) {
      plantillasLista.push({ tipo, actor, objeto: ref });
    }
  }
  return plantillasLista;
}

export function objetivos(estado, accion) {
  const actor = typeof accion === 'string' ? accion : accion?.actor;
  const figura = (estado?.figuras ?? []).find((f) => f && f.id === actor);
  if (!figura) return [];
  const zona = zonaDeBusqueda(estado, figura);
  return (estado?.figuras ?? [])
    .filter((f) => (
      f
      && f.id !== figura.id
      && f.bando === 'heroe'
      && f.vivo !== false
      && (contiguas(figura, f) || (zona?.casillas && f.pos && zona.casillas.includes(f.pos)))
    ))
    .map((f) => f.id);
}
