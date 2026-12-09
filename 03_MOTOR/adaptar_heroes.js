import { salaDe, casillasDeSala } from './geometria/geometria.js';
import { parseCasilla, nombreCasilla, casillasDePieza, parseRango } from './nucleo/coordenadas.js';

export const PARAMETROS_ADAPTACION = Object.freeze({
  pensada_para_defecto: 4,
  factor: 1,
  minimo_si_hay: 1,
  respetar_existencias: true,
  solo_1x1: true,
  proteger_cerca_de_notas: 1,
  jefe_cuerpo_por_heroe: 1,
  jefe_cuerpo_minimo: 1,
});

const CLAVES_QUEST = { monstruo: 'monsters', mueble: 'furniture', trampa: 'traps' };

function entradasCatalogo(catalogo) {
  const r = [];
  for (const seccion of Object.keys(catalogo ?? {}).sort()) {
    if (seccion === 'efectos_motor') continue;
    for (const id of Object.keys(catalogo[seccion] ?? {}).sort()) r.push({ id, entrada: catalogo[seccion][id] });
  }
  return r;
}

function buscarCatalogo(paquete, id) {
  return entradasCatalogo(paquete.catalogo).find((x) => x.id === id) ?? null;
}

function resolverKind(paquete, kind, clase = 'monstruo', at) {
  if (buscarCatalogo(paquete, kind)) return kind;
  const explicito = paquete.plan?.app?.claves_quest?.[CLAVES_QUEST[clase]]?.[kind];
  if (typeof explicito === 'string' && buscarCatalogo(paquete, explicito)) return explicito;
  for (const x of entradasCatalogo(paquete.catalogo)) {
    const a = x.entrada?.alias;
    if ((Array.isArray(a) && a.includes(kind)) || a === kind) return x.id;
  }
  return kind;
}

function datosCatalogo(paquete, kind, at) {
  const id = resolverKind(paquete, kind, 'monstruo', at);
  const hallado = buscarCatalogo(paquete, id);
  return { id, entrada: hallado?.entrada ?? null };
}

function puntos(valor) {
  if (typeof valor === 'string') return [valor];
  if (!valor || typeof valor !== 'object') return [];
  if (typeof valor.at === 'string') return [valor.at];
  if (typeof valor.pos === 'string') return [valor.pos];
  if (typeof valor.casilla === 'string') return [valor.casilla];
  if (Array.isArray(valor.casillas)) return valor.casillas.filter((x) => typeof x === 'string');
  return [];
}

function notasDe(paquete) {
  const r = [];
  for (const z of paquete.plan?.zonas ?? []) if (z?.clase === 'nota') r.push(...puntos(z));
  for (const m of paquete.quest?.markers ?? []) r.push(...puntos(m));
  return r;
}

function distancia(a, b, tipo = 'manhattan') {
  const pa = parseCasilla(a), pb = parseCasilla(b);
  if (!pa || !pb) return -1;
  const dc = Math.abs(pa.c - pb.c), dr = Math.abs(pa.r - pb.r);
  return tipo === 'chebyshev' ? Math.max(dc, dr) : dc + dr;
}

function listaPnj(paquete) {
  const p = paquete.plan?.pnj;
  return Array.isArray(p) ? p.filter(Boolean) : (p && typeof p === 'object' ? [p] : []);
}

function esJefe(paquete, m) {
  return paquete.plan?.jefe?.id === m?.kind && paquete.plan.jefe.at === m?.at;
}

function protegidos(paquete, parametros) {
  const notas = notasDe(paquete);
  const pnjs = listaPnj(paquete);
  const resultado = new Set();
  (paquete.quest?.monsters ?? []).forEach((m, i) => {
    const ref = resolverKind(paquete, m.kind, 'monstruo', m.at);
    const pnj = pnjs.some((p) => p.at === m.at && (p.id === m.kind || p.id === ref));
    const cerca = notas.some((at) => {
      const d = distancia(m.at, at, 'chebyshev');
      return d >= 0 && d <= parametros.proteger_cerca_de_notas;
    });
    if (esJefe(paquete, m) || pnj || cerca) resultado.add(i);
  });
  return resultado;
}

