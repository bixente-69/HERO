// zargon.js — Activación de monstruos y turno de Zargon (A3c §6).

import { figuraPorId, entradaCatalogo } from './estado.js';
import { consumirAccion, gastarMovimiento } from './turno.js';
import { evaluarRuta } from '../geometria/movimiento.js';
import { ejecutarRuta } from '../acciones/mover.js';
import {
  dadosAtaquePorModalidad,
  dadosEfectivos,
  evaluarAlcanceAtaque,
  iniciarAtaque,
  perfilArma,
  registrarContinuacionAtaque,
} from './combate.js';
import { reclamarPosesiones } from './muerte.js';
import {
  ordenActivacion,
  planDeDominado,
  planDeMonstruo,
  rutaDeApartarse,
  elegirHechizoTerror,
} from './zargon_ia.js';
import { aplicar as lanzarHechizoAplicar } from '../acciones/lanzar_hechizo.js';
import { puedeLanzar } from './hechizos.js';
import { estaDominada, estaInactiva } from './estados.js';
import { armasPuestas, conArmaEnMano } from './equipo.js';
import { casillasDeLaTirada, dadosDeMovimiento } from '../acciones/tirar_movimiento.js';
import { tirarParaRomper } from './rotura_estados.js';
import { aplicarDanoVinculo } from './vinculo.js';
import { irAlPortal } from './portales.js';

let enActivacionSincrona = false;

function movimientoDeMonstruo(estado, figura) {
  if (typeof figura?.movimiento === 'number' && Number.isFinite(figura.movimiento)) {
    return Math.max(0, Math.floor(figura.movimiento));
  }
  const entrada = figura?.ref ? entradaCatalogo(estado, figura.ref) : null;
  const valor = entrada?.stats?.movimiento;
  if (typeof valor === 'number' && Number.isFinite(valor) && valor > 0) {
    return Math.floor(valor);
  }
  return 0;
}

function cifraDados(estado, figura, rol) {
  const clave = `${rol}_dados`;
  if (typeof figura?.[clave] === 'number') return figura[clave];
  if (figura?.bando !== 'monstruo') return null;
  const entrada = figura?.ref ? entradaCatalogo(estado, figura.ref) : null;
  const cifra = entrada?.stats?.[rol];
  return typeof cifra === 'number' ? cifra : null;
}

function hacerApartarse(ctx, monstruo) {
  if (ctx.estado.fin != null) return;
  if (!monstruo || monstruo.vivo === false || !monstruo.pos) return;
  const ruta = rutaDeApartarse(ctx.estado, monstruo.id);
  if (ruta && ruta.length > 0) {
    ejecutarRuta(ctx, monstruo, ruta);
  }
}

/** ¿Sigue pudiendo actuar en este turno de Zargon? Los de la lista pueden morir o librarse del hechizo antes de que les toque. */
function puedeActivarse(estado, id) {
  const figura = figuraPorId(estado, id);
  return Boolean(figura) && figura.vivo !== false && figura.pos != null && figura.oculto !== true
    && !(estado.turno?.monstruos_activados ?? []).includes(id)
    && (figura.bando === 'monstruo' || estaDominada(estado, figura));
}

/** Dados con los que pega cuerpo a cuerpo: los de su arma o, si la suya no ataca de cerca (un arco), los de la mejor que lleve puesta que sí. */
function dadosCuerpoACuerpo(ctx, figura) {
  const noVaDeCerca = (ref) => perfilArma(ref ? ctx.catalogo(ref) : null).noAdyacente;
  if (!noVaDeCerca(figura.arma)) return dadosAtaquePorModalidad(ctx, figura, 'cuerpo_a_cuerpo');
  const catalogo = ctx.estado.datos?.catalogo ?? {};
  const opciones = [null, ...armasPuestas(catalogo, figura).filter((ref) => !noVaDeCerca(ref))];
  return Math.max(...opciones.map((ref) => dadosAtaquePorModalidad(ctx, conArmaEnMano(catalogo, figura, ref), 'cuerpo_a_cuerpo') ?? 0));
}

