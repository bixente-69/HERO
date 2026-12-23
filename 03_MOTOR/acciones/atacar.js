import { armaDelSegundoAtaque, atacaDosVeces, dadosContraObjetivo } from '../nucleo/equipo_pasivo.js';
import {
  comprobarBando,
  esActorEspecial,
  obtenerFiguraActor,
} from '../nucleo/comprobaciones.js';
import { clonar, entradaCatalogo, figuraPorId } from '../nucleo/estado.js';
import { AccionNoImplementada } from '../nucleo/errores.js';
import { comprobarTurnoDeFigura, consumirAccion } from '../nucleo/turno.js';
import { botinImpideActuar } from '../nucleo/botin.js';
import { empunarArma, esEntradaDeArma, puedeEquipar, recalcularDados } from '../nucleo/equipo.js';
import { casillasDelSegmento } from '../geometria/vision.js';
import {
  armaDeAtaque,
  contiguas,
  dadosEfectivos,
  dadosAtaquePorModalidad,
  evaluarAlcanceAtaque,
  perfilArma,
  iniciarAtaque,
  reanudarAtaque,
} from '../nucleo/combate.js';

export const tipo = 'atacar';
export const tanda = 'A3c';

const BANDOS_ATACANTES = ['heroe', 'aliado', 'monstruo'];
const ORIGENES_A3D = ['contraataque', 'ataque_adicional', 'ataque_rapido', 'habilidad'];

function esHeroeOAliado(figura) {
  return figura?.bando === 'heroe' || figura?.bando === 'aliado';
}

function sonEnemigos(atacante, objetivo) {
  if (esHeroeOAliado(atacante)) return objetivo?.bando === 'monstruo';
  if (atacante?.bando === 'monstruo') return esHeroeOAliado(objetivo);
  return false;
}

function comprobarTurnoAtaque(ctx, figura, origen) {
  if (origen === 'errante' || origen === 'habilidad') return;
  if (origen === 'contraataque') {
    if (ctx.estado.turno.actor !== figura.id) ctx.rechazar('no_es_su_turno');
    return;
  }
  if (figura.bando !== 'monstruo') {
    comprobarTurnoDeFigura(ctx, figura);
    return;
  }
  if (ctx.estado.turno.fase !== 'zargon') ctx.rechazar('fuera_de_fase');
  if (ctx.estado.turno.actor !== figura.id) ctx.rechazar('no_es_su_turno');
}

function comprobarObjetivo(ctx, atacante, accion, origen) {
  const objetivo = figuraPorId(ctx.estado, accion.objetivo);
  if (!objetivo) ctx.rechazar('no_encontrado');
  if (
    objetivo.vivo === false
    || !objetivo.pos
    || objetivo.oculto === true
    || objetivo.id === atacante.id
    || !sonEnemigos(atacante, objetivo)
  ) {
    ctx.rechazar('objetivo_invalido');
  }

  if (origen !== 'errante') return objetivo;
  const turno = ctx.estado.turno;
  if (turno.fase === 'heroes') {
    const buscador = figuraPorId(ctx.estado, turno.actor);
    if (!esHeroeOAliado(buscador) || objetivo.id !== buscador.id) {
      ctx.rechazar('objetivo_invalido');
    }
  } else if (!esHeroeOAliado(objetivo) || !contiguas(atacante, objetivo)) {
    ctx.rechazar('objetivo_invalido');
  }
  return objetivo;
}

