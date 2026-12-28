import { repartirVinculo } from './vinculo.js';
import { bordePuerta, casillasOcupadas, hayParedEntre, puedePasar, salaDe } from '../geometria/geometria.js';
import { estaRevelada } from '../geometria/niebla.js';
import { ORDEN_DIRECCIONES, casillasDePieza, parseCasilla, vecina } from './coordenadas.js';
import { abrirPuertaADistancia, abrirSecretaHallada } from '../acciones/abrir_puerta.js';
import { mirarDesde } from '../acciones/mirar.js';
import { sacarNumero, tirarDadoMovimiento } from './rng.js';
import { tratarDanoRecibido } from './muerte.js';
import { anotarOroHallado, anotarObjetoHallado } from './hallazgos.js';
import { devolverEquipo, requisarEquipo } from './equipo.js';
import { claseNoPuedeUsar } from './reparto.js';
import { danoAnulado } from './inmunidad.js';
import { entradaCatalogo } from './estado.js';
import { perfilTrampa } from './trampas.js';
import { botinCogido, heroeParaOfrecer, ofrecerBotin } from './botin.js';
import { casillaLibreEnEscalera } from './escalera.js';
import { casillasLibresCercanas } from './casillas_libres.js';
import { ajustarRecienLlegado, aplicarAjuste } from './ajustes_monstruos.js';
import { tirarDeSuceso } from './dados_suceso.js';

function salaDeMision(geometria, casilla) {
  const p = parseCasilla(casilla);
  const explicita = p && (geometria?.rooms ?? []).find((r) => p.c >= (r.c1 ?? r.x1) && p.c <= (r.c2 ?? r.x2)
    && p.r >= (r.r1 ?? r.y1) && p.r <= (r.r2 ?? r.y2));
  return explicita?.id ?? salaDe(geometria, casilla);
}

export { ajustarRecienLlegado };

export function llevaObjeto(figura, ref) {
  if (!figura || !ref) return false;
  const refDe = (item) => (typeof item === 'string' ? item : (item?.ref ?? item?.id));
  return figura.arma === ref || (figura.equipo ?? []).some((item) => refDe(item) === ref);
}

export function cumpleSi(estado, si, heroeId) {
  if (!si) return true;
  const heroes = (estado.figuras ?? []).filter((f) => f?.bando === 'heroe' && f.vivo !== false);
  const portadores = si.de === 'grupo' ? heroes : heroes.filter((f) => f.id === heroeId);
  if (si.con_objeto && !portadores.some((f) => llevaObjeto(f, si.con_objeto))) return false;
  if (si.sin_objeto && portadores.some((f) => llevaObjeto(f, si.sin_objeto))) return false;
  if (typeof si.sin_buscar_trampas === 'boolean') { // regla del cofre con trampa: basta con haber buscado en la sala
    const quien = (estado.figuras ?? []).find((f) => f?.id === heroeId);
    const sala = quien?.pos ? salaDe(estado.datos?.geometria, quien.pos) : null;
    const buscadas = sala != null && (estado.mision?.trampas_buscadas_en ?? []).includes(sala);
    if (buscadas === si.sin_buscar_trampas) return false;
  }
  if (si.si_vivos) {
    const casillas = si.si_vivos.casillas ?? [];
    const n = (estado.figuras ?? []).filter((f) => f?.bando === 'monstruo' && f.vivo !== false && casillas.includes(f.pos_inicial)).length;
    if (n < (si.si_vivos.minimo ?? 0)) return false;
  }
  return true;
}

function puertaPorDescriptor(estado, descriptor) {
  return (estado.tablero?.puertas ?? []).find((p) => p.pos === descriptor?.at && p.borde === descriptor?.borde);
}

function eventoPuertaCoincide(estado, cuando, eventos) {
  const descriptores = cuando.cualquiera_de ?? (cuando.puerta ? [cuando.puerta] : []);
  const ids = new Set(descriptores.map((d) => puertaPorDescriptor(estado, d)?.id).filter(Boolean));
  // 18/12/2026 (M10): con «al_cruzar» el momento salta al cruzar la puerta (evento de mover), no al abrirla.
  const tipo = cuando.al_cruzar === true ? 'puerta_cruzada' : 'puerta_abierta';
  return eventos.some((e) => e.tipo === tipo && ids.has(e.puerta));
}

function heroesDentro(estado, momento) {
  const casillas = momento.cuando?.casillas ?? [];
  const salas = momento.cuando?.sala === true
    ? new Set(casillas.map((c) => salaDeMision(estado.datos?.geometria, c)).filter((s) => s != null))
    : null;
  return (estado.figuras ?? []).filter((f) => f?.bando === 'heroe' && f.vivo !== false && f.pos
    && (salas ? salas.has(salaDeMision(estado.datos?.geometria, f.pos)) : casillas.includes(f.pos))).map((f) => f.id);
}

function recienLlegados(estado, momento) {
  const antes = estado.mision?.momentos_dentro?.[momento.id] ?? [];
  return heroesDentro(estado, momento).filter((id) => !antes.includes(id));
}

function recordarDentro(estado, momento) {
  const dentro = heroesDentro(estado, momento);
  const mapa = estado.mision.momentos_dentro ?? {};
  if (dentro.length === 0 && !mapa[momento.id]) return;
  estado.mision.momentos_dentro = { ...mapa, [momento.id]: dentro };
}

/** Casillas pisadas por los héroes en esta acción, en orden: [{ heroe, casilla }]. */
function pasosDeHeroes(ctx) {
  const heroes = new Set((ctx.estado.figuras ?? []).filter((f) => f?.bando === 'heroe').map((f) => f.id));
  return (ctx.eventos ?? []).filter((e) => e.tipo === 'movimiento_realizado' && heroes.has(e.actor))
    .flatMap((e) => (e.ruta ?? []).map((casilla) => ({ heroe: e.actor, casilla })));
}

// A1b (M12): con «cuando.todos», cada héroe que pisa alguna de las casillas queda apuntado para siempre en
// mision.momentos_pasaron; el momento ocurre cuando han pasado todos los héroes vivos que están en el tablero.
// 24/12/2026: cuenta también quien pasa de largo sin pararse en ellas; quien vuelve atrás por una casilla de `cuando.vuelta` deja de
// contar, y el que aún espera para entrar no ha pasado.
function apuntarPasaron(ctx) {
  const estado = ctx.estado;
  for (const momento of estado.mision?.momentos ?? []) {
    if (momento.cuando?.tipo !== 'llegar' || momento.cuando.todos !== true) continue;
    const antes = estado.mision.momentos_pasaron?.[momento.id] ?? [];
    const pasaron = new Set(antes);
    for (const { heroe, casilla } of pasosDeHeroes(ctx)) {
      if ((momento.cuando.vuelta ?? []).includes(casilla)) pasaron.delete(heroe);
      else if ((momento.cuando.casillas ?? []).includes(casilla)) pasaron.add(heroe);
    }
    for (const id of heroesDentro(estado, momento)) pasaron.add(id);
    if (pasaron.size === antes.length && antes.every((id) => pasaron.has(id))) continue;
    estado.mision.momentos_pasaron = { ...(estado.mision.momentos_pasaron ?? {}), [momento.id]: [...pasaron] };
  }
}

function hanPasadoTodos(estado, momento) {
  const pasaron = estado.mision?.momentos_pasaron?.[momento.id] ?? [];
  const vivos = (estado.figuras ?? []).filter((f) => f?.bando === 'heroe' && f.vivo !== false && (f.pos || f.fuera === 'espera'));
  return vivos.length > 0 && vivos.every((f) => pasaron.includes(f.id));
}

// 25/12/2026 (M14): «inicio» con «si_falta_objeto» = al empezar, solo si ningún héroe del grupo trae ese objeto. Lo recibe el primero
// del orden de turno que pueda usarlo; si nadie puede, el primero.
function nadieTiene(estado, ref) {
  const refDe = (item) => (typeof item === 'string' ? item : (item?.ref ?? item?.id));
  return !(estado.figuras ?? []).some((f) => f?.bando === 'heroe' && f.vivo !== false
    && (f.arma === ref || [...(f.equipo ?? []), ...(f.requisado?.equipo ?? [])].some((item) => refDe(item) === ref)));
}

function heroeQueRecibe(estado, ref) {
  const orden = estado.turno?.orden ?? [];
  const heroes = (estado.figuras ?? []).filter((f) => f?.bando === 'heroe' && f.vivo !== false)
    .sort((a, b) => orden.indexOf(a.id) - orden.indexOf(b.id));
  return (heroes.find((f) => !claseNoPuedeUsar(estado, f, ref)) ?? heroes[0])?.id;
}