function baseInforme(paquete, n, pensada, motivo = null) {
  const total = paquete.quest?.monsters?.length ?? 0;
  const p = protegidos(paquete, PARAMETROS_ADAPTACION).size;
  return {
    version: 1, aplicada: false, motivo, n, pensada_para: pensada,
    cambio: 'ninguno',
    monstruos: { antes: total, despues: total, comunes_antes: total - p, comunes_despues: total - p,
      comunes_objetivo: total - p, protegidos: p, quitados: [], anadidos: [], faltan: 0, motivo_faltan: null },
    jefe: null, oro: null, avisos: [], resumen: resumenTemprano(n, pensada, motivo),
  };
}

function cantidad(n, singular, plural = `${singular}s`) {
  return `${n} ${n === 1 ? singular : plural}`;
}

function resumenTemprano(n, pensada, motivo) {
  if (motivo === 'n_invalido') return 'El número de héroes no es válido: la misión no se adapta.';
  return `Misión pensada para ${cantidad(pensada, 'héroe')}; con ${cantidad(n, 'héroe')} no cambia nada.`;
}

// Lo que la propia misión dice sobre su adaptación (`plan.app.adaptacion` del generador, `plan.adaptacion` de las campañas).
function ajustesDeMision(paquete) {
  return paquete.plan?.app?.adaptacion ?? paquete.plan?.adaptacion ?? null;
}

function pensadaPara(paquete, parametros) {
  const a = ajustesDeMision(paquete)?.pensada_para;
  if (Number.isInteger(a) && a >= 1) return a;
  const h = paquete.peticion?.heroes;
  if (Array.isArray(h) && h.length >= 1) return h.length;
  return parametros.pensada_para_defecto;
}

function nombreDe(paquete, kind, at) {
  return datosCatalogo(paquete, kind, at).entrada?.nombre ?? kind;
}

function quitar(paquete, comunes, objetivo, origen, informe) {
  const activos = new Set(comunes);
  while (activos.size > objetivo) {
    const grupos = new Map();
    for (const i of activos) {
      const m = paquete.quest.monsters[i], sala = salaDe(paquete.tablero, m.at), clave = sala ?? 'pasillo';
      if (!grupos.has(clave)) grupos.set(clave, []);
      grupos.get(clave).push(i);
    }
    const ordenGrupos = [...grupos].sort((a, b) => b[1].length - a[1].length
      || Math.max(...b[1].map((i) => distancia(paquete.quest.monsters[i].at, origen)))
       - Math.max(...a[1].map((i) => distancia(paquete.quest.monsters[i].at, origen)))
      || a[0].localeCompare(b[0]));
    if (!ordenGrupos.length) break;
    const [clave, indices] = ordenGrupos[0];
    const cantidades = new Map();
    for (const i of activos) {
      const k = paquete.quest.monsters[i].kind;
      cantidades.set(k, (cantidades.get(k) ?? 0) + 1);
    }
    const tipos = [...new Set(indices.map((i) => paquete.quest.monsters[i].kind))]
      .sort((a, b) => cantidades.get(b) - cantidades.get(a) || a.localeCompare(b));
    const candidatos = indices.filter((i) => paquete.quest.monsters[i].kind === tipos[0])
      .sort((a, b) => distancia(paquete.quest.monsters[b].at, origen) - distancia(paquete.quest.monsters[a].at, origen) || b - a);
    const i = candidatos[0], m = paquete.quest.monsters[i];
    activos.delete(i);
    informe.monstruos.quitados.push({ kind: m.kind, nombre: nombreDe(paquete, m.kind, m.at), at: m.at, sala: clave === 'pasillo' ? null : clave });
  }
  paquete.quest.monsters = paquete.quest.monsters.filter((_, i) => !comunes.includes(i) || activos.has(i));
  return activos.size;
}

