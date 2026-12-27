import { soltarAlMorir } from './carga.js';
import { soltarBotin } from './botin.js';
import { clonar } from './estado.js';
import { terminarTurnoHeroe, consumirAccion } from './turno.js';
import { esDerrumbe } from '../geometria/movimiento.js';
import { zonaDeBusqueda } from './zona.js';
import { aplicarEfectos, esCartaPocion, resolverEntrada } from './efectos.js';
import { comprobarFin } from './fin.js';
import { anotarOroHallado } from './hallazgos.js';
import { hechizoDeFigura } from './hechizos.js';
import { estadoCon } from './objetos_nuevos.js';
import { quitarEstado } from './estados.js';
import { avisoDeRecoger, contarHeroeCaido } from './caidos.js';

/**
 * Calcula los candidatos de rescate para una figura de héroe a 0 PC:
 * (a) Pociones en equipo con cantidad >= 1, categoría 'pocion' y efectos con 'cura_cuerpo'.
 * (b) Hechizos en figura.hechizos no usados con efecto de curación sobre sí mismo o cualquier héroe,
 *     siempre que el héroe no haya actuado ya en su turno.
 * Devuelve un array de opciones { id } ordenadas por id.
 * Quien carga el oro de Ollar (R10) también puede salvarse así: es su única excepción (decisión 172, 20/12/2026).
 */
export function candidatosRescate(ctx, figura, { ignorarAccion = false } = {}) {
  const candidatos = [];
  const yaVistos = new Set();
  const catalogo = ctx.estado?.datos?.catalogo ?? {};

  // (a) Pociones
  for (const item of (figura?.equipo ?? [])) {
    const ref = typeof item === 'string' ? item : (item?.ref ?? item?.id);
    const cantidad = typeof item === 'object' && item?.cantidad !== undefined ? item.cantidad : 1;
    if (!ref || cantidad < 1) continue;

    const optId = `pocion:${ref}`;
    if (yaVistos.has(optId)) continue;

    const resuelta = resolverEntrada(catalogo, ref);
    const entrada = resuelta?.entrada ?? (ctx.catalogo ? ctx.catalogo(ref) : null);

    const esPocion = entrada?.categoria === 'pocion'
      || entrada?.tipo === 'pocion'
      || resuelta?.entrada?.categoria === 'pocion'
      || resuelta?.entrada?.tipo === 'pocion'
      || esCartaPocion(catalogo, ref);

    if (esPocion) {
      const tieneCurarPc = resuelta?.efectos?.some(
        (e) => e.tipo === 'curar' && (e.recurso === 'pc' || e.recurso === undefined)
      );

      let tieneFallbackCurar = false;
      if (!tieneCurarPc) {
        const efectos = entrada?.efectos;
        const tieneCuraCuerpo = Array.isArray(efectos)
          ? efectos.some((e) => typeof e === 'string' && (e === 'cura_cuerpo' || e.includes('cura_cuerpo')))
          : (typeof efectos === 'string' && (efectos === 'cura_cuerpo' || efectos.includes('cura_cuerpo')));
        const cifras = entrada?.cifras ?? {};
        const tieneCifraPc = (typeof cifras.puntos_corporales_restaurados === 'number' && cifras.puntos_corporales_restaurados > 0)
          || (typeof cifras.puntos_cuerpo === 'number' && cifras.puntos_cuerpo > 0)
          || (typeof cifras.pc === 'number' && cifras.pc > 0);
        tieneFallbackCurar = Boolean(tieneCuraCuerpo || tieneCifraPc || entrada?.cura_pc);
      }

      if (tieneCurarPc || tieneFallbackCurar) {
        candidatos.push({ id: optId });
        yaVistos.add(optId);
      }
    }
  }

  // (b) Hechizos
  const turno = ctx.estado?.turno ?? {};
  const yaActuo = turno.fase === 'heroes' && turno.actor === figura?.id && turno.accion_usada === true;
  if (!yaActuo || ignorarAccion) {
    for (const item of (figura?.hechizos ?? [])) {
      const ref = typeof item === 'string' ? item : (item?.ref ?? item?.id);
      const usado = (typeof item === 'object' && item?.usado === true) || hechizoDeFigura(figura, ref)?.usado === true;
      if (!ref || usado) continue;

      const optId = `hechizo:${ref}`;
      if (yaVistos.has(optId)) continue;

      const resuelta = resolverEntrada(catalogo, ref);
      const entrada = resuelta?.entrada ?? (ctx.catalogo ? ctx.catalogo(ref) : null);

      const tieneCurarPc = resuelta?.efectos?.some(
        (e) => e.tipo === 'curar' && (e.recurso === 'pc' || e.recurso === undefined)
      );

      const config = resuelta?.objetivos ?? entrada?.objetivos ?? {};
      const tipoObj = config.tipo ?? entrada?.objetivo ?? 'heroe_o_monstruo';
      const texto = typeof entrada?.efecto === 'string'
        ? entrada.efecto
        : (typeof entrada?.descripcion === 'string' ? entrada.descripcion : '');

      const cond1 = /(restaura|recupera|cura)/i.test(texto);
      const cond2 = /(puntos corporales|de cuerpo|pc)/i.test(texto);
      const cond3 = /(t[uú] mismo|ti mismo|sobre ti|incluido t[uú]|cualquier h[eé]roe)/i.test(texto);
      const puedeSobreSiMismo = tipoObj === 'lanzador'
        || config.incluye_lanzador === true
        || entrada?.incluye_lanzador === true
        || cond3
        || (tipoObj === 'heroe' && config.incluye_lanzador !== false);

      const esCurativo = (tieneCurarPc && puedeSobreSiMismo) || (cond1 && cond2 && cond3);

      if (esCurativo) {
        candidatos.push({ id: optId });
        yaVistos.add(optId);
      }
    }
  }

  candidatos.sort((a, b) => a.id.localeCompare(b.id));
  return candidatos;
}