// El héroe que ha provocado el momento (no siempre es quien firma la acción).
function disparadorDe(ctx, momento) {
  if (momento.cuando?.tipo === 'inicio' && momento.cuando.si_falta_objeto) return heroeQueRecibe(ctx.estado, momento.cuando.si_falta_objeto);
  if (momento.cuando?.tipo === 'ofrecer_botin') return heroeParaOfrecer(ctx.estado, momento, heroesDentro(ctx.estado, momento));
  if (momento.cuando?.tipo === 'llegar') {
    const apuntados = momento.cuando.cada_heroe === true ? (ctx.estado.mision?.momentos_heroes?.[momento.id] ?? []) : [];
    const nuevos = recienLlegados(ctx.estado, momento).filter((id) => !apuntados.includes(id) && cumpleSi(ctx.estado, momento.cuando.si, id));
    return nuevos.includes(ctx.accion?.actor) ? ctx.accion.actor : (nuevos[0] ?? ctx.accion?.actor);
  }
  if (momento.cuando?.tipo === 'andar_en') return ctx._disparadorAndar ?? ctx.accion?.actor;
  if (momento.cuando?.tipo === 'puzle') return ctx.eventos.find((e) => e.tipo === 'puzle_resuelto'
    && e.puzle === momento.cuando.id && e.resultado === momento.cuando.resultado)?.heroe;
  if (momento.cuando?.tipo === 'fin_turno_en') {
    const casillas = momento.cuando.casillas ?? [];
    const e = ctx.eventos.find((x) => x.tipo === 'turno_heroe_terminado'
      && casillas.includes(ctx.estado.figuras?.find((f) => f.id === x.heroe)?.pos));
    return e?.heroe ?? ctx.accion?.actor;
  }
  if (momento.cuando?.tipo === 'derrotar') return heroeQueDerroto(ctx, momento) ?? ctx.accion?.actor;
  return ctx.accion?.actor;
}

// 23/12/2026 (R12): el que dio el golpe final. Con dados de mesa la acción la firma «jugador», así que no vale mirar quién actúa. Si no
// lo mató un héroe vivo (una trampa, un aliado, otro monstruo), el que juega el turno; si no, el primer héroe vivo del orden de turno.
function heroeQueDerroto(ctx, momento) {
  const figuras = ctx.estado.figuras ?? [];
  const heroeVivo = (id) => figuras.some((f) => f?.id === id && f.bando === 'heroe' && f.vivo !== false && f.pos);
  const muerta = ctx.eventos.find((e) => e.tipo === 'figura_muerta' && figuras.find((f) => f.id === e.figura)?.pos_inicial === momento.cuando.en);
  const candidatos = [ctx._matadores?.[muerta?.figura], ctx.accion?.actor, ctx.estado.turno?.actor, ...(ctx.estado.turno?.orden ?? [])];
  return candidatos.find(heroeVivo) ?? null;
}

// 20/12/2026 (M10, R9): ¿han caído todos los monstruos? Cuentan los de la misión (los del objetivo «limpiar») y cualquier otro
// monstruo que haya en el tablero, aunque siga sin descubrir. Sin ningún monstruo en la misión no se cumple nunca.
export function monstruosDerrotados(estado) {
  const figuras = estado?.figuras ?? [];
  const objetivo = estado?.mision?.objetivo;
  const ids = new Set(objetivo?.tipo === 'limpiar' && Array.isArray(objetivo.monstruos) ? objetivo.monstruos : []);
  for (const f of figuras) if (f?.bando === 'monstruo') ids.add(f.id);
  if (ids.size === 0) return false;
  const porId = new Map(figuras.map((f) => [f?.id, f]));
  return [...ids].every((id) => !porId.has(id) || porId.get(id)?.vivo === false);
}

function busquedaEnSala(ctx, cuando, que, eventos) {
  const evento = eventos.find((e) => e.tipo === 'busqueda_realizada' && e.que === que);
  if (!evento) return false;
  const actor = ctx.estado.figuras?.find((f) => f.id === (evento.actor ?? ctx.accion?.actor));
  const sala = actor?.pos ? salaDeMision(ctx.estado.datos?.geometria, actor.pos) : null;
  return sala != null && (cuando.casillas ?? []).some((c) => salaDeMision(ctx.estado.datos?.geometria, c) === sala);
}

function contarPasosEn(ctx, momento, eventos) {
  const cuando = momento.cuando;
  const salas = new Set((cuando.casillas ?? []).map((c) => salaDeMision(ctx.estado.datos?.geometria, c)).filter((s) => s != null));
  ctx._pasosEnContados = ctx._pasosEnContados ?? new Set();
  for (const [indice, e] of eventos.entries()) {
    if (e.tipo !== 'movimiento_realizado' || !e.actor) continue;
    const clave = `${momento.id}:${indice}`;
    if (ctx._pasosEnContados.has(clave)) continue;
    const pasosNuevos = (e.ruta ?? []).filter((c) => salas.has(salaDeMision(ctx.estado.datos?.geometria, c))).length;
    if (!pasosNuevos) continue;
    if (cuando.sin_buscar_trampas === true && [...salas].some((s) => (ctx.estado.mision?.trampas_buscadas_en ?? []).includes(s))) continue;
    ctx._pasosEnContados.add(clave);
    const ronda = ctx.estado.turno?.ronda ?? 1;
    const previo = ctx.estado.mision?.pasos_en?.[momento.id];
    const pasos = previo?.heroe === e.actor && previo.ronda === ronda ? previo.pasos + pasosNuevos : pasosNuevos;
    ctx.estado.mision.pasos_en = { ...(ctx.estado.mision.pasos_en ?? {}), [momento.id]: { heroe: e.actor, ronda, pasos } };
    if (pasos > (cuando.mas_de ?? 0)) { ctx._disparadorAndar = e.actor; return true; }
  }
  return false;
}

function seCumpleBase(ctx, momento, eventos) {
  const cuando = momento.cuando ?? {};
  const hechos = ctx.estado.mision?.momentos_hechos ?? [];
  if (cuando.tras && !hechos.includes(cuando.tras)) return false;
  // 20/12/2026 (M10): «salvo_tras» = este suceso deja de ocurrir en cuanto ha pasado ese otro (el umbral al azar, tras limpiar).
  if (cuando.salvo_tras && hechos.includes(cuando.salvo_tras)) return false;
  const heroes = (ctx.estado.figuras ?? []).filter((f) => f?.bando === 'heroe' && f.vivo !== false && f.pos);
  switch (cuando.tipo) {
    case 'inicio': return eventos.some((e) => e.tipo === 'mision_iniciada')
      && (!cuando.si_falta_objeto || nadieTiene(ctx.estado, cuando.si_falta_objeto));
    case 'descubrir': return (cuando.casillas ?? []).some((c) => estaRevelada(ctx.estado, c));
    case 'llegar':
      if (cuando.todos === true) return hanPasadoTodos(ctx.estado, momento);
      // «al_pasar»: basta con cruzar la casilla, aunque el movimiento acabe más allá.
      return recienLlegados(ctx.estado, momento).length > 0
        || (cuando.al_pasar === true && pasosDeHeroes(ctx).some(({ casilla }) => (cuando.casillas ?? []).includes(casilla)));
    case 'puerta': return eventoPuertaCoincide(ctx.estado, cuando, eventos);
    case 'coger_pieza': return eventos.some((e) => e.tipo === 'carga_cogida' && (!cuando.pieza || e.ref === cuando.pieza));
    case 'derrotar': return eventos.some((e) => e.tipo === 'figura_muerta' && (ctx.estado.figuras ?? []).find((f) => f.id === e.figura)?.pos_inicial === cuando.en);
    case 'turno_zargon': {
      const inicio = empiezaZargon(ctx, eventos);
      const ronda = ctx.estado.turno?.ronda ?? 1;
      const vivo = !cuando.si_vivo || (ctx.estado.figuras ?? []).some((f) => f.pos_inicial === cuando.si_vivo && f.vivo !== false);
      return inicio && ronda >= (cuando.desde_ronda ?? 1) && vivo;
    }
    case 'fin_turno_en': return eventos.some((e) => e.tipo === 'turno_heroe_terminado' && heroesDentro(ctx.estado, momento).includes(e.heroe));
    case 'buscar_tesoro_en': {
      if (!eventos.some((e) => e.tipo === 'busqueda_realizada' && e.que === 'tesoro')) return false;
      const actor = ctx.estado.figuras?.find((f) => f.id === ctx.accion?.actor);
      const sala = actor?.pos ? salaDe(ctx.estado.datos.geometria, actor.pos) : null;
      return sala != null && (cuando.casillas ?? []).some((c) => salaDe(ctx.estado.datos.geometria, c) === sala);
    }
    case 'buscar_trampas_en': return busquedaEnSala(ctx, cuando, 'trampas', eventos);
    case 'buscar_secretas_en': return busquedaEnSala(ctx, cuando, 'puertas_secretas', eventos);
    case 'andar_en': return contarPasosEn(ctx, momento, eventos);
    case 'puzle': return eventos.some((e) => e.tipo === 'puzle_resuelto' && e.puzle === cuando.id && e.resultado === cuando.resultado);
    case 'objetivo_cumplido': return eventos.some((e) => e.tipo === 'objetivo_cumplido' && e.rol === 'principal');
    // 20/12/2026 (M10): cae el último monstruo. Se mira el tablero, no los sucesos de esta acción: así sale también al continuar una
    // partida guardada en la que ya estaban todos muertos. Con la misión ya ganada o perdida no sale.
    case 'monstruos_derrotados': return ctx.estado.mision?.estado === 'en_curso' && monstruosDerrotados(ctx.estado);
    // 19/12/2026 (M10, oro de Ollar): un héroe entra en la sala (andando o trasladado) y nadie lleva aún la carga.
    case 'ofrecer_botin': return heroeParaOfrecer(ctx.estado, momento, heroesDentro(ctx.estado, momento)) != null;
    // Final de la misión: con «resultado» solo en esos finales; con «con_botin» / «sin_botin», según si alguien llegó a cargarlo.
    case 'fin_mision': return eventos.some((e) => e.tipo === 'mision_terminada' && (!cuando.resultado || cuando.resultado.includes(e.resultado)))
      && (!cuando.con_botin || botinCogido(ctx.estado, cuando.con_botin))
      && (!cuando.sin_botin || !botinCogido(ctx.estado, cuando.sin_botin));
    default: return false;
  }
}

