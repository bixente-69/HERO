// tesoro.js — Lógica de mazos, cartas, peligros, artefactos y búsqueda de tesoro (A3d, W3).
// Módulos ES puros sin dependencias de Node. Todo JSON serializable.

import { repartirVinculo } from './vinculo.js';
import { sacarNumero } from './rng.js';
import { casillasDePieza } from './coordenadas.js';
import { salaDe } from '../geometria/geometria.js';
import { monstruosALaVista, zonaDeBusqueda } from './zona.js';
import { aplicar as colocarMonstruo, objetivos as casillasParaColocar } from '../acciones/colocar_monstruo.js';
import { atacarComoErrante } from '../acciones/atacar.js';
import { tratarDanoRecibido } from './muerte.js';
import { aplicarEfectos, resolverEntrada } from './efectos.js';
import { anotarOroHallado, anotarObjetoHallado } from './hallazgos.js';

/**
 * Baraja un array de forma determinista usando el generador de números pseudoaleatorios `rng`.
 * Algoritmo Fisher-Yates (Knuth shuffle). Modifica el array en el lugar y lo devuelve.
 */
export function barajar(array, rng) {
  if (!Array.isArray(array) || array.length <= 1) return array;
  for (let i = array.length - 1; i > 0; i--) {
    const u = sacarNumero(rng);
    const j = Math.floor(u * (i + 1));
    const temp = array[i];
    array[i] = array[j];
    array[j] = temp;
  }
  return array;
}

/**
 * Comprueba si una figura puede buscar tesoro según §5 / TESORO rules:
 * - Figura debe ser héroe o aliado (monstruos -> no_permitido_a_figura)
 * - Monstruos a la vista -> monstruos_a_la_vista
 * - Debe estar en una sala (pasillo -> fuera_de_sala)
 * - La sala no debe haber sido explorada ya para tesoro (estado.exploraciones -> sala_ya_explorada)
 * Héroe en foso (en_foso === true) en una sala SÍ puede buscar (TESORO-C03).
 */
export function puedeBuscarTesoro(estado, figura) {
  if (!figura || (figura.bando !== 'heroe' && figura.bando !== 'aliado')) {
    return { puede: false, permitido: false, ok: false, motivo: 'no_permitido_a_figura' };
  }

  const monstruos = monstruosALaVista(estado, figura);
  if (monstruos.length > 0) {
    return { puede: false, permitido: false, ok: false, motivo: 'monstruos_a_la_vista' };
  }

  const geom = estado?.datos?.geometria;
  const idSala = figura.pos ? salaDe(geom, figura.pos) : null;
  if (idSala === null) {
    return { puede: false, permitido: false, ok: false, motivo: 'fuera_de_sala' };
  }

  const exploraciones = estado?.exploraciones ?? [];
  const yaExplorada = exploraciones.some(
    (e) =>
      (e?.heroe === figura.id || (!e?.heroe && e?.actor === figura.id)) &&
      (e?.habitacion === idSala || e?.sala === idSala) &&
      (e?.tipo === 'tesoro' || e?.tipo === 'busqueda_tesoro')
  );
  if (yaExplorada) {
    return { puede: false, permitido: false, ok: false, motivo: 'sala_ya_explorada', sala: idSala };
  }

  const zona = zonaDeBusqueda(estado, figura);
  return { puede: true, permitido: true, ok: true, sala: idSala, zona };
}

/**
 * Busca si existe tesoro especial para una sala en estado.datos o estado.tablero.
 * Devuelve la descripción/id del tesoro o null si no hay (o ya fue obtenido/entregado).
 */
export function tesoroEspecialDeSala(estado, sala) {
  if (!estado || !sala) return null;

  const enDatos = estado.datos?.tesoros_especiales?.[sala]
    ?? estado.datos?.tesoro_especial?.[sala]
    ?? estado.datos?.tesoros?.[sala];
  if (enDatos !== undefined && enDatos !== null) {
    if (typeof enDatos === 'object') {
      if (enDatos.entregado_a != null || enDatos.obtenido === true) return null;
      return enDatos;
    }
    return enDatos;
  }

  const enNotas = estado.datos?.textos?.notas?.[sala]
    ?? estado.datos?.notas?.[sala];
  if (enNotas !== undefined && enNotas !== null) {
    if (typeof enNotas === 'object') {
      if (enNotas.entregado_a != null || enNotas.obtenido === true) return null;
      if (enNotas.tesoro !== undefined) return enNotas.tesoro;
      if (enNotas.objeto !== undefined || enNotas.oro !== undefined || enNotas.ref !== undefined) {
        return enNotas;
      }
    }
  }

  const enTablero = estado.tablero?.tesoros_especiales?.[sala]
    ?? estado.tablero?.tesoro_especial?.[sala]
    ?? estado.mision?.tesoros_especiales?.[sala];
  if (enTablero !== undefined && enTablero !== null) {
    if (typeof enTablero === 'object') {
      if (enTablero.entregado_a != null || enTablero.obtenido === true) return null;
      return enTablero;
    }
    return enTablero;
  }

  return null;
}