export const IMAGEN_CURA_SIN_USAR = 'escena.general.cura_sin_usar';

/**
 * 25/12/2026: quien muere buscando tesoro con un hechizo de curarse sin gastar no puede lanzarlo (ya usó su acción).
 * La regla no cambia; esto devuelve el hechizo que llevaba para contárselo con una rima, o null si no es el caso.
 */
export function curaSinUsar(ctx, figura) {
  const turno = ctx.estado?.turno ?? {};
  if (figura?.bando !== 'heroe' || turno.fase !== 'heroes' || turno.actor !== figura.id) return null;
  if (turno.accion_usada !== true || turno.accion !== 'buscar_tesoro') return null;
  const opcion = candidatosRescate(ctx, figura, { ignorarAccion: true }).find((c) => c.id.startsWith('hechizo:'));
  if (!opcion) return null;
  const ref = opcion.id.slice('hechizo:'.length);
  const entrada = resolverEntrada(ctx.estado?.datos?.catalogo ?? {}, ref)?.entrada ?? (ctx.catalogo ? ctx.catalogo(ref) : null);
  return { ref, nombre: entrada?.nombre ?? 'El hechizo de curar' };
}

function contarCuraSinUsar(ctx, figura, cura, causa) {
  // El motor no sabe cómo se llama el personaje: {heroe} lo rellena el guion (07_JUGAR/controlador/guion.js).
  const aviso = avisoDeRecoger(ctx, figura); // una sola escena: también dice cómo recoger sus cosas
  const culpable = causa === 'trampa' ? 'y hallaste en la trampa un final taciturno.' : 'y un monstruo te dio un final taciturno.';
  ctx.emitir({
    tipo: 'momento',
    id: `cura_sin_usar_${figura.id}`,
    titulo: 'La cura en la mano',
    texto: `Buscando tesoros gastaste tu turno\n${culpable}\nMás te valía haberte recuperado:\nllevabas la cura y no la has usado.`,
    mesa: `{heroe} muere. ${cura.nombre} no se puede lanzar: ya gastó su acción buscando tesoro.${aviso ? ` ${aviso}` : ''}`,
    mesa_hace: 'app',
    imagen: IMAGEN_CURA_SIN_USAR,
    efectos: [],
    dados: [],
  });
  // Va justo detrás de la muerte: antes partiría la escena del golpe, y al final saldría ya en el turno de otro.
  const momento = ctx.eventos.pop();
  const iMuerte = ctx.eventos.findLastIndex((e) => e.tipo === 'figura_muerta' && e.figura === figura.id);
  ctx.eventos.splice(iMuerte < 0 ? ctx.eventos.length : iMuerte + 1, 0, momento);
}

