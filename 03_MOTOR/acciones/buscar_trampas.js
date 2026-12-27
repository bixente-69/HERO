import {
  comprobarBando,
  esActorEspecial,
  obtenerFiguraActor,
} from '../nucleo/comprobaciones.js';
import {
  comprobarTurnoDeFigura,
  consumirAccion,
} from '../nucleo/turno.js';
import { compararCasillas, parseCasilla } from '../nucleo/coordenadas.js';
import { salaDe } from '../geometria/geometria.js';
import { lineaDeVision } from '../geometria/vision.js';
import { enZona, monstruosALaVista, zonaDeBusqueda } from '../nucleo/zona.js';
import { busquedaProhibida } from './buscar_tesoro.js';

export const tipo = 'buscar_trampas';
export const tanda = 'A3b';

/**
 * 27/12/2026 (Kellar 3, nota B): las trampas con `regla: 'de_una_en_una'` se encuentran de una en una, la más cercana al que busca.
 * Mientras haya una a la vista sin activar ni desarmar en la zona, no aparece otra. No se avisa: los héroes lo descubren por su cuenta.
 */
function deUnaEnUna(trampas, hallazgos, enLaZona, figura) {
  const serie = (t) => t.regla === 'de_una_en_una';
  const suyas = hallazgos.filter(serie);
  if (!suyas.length) return hallazgos;
  const otras = hallazgos.filter((t) => !serie(t));
  if (trampas.some((t) => serie(t) && t.descubierta && !t.activada && !t.desactivada && enLaZona(t))) return otras;
  const yo = parseCasilla(figura.pos);
  const lejos = (t) => { const p = parseCasilla(t.pos); return Math.abs(p.c - yo.c) + Math.abs(p.r - yo.r); };
  const [cercana] = [...suyas].sort((a, b) => lejos(a) - lejos(b) || compararCasillas(a.pos, b.pos));
  return hallazgos.filter((t) => t === cercana || !serie(t));
}

export function aplicar(ctx, accion) {
  if (esActorEspecial(accion.actor)) {
    ctx.rechazar('no_permitido_a_figura');
  }

  const figura = obtenerFiguraActor(ctx);
  comprobarBando(ctx, figura, ['heroe', 'aliado']);
  comprobarTurnoDeFigura(ctx, figura);
  if (busquedaProhibida(ctx.estado, figura, 'trampas')) ctx.rechazar('busqueda_prohibida');

  if (ctx.estado.turno.accion_usada) {
    ctx.rechazar('accion_ya_usada');
  }

  const declaraciones = ctx.estado.turno?.declaraciones;
  const tieneDeclaracion =
    accion.declarada === true ||
    (Array.isArray(declaraciones) &&
      declaraciones.some((d) => d?.tipo === 'busqueda_trampas'));
  if (!tieneDeclaracion) {
    ctx.rechazar('declaracion_requerida');
  }

  const monstruos = monstruosALaVista(ctx.estado, figura);
  if (monstruos.length > 0) {
    ctx.rechazar('monstruos_a_la_vista');
  }

  const zona = zonaDeBusqueda(ctx.estado, figura);
  const trampas = ctx.estado.tablero?.trampas ?? [];
  const hallazgos = deUnaEnUna(
    trampas,
    trampas.filter((t) => !t.descubierta && !t.desactivada && enZona(zona, ctx.estado, t)),
    (t) => enZona(zona, ctx.estado, t),
    figura
  );

  if (hallazgos.length === 0 && zona.sala === null) {
    const geom = ctx.estado.datos.geometria;
    const hayTrampaEnSalaVisible = trampas.some((t) => {
      if (t.descubierta || t.desactivada || !t.pos) return false;
      const salaTrampa = salaDe(geom, t.pos);
      if (salaTrampa === null) return false;
      return lineaDeVision(ctx.estado, figura.pos, t.pos).visible;
    });
    if (hayTrampaEnSalaVisible) {
      ctx.rechazar('fuera_de_sala');
    }
  }

  consumirAccion(ctx, tipo);

  const evBusqueda = {
    tipo: 'busqueda_realizada',
    actor: accion.actor,
    que: 'trampas',
    hallazgos: hallazgos.map((t) => t.id),
  };
  if (zona.sala != null) {
    evBusqueda.zona = zona.sala;
  }
  ctx.emitir(evBusqueda);
  // A1: las trampas de cofre de los sucesos de misión se evitan si antes se buscaron trampas en la sala.
  if (zona.sala != null && ctx.estado.mision && typeof ctx.estado.mision === 'object') {
    const buscadas = Array.isArray(ctx.estado.mision.trampas_buscadas_en) ? ctx.estado.mision.trampas_buscadas_en : [];
    if (!buscadas.includes(zona.sala)) ctx.estado.mision.trampas_buscadas_en = [...buscadas, zona.sala];
  }

  for (const t of hallazgos) {
    const evTrampa = {
      tipo: 'trampa_descubierta',
      trampa: t.id,
      pos: t.pos,
      tipo_trampa: t.ref,
    };
    const ent = t.ref ? ctx.catalogo(t.ref) : null;
    if (ent?.anuncio) {
      evTrampa.anuncio = ent.anuncio;
    }
    ctx.emitir(evTrampa);
    t.descubierta = true;
  }
}

export function plantillas(estado, actor) {
  const turno = estado?.turno;
  if (!turno || turno.actor !== actor || turno.accion_usada) {
    return [];
  }
  const figura = estado?.figuras?.find((f) => f?.id === actor);
  if (
    !figura ||
    figura.vivo === false ||
    figura.pos == null ||
    figura.bando !== 'heroe' ||
    turno.fase !== 'heroes'
  ) {
    return [];
  }
  if (busquedaProhibida(estado, figura, 'trampas')) return [];
  return [{ tipo, actor, declarada: true }];
}

export function objetivos(estado, accion) {
  return [];
}