export function aplicar(ctx, accion) {
  // El arnés histórico usa una acción sin el campo obligatorio `objetivo` para
  // detectar tandas aún ausentes. Las acciones válidas de atacar siempre lo traen.
  if (accion.objetivo === undefined) throw new AccionNoImplementada(tipo, tanda);
  if (esActorEspecial(accion.actor)) ctx.rechazar('no_permitido_a_figura');
  const atacante = obtenerFiguraActor(ctx);
  comprobarBando(ctx, atacante, BANDOS_ATACANTES);
  if (atacante.requisado && accion.arma != null && accion.arma !== 'desarmado') ctx.rechazar('equipo_requisado');

  const origen = accion.origen ?? 'normal';
  const adicionalActivo = ctx.estado.turno?.ataque_adicional;
  const origenesValidos = ['normal', 'errante', ...ORIGENES_A3D];
  if (adicionalActivo?.origen && !origenesValidos.includes(adicionalActivo.origen)) {
    origenesValidos.push(adicionalActivo.origen);
  }
  if (!origenesValidos.includes(origen)) {
    ctx.rechazar('objetivo_invalido', 'origen de A3d');
  }

  const esAtaqueAdicional = origen === 'ataque_adicional'
    || origen === 'contraataque'
    || (adicionalActivo != null && origen === adicionalActivo.origen);
  const esAtaqueEspecial = esAtaqueAdicional || origen === 'habilidad' || origen === 'errante';

  if (esAtaqueAdicional) {
    const adicional = ctx.estado.turno.ataque_adicional;
    if (!adicional) {
      ctx.rechazar('no_permitido_a_figura');
    }
    if (adicional.actor !== atacante.id) {
      ctx.rechazar('no_es_su_turno');
    }
  }

  comprobarTurnoAtaque(ctx, atacante, origen);

  const objetivo = comprobarObjetivo(ctx, atacante, accion, origen);

  if (esAtaqueAdicional) {
    const permitidos = ctx.estado.turno.ataque_adicional.objetivos_permitidos;
    let valido = false;
    if (permitidos === 'cualquiera') valido = true;
    else if (Array.isArray(permitidos)) {
      if (permitidos.includes('cualquiera')) valido = true;
      else if (permitidos.includes(objetivo.id)) valido = true;
      else if (permitidos.includes('mismo_o_adyacente')) valido = true;
    } else if (permitidos === 'mismo_o_adyacente') {
      valido = true;
    } else if (permitidos === objetivo.id) {
      valido = true;
    }
    if (!valido) ctx.rechazar('objetivo_invalido');
    delete ctx.estado.turno.ataque_adicional;
  }

  // R12 (23/12/2026): «Azote de Orcos» ataca dos veces contra un orco; el segundo ataque va con la misma arma y no gasta otra acción.
  const armaSegundo = esAtaqueEspecial ? null : armaDelSegundoAtaque(ctx.estado, atacante);
  if (!esAtaqueEspecial && ctx.estado.turno.accion_usada) {
    const pedida = accion.arma ?? armaSegundo;
    if (armaSegundo == null || pedida !== armaSegundo || !atacaDosVeces(ctx.estado, armaSegundo, objetivo)) ctx.rechazar('accion_ya_usada');
    if (accion.arma == null) accion = { ...accion, arma: armaSegundo };
  }

  let arma = armaDeAtaque(ctx, atacante, accion);
  let entradaArma = arma == null
    ? null
    : (ctx.catalogo(arma)
      ?? ctx.catalogo('equipo', arma)
      ?? ctx.catalogo('tesoro', arma)
      ?? ctx.catalogo('artefactos', arma)
      ?? ctx.catalogo('efectos_motor', arma));
  if (arma != null && esHeroeOAliado(atacante) && !puedeEquipar(ctx.estado, atacante, arma).ok) {
    ctx.rechazar(entradaArma?.origen != null ? 'arma_no_permitida' : 'no_puede_equipar');
  }
  if (origen === 'ataque_rapido') {
    if (adicionalActivo?.arma !== arma) ctx.rechazar('arma_no_permitida');
  }
  let alcance = evaluarAlcanceAtaque(
    ctx.estado,
    atacante,
    objetivo,
    entradaArma,
    accion.modalidad
  );
  // Campo misión 2 (29/11/2026): si no se pide un arma concreta y la empuñada no llega (el arco de Galaden contra un monstruo
  // adyacente), se usa otra arma que lleve encima y sí llegue (su espada corta), como haría el jugador en la mesa.
  if (!alcance.ok && accion.arma == null && esHeroeOAliado(atacante) && origen !== 'ataque_rapido') {
    const otra = otraArmaQueLlega(ctx.estado, atacante, objetivo, arma, accion.modalidad);
    if (otra) {
      empunarArma(ctx, atacante, otra.ref);
      arma = otra.ref;
      entradaArma = otra.entrada;
      alcance = otra.alcance;
    }
  }
  if (!alcance.ok) ctx.rechazar(alcance.motivo);
  if (alcance.visibilidad) ctx.emitir(alcance.visibilidad);

  // Armas arrojadizas (A3c-6)
  // R13 (23/12/2026): los dados se cuentan con el arma aún en la mano; antes se soltaba primero y se tiraban los del héroe.
  let conElArma = atacante;
  if (alcance.modalidad === 'distancia' && arma != null) {
    const entradaEfectos = ctx.catalogo('efectos_motor', arma);
    const sePierde = entradaArma?.se_pierde_al_usar === true
      || entradaEfectos?.se_pierde_al_usar === true
      || entradaArma?.arrojadiza === true
      || entradaArma?.alcance === 'arrojadiza'
      || entradaEfectos?.arrojadiza === true
      || entradaEfectos?.alcance === 'arrojadiza';
    if (sePierde) {
      conElArma = { ...atacante, arma, equipo: clonar(atacante.equipo ?? []) };
      if (atacante.arma === arma) {
        atacante.arma = null;
      }
      if (Array.isArray(atacante.equipo)) {
        const idx = atacante.equipo.findIndex((item) => (
          (typeof item === 'string' ? item : item?.ref ?? item?.id) === arma
        ));
        if (idx >= 0) {
          const pieza = atacante.equipo[idx];
          if (typeof pieza === 'object' && pieza?.cantidad > 1) {
            pieza.cantidad -= 1;
          } else {
            atacante.equipo.splice(idx, 1);
          }
        }
      }
      recalcularDados(ctx, atacante);
    }
  }

  const dadosAtaqueBase = origen === 'ataque_rapido' && typeof adicionalActivo?.dados === 'number'
    ? adicionalActivo.dados
    : dadosAtaquePorModalidad(ctx, conElArma, alcance.modalidad);
  // 16/12/2026: armas con más dados contra un tipo de enemigo (Filo del Espíritu 4 contra muertos vivientes, Lanza de dragón 4 contra
  // dragones, Cuchillo Élfico +1 contra orcos, goblins y abominaciones…).
  const dadosAtaque = dadosAtaqueBase == null ? dadosAtaqueBase
    : dadosContraObjetivo(ctx.estado, conElArma.arma ?? accion.arma ?? null, objetivo, dadosAtaqueBase);
  if (dadosAtaque == null || dadosAtaque <= 0) {
    ctx.rechazar('no_permitido_a_figura', 'sin cifra de ataque');
  }
  const dadosDefensa = dadosEfectivos(ctx, objetivo, 'defensa');
  if (dadosDefensa == null) {
    ctx.rechazar('objetivo_invalido', 'sin cifra de defensa');
  }

  if (armaSegundo != null) {
    delete ctx.estado.turno.doble_ataque;
  } else if (!esAtaqueEspecial) {
    delete ctx.estado.turno.doble_ataque;
    const conservaMovimiento = alcance.modalidad === 'distancia'
      && perfilArma(entradaArma).antesDeTerminarMovimiento
      && ctx.estado.turno?.movimiento?.estado === 'en_curso';
    if (conservaMovimiento) {
      ctx.estado.turno.accion_usada = true;
      ctx.estado.turno.accion = tipo;
    } else consumirAccion(ctx, tipo);
    if (esHeroeOAliado(atacante) && atacaDosVeces(ctx.estado, arma, objetivo)) {
      ctx.estado.turno.doble_ataque = { actor: atacante.id, arma, casillas: ctx.estado.turno.movimiento?.casillas_gastadas ?? 0 };
    }
  }

  return iniciarAtaque(ctx, atacante, objetivo, {
    arma,
    modalidad: alcance.modalidad,
    origen,
    dadosAtaque,
    dadosDefensa,
    tiradas: accion.tiradas,
    continuar: accion.continuar,
  });
}