function seCumple(ctx, momento, eventos) {
  if (!seCumpleBase(ctx, momento, eventos)) return false;
  if (momento.cuando?.si && momento.cuando.tipo === 'llegar') {
    const candidatos = recienLlegados(ctx.estado, momento);
    if (candidatos.length) return candidatos.some((id) => cumpleSi(ctx.estado, momento.cuando.si, id));
    return momento.cuando.al_pasar === true && cumpleSi(ctx.estado, momento.cuando.si, ctx.accion?.actor);
  }
  return cumpleSi(ctx.estado, momento.cuando?.si, disparadorDe(ctx, momento));
}

export function tesoroDeMomentoPendiente(estado, figura) {
  if (!figura?.pos) return null;
  const sala = salaDe(estado.datos?.geometria, figura.pos);
  if (sala == null) return null;
  const hechos = estado.mision?.momentos_hechos ?? [];
  return (estado.mision?.momentos ?? []).find((momento) =>
    momento?.cuando?.tipo === 'buscar_tesoro_en'
    && !hechos.includes(momento.id)
    && (momento.cuando.casillas ?? []).some((c) => salaDe(estado.datos.geometria, c) === sala)
    && (momento.efectos ?? []).some((e) => e?.tipo === 'tesoro' && e.junto_a_carta !== true)
  ) ?? null;
}

function objetivosDano(ctx, efecto, disparador) {
  const heroes = (ctx.estado.figuras ?? []).filter((f) => f?.bando === 'heroe' && f.vivo !== false && f.pos && !(efecto.excepto ?? []).includes(f.ref ?? f.id));
  const actor = heroes.find((h) => h.id === disparador);
  if (efecto.a === 'todos') return heroes;
  if (efecto.a === 'heroe') return actor ? [actor] : [];
  if (efecto.a === 'sala') {
    const sala = actor?.pos ? salaDe(ctx.estado.datos.geometria, actor.pos) : null;
    return heroes.filter((h) => salaDe(ctx.estado.datos.geometria, h.pos) === sala);
  }
  if (efecto.a === 'mas_cercano') {
    const foco = (ctx.estado.figuras ?? []).find((f) => f?.pos_inicial === ctx._focoMomento && f.bando === 'monstruo' && f.vivo !== false && f.pos);
    const a = parseCasilla(foco?.pos);
    if (!a) return heroes.length ? [heroes[tirarDadoMovimiento(ctx.estado.rng).resultado % heroes.length]] : [];
    const lejos = (h) => { const b = parseCasilla(h.pos); return Math.abs(a.c - b.c) + Math.abs(a.r - b.r); };
    return [...heroes].sort((x, y) => lejos(x) - lejos(y)).slice(0, 1);
  }
  return actor ? [actor] : [];
}

const sucesoEnCurso = (ctx) => (ctx.estado.mision?.momentos ?? []).find((m) => m?.id === ctx._momentoEnCurso) ?? null;

/** ¿El suceso en curso es una Bóveda de hielo o un Río helado, los dos que nombra la carta de la Poción de Calidez? */
function esDeHielo(ctx) {
  const momento = (ctx.estado.mision?.momentos ?? []).find((m) => m?.id === ctx._momentoEnCurso);
  return /^(b[óo]vedas? de hielo|r[íi]os? helados?)/i.test(momento?.titulo ?? '');
}

function aplicarDano(ctx, efecto, disparador, dadosTodos) {
  const hechos = [];
  for (const figura of objetivosDano(ctx, efecto, disparador)) {
    const dados = efecto.puntos == null
      ? tirarDeSuceso(ctx, figura, 'combate', efecto.dados ?? 0, sucesoEnCurso(ctx))
      : [];
    dadosTodos.push(...dados);
    const dano = efecto.puntos == null ? dados.filter((d) => d === 'calavera').length : Math.max(0, efecto.puntos);
    const anulado = dano > 0 && (efecto.cifra ?? 'cuerpo') === 'cuerpo' ? danoAnulado(ctx.estado, figura, {}) : null;
    if (anulado) {
      ctx.emitir({ tipo: 'dano_anulado', figura: figura.id, cantidad: dano, motivo: anulado, fuente: 'momento' });
      hechos.push({ tipo: 'dano', figura: figura.id, cantidad: 0, cifra: 'cuerpo' });
      continue;
    }
    if (dano > 0) {
      const campo = efecto.cifra === 'mente' ? 'pm' : 'pc';
      const antes = figura[campo] ?? 0;
      figura[campo] = Math.max(0, antes - dano);
      if (campo === 'pc') ctx.emitir({ tipo: 'dano_infligido', figura: figura.id, cantidad: dano, origen: 'sistema', fuente: 'momento', pc_antes: antes, pc_despues: figura.pc });
      else ctx.emitir({ tipo: 'pm_cambiados', figura: figura.id, delta: -dano, pm_antes: antes, pm_despues: figura.pm, motivo: 'correccion' });
      if (campo === 'pc') {
        if (figura.pc <= 0) devolverEquipo(ctx, figura);
        tratarDanoRecibido(ctx, figura, { origen: 'momento', hielo: esDeHielo(ctx) });
      }
    }
    hechos.push({ tipo: 'dano', figura: figura.id, cantidad: dano, cifra: efecto.cifra ?? 'cuerpo' });
  }
  return hechos;
}

function aplicarTesoro(ctx, efecto, disparador) {
  const buscador = ctx.estado.figuras?.find((f) => f.id === disparador);
  if (!buscador) return [];
  const vivos = (ctx.estado.figuras ?? []).filter((f) => f?.bando === 'heroe' && f.vivo !== false && f.pos);
  const oro = Math.max(0, efecto.oro ?? 0);
  const concesiones = [];
  if (oro > 0) {
    const destinatarios = efecto.repartir === true && vivos.length ? vivos : [buscador];
    const base = efecto.repartir === true ? Math.floor(oro / destinatarios.length) : oro;
    const resto = efecto.repartir === true ? oro % destinatarios.length : 0;
    for (const figura of destinatarios) {
      const cantidad = base + (figura.id === buscador.id ? resto : 0);
      if (!cantidad) continue;
      figura.oro = (figura.oro ?? 0) + cantidad;
      anotarOroHallado(figura, cantidad);
      ctx.emitir({ tipo: 'tesoro_encontrado', actor: figura.id, hallazgo: 'oro', oro: cantidad, objeto: 'oro', especial: true });
      concesiones.push({ heroe: figura.id, oro: cantidad });
    }
  }
  const objetos = [];
  const objetosFijos = efecto.objetos ?? [];
  const elegidos = [...objetosFijos];
  for (let i = 0; i < (efecto.pociones_azar ?? 0) && (efecto.pociones ?? []).length; i++) {
    elegidos.push(efecto.pociones[Math.floor(sacarNumero(ctx.estado.rng) * efecto.pociones.length)]);
  }
  for (const [indice, ref] of elegidos.entries()) {
    if (indice < objetosFijos.length && efecto.si_falta === true && vivos.some((f) => llevaObjeto(f, ref))) continue;
    buscador.equipo = buscador.equipo ?? [];
    buscador.equipo.push({ ref });
    anotarObjetoHallado(buscador, ref);
    ctx.emitir({ tipo: 'tesoro_encontrado', actor: buscador.id, hallazgo: 'especial', especial: true, objeto: ref });
    objetos.push(ref);
  }
  if (!oro && objetos.length === 0) ctx.emitir({ tipo: 'tesoro_encontrado', actor: buscador.id, hallazgo: 'vacio', especial: true });
  return [{ tipo: 'tesoro', oro: concesiones, objetos }];
}