/**
 * Aplica la muerte de un héroe o aliado:
 * - vivo = false (conserva pos: el cuerpo se queda)
 * - posesiones = figura.posesiones si existe, o refs únicos de equipo + 'oro' si oro > 0
 * - evento figura_muerta { figura, bando, causa, posesiones }
 * - Si es su turno de héroe -> terminarTurnoHeroe(ctx, figura, 'muerte')
 */
export function morir(ctx, figura, causa, { escena = true } = {}) {
  figura.vivo = false;
  // Campo misión 4: la pieza que llevaba (arcón) se queda en su casilla para que otro la coja.
  soltarAlMorir(ctx, figura);
  soltarBotin(ctx, figura, 'muerte');

  let posesiones;
  if (Array.isArray(figura.posesiones)) {
    posesiones = figura.posesiones;
  } else {
    const refs = [];
    for (const item of (figura.equipo ?? [])) {
      const r = typeof item === 'string' ? item : (item?.ref ?? item?.id);
      if (r && !refs.includes(r)) {
        refs.push(r);
      }
    }
    if (typeof figura.oro === 'number' && figura.oro > 0 && !refs.includes('oro')) {
      refs.push('oro');
    }
    posesiones = refs;
    figura.posesiones = posesiones;
  }

  ctx.emitir({
    tipo: 'figura_muerta',
    figura: figura.id,
    bando: figura.bando,
    causa: causa ?? 'desconocido',
    posesiones: [...posesiones],
  });
  if (escena && figura.bando === 'heroe') contarHeroeCaido(ctx, figura);

  const turno = ctx.estado?.turno;
  if (turno?.fase === 'heroes' && turno?.actor === figura.id) {
    terminarTurnoHeroe(ctx, figura, 'muerte');
  }

  if (figura.bando === 'aliado') {
    comprobarFin(ctx);
  }
}

/**
 * Trata el daño recibido tras haberse actualizado el campo pc de la figura.
 * - Monstruo/pnj a 0 PC: vivo = false, pos = null, figura_muerta y figura_retirada.
 * - Aliado a 0 PC: muere igual que un héroe sin rescate (sin pendiente).
 * - Héroe a 0 PC: emite heroe_a_cero; si tiene candidatos genera pendiente 'salvar_heroe';
 *   si no tiene candidatos, muere directamente.
 */
// A1 (M11, Bastión del Terror): el rey paga por cada monstruo abatido; el oro es para el héroe que da el golpe final.
function pagarBaja(ctx, figura, atacanteId) {
  const oro = ctx.estado.mision?.pago_por_baja?.[figura.ref];
  if (figura.bando !== 'monstruo' || typeof oro !== 'number' || oro <= 0 || atacanteId == null) return;
  const heroe = (ctx.estado.figuras ?? []).find((f) => f?.id === atacanteId);
  if (!heroe || heroe.bando !== 'heroe' || heroe.vivo === false) return;
  heroe.oro = (heroe.oro ?? 0) + oro;
  anotarOroHallado(heroe, oro);
  ctx.emitir({ tipo: 'tesoro_encontrado', actor: heroe.id, hallazgo: 'oro', oro, objeto: 'oro', especial: true });
}

/** Guarda de la muerte (R19): actúa sola, antes de ofrecer la poción. Se queda con 1 punto y el hechizo se gasta. */
function guardaDeLaMuerte(ctx, figura) {
  if (figura.bando !== 'heroe' && figura.bando !== 'aliado') return false;
  const activo = estadoCon(ctx.estado, figura, 'guarda_muerte');
  if (!activo) return false;
  figura.pc = 1;
  ctx.emitir({ tipo: 'muerte_evitada', figura: figura.id, con: 'hechizo', objeto: activo.ref, pc_restaurados: 1 });
  ctx.emitir({ tipo: 'pc_recuperados', figura: figura.id, cantidad: 1, pc_antes: 0, pc_despues: 1, origen: 'hechizo' });
  quitarEstado(ctx, figura, activo.ref);
  return true;
}