/**
 * Marca el tesoro especial de una sala como entregado a un héroe para que solo el primero lo obtenga.
 */
export function marcarTesoroEspecialObtenido(estado, sala, heroeId = true) {
  if (!estado || !sala) return;
  if (!estado.datos) estado.datos = {};
  if (!estado.datos.tesoros_especiales) {
    estado.datos.tesoros_especiales = {};
  }
  if (!estado.datos.tesoros_especiales[sala]) {
    estado.datos.tesoros_especiales[sala] = {};
  }
  if (typeof estado.datos.tesoros_especiales[sala] === 'string') {
    estado.datos.tesoros_especiales[sala] = { objeto: estado.datos.tesoros_especiales[sala] };
  }
  if (typeof estado.datos.tesoros_especiales[sala] === 'object' && estado.datos.tesoros_especiales[sala] !== null) {
    estado.datos.tesoros_especiales[sala].entregado_a = heroeId;
    estado.datos.tesoros_especiales[sala].obtenido = true;
  }

  for (const ruta of [
    estado.datos?.tesoro_especial,
    estado.datos?.tesoros,
    estado.tablero?.tesoros_especiales,
    estado.tablero?.tesoro_especial,
    estado.mision?.tesoros_especiales,
  ]) {
    if (ruta && ruta[sala] != null) {
      if (typeof ruta[sala] === 'object' && ruta[sala] !== null) {
        ruta[sala].entregado_a = heroeId;
        ruta[sala].obtenido = true;
      }
    }
  }
  const nota = estado.datos?.textos?.notas?.[sala] ?? estado.datos?.notas?.[sala];
  if (nota && typeof nota === 'object') {
    nota.entregado_a = heroeId;
    nota.obtenido = true;
    delete nota.tesoro;
  }
}

/**
 * Resuelve la entrega de un tesoro especial de sala (A3d, W3):
 * - No consume el mazo ni emite carta_robada.
 * - Emite tesoro_encontrado { actor, zona, hallazgo: 'especial', especial: true, objeto? }.
 * - Si hay objeto, se añade al equipo del héroe.
 * - Si el objeto es artefacto según el catálogo, emite artefacto_identificado { actor, objeto, poder }.
 * - Si hay texto (de la entrada o nombre/id del objeto), emite texto_zona { zona, clase: 'tesoro_especial', texto, publico: true }.
 */
