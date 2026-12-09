import {
  comprobarBando,
  obtenerFiguraActor,
} from '../nucleo/comprobaciones.js';
import { comprobarTurnoDeFigura } from '../nucleo/turno.js';
import { figuraPorId } from '../nucleo/estado.js';
import { monstruosALaVista, zonaDeBusqueda } from '../nucleo/zona.js';
import {
  anotarOroHallado,
  anotarObjetoHallado,
  quitarOroHallado,
  quitarObjetoHallado,
} from '../nucleo/hallazgos.js';

export const tipo = 'recoger';
export const tanda = 'A3d';

function refDeItem(item) {
  if (typeof item === 'string') return item;
  return item?.ref ?? item?.id ?? null;
}

function tieneObjetoMuerto(muerto, objetoId) {
  if (!muerto) return false;
  if (objetoId === 'oro') {
    if ((muerto.oro ?? 0) > 0) return true;
    if (Array.isArray(muerto.posesiones) && muerto.posesiones.some((it) => refDeItem(it) === 'oro')) return true;
    if (Array.isArray(muerto.equipo) && muerto.equipo.some((it) => refDeItem(it) === 'oro')) return true;
    return false;
  }
  if (Array.isArray(muerto.posesiones)) {
    if (muerto.posesiones.some((it) => refDeItem(it) === objetoId)) return true;
  }
  if (Array.isArray(muerto.equipo)) {
    if (muerto.equipo.some((it) => refDeItem(it) === objetoId)) return true;
  }
  if (muerto.arma === objetoId) return true;
  return false;
}

function extraerObjetoMuerto(muerto, objetoId) {
  if (!muerto) return false;
  let extraido = false;

  if (Array.isArray(muerto.posesiones)) {
    const idx = muerto.posesiones.findIndex((it) => refDeItem(it) === objetoId);
    if (idx >= 0) {
      const it = muerto.posesiones[idx];
      if (typeof it === 'object' && typeof it.cantidad === 'number' && it.cantidad > 1) {
        it.cantidad -= 1;
      } else {
        muerto.posesiones.splice(idx, 1);
      }
      extraido = true;
    }
  }

  if (!extraido && Array.isArray(muerto.equipo)) {
    const idx = muerto.equipo.findIndex((it) => refDeItem(it) === objetoId);
    if (idx >= 0) {
      const it = muerto.equipo[idx];
      if (typeof it === 'object' && typeof it.cantidad === 'number' && it.cantidad > 1) {
        it.cantidad -= 1;
      } else {
        muerto.equipo.splice(idx, 1);
      }
      if (muerto.arma === objetoId) {
        muerto.arma = null;
      }
      if (Array.isArray(muerto.equipado)) {
        muerto.equipado = muerto.equipado.filter((id) => id !== objetoId);
      }
      extraido = true;
    }
  }

  if (!extraido && muerto.arma === objetoId) {
    muerto.arma = null;
    extraido = true;
  }

  if (objetoId === 'oro') {
    if ((muerto.oro ?? 0) > 0) {
      extraido = true;
    }
  }

  return extraido;
}

function listarTodosObjetosMuerto(muerto) {
  const lista = [];
  if (Array.isArray(muerto.posesiones)) {
    for (const it of muerto.posesiones) {
      const ref = refDeItem(it);
      if (ref) lista.push(ref);
    }
    muerto.posesiones = [];
  }
  if (Array.isArray(muerto.equipo)) {
    for (const it of muerto.equipo) {
      const ref = refDeItem(it);
      if (ref) lista.push(ref);
    }
    muerto.equipo = [];
  }
  if (muerto.arma) {
    if (!lista.includes(muerto.arma)) {
      lista.push(muerto.arma);
    }
    muerto.arma = null;
  }
  if (Array.isArray(muerto.equipado)) {
    muerto.equipado = [];
  }
  if ((muerto.oro ?? 0) > 0 && !lista.includes('oro')) {
    lista.push('oro');
  }
  return lista;
}

