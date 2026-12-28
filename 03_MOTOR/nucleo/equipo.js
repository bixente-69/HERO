import {
  cabeSinQuitarNada, chocan, dadosDeCercaQueDa, dadosSinArma, esHuecoDeArma, huecoDe, piezasPuestas, ponerEnHueco, ponerEquipoAlDia, puntosQueDa,
  quitarDeHueco, refDePieza,
} from '../../05_NUCLEO/src/huecos.js';

export function buscarEnCatalogo(catalogo, id) {
  if (!catalogo || id == null) return null;
  if (catalogo[id] && typeof catalogo[id] === 'object' && !Array.isArray(catalogo[id])) {
    return catalogo[id];
  }
  for (const nombre of Object.keys(catalogo).sort()) {
    if (nombre === 'efectos_motor') continue;
    const entrada = catalogo[nombre]?.[id];
    if (entrada) return entrada;
  }
  if (catalogo.efectos_motor?.[id]) {
    return catalogo.efectos_motor[id];
  }
  return null;
}

/** Dados de ataque que da el arma según su carta (0 si no trae cifra). */
export function valorAtaqueEntrada(entrada) {
  if (!entrada) return 0;
  if (typeof entrada.ataque_dados === 'number') return entrada.ataque_dados;
  if (typeof entrada.stats?.ataque === 'number') return entrada.stats.ataque;
  if (typeof entrada.cifras?.ataque_dados === 'number') return entrada.cifras.ataque_dados;
  // 16/12/2026: los artefactos escriben su cifra en `bonus` (Espada de Rey: bonus.ataque_dados 3), igual que lee la hoja de personaje.
  if (typeof entrada.bonus?.ataque_dados === 'number') return entrada.bonus.ataque_dados;
  if (typeof entrada.bonus?.dados_ataque === 'number') return entrada.bonus.dados_ataque;
  return 0;
}

/** ¿Se empuña como arma? Las del equipo y los artefactos con hueco «arma» y cifra de ataque (Azote de Orcos, Filo del Espíritu…). */
export function esEntradaDeArma(entrada) {
  if (!entrada) return false;
  if (entrada.categoria === 'arma' || entrada.tipo === 'arma') return true;
  return entrada.slot === 'arma' && valorAtaqueEntrada(entrada) > 0;
}

function valorDefensaEntrada(entrada) {
  if (!entrada) return 0;
  if (typeof entrada.defensa_dados === 'number') return entrada.defensa_dados;
  if (typeof entrada.bonus === 'number') return entrada.bonus;
  if (typeof entrada.defensa_extra === 'number') return entrada.defensa_extra;
  if (typeof entrada.stats?.defensa === 'number') return entrada.stats.defensa;
  // 16/12/2026: artefactos con `bonus.defensa_dados` (Armadura de Borin +2, Capa de Archimago +1…): en partida no sumaban nada.
  if (typeof entrada.bonus?.defensa_dados === 'number') return entrada.bonus.defensa_dados;
  return 0;
}

function penalizacionAtaqueEntrada(entrada) {
  if (!entrada) return 0;
  if (typeof entrada.penalizacion_ataque_dados === 'number') {
    return Math.abs(entrada.penalizacion_ataque_dados);
  }
  return 0;
}

export function itemsEquipados(figura) {
  if (!figura) return [];
  const res = [];
  if (figura.arma && typeof figura.arma === 'string') {
    res.push(figura.arma);
  }
  if (Array.isArray(figura.equipado)) {
    for (const id of figura.equipado) {
      if (typeof id === 'string' && !res.includes(id)) {
        res.push(id);
      }
    }
  }
  if (Array.isArray(figura.equipo)) {
    for (const item of figura.equipo) {
      const ref = typeof item === 'string' ? item : (item?.ref ?? item?.id);
      if (ref && typeof item === 'object' && item?.equipado === true && !res.includes(ref)) {
        res.push(ref);
      }
    }
  }
  return res;
}

/** «Personajes mágicos» de las cartas: quien tiene magia de serie o se sabe algún hechizo (igual que en la ficha, 06_PERSONAJES/calculo). */
export function esPersonajeMagico(figura, heroe) {
  return Boolean(heroe?.magia) || heroe?.hechizos_ids?.length > 0 || (Array.isArray(figura?.hechizos) && figura.hechizos.length > 0);
}