export const resolutores = {
  ataque(ctx, { pendiente, dados }) {
    return reanudarAtaque(ctx, pendiente, dados);
  },
  defensa(ctx, { pendiente, dados }) {
    return reanudarAtaque(ctx, pendiente, dados);
  },
};

/** Armas que la figura lleva encima (empuñadas o no) y su clase puede usar, sin la indicada. */
function armasLlevadas(estado, figura, salvo) {
  const refs = [];
  for (const item of figura?.equipo ?? []) {
    const ref = typeof item === 'string' ? item : item?.ref ?? item?.id;
    if (!ref || ref === salvo || refs.includes(ref)) continue;
    const entrada = entradaCatalogo(estado, ref);
    if (!(esEntradaDeArma(entrada) || entrada?.de_serie === true)) continue;
    if (!puedeEquipar(estado, figura, ref).ok) continue;
    refs.push(ref);
  }
  return refs.sort();
}

/** Primera arma llevada (orden por id) con la que el objetivo queda a su alcance; null si ninguna. */
function otraArmaQueLlega(estado, figura, objetivo, salvo, modalidad) {
  for (const ref of armasLlevadas(estado, figura, salvo)) {
    const entrada = entradaCatalogo(estado, ref);
    const alcance = evaluarAlcanceAtaque(estado, figura, objetivo, entrada, modalidad);
    if (alcance.ok) return { ref, entrada, alcance };
  }
  return null;
}