/**
 * Dominación (24/12/2026): Zargon mueve al héroe «como un Monstruo» hacia el compañero más cercano y, si llega, le ataca cuerpo a cuerpo.
 * El héroe mueve lo que saquen sus propios dados. No usa hechizos, objetos ni habilidades.
 */
function activarDominado(ctx, heroe, { modo, restantes }) {
  const { turno } = ctx.estado;
  turno.actor = heroe.id;
  turno.movimiento = { total: 0, restante: 0, casillas_gastadas: 0, estado: 'sin_empezar' };
  turno.accion_usada = false;
  turno.accion = null;
  turno.monstruos_activados.push(heroe.id);
  ctx.emitir({ tipo: 'monstruo_activado', monstruo: heroe.id, orden: turno.monstruos_activados.length });
  const acabar = (motivo) => {
    if (motivo) ctx.emitir({ tipo: 'monstruo_inactivo', monstruo: heroe.id, motivo });
    turno.actor = 'zargon';
    return { suspendido: false };
  };
  if (estaInactiva(ctx.estado, heroe)) return acabar('inmovil');

  let plan = planDeDominado(ctx.estado, heroe.id, 0);
  if (!plan.ataca && plan.objetivo) {
    const tirada = ctx.tirar({ actor: heroe.id, para: 'movimiento', dados: { movimiento: dadosDeMovimiento(ctx.estado, heroe) } });
    const casillas = casillasDeLaTirada(ctx.estado, heroe, tirada?.dados ?? []);
    turno.movimiento = { total: casillas, restante: casillas, casillas_gastadas: 0, estado: 'sin_empezar' };
    ctx.emitir({ tipo: 'movimiento_asignado', actor: heroe.id, casillas });
    plan = planDeDominado(ctx.estado, heroe.id, casillas);
  }
  if (plan.motivo) return acabar(plan.motivo);
  ctx.emitir({ tipo: 'objetivo_elegido', monstruo: heroe.id, objetivo: plan.objetivo, criterio: 'mas_cercano_por_camino' });
  if (plan.ruta.length > 0) {
    const desde = heroe.pos;
    heroe.pos = plan.ruta[plan.ruta.length - 1];
    if (heroe.en_foso === true) heroe.en_foso = false;
    gastarMovimiento(ctx, plan.ruta.length);
    ctx.emitir({
      tipo: 'movimiento_realizado', actor: heroe.id, desde, hasta: heroe.pos, ruta: [...plan.ruta],
      gastadas: plan.ruta.length, restante: turno.movimiento.restante,
    });
  }
  if (!plan.ataca) return acabar();

  const objetivo = figuraPorId(ctx.estado, plan.objetivo);
  const dadosAtaque = dadosCuerpoACuerpo(ctx, heroe);
  const dadosDefensa = dadosEfectivos(ctx, objetivo, 'defensa');
  if (!(dadosAtaque > 0) || dadosDefensa == null) return acabar();
  consumirAccion(ctx, 'atacar');
  let resultado;
  enActivacionSincrona = true;
  try {
    resultado = iniciarAtaque(ctx, heroe, objetivo, {
      arma: null, modalidad: 'cuerpo_a_cuerpo', origen: 'normal', dadosAtaque, dadosDefensa,
      continuar: { zargon: { modo, monstruo: heroe.id, restantes: [...restantes], apartarse: false } },
    });
  } finally {
    enActivacionSincrona = false;
  }
  if (ctx.estado.pendiente != null || resultado?.suspendido) return { suspendido: true };
  return acabar();
}

