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

function esEscudoItem(entrada, id) {
  if (!entrada && !id) return false;
  const strId = String(id ?? entrada?.id ?? '');
  return (
    entrada?.categoria === 'escudo'
    || entrada?.tipo === 'escudo'
    || entrada?.es_escudo === true
    || strId === 'escudo'
    || strId.startsWith('escudo_')
  );
}

function esArmaDosManos(entrada) {
  if (!entrada) return false;
  return (
    entrada.dos_manos === true
    || entrada.no_escudo === true
    || entrada.manos === 2
    || (Array.isArray(entrada.incompatible_con) && entrada.incompatible_con.includes('escudo'))
    || entrada.incompatible_con === 'escudo'
  );
}

export function puedeEquipar(estado, figura, objeto) {
  const objId = typeof objeto === 'string' ? objeto : (objeto?.ref ?? objeto?.id);
  if (!objId || typeof objId !== 'string') return { ok: false, motivo: 'no_puede_equipar' };

  const catalogo = estado?.datos?.catalogo ?? {};
  const entrada = buscarEnCatalogo(catalogo, objId);
  if (!entrada) return { ok: false, motivo: 'no_puede_equipar' };

  const cHeroe = String(figura?.clase ?? figura?.ref ?? '').toLowerCase();
  const entHeroe = figura?.ref ? buscarEnCatalogo(catalogo, figura.ref) : null;
  const cEntHeroe = String(entHeroe?.clase ?? entHeroe?.id ?? '').toLowerCase();
  const clasesHeroe = [cHeroe, cEntHeroe].filter((c) => c.length > 0);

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

  const equipados = itemsEquipados(figura);
  const esEscudo = esEscudoItem(entrada, objId);
  const esDosManos = esArmaDosManos(entrada);

  // Dos manos / no escudo vs escudo
  if (esDosManos) {
    for (const eqId of equipados) {
      if (eqId === objId) continue;
      const eqEnt = buscarEnCatalogo(catalogo, eqId);
      if (esEscudoItem(eqEnt, eqId)) {
        return { ok: false, motivo: 'no_puede_equipar' };
      }
    }
  }

  if (esEscudo) {
    if (figura?.arma && figura.arma !== objId) {
      const entArma = buscarEnCatalogo(catalogo, figura.arma);
      if (esArmaDosManos(entArma)) {
        return { ok: false, motivo: 'no_puede_equipar' };
      }
    }
    for (const eqId of equipados) {
      if (eqId === objId) continue;
      const eqEnt = buscarEnCatalogo(catalogo, eqId);
      if (esArmaDosManos(eqEnt)) {
        return { ok: false, motivo: 'no_puede_equipar' };
      }
    }
  }

  // incompatible_con
  if (entrada.incompatible_con) {
    const incomp = Array.isArray(entrada.incompatible_con) ? entrada.incompatible_con : [entrada.incompatible_con];
    if (equipados.some((eqId) => eqId !== objId && incomp.includes(eqId))) {
      return { ok: false, motivo: 'no_puede_equipar' };
    }
  }

  for (const eqId of equipados) {
    if (eqId === objId) continue;
    const eqEnt = buscarEnCatalogo(catalogo, eqId);
    if (eqEnt?.incompatible_con) {
      const incomp = Array.isArray(eqEnt.incompatible_con) ? eqEnt.incompatible_con : [eqEnt.incompatible_con];
      if (incomp.includes(objId)) {
        return { ok: false, motivo: 'no_puede_equipar' };
      }
    }
  }

  // combinable_con: si ambas son armaduras y no son combinables entre sí
  const esArmadura = entrada.categoria === 'armadura' || entrada.tipo === 'armadura';
  if (Array.isArray(entrada.combinable_con)) {
    for (const eqId of equipados) {
      if (eqId === objId) continue;
      const eqEnt = buscarEnCatalogo(catalogo, eqId);
      const eqEsArmadura = eqEnt?.categoria === 'armadura' || eqEnt?.tipo === 'armadura';
      if (eqEsArmadura && !entrada.combinable_con.includes(eqId)) {
        return { ok: false, motivo: 'no_puede_equipar' };
      }
    }
  }

  for (const eqId of equipados) {
    if (eqId === objId) continue;
    const eqEnt = buscarEnCatalogo(catalogo, eqId);
    if (Array.isArray(eqEnt?.combinable_con)) {
      if (esArmadura && !eqEnt.combinable_con.includes(objId)) {
        return { ok: false, motivo: 'no_puede_equipar' };
      }
    }
  }

  return { ok: true };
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
 * Empuña un arma que la figura lleva encima (campo misión 2, 29/11/2026): la equipa como `equipar` (deja la anterior en la mochila,
 * recalcula dados y emite `equipo_cambiado`). Lo usa `atacar` cuando se ataca con un arma llevada pero no empuñada: el reglamento
 * no pide gastar nada para cambiar de arma y antes la acción se rechazaba con `no_puede_equipar` (la espada prestada «no se podía usar»).
 */
export function empunarArma(ctx, figura, ref) {
  if (!figura || !ref) return;
  const lista = Array.isArray(figura.equipo) ? figura.equipo : (figura.equipo = []);
  const idDe = (it) => (typeof it === 'string' ? it : (it?.ref ?? it?.id));
  asegurarBase(ctx.estado?.datos?.catalogo ?? {}, figura);
  if (figura.arma && figura.arma !== ref) {
    const idxVieja = lista.findIndex((it) => idDe(it) === figura.arma);
    if (idxVieja >= 0) {
      if (typeof lista[idxVieja] === 'object' && lista[idxVieja] !== null) lista[idxVieja].equipado = false;
      else lista[idxVieja] = { ref: figura.arma, equipado: false };
    }
  }
  figura.arma = ref;
  const idx = lista.findIndex((it) => idDe(it) === ref);
  if (idx >= 0) {
    if (typeof lista[idx] === 'object' && lista[idx] !== null) lista[idx].equipado = true;
    else lista[idx] = { ref, equipado: true };
  }
  const antes = ctx.eventos?.length ?? 0;
  recalcularDados(ctx, figura);
  const yaEmitido = (ctx.eventos ?? []).slice(antes).some((ev) => ev?.tipo === 'equipo_cambiado' && ev.figura === figura.id);
  if (!yaEmitido) {
    ctx.emitir({
      tipo: 'equipo_cambiado',
      figura: figura.id,
      equipado: itemsEquipados(figura),
      arma: figura.arma ?? null,
      ataque_dados: figura.ataque_dados,
      defensa_dados: figura.defensa_dados,
    });
  }
}

export function dadosDeEquipo(catalogo, figura) {
  if (figura?.requisado) {
    return {
      ataque_dados: figura.requisado.dados?.ataque ?? 1,
      defensa_dados: figura.requisado.dados?.defensa ?? 2,
    };
  }
  const equipados = itemsEquipados(figura);
  let ataqueArma = 0;
  let armaInicial = false;
  if (figura?.arma) {
    const entArma = buscarEnCatalogo(catalogo, figura.arma);
    ataqueArma = valorAtaqueEntrada(entArma);
    armaInicial = esArmaInicialDe(entArma, figura);
  }

  let defensaArmaduras = 0;
  let penalizacionAtaque = 0;
  for (const eqId of equipados) {
    if (eqId === figura?.arma) continue;
    const ent = buscarEnCatalogo(catalogo, eqId);
    if (!ent) continue;
    defensaArmaduras += valorDefensaEntrada(ent);
    penalizacionAtaque += penalizacionAtaqueEntrada(ent);
  }

  let baseAtaque = 0;
  let baseDefensa = 2;
  const baseDeCarta = esBaseDeCarta(figura);
  if (figura?.base && typeof figura.base === 'object') {
    baseAtaque = figura.base.ataque_dados ?? figura.base.ataque ?? 0;
    baseDefensa = figura.base.defensa_dados ?? figura.base.defensa ?? 0;
  } else if (figura) {
    baseAtaque = Math.max(0, (figura.ataque_dados ?? 0) - ataqueArma);
    baseDefensa = Math.max(0, (figura.defensa_dados ?? 2) - defensaArmaduras);
  }

  // Campo misión 2 (29/11/2026): «Tu Fuerza de Ataque depende de tu Arma de Ataque» (03_reglas/por_temas/07_combate_y_dados.md) y las cartas
  // de arma dicen «te otorga una fuerza de ataque de N dados»: la cifra del arma es el TOTAL, no se suma a la carta del héroe. El arma
  // inicial del héroe ya está contada en la cifra de su carta (Brynn 4 con su Espada Larga): con ella, o sin arma, manda la carta.
  // Solo cuando la base viene de la carta (héroes de la app); una base deducida a partir del arma sigue el cálculo antiguo (base + arma).
  let ataqueTotal = baseAtaque + ataqueArma;
  if (baseDeCarta && ataqueArma > 0) ataqueTotal = armaInicial ? baseAtaque : ataqueArma;
  if (penalizacionAtaque > 0 && ataqueTotal >= 2) {
    ataqueTotal = Math.max(1, ataqueTotal - penalizacionAtaque);
  }
  const defensaTotal = baseDefensa + defensaArmaduras;

  return {
    ataque_dados: ataqueTotal,
    defensa_dados: defensaTotal,
  };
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
  let lastre = 0;
  for (const eqId of itemsEquipados(figura)) {
    if (eqId !== figura.arma) lastre += penalizacionAtaqueEntrada(buscarEnCatalogo(catalogo, eqId));
  }
  return cifra >= 2 && lastre > 0 ? Math.max(1, cifra - lastre) : cifra;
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

export function recalcularDados(ctx, figura) {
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

  const listaEquipados = itemsEquipados(figura);
  const cambio = (
    ataqueAntes !== figura.ataque_dados
    || defensaAntes !== figura.defensa_dados
  );

  if (cambio) {
    ctx.emitir({
      tipo: 'equipo_cambiado',
      figura: figura.id,
      equipado: [...listaEquipados],
      arma: figura.arma ?? null,
      ataque_dados: figura.ataque_dados,
      defensa_dados: figura.defensa_dados,
    });
  }

  return {
    ataque_dados: figura.ataque_dados,
    defensa_dados: figura.defensa_dados,
    equipado: [...listaEquipados],
    arma: figura.arma ?? null,
  };
}