function ocuparPieza(set, pieza, clave = 'at') {
  const pos = pieza?.[clave] ?? pieza?.pos;
  if (!pos) return;
  for (const c of casillasDePieza({ pos, w: pieza.w, h: pieza.h })) set.add(c);
}

function ocupadas(paquete) {
  const q = paquete.quest ?? {}, set = new Set();
  for (const x of q.monsters ?? []) {
    const entrada = datosCatalogo(paquete, x.kind, x.at).entrada;
    ocuparPieza(set, { ...x, w: entrada?.w ?? 1, h: entrada?.h ?? 1 });
  }
  for (const x of q.furniture ?? []) ocuparPieza(set, x);
  for (const x of q.traps ?? []) ocuparPieza(set, x);
  for (const x of q.markers ?? []) for (const c of puntos(x)) set.add(c);
  for (const x of q.blocked ?? []) set.add(x);
  for (const x of q.double_blocked ?? []) ocuparPieza(set, x);
  for (const rango of q.rock ?? []) {
    const r = parseRango(rango);
    if (r) for (let y = r.r1; y <= r.r2; y++) for (let x = r.c1; x <= r.c2; x++) set.add(nombreCasilla(x, y));
  }
  ocuparPieza(set, q.stairs);
  for (const p of listaPnj(paquete)) ocuparPieza(set, p);
  for (const n of notasDe(paquete)) set.add(n);
  return set;
}

function salaInicio(paquete) {
  const i = paquete.plan?.inicio;
  if (i?.sala != null) return i.sala;
  return salaDe(paquete.tablero, i?.at);
}

function anadir(paquete, comunesOriginales, objetivo, parametros, informe) {
  const q = paquete.quest, ocup = ocupadas(paquete), escaleraSala = salaDe(paquete.tablero, q.stairs?.at);
  const inicioSala = salaInicio(paquete), conteos = new Map(), conteosOriginales = new Map();
  for (const m of q.monsters) conteos.set(m.kind, (conteos.get(m.kind) ?? 0) + 1);
  for (const [kind, cantidad] of conteos) conteosOriginales.set(kind, cantidad);
  let faltan = objetivo - comunesOriginales.length, huboSitio = false, bloqueoExistencias = false, cursor = 0;
  while (faltan > 0) {
    let puesto = false, candidatoConExistencias = false;
    for (let paso = 0; paso < comunesOriginales.length; paso++) {
      const posicion = (cursor + paso) % comunesOriginales.length;
      const i = comunesOriginales[posicion];
      const m = q.monsters[i];
      if (!m) continue;
      const sala = salaDe(paquete.tablero, m.at);
      if (sala == null || sala === escaleraSala || sala === inicioSala) continue;
      const { entrada } = datosCatalogo(paquete, m.kind, m.at);
      if (parametros.solo_1x1 && ((entrada?.w ?? 1) !== 1 || (entrada?.h ?? 1) !== 1)) continue;
      const cantidad = entrada?.cantidad;
      const limite = parametros.respetar_existencias && typeof cantidad === 'number'
        ? Math.max(cantidad, conteosOriginales.get(m.kind) ?? 0) : Infinity;
      if ((conteos.get(m.kind) ?? 0) >= limite) { bloqueoExistencias = true; continue; }
      candidatoConExistencias = true;
      const w = entrada?.w ?? 1, h = entrada?.h ?? 1;
      const casillasSala = new Set(casillasDeSala(paquete.tablero, sala));
      const huellaEn = (at) => casillasDePieza({ pos: at, w, h });
      const libres = [...casillasSala].filter((c) => {
        const huella = huellaEn(c);
        return huella.length === w * h && huella.every((x) => casillasSala.has(x) && !ocup.has(x));
      })
        .sort((a, b) => distancia(a, m.at) - distancia(b, m.at) || parseCasilla(a).r - parseCasilla(b).r || parseCasilla(a).c - parseCasilla(b).c);
      if (!libres.length) continue;
      huboSitio = true;
      const clon = { kind: m.kind, at: libres[0] };
      q.monsters.push(clon);
      for (const casilla of huellaEn(clon.at)) ocup.add(casilla);
      conteos.set(m.kind, (conteos.get(m.kind) ?? 0) + 1);
      informe.monstruos.anadidos.push({ kind: clon.kind, nombre: nombreDe(paquete, clon.kind, clon.at), at: clon.at, sala });
      faltan--; puesto = true; cursor = (posicion + 1) % comunesOriginales.length; break;
    }
    if (!puesto) {
      informe.monstruos.faltan = faltan;
      informe.monstruos.motivo_faltan = !candidatoConExistencias && bloqueoExistencias ? 'existencias' : 'sin_sitio';
      break;
    }
  }
  if (informe.monstruos.motivo_faltan === 'existencias') informe.avisos.push(`No hay figuras suficientes: faltan ${cantidad(informe.monstruos.faltan, 'monstruo')}.`);
  else if (informe.monstruos.faltan && !huboSitio) informe.avisos.push(`No hay casillas libres suficientes: faltan ${cantidad(informe.monstruos.faltan, 'monstruo')}.`);
}