export function activarMonstruo(ctx, id, opciones = {}) {
  const plan = opciones.plan;
  const modo = opciones.modo ?? 'uno';
  const restantes = opciones.restantes ?? [];

  const monstruo = figuraPorId(ctx.estado, id);
  if (!monstruo) {
    ctx.rechazar('no_encontrado');
  }
  if (estaDominada(ctx.estado, monstruo)) {
    if (plan) ctx.rechazar('no_permitido_a_figura');
    if (!puedeActivarse(ctx.estado, id)) ctx.rechazar('objetivo_invalido');
    return activarDominado(ctx, monstruo, { modo, restantes });
  }
  if (monstruo.bando === 'aliado') {
    ctx.rechazar('no_permitido_a_figura');
  }
  if (
    monstruo.bando !== 'monstruo' ||
    monstruo.vivo === false ||
    !monstruo.pos ||
    monstruo.oculto === true
  ) {
    ctx.rechazar('objetivo_invalido');
  }
  if (!Array.isArray(ctx.estado.turno.monstruos_activados)) {
    ctx.estado.turno.monstruos_activados = [];
  }
  if (ctx.estado.turno.monstruos_activados.includes(id)) {
    ctx.rechazar('duplicado');
  }

  // A3g decisión 93: tirada de despertar y manejo de monstruo inactivo
  tirarParaRomper(ctx, monstruo);
  if (estaInactiva(ctx.estado, monstruo)) {
    const tieneRuta = Array.isArray(plan?.ruta) && plan.ruta.length > 0;
    const tieneObjetivo = plan?.objetivo !== undefined && plan?.objetivo !== null;
    const tieneHechizo = plan?.hechizo !== undefined && plan?.hechizo !== null;
    if (tieneRuta || tieneObjetivo || tieneHechizo) {
      ctx.rechazar('no_permitido_a_figura');
    }
    ctx.estado.turno.monstruos_activados.push(id);
    const orden = ctx.estado.turno.monstruos_activados.length;
    ctx.emitir({ tipo: 'monstruo_activado', monstruo: id, orden });
    ctx.emitir({ tipo: 'monstruo_inactivo', monstruo: id, motivo: 'inmovil' });
    ctx.estado.turno.actor = 'zargon';
    return { suspendido: false };
  }

  const M = movimientoDeMonstruo(ctx.estado, monstruo);

  if (plan) {
    if (plan.ruta !== undefined && plan.ruta !== null) {
      if (!Array.isArray(plan.ruta)) {
        ctx.rechazar('ruta_invalida');
      }
      if (plan.ruta.length > 0) {
        const evaluacion = evaluarRuta(ctx.estado, id, plan.ruta);
        if (!evaluacion.ok && evaluacion.motivo === 'ruta_invalida') {
          ctx.rechazar('ruta_invalida', evaluacion.detalle);
        }
        if (M <= 0 || plan.ruta.length > M) {
          ctx.rechazar('sin_movimiento');
        }
        if (!evaluacion.ok) {
          ctx.rechazar(evaluacion.motivo, evaluacion.detalle);
        }
      }
    }

    if (plan.hechizo !== undefined && plan.hechizo !== null) {
      if (!Array.isArray(monstruo.hechizos) || monstruo.hechizos.length === 0) {
        ctx.rechazar('no_permitido_a_figura');
      }

      let hechizoId;
      let objetivosHechizo;
      if (typeof plan.hechizo === 'string') {
        hechizoId = plan.hechizo;
        objetivosHechizo = plan.objetivos ?? (plan.objetivo ? [plan.objetivo] : undefined);
      } else if (typeof plan.hechizo === 'object') {
        hechizoId = plan.hechizo.hechizo ?? plan.hechizo.id;
        objetivosHechizo = plan.hechizo.objetivos ?? (plan.hechizo.objetivo ? [plan.hechizo.objetivo] : (plan.objetivos ?? (plan.objetivo ? [plan.objetivo] : undefined)));
      }
      if (!hechizoId || typeof hechizoId !== 'string') {
        ctx.rechazar('objetivo_invalido');
      }

      const posFinal = (Array.isArray(plan.ruta) && plan.ruta.length > 0)
        ? plan.ruta[plan.ruta.length - 1]
        : monstruo.pos;
      const lanzadorSimulado = { ...monstruo, pos: posFinal };

      const validacion = puedeLanzar(ctx.estado, lanzadorSimulado, hechizoId, {
        objetivos: objetivosHechizo,
      });
      if (!validacion.ok) {
        ctx.rechazar(validacion.motivo);
      }
    } else if (plan.objetivo !== undefined && plan.objetivo !== null) {
      const obj = figuraPorId(ctx.estado, plan.objetivo);
      if (!obj) {
        ctx.rechazar('no_encontrado');
      }
      if (
        obj.vivo === false ||
        !obj.pos ||
        obj.oculto === true ||
        (obj.bando !== 'heroe' && obj.bando !== 'aliado')
      ) {
        ctx.rechazar('objetivo_invalido');
      }

      const posFinal = (Array.isArray(plan.ruta) && plan.ruta.length > 0)
        ? plan.ruta[plan.ruta.length - 1]
        : monstruo.pos;

      const atacanteSimulado = { ...monstruo, pos: posFinal };
      const alcance = evaluarAlcanceAtaque(
        ctx.estado,
        atacanteSimulado,
        obj,
        null,
        'cuerpo_a_cuerpo'
      );
      if (!alcance.ok) {
        ctx.rechazar(alcance.motivo);
      }
      if (cifraDados(ctx.estado, monstruo, 'ataque') == null) {
        ctx.rechazar('no_permitido_a_figura', 'sin cifra de ataque');
      }
      if (cifraDados(ctx.estado, obj, 'defensa') == null) {
        ctx.rechazar('objetivo_invalido', 'sin cifra de defensa');
      }
    }
  }

  // Preparar el turno del monstruo
  ctx.estado.turno.actor = id;
  ctx.estado.turno.movimiento = {
    total: M,
    restante: M,
    casillas_gastadas: 0,
    estado: 'sin_empezar',
  };
  ctx.estado.turno.accion_usada = false;
  ctx.estado.turno.accion = null;
  ctx.estado.turno.monstruos_activados.push(id);
  const orden = ctx.estado.turno.monstruos_activados.length;
  ctx.emitir({ tipo: 'monstruo_activado', monstruo: id, orden });
  reclamarPosesiones(ctx, monstruo);

  if (plan) {
    if (Array.isArray(plan.ruta) && plan.ruta.length > 0) {
      ejecutarRuta(ctx, monstruo, plan.ruta);
    }
    if (plan.hechizo !== undefined && plan.hechizo !== null) {
      if (!Array.isArray(monstruo.hechizos) || monstruo.hechizos.length === 0) {
        ctx.rechazar('no_permitido_a_figura');
      }

      let hechizoId;
      let objetivosHechizo;
      if (typeof plan.hechizo === 'string') {
        hechizoId = plan.hechizo;
        objetivosHechizo = plan.objetivos ?? (plan.objetivo ? [plan.objetivo] : undefined);
      } else if (typeof plan.hechizo === 'object') {
        hechizoId = plan.hechizo.hechizo ?? plan.hechizo.id;
        objetivosHechizo = plan.hechizo.objetivos ?? (plan.hechizo.objetivo ? [plan.hechizo.objetivo] : (plan.objetivos ?? (plan.objetivo ? [plan.objetivo] : undefined)));
      }

      const accionHechizo = {
        tipo: 'lanzar_hechizo',
        actor: id,
        hechizo: hechizoId,
        ...(objetivosHechizo !== undefined ? { objetivos: objetivosHechizo } : {}),
      };
      const ctxSub = { ...ctx, accion: accionHechizo };
      lanzarHechizoAplicar(ctxSub, accionHechizo);

      if (ctx.estado.pendiente != null) {
        const p = ctx.estado.pendiente;
        if (p.para === 'salvar_heroe' || p.para === 'despertar') {
          p.contexto = p.contexto ?? {};
          if (p.contexto.continuar === undefined) p.contexto.continuar = { zargon: { modo, monstruo: id, restantes: [...restantes], apartarse: false } };
        }
        return { suspendido: true };
      }
      ctx.estado.turno.actor = 'zargon';
      return { suspendido: false };
    }

    if (plan.objetivo !== undefined && plan.objetivo !== null) {
      ctx.emitir({
        tipo: 'objetivo_elegido',
        monstruo: id,
        objetivo: plan.objetivo,
        criterio: 'plan_de_zargon',
      });
      consumirAccion(ctx, 'atacar');
      const obj = figuraPorId(ctx.estado, plan.objetivo);
      const dadosAtq = dadosEfectivos(ctx, monstruo, 'ataque');
      const dadosDef = dadosEfectivos(ctx, obj, 'defensa');
      const continuar = {
        zargon: {
          modo,
          monstruo: id,
          restantes: [...restantes],
          apartarse: false,
        },
      };

      enActivacionSincrona = true;
      let resAtaque;
      try {
        resAtaque = iniciarAtaque(ctx, monstruo, obj, {
          arma: null,
          modalidad: 'cuerpo_a_cuerpo',
          origen: 'normal',
          dadosAtaque: dadosAtq,
          dadosDefensa: dadosDef,
          continuar,
        });
      } finally {
        enActivacionSincrona = false;
      }

      if (ctx.estado.pendiente != null || resAtaque?.suspendido) {
        return { suspendido: true };
      }
    }

    ctx.estado.turno.actor = 'zargon';
    return { suspendido: false };
  }

  // Sin plan: comprobar si lanza hechizo de Terror (hueco A3c-11)
  const eleccionHechizo = elegirHechizoTerror(ctx.estado, monstruo);
  if (eleccionHechizo) {
    const accionHechizo = {
      tipo: 'lanzar_hechizo',
      actor: id,
      hechizo: eleccionHechizo.hechizo,
      objetivos: eleccionHechizo.objetivos,
    };
    const ctxSub = { ...ctx, accion: accionHechizo };
    lanzarHechizoAplicar(ctxSub, accionHechizo);

    if (ctx.estado.pendiente != null) {
      const p = ctx.estado.pendiente;
      if (p.para === 'salvar_heroe' || p.para === 'despertar') {
        p.contexto = p.contexto ?? {};
        if (p.contexto.continuar === undefined) p.contexto.continuar = { zargon: { modo, monstruo: id, restantes: [...restantes], apartarse: false } };
      }
      return { suspendido: true };
    }
    ctx.estado.turno.actor = 'zargon';
    return { suspendido: false };
  }

  // Sin plan ni hechizo disponible: aplicar IA (§5)
  // 26/12/2026: sin camino andando, quien puede cruzar un espejo de la misión va hacia él; al otro lado sigue con lo que le quede.
  const portal = irAlPortal(ctx, monstruo, M);
  if (portal && !portal.cruza) {
    ctx.estado.turno.actor = 'zargon';
    return { suspendido: false };
  }
  const planIa = planDeMonstruo(portal
    ? { ...ctx.estado, figuras: ctx.estado.figuras.map((f) => (f.id === id ? { ...f, movimiento: portal.restante } : f)) }
    : ctx.estado, id);
  if (planIa.motivo) {
    ctx.emitir({
      tipo: 'monstruo_inactivo',
      monstruo: id,
      motivo: planIa.motivo,
    });
    ctx.estado.turno.actor = 'zargon';
    return { suspendido: false };
  }

  if (planIa.objetivo) {
    ctx.emitir({
      tipo: 'objetivo_elegido',
      monstruo: id,
      objetivo: planIa.objetivo,
      criterio: 'mas_cercano_por_camino',
    });

    if (Array.isArray(planIa.ruta) && planIa.ruta.length > 0) {
      ejecutarRuta(ctx, monstruo, planIa.ruta);
    }

    if (planIa.ataca) {
      consumirAccion(ctx, 'atacar');
      const obj = figuraPorId(ctx.estado, planIa.objetivo);
      const dadosAtq = dadosEfectivos(ctx, monstruo, 'ataque');
      const dadosDef = dadosEfectivos(ctx, obj, 'defensa');
      const continuar = {
        zargon: {
          modo,
          monstruo: id,
          restantes: [...restantes],
          apartarse: Boolean(planIa.apartarse),
        },
      };

      enActivacionSincrona = true;
      let resAtaque;
      try {
        resAtaque = iniciarAtaque(ctx, monstruo, obj, {
          arma: null,
          modalidad: 'cuerpo_a_cuerpo',
          origen: 'normal',
          dadosAtaque: dadosAtq,
          dadosDefensa: dadosDef,
          continuar,
        });
      } finally {
        enActivacionSincrona = false;
      }

      if (ctx.estado.pendiente != null || resAtaque?.suspendido) {
        return { suspendido: true };
      }

      if (planIa.apartarse) {
        hacerApartarse(ctx, monstruo);
      }
    }

    ctx.estado.turno.actor = 'zargon';
    return { suspendido: false };
  }

  ctx.estado.turno.actor = 'zargon';
  return { suspendido: false };
}

