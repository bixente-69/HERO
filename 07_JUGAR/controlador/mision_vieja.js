/**
 * 07_JUGAR/controlador/mision_vieja.js — 13/12/2026 (Melar, ronda 33).
 * Una partida guarda su propia copia de la misión al empezar. Las empezadas antes de que la misión tuviera sus sucesos
 * (`plan.momentos`: la Llave del trono, el Talismán, la gárgola…) no los traen, y todas las empezadas antes de esta fecha
 * tienen el mazo de tesoro vacío («Buscar tesoro» siempre «nada»). Al continuar se completan desde el paquete actual
 * de la misión. Módulo puro: solo toca el estado que se le pasa.
 */

import { estaRevelada } from '../../03_MOTOR/geometria/niebla.js';
import { casillasDePieza } from '../../03_MOTOR/nucleo/coordenadas.js';
import { puertaDeSalida } from '../../03_MOTOR/nucleo/escalera.js';
import { calcularHallazgos } from '../../03_MOTOR/nucleo/hallazgos.js';
import { cartasDeTesoro, erranteDePaquete } from '../../03_MOTOR/nueva_partida.js';
import { claseNoPuedeUsar, fotoEquipo, heroeMasCercanoQuePuede } from '../../03_MOTOR/nucleo/reparto.js';

function casillasDeMuebles(estado) {
  return new Set((estado?.tablero?.muebles ?? []).map((m) => m?.pos).filter(Boolean));
}

function refsDeFiguras(estado) {
  return new Set((estado?.figuras ?? []).map((f) => f?.ref).filter(Boolean));
}

/**
 * Un suceso ya no tiene sentido en una partida en marcha si es de inicio (la partida ya empezó) o si despierta una
 * estatua que en la versión vieja de la misión ya era un monstruo (no hay mueble que quitar y ese monstruo ya existe).
 */
function sucesoYaPasado(momento, estado) {
  if (momento?.cuando?.tipo === 'inicio') return true;
  const efectos = Array.isArray(momento?.efectos) ? momento.efectos : [];
  const muebles = casillasDeMuebles(estado);
  const figuras = refsDeFiguras(estado);
  const quitaMuebleQueNoEsta = efectos.some((e) => e?.tipo === 'quitar_mueble' && e.at && !muebles.has(e.at));
  const traeMonstruoQueYaEsta = efectos.some((e) => e?.tipo === 'refuerzos' && e.kind && figuras.has(e.kind));
  return quitaMuebleQueNoEsta && traeMonstruoQueYaEsta;
}

function esDeBotin(momento) {
  return ['ofrecer_botin', 'fin_mision'].includes(momento?.cuando?.tipo);
}

/** Sucesos del oro tal como eran en la 0.35.0: la carga solo quitaba el ataque y el humo salía también al perder. */
function esReglaVieja(momento) {
  if (momento.cuando.tipo === 'fin_mision') return Boolean(momento.cuando.con_botin) && !momento.cuando.resultado;
  return (momento.efectos ?? []).some((e) => e?.tipo === 'ofrecer_botin' && e.botin?.sin_ataque === true);
}

/** Quien ya llevaba la carga al guardar la partida la sigue llevando, con las restricciones de ahora. */
function ponerAlDiaPortador(estado, momento) {
  const botin = (momento.efectos ?? []).find((e) => e?.tipo === 'ofrecer_botin')?.botin;
  for (const f of estado.figuras ?? []) {
    if (!botin || f?.botin?.id !== botin.id) continue;
    f.botin = { id: botin.id, nombre: botin.nombre };
    for (const k of ['marca', 'sin_accion', 'defensa_dados']) if (botin[k] !== undefined) f.botin[k] = botin[k];
  }
}

const objetosQueDa = (m) => (m?.efectos ?? []).filter((e) => e?.tipo === 'tesoro').flatMap((e) => e.objetos ?? []);

