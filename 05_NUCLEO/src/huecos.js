// huecos.js — R14 (23/12/2026): «un objeto por hueco». Dónde se pone cada objeto, qué se quita al ponerse otro y qué cabe solo.
// Módulo PURO (sin DOM, sin node:, sin importar nada): lo usan igual la hoja (06_PERSONAJES) y el motor (03_MOTOR), que no se conocen
// entre sí. `buscar(ref)` es siempre la función con la que cada uno mira una ficha en su catálogo.

/** Huecos del cuerpo, en el orden en que se enseñan. Solo en `anillo` caben dos. */
export const HUECOS = Object.freeze(['cabeza', 'cuello', 'hombros', 'capa', 'cuerpo', 'brazos', 'guantes', 'cintura', 'piernas', 'pies', 'anillo', 'cerca', 'escudo', 'lejos']);
export const SITIOS_ANILLO = Object.freeze(['anillo1', 'anillo2']);

/** R25 (27/12/2026): dados de ataque de un héroe sin ningún arma en la mano. Los usan igual la ficha y el motor. */
export const DADOS_SIN_ARMA = 1;
// 28/12/2026: habilidades de pelear sin arma: los dados de más y el nombre que ve el jugador (carta del Monje: «Cuando ataca sin arma, tira
// un Dado de Ataque adicional»). Por dentro sigue siendo un ataque sin arma.
const PELEAR_SIN_ARMA = Object.freeze({ combate_sin_armas: { dados: 1, nombre: 'Artes marciales' } });
const refsDe = (habilidades) => new Set((Array.isArray(habilidades) ? habilidades : []).map((h) => (typeof h === 'string' ? h : h?.ref)));
/** Dados de un héroe sin arma según sus habilidades (lista de ids o de `{ ref }`): 1, más lo que den ellas. */
export function dadosSinArma(habilidades) {
  const refs = refsDe(habilidades);
  return Object.entries(PELEAR_SIN_ARMA).reduce((suma, [ref, { dados }]) => suma + (refs.has(ref) ? dados : 0), DADOS_SIN_ARMA);
}
/** Cómo se llama su ataque sin arma («Artes marciales»), o null si no tiene nombre propio. */
export function nombreSinArma(habilidades) {
  const refs = refsDe(habilidades);
  return Object.entries(PELEAR_SIN_ARMA).find(([ref]) => refs.has(ref))?.[1].nombre ?? null;
}

const DE_PIEZA = {
  casco: 'cabeza', yelmo: 'cabeza', cabeza: 'cabeza', amuleto: 'cuello', cuello: 'cuello', hombros: 'hombros', hombreras: 'hombros',
  capa: 'capa', cuerpo: 'cuerpo', brazos: 'brazos', brazalete: 'brazos', brazaletes: 'brazos', guantes: 'guantes', cintura: 'cintura',
  cinturon: 'cintura', piernas: 'piernas', grebas: 'piernas', pies: 'pies', botas: 'pies', anillo: 'anillo', escudo: 'escudo',
};

// Fichas cuyo hueco no se deduce y que el catálogo dice con `hueco`. Se repite aquí para las copias viejas del catálogo que no traen ese
// dato: partidas guardadas, misiones ya generadas y fichas que el jugador editó antes. (Una prueba comprueba que coincide con el catálogo.)
export const HUECO_DE_COPIAS_VIEJAS = Object.freeze({
  capa_ligera: 'capa', capa_sigilo: 'capa', tunica: 'cuerpo', brazales_lobo: 'brazos', cota_malla_elfica_magica: 'cuerpo',
  dagger_volkstein: 'cerca', hacha_llameante: 'cerca', filo_plateado: 'cerca',
});

const lista = (v) => (Array.isArray(v) ? v : (v == null ? [] : [v]));
const esLejos = (e) => e.alcance === 'distancia' || e.no_adyacente === true;

/**
 * Hueco en el que se pone un objeto, o null si no se pone (pociones, herramientas, libros, varas, munición, armas de un solo uso…):
 * esos se usan desde la mochila.
 * @param {object|null} entrada ficha del catálogo
 * @param {string} [ref] su id, si la ficha no lo lleva dentro
 */