function apartarOcupante(ctx, ocupante, siOcupada, dados) {
  danarOcupante(ctx, ocupante, siOcupada);
  moverALibreCercana(ctx, ocupante, ocupante.pos);
}

function danarOcupante(ctx, ocupante, siOcupada) {
  const dano = Math.max(0, siOcupada?.dano ?? 0);
  if (dano > 0) {
    const anulado = danoAnulado(ctx.estado, ocupante, {});
    if (anulado) ctx.emitir({ tipo: 'dano_anulado', figura: ocupante.id, cantidad: dano, motivo: anulado, fuente: 'momento' });
    else {
      const antes = ocupante.pc ?? 0;
      const suyo = repartirVinculo(ctx, ocupante, dano);
      ocupante.pc = Math.max(0, antes - suyo);
      if (suyo > 0) ctx.emitir({ tipo: 'dano_infligido', figura: ocupante.id, cantidad: Math.min(suyo, antes), origen: 'sistema', fuente: 'momento', pc_antes: antes, pc_despues: ocupante.pc });
      if (ocupante.pc <= 0) devolverEquipo(ctx, ocupante);
      tratarDanoRecibido(ctx, ocupante, { origen: 'momento' });
    }
  }
}

// Lleva la figura a la casilla libre más cercana a «cerca» (prefiere las que no tienen trampa armada). Devuelve la casilla o null.
function moverALibreCercana(ctx, figura, cerca) {
  if (figura.vivo === false || !figura.pos || !cerca) return null;
  const desde = figura.pos;
  const armadas = new Set((ctx.estado.tablero?.trampas ?? []).filter((t) => t?.desactivada !== true && t?.activada !== true).map((t) => t.pos));
  const libres = casillasLibresCercanas(ctx.estado, cerca).filter((c) => c !== desde);
  const destino = libres.find((c) => !armadas.has(c)) ?? libres[0];
  if (!destino) return null;
  figura.pos = destino;
  ctx.emitir({ tipo: 'figura_reubicada', figura: figura.id, desde, hasta: destino, motivo: 'otro' });
  return destino;
}

// A1b (M10, como el libro): quien estaba en la casilla de llegada vuelve a tirar los dados del umbral (la tabla de azar en curso)
// y va adonde le toque; si sale la misma casilla, repite. Si su nueva casilla está ocupada, se queda en la libre más cercana.
function volverATirar(ctx, ocupante, azar, origen, dados) {
  if (ocupante.vivo === false || !ocupante.pos) return;
  for (let intento = 0; intento < 20; intento++) {
    const tirada = tirarDeSuceso(ctx, ocupante, 'movimiento', azar.dados_rojos ?? 1, sucesoEnCurso(ctx));
    dados.push(...tirada);
    const total = tirada.reduce((s, n) => s + n, 0);
    const tramo = (azar.tabla ?? []).find((t) => total >= t.de && total <= t.a);
    const destino = (tramo?.efectos ?? []).find((e) => e?.tipo === 'teletransporte')?.a;
    if (!destino || destino === origen) continue;
    const hasta = moverALibreCercana(ctx, ocupante, destino);
    if (hasta) ctx.emitir({ tipo: 'traslado_por_tirada', figura: ocupante.id, dados: tirada, total, hasta });
    // 18/12/2026: como quien salta, el que sale despedido mira desde donde cae (si no, la sala seguía a oscuras hasta su turno).
    if (hasta && (ocupante.bando === 'heroe' || ocupante.bando === 'aliado') && ctx.estado.datos?.geometria) mirarDesde(ctx, ocupante.id, hasta);
    return;
  }
  moverALibreCercana(ctx, ocupante, origen);
}

// A1b (M12, nota C): cae el bloque de la trampa de esa casilla sin que nadie la pise; la casilla queda cerrada para siempre.
function caerBloque(ctx, casilla) {
  const trampa = (ctx.estado.tablero?.trampas ?? []).find((t) => t?.pos === casilla && t.activada !== true
    && perfilTrampa(entradaCatalogo(ctx.estado, t.ref), t).bloquea);
  if (!trampa) return [];
  const entrada = entradaCatalogo(ctx.estado, trampa.ref);
  trampa.activada = true;
  trampa.descubierta = true;
  for (const f of ctx.estado.figuras ?? []) {
    if (f?.vivo !== false && f.pos === casilla) moverALibreCercana(ctx, f, casilla);
  }
  if (!Array.isArray(ctx.estado.tablero.casillas_bloqueadas)) ctx.estado.tablero.casillas_bloqueadas = [];
  const id = `cb_${trampa.id}`;
  if (!ctx.estado.tablero.casillas_bloqueadas.some((cb) => cb?.id === id)) {
    ctx.estado.tablero.casillas_bloqueadas.push({ id, pos: trampa.pos, w: entrada?.w ?? 1, h: entrada?.h ?? 1, revelada: true });
  }
  ctx.emitir({ tipo: 'bloque_caido', casilla, trampa: trampa.id });
  return [{ tipo: 'caer_bloque', casilla }];
}

// 20/12/2026 (M10, R9): con «a: 'escalera'» el héroe aparece en una casilla libre de la escalera; si están todas ocupadas, en la libre
// más cercana a ella. Nadie sale dañado ni apartado (no hay «si_ocupada»). Con «sigue_movimiento» conserva lo que le quedaba.
function llevarAEscalera(ctx, efecto, disparador) {
  const f = ctx.estado.figuras?.find((x) => x.id === disparador);
  const escalera = ctx.estado.tablero?.escalera ? casillasDePieza(ctx.estado.tablero.escalera) : [];
  if (!f || f.vivo === false || !f.pos || escalera.length === 0) return [];
  const desde = f.pos;
  const armadas = new Set((ctx.estado.tablero?.trampas ?? []).filter((t) => t?.desactivada !== true && t?.activada !== true).map((t) => t.pos));
  const libres = casillasLibresCercanas(ctx.estado, escalera).filter((c) => c !== desde);
  const destino = casillaLibreEnEscalera(ctx.estado, f) ?? libres.find((c) => !armadas.has(c)) ?? libres[0] ?? null;
  if (!destino) return [];
  f.pos = destino;
  if (ctx.estado.turno?.actor === f.id && efecto.sigue_movimiento !== true) { ctx.estado.turno.movimiento.estado = 'terminado'; ctx.estado.turno.movimiento.restante = 0; }
  for (const otro of ctx.estado.mision?.momentos ?? []) if (otro.cuando?.tipo === 'llegar') recordarDentro(ctx.estado, otro);
  ctx.emitir({ tipo: 'figura_reubicada', figura: f.id, desde, hasta: destino, motivo: 'otro' });
  if ((f.bando === 'heroe' || f.bando === 'aliado') && ctx.estado.datos?.geometria) mirarDesde(ctx, f.id, destino);
  return [{ tipo: 'teletransporte', figura: f.id, a: destino }];
}