export function aplicar(ctx, accion) {
  const figura = obtenerFiguraActor(ctx);
  comprobarBando(ctx, figura, ['heroe', 'aliado']);
  comprobarTurnoDeFigura(ctx, figura);

  const desdeSolicitado = accion.desde;
  const esFiguraMuerta = (
    desdeSolicitado === 'figura_muerta'
    || accion.de != null
  );

  if (esFiguraMuerta) {
    const muertoId = accion.de ?? (ctx.estado.figuras ?? []).find((f) => (
      f
      && f.bando === 'heroe'
      && f.vivo === false
      && f.pos
      && zonaDeBusqueda(ctx.estado, figura).casillas.includes(f.pos)
      && (!accion.objeto || tieneObjetoMuerto(f, accion.objeto))
    ))?.id ?? (ctx.estado.figuras ?? []).find((f) => (
      f
      && f.bando === 'heroe'
      && f.vivo === false
      && f.pos
      && zonaDeBusqueda(ctx.estado, figura).casillas.includes(f.pos)
    ))?.id;

    if (!muertoId) {
      ctx.rechazar('objetivo_invalido');
    }
    const muerto = figuraPorId(ctx.estado, muertoId);
    if (!muerto || muerto.vivo !== false) {
      ctx.rechazar('objetivo_invalido');
    }

    const zona = zonaDeBusqueda(ctx.estado, figura);
    if (!muerto.pos || !zona.casillas.includes(muerto.pos)) {
      ctx.rechazar('objetivo_invalido');
    }

    if (monstruosALaVista(ctx.estado, figura).length > 0) {
      ctx.rechazar('monstruos_a_la_vista');
    }

    if (accion.objeto) {
      if (!tieneObjetoMuerto(muerto, accion.objeto)) {
        ctx.rechazar('objeto_no_poseido');
      }
      extraerObjetoMuerto(muerto, accion.objeto);
      if (accion.objeto === 'oro') {
        const cantOro = muerto.oro ?? 0;
        figura.oro = (figura.oro ?? 0) + cantOro;
        muerto.oro = 0;
        anotarOroHallado(figura, cantOro);
        quitarOroHallado(muerto, cantOro);
      } else {
        if (!Array.isArray(figura.equipo)) figura.equipo = [];
        figura.equipo.push({ ref: accion.objeto, equipado: false });
        anotarObjetoHallado(figura, accion.objeto);
        quitarObjetoHallado(muerto, accion.objeto);
      }
      ctx.emitir({
        tipo: 'objeto_recogido',
        actor: figura.id,
        objeto: accion.objeto,
        desde: 'figura_muerta',
      });
      return;
    }

    const lista = listarTodosObjetosMuerto(muerto);
    if (lista.length === 0) {
      ctx.rechazar('objeto_no_poseido');
    }

    for (const objId of lista) {
      if (objId === 'oro') {
        const cantOro = muerto.oro ?? 0;
        figura.oro = (figura.oro ?? 0) + cantOro;
        muerto.oro = 0;
        anotarOroHallado(figura, cantOro);
        quitarOroHallado(muerto, cantOro);
      } else {
        if (!Array.isArray(figura.equipo)) figura.equipo = [];
        figura.equipo.push({ ref: objId, equipado: false });
        anotarObjetoHallado(figura, objId);
        quitarObjetoHallado(muerto, objId);
      }
      ctx.emitir({
        tipo: 'objeto_recogido',
        actor: figura.id,
        objeto: objId,
        desde: 'figura_muerta',
      });
    }
    return;
  }

  if (desdeSolicitado === 'cofre' || desdeSolicitado === 'carta') {
    const objId = accion.objeto;
    if (!objId || typeof objId !== 'string') {
      ctx.rechazar('objetivo_invalido');
    }
    if (!Array.isArray(figura.equipo)) figura.equipo = [];
    figura.equipo.push({ ref: objId, equipado: false });
    anotarObjetoHallado(figura, objId);
    ctx.emitir({
      tipo: 'objeto_recogido',
      actor: figura.id,
      objeto: objId,
      desde: desdeSolicitado,
    });
    return;
  }

  // Por defecto: desde el suelo
  const pos = accion.pos ?? figura.pos;
  const objetosSuelo = ctx.estado.tablero?.objetos_suelo ?? [];
  let indice = -1;
  if (accion.objeto) {
    indice = objetosSuelo.findIndex((o) => (
      (o.ref === accion.objeto || o.id === accion.objeto)
      && (o.pos == null || o.pos === pos)
    ));
  } else {
    indice = objetosSuelo.findIndex((o) => o.pos === pos);
  }

  if (indice < 0) {
    // Si no hay en suelo pero hay un héroe muerto en la misma zona sin monstruos a la vista
    const muertoCercano = (ctx.estado.figuras ?? []).find((f) => (
      f
      && f.bando === 'heroe'
      && f.vivo === false
      && f.pos
      && zonaDeBusqueda(ctx.estado, figura).casillas.includes(f.pos)
      && (
        accion.objeto
          ? tieneObjetoMuerto(f, accion.objeto)
          : (
            (Array.isArray(f.posesiones) && f.posesiones.length > 0)
            || (Array.isArray(f.equipo) && f.equipo.length > 0)
            || ((f.oro ?? 0) > 0)
            || Boolean(f.arma)
          )
      )
    ));
    if (muertoCercano) {
      if (monstruosALaVista(ctx.estado, figura).length > 0) {
        ctx.rechazar('monstruos_a_la_vista');
      }
      if (accion.objeto) {
        if (!tieneObjetoMuerto(muertoCercano, accion.objeto)) {
          ctx.rechazar('objeto_no_poseido');
        }
        extraerObjetoMuerto(muertoCercano, accion.objeto);
        if (accion.objeto === 'oro') {
          const cantOro = muertoCercano.oro ?? 0;
          figura.oro = (figura.oro ?? 0) + cantOro;
          muertoCercano.oro = 0;
          anotarOroHallado(figura, cantOro);
          quitarOroHallado(muertoCercano, cantOro);
        } else {
          if (!Array.isArray(figura.equipo)) figura.equipo = [];
          figura.equipo.push({ ref: accion.objeto, equipado: false });
          anotarObjetoHallado(figura, accion.objeto);
          quitarObjetoHallado(muertoCercano, accion.objeto);
        }
        ctx.emitir({
          tipo: 'objeto_recogido',
          actor: figura.id,
          objeto: accion.objeto,
          desde: 'figura_muerta',
        });
        return;
      }
      const lista = listarTodosObjetosMuerto(muertoCercano);
      for (const objId of lista) {
        if (objId === 'oro') {
          const cantOro = muertoCercano.oro ?? 0;
          figura.oro = (figura.oro ?? 0) + cantOro;
          muertoCercano.oro = 0;
          anotarOroHallado(figura, cantOro);
          quitarOroHallado(muertoCercano, cantOro);
        } else {
          if (!Array.isArray(figura.equipo)) figura.equipo = [];
          figura.equipo.push({ ref: objId, equipado: false });
          anotarObjetoHallado(figura, objId);
          quitarObjetoHallado(muertoCercano, objId);
        }
        ctx.emitir({
          tipo: 'objeto_recogido',
          actor: figura.id,
          objeto: objId,
          desde: 'figura_muerta',
        });
      }
      return;
    }
    ctx.rechazar('objeto_no_poseido');
  }

  const objItem = objetosSuelo.splice(indice, 1)[0];
  const objRef = objItem.ref ?? objItem.id;
  if (!Array.isArray(figura.equipo)) figura.equipo = [];
  figura.equipo.push({ ref: objRef, equipado: false });
  anotarObjetoHallado(figura, objRef);
  ctx.emitir({
    tipo: 'objeto_recogido',
    actor: figura.id,
    objeto: objRef,
    desde: 'suelo',
  });
}