export function huecoDe(entrada, ref) {
  if (!entrada || typeof entrada !== 'object') return null;
  if (HUECOS.includes(entrada.hueco)) return entrada.hueco;
  if (entrada.hueco === 'ninguno') return null;
  const id = String(ref ?? entrada.id ?? '');
  if (Object.hasOwn(HUECO_DE_COPIAS_VIEJAS, id)) return HUECO_DE_COPIAS_VIEJAS[id];
  if (entrada.categoria === 'pocion' || entrada.categoria === 'reactivo' || entrada.categoria === 'pergamino') return null;
  if (entrada.es_escudo === true || entrada.categoria === 'escudo' || entrada.tipo === 'escudo') return 'escudo';
  if (entrada.categoria === 'arma' || entrada.tipo === 'arma' || entrada.slot === 'arma') {
    if (entrada.uso === 'una_vez') return null; // Líquido corrosivo, Daga Mágica Arrojadiza: se gastan al usarlas
    return esLejos(entrada) ? 'lejos' : 'cerca';
  }
  const porPieza = DE_PIEZA[entrada.pieza] ?? DE_PIEZA[entrada.slot];
  if (porPieza) return porPieza;
  if (entrada.categoria === 'armadura' || entrada.tipo === 'armadura' || entrada.slot === 'armadura') {
    return id === 'escudo' || id.startsWith('escudo_') ? 'escudo' : 'cuerpo';
  }
  return null;
}

export const esHuecoDeArma = (hueco) => hueco === 'cerca' || hueco === 'lejos';

/** Objeto que se conserva al usarlo (sus puntos de Cuerpo o Mente suben el máximo; los de un solo uso, no). */
export function esDeUsoPermanente(entrada) {
  return Boolean(entrada) && entrada.categoria !== 'pocion' && entrada.categoria !== 'reactivo' && entrada.categoria !== 'pergamino'
    && (entrada.uso === undefined || entrada.uso === null || entrada.uso === 'permanente');
}

/** Puntos de Cuerpo y Mente que un objeto PUESTO suma al máximo. */
export function puntosQueDa(entrada, ref) {
  const cifra = (v) => (Number.isInteger(v) ? v : 0);
  if (!esDeUsoPermanente(entrada) || huecoDe(entrada, ref) === null) return { pc: 0, pm: 0 };
  return {
    pc: cifra(entrada.bonus?.pc) + cifra(entrada.bonus?.pc_max),
    pm: cifra(entrada.bonus?.pm) + cifra(entrada.bonus?.pm_max),
  };
}

/** Dados que un objeto PUESTO suma a los ataques con un arma de cerca (Cinturón del Poder). No valen al disparar, lanzar ni sin arma. */
export function dadosDeCercaQueDa(entrada) {
  const v = entrada?.bonus?.ataque_dados_extra;
  return Number.isInteger(v) && v > 0 && esDeUsoPermanente(entrada) ? v : 0;
}

/** ¿El arma no deja llevar ningún escudo? (dos manos, o su carta prohíbe el escudo) */
export function prohibeEscudo(entrada) {
  return entrada?.dos_manos === true || entrada?.no_escudo === true || entrada?.manos === 2
    || lista(entrada?.incompatible_con).includes('escudo');
}

const esArmadura = (e) => e?.categoria === 'armadura' || e?.tipo === 'armadura' || e?.slot === 'armadura' || e?.slot === 'brazos' || e?.slot === 'brazalete';

/** ¿Las cartas impiden llevar puestos a la vez estos dos objetos, aunque vayan en huecos distintos? Cada uno es { ref, entrada }. */
export function chocan(a, b) {
  const ha = huecoDe(a.entrada, a.ref);
  const hb = huecoDe(b.entrada, b.ref);
  if ((esHuecoDeArma(ha) && hb === 'escudo' && prohibeEscudo(a.entrada)) || (esHuecoDeArma(hb) && ha === 'escudo' && prohibeEscudo(b.entrada))) return true;
  if (lista(a.entrada?.incompatible_con).includes(b.ref) || lista(b.entrada?.incompatible_con).includes(a.ref)) return true;
  // «Puede combinarse con el Yelmo y/o el Escudo»: la armadura de cuerpo y la de brazos no van juntas si una de las dos lo dice.
  if ((ha === 'cuerpo' && hb === 'brazos') || (ha === 'brazos' && hb === 'cuerpo')) {
    if (!esArmadura(a.entrada) || !esArmadura(b.entrada)) return false; // la túnica no es armadura
    const soloDeja = (x, otra) => Array.isArray(x.entrada?.combinable_con) && !x.entrada.combinable_con.includes(otra.ref);
    return soloDeja(a, b) || soloDeja(b, a);
  }
  return false;
}