export function tratarDanoRecibido(ctx, figura, info = {}) {
  // Poción de Calidez: se recuerda si lo último que le ha hecho daño es el hielo (nucleo.js lo borra con su siguiente acción).
  if (figura?.bando === 'heroe') {
    if (info.hielo === true) figura.dano_hielo = true;
    else delete figura.dano_hielo;
  }
  if (!figura || figura.vivo === false || figura.pc > 0) {
    return;
  }
  if (guardaDeLaMuerte(ctx, figura)) return;

  const causa = info.origen ?? 'ataque';

  if (figura.bando === 'monstruo' || figura.bando === 'pnj') {
    figura.vivo = false;
    figura.pos = null;
    // 23/12/2026 (M11, M06): quién dio el golpe final, para los sucesos «derrotar» que entregan un artefacto (solo dura esta acción).
    if (info.atacante != null) (ctx._matadores ??= {})[figura.id] = info.atacante;
    ctx.emitir({
      tipo: 'figura_muerta',
      figura: figura.id,
      bando: figura.bando,
      causa,
    });
    ctx.emitir({
      tipo: 'figura_retirada',
      figura: figura.id,
      motivo: 'muerte',
    });
    pagarBaja(ctx, figura, info.atacante);
    return;
  }

  if (figura.bando === 'aliado') {
    morir(ctx, figura, causa);
    return;
  }

  if (figura.bando === 'heroe') {
    ctx.emitir({
      tipo: 'heroe_a_cero',
      figura: figura.id,
    });

    const candidatos = candidatosRescate(ctx, figura);
    if (candidatos.length === 0) {
      const cura = curaSinUsar(ctx, figura);
      morir(ctx, figura, causa, { escena: !cura });
      if (cura) contarCuraSinUsar(ctx, figura, cura, causa);
      return;
    }

    const opciones = [...candidatos, { id: 'morir' }];
    const contexto = {
      origen: causa,
    };
    if (info.atacante !== undefined) contexto.atacante = info.atacante;
    if (info.trampa !== undefined) contexto.trampa = info.trampa;
    if (info.continuar !== undefined) contexto.continuar = info.continuar;

    ctx.estado.pendiente = {
      tipo: 'eleccion',
      para: 'salvar_heroe',
      actor: figura.id,
      opciones,
      contexto,
    };
  }
}

/**
 * Resolutor para el pendiente 'salvar_heroe':
 * - 'morir': ejecuta morir()
 * - 'pocion:ref': gasta 1 unidad, cura pc fijos del catálogo (mínimo 1, tope en pc_max),
 *   emite pocion_bebida, pc_recuperados, muerte_evitada.
 * - 'hechizo:ref': marca usado: true, consumirAccion si es su turno de héroe, cura pc fijos (mín 1),
 *   emite hechizo_lanzado, pc_recuperados, muerte_evitada.
 * Si el daño provenía de una trampa y era su turno de héroe, el turno termina ('trampa').
 */