export function continuarActivacion(ctx, continuar) {
  if (enActivacionSincrona) return;
  if (ctx.estado.fin != null) return;
  const info = continuar?.zargon ?? continuar;
  if (!info) return;

  const monstruo = figuraPorId(ctx.estado, info.monstruo);
  if (info.apartarse && monstruo && monstruo.vivo !== false && monstruo.pos) {
    hacerApartarse(ctx, monstruo);
  }

  if (ctx.estado.fin != null) return;
  ctx.estado.turno.actor = 'zargon';

  if (info.modo === 'ejecutar') {
    activarPorOrden(ctx, [...(info.restantes ?? [])]);
  }
}

export function ejecutarZargon(ctx) {
  ctx.emitir({ tipo: 'turno_zargon_iniciado', ronda: ctx.estado.turno.ronda });
  if (ctx.evaluarMomentos) ctx.evaluarMomentos();
  activarPorOrden(ctx, [...ordenActivacion(ctx.estado)]);
}

/**
 * Vínculo protector (R19): la parte de quien leyó el pergamino se le quita antes de que actúe el siguiente monstruo.
 * Devuelve true si eso deja una pregunta abierta (cómo se salva); al contestarla siguen los monstruos que faltan.
 */
function saldarVinculo(ctx, restantes) {
  aplicarDanoVinculo(ctx);
  const pendiente = ctx.estado.pendiente;
  if (pendiente == null) return false;
  pendiente.contexto = pendiente.contexto ?? {};
  if (pendiente.contexto.continuar === undefined) {
    pendiente.contexto.continuar = { zargon: { modo: 'ejecutar', monstruo: null, restantes: [...restantes], apartarse: false } };
  }
  return true;
}

function activarPorOrden(ctx, restantes) {
  for (;;) {
    if (ctx.estado.fin != null) return;
    if (saldarVinculo(ctx, restantes)) return;
    if (restantes.length === 0) break;
    const siguienteId = restantes.shift();
    if (!puedeActivarse(ctx.estado, siguienteId)) continue;
    const res = activarMonstruo(ctx, siguienteId, { modo: 'ejecutar', restantes });
    if (res?.suspendido) {
      return;
    }
  }
  if (ctx.estado.fin == null) {
    ctx.emitir({ tipo: 'turno_zargon_terminado', ronda: ctx.estado.turno.ronda });
  }
}

registrarContinuacionAtaque(continuarActivacion);