/** ¿Su clase puede usar el objeto? (solo la carta: clases excluidas, exclusivas y «no usable por») */
export function puedeUsar(estado, figura, objeto) {
  const objId = typeof objeto === 'string' ? objeto : (objeto?.ref ?? objeto?.id);
  if (!objId || typeof objId !== 'string') return { ok: false, motivo: 'no_puede_equipar' };

  const catalogo = estado?.datos?.catalogo ?? {};
  const entrada = buscarEnCatalogo(catalogo, objId);
  if (!entrada) return { ok: false, motivo: 'no_puede_equipar' };

  const cHeroe = String(figura?.clase ?? figura?.ref ?? '').toLowerCase();
  const entHeroe = figura?.ref ? buscarEnCatalogo(catalogo, figura.ref) : null;
  const cEntHeroe = String(entHeroe?.clase ?? entHeroe?.id ?? '').toLowerCase();
  const clasesHeroe = [cHeroe, cEntHeroe].filter((c) => c.length > 0);
  if (esPersonajeMagico(figura, entHeroe)) clasesHeroe.push('personajes_magicos');

  // Clases excluidas
  if (entrada.clases_excluidas) {
    const arr = Array.isArray(entrada.clases_excluidas)
      ? entrada.clases_excluidas
      : [entrada.clases_excluidas];
    const excluidas = arr.map((c) => String(c).toLowerCase());
    if (excluidas.some((ex) => clasesHeroe.includes(ex))) {
      return { ok: false, motivo: 'no_puede_equipar' };
    }
  }

  // Clases exclusivas
  if (entrada.clases_exclusivas) {
    const arr = Array.isArray(entrada.clases_exclusivas)
      ? entrada.clases_exclusivas
      : [entrada.clases_exclusivas];
    if (arr.length > 0) {
      const exclusivas = arr.map((c) => String(c).toLowerCase());
      if (!exclusivas.some((ex) => clasesHeroe.includes(ex))) {
        return { ok: false, motivo: 'no_puede_equipar' };
      }
    }
  }

  // usable_por_monje
  if (clasesHeroe.includes('monje') && entrada.usable_por_monje === false) {
    return { ok: false, motivo: 'no_puede_equipar' };
  }

  return { ok: true };
}

/**
 * ¿Se lo puede poner? Desde R14 (23/12/2026, un objeto por hueco) solo lo impide su clase o que sea algo que no se pone; lo que ocupe
 * el hueco o choque por carta no impide nada: pasa a la mochila (`ponerse`).
 */
export function puedeEquipar(estado, figura, objeto) {
  const puede = puedeUsar(estado, figura, objeto);
  if (!puede.ok) return puede;
  const ref = refDePieza(objeto);
  return huecoDe(buscarEnCatalogo(estado?.datos?.catalogo ?? {}, ref), ref) === null ? { ok: false, motivo: 'no_puede_equipar' } : puede;
}

const buscarDe = (catalogo) => (ref) => buscarEnCatalogo(catalogo, ref);
const huecoEn = (catalogo, ref) => (ref ? huecoDe(buscarEnCatalogo(catalogo, ref), ref) : null);

/** Lo que la figura lleva puesto: [{ i, ref, entrada, hueco, sitio }]. */
export function puestasDe(catalogo, figura) { return piezasPuestas(figura?.equipo, buscarDe(catalogo)); }

/** Refs de las armas que lleva puestas. */
export function armasPuestas(catalogo, figura) { return puestasDe(catalogo, figura).filter((p) => esHuecoDeArma(p.hueco)).map((p) => p.ref); }

/** El arma de la mano (y la lista vieja `equipado`) constan como puestas en `equipo`, que es donde se mira qué lleva puesto. */
function anotarPuesto(catalogo, figura) {
  const lista = Array.isArray(figura.equipo) ? figura.equipo : (figura.equipo = []);
  for (const ref of new Set([...(Array.isArray(figura.equipado) ? figura.equipado : []), figura.arma])) {
    if (!ref || huecoEn(catalogo, ref) === null) continue;
    if (lista.some((it) => refDePieza(it) === ref && it?.equipado === true)) continue;
    const i = lista.findIndex((it) => refDePieza(it) === ref);
    if (i >= 0) lista[i] = { ...(typeof lista[i] === 'object' ? lista[i] : { ref }), equipado: true };
  }
  delete figura.equipado;
}