export function resolverRescate(ctx, { pendiente, accion }) {
  const figuraId = pendiente?.actor;
  const figura = (ctx.estado.figuras ?? []).find((f) => f && f.id === figuraId);
  if (!figura) {
    ctx.rechazar('no_encontrado');
  }

  const opcion = accion.opcion;

  if (opcion === 'morir') {
    morir(ctx, figura, pendiente.contexto?.origen ?? 'muerte');
    return;
  }

  const catalogo = ctx.estado?.datos?.catalogo ?? {};

  if (typeof opcion === 'string' && opcion.startsWith('pocion:')) {
    const ref = opcion.slice('pocion:'.length);

    // Gastar una unidad del equipo
    const equipo = figura.equipo ?? [];
    let indice = -1;
    for (let i = 0; i < equipo.length; i++) {
      const it = equipo[i];
      const r = typeof it === 'string' ? it : (it?.ref ?? it?.id);
      if (r === ref) {
        indice = i;
        break;
      }
    }
    if (indice >= 0) {
      const it = equipo[indice];
      if (typeof it === 'object' && it !== null && typeof it.cantidad === 'number' && it.cantidad > 1) {
        it.cantidad -= 1;
      } else {
        equipo.splice(indice, 1);
      }
    }

    const resuelta = resolverEntrada(catalogo, ref);
    const entrada = resuelta?.entrada ?? (ctx.catalogo ? ctx.catalogo(ref) : null);

    let efectos = [];
    if (Array.isArray(entrada?.efectos)) {
      efectos = entrada.efectos.map((e) => (typeof e === 'string' ? e : e?.tipo)).filter(Boolean);
    } else if (Array.isArray(resuelta?.efectos)) {
      efectos = resuelta.efectos.map((e) => (typeof e === 'string' ? e : e?.tipo)).filter(Boolean);
    }
    if (efectos.length === 0) {
      efectos = ['cura_cuerpo'];
    }

    ctx.emitir({
      tipo: 'pocion_bebida',
      actor: figura.id,
      pocion: ref,
      efectos,
    });

    const pcAntes = figura.pc ?? 0;
    let efectosAplicar = resuelta?.efectos?.filter(
      (e) => e.tipo === 'curar' && (e.recurso === 'pc' || e.recurso === undefined)
    );
    if (!efectosAplicar || efectosAplicar.length === 0) {
      const cifras = entrada?.cifras ?? {};
      let cifra = 1;
      if (typeof cifras.puntos_corporales_restaurados === 'number' && cifras.puntos_corporales_restaurados > 0) {
        cifra = cifras.puntos_corporales_restaurados;
      } else if (typeof cifras.puntos_cuerpo === 'number' && cifras.puntos_cuerpo > 0) {
        cifra = cifras.puntos_cuerpo;
      } else if (typeof cifras.pc === 'number' && cifras.pc > 0) {
        cifra = cifras.pc;
      } else if (typeof entrada?.cura_pc === 'number' && entrada.cura_pc > 0) {
        cifra = entrada.cura_pc;
      }
      efectosAplicar = [{ tipo: 'curar', recurso: 'pc', cantidad: cifra }];
    }

    const posEventosRescate = ctx.eventos.length;
    aplicarEfectos(ctx, {
      origenId: ref,
      lanzador: figura.id,
      objetivos: [figura.id],
      efectos: efectosAplicar,
      contexto: { origen: 'pocion' },
    });

    const rescate = { con: 'pocion', objeto: ref, pc_antes: pcAntes, contexto: pendiente.contexto ?? {} };
    if (ctx.estado.pendiente) { // la cura espera el dado de la mesa: el rescate se cierra al aportarlo
      ctx.estado.pendiente.contexto = { ...ctx.estado.pendiente.contexto, rescate: clonar(rescate) };
      return;
    }
    cerrarRescate(ctx, figura, rescate, posEventosRescate);
    return;
  }

  if (typeof opcion === 'string' && opcion.startsWith('hechizo:')) {
    const ref = opcion.slice('hechizo:'.length);

    // Marcar como usado
    const hechizos = figura.hechizos ?? [];
    for (let i = 0; i < hechizos.length; i++) {
      const it = hechizos[i];
      const r = typeof it === 'string' ? it : (it?.ref ?? it?.id);
      if (r === ref && !it?.usado) {
        if (typeof it === 'object' && it !== null) {
          it.usado = true;
        } else {
          hechizos[i] = { ref, usado: true };
        }
        break;
      }
    }

    if (ctx.estado.turno?.fase === 'heroes' && ctx.estado.turno?.actor === figura.id) {
      consumirAccion(ctx, 'lanzar_hechizo');
    }

    ctx.emitir({
      tipo: 'hechizo_lanzado',
      actor: figura.id,
      hechizo: ref,
      objetivos: [figura.id],
      desde: 'carta',
      pm_gastados: 0,
    });

    const resuelta = resolverEntrada(catalogo, ref);
    const entrada = resuelta?.entrada ?? (ctx.catalogo ? ctx.catalogo(ref) : null);

    const pcAntes = figura.pc ?? 0;
    let efectosAplicar = resuelta?.efectos?.filter(
      (e) => e.tipo === 'curar' && (e.recurso === 'pc' || e.recurso === undefined)
    );
    if (!efectosAplicar || efectosAplicar.length === 0) {
      const cifras = entrada?.cifras ?? {};
      let cifra = 1;
      if (typeof cifras.puntos_corporales_restaurados === 'number' && cifras.puntos_corporales_restaurados > 0) {
        cifra = cifras.puntos_corporales_restaurados;
      } else if (typeof cifras.puntos_cuerpo === 'number' && cifras.puntos_cuerpo > 0) {
        cifra = cifras.puntos_cuerpo;
      } else if (typeof cifras.pc === 'number' && cifras.pc > 0) {
        cifra = cifras.pc;
      } else if (typeof entrada?.cura_pc === 'number' && entrada.cura_pc > 0) {
        cifra = entrada.cura_pc;
      }
      efectosAplicar = [{ tipo: 'curar', recurso: 'pc', cantidad: cifra }];
    }

    const posEventosRescate = ctx.eventos.length;
    aplicarEfectos(ctx, {
      origenId: ref,
      lanzador: figura.id,
      objetivos: [figura.id],
      efectos: efectosAplicar,
      contexto: { origen: 'hechizo' },
    });

    const rescate = { con: 'hechizo', objeto: ref, pc_antes: pcAntes, contexto: pendiente.contexto ?? {} };
    if (ctx.estado.pendiente) { // la cura espera el dado de la mesa: el rescate se cierra al aportarlo
      ctx.estado.pendiente.contexto = { ...ctx.estado.pendiente.contexto, rescate: clonar(rescate) };
      return;
    }
    cerrarRescate(ctx, figura, rescate, posEventosRescate);
    return;
  }

  ctx.rechazar('objetivo_invalido');
}