export function plantillas(estado, actor) {
  const figura = (estado?.figuras ?? []).find((f) => f && f.id === actor);
  if (!figura) return [];
  const plantillasLista = [];
  for (const obj of estado?.tablero?.objetos_suelo ?? []) {
    if (obj.pos === figura.pos) {
      plantillasLista.push({ tipo, actor, objeto: obj.ref ?? obj.id, desde: 'suelo' });
    }
  }
  const zona = zonaDeBusqueda(estado, figura);
  for (const f of estado?.figuras ?? []) {
    if (f && f.bando === 'heroe' && f.vivo === false && f.pos && zona?.casillas && zona.casillas.includes(f.pos)) {
      const posesiones = Array.isArray(f.posesiones) ? f.posesiones : [];
      const equipo = Array.isArray(f.equipo) ? f.equipo : [];
      const todos = [...posesiones, ...equipo];
      if (f.arma) todos.push(f.arma);
      if ((f.oro ?? 0) > 0) todos.push('oro');
      for (const it of todos) {
        const ref = typeof it === 'string' ? it : (it?.ref ?? it?.id);
        if (ref && !plantillasLista.some((p) => p.objeto === ref)) {
          plantillasLista.push({ tipo, actor, objeto: ref, de: f.id, desde: 'figura_muerta' });
        }
      }
      if (todos.length === 0 && !plantillasLista.some((p) => p.de === f.id)) {
        plantillasLista.push({ tipo, actor, de: f.id, desde: 'figura_muerta' });
      }
    }
  }
  return plantillasLista;
}

export function objetivos(estado, accion) {
  return [];
}