export const refDePieza = (it) => (typeof it === 'string' ? it : (it?.ref ?? it?.id ?? null));
const puesta = (it) => typeof it === 'object' && it !== null && it.equipado === true;

/** Lo que lleva puesto: [{ i, ref, entrada, hueco, sitio }] (`i` = posición en la lista; `sitio` solo en los anillos). */
export function piezasPuestas(equipo, buscar) {
  const salida = [];
  (Array.isArray(equipo) ? equipo : []).forEach((it, i) => {
    if (!puesta(it)) return;
    const ref = refDePieza(it);
    const entrada = buscar(ref);
    const hueco = huecoDe(entrada, ref);
    if (hueco) salida.push({ i, ref, entrada, hueco, sitio: null });
  });
  const anillos = salida.filter((p) => p.hueco === 'anillo');
  const usados = new Set();
  for (const p of anillos) {
    const pedido = equipo[p.i].hueco;
    if (SITIOS_ANILLO.includes(pedido) && !usados.has(pedido)) { p.sitio = pedido; usados.add(pedido); }
  }
  for (const p of anillos) {
    if (p.sitio) continue;
    p.sitio = SITIOS_ANILLO.find((s) => !usados.has(s)) ?? null;
    if (p.sitio) usados.add(p.sitio);
  }
  return salida;
}

function marcar(equipo, i, valor, sitio) {
  const it = equipo[i];
  const pieza = typeof it === 'object' && it !== null ? { ...it } : { ref: it };
  pieza.equipado = valor;
  delete pieza.hueco;
  if (valor && sitio) pieza.hueco = sitio;
  equipo[i] = pieza;
}

/** Deja escrito en cada anillo puesto el sitio que ocupa, para que no baile al guardar y volver a cargar. */
function fijarSitios(equipo, buscar) {
  for (const p of piezasPuestas(equipo, buscar)) if (p.hueco === 'anillo') marcar(equipo, p.i, true, p.sitio);
}

/**
 * Se pone `ref` (que ya está en la lista). Lo que ocupaba su hueco, y lo que choca por carta, pasa a la mochila.
 * @param {string} [sitio] 'anillo1' | 'anillo2': cuál se cambia. Sin decirlo, el que esté libre o, si no hay, el primero.
 * @returns {{ equipo: object[], desplazados: string[] }} lista nueva (la de entrada no se toca) y lo que se ha quitado
 */
export function ponerEnHueco(equipo, ref, buscar, sitio) {
  const copia = (Array.isArray(equipo) ? equipo : []).map((it) => (typeof it === 'object' && it !== null ? { ...it } : it));
  const entrada = buscar(ref);
  const hueco = huecoDe(entrada, ref);
  const mias = copia.map((it, i) => i).filter((i) => refDePieza(copia[i]) === ref);
  if (hueco === null || mias.length === 0) return { equipo: copia, desplazados: [] };
  fijarSitios(copia, buscar);
  const puestas = piezasPuestas(copia, buscar);
  const yo = puestas.find((p) => p.ref === ref) ?? null;
  const i = yo?.i ?? mias[0];
  let destino = null;
  const fuera = [];
  if (hueco === 'anillo') {
    const otros = puestas.filter((p) => p.hueco === 'anillo' && p.i !== i);
    const enSitio = (s) => otros.find((p) => p.sitio === s) ?? null;
    destino = SITIOS_ANILLO.includes(sitio) ? sitio : (yo?.sitio ?? SITIOS_ANILLO.find((s) => !enSitio(s)) ?? SITIOS_ANILLO[0]);
    const ocupa = enSitio(destino);
    if (ocupa && yo?.sitio) marcar(copia, ocupa.i, true, yo.sitio); // ya llevaba los dos: se cambian de mano
    else if (ocupa) fuera.push(ocupa);
    fuera.push(...otros.filter((p) => p.sitio === null));
  } else {
    fuera.push(...puestas.filter((p) => p.hueco === hueco && p.i !== i));
  }
  fuera.push(...puestas.filter((p) => p.i !== i && !fuera.includes(p) && chocan({ ref, entrada }, p)));
  for (const p of fuera) marcar(copia, p.i, false);
  marcar(copia, i, true, destino);
  return { equipo: copia, desplazados: [...new Set(fuera.map((p) => p.ref))] };
}