/** Si el arma de la mano ya no la lleva puesta, coge otra de las puestas: la de serie o, si no, la de más dados. */
export function ajustarMano(catalogo, figura) {
  const armas = puestasDe(catalogo, figura).filter((p) => esHuecoDeArma(p.hueco));
  if (figura.arma && armas.some((p) => p.ref === figura.arma)) return;
  const valor = (p) => (p.entrada.de_serie === true && esArmaInicialDe(p.entrada, figura) ? Infinity : dadosDelArma(catalogo, figura, p.ref));
  figura.arma = armas.sort((a, b) => valor(b) - valor(a))[0]?.ref ?? null;
}

/** Se pone `ref` (que ya lleva encima); si es un arma, queda en la mano. Devuelve lo que ha pasado a la mochila. No recalcula. */
export function ponerse(catalogo, figura, ref, sitio) {
  anotarPuesto(catalogo, figura);
  const { equipo, desplazados } = ponerEnHueco(figura.equipo, ref, buscarDe(catalogo), sitio);
  figura.equipo = equipo;
  if (esHuecoDeArma(huecoEn(catalogo, ref))) figura.arma = ref;
  else if (desplazados.includes(figura.arma)) ajustarMano(catalogo, figura);
  return desplazados;
}

/** Guarda `ref` en la mochila. Si era el arma de la mano, coge otra de las puestas. No recalcula. */
export function quitarse(catalogo, figura, ref) {
  anotarPuesto(catalogo, figura);
  figura.equipo = quitarDeHueco(figura.equipo, ref);
  if (figura.arma === ref) { figura.arma = null; ajustarMano(catalogo, figura); }
}

/** ¿Se pone solo al recibirlo? Solo si su hueco está libre y no choca con nada de lo puesto. */
export function cabeSolo(catalogo, figura, ref) { return cabeSinQuitarNada(figura.equipo, ref, buscarDe(catalogo)); }

/** ¿Ponerse esta arma obligaría a guardar algo que no es otra arma (un escudo)? */
export function obligaAQuitar(catalogo, figura, ref) {
  const entrada = buscarEnCatalogo(catalogo, ref);
  return puestasDe(catalogo, figura).some((p) => p.ref !== ref && !esHuecoDeArma(p.hueco) && chocan({ ref, entrada }, p));
}

/** Copia de la figura con `ref` en la mano (o sin arma, con null) y sus dados: para contar o enseñar, sin tocar la partida. */
export function conArmaEnMano(catalogo, figura, ref) {
  if ((figura.arma ?? null) === ref) return figura;
  const copia = { ...figura, equipo: structuredClone(figura.equipo ?? []) };
  asegurarBase(catalogo, copia);
  if (ref !== null && huecoEn(catalogo, ref) !== null) ponerse(catalogo, copia, ref);
  copia.arma = ref;
  return Object.assign(copia, dadosDeEquipo(catalogo, copia));
}

/** Recalcula y avisa del cambio de equipo una sola vez, diciendo qué ha pasado a la mochila. */
export function anunciarEquipo(ctx, figura, desplazados = []) {
  const antes = ctx.eventos?.length ?? 0;
  recalcularDados(ctx, figura, desplazados);
  if ((ctx.eventos ?? []).slice(antes).some((ev) => ev?.tipo === 'equipo_cambiado' && ev.figura === figura.id)) return;
  emitirEquipo(ctx, figura, desplazados);
}

function emitirEquipo(ctx, figura, desplazados) {
  const evento = {
    tipo: 'equipo_cambiado',
    figura: figura.id,
    equipado: itemsEquipados(figura),
    arma: figura.arma ?? null,
    ataque_dados: figura.ataque_dados,
    defensa_dados: figura.defensa_dados,
  };
  if (desplazados.length > 0) evento.desplazados = [...desplazados];
  ctx.emitir(evento);
}

export function asegurarBase(catalogo, figura) {
  if (!figura || (figura.base && typeof figura.base === 'object')) return;
  const equipados = itemsEquipados(figura);
  let ataqueArma = 0;
  if (figura.arma) {
    const entArma = buscarEnCatalogo(catalogo, figura.arma);
    ataqueArma = valorAtaqueEntrada(entArma);
  }
  let defensaArmaduras = 0;
  for (const eqId of equipados) {
    if (eqId === figura.arma) continue;
    const ent = buscarEnCatalogo(catalogo, eqId);
    defensaArmaduras += valorDefensaEntrada(ent);
  }
  figura.base = {
    ataque_dados: Math.max(0, (figura.ataque_dados ?? 0) - ataqueArma),
    defensa_dados: Math.max(0, (figura.defensa_dados ?? 2) - defensaArmaduras),
  };
}