/** Héroe que dio el golpe final al monstruo que empezó en `casilla`, según el registro de la partida; null si no se sabe. */
function quienDerroto(estado, registro, casilla) {
  const figuras = estado.figuras ?? [];
  const victima = figuras.find((f) => f?.pos_inicial === casilla)?.id;
  const heroe = (id) => (figuras.some((f) => f?.id === id && f.bando === 'heroe') ? id : null);
  for (const r of [...(registro ?? [])].reverse()) {
    const eventos = r?.eventos ?? [];
    const i = eventos.findIndex((e) => e?.tipo === 'figura_muerta' && e.figura === victima);
    if (!victima || i < 0) continue;
    // La paga por la baja sale justo detrás de la muerte y dice a quién se le pagó.
    const paga = eventos.slice(i + 1, i + 3).find((e) => e?.tipo === 'tesoro_encontrado' && e.hallazgo === 'oro');
    const golpe = eventos.slice(0, i).reverse().find((e) => e?.tipo === 'dano_infligido' && e.figura === victima);
    const porRef = figuras.filter((f) => f?.bando === 'heroe' && golpe?.fuente && f.ref === golpe.fuente);
    return heroe(paga?.actor) ?? (porRef.length === 1 ? porRef[0].id : null) ?? heroe(r.accion?.actor);
  }
  return null;
}

/** Dónde estaba cada figura cuando cayó `victima`, según el registro: { id: casilla } (null = no estaba en el tablero). */
function posicionesAlCaer(registro, victima) {
  const pos = {};
  let caida = false;
  for (const r of registro ?? []) {
    for (const e of r?.eventos ?? []) {
      if (e?.tipo === 'figura_muerta' && e.figura === victima) caida = true;
      if (caida) {
        // De quien no se sabía nada, lo primero que hace después dice dónde estaba: `desde`, o fuera si es entonces cuando entra.
        const id = e?.actor ?? e?.figura ?? e?.heroe;
        if (e?.tipo === 'heroe_entra') pos[id] ??= null;
        else if (['movimiento_realizado', 'figura_reubicada'].includes(e?.tipo) && pos[id] === undefined) pos[id] = e.desde;
        continue;
      }
      if (e?.tipo === 'heroes_colocados') for (const p of e.posiciones ?? []) pos[p.figura] = p.pos;
      else if (e?.tipo === 'heroe_entra') pos[e.heroe] = e.pos;
      else if (e?.tipo === 'heroe_sale') pos[e.heroe] = null;
      else if (e?.tipo === 'movimiento_realizado') pos[e.actor] = e.hasta;
      else if (e?.tipo === 'salto_resuelto' && e.exito) pos[e.actor] = e.destino;
      else if (e?.tipo === 'movimiento_detenido' && e.en) pos[e.actor] = e.en;
      else if (['figura_reubicada', 'figura_empujada'].includes(e?.tipo)) pos[e.figura] = e.hasta;
    }
  }
  return caida ? pos : {};
}

/**
 * Entrega `refs` a quien le tocaba. Si no puede usarlos (o ya cayó), al héroe vivo más cercano que pueda, con la misma cuenta que R7 y
 * con cada uno donde estaba al caer el jefe (al acabar la misión están todos en la escalera o fuera). Si nadie más puede, se lo queda él.
 */
function entregarTarde(estado, registro, id, casilla, refs) {
  const figuras = estado.figuras ?? [];
  const entonces = posicionesAlCaer(registro, figuras.find((f) => f?.pos_inicial === casilla)?.id);
  const escena = { ...estado, figuras: figuras.map((f) => (f?.bando === 'heroe' && entonces[f.id] !== undefined ? { ...f, pos: entonces[f.id] } : f)) };
  const orden = [id, ...(estado.turno?.orden ?? []), ...figuras.map((f) => f?.id)];
  const vivos = orden.map((x) => figuras.find((f) => f?.id === x)).filter((f) => f?.bando === 'heroe' && f.vivo !== false);
  const puede = (f, ref) => f && !claseNoPuedeUsar(estado, f, ref);
  for (const ref of refs) {
    const suyo = vivos.find((f) => f.id === id);
    const cercano = puede(suyo, ref) ? null : heroeMasCercanoQuePuede(escena, escena.figuras.find((f) => f?.id === id), ref);
    // Sin nadie en el tablero (todos fuera y sin registro de dónde estaban), el primero del orden de turno que pueda.
    const f = puede(suyo, ref) ? suyo : (figuras.find((x) => cercano && x?.id === cercano.id) ?? vivos.find((x) => puede(x, ref)) ?? vivos[0]);
    if (!f) continue;
    f.equipo = [...(f.equipo ?? []), { ref, equipado: false }];
    f.hallazgos ??= { oro: 0, objetos: [] };
    f.hallazgos.objetos = [...(f.hallazgos.objetos ?? []), ref];
  }
  if (estado.fin) Object.assign(estado.fin, calcularHallazgos(estado));
}