function actualizarEnemigos(paquete) {
  const conteos = new Map();
  for (const m of paquete.quest?.monsters ?? []) {
    const ref = resolverKind(paquete, m.kind, 'monstruo', m.at);
    conteos.set(m.kind, (conteos.get(m.kind) ?? 0) + 1);
    conteos.set(ref, (conteos.get(ref) ?? 0) + (ref === m.kind ? 0 : 1));
  }
  for (const e of paquete.plan?.enemigos ?? []) e.cantidad = conteos.get(e.id) ?? 0;
}

function adaptarJefe(paquete, n, n0, parametros, informe) {
  const jefe = paquete.plan?.jefe;
  if (!jefe) return;
  const cat = datosCatalogo(paquete, jefe.id, jefe.at);
  const actual = typeof cat.entrada?.stats?.cuerpo === 'number' ? cat.entrada.stats.cuerpo : jefe.stats?.cuerpo;
  informe.jefe = { id: jefe.id, nombre: cat.entrada?.nombre ?? jefe.nombre ?? jefe.id, cuerpo_antes: actual ?? null, cuerpo_despues: actual ?? null };
  if (typeof actual !== 'number') { informe.avisos.push('No se pudo ajustar el cuerpo del jefe porque no tiene una cifra numérica.'); return; }
  const nuevo = Math.max(parametros.jefe_cuerpo_minimo, actual + parametros.jefe_cuerpo_por_heroe * (n - n0));
  const comparte = (paquete.quest?.monsters ?? []).some((m) => m.kind === jefe.id && !esJefe(paquete, m));
  if (cat.entrada?.stats && comparte) {
    informe.avisos.push('No se ha podido ajustar el cuerpo del jefe porque su figura la comparten otros monstruos.');
    return;
  }
  jefe.stats = { ...(jefe.stats ?? {}), cuerpo: nuevo };
  if (cat.entrada?.stats) cat.entrada.stats.cuerpo = nuevo;
  informe.jefe.cuerpo_despues = nuevo;
}

function frase(informe) {
  const partes = [];
  const q = informe.monstruos.quitados.length, a = informe.monstruos.anadidos.length;
  if (q) partes.push(`se ${q === 1 ? 'ha' : 'han'} quitado ${cantidad(q, 'monstruo')}`);
  if (a) partes.push(`se ${a === 1 ? 'ha' : 'han'} añadido ${cantidad(a, 'monstruo')}`);
  if (!q && !a) partes.push('no cambia el número de monstruos');
  if (informe.monstruos.faltan) partes.push(`faltan ${cantidad(informe.monstruos.faltan, 'monstruo')} por colocar`);
  if (informe.jefe && informe.jefe.cuerpo_antes !== informe.jefe.cuerpo_despues) partes.push(`el jefe queda con ${cantidad(informe.jefe.cuerpo_despues, 'punto')} de cuerpo`);
  if (informe.oro && informe.oro.antes !== informe.oro.despues) partes.push(`el oro ${informe.oro.despues < informe.oro.antes ? 'baja' : 'sube'} a ${informe.oro.despues}`);
  return `Misión pensada para ${cantidad(informe.pensada_para, 'héroe')}; con ${cantidad(informe.n, 'héroe')} ${partes.join(', ')}.`;
}