/** Arma con la que el héroe empieza según su carta (`equipo_inicial_de` del catálogo de equipo). */
export function esArmaInicialDe(entrada, figura) {
  const ref = figura?.ref;
  return Boolean(ref && Array.isArray(entrada?.equipo_inicial_de) && entrada.equipo_inicial_de.includes(ref));
}

/** La base de la figura es la de su carta (la copia la hoja de personaje con pc_max), no una deducida por `asegurarBase`. */
function esBaseDeCarta(figura) {
  return Boolean(figura?.base && typeof figura.base === 'object' && Number.isInteger(figura.base.pc_max)
    && (figura.bando === 'heroe' || figura.bando === 'aliado'));
}

/**
 * Pasa a la mano un arma que la figura lleva encima (campo misión 2, 29/11/2026). El reglamento no pide gastar nada para cambiar de
 * arma. Si ya la llevaba puesta en su hueco, la otra sigue puesta (R14: un arma de cerca y otra de lejos); si venía de la mochila, va a
 * la mochila la que ocupaba su hueco.
 */
export function empunarArma(ctx, figura, ref) {
  if (!figura || !ref) return;
  const catalogo = ctx.estado?.datos?.catalogo ?? {};
  asegurarBase(catalogo, figura);
  const desplazados = huecoEn(catalogo, ref) === null ? [] : ponerse(catalogo, figura, ref);
  figura.arma = ref;
  anunciarEquipo(ctx, figura, desplazados);
}

/**
 * Dados del arma en manos de la figura, sin escudos ni ajustes. «Tu Fuerza de Ataque depende de tu Arma de Ataque» (reglas, campo
 * misión 2): la cifra del arma es el TOTAL y no se suma a la carta. La inicial del héroe ya está contada en su carta (Brynn 4 con su
 * Espada Larga). Con un arma sin cifra (el Arco de Galaden) manda la carta, que puede traer una cifra de lejos y otra de cerca.
 * R25 (27/12/2026): un héroe sin arma tira 1 dado (el Monje, 2: `combate_sin_armas`, 28/12/2026); aliados y mercenarios siguen con los de su carta.
 */
function dadosDelArma(catalogo, figura, ref) {
  if (!ref && figura?.bando === 'heroe') return dadosSinArma(figura.habilidades);
  const entrada = ref ? buscarEnCatalogo(catalogo, ref) : null;
  const cifra = valorAtaqueEntrada(entrada);
  const deCarta = figura?.base?.ataque_dados ?? figura?.base?.ataque ?? 0;
  if (cifra > 0) return esArmaInicialDe(entrada, figura) ? deCarta : cifra;
  const lejos = huecoDe(entrada, ref) === 'lejos' || entrada?.alcance === 'distancia';
  return figura?.ataque_por_modalidad?.[lejos ? 'distancia' : 'cuerpo_a_cuerpo'] ?? deCarta;
}

/** Lo que quitan los escudos pesados puestos a un ataque de `dados` (solo desde 2 dados y nunca por debajo de 1) y el ajuste de la ficha. */
export function conLastreYAjuste(catalogo, figura, dados) {
  let lastre = 0;
  for (const ref of itemsEquipados(figura)) {
    const entrada = ref === figura.arma ? null : buscarEnCatalogo(catalogo, ref);
    if (entrada && !esHuecoDeArma(huecoDe(entrada, ref))) lastre += penalizacionAtaqueEntrada(entrada);
  }
  const conLastre = dados >= 2 && lastre > 0 ? Math.max(1, dados - lastre) : dados;
  return Math.max(0, conLastre + (esBaseDeCarta(figura) ? figura.base.ajuste_ataque ?? 0 : 0));
}