function cartasDeLaMision(paquete, estado) {
  const catalogo = estado?.datos?.catalogo ?? {};
  const existe = (id) => Object.values(catalogo).some((col) => col && typeof col === 'object' && col[id]);
  return cartasDeTesoro(paquete).filter(existe);
}

/**
 * 24/12/2026 (0.38.4): los mazos empezados con una sola copia de cada carta reciben las que faltan; lo ya robado no vuelve. La carta de
 * Monstruo Errante vuelve siempre al mazo: si hay más de una, el mazo ya se completó y no se toca.
 */
function completarCartas(mazo, cartas) {
  const errante = 'tesoro_monstruo_errante';
  const cuantas = (lista) => (lista ?? []).filter((id) => id === errante).length;
  const tiene = cuantas(mazo.robo) + cuantas(mazo.descarte);
  if (cuantas(cartas) <= 1 || tiene > 1) return false;
  const extra = cartas.filter((id, i) => cartas.indexOf(id) !== i); // todas menos la primera de cada una
  // La que ya había salido se quedaba en el descarte: vuelve al mazo, como ahora.
  const salidas = (mazo.descarte ?? []).filter((id) => id === errante);
  if (salidas.length > 0) mazo.descarte = mazo.descarte.filter((id) => id !== errante);
  mazo.robo = [...(mazo.robo ?? []), ...salidas, ...extra];
  mazo.barajado = false; // se baraja al robar la siguiente
  return true;
}

function seRoboAlgunaCarta(registro) {
  return (registro ?? []).some((r) => (r?.eventos ?? []).some((e) => e?.tipo === 'carta_robada' && (e.mazo ?? 'tesoro') === 'tesoro'));
}

/**
 * 24/12/2026 (0.38.2, M12): la partida copia la ficha de cada monstruo al empezar, y las empezadas con la misión o el motor de antes
 * traen al Señor de los Brujos de la M14 (10 casillas, 5 dados y Tempestad). A los monstruos con cifras propias en la misión
 * (`quest.monsters[].stats`) se les ponen esas cifras y solo los hechizos que les da. Lo ya jugado (Cuerpo, casilla, hechizos usados) no cambia.
 */
function ponerFichasDeLaMision(estado, paquete) {
  const CIFRAS = { movimiento: 'movimiento', ataque: 'ataque_dados', defensa: 'defensa_dados' };
  let n = 0;
  for (const m of paquete.quest?.monsters ?? []) {
    if (!m?.stats || typeof m.stats !== 'object') continue;
    const f = (estado.figuras ?? []).find((x) => x?.bando === 'monstruo' && x.ref === m.kind && x.pos_inicial === m.at);
    if (!f) continue;
    for (const [cifra, clave] of Object.entries(CIFRAS)) {
      if (typeof m.stats[cifra] !== 'number' || f[clave] === m.stats[cifra]) continue;
      f[clave] = m.stats[cifra];
      n += 1;
    }
    if (!Array.isArray(m.hechizos) || !Array.isArray(f.hechizos)) continue;
    const quedan = m.hechizos.map((h) => h?.ref);
    // Si un hechizo venía repetido se conserva el ya usado: no se le devuelve ninguno.
    const orden = [...f.hechizos].sort((a, b) => Number(b?.usado === true) - Number(a?.usado === true));
    const suyos = new Set(orden.filter((h) => {
      const i = quedan.indexOf(h?.ref);
      if (i >= 0) quedan.splice(i, 1);
      return i >= 0;
    }));
    if (suyos.size === f.hechizos.length) continue;
    f.hechizos = f.hechizos.filter((h) => suyos.has(h));
    n += 1;
  }
  return n > 0;
}