function aplicarEfecto(ctx, efecto, disparador, dados, textosAzar = []) {
  if (!cumpleSi(ctx.estado, efecto.si, disparador)) return [];
  if (efecto.tipo === 'requisar_equipo') {
    const ids = [];
    for (const figura of ctx.estado.figuras ?? []) {
      if (figura?.bando === 'heroe' && figura.vivo !== false && requisarEquipo(ctx, figura, efecto)) ids.push(figura.id);
    }
    return ids.length ? [{ tipo: 'requisar_equipo', heroes: ids }] : [];
  }
  if (efecto.tipo === 'devolver_equipo') {
    const actor = ctx.estado.figuras?.find((f) => f.id === disparador);
    let candidatos = (ctx.estado.figuras ?? []).filter((f) => f?.bando === 'heroe' && f.vivo !== false);
    if (efecto.a === 'heroe') candidatos = actor ? [actor] : [];
    if (efecto.a === 'sala') {
      const sala = actor?.pos ? salaDeMision(ctx.estado.datos?.geometria, actor.pos) : null;
      candidatos = sala == null ? [] : candidatos.filter((f) => f.pos && salaDeMision(ctx.estado.datos?.geometria, f.pos) === sala);
    }
    const ids = candidatos.filter((f) => devolverEquipo(ctx, f)).map((f) => f.id);
    return ids.length ? [{ tipo: 'devolver_equipo', heroes: ids }] : [];
  }
  if (efecto.tipo === 'prohibir_busqueda') {
    const casillas = structuredClone(efecto.casillas ?? []);
    ctx.estado.mision.sin_busqueda = ctx.estado.mision.sin_busqueda ?? [];
    ctx.estado.mision.sin_busqueda.push({ casillas, que: structuredClone(efecto.que ?? ['tesoro']) });
    return [{ tipo: 'prohibir_busqueda', casillas }];
  }
  if (efecto.tipo === 'abrir_puertas') {
    const abiertas = [];
    for (const d of efecto.puertas ?? []) {
      const p = puertaPorDescriptor(ctx.estado, d);
      if (!p || p.estado === 'abierta') continue;
      const eraSecreta = p.estado === 'secreta';
      delete p.sello; delete p.prueba;
      abrirPuertaADistancia(ctx, 'sistema', p, { secreta: eraSecreta }); abiertas.push(p.id);
    }
    return abiertas.length ? [{ tipo: 'abrir_puertas', puertas: abiertas }] : [];
  }
  if (efecto.tipo === 'sellar') {
    const selladas = [];
    for (const d of efecto.puertas ?? []) {
      const p = puertaPorDescriptor(ctx.estado, d); if (!p) continue;
      // «oculta»: la puerta secreta no se puede hallar buscando mientras siga sellada (el trono de Melar solo se abre con la llave).
      p.sello = { hasta: efecto.hasta ?? null, motivo: efecto.motivo, ...(efecto.oculta === true ? { oculta: true } : {}) }; selladas.push(p.id);
    }
    return selladas.length ? [{ tipo: 'sellar', puertas: selladas, hasta: efecto.hasta ?? null, motivo: efecto.motivo }] : [];
  }
  if (efecto.tipo === 'cerrar_puerta') {
    // La puerta vuelve a cerrarse sola: así un portal que traslada («Castillo Misterioso») lo hace cada vez que alguien lo abre.
    const cerradas = [];
    for (const d of efecto.puertas ?? []) {
      const p = puertaPorDescriptor(ctx.estado, d);
      if (!p || p.estado !== 'abierta') continue;
      p.estado = 'cerrada'; cerradas.push(p.id);
    }
    return cerradas.length ? [{ tipo: 'cerrar_puerta', puertas: cerradas }] : [];
  }
  if (efecto.tipo === 'cumplir_objetivo') {
    // Objetivos que la app no puede medir (reunir pistas, dar con la puerta correcta, un ritual…): el suceso del libro los da por
    // cumplidos. Después rige la regla normal de victoria (todos los héroes vivos en la escalera o la salida).
    const objetivo = ctx.estado.mision?.objetivo;
    if (!objetivo || objetivo.cumplido === true) return [];
    objetivo.cumplido = true; objetivo.progreso = { hecho: 1, total: 1 };
    ctx.emitir({ tipo: 'objetivo_cumplido', objetivo: objetivo.tipo, rol: 'principal' });
    return [{ tipo: 'cumplir_objetivo' }];
  }
  if (efecto.tipo === 'prueba_de_puerta') {
    const puertas = [];
    for (const d of efecto.puertas ?? []) { const p = puertaPorDescriptor(ctx.estado, d); if (p) { p.prueba = structuredClone(efecto); puertas.push(p.id); } }
    return puertas.length ? [{ tipo: 'prueba_de_puerta', puertas }] : [];
  }
  if (efecto.tipo === 'quitar_mueble') {
    // La estatua que despierta (o la pieza que desaparece) se retira del tablero.
    const muebles = ctx.estado.tablero?.muebles ?? [];
    const i = muebles.findIndex((m) => m.pos === efecto.at);
    if (i < 0) return [];
    const [mueble] = muebles.splice(i, 1);
    return [{ tipo: 'quitar_mueble', mueble: mueble.ref, at: efecto.at }];
  }
  if (efecto.tipo === 'mover_mueble') {
    // 11/12/2026: la pieza se corre a otra casilla (el banco de «La Ciudad Hundida» que destapa un acceso). Si el hueco no está
    // libre (otra pieza o una figura encima), se retira para no dejar el paso tapado.
    const muebles = ctx.estado.tablero?.muebles ?? [];
    const mueble = muebles.find((m) => m.pos === efecto.at);
    if (!mueble || !efecto.a) return [];
    const destino = casillasDePieza({ ...mueble, pos: efecto.a });
    const otro = { ...ctx.estado, tablero: { ...ctx.estado.tablero, muebles: muebles.filter((m) => m !== mueble) } };
    const ocupadas = casillasOcupadas(otro);
    if (destino.length && destino.every((c) => !ocupadas.has(c))) {
      mueble.pos = efecto.a;
      return [{ tipo: 'mover_mueble', mueble: mueble.ref ?? mueble.id, at: efecto.at, a: efecto.a }];
    }
    muebles.splice(muebles.indexOf(mueble), 1);
    return [{ tipo: 'quitar_mueble', mueble: mueble.ref ?? mueble.id, at: efecto.at }];
  }
  if (efecto.tipo === 'dano' && efecto.trampa_cofre === true) {
    // A1: la aguja del cofre no salta si antes se buscaron trampas en esta sala (M02, M07).
    const actor = ctx.estado.figuras?.find((f) => f.id === disparador);
    const sala = actor?.pos ? salaDe(ctx.estado.datos?.geometria, actor.pos) : null;
    if (sala != null && (ctx.estado.mision?.trampas_buscadas_en ?? []).includes(sala)) {
      if (efecto.texto_evitada) textosAzar.push(efecto.texto_evitada);
      return [{ tipo: 'dano', figura: actor.id, cantidad: 0, evitada: true }];
    }
  }
  if (efecto.tipo === 'dano') return aplicarDano(ctx, efecto, disparador, dados);
  if (efecto.tipo === 'inmunidad') {
    // A1: jefes a los que solo hiere un arma (Señor de los Brujos) o a los que no dañan unos hechizos (Balur y el fuego).
    const f = (ctx.estado.figuras ?? []).find((x) => x?.pos_inicial === efecto.figura && x.vivo !== false);
    if (!f) return [];
    const inmunidad = {};
    if (Array.isArray(efecto.salvo_armas)) inmunidad.salvo_armas = [...efecto.salvo_armas];
    if (Array.isArray(efecto.hechizos_grupo)) inmunidad.hechizos_grupo = [...efecto.hechizos_grupo];
    f.inmunidad = inmunidad;
    return [{ tipo: 'inmunidad', figura: f.id }];
  }
  if (efecto.tipo === 'despertar') {
    // 24/12/2026 (M12, nota D): el monstruo que esperaba (`en_espera` en la misión) aparece en su casilla y desde ahora actúa.
    const f = (ctx.estado.figuras ?? []).find((x) => x?.pos_inicial === efecto.figura && x.en_espera === true && x.vivo !== false);
    if (!f) return [];
    delete f.en_espera;
    f.oculto = false;
    ctx.emitir({ tipo: 'elemento_colocado', clase: 'monstruo', id: f.id, ref: f.ref, pos: f.pos, w: f.w ?? 1, h: f.h ?? 1, motivo: 'aparicion' });
    return [{ tipo: 'despertar', figura: f.id }];
  }
  if (efecto.tipo === 'ajustar_figuras') {
    // A1 (M07): todos los monstruos de un tipo ganan (o pierden) dados, como los Guerreros del Terror de piedra.
    const ids = [];
    for (const f of ctx.estado.figuras ?? []) {
      if (!aplicarAjuste(f, efecto)) continue;
      ids.push(f.id);
    }
    if (efecto.futuros === true) {
      ctx.estado.mision.ajustes_monstruos = ctx.estado.mision.ajustes_monstruos ?? [];
      ctx.estado.mision.ajustes_monstruos.push({ ...(efecto.ref ? { ref: efecto.ref } : {}), ...(efecto.todos === true ? { todos: true } : {}),
        ...(typeof efecto.ataque === 'number' ? { ataque: efecto.ataque } : {}), ...(typeof efecto.defensa === 'number' ? { defensa: efecto.defensa } : {}) });
    }
    return ids.length ? [{ tipo: 'ajustar_figuras', figuras: ids }] : [];
  }
  if (efecto.tipo === 'pago_por_baja') {
    // A1 (M11): oro por cada monstruo abatido (lo cobra muerte.js al morir el monstruo).
    ctx.estado.mision.pago_por_baja = structuredClone(efecto.tarifas ?? {});
    return [{ tipo: 'pago_por_baja' }];
  }
  if (efecto.tipo === 'tesoro') {
    const errante = efecto.junto_a_carta === true
      ? (ctx.eventos ?? []).find((e) => e.tipo === 'monstruo_aparece' && e.motivo === 'errante') : null;
    if (errante) {
      ctx.estado.mision.tesoros_en_espera = ctx.estado.mision.tesoros_en_espera ?? [];
      const objetos = [...(efecto.objetos ?? [])];
      for (let i = 0; i < (efecto.pociones_azar ?? 0) && (efecto.pociones ?? []).length; i++) {
        objetos.push(efecto.pociones[Math.floor(sacarNumero(ctx.estado.rng) * efecto.pociones.length)]);
      }
      ctx.estado.mision.tesoros_en_espera.push({ monstruo: errante.monstruo, objetos, momento: ctx._momentoEnCurso });
      return [{ tipo: 'tesoro_en_espera', monstruo: errante.monstruo }];
    }
    return aplicarTesoro(ctx, efecto, disparador);
  }
  if (efecto.tipo === 'azar') {
    const tirada = tirarDeSuceso(ctx, ctx.estado.figuras?.find((f) => f.id === disparador), 'movimiento', efecto.dados_rojos ?? 1, sucesoEnCurso(ctx));
    dados.push(...tirada);
    const total = tirada.reduce((s, n) => s + n, 0);
    const tramo = (efecto.tabla ?? []).find((t) => total >= t.de && total <= t.a);
    if (!tramo) return [{ tipo: 'azar', total, efectos: [] }];
    if (tramo.texto) textosAzar.push(tramo.texto);
    const aplicados = [];
    const azarAntes = ctx._azarEnCurso;
    ctx._azarEnCurso = efecto; // A1b: la tabla en curso, por si alguien tiene que volver a tirar (M10)
    for (const anidado of tramo.efectos ?? []) {
      if (anidado?.tipo !== 'azar') aplicados.push(...aplicarEfecto(ctx, anidado, disparador, dados, textosAzar));
    }
    ctx._azarEnCurso = azarAntes;
    return [{ tipo: 'azar', total, texto: tramo.texto ?? '', efectos: aplicados }];
  }
  if (efecto.tipo === 'teletransporte' && efecto.a === 'escalera') return llevarAEscalera(ctx, efecto, disparador);
  if (efecto.tipo === 'teletransporte') {
    const f = ctx.estado.figuras?.find((x) => x.id === disparador);
    // A1 (M10): con «si_ocupada», quien estaba en la casilla de llegada pierde cuerpo y se aparta a la libre más cercana.
    const ocupante = f && efecto.si_ocupada
      ? (ctx.estado.figuras ?? []).find((x) => x !== f && x?.vivo !== false && x.pos === efecto.a)
      : null;
    if (ocupante && efecto.si_ocupada.volver_a_tirar === true && ctx._azarEnCurso) {
      danarOcupante(ctx, ocupante, efecto.si_ocupada);
      volverATirar(ctx, ocupante, ctx._azarEnCurso, efecto.a, dados);
    } else if (ocupante) apartarOcupante(ctx, ocupante, efecto.si_ocupada, dados);
    // C1: quien llega y encuentra el sitio ocupado no debe aparecer encima de una trampa sin activarla.
    const libres = f ? casillasLibresCercanas(ctx.estado, efecto.a) : [];
    const armadas = new Set((ctx.estado.tablero?.trampas ?? []).filter((t) => t?.desactivada !== true && t?.activada !== true).map((t) => t.pos));
    const destino = libres.find((c) => !armadas.has(c)) ?? libres[0] ?? null;
    if (!f || !destino) return [];
    const desde = f.pos; f.pos = destino;
    // C1: solo se corta el movimiento si el turno sigue siendo de quien viaja. Si una trampa de la casilla (trampillas) ya le ha
    // pasado el turno al siguiente héroe, no hay que dejarle a ese el movimiento terminado (se quedaba sin poder tirar).
    // 18/12/2026 (M10, regla de la casa): con «sigue_movimiento» el que salta conserva lo que le quedaba por mover.
    if (ctx.estado.turno.actor === f.id && efecto.sigue_movimiento !== true) { ctx.estado.turno.movimiento.estado = 'terminado'; ctx.estado.turno.movimiento.restante = 0; }
    for (const otro of ctx.estado.mision?.momentos ?? []) if (otro.cuando?.tipo === 'llegar') recordarDentro(ctx.estado, otro);
    ctx.emitir({ tipo: 'figura_reubicada', figura: f.id, desde, hasta: destino, motivo: 'otro' });
    // 18/12/2026 (M10, Brynn atascado): quien llega mira desde la casilla de llegada, como al entrar andando. Si no, la sala
    // se quedaba sin descubrir (monstruos y puertas ocultos) y la pantalla no dejaba pulsar ninguna casilla para moverse.
    if ((f.bando === 'heroe' || f.bando === 'aliado') && ctx.estado.datos?.geometria) mirarDesde(ctx, f.id, destino);
    return [{ tipo: 'teletransporte', figura: f.id, a: destino }];
  }
  if (efecto.tipo === 'caer_bloque') return caerBloque(ctx, efecto.casilla);
  if (efecto.tipo === 'ofrecer_botin') return disparador ? [ofrecerBotin(ctx, ctx._momentoEnCurso, efecto.botin, disparador)] : [];
  if (efecto.tipo === 'refuerzos') {
    const entrada = ctx.catalogo(efecto.kind); const stats = entrada?.stats ?? {};
    const cantidad = efecto.cantidad === '1d6' ? tirarDadoMovimiento(ctx.estado.rng).resultado : efecto.cantidad;
    if (efecto.cantidad === '1d6') dados.push(cantidad);
    const vivos = (ctx.estado.figuras ?? []).filter((f) => f.ref === efecto.kind && f.refuerzo && f.vivo !== false).length;
    const n = Math.max(0, Math.min(cantidad ?? 0, (efecto.tope ?? 8) - vivos));
    const libres = casillasLibresCercanas(ctx.estado, efecto.en); const ids = [];
    for (let i = 0; i < n && i < libres.length; i++) {
      let k = 1; while (ctx.estado.figuras.some((f) => f.id === `ref_${efecto.kind}_${k}`)) k++;
      const f = { id: `ref_${efecto.kind}_${k}`, bando: 'monstruo', ref: efecto.kind, pos: libres[i], pos_inicial: libres[i], vivo: true, oculto: false, refuerzo: true,
        pc: stats.cuerpo, pm: stats.mente, ataque_dados: stats.ataque, defensa_dados: stats.defensa, movimiento: stats.movimiento };
      ajustarRecienLlegado(ctx.estado, f);
      ctx.estado.figuras.push(f); ids.push(f.id); ctx.emitir({ tipo: 'monstruo_aparece', monstruo: f.id, ref: f.ref, pos: f.pos, motivo: 'refuerzo' });
      ctx.estado.mision.inmediatas = ctx.estado.mision.inmediatas ?? [];
      if (efecto.atacan === true) ctx.estado.mision.inmediatas.push({ tipo: 'atacar', figura: f.id, heroe: disparador });
      if (efecto.actuan === true) ctx.estado.mision.inmediatas.push({ tipo: 'activar', figura: f.id, heroe: disparador });
    }
    return ids.length ? [{ tipo: 'refuerzos', figuras: ids }] : [];
  }
  if (efecto.tipo === 'retirar_figura') {
    const f = (ctx.estado.figuras ?? []).find((x) => x?.bando === 'monstruo' && x.vivo !== false && x.pos_inicial === efecto.figura);
    if (!f) return [];
    f.pc = 0; tratarDanoRecibido(ctx, f, { origen: 'momento' });
    return [{ tipo: 'retirar_figura', figura: f.id }];
  }
  if (efecto.tipo === 'hechizo') {
    ctx.estado.mision.inmediatas = ctx.estado.mision.inmediatas ?? [];
    ctx.estado.mision.inmediatas.push({ tipo: 'hechizo', hechizos: structuredClone(efecto.hechizos ?? []), desde: efecto.desde, nombre: efecto.nombre, heroe: disparador });
    return [{ tipo: 'hechizo', heroe: disparador }];
  }
  if (efecto.tipo === 'puzle') {
    ctx.estado.mision.inmediatas = ctx.estado.mision.inmediatas ?? [];
    if (!ctx.estado.mision.inmediatas.some((x) => x.tipo === 'puzle' && x.id === efecto.id)) {
      ctx.estado.mision.inmediatas.push({ tipo: 'puzle', id: efecto.id, piezas: structuredClone(efecto.piezas ?? []), orden: structuredClone(efecto.orden ?? []), pregunta: efecto.pregunta, heroe: disparador });
    }
    return [{ tipo: 'puzle', id: efecto.id }];
  }
  if (efecto.tipo === 'portal_monstruos') {
    ctx.estado.mision.portales = ctx.estado.mision.portales ?? [];
    const portal = { refs: structuredClone(efecto.refs ?? []), entre: structuredClone(efecto.entre ?? []) };
    if (!ctx.estado.mision.portales.some((p) => JSON.stringify(p) === JSON.stringify(portal))) ctx.estado.mision.portales.push(portal);
    return [{ tipo: 'portal_monstruos' }];
  }
  if (efecto.tipo === 'poner_trampa') {
    ctx.estado.tablero.trampas = ctx.estado.tablero.trampas ?? [];
    for (const pos of efecto.casillas ?? []) if (!ctx.estado.tablero.trampas.some((t) => t.pos === pos)) {
      ctx.estado.tablero.trampas.push({ id: `tr_m_${pos}`, ref: efecto.ref, pos, descubierta: true, activada: true, desactivada: false });
    }
    return [{ tipo: 'poner_trampa' }];
  }
  if (efecto.tipo === 'avance') {
    if (!Array.isArray(ctx.estado.mision.avances)) ctx.estado.mision.avances = [];
    const id = `avance_${ctx.estado.mision.avances.length + 1}`;
    ctx.estado.mision.avances.push({ id, camino: structuredClone(efecto.camino ?? []), indice: 0, dados_rojos: efecto.dados_rojos ?? 2, dados: efecto.dados ?? 5, golpeados: [], titulo: sucesoEnCurso(ctx)?.titulo ?? null, ...(efecto.tapona === true ? { tapona: true } : {}) });
    return [{ tipo: 'avance', id }];
  }
  return [];
}