export function dadosDeEquipo(catalogo, figura) {
  if (figura?.requisado) {
    return {
      ataque_dados: figura.requisado.dados?.ataque ?? 1,
      defensa_dados: figura.requisado.dados?.defensa ?? 2,
    };
  }
  const equipados = itemsEquipados(figura);
  const ataqueArma = figura?.arma ? valorAtaqueEntrada(buscarEnCatalogo(catalogo, figura.arma)) : 0;

  let defensaArmaduras = 0;
  for (const eqId of equipados) {
    if (eqId === figura?.arma) continue;
    const ent = buscarEnCatalogo(catalogo, eqId);
    if (!ent || esHuecoDeArma(huecoDe(ent, eqId))) continue; // la otra arma puesta no suma nada mientras no esté en la mano
    defensaArmaduras += valorDefensaEntrada(ent);
  }

  let baseAtaque = 0;
  let baseDefensa = 2;
  if (figura?.base && typeof figura.base === 'object') {
    baseAtaque = figura.base.ataque_dados ?? figura.base.ataque ?? 0;
    baseDefensa = figura.base.defensa_dados ?? figura.base.defensa ?? 0;
  } else if (figura) {
    baseAtaque = Math.max(0, (figura.ataque_dados ?? 0) - ataqueArma);
    baseDefensa = Math.max(0, (figura.defensa_dados ?? 2) - defensaArmaduras);
  }

  // Con la base de la carta (héroes de la app) manda el arma; una base deducida a partir del arma sigue el cálculo antiguo (base + arma).
  const ataqueTotal = conLastreYAjuste(catalogo, figura, esBaseDeCarta(figura) ? dadosDelArma(catalogo, figura, figura.arma) : baseAtaque + ataqueArma)
    + dadosExtraDeCerca(catalogo, figura);
  const defensaTotal = baseDefensa + defensaArmaduras;

  return {
    ataque_dados: ataqueTotal,
    defensa_dados: defensaTotal,
  };
}

/** Dados que suma lo puesto a un ataque con arma de cerca. Con el equipo requisado o sin arma en la mano, 0. */
export function dadosExtraDeCerca(catalogo, figura) {
  if (figura?.requisado || !figura?.arma || huecoDe(buscarEnCatalogo(catalogo, figura.arma), figura.arma) !== 'cerca') return 0;
  return puestasDe(catalogo, figura).reduce((suma, { entrada }) => suma + dadosDeCercaQueDa(entrada), 0);
}

/**
 * Dados al LANZAR un arma (R13, 23/12/2026): los de la carta del arma, no los del héroe, también si es su arma inicial (la daga de
 * Vaerix: 1). El escudo pesado lastra igual que cuerpo a cuerpo. null si la carta no trae cifra (Líquido corrosivo, Daga Mágica
 * Arrojadiza) o si quien lanza no es héroe ni aliado: ahí todo sigue como estaba.
 */
export function dadosAlLanzar(catalogo, figura) {
  if (figura?.bando !== 'heroe' && figura?.bando !== 'aliado') return null;
  const cifra = valorAtaqueEntrada(buscarEnCatalogo(catalogo, figura.arma));
  if (!(cifra > 0)) return null;
  return conLastreYAjuste(catalogo, figura, cifra);
}

export function requisarEquipo(ctx, figura, dados = {}) {
  if (!figura || figura.requisado) return false;
  const guardado = { dados: { ataque: dados.ataque ?? 1, defensa: dados.defensa ?? 2 } };
  for (const clave of ['arma', 'equipo', 'hechizos', 'ataque_por_modalidad']) {
    if (Object.hasOwn(figura, clave)) guardado[clave] = structuredClone(figura[clave]);
  }
  figura.requisado = guardado;
  figura.arma = null;
  figura.equipo = [];
  figura.hechizos = [];
  delete figura.ataque_por_modalidad;
  recalcularDados(ctx, figura);
  return true;
}

export function devolverEquipo(ctx, figura) {
  if (!figura?.requisado) return false;
  const guardado = figura.requisado;
  const recogido = Array.isArray(figura.equipo) ? structuredClone(figura.equipo) : [];
  if (Object.hasOwn(guardado, 'arma')) figura.arma = structuredClone(guardado.arma);
  else delete figura.arma;
  figura.equipo = [...(guardado.equipo ?? []), ...recogido];
  if (Object.hasOwn(guardado, 'hechizos')) figura.hechizos = structuredClone(guardado.hechizos);
  else delete figura.hechizos;
  if (Object.hasOwn(guardado, 'ataque_por_modalidad')) figura.ataque_por_modalidad = structuredClone(guardado.ataque_por_modalidad);
  else delete figura.ataque_por_modalidad;
  delete figura.requisado;
  recalcularDados(ctx, figura);
  return true;
}