/** Final de un rescate, con la cura ya aplicada: lo anuncia y, si fue una trampa en su turno (salvo un derrumbe), se lo termina. */
export function cerrarRescate(ctx, figura, rescate, desde = 0) {
  ctx.emitir({
    tipo: 'muerte_evitada',
    figura: figura.id,
    con: rescate.con,
    objeto: rescate.objeto,
    pc_restaurados: (figura.pc ?? 0) - rescate.pc_antes,
  });
  // muerte_evitada antes que pc_recuperados
  const iPc = ctx.eventos.findIndex((e, i) => i >= desde && e.tipo === 'pc_recuperados');
  if (iPc >= 0) ctx.eventos.splice(iPc, 0, ctx.eventos.pop());

  const trampa = rescate.contexto?.trampa;
  if (trampa && !esDerrumbe(trampa) && ctx.estado.turno?.fase === 'heroes' && ctx.estado.turno?.actor === figura.id) {
    terminarTurnoHeroe(ctx, figura, 'trampa');
  }
}

/**
 * Un monstruo reclama las posesiones de héroes muertos en su misma zona de búsqueda,
 * si no hay ningún héroe o aliado vivo en dicha zona.
 */
export function reclamarPosesiones(ctx, monstruo) {
  if (!monstruo || !monstruo.pos) return;

  const zona = zonaDeBusqueda(ctx.estado, monstruo);
  if (!zona || !Array.isArray(zona.casillas) || zona.casillas.length === 0) return;

  const casillasZona = new Set(zona.casillas);

  const figuras = ctx.estado.figuras ?? [];
  const hayHeroeOAliadoVivo = figuras.some((f) => {
    if (!f || f.vivo === false || f.pos == null) return false;
    if (f.bando !== 'heroe' && f.bando !== 'aliado') return false;
    return casillasZona.has(f.pos);
  });

  if (hayHeroeOAliadoVivo) return;

  for (const f of figuras) {
    if (!f || f.bando !== 'heroe' || f.vivo !== false || f.pos == null) continue;
    if (!Array.isArray(f.posesiones) || f.posesiones.length === 0) continue;
    if (!casillasZona.has(f.pos)) continue;

    ctx.emitir({
      tipo: 'posesiones_reclamadas',
      monstruo: monstruo.id,
      heroe: f.id,
      objetos: [...f.posesiones],
      eliminadas: true,
    });
    f.posesiones = [];
  }
}
