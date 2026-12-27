import {
  comprobarBando,
  esActorEspecial,
  obtenerFiguraActor,
} from '../nucleo/comprobaciones.js';
import { entradaCatalogo, figuraPorId } from '../nucleo/estado.js';
import { consumirAccion } from '../nucleo/turno.js';
import { aplicarEfectos, heroesDeLaZona, resolverEntrada } from '../nucleo/efectos.js';
import { resolverDespertar } from '../nucleo/rotura_estados.js';
import { parseCasilla } from '../nucleo/coordenadas.js';
import { salaDe } from '../geometria/geometria.js';
import { estaInactiva } from '../nucleo/estados.js';
import { casillasPasoBrumoso, pasoBrumosoDe } from '../nucleo/objetos_nuevos.js';
import {
  PM_POR_HECHIZO,
  comoTerror,
  excluidoPorHechizo,
  hechizoDeFigura,
  lineaDeVisionHechizo,
  objetivosValidos,
  puedeLanzar,
  hechizosDelTurno,
  segundoHechizoPermitido,
} from '../nucleo/hechizos.js';

export const tipo = 'lanzar_hechizo';
export const tanda = 'A3d';

const BANDOS_LANZADORES = ['heroe', 'aliado', 'monstruo'];

export function aplicar(ctx, accion) {
  if (esActorEspecial(accion.actor)) {
    ctx.rechazar('no_permitido_a_figura');
  }

  const lanzador = obtenerFiguraActor(ctx);
  comprobarBando(ctx, lanzador, BANDOS_LANZADORES);
  if (lanzador.bando === 'heroe' && lanzador.requisado) ctx.rechazar('equipo_requisado');

  if (estaInactiva(ctx.estado, lanzador)) {
    ctx.rechazar('no_permitido_a_figura');
  }

  const turno = ctx.estado.turno;
  if (lanzador.bando === 'heroe' || lanzador.bando === 'aliado') {
    if (turno?.fase !== 'heroes') ctx.rechazar('fuera_de_fase');
    if (turno?.actor !== lanzador.id) ctx.rechazar('no_es_su_turno');
  } else {
    if (turno?.actor !== lanzador.id && turno?.actor !== 'zargon') ctx.rechazar('no_es_su_turno');
    if (turno?.fase !== 'zargon') ctx.rechazar('fuera_de_fase');
  }

  const catalogo = ctx.estado.datos?.catalogo ?? {};
  const resuelta = resolverEntrada(catalogo, accion.hechizo);
  const entrada = resuelta?.entrada ?? entradaCatalogo(ctx.estado, accion.hechizo);
  if (!entrada) {
    ctx.rechazar('objetivo_invalido');
  }

  const esTerror = entrada.tipo === 'terror';
  if ((lanzador.bando === 'heroe' || lanzador.bando === 'aliado') && esTerror) {
    ctx.rechazar('solo_zargon');
  }

  const infoHechizo = hechizoDeFigura(lanzador, accion.hechizo, catalogo);
  if (!infoHechizo) {
    ctx.rechazar('sin_hechizo');
  }

  if (infoHechizo.usado) {
    ctx.rechazar('hechizo_ya_usado');
  }

  const esSegundo = turno?.accion_usada === true && segundoHechizoPermitido(ctx.estado, lanzador, accion.hechizo);
  if (turno?.accion_usada === true && !esSegundo) {
    ctx.rechazar('accion_ya_usada');
  }

  // Decisión 102: un pergamino se gasta al leerlo y NO cuesta puntos de Mente.
  const usaPergamino = (accion.desde ?? infoHechizo.desde) === 'pergamino';
  let pmGastados = 0;
  if (!usaPergamino && lanzador.bando !== 'monstruo' && lanzador.pm !== undefined) {
    const coste = resuelta?.coste_pm ?? entrada.coste_pm ?? PM_POR_HECHIZO;
    if (lanzador.pm < coste) {
      ctx.rechazar('pm_insuficientes');
    }
    pmGastados = coste;
  }

  const efectosHechizo = resuelta?.efectos ?? entrada.efectos ?? [];
  const esGenio = efectosHechizo.some((e) => e?.tipo === 'genio');
  const hayObjetivos = accion.objetivos != null && (Array.isArray(accion.objetivos) ? accion.objetivos.length > 0 : true);
  const modoEfectivo = accion.parametros?.modo ?? (hayObjetivos ? 'ataque' : undefined);

  if (esGenio && modoEfectivo !== 'puerta' && modoEfectivo !== 'ataque') {
    ctx.rechazar('objetivo_invalido');
  }

  const config = resuelta?.objetivos ?? entrada.objetivos ?? {};
  const tipoObj = comoTerror(lanzador, accion.hechizo) ? 'heroe' : (config.tipo ?? entrada.objetivo ?? 'heroe_o_monstruo');
  const alcance = config.alcance ?? entrada.alcance ?? 'linea_de_vision';
  const esProyectil = (resuelta?.efectos ?? []).some((e) => e.tipo === 'proyectil');
  const requiereObjetivos = !(esGenio && modoEfectivo === 'puerta')
    && config.tipo !== 'area' && entrada.objetivo !== 'area' && !esProyectil;

  const objetivosEntrada = (esGenio && modoEfectivo === 'puerta')
    ? []
    : (accion.objetivos != null
      ? (Array.isArray(accion.objetivos) ? accion.objetivos : [accion.objetivos])
      // Un hechizo que solo va sobre quien lo lanza no pregunta el objetivo: es él mismo.
      : (config.tipo === 'lanzador' ? [lanzador.id] : []));

  if (requiereObjetivos && objetivosEntrada.length === 0) {
    ctx.rechazar('objetivo_invalido');
  }

  let listaIds = [];
  for (const item of objetivosEntrada) {
    const id = typeof item === 'string' ? item : item?.id;
    const obj = figuraPorId(ctx.estado, id);
    if (!obj || obj.vivo === false) {
      ctx.rechazar('objetivo_invalido');
    }

    const restricciones = catalogo.efectos_motor?.[accion.hechizo] ?? entrada;
    if (excluidoPorHechizo(ctx.estado, restricciones, obj, lanzador.id)) {
      ctx.rechazar('objetivo_no_afectado');
    }
    const facciones = Array.isArray(restricciones?.faccion) ? restricciones.faccion : (restricciones?.faccion ? [restricciones.faccion] : []);
    const soloRefs = Array.isArray(restricciones?.solo_refs) ? restricciones.solo_refs : [];
    if (facciones.length > 0 || soloRefs.length > 0) {
      const ficha = entradaCatalogo(ctx.estado, obj.ref) ?? {};
      const texto = [obj.ref, obj.faccion, obj.tipo, ficha.id, ficha.faccion, ficha.tipo, ficha.nombre]
        .filter(Boolean).join(' ').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      const afectado = soloRefs.includes(obj.ref) || facciones.some((f) => texto.includes(String(f).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()));
      if (!afectado) ctx.rechazar('objetivo_no_afectado');
    }
    if (tipoObj === 'heroe') {
      if (obj.bando !== 'heroe' && obj.bando !== 'aliado') {
        ctx.rechazar('objetivo_invalido');
      }
    } else if (tipoObj === 'monstruo') {
      if (obj.bando !== 'monstruo') {
        ctx.rechazar('objetivo_invalido');
      }
    } else if (tipoObj === 'lanzador') {
      if (obj.id !== lanzador.id) {
        ctx.rechazar('objetivo_invalido');
      }
    }

    const incluyeLanzador = config.incluye_lanzador
      ?? entrada.incluye_lanzador
      ?? (tipoObj !== 'monstruo');
    if (obj.id === lanzador.id && !incluyeLanzador && tipoObj !== 'lanzador') {
      ctx.rechazar('objetivo_invalido');
    }

    if (alcance === 'lanzador') {
      if (obj.id !== lanzador.id) ctx.rechazar('fuera_de_alcance');
    } else if (alcance === 'adyacente') {
      const p1 = parseCasilla(lanzador.pos);
      const p2 = parseCasilla(obj.pos);
      if (!p1 || !p2 || Math.abs(p1.c - p2.c) + Math.abs(p1.r - p2.r) !== 1) {
        ctx.rechazar('fuera_de_alcance');
      }
    } else if (alcance === 'linea_de_vision') {
      if (obj.id !== lanzador.id) {
        const los = lineaDeVisionHechizo(ctx.estado, lanzador.pos, obj.pos);
        if (!los.visible) ctx.rechazar('sin_linea_de_vision');
      }
    } else if (alcance === 'habitacion' || alcance === 'sala') {
      const geom = ctx.estado.datos?.geometria;
      if (geom && salaDe(geom, lanzador.pos) !== salaDe(geom, obj.pos)) {
        ctx.rechazar('fuera_de_alcance');
      }
    }
    listaIds.push(obj.id);
  }

  const esHeroesDeLaZona = efectosHechizo.some(
    (e) => e?.tipo === 'estado' && e?.sobre === 'heroes_de_la_zona'
  );
  if (esHeroesDeLaZona) {
    listaIds = heroesDeLaZona(ctx, lanzador.id);
  }

  if (!esSegundo) consumirAccion(ctx, 'lanzar_hechizo');
  if (lanzador.bando === 'heroe' || lanzador.bando === 'aliado') {
    turno.hechizos_turno = { actor: lanzador.id, ronda: turno.ronda, lista: [...hechizosDelTurno(ctx.estado, lanzador), accion.hechizo] };
  }

  const desde = accion.desde ?? infoHechizo.desde ?? 'carta';
  ctx.emitir({
    tipo: 'hechizo_lanzado',
    actor: lanzador.id,
    hechizo: accion.hechizo,
    objetivos: listaIds,
    desde,
    pm_gastados: pmGastados,
  });

  if (pmGastados > 0) {
    const pmAntes = lanzador.pm;
    lanzador.pm -= pmGastados;
    ctx.emitir({
      tipo: 'pm_cambiados',
      figura: lanzador.id,
      delta: -pmGastados,
      pm_antes: pmAntes,
      pm_despues: lanzador.pm,
      motivo: 'hechizo',
    });
  }

  // El pergamino se gasta antes de hacer efecto: si al leerlo cae (Paso brumoso sobre una trampa oculta), ya no lo lleva encima.
  if (desde === 'pergamino') {
    if (Array.isArray(lanzador.equipo)) {
      const idx = lanzador.equipo.findIndex((item) => (
        (typeof item === 'string' ? item : item?.ref ?? item?.id) === accion.hechizo
      ));
      if (idx >= 0) {
        const item = lanzador.equipo[idx];
        if (typeof item === 'object' && item.cantidad > 1) {
          item.cantidad -= 1;
        } else {
          lanzador.equipo.splice(idx, 1);
        }
      }
    }
  }

  aplicarEfectos(ctx, {
    origenId: accion.hechizo,
    lanzador: lanzador.id,
    objetivos: listaIds,
    parametros: accion.parametros ?? {},
    contexto: { origen: 'hechizo' },
  });

  if (desde !== 'pergamino') {
    const usosPor = entrada.usos_por ?? 'mision';
    if (usosPor === 'mision') {
      const idx = (lanzador.hechizos ?? []).findIndex((h) => (
        (typeof h === 'string' ? h : h?.ref ?? h?.id) === accion.hechizo && !h?.usado
      ));
      if (idx >= 0) {
        const item = lanzador.hechizos[idx];
        if (typeof item === 'object' && item !== null) {
          item.usado = true;
        } else {
          lanzador.hechizos[idx] = { ref: accion.hechizo, usado: true };
        }
      }
      ctx.emitir({
        tipo: 'hechizo_descartado',
        actor: lanzador.id,
        hechizo: accion.hechizo,
        motivo: 'usado',
      });
    }
  }
}