// Cifra de ataque o defensa que un artefacto escribe solo en `bonus: {…}` (lo que el motor no sumaba antes de la 0.33.0).
function soloSumaPorBonus(entrada) {
  const b = entrada?.bonus;
  if (!b || typeof b !== 'object') return false;
  const cifra = [b.defensa_dados, b.ataque_dados, b.dados_ataque].some((v) => typeof v === 'number');
  const propia = [entrada.ataque_dados, entrada.defensa_dados, entrada.defensa_extra, entrada.stats?.ataque, entrada.stats?.defensa,
    entrada.cifras?.ataque_dados].some((v) => typeof v === 'number');
  return cifra && !propia;
}

/**
 * 21/12/2026: partidas guardadas antes de la 0.33.0 con un artefacto puesto (Armadura de Borin…) seguían con los dados sin sumar
 * hasta que algo cambiara el equipo. Corrige, en sitio, solo a los héroes cuya cifra es justo la que daba el motor viejo (la del
 * mismo equipo sin esos artefactos); cualquier otra cifra (p. ej. corregida a mano) se respeta. Devuelve los ids corregidos.
 */
export function ponerArtefactosAlDia(estado) {
  const catalogo = estado?.datos?.catalogo ?? {};
  const corregidos = [];
  for (const figura of estado?.figuras ?? []) {
    if (!esBaseDeCarta(figura) || figura.requisado) continue;
    const artefactos = itemsEquipados(figura).filter((ref) => soloSumaPorBonus(buscarEnCatalogo(catalogo, ref)));
    if (artefactos.length === 0) continue;
    const sin = structuredClone(figura);
    if (artefactos.includes(sin.arma)) sin.arma = null;
    if (Array.isArray(sin.equipado)) sin.equipado = sin.equipado.filter((ref) => !artefactos.includes(ref));
    for (const it of Array.isArray(sin.equipo) ? sin.equipo : []) {
      if (it && typeof it === 'object' && artefactos.includes(it.ref ?? it.id)) it.equipado = false;
    }
    const viejo = dadosDeEquipo(catalogo, sin);
    const nuevo = dadosDeEquipo(catalogo, figura);
    let cambia = false;
    for (const campo of ['ataque_dados', 'defensa_dados']) {
      if (figura[campo] === viejo[campo] && viejo[campo] !== nuevo[campo]) { figura[campo] = nuevo[campo]; cambia = true; }
    }
    if (cambia) corregidos.push(figura.id);
  }
  return corregidos;
}

/**
 * R25 (27/12/2026): partidas guardadas con un héroe sin arma en la mano. Si lleva alguna puesta, la coge; si no, pasa de los dados de su
 * carta a 1 (el Monje, a 2). Solo toca la cifra que daba el motor viejo: una corregida a mano se respeta. Devuelve los ids cambiados.
 */
export function ponerSinArmaAlDia(estado) {
  const catalogo = estado?.datos?.catalogo ?? {};
  const cambiados = [];
  for (const figura of estado?.figuras ?? []) {
    if (figura?.bando !== 'heroe' || !esBaseDeCarta(figura) || figura.arma || figura.requisado) continue;
    if (figura.vivo === false || figura.fuera === 'salio') continue;
    const deCarta = figura.base.ataque_dados ?? figura.base.ataque ?? 0;
    const viejas = [deCarta, figura.ataque_por_modalidad?.cuerpo_a_cuerpo ?? deCarta].map((n) => conLastreYAjuste(catalogo, figura, n));
    ajustarMano(catalogo, figura);
    const nueva = dadosDeEquipo(catalogo, figura).ataque_dados;
    const cambiaCifra = figura.ataque_dados !== nueva && viejas.includes(figura.ataque_dados);
    if (cambiaCifra) figura.ataque_dados = nueva;
    if (cambiaCifra || figura.arma) cambiados.push(figura.id);
  }
  return cambiados;
}

/**
 * R14: los puntos de Cuerpo y Mente de lo puesto (`bonus_equipo` = lo que ya está sumado en los máximos). Quitarse algo baja el máximo
 * y recorta lo actual, sin dejar nunca a 0 por eso; ponérselo sube el máximo y no cura. Con el equipo requisado no se toca: vuelve igual.
 */
