import { entradaCatalogo, figuraPorId } from '../nucleo/estado.js';
import { gruposDeHeroe, hechizosDeGrupo, lanzadorPermitido } from '../nucleo/hechizos.js';
import { resolverEntrada } from '../nucleo/efectos.js';
import { EXCLUSIVIDAD_DE_GRUPOS, HECHIZOS_POR_GRUPO, magiaDeHeroe, repartoDeMagia } from '../nucleo/reparto_magia.js';

export const tipo = 'asignar_hechizos';
export const tanda = 'A3d';

function compararCadenas(a, b) {
  const sa = String(a ?? '');
  const sb = String(b ?? '');
  if (sa < sb) return -1;
  if (sa > sb) return 1;
  return 0;
}

export function aplicar(ctx, accion) {
  if (ctx.estado.turno?.fase !== 'preparacion') {
    ctx.rechazar('fuera_de_fase');
  }

  if (accion.actor !== 'jugador' && accion.actor !== accion.heroe) {
    ctx.rechazar('no_permitido_a_figura');
  }

  const heroe = figuraPorId(ctx.estado, accion.heroe);
  if (!heroe) {
    ctx.rechazar('no_encontrado');
  }
  if (heroe.bando !== 'heroe') {
    ctx.rechazar('no_permitido_a_figura');
  }

  const cupoMagia = magiaDeHeroe(ctx.estado, heroe);
  if (!cupoMagia) {
    ctx.rechazar('no_permitido_a_figura');
  }

  if (accion.grupos === undefined && accion.hechizos === undefined) {
    ctx.rechazar('objetivo_invalido');
  }

  const reparto = repartoDeMagia(ctx.estado);
  const heroState = reparto.heroes.find((h) => h.heroe === accion.heroe);
  if (!heroState) {
    ctx.rechazar('no_permitido_a_figura');
  }

  if (accion.grupos !== undefined) {
    if (!Array.isArray(accion.grupos)) ctx.rechazar('objetivo_invalido');
    if (new Set(accion.grupos).size !== accion.grupos.length) ctx.rechazar('objetivo_invalido');
  }

  if (accion.hechizos !== undefined) {
    if (!Array.isArray(accion.hechizos)) ctx.rechazar('objetivo_invalido');
    if (new Set(accion.hechizos).size !== accion.hechizos.length) ctx.rechazar('objetivo_invalido');
  }

  const catalogo = ctx.estado.datos?.catalogo ?? {};
  const gruposCandidatos = [];
  const sueltosCandidatos = [];
  const hechizosNuevosSet = new Set();

  if (accion.grupos !== undefined) {
    for (const gId of accion.grupos) {
      const infoGrupo = heroState.grupos.find((g) => g.id === gId);
      if (!infoGrupo) {
        ctx.rechazar('objetivo_invalido');
      }
      const hechizosDelGrupo = infoGrupo.hechizos.map((h) => h.id);
      if (
        heroState.hechos.grupos.includes(gId) ||
        hechizosDelGrupo.some((hId) => heroState.hechos.hechizos.includes(hId))
      ) {
        ctx.rechazar('objetivo_invalido');
      }
      gruposCandidatos.push(gId);
      for (const hId of hechizosDelGrupo) {
        hechizosNuevosSet.add(hId);
      }
    }
  }

  if (accion.hechizos !== undefined) {
    const porGrupo = new Map();
    for (const hId of accion.hechizos) {
      const ent = entradaCatalogo(ctx.estado, hId) ?? resolverEntrada(catalogo, hId)?.entrada;
      if (!ent || ent.tipo !== 'heroico') {
        ctx.rechazar('objetivo_invalido');
      }
      if (heroState.hechos.hechizos.includes(hId)) {
        ctx.rechazar('objetivo_invalido');
      }
      if (hechizosNuevosSet.has(hId)) {
        ctx.rechazar('objetivo_invalido');
      }
      const g = ent.grupo;
      if (g) {
        if (!porGrupo.has(g)) porGrupo.set(g, []);
        porGrupo.get(g).push({ id: hId, ent });
      } else {
        const permitidos = heroState.cupo.grupos_sueltos ?? gruposDeHeroe(catalogo, heroe.ref);
        if (!permitidos.includes(g)) {
          ctx.rechazar('objetivo_invalido');
        }
        if (!lanzadorPermitido(ent, heroe.ref)) {
          ctx.rechazar('no_permitido_a_figura');
        }
        sueltosCandidatos.push(hId);
        hechizosNuevosSet.add(hId);
      }
    }

    for (const [grupo, itemsDelGrupo] of porGrupo) {
      const idsDelGrupo = itemsDelGrupo.map((it) => it.id);
      const delCatalogo = hechizosDeGrupo(catalogo, grupo, heroe.ref);
      const idsCatalogo = delCatalogo.map((e) => e.id);
      const grupoCompleto =
        idsCatalogo.length === HECHIZOS_POR_GRUPO &&
        idsCatalogo.every((id) => idsDelGrupo.includes(id));

      if (grupoCompleto) {
        for (const it of itemsDelGrupo) {
          if (!lanzadorPermitido(it.ent, heroe.ref)) {
            ctx.rechazar('no_permitido_a_figura');
          }
        }
        if (gruposCandidatos.includes(grupo) || heroState.hechos.grupos.includes(grupo)) {
          ctx.rechazar('objetivo_invalido');
        }
        gruposCandidatos.push(grupo);
        for (const id of idsCatalogo) {
          hechizosNuevosSet.add(id);
        }
      } else {
        const permitidos = heroState.cupo.grupos_sueltos ?? gruposDeHeroe(catalogo, heroe.ref);
        if (!permitidos.includes(grupo)) {
          ctx.rechazar('objetivo_invalido');
        }
        for (const it of itemsDelGrupo) {
          if (!lanzadorPermitido(it.ent, heroe.ref)) {
            ctx.rechazar('no_permitido_a_figura');
          }
          sueltosCandidatos.push(it.id);
          hechizosNuevosSet.add(it.id);
        }
      }
    }
  }

  if (gruposCandidatos.length === 0 && sueltosCandidatos.length === 0) {
    ctx.rechazar('objetivo_invalido');
  }

  if (EXCLUSIVIDAD_DE_GRUPOS) {
    for (const gId of gruposCandidatos) {
      const otro = reparto.heroes.find((h) => h.heroe !== accion.heroe && h.hechos?.grupos?.includes(gId));
      if (otro) {
        ctx.rechazar('hechizo_ya_repartido');
      }
    }
  }

  if (gruposCandidatos.length > heroState.faltan.grupos) {
    ctx.rechazar('cupo_de_magia_superado');
  }
  if (sueltosCandidatos.length > heroState.faltan.sueltos) {
    ctx.rechazar('cupo_de_magia_superado');
  }

  const hechizosNuevos = [...hechizosNuevosSet].sort(compararCadenas);

  if (!Array.isArray(heroe.hechizos)) heroe.hechizos = [];
  for (const id of hechizosNuevos) {
    heroe.hechizos.push({ ref: id });
  }

  const evento = {
    tipo: 'hechizos_asignados',
    heroe: heroe.id,
    hechizos: hechizosNuevos,
  };
  if (accion.grupos !== undefined) {
    evento.grupos = accion.grupos;
  }
  ctx.emitir(evento);
}