/**
 * 24/12/2026 (0.38.4, R16, M13): los bloques de las partidas empezadas antes pasan a ser derrumbes. Los que ya habían caído dejan de
 * cerrar el paso. También se corrigen los textos de los sucesos que faltan por salir. Solo si la misión que llega ya trae la regla.
 */
function ponerDerrumbes(estado, paquete) {
  const reglas = new Map((paquete.quest?.traps ?? []).filter((t) => t?.regla === 'derrumbe').map((t) => [t.at, t.regla]));
  if (reglas.size === 0 || estado.pendiente?.contexto?.trampa != null) return false; // a media trampa: al continuar la próxima vez
  let n = 0;
  for (const t of estado.tablero?.trampas ?? []) {
    if (!reglas.has(t?.pos) || t.regla) continue;
    t.regla = reglas.get(t.pos);
    if (t.activada) t.descubierta = true;
    t.activada = false;
    t.ficha = false;
    const bloqueadas = estado.tablero.casillas_bloqueadas;
    if (Array.isArray(bloqueadas)) estado.tablero.casillas_bloqueadas = bloqueadas.filter((c) => c?.id !== `cb_${t.id}`);
    n += 1;
  }
  if (n === 0) return false;
  for (const m of estado.mision?.momentos ?? []) {
    const nuevo = (paquete.plan?.momentos ?? []).find((x) => x?.id === m?.id);
    if (nuevo && !(estado.mision.momentos_hechos ?? []).includes(m.id)) Object.assign(m, { texto: nuevo.texto, mesa: nuevo.mesa });
  }
  return true;
}

/**
 * 27/12/2026 (Kellar 3): las partidas ya empezadas reciben las trampas que salen de una en una y la bola que tapa la última casilla. Si la
 * bola ya se estrelló, esa partida sigue con el pasillo abierto: no se cierra de repente detrás de nadie.
 * 28/12/2026 (regla de la casa): cae en la primera casilla del pasillo. Vale si aún no ha caído; la que ya rueda sigue donde estaba.
 */
function ponerBolaYSerie(estado, paquete) {
  let n = 0;
  const serie = new Set((paquete.quest?.traps ?? []).filter((t) => t?.regla === 'de_una_en_una').map((t) => t.at));
  for (const t of estado.tablero?.trampas ?? []) if (serie.has(t?.pos) && !t.regla) { t.regla = 'de_una_en_una'; n += 1; }
  const tapona = (m) => (m?.efectos ?? []).find((e) => e?.tipo === 'avance' && e.tapona === true);
  for (const nuevo of paquete.plan?.momentos ?? []) {
    if (!tapona(nuevo)) continue;
    const viejo = (estado.mision?.momentos ?? []).find((m) => m?.id === nuevo.id);
    const efecto = (viejo?.efectos ?? []).find((e) => e?.tipo === 'avance');
    const hecho = (estado.mision?.momentos_hechos ?? []).includes(nuevo.id);
    // Solo se alarga por delante: al continuar se pasa también la copia vieja de la misión, y esa no debe deshacer el cambio.
    const de = String(efecto?.camino); const a = String(tapona(nuevo).camino);
    if (efecto && !hecho && a !== de && a.endsWith(`,${de}`)) { efecto.camino = [...tapona(nuevo).camino]; n += 1; }
    if (!efecto || efecto.tapona) continue;
    efecto.tapona = true; n += 1;
    // Ahora cae cuando el último héroe ha pasado, no cuando llega el primero. Si aún no había caído, nadie ha pasado de la mitad del pasillo.
    Object.assign(viejo, { cuando: structuredClone(nuevo.cuando), imagen: nuevo.imagen });
    for (const a of estado.mision.avances ?? []) if (!a.terminado && a.camino?.at(-1) === efecto.camino?.at(-1)) a.tapona = true;
  }
  return n > 0;
}