function recalcularPuntos(catalogo, figura) {
  if (!figura.bonus_equipo || figura.requisado) return false;
  const suma = { pc: 0, pm: 0 };
  for (const { ref, entrada } of puestasDe(catalogo, figura)) {
    const p = puntosQueDa(entrada, ref);
    suma.pc += p.pc; suma.pm += p.pm;
  }
  let cambia = false;
  for (const k of ['pc', 'pm']) {
    const delta = suma[k] - figura.bonus_equipo[k];
    if (delta === 0 || !Number.isInteger(figura[`${k}_max`])) continue;
    figura[`${k}_max`] = Math.max(0, figura[`${k}_max`] + delta);
    if (figura[k] > figura[`${k}_max`]) figura[k] = Math.max(k === 'pc' ? 1 : 0, figura[`${k}_max`]);
    cambia = true;
  }
  figura.bonus_equipo = suma;
  return cambia;
}

/**
 * Partidas de antes de R14: deja un objeto por hueco (el de más dados; a igualdad, el primero), se pone lo que daba Cuerpo o Mente desde
 * la mochila si cabe, y marca la figura con `bonus_equipo`. La segunda vez no cambia nada. Devuelve [{ figura, guardados, puestos }].
 */
export function ponerHuecosAlDia(estado) {
  const catalogo = estado?.datos?.catalogo ?? {};
  const hechos = [];
  for (const figura of estado?.figuras ?? []) {
    if (figura?.bando !== 'heroe' || !esBaseDeCarta(figura) || figura.bonus_equipo) continue;
    // Con el equipo requisado lo que hay que ordenar es lo guardado: al devolvérselo tiene que volver ya bien.
    const lleva = figura.requisado
      ? { ...figura, requisado: undefined, arma: figura.requisado.arma ?? null, equipo: figura.requisado.equipo ?? [], ataque_por_modalidad: figura.requisado.ataque_por_modalidad }
      : figura;
    const armaAntes = lleva.arma ?? null;
    const antes = { pc: 0, pm: 0 };
    anotarPuesto(catalogo, lleva);
    for (const it of lleva.equipo) {
      const entrada = buscarEnCatalogo(catalogo, refDePieza(it));
      if (entrada?.subtipo !== 'artefacto' && it?.equipado !== true) continue;
      const p = puntosQueDa(entrada, refDePieza(it));
      antes.pc += p.pc; antes.pm += p.pm;
    }
    const { equipo, guardados, puestos } = ponerEquipoAlDia(lleva.equipo, buscarDe(catalogo), {
      dados: (entrada, ref) => (esHuecoDeArma(huecoDe(entrada, ref)) ? dadosDelArma(catalogo, lleva, ref) : valorDefensaEntrada(entrada)),
      admite: (_entrada, ref) => puedeUsar(estado, figura, ref).ok,
    });
    lleva.equipo = equipo;
    if (!(armaAntes && huecoEn(catalogo, armaAntes) === null)) ajustarMano(catalogo, lleva);
    const suma = { pc: 0, pm: 0 };
    for (const { ref, entrada } of puestasDe(catalogo, lleva)) { const p = puntosQueDa(entrada, ref); suma.pc += p.pc; suma.pm += p.pm; }
    for (const k of ['pc', 'pm']) {
      const max = `${k}_max`;
      if (!Number.isInteger(figura[max])) continue;
      const yaContaba = Math.min(antes[k], Math.max(0, figura[max] - (figura.base[max] ?? figura[max])));
      figura[max] = Math.max(0, figura[max] - yaContaba + suma[k]);
      if (figura[k] > figura[max]) figura[k] = Math.max(k === 'pc' ? 1 : 0, figura[max]);
    }
    figura.bonus_equipo = suma;
    if (figura.requisado) {
      figura.requisado.equipo = lleva.equipo;
      figura.requisado.arma = lleva.arma;
    } else if (guardados.length > 0 || puestos.length > 0 || lleva.arma !== armaAntes) {
      Object.assign(figura, dadosDeEquipo(catalogo, figura));
    }
    hechos.push({ figura: figura.id, guardados, puestos });
  }
  return hechos;
}

/**
 * Dados de movimiento con lo puesto: los de la carta, sin pasar del tope que marque una armadura (Coraza: 1). null si la figura no trae
 * la base de su carta: entonces no se toca. Con el equipo requisado no lleva nada puesto: se mueve con los de su carta.
 */