export function plantillas(estado, actor) {
  if (estado.turno?.fase !== 'preparacion') return [];
  const reparto = repartoDeMagia(estado);
  if (actor === 'jugador') {
    const list = [];
    for (const h of reparto.heroes) {
      if (!h.completo) {
        list.push({ tipo, actor, heroe: h.heroe });
      }
    }
    return list;
  }
  const f = figuraPorId(estado, actor);
  if (f?.bando === 'heroe') {
    const h = reparto.heroes.find((x) => x.heroe === actor);
    if (h && !h.completo) {
      return [{ tipo, actor, heroe: actor }];
    }
  }
  return [];
}

export function objetivos(estado, accion) {
  if (!accion?.heroe) return [];
  const reparto = repartoDeMagia(estado);
  const h = reparto.heroes.find((x) => x.heroe === accion.heroe);
  if (!h) return [];
  return h.grupos
    .filter((g) => g.elegible)
    .map((g) => g.id)
    .sort(compararCadenas);
}

export const resolutores = {
  objetivo(ctx, { pendiente, accion }) {
    const tipoCtx = pendiente?.contexto?.tipo;
    if (tipoCtx === 'grupo_hechizos') {
      const heroeId = pendiente.contexto?.heroe ?? pendiente.actor;
      const heroe = figuraPorId(ctx.estado, heroeId);
      if (!heroe) ctx.rechazar('no_encontrado');

      const opcionGrupo = accion.opcion;
      const gruposHeroe = gruposDeHeroe(ctx.estado.datos?.catalogo ?? {}, heroe.ref);
      const grupo = gruposHeroe.find((g) => String(g).toLowerCase() === String(opcionGrupo).toLowerCase()) ?? opcionGrupo;
      if (pendiente.opciones && Array.isArray(pendiente.opciones)) {
        const valida = pendiente.opciones.some((opt) => (
          (typeof opt === 'string' ? opt : opt?.id) === opcionGrupo
        ));
        if (!valida) ctx.rechazar('objetivo_invalido');
      }

      const catalogo = ctx.estado.datos?.catalogo ?? {};
      const hechizos = hechizosDeGrupo(catalogo, grupo, heroe.ref);
      if (hechizos.length === 0) ctx.rechazar('objetivo_invalido');

      if (!Array.isArray(heroe.hechizos)) heroe.hechizos = [];
      const ids = [];
      for (const h of hechizos) {
        const id = typeof h === 'string' ? h : h.id;
        heroe.hechizos.push({ ref: id });
        ids.push(id);
      }

      ctx.emitir({
        tipo: 'hechizos_asignados',
        heroe: heroe.id,
        grupos: [grupo],
        hechizos: ids,
      });
      return;
    }

    if (tipoCtx === 'reparto_terror') {
      const opcion = accion.opcion;
      if (pendiente.opciones && Array.isArray(pendiente.opciones)) {
        const valida = pendiente.opciones.some((opt) => (
          typeof opt === 'string' ? opt === opcion : opt?.id === opcion
        ));
        if (!valida) ctx.rechazar('objetivo_invalido');
      }

      const monstruoId = pendiente.contexto?.monstruo ?? opcion;
      const hechizoId = pendiente.contexto?.hechizo
        ?? (opcion !== monstruoId ? opcion : null)
        ?? opcion;
      const monstruo = figuraPorId(ctx.estado, monstruoId);
      if (!monstruo) ctx.rechazar('no_encontrado');

      if (!Array.isArray(monstruo.hechizos)) monstruo.hechizos = [];
      monstruo.hechizos.push({ ref: hechizoId });

      ctx.emitir({
        tipo: 'hechizos_asignados',
        heroe: monstruo.id,
        hechizos: [hechizoId],
      });
      return;
    }

    ctx.rechazar('objetivo_invalido');
  },
};
