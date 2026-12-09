// zargon.js — Activación de monstruos y turno de Zargon (A3c §6).

import { figuraPorId, entradaCatalogo } from './estado.js';
import { consumirAccion } from './turno.js';
import { evaluarRuta } from '../geometria/movimiento.js';
import { ejecutarRuta } from '../acciones/mover.js';
import {
  dadosEfectivos,
  evaluarAlcanceAtaque,
  iniciarAtaque,
  registrarContinuacionAtaque,
} from './combate.js';
import { reclamarPosesiones } from './muerte.js';
import {
  ordenActivacion,
  planDeMonstruo,
  rutaDeApartarse,
  elegirHechizoTerror,
} from './zargon_ia.js';
import { aplicar as lanzarHechizoAplicar } from '../acciones/lanzar_hechizo.js';
import { puedeLanzar } from './hechizos.js';
import { estaInactiva } from './estados.js';
import { tirarParaRomper } from './rotura_estados.js';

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

export function activarMonstruo(ctx, id, opciones = {}) {
  const plan = opciones.plan;
  const modo = opciones.modo ?? 'uno';
  const restantes = opciones.restantes ?? [];

  const monstruo = figuraPorId(ctx.estado, id);
  if (!monstruo) {
    ctx.rechazar('no_encontrado');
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
  const planIa = planDeMonstruo(ctx.estado, id);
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
    const restantes = [...(info.restantes ?? [])];
    while (restantes.length > 0) {
      if (ctx.estado.fin != null) return;
      const siguienteId = restantes.shift();
      const res = activarMonstruo(ctx, siguienteId, { modo: 'ejecutar', restantes });
      if (res?.suspendido) {
        return;
      }
    }
    if (ctx.estado.fin == null) {
      ctx.emitir({ tipo: 'turno_zargon_terminado', ronda: ctx.estado.turno.ronda });
    }
  }
}

export function ejecutarZargon(ctx) {
  ctx.emitir({ tipo: 'turno_zargon_iniciado', ronda: ctx.estado.turno.ronda });
  if (ctx.evaluarMomentos) ctx.evaluarMomentos();
  const orden = ordenActivacion(ctx.estado);
  const restantes = [...orden];
  while (restantes.length > 0) {
    if (ctx.estado.fin != null) return;
    const siguienteId = restantes.shift();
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