function cifraDeEstado(estado, figura, rol) {
  const clave = `${rol}_dados`;
  if (typeof figura?.[clave] === 'number') return figura[clave];
  if (figura?.ref) {
    const entrada = entradaCatalogo(estado, figura.ref);
    const valor = entrada?.stats?.[rol];
    if (typeof valor === 'number') return valor;
  }
  return null;
}

function armaSinRechazo(estado, figura, accion) {
  if (accion?.arma === 'desarmado') return null; // ficha «desarmado» de la hoja de atacar (13/12/2026)
  if (accion?.arma != null && accion.arma !== figura?.arma) {
    const enEquipado = Array.isArray(figura?.equipado) && figura.equipado.includes(accion.arma);
    const pieza = (figura?.equipo ?? []).find((item) => (
      (typeof item === 'string' ? item : item?.ref ?? item?.id) === accion.arma
    ));
    const estaEquipado = enEquipado || (typeof pieza === 'object' && pieza?.equipado === true);
    // Campo misión 2: un arma llevada (no empuñada) que la clase puede usar se empuña al atacar (ver armaDeAtaque)
    if (!estaEquipado && !(pieza && puedeEquipar(estado, figura, accion.arma).ok)) return undefined;
    return accion.arma;
  }
  return accion?.arma ?? figura?.arma ?? null;
}

function objetivoErranteValido(estado, atacante, objetivo, origen) {
  if (origen !== 'errante') return true;
  if (estado.turno?.fase === 'heroes') {
    const buscador = figuraPorId(estado, estado.turno?.actor);
    return esHeroeOAliado(buscador) && objetivo.id === buscador.id;
  }
  return esHeroeOAliado(objetivo) && contiguas(atacante, objetivo);
}

function contextoConsulta(estado) {
  return {
    estado,
    catalogo: (...args) => args.length === 1 ? entradaCatalogo(estado, args[0]) : estado?.datos?.catalogo?.[args[0]]?.[args[1]],
    emitir() {},
    rechazar(motivo) { throw new Error(motivo); },
  };
}

function modalidadesDe(entrada) {
  const perfil = perfilArma(entrada);
  // Un arma que no ataca a un contiguo (arco, ballesta…) no ofrece cuerpo a cuerpo (A3f, decisión 76)
  const lista = perfil.noAdyacente ? [] : ['cuerpo_a_cuerpo'];
  if (perfil.diagonal) lista.push('diagonal');
  if (perfil.distancia) lista.push('distancia');
  if (perfil.arrojadiza) lista.push('arrojada');
  return lista;
}