export function resolverTesoroEspecial(ctx, actor, idSala, especial) {
  const figura = ctx.estado?.figuras?.find((f) => f && f.id === actor);
  if (!figura) return;

  const entrada = typeof especial === 'object' && especial !== null ? especial : { objeto: especial };
  const objeto = entrada.objeto ?? entrada.artefacto ?? entrada.ref ?? (typeof especial === 'string' ? especial : undefined);

  // 1. tesoro_encontrado {actor, zona, hallazgo:'especial', objeto?, especial:true}
  const evTesoro = {
    tipo: 'tesoro_encontrado',
    actor,
    zona: idSala,
    hallazgo: 'especial',
    especial: true,
  };
  if (objeto !== undefined && objeto !== null) {
    evTesoro.objeto = objeto;
  }
  ctx.emitir(evTesoro);

  // 2. Si el objeto existe, entra en equipo y si es artefacto emite artefacto_identificado
  let entradaObj = null;
  if (objeto !== undefined && objeto !== null) {
    figura.equipo = figura.equipo ?? [];
    figura.equipo.push({ ref: objeto });
    anotarObjetoHallado(figura, objeto);

    entradaObj = ctx.catalogo(objeto);
    const cat = String(entradaObj?.categoria ?? entradaObj?.tipo ?? '').toLowerCase();
    const cla = String(entradaObj?.clase ?? '').toLowerCase();
    const sub = String(entradaObj?.subtipo ?? '').toLowerCase();
    const esArtefacto =
      cla === 'artefacto' ||
      cat === 'artefacto' ||
      sub === 'artefacto' ||
      entradaObj?.artefacto != null ||
      entrada?.artefacto != null ||
      entrada?.clase === 'artefacto' ||
      Boolean(entradaObj?.nombre && /artefacto/i.test(entradaObj.nombre)) ||
      Boolean(typeof objeto === 'string' && /artefacto/i.test(objeto));

    if (esArtefacto) {
      const poderRaw = entrada?.poder ?? entradaObj?.poder ?? entradaObj?.efecto ?? entradaObj?.texto ?? entradaObj?.descripcion ?? entradaObj?.nombre ?? objeto;
      const poder = (typeof poderRaw === 'string' && poderRaw.trim().length > 0) ? poderRaw.trim() : (entradaObj?.nombre ?? objeto);
      ctx.emitir({
        tipo: 'artefacto_identificado',
        actor,
        objeto,
        poder,
      });
    }
  }

  // Si la entrada trae oro estructurado directamente
  if (typeof entrada.oro === 'number') {
    figura.oro = (figura.oro ?? 0) + entrada.oro;
    anotarOroHallado(figura, entrada.oro);
  }

  // 3. texto_zona {zona, clase:'tesoro_especial', texto, publico:true}
  let texto = null;
  if (typeof entrada.texto === 'string' && entrada.texto.trim().length > 0) {
    texto = entrada.texto.trim();
  } else if (objeto !== undefined && objeto !== null) {
    const nombre = entradaObj?.nombre ?? (ctx.catalogo(objeto)?.nombre);
    texto = (typeof nombre === 'string' && nombre.trim().length > 0) ? nombre.trim() : String(objeto);
  }

  if (texto !== null && texto.length > 0) {
    ctx.emitir({
      tipo: 'texto_zona',
      zona: idSala,
      clase: 'tesoro_especial',
      texto,
      publico: true,
    });
  }
}

/**
 * Comprueba si hay una trampa de mueble o cofre en la zona de búsqueda.
 * Si existe una trampa vinculada a mobiliario en la zona, devuelve el objeto trampa.
 */
export function trampaDeMobiliarioEnZona(estado, zona) {
  if (!estado || !zona) return null;
  const geom = estado.datos?.geometria;
  const idSala = zona.sala;
  const casillasZona = new Set(zona.casillas ?? []);

  const mueblesEnZona = (estado.tablero?.muebles ?? []).filter((m) => {
    const casillasM = casillasDePieza(m);
    return casillasM.some((c) => (idSala !== null ? salaDe(geom, c) === idSala : casillasZona.has(c)));
  });

  const trampas = estado.tablero?.trampas ?? [];

  for (const t of trampas) {
    if (t.mueble != null && mueblesEnZona.some((m) => m.id === t.mueble)) {
      return t;
    }
    if (t.pos && mueblesEnZona.some((m) => casillasDePieza(m).includes(t.pos))) {
      return t;
    }
  }

  for (const m of mueblesEnZona) {
    if (m.trampa != null) {
      const t = trampas.find((tr) => tr.id === m.trampa || tr.ref === m.trampa);
      if (t) return t;
    }
  }

  for (const t of trampas) {
    if (t.pos && casillasZona.has(t.pos)) {
      const refStr = String(t.ref ?? '');
      if (refStr.includes('cofre') || refStr.includes('mueble') || t.mueble != null) {
        return t;
      }
    }
  }

  return null;
}

/**
 * Roba una carta del mazo especificado.
 * Si el mazo tiene `barajado: false`, se mezcla deterministamente con `ctx.rng`
 * y se emite `mazo_barajado`.
 * Emite `carta_robada { mazo, carta, actor }` y devuelve la carta.
 * Si el mazo está vacío, no inventa carta y devuelve null.
 */