/** Quita el sello de las puertas cuyo guardián ya ha caído. */
export function liberarSellos(ctx) {
  const muertos = new Set((ctx.eventos ?? []).filter((e) => e.tipo === 'figura_muerta').map((e) => ctx.estado.figuras.find((f) => f.id === e.figura)?.pos_inicial));
  // 27/12/2026: también el guardián que ya consta como vencido sin ese suceso (corregido a mano): que nadie quede sin salida.
  for (const f of ctx.estado.figuras ?? []) if (f?.bando === 'monstruo' && f.vivo === false && f.pos_inicial) muertos.add(f.pos_inicial);
  for (const p of ctx.estado.tablero?.puertas ?? []) {
    if (p.sello?.hasta?.startsWith('derrotar:') && muertos.has(p.sello.hasta.slice(9))) {
      delete p.sello;
      // 16/12/2026 (R3): una secreta ya hallada que estaba sellada se abre sola al quitarse el sello.
      if (p.estado === 'secreta' && p.descubierta === true) abrirSecretaHallada(ctx, 'sistema', p);
    }
  }
}

/** ¿Desde `casilla` se puede llegar a la salida de la misión? Las puertas normales se pueden abrir; las secretas sin hallar, no. */
function llegaALaSalida(estado, casilla, tapada) {
  const { escalera, salida } = estado.tablero ?? {};
  const metas = new Set([...(escalera ? casillasDePieza(escalera) : []), ...(salida?.pos ? [salida.pos] : [])]);
  if (!metas.size) return true;
  const puertas = (estado.tablero.puertas ?? []).map((p) => (p.estado === 'cerrada' ? { ...p, estado: 'abierta' } : p));
  const abierto = { ...estado, tablero: { ...estado.tablero, puertas } };
  const vistas = new Set([casilla]); const cola = [casilla];
  while (cola.length) {
    const actual = cola.shift();
    if (metas.has(actual)) return true;
    for (const d of ORDEN_DIRECCIONES) {
      const sig = vecina(actual, d);
      if (!sig || sig === tapada || vistas.has(sig) || !puedePasar(abierto, actual, sig, { figuras: false }).permitido) continue;
      vistas.add(sig); cola.push(sig);
    }
  }
  return false;
}