export function plantillas(estado, actor) {
  const figura = figuraPorId(estado, actor);
  if (figura?.bando === 'heroe' && figura.requisado) return [];
  if (
    !figura
    || figura.vivo === false
    || !figura.pos
    || !BANDOS_LANZADORES.includes(figura.bando)
    || estado.fin != null
    || ['ganada', 'perdida', 'abandonada'].includes(estado.mision?.estado)
    || estado.pendiente != null
    || (estado.turno?.accion_usada === true && !segundoHechizoPermitido(estado, figura, null))
  ) {
    return [];
  }

  if (figura.bando === 'heroe' || figura.bando === 'aliado') {
    if (estado.turno?.fase !== 'heroes' || estado.turno?.actor !== actor) return [];
  } else if (estado.turno?.fase !== 'zargon' || estado.turno?.actor !== actor) {
    return [];
  }

  const opcionesHechizos = [];
  for (const h of figura.hechizos ?? []) {
    const ref = typeof h === 'string' ? h : h?.ref ?? h?.id;
    if (ref && !h?.usado && puedeLanzar(estado, figura, ref).ok && !(figura.bando === 'heroe' && opcionesHechizos.some((o) => o.hechizo === ref))) {
      opcionesHechizos.push({ tipo, actor, hechizo: ref });
    }
  }
  for (const eq of figura.equipo ?? []) {
    const ref = typeof eq === 'string' ? eq : eq?.ref ?? eq?.id;
    if (ref && puedeLanzar(estado, figura, ref).ok) {
      opcionesHechizos.push({ tipo, actor, hechizo: ref });
    }
  }
  return opcionesHechizos;
}

export function objetivos(estado, accion) {
  const figura = figuraPorId(estado, accion?.actor);
  if (!figura || !accion?.hechizo) return [];
  return objetivosValidos(estado, figura, accion.hechizo);
}

/** Paso brumoso: para saber si se puede leer ahora hace falta una casilla de destino. */
export function parametrosDeEnsayo(estado, accion) {
  const efecto = pasoBrumosoDe(estado, accion?.hechizo);
  if (!efecto) return undefined;
  return { casilla: casillasPasoBrumoso(estado, figuraPorId(estado, accion.actor), efecto.alcance)[0] };
}

export const resolutores = { despertar: resolverDespertar };