export function robarCarta(ctx, mazo = 'tesoro', actor = null) {
  const nombreMazo = typeof mazo === 'string' ? mazo : 'tesoro';
  let mazoObj = typeof mazo === 'object' && mazo !== null ? mazo : ctx.estado?.mazos?.[nombreMazo];
  if (!mazoObj) {
    ctx.estado.mazos = ctx.estado.mazos ?? {};
    ctx.estado.mazos[nombreMazo] = { robo: [], descarte: [] };
    mazoObj = ctx.estado.mazos[nombreMazo];
  }

  mazoObj.robo = mazoObj.robo ?? [];
  mazoObj.descarte = mazoObj.descarte ?? [];

  if (mazoObj.barajado === false) {
    if (mazoObj.robo.length > 1) {
      barajar(mazoObj.robo, ctx.rng);
    }
    mazoObj.barajado = true;
    ctx.emitir({
      tipo: 'mazo_barajado',
      mazo: nombreMazo,
    });
  }

  if (mazoObj.robo.length === 0) {
    return null;
  }

  const cartaId = mazoObj.robo.shift();
  ctx.emitir({
    tipo: 'carta_robada',
    mazo: nombreMazo,
    carta: cartaId,
    ...(actor ? { actor } : {}),
  });
  return cartaId;
}

/** Peligros y monstruos errantes vuelven al mazo, que se baraja (TESORO-20). */
function devolverAlMazo(ctx, id) {
  const mazoTesoro = ctx.estado?.mazos?.tesoro;
  if (!mazoTesoro) return;
  mazoTesoro.robo = mazoTesoro.robo ?? [];
  mazoTesoro.robo.push(id);
  ctx.emitir({ tipo: 'carta_devuelta', mazo: 'tesoro', carta: id, barajado: true });
  if (mazoTesoro.robo.length > 1) barajar(mazoTesoro.robo, ctx.rng);
  ctx.emitir({ tipo: 'mazo_barajado', mazo: 'tesoro' });
}

/**
 * Interpreta y aplica la carta de tesoro o tesoro especial hallado por el actor:
 * - oro -> suma oro a la figura, emite tesoro_encontrado { actor, hallazgo: 'oro', objeto, cantidad }
 * - poción -> entra en equipo del héroe, emite tesoro_encontrado { actor, hallazgo: 'pocion', objeto }
 * - pergamino/hechizo -> entra en equipo del héroe, emite tesoro_encontrado { actor, hallazgo: 'pergamino', objeto }
 * - artefacto -> entra en equipo, emite tesoro_encontrado { actor, hallazgo: 'artefacto', objeto } y artefacto_identificado { objeto, poder }
 * - vacío / mazo vacío -> emite tesoro_encontrado { actor, hallazgo: 'vacio' }
 * - monstruo errante -> colocar_monstruo (motivo: 'errante', junto_a: actor), ataque inmediato y carta de vuelta al mazo
 * - peligro -> texto_zona público + peligro_resuelto + daño/efectos + carta_devuelta + mazo_barajado
 */