export function adaptarAlNumeroDeHeroes(paquete, n, opciones = {}) {
  const copia = structuredClone(paquete);
  // C1 (Horror Congelado): una misión «en solitario» pide crecer despacio (factor < 1); si no, con 4 héroes saldrían el cuádruple.
  const factorMision = ajustesDeMision(copia)?.factor;
  const parametros = { ...PARAMETROS_ADAPTACION,
    ...(Number.isFinite(factorMision) && factorMision >= 0 ? { factor: factorMision } : {}),
    ...(opciones.parametros ?? {}) };
  const n0 = pensadaPara(copia, parametros);
  const temprano = (motivo) => {
    const i = baseInforme(copia, n, n0, motivo);
    const p = protegidos(copia, parametros).size;
    Object.assign(i.monstruos, { protegidos: p, comunes_antes: i.monstruos.antes - p, comunes_despues: i.monstruos.antes - p, comunes_objetivo: i.monstruos.antes - p });
    return { paquete: copia, informe: i };
  };
  if (!Number.isInteger(n) || n < 1) return temprano('n_invalido');
  if (copia.plan?.app?.adaptacion_aplicada) return temprano('ya_adaptada');
  if (opciones.adaptar === false) return temprano('desactivada');
  if (ajustesDeMision(copia)?.desactivar === true) return temprano('desactivada_por_mision');
  if (n === n0) return temprano('igual');

  const prot = protegidos(copia, parametros), monstruos = copia.quest?.monsters ?? [];
  const comunes = monstruos.map((_, i) => i).filter((i) => !prot.has(i));
  const minimo = comunes.length ? Math.min(comunes.length, parametros.minimo_si_hay) : 0;
  const objetivo = Math.max(minimo, Math.floor(comunes.length * (1 + parametros.factor * (n / n0 - 1)) + 0.5));
  const informe = baseInforme(copia, n, n0);
  Object.assign(informe, { aplicada: true, cambio: n < n0 ? 'menos' : 'mas' });
  Object.assign(informe.monstruos, { protegidos: prot.size, comunes_antes: comunes.length, comunes_objetivo: objetivo });
  const origen = copia.quest?.stairs?.at ?? 'A1';
  if (n < n0) {
    const quedan = quitar(copia, comunes, objetivo, origen, informe);
    informe.monstruos.faltan = Math.max(0, quedan - objetivo);
    if (informe.monstruos.faltan) informe.monstruos.motivo_faltan = 'protegidos';
  } else anadir(copia, comunes, objetivo, parametros, informe);
  actualizarEnemigos(copia);
  adaptarJefe(copia, n, n0, parametros, informe);
  const oro = copia.plan?.recompensa?.oro;
  // El premio del libro de una misión en solitario no se multiplica por llevar compañía.
  if (typeof oro === 'number' && ajustesDeMision(copia)?.oro_fijo !== true) {
    const nuevo = Math.round(oro * n / n0);
    copia.plan.recompensa.oro = nuevo;
    informe.oro = { antes: oro, despues: nuevo };
  }
  informe.monstruos.despues = copia.quest?.monsters?.length ?? 0;
  informe.monstruos.comunes_despues = informe.monstruos.despues - prot.size;
  informe.resumen = frase(informe);
  copia.avisos = Array.isArray(copia.avisos) ? copia.avisos : [];
  copia.avisos.push(`Adaptada a ${cantidad(n, 'héroe')} (pensada para ${n0}): ${informe.resumen}`);
  copia.plan = copia.plan ?? {}; copia.plan.app = copia.plan.app ?? {};
  copia.plan.app.adaptacion_aplicada = structuredClone(informe);
  return { paquete: copia, informe };
}