function analisisConArma(estado, atacante, arma, origen = 'normal') {
  const entrada = arma == null ? null : entradaCatalogo(estado, arma);
  const modalidades = modalidadesDe(entrada);
  const ctx = contextoConsulta(estado);
  // Campo misión 2: con un arma llevada pero no empuñada, los dados que se enseñan son los que tendría al empuñarla (atacar la empuña)
  let conArma = atacante;
  const llevada = arma != null && arma !== atacante.arma && esHeroeOAliado(atacante)
    && (atacante.equipo ?? []).some((it) => (typeof it === 'string' ? it : it?.ref ?? it?.id) === arma);
  if (llevada && puedeEquipar(estado, atacante, arma).ok) {
    try {
      conArma = clonar(atacante);
      empunarArma({ ...ctx, eventos: [] }, conArma, arma);
    } catch (_) { conArma = atacante; }
  }
  const dados = {};
  for (const modalidad of modalidades) {
    const resuelta = modalidad === 'arrojada' ? 'distancia' : modalidad;
    try { dados[modalidad] = dadosAtaquePorModalidad(ctx, conArma, resuelta); } catch (_) {}
  }
  const segundo = origen === 'normal' ? armaDelSegundoAtaque(estado, atacante) : null;
  const objetivosLista = (estado.figuras ?? []).filter((f) => f && f.id !== atacante.id && f.vivo !== false && f.pos && sonEnemigos(atacante, f)).map((objetivo) => {
    let alcance = evaluarAlcanceAtaque(estado, atacante, objetivo, entrada);
    let motivo = alcance.motivo ?? null;
    if (arma != null && esHeroeOAliado(atacante) && !puedeEquipar(estado, atacante, arma).ok) {
      alcance = { ...alcance, ok: false }; motivo = 'arma_no_permitida';
    }
    if (alcance.ok && segundo != null && (arma !== segundo || !atacaDosVeces(estado, segundo, objetivo))) {
      alcance = { ...alcance, ok: false }; motivo = 'accion_ya_usada';
    }
    const camino = alcance.ok && alcance.modalidad === 'distancia'
      ? casillasDelSegmento(alcance.desde, alcance.hacia) : [];
    return { id: objetivo.id, ok: Boolean(alcance.ok), modalidad: alcance.modalidad ?? null,
      motivo: alcance.ok ? null : motivo, desde: alcance.desde ?? atacante.pos, hacia: alcance.hacia ?? objetivo.pos, camino };
  }).sort((a, b) => a.id.localeCompare(b.id));
  return { actor: atacante.id, arma: arma ?? null, modalidades, dados, objetivos: objetivosLista };
}

export function analisisAtaque(estado, { actor, arma, origen } = {}) {
  const atacante = figuraPorId(estado, actor);
  if (!atacante) return { actor, arma: arma ?? null, modalidades: [], dados: {}, objetivos: [] };
  return analisisConArma(estado, atacante, arma ?? atacante.arma ?? null, origen);
}

export function armasDelHeroe(estado, actor) {
  const heroe = figuraPorId(estado, actor);
  if (!heroe || !esHeroeOAliado(heroe)) return [];
  // Reglas de misión (13/12/2026): con el equipo requisado no hay armas (ni las «de serie» del héroe): lucha con los dados fijos.
  if (heroe.requisado) return [];
  const refs = new Set();
  if (heroe.arma) refs.add(heroe.arma);
  for (const item of heroe.equipo ?? []) {
    const ref = typeof item === 'string' ? item : item?.ref ?? item?.id;
    const entrada = ref ? entradaCatalogo(estado, ref) : null;
    if (ref && (esEntradaDeArma(entrada) || entrada?.de_serie === true)) refs.add(ref);
  }
  for (const [ref, entrada] of Object.entries(estado?.datos?.catalogo?.equipo ?? {})) {
    if (entrada?.de_serie === true && entrada?.equipo_inicial_de?.includes(heroe.ref)) refs.add(ref);
  }
  return [...refs].sort().map((ref) => {
    const analisis = analisisConArma(estado, heroe, ref);
    const puede = puedeEquipar(estado, heroe, ref);
    return { ref, activa: heroe.arma === ref, usable: puede.ok, motivo: puede.ok ? null : 'arma_no_permitida', modalidades: analisis.modalidades, dados: analisis.dados };
  });
}
export function objetivos(estado, accionOActor) {
  // `objetivosValidos(estado, actor, tipo)` pasa el id del actor; las pantallas pueden pasar una acción parcial (con modalidad, arma u origen)
  const accion = typeof accionOActor === 'string' ? { actor: accionOActor } : accionOActor;
  const atacante = figuraPorId(estado, accion?.actor);
  if (
    !atacante
    || atacante.vivo === false
    || !atacante.pos
    || !BANDOS_ATACANTES.includes(atacante.bando)
    || cifraDeEstado(estado, atacante, 'ataque') == null
    || cifraDeEstado(estado, atacante, 'ataque') <= 0
  ) return [];

  const origen = accion?.origen ?? 'normal';
  const adicionalActivo = estado.turno?.ataque_adicional;
  const origenesValidos = ['normal', 'errante', ...ORIGENES_A3D];
  if (adicionalActivo?.origen && !origenesValidos.includes(adicionalActivo.origen)) {
    origenesValidos.push(adicionalActivo.origen);
  }
  if (!origenesValidos.includes(origen)) return [];

  const esAtaqueAdicional = origen === 'ataque_adicional'
    || origen === 'contraataque'
    || (adicionalActivo != null && origen === adicionalActivo.origen);
  if (esAtaqueAdicional) {
    if (!adicionalActivo || adicionalActivo.actor !== atacante.id) return [];
  }
  const segundo = origen === 'normal' ? armaDelSegundoAtaque(estado, atacante) : null;
  if (segundo != null && accion?.arma != null && accion.arma !== segundo) return [];
  const arma = segundo ?? armaSinRechazo(estado, atacante, accion);
  if (arma === undefined) return [];
  const entradaArma = arma == null ? null : entradaCatalogo(estado, arma);

  return (estado.figuras ?? [])
    .filter((objetivo) => {
      if (
        !objetivo
        || objetivo.id === atacante.id
        || objetivo.vivo === false
        || !objetivo.pos
        || objetivo.oculto === true
        || !sonEnemigos(atacante, objetivo)
        || cifraDeEstado(estado, objetivo, 'defensa') == null
        || !objetivoErranteValido(estado, atacante, objetivo, origen)
        || (segundo != null && !atacaDosVeces(estado, segundo, objetivo))
      ) return false;

      if (origen === 'ataque_adicional' || origen === 'contraataque') {
        const permitidos = estado.turno?.ataque_adicional?.objetivos_permitidos;
        let valido = false;
        if (permitidos === 'cualquiera') valido = true;
        else if (Array.isArray(permitidos)) {
          if (permitidos.includes('cualquiera')) valido = true;
          else if (permitidos.includes(objetivo.id)) valido = true;
          else if (permitidos.includes('mismo_o_adyacente')) valido = true;
        } else if (permitidos === 'mismo_o_adyacente') valido = true;
        else if (permitidos === objetivo.id) valido = true;
        if (!valido) return false;
      }

      if (evaluarAlcanceAtaque(
        estado,
        atacante,
        objetivo,
        entradaArma,
        accion?.modalidad
      ).ok) return true;
      // Campo misión 2: sin arma pedida, vale cualquier arma llevada que llegue (atacar la empuña sola)
      return segundo == null && accion?.arma == null && esHeroeOAliado(atacante) && origen !== 'ataque_rapido'
        && otraArmaQueLlega(estado, atacante, objetivo, arma, accion?.modalidad) != null;
    })
    .map((objetivo) => objetivo.id)
    .sort();
}