/** 24/12/2026 (0.38.4): la partida no guardaba el monstruo errante de su misión y la carta salía siempre vacía. */
function ponerErrante(estado, paquete) {
  const errante = erranteDePaquete(paquete);
  if (!errante || !estado.mision || estado.mision.monstruo_errante) return false;
  const catalogo = estado.datos?.catalogo;
  if (!catalogo) return false;
  const coleccion = Object.keys(paquete.catalogo).filter((c) => c !== 'efectos_motor').sort().find((c) => paquete.catalogo[c]?.[errante.id]);
  catalogo[coleccion] ??= {};
  catalogo[coleccion][errante.id] ??= structuredClone(paquete.catalogo[coleccion][errante.id]);
  if (errante.stats) catalogo[coleccion][errante.id].stats ??= errante.stats;
  estado.mision.monstruo_errante = errante.id;
  return true;
}

// 25/12/2026 (0.38.8, M13): muebles puestos en una misión después de publicada, que también reciben las partidas empezadas.
const MUEBLES_TARDIOS = { libro_original_mision_13: ['W15'] }; // el soporte de armas, pista de la sala del Filo del Espíritu

/**
 * Pone los muebles tardíos si nadie ha visto aún ninguna de sus casillas y no hay nada en ellas. En una sala ya descubierta no
 * aparece un mueble de repente.
 */
function ponerMueblesTardios(estado, paquete) {
  const muebles = estado.tablero?.muebles;
  const catalogo = estado.datos?.catalogo;
  if (!Array.isArray(muebles) || !catalogo) return false;
  let n = 0;
  for (const pos of MUEBLES_TARDIOS[estado.mision?.id] ?? []) {
    const nuevo = (paquete.quest?.furniture ?? []).find((m) => m?.at === pos);
    if (!nuevo) continue; // la copia de la misión guardada con la partida es la vieja
    const ref = paquete.plan?.app?.claves_quest?.furniture?.[nuevo.kind] ?? nuevo.kind;
    const entrada = paquete.catalogo?.mobiliario_tesoros_elementos?.[ref];
    if (!entrada) continue;
    const { w = 1, h = 1 } = nuevo;
    const suyas = casillasDePieza({ pos, w, h });
    const ocupadas = new Set([
      ...casillasDeMuebles(estado),
      ...(estado.figuras ?? []).filter((f) => f?.pos).flatMap((f) => casillasDePieza(f)),
    ]);
    if (suyas.some((c) => ocupadas.has(c) || estaRevelada(estado, c))) continue;
    (catalogo.mobiliario_tesoros_elementos ??= {})[ref] ??= structuredClone(entrada);
    let i = muebles.length + 1;
    while (muebles.some((m) => m?.id === `mb${i}`)) i += 1;
    muebles.push({ id: `mb${i}`, ref, pos, revelado: false, w, h, ...(entrada.altura ? { altura: entrada.altura } : {}) });
    n += 1;
  }
  return n > 0;
}

/**
 * 25/12/2026 (R20, M05): un objeto que en esta misión hace otra cosa (la poción curativa de Melar cura 2 y no 4) trae su propia
 * regla en el catálogo de la misión (`efecto_motor`). Las partidas empezadas antes no la tenían.
 */
function ponerCifrasDeLaMision(estado, paquete) {
  let n = 0;
  for (const [seccion, entradas] of Object.entries(estado.datos?.catalogo ?? {})) {
    if (seccion === 'efectos_motor' || !entradas || typeof entradas !== 'object') continue;
    for (const [ref, entrada] of Object.entries(entradas)) {
      const propia = paquete.catalogo?.[seccion]?.[ref]?.efecto_motor;
      if (!propia || !entrada || entrada.efecto_motor) continue;
      entrada.efecto_motor = structuredClone(propia);
      n += 1;
    }
  }
  return n > 0;
}

/**
 * 27/12/2026 (Kellar 9): la puerta de salida que se abre con una tirada. Las partidas empezadas antes ya guardan la tirada, pero sin todos
 * los héroes que tiran distinto (el Enano y la Enana, además de Kehli); las más viejas no la guardan. Solo de viejo a nuevo.
 */
