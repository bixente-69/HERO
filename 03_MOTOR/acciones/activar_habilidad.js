import {
  comprobarBando,
  esActorEspecial,
  obtenerFiguraActor,
} from '../nucleo/comprobaciones.js';
import { figuraPorId } from '../nucleo/estado.js';
import { consumirAccion } from '../nucleo/turno.js';
import { lineaDeVision } from '../geometria/vision.js';
import {
  habilidadesDe,
  obtenerHabilidad,
  puedeActivar,
  ejecutarAtaqueEnLinea,
  ejecutarAtaqueAdicional,
  puedeApuntarRayo,
} from '../nucleo/habilidades.js';

export const tipo = 'activar_habilidad';
export const tanda = 'A3d';

export function aplicar(ctx, accion) {
  if (esActorEspecial(accion.actor)) {
    ctx.rechazar('no_permitido_a_figura');
  }

  const figura = obtenerFiguraActor(ctx);
  comprobarBando(ctx, figura, ['heroe', 'aliado']);

  if (typeof accion.habilidad !== 'string' || accion.habilidad.length === 0) {
    ctx.rechazar('objetivo_invalido');
  }

  const puede = puedeActivar(ctx.estado, figura, accion.habilidad, accion);
  if (!puede.ok) {
    ctx.rechazar(puede.motivo);
  }

  const entrada = puede.entrada;
  let targetFigura = null;
  if (entrada.objetivos?.tipo === 'enemigo' && !accion.objetivo) ctx.rechazar('objetivo_invalido');

  if (accion.objetivo) {
    targetFigura = figuraPorId(ctx.estado, accion.objetivo);
    if (!targetFigura || targetFigura.vivo === false) {
      ctx.rechazar('objetivo_invalido');
    }

    if (entrada.objetivos?.tipo === 'heroe') {
      if (targetFigura.bando !== 'heroe' && targetFigura.bando !== 'aliado') {
        ctx.rechazar('objetivo_invalido');
      }
    }

    // Ráfaga Arcana (16/12/2026): se apunta a un enemigo con las reglas de un disparo.
    if (entrada.objetivos?.tipo === 'enemigo' && entrada.objetivos?.alcance === 'disparo') {
      const apunta = puedeApuntarRayo(ctx.estado, figura, targetFigura);
      if (!apunta.ok) ctx.rechazar(apunta.motivo);
    }

    if (entrada.objetivos?.alcance === 'linea_de_vision') {
      if (targetFigura.id !== figura.id) {
        let vision = lineaDeVision(ctx.estado, figura.pos, targetFigura.pos);
        if (!vision.visible) {
          vision = lineaDeVision(ctx.estado, figura.pos, targetFigura.pos, { ignorarFiguras: true });
        }
        if (!vision.visible) {
          ctx.rechazar('sin_linea_de_vision');
        }
      }
    }
  } else {
    // Si la habilidad cura o requiere objetivo y no se especifica, comprobar si aplica a sí mismo
    const tieneCurar = (entrada.efectos ?? []).some((e) => e?.tipo === 'curar');
    if (tieneCurar && entrada.objetivos?.tipo === 'heroe') {
      targetFigura = figura;
    }
  }

  if (entrada.coste_pm > 0) {
    const coste = entrada.coste_pm;
    const pmAntes = figura.pm ?? 0;
    figura.pm = pmAntes - coste;
    ctx.emitir({
      tipo: 'pm_cambiados',
      figura: figura.id,
      delta: -coste,
      pm_antes: pmAntes,
      pm_despues: figura.pm,
      motivo: 'habilidad',
    });
  }

  if (entrada.gasta_accion === true) {
    consumirAccion(ctx, tipo);
  }

  const evHabilidad = {
    tipo: 'habilidad_activada',
    actor: figura.id,
    habilidad: accion.habilidad,
  };
  if (entrada.coste_pm > 0) {
    evHabilidad.pm_gastados = entrada.coste_pm;
  }
  if (accion.objetivo) {
    evHabilidad.objetivo = accion.objetivo;
  }
  ctx.emitir(evHabilidad);

  if (entrada.momento === 'tras_matar') {
    delete ctx.estado.turno.enemigo_eliminado;
    delete ctx.estado.turno.ultimo_enemigo_eliminado;
  }

  for (const efecto of entrada.efectos ?? []) {
    if (efecto.tipo === 'curar') {
      const destinatario = targetFigura ?? figura;
      const recurso = efecto.recurso === 'pm' ? 'pm' : 'pc';
      const actual = destinatario[recurso] ?? 0;
      const maximo = destinatario[`${recurso}_max`] ?? actual;
      const incremento = Math.max(0, Number(efecto.cantidad) || 0);
      const nuevo = Math.min(maximo, actual + incremento);
      destinatario[recurso] = nuevo;

      if (recurso === 'pc') {
        ctx.emitir({
          tipo: 'pc_recuperados',
          figura: destinatario.id,
          cantidad: nuevo - actual,
          pc_antes: actual,
          pc_despues: nuevo,
          origen: 'habilidad',
        });
      } else {
        ctx.emitir({
          tipo: 'pm_cambiados',
          figura: destinatario.id,
          delta: nuevo - actual,
          pm_antes: actual,
          pm_despues: nuevo,
          motivo: 'habilidad',
        });
      }
    } else if (efecto.tipo === 'ataque_en_linea') {
      ejecutarAtaqueEnLinea(ctx, figura, efecto, {
        ...accion,
        ...(accion.parametros ?? {}),
      });
    } else if (efecto.tipo === 'ataque_adicional') {
      ejecutarAtaqueAdicional(ctx, figura, efecto, {
        ...accion,
        entrada,
      });
    }
  }
}

export const resolutores = {};

export function plantillas(estado, actor) {
  const figura = figuraPorId(estado, actor);
  if (!figura || figura.vivo === false || !figura.pos) return [];
  const habilidades = habilidadesDe(estado?.datos?.catalogo, figura);
  const resultado = [];
  for (const id of habilidades) {
    resultado.push({ tipo, actor, habilidad: id });
  }
  return resultado;
}

export function objetivos(estado, accion) {
  const actor = typeof accion === 'string' ? accion : accion?.actor;
  const figura = figuraPorId(estado, actor);
  if (!figura || !accion?.habilidad) return [];
  const entrada = obtenerHabilidad(estado?.datos?.catalogo, accion.habilidad);
  if (!entrada) return [];

  if (entrada.objetivos?.tipo === 'enemigo' && entrada.objetivos?.alcance === 'disparo') {
    return (estado.figuras ?? [])
      .filter((f) => f && f.bando === 'monstruo' && f.vivo !== false && f.pos && puedeApuntarRayo(estado, figura, f).ok)
      .map((f) => f.id)
      .sort();
  }

  if (entrada.objetivos?.tipo === 'heroe') {
    return (estado.figuras ?? [])
      .filter((f) => (
        f
        && f.vivo !== false
        && f.pos
        && (f.bando === 'heroe' || f.bando === 'aliado')
        && (
          f.id === figura.id
          || lineaDeVision(estado, figura.pos, f.pos).visible
          || lineaDeVision(estado, figura.pos, f.pos, { ignorarFiguras: true }).visible
        )
      ))
      .map((f) => f.id)
      .sort();
  }

  return [];
}