export function resolverCarta(ctx, actor, cartaId) {
  const figura = ctx.estado?.figuras?.find((f) => f && f.id === actor);
  if (!figura) return null;

  if (cartaId == null) {
    ctx.emitir({
      tipo: 'tesoro_encontrado',
      actor,
      hallazgo: 'vacio',
    });
    return { tipo: 'vacio' };
  }

  if (typeof cartaId === 'object') {
    if (typeof cartaId.oro === 'number') {
      figura.oro = (figura.oro ?? 0) + cartaId.oro;
      anotarOroHallado(figura, cartaId.oro);
      ctx.emitir({
        tipo: 'tesoro_encontrado',
        actor,
        hallazgo: 'oro',
        oro: cartaId.oro,
        objeto: cartaId.ref ?? 'oro',
        ...(cartaId.carta ? { carta: cartaId.carta } : {}),
      });
      return { tipo: 'oro', cantidad: cartaId.oro };
    }
    if (cartaId.artefacto != null) {
      figura.equipo = figura.equipo ?? [];
      const ref = cartaId.artefacto;
      figura.equipo.push({ ref });
      anotarObjetoHallado(figura, ref);
      ctx.emitir({
        tipo: 'tesoro_encontrado',
        actor,
        hallazgo: 'artefacto',
        objeto: ref,
      });
      const entradaArt = ctx.catalogo(ref);
      const poderRaw = cartaId.poder ?? entradaArt?.poder ?? entradaArt?.efecto ?? entradaArt?.texto ?? entradaArt?.nombre ?? ref;
      const poder = (typeof poderRaw === 'string' && poderRaw.trim().length > 0) ? poderRaw.trim() : ref;
      ctx.emitir({
        tipo: 'artefacto_identificado',
        actor,
        objeto: ref,
        poder,
      });
      return { tipo: 'artefacto', objeto: ref };
    }
    if (cartaId.pocion != null) {
      figura.equipo = figura.equipo ?? [];
      const ref = cartaId.pocion;
      figura.equipo.push({ ref });
      anotarObjetoHallado(figura, ref);
      ctx.emitir({
        tipo: 'tesoro_encontrado',
        actor,
        hallazgo: 'pocion',
        objeto: ref,
      });
      return { tipo: 'pocion', objeto: ref };
    }
    if (cartaId.pergamino != null) {
      figura.equipo = figura.equipo ?? [];
      const ref = cartaId.pergamino;
      figura.equipo.push({ ref });
      anotarObjetoHallado(figura, ref);
      ctx.emitir({
        tipo: 'tesoro_encontrado',
        actor,
        hallazgo: 'hechizo',
        objeto: ref,
      });
      return { tipo: 'hechizo', objeto: ref };
    }
    if (cartaId.objeto != null || cartaId.ref != null) {
      const ref = cartaId.objeto ?? cartaId.ref;
      return resolverCarta(ctx, actor, ref);
    }
  }

  const id = String(cartaId);
  const entrada = ctx.catalogo(id);
  const categoria = String(entrada?.categoria ?? entrada?.tipo ?? '').toLowerCase();
  const clase = String(entrada?.clase ?? '').toLowerCase();
  const tipo = String(entrada?.tipo ?? '').toLowerCase();
  const subtipo = String(entrada?.subtipo ?? '').toLowerCase();

  // 1. vacio / nada
  const esVacio =
    categoria === 'nada' ||
    categoria === 'vacio' ||
    tipo === 'nada' ||
    tipo === 'vacio' ||
    clase === 'nada' ||
    clase === 'vacio' ||
    Boolean(entrada?.nombre && /^(?:¡)?nada(?:!)?$/i.test(entrada.nombre.trim()));

  if (esVacio) {
    ctx.emitir({
      tipo: 'tesoro_encontrado',
      actor,
      hallazgo: 'vacio',
      objeto: id,
    });
    const mazoTesoro = ctx.estado?.mazos?.tesoro;
    if (mazoTesoro && Array.isArray(mazoTesoro.descarte)) {
      mazoTesoro.descarte.push(id);
    }
    return { tipo: 'vacio' };
  }

  // 2. Monstruo errante
  const esMonstruoErrante =
    categoria === 'monstruo_errante' ||
    categoria === 'errante' ||
    tipo === 'monstruo_errante' ||
    tipo === 'errante' ||
    clase === 'monstruo_errante' ||
    clase === 'errante' ||
    subtipo === 'monstruo_errante' ||
    subtipo === 'errante' ||
    entrada?.monstruo != null ||
    Boolean(entrada?.nombre && /errante/i.test(entrada.nombre)) ||
    Boolean(entrada?.texto && /monstruo\s+errante/i.test(entrada.texto));

  if (esMonstruoErrante) {
    const zona = zonaDeBusqueda(ctx.estado, figura);
    const idSala = zona?.sala ?? null;

    const refMonstruo =
      entrada?.monstruo ??
      entrada?.ref ??
      entrada?.enemigo ??
      ctx.estado.mision?.monstruo_errante ??
      ctx.estado.mision?.errante ??
      ctx.estado.datos?.monstruo_errante ??
      ctx.estado.datos?.errante ??
      ctx.estado.datos?.textos?.monstruo_errante ??
      ctx.estado.datos?.textos?.errante ??
      ctx.estado.datos?.textos?.notas?.monstruo_errante ??
      ctx.estado.datos?.notas?.monstruo_errante ??
      (idSala != null ? ctx.estado.datos?.textos?.notas?.[idSala]?.monstruo_errante : null) ??
      (idSala != null ? ctx.estado.datos?.notas?.[idSala]?.monstruo_errante : null) ??
      ctx.estado.tablero?.monstruo_errante ??
      null;

    const ficha = refMonstruo ? ctx.catalogo(refMonstruo) : null;
    const colocar = { tipo: 'colocar_monstruo', actor: 'sistema', motivo: 'errante', junto_a: actor, ref: refMonstruo };
    const cabe = ficha != null && casillasParaColocar(ctx.estado, colocar).length > 0;

    // TESORO-20: la carta vuelve siempre al mazo y puede salir otra vez en la misma misión.
    devolverAlMazo(ctx, id);

    if (!cabe) {
      // Sin cifras no combate: solo se cuenta lo que dice la misión (M10, el Fantasma de Ollar se ríe y desaparece).
      const cuento = ficha && !ficha.stats ? ficha.habilidad_texto : null;
      if (cuento) {
        ctx.emitir({ tipo: 'texto_zona', clase: 'carta', texto: cuento, publico: true, leido_por: actor, nota: 'monstruo_errante' });
      }
      ctx.emitir({ tipo: 'tesoro_encontrado', actor, hallazgo: 'vacio', objeto: id });
      return { tipo: 'vacio' };
    }

    colocarMonstruo(ctx, colocar);
    const aparecido = [...ctx.eventos].reverse().find((e) => e.tipo === 'monstruo_aparece')?.monstruo;
    const monstruo = ctx.estado.figuras.find((f) => f?.id === aparecido);
    if (monstruo) atacarComoErrante(ctx, monstruo, figura);
    return { tipo: 'monstruo_errante', monstruo: refMonstruo };
  }

  // 3. Peligro (hazard)
  const esPeligro =
    categoria === 'peligro' ||
    categoria === 'hazard' ||
    categoria === 'trampa' ||
    tipo === 'peligro' ||
    tipo === 'hazard' ||
    tipo === 'trampa' ||
    clase === 'peligro' ||
    clase === 'hazard' ||
    Boolean(entrada?.nombre && /peligro/i.test(entrada.nombre)) ||
    Boolean(entrada?.titulo && /peligro/i.test(entrada.titulo));

  if (esPeligro) {
    const zona = zonaDeBusqueda(ctx.estado, figura);
    const textoPeligro = entrada?.texto ?? entrada?.efecto ?? entrada?.nombre ?? 'Peligro';
    const evTexto = {
      tipo: 'texto_zona',
      clase: 'peligro',
      texto: textoPeligro,
      publico: true,
      leido_por: actor,
    };
    if (zona.sala != null) {
      evTexto.zona = zona.sala;
    }
    ctx.emitir(evTexto);

    ctx.emitir({
      tipo: 'peligro_resuelto',
      actor,
      carta: id,
    });

    // Apply damage or effects
    const resuelto = resolverEntrada(ctx.estado?.datos?.catalogo ?? {}, id);
    if (resuelto && Array.isArray(resuelto.efectos) && resuelto.efectos.length > 0 && resuelto.fiabilidad !== 'manual') {
      aplicarEfectos(ctx, {
        origenId: id,
        lanzador: actor,
        objetivos: [actor],
        contexto: { origen: 'trampa' },
      });
    } else {
      const cantidadDano = entrada?.dano_pc ?? entrada?.dano ?? 1;
      const pcAntes = Math.max(0, figura.pc ?? 0);
      const aplicado = Math.min(pcAntes, repartirVinculo(ctx, figura, Math.max(0, cantidadDano)));
      figura.pc = pcAntes - aplicado;
      if (aplicado > 0) {
        ctx.emitir({
          tipo: 'dano_infligido',
          figura: actor,
          cantidad: aplicado,
          origen: 'trampa',
          fuente: id,
          pc_antes: pcAntes,
          pc_despues: figura.pc,
        });
      }
      tratarDanoRecibido(ctx, figura, { origen: 'trampa', fuente: id });
    }

    devolverAlMazo(ctx, id);
    return { tipo: 'peligro' };
  }

  // 4. Pocion
  const esPocion =
    categoria === 'pocion' ||
    tipo === 'pocion' ||
    clase === 'pocion' ||
    subtipo === 'pocion' ||
    entrada?.pocion != null ||
    Boolean(entrada?.nombre && /poci[oó]n/i.test(entrada.nombre));

  if (esPocion) {
    figura.equipo = figura.equipo ?? [];
    const objetoRef = entrada?.objeto ?? id;
    figura.equipo.push({ ref: objetoRef });
    anotarObjetoHallado(figura, objetoRef);
    ctx.emitir({
      tipo: 'tesoro_encontrado',
      actor,
      hallazgo: 'pocion',
      objeto: objetoRef,
    });
    if (entrada?.publica === true || entrada?.texto_carta) {
      const zona = zonaDeBusqueda(ctx.estado, figura);
      ctx.emitir({
        tipo: 'texto_zona',
        clase: 'carta',
        texto: entrada.texto_carta ?? entrada.texto ?? '',
        publico: true,
        leido_por: actor,
        ...(zona.sala != null ? { zona: zona.sala } : {}),
      });
    }
    const mazoTesoro = ctx.estado?.mazos?.tesoro;
    if (mazoTesoro && Array.isArray(mazoTesoro.descarte)) {
      mazoTesoro.descarte.push(id);
    }
    return { tipo: 'pocion', objeto: objetoRef };
  }

  // 5. Pergamino / Hechizo
  const esPergamino =
    categoria === 'pergamino' ||
    categoria === 'hechizo' ||
    tipo === 'pergamino' ||
    tipo === 'hechizo' ||
    clase === 'pergamino' ||
    clase === 'hechizo' ||
    subtipo === 'pergamino' ||
    subtipo === 'hechizo' ||
    entrada?.usos_por === 'pergamino' ||
    entrada?.pergamino != null ||
    Boolean(entrada?.nombre && /(?:pergamino|hechizo)/i.test(entrada.nombre));

  if (esPergamino) {
    figura.equipo = figura.equipo ?? [];
    const objetoRef = entrada?.objeto ?? id;
    figura.equipo.push({ ref: objetoRef });
    anotarObjetoHallado(figura, objetoRef);
    ctx.emitir({
      tipo: 'tesoro_encontrado',
      actor,
      hallazgo: 'hechizo',
      objeto: objetoRef,
    });
    const mazoTesoro = ctx.estado?.mazos?.tesoro;
    if (mazoTesoro && Array.isArray(mazoTesoro.descarte)) {
      mazoTesoro.descarte.push(id);
    }
    return { tipo: 'hechizo', objeto: objetoRef };
  }

  // 6. Artefacto
  const esArtefacto =
    categoria === 'artefacto' ||
    tipo === 'artefacto' ||
    clase === 'artefacto' ||
    subtipo === 'artefacto' ||
    entrada?.artefacto != null ||
    Boolean(entrada?.nombre && /artefacto/i.test(entrada.nombre));

  if (esArtefacto) {
    figura.equipo = figura.equipo ?? [];
    const objetoRef = entrada?.objeto ?? id;
    figura.equipo.push({ ref: objetoRef });
    anotarObjetoHallado(figura, objetoRef);
    ctx.emitir({
      tipo: 'tesoro_encontrado',
      actor,
      hallazgo: 'artefacto',
      objeto: objetoRef,
    });
    const poderRaw = entrada?.poder ?? entrada?.efecto ?? entrada?.texto ?? entrada?.descripcion ?? entrada?.nombre ?? id;
    const poder = (typeof poderRaw === 'string' && poderRaw.trim().length > 0) ? poderRaw.trim() : (entrada?.nombre ?? objetoRef);
    ctx.emitir({
      tipo: 'artefacto_identificado',
      actor,
      objeto: objetoRef,
      poder,
    });
    const mazoTesoro = ctx.estado?.mazos?.tesoro;
    if (mazoTesoro && Array.isArray(mazoTesoro.descarte)) {
      mazoTesoro.descarte.push(id);
    }
    return { tipo: 'artefacto', objeto: objetoRef };
  }

  // 7. Oro / Joyas / Gemas / Tesoro escondido
  const parsearNumero = (v) => {
    if (typeof v === 'number' && !Number.isNaN(v)) return v;
    if (typeof v === 'string') {
      const n = Number(v.trim());
      if (!Number.isNaN(n)) return n;
    }
    return null;
  };

  const oroEnCampos = (() => {
    const nombre = `${entrada?.nombre ?? ''} ${entrada?.titulo ?? ''}`.trim();
    if (nombre) {
      const mNom = /(\d+)\s*(?:monedas(?:\s+de\s+oro)?|piezas\s+de\s+oro|monedas|piezas|de\s+oro|oro|po\b)/i.exec(nombre)
        ?? /\((\d+)\)/.exec(nombre)
        ?? /(?:oro|joyas|gema|tesoro|valor)\D*?(\d+)/i.exec(nombre);
      if (mNom) return Number(mNom[1]);
    }

    const cuerpo = `${entrada?.texto ?? ''} ${entrada?.texto_carta ?? ''} ${entrada?.efecto ?? ''} ${entrada?.descripcion ?? ''}`.trim();
    if (cuerpo) {
      const mCuerpo = /(\d+)\s*(?:monedas(?:\s+de\s+oro)?|piezas\s+de\s+oro|monedas|piezas|de\s+oro|oro|po\b)/i.exec(cuerpo)
        ?? /(?:oro|joyas|gema|tesoro|valor)\D*?(\d+)/i.exec(cuerpo);
      if (mCuerpo) return Number(mCuerpo[1]);
    }

    return null;
  })();

  const oroNumero =
    parsearNumero(entrada?.oro) ??
    parsearNumero(entrada?.cifras?.oro) ??
    parsearNumero(entrada?.valor) ??
    parsearNumero(entrada?.cifras?.valor) ??
    parsearNumero(entrada?.monedas) ??
    parsearNumero(entrada?.monedas_oro) ??
    oroEnCampos;

  const esOro =
    categoria === 'oro' ||
    categoria === 'joyas' ||
    categoria === 'gema' ||
    categoria === 'gemas' ||
    categoria === 'tesoro' ||
    categoria === 'escondido' ||
    tipo === 'oro' ||
    tipo === 'joyas' ||
    tipo === 'gema' ||
    tipo === 'gemas' ||
    tipo === 'tesoro' ||
    tipo === 'escondido' ||
    subtipo === 'oro' ||
    subtipo === 'joyas' ||
    subtipo === 'gema' ||
    subtipo === 'gemas' ||
    subtipo === 'tesoro' ||
    subtipo === 'escondido' ||
    clase === 'oro' ||
    clase === 'joyas' ||
    clase === 'gema' ||
    clase === 'tesoro' ||
    Boolean(entrada?.nombre && /(?:oro|joyas|gema|tesoro\s+escondido)/i.test(entrada.nombre)) ||
    (oroNumero !== null && oroNumero > 0);

  if (esOro) {
    const cantidad = oroNumero ?? 0;
    figura.oro = (figura.oro ?? 0) + cantidad;
    anotarOroHallado(figura, cantidad);
    ctx.emitir({
      tipo: 'tesoro_encontrado',
      actor,
      hallazgo: 'oro',
      oro: cantidad,
      carta: id,
      objeto: id,
    });
    const textoCarta = entrada?.nombre ?? entrada?.titulo ?? entrada?.texto_carta ?? entrada?.texto;
    if (textoCarta) {
      const zona = zonaDeBusqueda(ctx.estado, figura);
      ctx.emitir({
        tipo: 'texto_zona',
        clase: 'carta',
        texto: textoCarta,
        publico: true,
        leido_por: actor,
        ...(zona?.sala != null ? { zona: zona.sala } : {}),
      });
    }
    const mazoTesoro = ctx.estado?.mazos?.tesoro;
    if (mazoTesoro && Array.isArray(mazoTesoro.descarte)) {
      mazoTesoro.descarte.push(id);
    }
    return { tipo: 'oro', cantidad };
  }

  // 8. General equipment / artefacto fallback
  figura.equipo = figura.equipo ?? [];
  const objetoRef = entrada?.objeto ?? id;
  figura.equipo.push({ ref: objetoRef });
  anotarObjetoHallado(figura, objetoRef);
  const hallazgo = ['pocion', 'hechizo', 'artefacto', 'oro', 'vacio'].includes(categoria)
    ? categoria
    : (categoria === 'pergamino' ? 'hechizo' : 'artefacto');
  ctx.emitir({
    tipo: 'tesoro_encontrado',
    actor,
    hallazgo,
    objeto: objetoRef,
  });
  if (hallazgo === 'artefacto') {
    const poderRaw = entrada?.poder ?? entrada?.efecto ?? entrada?.texto ?? entrada?.descripcion ?? entrada?.nombre ?? id;
    const poder = (typeof poderRaw === 'string' && poderRaw.trim().length > 0) ? poderRaw.trim() : (entrada?.nombre ?? objetoRef);
    ctx.emitir({
      tipo: 'artefacto_identificado',
      actor,
      objeto: objetoRef,
      poder,
    });
  }
  if (entrada?.publica === true || entrada?.texto_carta) {
    const zona = zonaDeBusqueda(ctx.estado, figura);
    ctx.emitir({
      tipo: 'texto_zona',
      clase: 'carta',
      texto: entrada.texto_carta ?? entrada.texto ?? '',
      publico: true,
      leido_por: actor,
      ...(zona.sala != null ? { zona: zona.sala } : {}),
    });
  }
  const mazoTesoro = ctx.estado?.mazos?.tesoro;
  if (mazoTesoro && Array.isArray(mazoTesoro.descarte)) {
    mazoTesoro.descarte.push(id);
  }
  return { tipo: hallazgo, objeto: objetoRef };
}
