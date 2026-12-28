import { nombreSinArma } from '../../05_NUCLEO/src/huecos.js';
import { armaDelSegundoAtaque, atacaDosVeces, dadosContraObjetivo, estadoDeDosAtaques, segundoAtaqueLibre } from '../nucleo/equipo_pasivo.js';
import {
  comprobarBando,
  esActorEspecial,
  obtenerFiguraActor,
} from '../nucleo/comprobaciones.js';
import { clonar, entradaCatalogo, figuraPorId } from '../nucleo/estado.js';
import { AccionNoImplementada } from '../nucleo/errores.js';
import { comprobarTurnoDeFigura, consumirAccion } from '../nucleo/turno.js';
import { botinImpideActuar } from '../nucleo/botin.js';
import { ajustarMano, conArmaEnMano, empunarArma, esEntradaDeArma, itemsEquipados, obligaAQuitar, puedeUsar, recalcularDados } from '../nucleo/equipo.js';
import { casillasDelSegmento } from '../geometria/vision.js';
import { estadoCon, sumaDeEstados } from '../nucleo/objetos_nuevos.js';
import { quitarEstado } from '../nucleo/estados.js';
import { resolverTonico } from '../nucleo/tonico.js';
import {
  armaDeAtaque,
  contiguas,
  dadosEfectivos,
  dadosAtaquePorModalidad,
  dadosDeEstados,
  dificultadDeTiro,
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

  // R12 (23/12/2026): «Azote de Orcos» ataca dos veces contra orcos y goblins; el segundo ataque va con la misma arma y no gasta otra acción.
  const armaSegundo = esAtaqueEspecial ? null : armaDelSegundoAtaque(ctx.estado, atacante);
  const segundoLibre = !esAtaqueEspecial && segundoAtaqueLibre(ctx.estado, atacante); // Poción Heroica
  if (!esAtaqueEspecial && !segundoLibre && ctx.estado.turno.accion_usada) {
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
  if (arma != null && esHeroeOAliado(atacante) && !puedeUsar(ctx.estado, atacante, arma).ok) {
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
  // Campo misión 2 (29/11/2026): si no se pide un arma concreta y la de la mano no llega (el arco de Galaden contra un monstruo
  // adyacente), se usa otra que sí llegue. R14: primero la otra que lleve puesta; si no, la de más dados de la mochila. Tampoco se lanza
  // sola la de la mano (se perdería) si lleva puesta otra que llega sin perderla.
  if (accion.arma == null && esHeroeOAliado(atacante) && origen !== 'ataque_rapido'
    && (!alcance.ok || (accion.modalidad == null && sePierdeAlAtacar(ctx.estado, arma, alcance)))) {
    const otra = otraArmaQueLlega(ctx.estado, atacante, objetivo, arma, accion.modalidad);
    if (otra && (!alcance.ok || (otra.puesta && !otra.sePierde))) {
      arma = otra.ref;
      entradaArma = otra.entrada;
      alcance = otra.alcance;
    }
  }
  if (!alcance.ok) ctx.rechazar(alcance.motivo);
  if (alcance.visibilidad) ctx.emitir(alcance.visibilidad);

  // Armas arrojadizas (A3c-6)
  // R13 (23/12/2026): los dados se cuentan con el arma aún en la mano; antes se soltaba primero y se tiraban los del héroe.
  // R14: lanzar un arma de la mochila no cambia lo que lleva puesto.
  const catalogo = ctx.estado.datos?.catalogo ?? {};
  let conElArma = atacante;
  if (arma != null && sePierdeAlAtacar(ctx.estado, arma, alcance)) {
    conElArma = { ...conArmaEnMano(catalogo, atacante, arma), equipo: clonar(atacante.equipo ?? []) };
    if (Array.isArray(atacante.equipo)) {
      const esEsa = (item) => (typeof item === 'string' ? item : item?.ref ?? item?.id) === arma;
      let idx = atacante.equipo.findIndex((item) => esEsa(item) && item?.equipado !== true);
      if (idx < 0) idx = atacante.equipo.findIndex(esEsa);
      if (idx >= 0) {
        const pieza = atacante.equipo[idx];
        if (typeof pieza === 'object' && pieza?.cantidad > 1) pieza.cantidad -= 1;
        else atacante.equipo.splice(idx, 1);
      }
    }
    if (atacante.arma === arma) ajustarMano(catalogo, atacante); // si le queda otra igual puesta, sigue en la mano
    recalcularDados(ctx, atacante);
  } else if (arma != null && arma !== atacante.arma) {
    empunarArma(ctx, atacante, arma);
  } else if (arma == null && atacante.arma && esHeroeOAliado(atacante) && Number.isInteger(atacante.base?.pc_max)) {
    conElArma = conArmaEnMano(catalogo, atacante, null); // sin arma, 1 dado (R25) o los de su carta si es un aliado; no los de la que tiene en la mano
  }

  const dadosAtaqueBase = origen === 'ataque_rapido' && typeof adicionalActivo?.dados === 'number'
    ? adicionalActivo.dados + Math.max(0, dadosDeEstados(ctx.estado, atacante) - (adicionalActivo.de_estados ?? 0)) // Fuerza bebida entre los dos golpes
    : dadosAtaquePorModalidad(ctx, conElArma, alcance.modalidad);
  // 16/12/2026: armas con más dados contra un tipo de enemigo (Filo del Espíritu 4 contra muertos vivientes, Lanza de dragón 4 contra
  // dragones, Cuchillo Élfico +1 contra orcos, goblins y abominaciones…).
  const dadosDelArma = dadosAtaqueBase == null ? dadosAtaqueBase
    : dadosContraObjetivo(ctx.estado, conElArma.arma ?? accion.arma ?? null, objetivo, dadosAtaqueBase);
  // R19: Aceite de filo (con un arma, de cerca o en diagonal) y Tinta delatora (el próximo héroe que ataque al marcado).
  const marca = atacante.bando === 'heroe' && origen !== 'habilidad' ? estadoCon(ctx.estado, objetivo, 'marca_ataque') : null;
  const dadosAparte = dadosDelArma > 0
    ? dadosDeAceite(ctx.estado, atacante, arma, alcance.modalidad, origen) + (marca ? sumaDeEstados(ctx.estado, { estados: [marca] }, 'marca_ataque') : 0)
    : 0;
  let dadosAtaque = dadosDelArma == null ? dadosDelArma : dadosDelArma + dadosAparte;
  if (dadosAtaque == null || dadosAtaque <= 0) {
    ctx.rechazar('no_permitido_a_figura', 'sin cifra de ataque');
  }
  // R23 (26/12/2026): un disparo o lanzamiento difícil resta 1 dado (mínimo 1) tras sumar todo lo demás.
  let causasTiroDificil = null;
  if (alcance.modalidad === 'distancia') {
    const dificultad = dificultadDeTiro(ctx.estado, atacante, objetivo, entradaArma);
    if (dificultad.resta > 0 && dadosAtaque > 1) {
      dadosAtaque = Math.max(1, dadosAtaque - dificultad.resta);
      causasTiroDificil = dificultad.causas;
    }
  }
  const dadosDefensa = dadosEfectivos(ctx, objetivo, 'defensa');
  if (dadosDefensa == null) {
    ctx.rechazar('objetivo_invalido', 'sin cifra de defensa');
  }

  if (marca) quitarEstado(ctx, objetivo, marca.ref); // se gasta aunque falle

  if (segundoLibre) {
    ctx.estado.turno.doble_ataque = { ...ctx.estado.turno.doble_ataque, gastado: true };
  } else if (armaSegundo != null) {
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
    // Poción Heroica: dos ataques «en lugar de uno»; sustituye al doble ataque de un arma
    // (Azote de Orcos) y al golpe rápido (Dagas gemelas, en finalizarAtaque), no se suma a ellos.
    if (esHeroeOAliado(atacante) && estadoDeDosAtaques(ctx.estado, atacante) != null) {
      ctx.estado.turno.doble_ataque = { actor: atacante.id, libre: true, casillas: ctx.estado.turno.movimiento?.casillas_gastadas ?? 0 };
    } else if (esHeroeOAliado(atacante) && atacaDosVeces(ctx.estado, arma, objetivo)) {
      ctx.estado.turno.doble_ataque = { actor: atacante.id, arma, casillas: ctx.estado.turno.movimiento?.casillas_gastadas ?? 0 };
    }
  }

  if (causasTiroDificil) {
    ctx.emitir({
      tipo: 'penalizacion_aplicada',
      figura: atacante.id,
      que: 'ataque_dados',
      delta: -1,
      motivo: 'tiro_dificil',
      causas: causasTiroDificil,
      minimo: 1,
    });
  }

  return iniciarAtaque(ctx, atacante, objetivo, {
    arma,
    modalidad: alcance.modalidad,
    origen,
    dadosAtaque,
    dadosDefensa,
    dadosAparte,
    tiradas: accion.tiradas,
    continuar: accion.continuar,
  });
}

/**
 * COMBATE-53 a 56: el monstruo errante recién salido ataca en el acto a quien buscaba, que se defiende. Si no cupo pegado a él, no
 * ataca y actuará en el siguiente turno de Zargon (ZARGON-13). Devuelve si ha atacado.
 */
export function atacarComoErrante(ctx, monstruo, buscador) {
  const alcance = evaluarAlcanceAtaque(ctx.estado, monstruo, buscador, null);
  if (!alcance.ok) return false;
  const dadosAtaque = dadosAtaquePorModalidad(ctx, monstruo, alcance.modalidad);
  const dadosDefensa = dadosEfectivos(ctx, buscador, 'defensa');
  if (!(dadosAtaque > 0) || dadosDefensa == null) return false;
  iniciarAtaque(ctx, monstruo, buscador, { arma: null, modalidad: alcance.modalidad, origen: 'errante', dadosAtaque, dadosDefensa });
  return true;
}

function dadosDeAceite(estado, figura, arma, modalidad, origen = 'normal') {
  if (arma == null || origen === 'habilidad' || (modalidad !== 'cuerpo_a_cuerpo' && modalidad !== 'diagonal')) return 0;
  return sumaDeEstados(estado, figura, 'ataque_de_cerca');
}

export const resolutores = {
  tonico_reflejos: resolverTonico,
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
    if (!puedeUsar(estado, figura, ref).ok) continue;
    refs.push(ref);
  }
  return refs.sort();
}

/** ¿Este ataque gasta el arma? (arrojadizas a distancia y las de un solo uso) */
function sePierdeAlAtacar(estado, ref, alcance) {
  if (ref == null || !alcance?.ok || alcance.modalidad !== 'distancia') return false;
  return [entradaCatalogo(estado, ref), estado?.datos?.catalogo?.efectos_motor?.[ref]]
    .some((e) => e?.se_pierde_al_usar === true || e?.arrojadiza === true || e?.alcance === 'arrojadiza');
}

/**
 * Otra arma con la que el objetivo queda a su alcance, o null. R14: antes las puestas (mejor una que no se pierda) y luego las de la
 * mochila, por dados; de la mochila no se saca sola una que obligue a guardar el escudo.
 */
function otraArmaQueLlega(estado, figura, objetivo, salvo, modalidad) {
  const catalogo = estado?.datos?.catalogo ?? {};
  const puestas = itemsEquipados(figura);
  const validas = [];
  for (const ref of armasLlevadas(estado, figura, salvo)) {
    const entrada = entradaCatalogo(estado, ref);
    const alcance = evaluarAlcanceAtaque(estado, figura, objetivo, entrada, modalidad);
    const puesta = puestas.includes(ref);
    if (!alcance.ok || (!puesta && obligaAQuitar(catalogo, figura, ref))) continue;
    validas.push({ ref, entrada, alcance, puesta, sePierde: sePierdeAlAtacar(estado, ref, alcance), dados: dadosCon(estado, figura, ref, alcance.modalidad) });
  }
  return validas.sort((a, b) => (b.puesta - a.puesta) || (a.puesta ? a.sePierde - b.sePierde : 0) || (b.dados - a.dados)
    || (a.sePierde - b.sePierde) || a.ref.localeCompare(b.ref))[0] ?? null;
}

/** Dados que tiraría la figura con esa arma en la mano (0 si no se pueden contar). */
function dadosCon(estado, figura, ref, modalidad) {
  try { return dadosAtaquePorModalidad(contextoConsulta(estado), conArmaEnMano(estado?.datos?.catalogo ?? {}, figura, ref), modalidad) ?? 0; } catch (_) { return 0; }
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
    if (!estaEquipado && !(pieza && puedeUsar(estado, figura, accion.arma).ok)) return undefined;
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
  if (esHeroeOAliado(atacante) && !atacante.requisado && (arma != null ? puedeUsar(estado, atacante, arma).ok : Number.isInteger(atacante.base?.pc_max))) {
    try { conArma = conArmaEnMano(estado?.datos?.catalogo ?? {}, atacante, arma ?? null); } catch (_) { conArma = atacante; }
  }
  const dados = {};
  for (const modalidad of modalidades) {
    const resuelta = modalidad === 'arrojada' ? 'distancia' : modalidad;
    try { dados[modalidad] = dadosAtaquePorModalidad(ctx, conArma, resuelta); } catch (_) {}
    if (dados[modalidad] > 0) dados[modalidad] += dadosDeAceite(estado, atacante, arma, resuelta, origen);
  }
  const segundo = origen === 'normal' ? armaDelSegundoAtaque(estado, atacante) : null;
  const objetivosLista = (estado.figuras ?? []).filter((f) => f && f.id !== atacante.id && f.vivo !== false && f.pos && sonEnemigos(atacante, f)).map((objetivo) => {
    let alcance = evaluarAlcanceAtaque(estado, atacante, objetivo, entrada);
    let motivo = alcance.motivo ?? null;
    if (arma != null && esHeroeOAliado(atacante) && !puedeUsar(estado, atacante, arma).ok) {
      alcance = { ...alcance, ok: false }; motivo = 'arma_no_permitida';
    }
    if (alcance.ok && segundo != null && (arma !== segundo || !atacaDosVeces(estado, segundo, objetivo))) {
      alcance = { ...alcance, ok: false }; motivo = 'accion_ya_usada';
    }
    const camino = alcance.ok && alcance.modalidad === 'distancia'
      ? casillasDelSegmento(alcance.desde, alcance.hacia) : [];
    const resultado = {
      id: objetivo.id, ok: Boolean(alcance.ok), modalidad: alcance.modalidad ?? null,
      motivo: alcance.ok ? null : motivo, desde: alcance.desde ?? atacante.pos, hacia: alcance.hacia ?? objetivo.pos, camino,
    };
    // R23 (26/12/2026): los objetivos válidos a distancia muestran dificultad y dados reales tras el ajuste.
    if (alcance.ok && alcance.modalidad === 'distancia') {
      const dif = dificultadDeTiro(estado, atacante, objetivo, entrada);
      const baseDados = dados.distancia ?? dados.arrojada;
      const resta = dif.resta > 0 && typeof baseDados === 'number' && baseDados > 1 ? dif.resta : 0;
      resultado.dificultad = { resta, causas: dif.causas };
      if (typeof baseDados === 'number') resultado.dados = Math.max(1, baseDados - resta);
    }
    return resultado;
  }).sort((a, b) => a.id.localeCompare(b.id));
  return { actor: atacante.id, arma: arma ?? null, modalidades, dados, objetivos: objetivosLista };
}

export function analisisAtaque(estado, { actor, arma, origen } = {}) {
  const atacante = figuraPorId(estado, actor);
  if (!atacante) return { actor, arma: arma ?? null, modalidades: [], dados: {}, objetivos: [] };
  // «desarmado» = pegar sin arma aunque lleve una en la mano; sin decir arma, la de la mano
  return analisisConArma(estado, atacante, arma === 'desarmado' ? null : arma ?? atacante.arma ?? null, origen);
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
  const puestas = itemsEquipados(heroe);
  const lista = [...refs].sort().map((ref) => {
    const analisis = analisisConArma(estado, heroe, ref);
    const puede = puedeUsar(estado, heroe, ref);
    return { ref, activa: heroe.arma === ref, puesta: puestas.includes(ref), usable: puede.ok, motivo: puede.ok ? null : 'arma_no_permitida', modalidades: analisis.modalidades, dados: analisis.dados };
  });
  // R25 (28/12/2026): quien sabe pelear sin armas (el Monje) puede elegirlo siempre, lleve lo que lleve. El segundo golpe de un arma va con esa arma.
  const adicional = estado.turno?.ataque_adicional;
  const obligada = (adicional?.actor === heroe.id && adicional.arma != null) || armaDelSegundoAtaque(estado, heroe) != null;
  if (heroe.bando === 'heroe' && !obligada && nombreSinArma(heroe.habilidades) != null) {
    const { modalidades, dados } = analisisConArma(estado, heroe, null);
    lista.push({ ref: 'desarmado', activa: !heroe.arma, puesta: false, usable: true, motivo: null, modalidades, dados });
  }
  return lista;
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
    || (estado.turno?.accion_usada === true && armaDelSegundoAtaque(estado, figura) == null && !segundoAtaqueLibre(estado, figura))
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
  const mejor = (a) => Math.max(0, ...Object.values(a.dados).filter(Number.isFinite));
  for (const a of armasDelHeroe(estado, actor).sort((x, y) => (y.puesta - x.puesta)
    || ((y.ref === 'desarmado') - (x.ref === 'desarmado')) || (mejor(y) - mejor(x)))) {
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