function dadosDeMovimiento(catalogo, figura) {
  if (!esBaseDeCarta(figura) || !Number.isInteger(figura.base.movimiento_dados)) return null;
  let suma = figura.base.movimiento_dados;
  let tope = Infinity;
  for (const { entrada } of puestasDe(catalogo, figura)) {
    if (Number.isInteger(entrada?.bonus?.movimiento_dados)) suma += entrada.bonus.movimiento_dados;
    if (Number.isInteger(entrada?.dados_movimiento_max)) tope = Math.min(tope, entrada.dados_movimiento_max);
  }
  return Math.max(0, Math.min(suma, tope));
}

/**
 * 25/12/2026: partidas guardadas en las que alguien se puso o se quitó la Coraza en plena misión y siguió con los dados de antes. Solo
 * toca a quien lleva encima algo con tope de movimiento (o se lo han requisado) y tiene justo la cifra equivocada. Si en el `registro`
 * de la partida esa cifra se puso a mano, se respeta. Devuelve los ids corregidos.
 */
export function ponerMovimientoAlDia(estado, registro = []) {
  const catalogo = estado?.datos?.catalogo ?? {};
  const corregidos = [];
  for (const figura of estado?.figuras ?? []) {
    if (figura?.bando !== 'heroe') continue;
    const debe = dadosDeMovimiento(catalogo, figura);
    if (debe === null || figura.movimiento_dados === debe) continue;
    if (movimientoAMano(catalogo, registro, figura.id) === figura.movimiento_dados) continue;
    const topes = [...(figura.equipo ?? []), ...(figura.requisado?.equipo ?? [])].map((it) => buscarEnCatalogo(catalogo, refDePieza(it))?.dados_movimiento_max).filter(Number.isInteger);
    const deMas = debe < figura.base.movimiento_dados && figura.movimiento_dados === figura.base.movimiento_dados;
    const deMenos = debe === figura.base.movimiento_dados && topes.includes(figura.movimiento_dados);
    if (!deMas && !deMenos) continue;
    figura.movimiento_dados = debe;
    corregidos.push(figura.id);
  }
  return corregidos;
}

/**
 * Los últimos dados de movimiento que el jugador le puso a mano a esa figura; undefined si no lo ha hecho o si después se puso o se
 * quitó algo con tope de movimiento (la Coraza): esa cifra ya no vale.
 */
function movimientoAMano(catalogo, registro, id) {
  const acciones = (registro ?? []).map((e) => e?.accion);
  const ultima = acciones.findLastIndex((a) => a?.tipo === 'corregir' && a.sobre?.clase === 'figura' && a.sobre.id === id
    && Number.isInteger(a.cambios?.movimiento_dados));
  const conTope = (a) => a?.tipo === 'equipar' && a.actor === id && Number.isInteger(buscarEnCatalogo(catalogo, a.objeto)?.dados_movimiento_max);
  return ultima < 0 || acciones.slice(ultima + 1).some(conTope) ? undefined : acciones[ultima].cambios.movimiento_dados;
}

export function recalcularDados(ctx, figura, desplazados = []) {
  if (!figura) return null;
  const catalogo = ctx.estado?.datos?.catalogo ?? {};

  asegurarBase(catalogo, figura);

  const baseEquipo = dadosDeEquipo(catalogo, figura);

  const ataqueAntes = figura.ataque_dados;
  const defensaAntes = figura.defensa_dados;

  // 21/12/2026: se guarda la cifra SIN hechizos ni estados; esos se suman al tirar (`dadosEfectivos`). Antes, ponerse la Armadura de
  // Borin con Piel de Roca activa contaba el hechizo dos veces y dejaba el dado de más para siempre.
  figura.ataque_dados = baseEquipo.ataque_dados;
  figura.defensa_dados = baseEquipo.defensa_dados;

  if ('equipado' in figura) {
    delete figura.equipado;
  }
  const cambianPuntos = recalcularPuntos(catalogo, figura);
  const movimiento = dadosDeMovimiento(catalogo, figura);
  if (movimiento !== null) figura.movimiento_dados = movimiento;

  const listaEquipados = itemsEquipados(figura);
  if (ataqueAntes !== figura.ataque_dados || defensaAntes !== figura.defensa_dados || cambianPuntos) emitirEquipo(ctx, figura, desplazados);

  return {
    ataque_dados: figura.ataque_dados,
    defensa_dados: figura.defensa_dados,
    equipado: [...listaEquipados],
    arma: figura.arma ?? null,
  };
}