/** Guarda `ref` en la mochila. Devuelve la lista nueva. */
export function quitarDeHueco(equipo, ref) {
  const copia = (Array.isArray(equipo) ? equipo : []).map((it) => (typeof it === 'object' && it !== null ? { ...it } : it));
  let i = copia.findIndex((it) => refDePieza(it) === ref && puesta(it));
  if (i < 0) i = copia.findIndex((it) => refDePieza(it) === ref);
  if (i >= 0) marcar(copia, i, false);
  return copia;
}

/** ¿Se pone solo al recibirlo? Únicamente si su hueco está libre y no choca con nada de lo puesto. */
export function cabeSinQuitarNada(equipo, ref, buscar) {
  const entrada = buscar(ref);
  const hueco = huecoDe(entrada, ref);
  if (hueco === null) return false;
  const puestas = piezasPuestas(equipo, buscar);
  if (puestas.some((p) => p.ref === ref)) return false;
  if (puestas.filter((p) => p.hueco === hueco).length >= (hueco === 'anillo' ? 2 : 1)) return false;
  return !puestas.some((p) => chocan({ ref, entrada }, p));
}

/**
 * Deja como mucho un objeto por hueco (dos anillos) y nada que choque: se quedan los de más dados y, a igualdad, el primero de la lista.
 * Lo que no se pone (herramientas…) deja de constar como puesto.
 * @param {(entrada: object, ref: string) => number} dados
 * @returns {{ equipo: object[], guardados: string[] }}
 */
export function ordenarPuestos(equipo, buscar, dados) {
  const copia = (Array.isArray(equipo) ? equipo : []).map((it) => (typeof it === 'object' && it !== null ? { ...it } : it));
  copia.forEach((it, i) => { if (puesta(it) && buscar(refDePieza(it)) && huecoDe(buscar(refDePieza(it)), refDePieza(it)) === null) marcar(copia, i, false); });
  const candidatas = piezasPuestas(copia, buscar)
    .map((p) => ({ ...p, valor: p.hueco === 'anillo' ? 0 : dados(p.entrada, p.ref) }))
    .sort((a, b) => (b.valor - a.valor) || (a.i - b.i));
  const quedan = [];
  const guardados = [];
  for (const p of candidatas) {
    const llenos = quedan.filter((q) => q.hueco === p.hueco).length >= (p.hueco === 'anillo' ? 2 : 1);
    if (llenos || quedan.some((q) => q.ref === p.ref || chocan(p, q))) {
      marcar(copia, p.i, false);
      guardados.push(p.ref);
    } else quedan.push(p);
  }
  fijarSitios(copia, buscar);
  return { equipo: copia, guardados };
}

/**
 * Puesta al día, UNA vez, de un equipo de antes de R14. Además de `ordenarPuestos`, se pone lo que contaba solo con llevarlo en la
 * mochila (puntos de Cuerpo o Mente, casillas de más) si su hueco está libre, para que nadie pierda nada sin enterarse.
 * @param {(entrada: object, ref: string) => boolean} admite ¿su clase puede usarlo?
 */
export function ponerEquipoAlDia(equipo, buscar, { dados, admite }) {
  const orden = ordenarPuestos(equipo, buscar, dados);
  let actual = orden.equipo;
  const puestos = [];
  // Si dos se disputan el hueco, entra lo que más da.
  const contaban = actual.map((it, i) => {
    const ref = refDePieza(it);
    const entrada = buscar(ref);
    const puntos = puntosQueDa(entrada, ref);
    const casillas = esDeUsoPermanente(entrada)
      ? ['casillas_movimiento', 'casillas_movimiento_extra'].reduce((s, k) => s + Math.max(0, entrada?.bonus?.[k] ?? 0), 0) : 0;
    return { i, ref, entrada, valor: puesta(it) ? 0 : puntos.pc + puntos.pm + casillas };
  }).filter((x) => x.valor > 0).sort((a, b) => (b.valor - a.valor) || (a.i - b.i));
  for (const { ref, entrada } of contaban) {
    if (puestos.includes(ref) || orden.guardados.includes(ref) || !admite(entrada, ref) || !cabeSinQuitarNada(actual, ref, buscar)) continue;
    actual = ponerEnHueco(actual, ref, buscar).equipo;
    puestos.push(ref);
  }
  return { equipo: actual, guardados: orden.guardados, puestos };
}