/**
 * 27/12/2026 (Kellar 3): la bola se estrella al final de su camino y tapa esa casilla para el resto de la misión (libro, nota A). Quien esté
 * en ella pasa a la libre más cercana desde la que se llegue a la salida, mejor si no es del pasillo por el que vino la bola. A qué
 * casilla se aparta es una regla de la casa: el libro no lo dice.
 */
function taponarConLaBola(ctx, avance) {
  const { estado } = ctx;
  const final = avance.camino.at(-1);
  const pasillo = new Set(avance.camino);
  const armadas = new Set((estado.tablero.trampas ?? []).filter((t) => t?.desactivada !== true && t?.activada !== true).map((t) => t.pos));
  const apartados = [];
  for (const f of estado.figuras ?? []) {
    if (f?.vivo === false || f?.pos !== final) continue;
    const libres = casillasLibresCercanas(estado, final).filter((c) => c !== final && llegaALaSalida(estado, c, final));
    const pasos = (c) => { const a = parseCasilla(c); const b = parseCasilla(final); return Math.abs(a.c - b.c) + Math.abs(a.r - b.r); };
    // casillasLibresCercanas ya viene por cercanía: a igual distancia, primero la que no es del pasillo
    const orden = [...libres].sort((a, b) => pasos(a) - pasos(b) || Number(pasillo.has(a)) - Number(pasillo.has(b)));
    const destino = orden.find((c) => !armadas.has(c)) ?? orden[0];
    if (!destino) continue;
    f.pos = destino;
    apartados.push({ figura: f.id, desde: final, hasta: destino, mira: f.bando === 'heroe' || f.bando === 'aliado' });
  }
  estado.tablero.casillas_bloqueadas = estado.tablero.casillas_bloqueadas ?? [];
  estado.tablero.casillas_bloqueadas.push({ id: `cb_${avance.id}`, pos: final, w: 1, h: 1, revelada: true });
  return apartados;
}

/**
 * ¿Empieza ahora el turno de Zargon? Lo que pasa «en cada turno de Zargon» salta una sola vez, al acabar el último héroe. Cuando sus
 * monstruos se ponen en marcha (`ejecutar_zargon`) se vuelve a anunciar el mismo turno, y eso no cuenta (28/12/2026: la bola de Kellar 3
 * rodaba tres veces seguidas y el ataque mental de Kellar 9 salía dos).
 */
function empiezaZargon(ctx, eventos = ctx.eventos) {
  return ctx.accion?.tipo !== 'ejecutar_zargon' && (eventos ?? []).some((e) => e.tipo === 'turno_zargon_iniciado');
}