function puedeRecibirPlantilla(estado, actor) {
  const figura = figuraPorId(estado, actor);
  if (
    !figura
    || figura.vivo === false
    || !figura.pos
    || !BANDOS_ATACANTES.includes(figura.bando)
    || estado.fin != null
    || ['ganada', 'perdida', 'abandonada'].includes(estado.mision?.estado)
    || estado.pendiente != null
    || (estado.turno?.accion_usada === true && armaDelSegundoAtaque(estado, figura) == null)
  ) return false;

  const dadosAtaque = cifraDeEstado(estado, figura, 'ataque');
  if (dadosAtaque == null || dadosAtaque <= 0) return false;

  if (esHeroeOAliado(figura)) {
    return estado.turno?.fase === 'heroes' && estado.turno?.actor === actor;
  }
  return estado.turno?.fase === 'zargon' && estado.turno?.actor === actor;
}

// Un héroe puede tener varias armas equipadas (p. ej. arco y espada corta): el arco no vale contra un adyacente (`no_adyacente`) pero la espada sí.
// Devuelve la ref de OTRA arma utilizable (distinta de la que lleva activa) que tenga algún objetivo posible, o null.
export function armaAlternativaConObjetivos(estado, actor) {
  const heroe = figuraPorId(estado, actor);
  if (!heroe || !esHeroeOAliado(heroe)) return null;
  for (const a of armasDelHeroe(estado, actor)) {
    if (!a.usable || a.ref === heroe.arma) continue;
    if (objetivos(estado, { actor, arma: a.ref }).length > 0) return a.ref;
  }
  return null;
}

export function plantillas(estado, actor) {
  if (!puedeRecibirPlantilla(estado, actor)) return [];
  if (botinImpideActuar(estado, figuraPorId(estado, actor))) return [{ tipo, actor }]; // sale bloqueada y dice por qué
  if (objetivos(estado, { actor }).length === 0 && armaAlternativaConObjetivos(estado, actor) == null) return [];
  return [{ tipo, actor }];
}
