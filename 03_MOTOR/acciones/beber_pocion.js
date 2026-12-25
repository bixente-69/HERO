import {
  comprobarBando,
  obtenerFiguraActor,
} from '../nucleo/comprobaciones.js';
import { comprobarTurnoDeFigura } from '../nucleo/turno.js';
import { clonar, figuraPorId } from '../nucleo/estado.js';
import { contiguas } from '../nucleo/combate.js';
import { lineaDeVision } from '../geometria/vision.js';
import { aplicarEfectos, esCartaPocion, resolverEntrada } from '../nucleo/efectos.js';
import { buscarEnCatalogo } from '../nucleo/equipo.js';
import { daDosAtaques } from '../nucleo/equipo_pasivo.js';
import { soloTrasDefensa } from '../nucleo/tonico.js';

export const tipo = 'beber_pocion';
export const tanda = 'A3d';

// La Poción de Calidez también se bebe cuando se quiera: tras un daño de hielo solo cura más.
const MOMENTOS_LIBRES = ['cualquier_momento', 'despues_de_dano_de_hielo'];

export function aplicar(ctx, accion) {
  const figura = obtenerFiguraActor(ctx);
  if (figura.vivo === false) {
    ctx.rechazar('figura_muerta');
  }
  comprobarBando(ctx, figura, ['heroe', 'aliado']);
  if (figura.requisado) ctx.rechazar('equipo_requisado');

  const pocionId = accion.pocion;
  const catalogo = ctx.estado.datos?.catalogo ?? {};
  const entradaCatalogo = pocionId && typeof pocionId === 'string' ? buscarEnCatalogo(catalogo, pocionId) : null;
  const resuelta = pocionId && typeof pocionId === 'string' ? resolverEntrada(catalogo, pocionId) : null;
  const momento = entradaCatalogo?.momento ?? resuelta?.entrada?.momento ?? resuelta?.momento;

  if (!MOMENTOS_LIBRES.includes(momento)) {
    comprobarTurnoDeFigura(ctx, figura);
  }

  // Poción Heroica, «si la bebes antes de atacar»: gastada la acción ya no se ofrece, y así no se pierde entre los dos ataques.
  if (daDosAtaques(ctx.estado, pocionId) && ctx.estado.turno?.accion_usada === true) ctx.rechazar('accion_ya_usada');

  // Tónico de reflejos: se ofrece solo, después de la tirada de defensa. Bebido por gusto se perdería.
  if (soloTrasDefensa(ctx.estado, pocionId)) ctx.rechazar('fuera_de_fase');

  if (!pocionId || typeof pocionId !== 'string') {
    ctx.rechazar('objetivo_invalido');
  }

  if (!resuelta && !entradaCatalogo) {
    ctx.rechazar('objetivo_invalido');
  }

  const equipoLista = Array.isArray(figura.equipo) ? figura.equipo : [];
  const indiceItem = equipoLista.findIndex((it) => (
    (typeof it === 'string' ? it : (it?.ref ?? it?.id)) === pocionId
  ));
  if (indiceItem < 0) {
    ctx.rechazar('objeto_no_poseido');
  }

  const itemPocion = equipoLista[indiceItem];
  if (typeof itemPocion === 'object' && typeof itemPocion.cantidad === 'number' && itemPocion.cantidad <= 0) {
    ctx.rechazar('objeto_no_poseido');
  }

  const destId = accion.destinatario ?? figura.id;
  const destinatario = figuraPorId(ctx.estado, destId);
  if (!destinatario || destinatario.vivo === false || (destinatario.bando !== 'heroe' && destinatario.bando !== 'aliado')) {
    ctx.rechazar('objetivo_invalido');
  }

  if (destId !== figura.id) {
    const esContigua = contiguas(figura, destinatario);
    const esVisible = Boolean(
      figura.pos
      && destinatario.pos
      && lineaDeVision(ctx.estado, figura.pos, destinatario.pos).visible
    );
    if (!esContigua && !esVisible) {
      ctx.rechazar('sin_linea_de_vision');
    }
  }

  if (typeof itemPocion === 'object' && typeof itemPocion.cantidad === 'number' && itemPocion.cantidad > 1) {
    itemPocion.cantidad -= 1;
  } else {
    figura.equipo.splice(indiceItem, 1);
  }
  if ('equipado' in figura) {
    delete figura.equipado;
  }

  const efectosEntrada = resuelta?.efectos ?? entradaCatalogo?.efectos ?? [];
  const listaEfectos = efectosEntrada
    .map((e) => (typeof e === 'string' ? e : e?.tipo))
    .filter((tipo) => typeof tipo === 'string' && tipo.length > 0);

  const evPocion = {
    tipo: 'pocion_bebida',
    actor: figura.id,
    pocion: pocionId,
    efectos: listaEfectos,
  };
  if (accion.destinatario && accion.destinatario !== figura.id) {
    evPocion.destinatario = accion.destinatario;
  }
  ctx.emitir(evPocion);

  if (resuelta) {
    aplicarEfectos(ctx, {
      origenId: pocionId,
      lanzador: figura.id,
      objetivos: [destId],
      efectos: resuelta.efectos,
      contexto: { origen: 'pocion', origenId: pocionId },
    });
  }
}

export function plantillas(estado, actor) {
  const figura = (estado?.figuras ?? []).find((f) => f && f.id === actor);
  if (!figura || !Array.isArray(figura.equipo)) return [];
  const catalogo = estado?.datos?.catalogo ?? {};
  const plantillasLista = [];
  for (const it of figura.equipo) {
    const ref = typeof it === 'string' ? it : (it?.ref ?? it?.id);
    if (!ref) continue;
    const resuelta = resolverEntrada(catalogo, ref);
    const entrada = buscarEnCatalogo(catalogo, ref);
    const cat = resuelta?.entrada?.categoria ?? entrada?.categoria;
    const tip = resuelta?.entrada?.tipo ?? entrada?.tipo;
    if (cat === 'pocion' || tip === 'pocion' || esCartaPocion(catalogo, ref)) {
      if (daDosAtaques(estado, ref) && estado.turno?.accion_usada === true) continue;
      if (soloTrasDefensa(estado, ref)) continue;
      plantillasLista.push({ tipo, actor, pocion: ref });
    }
  }
  return plantillasLista;
}

export function objetivos(estado, accion) {
  return (estado?.figuras ?? [])
    .filter((f) => f && f.bando === 'heroe' && f.vivo !== false)
    .map((f) => f.id);
}