function avanzarPeligros(ctx) {
  if (!empiezaZargon(ctx)) return;
  for (const avance of ctx.estado.mision?.avances ?? []) {
    if (avance.terminado) continue;
    const tirada = Array.from({ length: avance.dados_rojos }, () => tirarDadoMovimiento(ctx.estado.rng).resultado);
    const desde = avance.indice;
    avance.indice = Math.min(avance.camino.length - 1, avance.indice + tirada.reduce((a, b) => a + b, 0));
    const alcanzadas = new Set(avance.camino.slice(desde, avance.indice + 1));
    const golpeados = []; let apartados = [];
    for (const h of ctx.estado.figuras ?? []) {
      if (h?.bando !== 'heroe' || h.vivo === false || !alcanzadas.has(h.pos) || avance.golpeados.includes(h.id)) continue;
      const dados = tirarDeSuceso(ctx, h, 'combate', avance.dados, { titulo: avance.titulo ?? 'La gran bola de piedra', texto: `La gran bola os alcanza: {heroe:${h.id}} está en su camino.` });
      const dano = dados.filter((d) => d === 'calavera').length; const antes = h.pc ?? 0;
      const suyo = repartirVinculo(ctx, h, dano);
      h.pc = Math.max(0, antes - suyo); avance.golpeados.push(h.id); golpeados.push({ heroe: h.id, dados, dano, casilla: h.pos, pc_antes: antes, pc_despues: h.pc });
      if (suyo) { ctx.emitir({ tipo: 'dano_infligido', figura: h.id, cantidad: suyo, origen: 'sistema', fuente: 'avance', pc_antes: antes, pc_despues: h.pc }); tratarDanoRecibido(ctx, h, { origen: 'momento' }); }
    }
    if (avance.indice >= avance.camino.length - 1) { avance.terminado = true; if (avance.tapona) apartados = taponarConLaBola(ctx, avance); }
    ctx.emitir({ tipo: 'avance', id: avance.id, dados: tirada, desde, hasta: avance.indice, casilla: avance.camino[avance.indice], golpeados, terminado: avance.terminado === true });
    for (const { figura, desde: de, hasta, mira } of apartados) {
      ctx.emitir({ tipo: 'figura_reubicada', figura, desde: de, hasta, motivo: 'otro' });
      if (mira && ctx.estado.datos?.geometria) mirarDesde(ctx, figura, hasta);
    }
  }
}

// 11/12/2026 (regla de la casa): una puerta abierta (por la historia, como el trono de Melar, o porque la abren los héroes)
// nunca queda tapada por un mueble de una casilla: el mueble se corre a una casilla libre contigua de la misma sala y, si no
// cabe en ninguna, se retira. Los muebles grandes (mesas, librerías...) no se tocan: si tapan una puerta es un error del mapa.
function huecoParaMueble(estado, lado) {
  const geom = estado.datos?.geometria;
  const ocupadas = casillasOcupadas(estado);
  const junto = new Set();
  for (const p of estado.tablero?.puertas ?? []) { const { a, b } = bordePuerta(p); if (a) junto.add(a); if (b) junto.add(b); }
  const prohibidas = new Set([
    ...(estado.tablero?.trampas ?? []).filter((t) => t.desactivada !== true).map((t) => t.pos),
    ...(estado.tablero?.escalera ? casillasDePieza(estado.tablero.escalera) : []),
  ]);
  const sala = geom ? salaDe(geom, lado) : null;
  for (const dir of ORDEN_DIRECCIONES) {
    const c = vecina(lado, dir);
    if (!c || ocupadas.has(c) || junto.has(c) || prohibidas.has(c)) continue;
    if (geom && (salaDe(geom, c) !== sala || hayParedEntre(geom, lado, c))) continue;
    return c;
  }
  return null;
}

function despejarPuertas(ctx) {
  const muebles = ctx.estado.tablero?.muebles ?? [];
  if (!muebles.length) return;
  for (const p of ctx.estado.tablero?.puertas ?? []) {
    if (p.estado !== 'abierta') continue;
    const { a, b } = bordePuerta(p);
    for (const lado of [a, b]) {
      const mueble = lado && muebles.find((m) => m.pos === lado && (m.w ?? 1) === 1 && (m.h ?? 1) === 1);
      if (!mueble) continue;
      const destino = huecoParaMueble(ctx.estado, lado);
      if (destino) {
        mueble.pos = destino;
        ctx.emitir({ tipo: 'mueble_apartado', mueble: mueble.ref ?? mueble.id, desde: lado, hasta: destino, puerta: p.id });
      } else {
        muebles.splice(muebles.indexOf(mueble), 1);
        ctx.emitir({ tipo: 'mueble_retirado', mueble: mueble.ref ?? mueble.id, at: lado, puerta: p.id });
      }
    }
  }
}

function entregarTesorosEnEspera(ctx) {
  const esperas = ctx.estado.mision?.tesoros_en_espera;
  if (!Array.isArray(esperas) || !esperas.length) return;
  const muertos = new Set((ctx.eventos ?? []).filter((e) => e.tipo === 'figura_muerta').map((e) => e.figura));
  for (let i = esperas.length - 1; i >= 0; i--) {
    const espera = esperas[i];
    if (!muertos.has(espera.monstruo)) continue;
    const vivos = (ctx.estado.figuras ?? []).filter((f) => f?.bando === 'heroe' && f.vivo !== false && f.pos);
    const candidatos = [ctx._matadores?.[espera.monstruo], ctx.accion?.actor, ctx.estado.turno?.actor, ...(ctx.estado.turno?.orden ?? [])];
    const heroe = candidatos.find((id) => vivos.some((f) => f.id === id));
    if (heroe) aplicarTesoro(ctx, { tipo: 'tesoro', objetos: espera.objetos }, heroe);
    esperas.splice(i, 1);
  }
}

/** Sucesos del final cuando la misión acaba después de evaluar los demás (o en un rescate): no repite los ya ocurridos. */
export function evaluarMomentosDeFin(ctx) {
  evaluarLista(ctx, (ctx.estado.mision?.momentos ?? []).filter((m) => m?.cuando?.tipo === 'fin_mision'));
}

export function evaluarMomentos(ctx) {
  liberarSellos(ctx);
  avanzarPeligros(ctx);
  entregarTesorosEnEspera(ctx);
  const lista = ctx.estado.mision?.momentos ?? [];
  if (!lista.length) { despejarPuertas(ctx); return; }
  apuntarPasaron(ctx);
  evaluarLista(ctx, lista);
  apuntarPasaron(ctx);
  // Quien sale de una casilla vuelve a poder «llegar» a ella.
  for (const momento of lista) if (momento.cuando?.tipo === 'llegar') recordarDentro(ctx.estado, momento);
  despejarPuertas(ctx);
}

function evaluarLista(ctx, lista) {
  if (!lista.length) return;
  if (!Array.isArray(ctx.estado.mision.momentos_hechos)) ctx.estado.mision.momentos_hechos = [];
  if (!ctx._momentosEnEstaAccion) ctx._momentosEnEstaAccion = new Set();
  for (let pasada = 0; pasada < 20; pasada++) {
    let ocurrio = false;
    for (const momento of lista) {
      if (ctx._momentosEnEstaAccion.has(momento.id)) continue;
      const porHeroe = momento.cuando?.tipo === 'llegar' && momento.cuando.cada_heroe === true;
      const repetible = momento.repite === true && ['turno_zargon', 'fin_turno_en', 'llegar', 'puerta', 'ofrecer_botin', 'puzle'].includes(momento.cuando?.tipo);
      if (!porHeroe && !repetible && ctx.estado.mision.momentos_hechos.includes(momento.id)) continue;
      if (!seCumple(ctx, momento, ctx.eventos)) continue;
      const disparador = disparadorDe(ctx, momento);
      if (porHeroe && (ctx.estado.mision.momentos_heroes?.[momento.id] ?? []).includes(disparador)) continue;
      ctx._focoMomento = momento.cuando?.si_vivo ?? null;
      ctx._momentoEnCurso = momento.id;
      if (momento.cuando?.tipo === 'llegar') recordarDentro(ctx.estado, momento);
      const eventosEfecto = []; const emitirReal = ctx.emitir;
      ctx.emitir = (e) => eventosEfecto.push(e);
      const dados = []; const efectos = []; const textosAzar = [];
      for (const efecto of momento.efectos ?? []) efectos.push(...aplicarEfecto(ctx, efecto, disparador, dados, textosAzar));
      ctx.emitir = emitirReal;
      ctx._momentosEnEstaAccion.add(momento.id);
      if (momento.solo_si_efecto === true && efectos.length === 0) continue;
      if (porHeroe) {
        const mapa = ctx.estado.mision.momentos_heroes ?? {};
        ctx.estado.mision.momentos_heroes = { ...mapa, [momento.id]: [...(mapa[momento.id] ?? []), disparador] };
      } else if (!ctx.estado.mision.momentos_hechos.includes(momento.id)) ctx.estado.mision.momentos_hechos.push(momento.id);
      const texto = [momento.texto ?? '', ...textosAzar].filter(Boolean).join('\n\n');
      emitirReal({ tipo: 'momento', id: momento.id, titulo: momento.titulo ?? null, texto, mesa: momento.mesa ?? null, ...(momento.solo_mesa === true ? { solo_mesa: true } : {}),
        ...(momento.mesa && momento.mesa_hace ? { mesa_hace: momento.mesa_hace } : {}), imagen: momento.imagen ?? null,
        ...(momento.imagen_final ? { imagen_final: momento.imagen_final } : {}), efectos, dados });
      for (const e of eventosEfecto) emitirReal(e);
      ocurrio = true;
    }
    if (!ocurrio) break;
  }
}