function ponerCerrojoDeSalida(estado, paquete) {
  const puerta = puertaDeSalida(estado);
  if (!puerta || puerta.estado === 'abierta') return false;
  const nueva = (paquete.plan?.momentos ?? []).filter((m) => m?.cuando?.tipo === 'inicio').flatMap((m) => m.efectos ?? [])
    .find((e) => e?.tipo === 'prueba_de_puerta' && (e.puertas ?? []).some((d) => d.at === puerta.pos && d.borde === puerta.borde));
  if (!nueva) return false;
  const tenia = puerta.prueba?.dados_por_heroe ?? {};
  if (puerta.prueba && Object.keys(nueva.dados_por_heroe ?? {}).every((ref) => ref in tenia)) return false;
  puerta.prueba = structuredClone(nueva);
  return true;
}

/**
 * Completa en `estado` los sucesos y el mazo de tesoro que le falten. Devuelve la lista de lo que cambió
 * (['sucesos', 'umbrales', 'botin', 'limpio', 'salida', 'artefacto', 'fichas', 'derrumbes', 'bola', 'llevar', 'errante', 'muebles', 'cerrojo', 'cifras', 'mazo', 'cartas']), vacía si nada.
 */
export function completarMisionVieja(estado, paqueteActual, registro = []) {
  const cambios = [];
  if (!estado || !paqueteActual) return cambios;
  if (paqueteActual.id && estado.mision?.id && paqueteActual.id !== estado.mision.id) return cambios;

  const momentos = paqueteActual.plan?.momentos;
  if (estado.mision && !Array.isArray(estado.mision.momentos) && Array.isArray(momentos) && momentos.length > 0) {
    const copia = structuredClone(momentos);
    estado.mision.momentos = copia;
    estado.mision.momentos_hechos = copia.filter((m) => sucesoYaPasado(m, estado)).map((m) => m.id);
    cambios.push('sucesos');
  }

  // 18/12/2026 (R9, M10 «El Castillo Misterioso»): las partidas empezadas con los umbrales viejos (trasladaban al abrir la puerta
  // y la cerraban) pasan a la regla de ahora: se salta al cruzar y se sigue moviendo. Se cambian solo esos sucesos, por su id.
  if (Array.isArray(estado.mision?.momentos) && Array.isArray(momentos)) {
    let n = 0;
    estado.mision.momentos = estado.mision.momentos.map((viejo) => {
      const nuevo = momentos.find((m) => m?.id === viejo?.id);
      if (!nuevo || nuevo.cuando?.al_cruzar !== true || viejo.cuando?.al_cruzar === true) return viejo;
      n += 1;
      return structuredClone(nuevo);
    });
    // Las puertas que la regla vieja cerró se quedan cerradas: abrirlas es gratis y ya no traslada.
    if (n > 0) cambios.push('umbrales');
  }

  // 19/12/2026 (R10, M10): las partidas empezadas antes del oro de Ollar reciben sus sucesos (la oferta al entrar en la mina y los
  // dos finales) y la otra forma de ganar. Se cambian por su id; los que no estaban se añaden. Los demás no se tocan.
  if (Array.isArray(estado.mision?.momentos) && Array.isArray(momentos) && momentos.some(esDeBotin)) {
    let n = 0;
    for (const nuevo of momentos) {
      if (!esDeBotin(nuevo)) continue;
      const i = estado.mision.momentos.findIndex((m) => m?.id === nuevo.id);
      if (i >= 0 && esDeBotin(estado.mision.momentos[i])) {
        // 0.35.1: las empezadas con la 0.35.0 pasan a la regla de ahora (solo moverse; el humo, solo al ganar), sin repetir lo ya visto.
        // Nunca al revés: al continuar se mira también la copia de la misión guardada con la partida, que puede ser la vieja.
        if (!esReglaVieja(estado.mision.momentos[i]) || esReglaVieja(nuevo)) continue;
        estado.mision.momentos[i] = structuredClone(nuevo);
        ponerAlDiaPortador(estado, nuevo);
        n += 1;
        continue;
      }
      if (i >= 0) estado.mision.momentos[i] = structuredClone(nuevo);
      else estado.mision.momentos.push(structuredClone(nuevo));
      // La versión vieja pudo salir ya (al matar al último monstruo); la nueva es otra escena y tiene que poder salir al terminar.
      if (Array.isArray(estado.mision.momentos_hechos)) estado.mision.momentos_hechos = estado.mision.momentos_hechos.filter((id) => id !== nuevo.id);
      n += 1;
    }
    // Sin paquete nuevo a mano (misión suelta guardada con la 0.35.0) al menos el humo sale solo al ganar; la carga la entiende el motor.
    for (const m of estado.mision.momentos) {
      if (m?.cuando?.tipo !== 'fin_mision' || !esReglaVieja(m)) continue;
      m.cuando.resultado = ['victoria'];
      n += 1;
    }
    const objetivo = estado.mision.objetivo;
    const actual = paqueteActual.plan?.objetivo;
    if (objetivo && !objetivo.alternativa && actual?.alternativa) {
      objetivo.alternativa = structuredClone(actual.alternativa);
      if (actual.descripcion) objetivo.descripcion = actual.descripcion;
      // Antes, encontrar oro en un tesoro cualquiera lo daba por cumplido con monstruos vivos: se vuelve a contar.
      if (objetivo.cumplido === true && objetivo.progreso && objetivo.progreso.hecho < objetivo.progreso.total) objetivo.cumplido = false;
      n += 1;
    }
    if (n > 0) cambios.push('botin');
  }

  // 20/12/2026 (R9, M10): las partidas empezadas antes reciben el aviso de «todos los monstruos han caído» y, desde él, el umbral que
  // lleva a la escalera; los umbrales al azar dejan de salir tras el aviso. Solo de viejo a nuevo (la copia guardada con la partida
  // puede ser la vieja). Si al continuar ya no queda ningún monstruo, el aviso sale en la primera acción y el atajo vale ya.
  if (Array.isArray(estado.mision?.momentos) && Array.isArray(momentos)) {
    const avisos = new Set(momentos.filter((m) => m?.cuando?.tipo === 'monstruos_derrotados').map((m) => m.id));
    const ligado = (m) => avisos.has(m?.id) || avisos.has(m?.cuando?.tras) || avisos.has(m?.cuando?.salvo_tras);
    let n = 0;
    momentos.forEach((nuevo, k) => {
      if (!ligado(nuevo)) return;
      const lista = estado.mision.momentos;
      const i = lista.findIndex((m) => m?.id === nuevo.id);
      if (i >= 0) {
        if (!nuevo.cuando?.salvo_tras || lista[i].cuando?.salvo_tras) return;
        lista[i] = structuredClone(nuevo);
      } else {
        // Se mete delante del primero de los que lo siguen en la misión nueva (el aviso tiene que ir antes que los umbrales).
        const siguientes = new Set(momentos.slice(k + 1).map((m) => m?.id));
        const j = lista.findIndex((m) => siguientes.has(m?.id));
        lista.splice(j >= 0 ? j : lista.length, 0, structuredClone(nuevo));
      }
      n += 1;
    });
    if (n > 0) cambios.push('limpio');
  }

  // 23/12/2026 (R11): las misiones donde hay que huir a pie (Barak Tor) lo dicen con `plan.salida_directa: false`.
  if (estado.mision && paqueteActual.plan?.salida_directa === false && estado.mision.salida_directa !== false) {
    estado.mision.salida_directa = false;
    cambios.push('salida');
  }

  // 23/12/2026 (R12, M11 y M06): el artefacto del jefe derrotado solo se anunciaba. El suceso pasa a entregarlo y, si el jefe ya había
  // caído (saliera entonces el suceso o no: antes del 13/12 las partidas no lo traían), se le da ahora a quien lo derrotó. Si no se sabe
  // quién fue, el suceso se queda sin entregar nada y dado por hecho: el artefacto se elige al anotar la misión en el libro.
  if (Array.isArray(estado.mision?.momentos) && Array.isArray(momentos) && estado.fin?.cerrada !== true) {
    let n = 0;
    estado.mision.momentos.forEach((viejo, i) => {
      const nuevo = momentos.find((m) => m?.id === viejo?.id);
      if (nuevo?.cuando?.tipo !== 'derrotar' || objetosQueDa(nuevo).length === 0) return;
      const hechos = (estado.mision.momentos_hechos ??= []);
      const hecho = hechos.includes(viejo.id);
      const caido = hecho || (estado.figuras ?? []).find((f) => f?.pos_inicial === nuevo.cuando.en)?.vivo === false;
      if (objetosQueDa(viejo).length > 0 && (hecho || !caido)) return;
      if (caido) {
        const refs = objetosQueDa(nuevo);
        const llevan = Object.values(fotoEquipo(estado));
        const faltan = refs.filter((ref) => !llevan.some((cuenta) => cuenta[ref] > 0)); // quien lo apuntó a mano ya lo tiene
        const heroe = quienDerroto(estado, registro, nuevo.cuando.en);
        if (!hecho) hechos.push(viejo.id);
        if (!heroe && faltan.length > 0) {
          if (hecho) return;
          estado.mision.momentos[i] = { ...structuredClone(nuevo), efectos: nuevo.efectos.filter((e) => e?.tipo !== 'tesoro').map((e) => structuredClone(e)) };
          n += 1;
          return;
        }
        entregarTarde(estado, registro, heroe, nuevo.cuando.en, faltan);
      }
      estado.mision.momentos[i] = structuredClone(nuevo);
      n += 1;
    });
    if (n > 0) cambios.push('artefacto');
  }

  if (estado.fin?.cerrada !== true && ponerFichasDeLaMision(estado, paqueteActual)) cambios.push('fichas');

  if (!estado.fin) {
    if (ponerDerrumbes(estado, paqueteActual)) cambios.push('derrumbes');
    if (ponerBolaYSerie(estado, paqueteActual)) cambios.push('bola');
    // M13: no se gana sin sacar la espada.
    const llevar = paqueteActual.plan?.objetivo?.llevar;
    if (llevar && estado.mision?.objetivo && !estado.mision.objetivo.llevar) {
      estado.mision.objetivo.llevar = llevar;
      cambios.push('llevar');
    }
    if (ponerErrante(estado, paqueteActual)) cambios.push('errante');
    if (ponerMueblesTardios(estado, paqueteActual)) cambios.push('muebles');
  }

  if (!estado.fin && ponerCerrojoDeSalida(estado, paqueteActual)) cambios.push('cerrojo');

  if (ponerCifrasDeLaMision(estado, paqueteActual)) cambios.push('cifras');

  ponerMarcasDeAvisos(estado, paqueteActual); // solo un letrero: no es un cambio de reglas y no corta «Deshacer»

  const mazo = estado.mazos?.tesoro;
  const vacio = !mazo || ((mazo.robo ?? []).length === 0 && (mazo.descarte ?? []).length === 0);
  if (vacio && !seRoboAlgunaCarta(registro)) {
    const cartas = cartasDeLaMision(paqueteActual, estado);
    if (cartas.length > 0) {
      estado.mazos = estado.mazos ?? {};
      estado.mazos.tesoro = { robo: cartas, descarte: [], barajado: false };
      cambios.push('mazo');
    }
  } else if (mazo && !estado.fin && completarCartas(mazo, cartasDeLaMision(paqueteActual, estado))) cambios.push('cartas');
  return cambios;
}

/** 27/12/2026: cada aviso «En la mesa» dice quién lo aplica. Solo si el suceso guardado hace lo mismo que el de ahora. */
export function ponerMarcasDeAvisos(estado, paqueteActual) {
  const momentos = paqueteActual?.plan?.momentos;
  if (!Array.isArray(estado?.mision?.momentos) || !Array.isArray(momentos)) return;
  const igual = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
  for (const viejo of estado.mision.momentos) {
    const nuevo = momentos.find((m) => m?.id === viejo?.id);
    if (nuevo?.mesa_hace && !viejo.mesa_hace && ['mesa', 'cuando', 'efectos'].every((k) => igual(nuevo[k], viejo[k]))) viejo.mesa_hace = nuevo.mesa_hace;
  }
}
