import {
  casillasDePieza,
  nombreCasilla,
  ORDEN_DIRECCIONES,
  parseCasilla,
  vecina,
} from '../nucleo/coordenadas.js';
import { hechizosDeMonstruo } from '../nueva_partida.js';
import { infoGeometria, puedePasar, salaDe } from '../geometria/geometria.js';
import { ajustarRecienLlegado } from '../nucleo/ajustes_monstruos.js';

export const tipo = 'colocar_monstruo';
export const tanda = 'A3c';

const MOTIVOS = ['errante', 'notas', 'refuerzo'];

function enteroNoNegativo(valor) {
  return Number.isInteger(valor) && valor >= 0;
}

function perfilEntrada(entrada) {
  if (!entrada || typeof entrada !== 'object') return null;
  if (!entrada.stats || typeof entrada.stats !== 'object') return null;
  // Caballero No Muerto (Telor 12): «sin Puntos de Cuerpo» (cuerpo null en su ficha) cae al primer golpe.
  const stats = entrada.stats.cuerpo === null ? { ...entrada.stats, cuerpo: 1 } : entrada.stats;
  if (entrada.w !== undefined && (!Number.isInteger(entrada.w) || entrada.w < 1)) return null;
  if (entrada.h !== undefined && (!Number.isInteger(entrada.h) || entrada.h < 1)) return null;
  if (![
    stats.cuerpo,
    stats.ataque,
    stats.defensa,
    stats.movimiento,
  ].every(enteroNoNegativo)) return null;

  return {
    stats,
    w: Number.isInteger(entrada.w) && entrada.w > 0 ? entrada.w : 1,
    h: Number.isInteger(entrada.h) && entrada.h > 0 ? entrada.h : 1,
  };
}

function motivoDe(accion) {
  if (accion?.motivo !== undefined) return accion.motivo;
  return accion?.junto_a !== undefined ? 'errante' : 'notas';
}

function compararFilaColumna(a, b) {
  const pa = parseCasilla(a);
  const pb = parseCasilla(b);
  return pa.r - pb.r || pa.c - pb.c;
}

function huellaEnTablero(estado, pos, w, h) {
  const origen = parseCasilla(pos);
  if (!origen) return null;
  const info = infoGeometria(estado.datos.geometria);
  const casillas = [];
  let fuera = false;

  for (let r = origen.r; r < origen.r + h; r++) {
    for (let c = origen.c; c < origen.c + w; c++) {
      if (!info.dentroDelTablero({ c, r })) {
        fuera = true;
      } else {
        casillas.push(nombreCasilla(c, r));
      }
    }
  }

  return { casillas, fuera };
}

function algunaCoincide(casillas, piezas, soloVivas = false) {
  for (const pieza of piezas ?? []) {
    if (soloVivas && (pieza?.vivo === false || !pieza?.pos)) continue;
    for (const ocupada of casillasDePieza(pieza ?? {})) {
      if (casillas.includes(ocupada)) return true;
    }
  }
  return false;
}

function motivoHuellaInvalida(estado, pos, w, h) {
  const huella = huellaEnTablero(estado, pos, w, h);
  if (!huella) return 'objetivo_invalido';

  if (algunaCoincide(huella.casillas, estado.figuras, true)) {
    return 'casilla_ocupada';
  }
  if (
    huella.fuera
    || algunaCoincide(huella.casillas, estado.tablero?.muebles)
    || algunaCoincide(huella.casillas, estado.tablero?.casillas_bloqueadas)
  ) {
    return 'camino_bloqueado';
  }
  return null;
}

function mismaZona(estado, buscador, casilla) {
  const geom = estado.datos.geometria;
  const salaBuscador = salaDe(geom, buscador.pos);
  if (salaBuscador !== null) return salaDe(geom, casilla) === salaBuscador;
  return infoGeometria(geom).esPasillo(casilla);
}

function distanciasDesde(estado, origen) {
  const distancias = new Map([[origen, 0]]);
  const cola = [origen];
  let indice = 0;

  while (indice < cola.length) {
    const actual = cola[indice++];
    const distancia = distancias.get(actual);
    for (const direccion of ORDEN_DIRECCIONES) {
      const siguiente = vecina(actual, direccion);
      if (!siguiente || distancias.has(siguiente)) continue;
      if (!puedePasar(estado, actual, siguiente, { figuras: false }).permitido) continue;
      distancias.set(siguiente, distancia + 1);
      cola.push(siguiente);
    }
  }

  return distancias;
}

function distanciaManhattan(a, b) {
  const pa = parseCasilla(a);
  const pb = parseCasilla(b);
  return Math.abs(pa.c - pb.c) + Math.abs(pa.r - pb.r);
}

function candidatasErrante(estado, buscador, w, h) {
  const info = infoGeometria(estado.datos.geometria);
  const distancias = distanciasDesde(estado, buscador.pos);
  const alcanzables = [];
  const noAlcanzables = [];

  for (let r = 1; r <= info.rows; r++) {
    for (let c = 1; c <= info.cols; c++) {
      const pos = nombreCasilla(c, r);
      if (!mismaZona(estado, buscador, pos)) continue;
      if (motivoHuellaInvalida(estado, pos, w, h) !== null) continue;

      if (distancias.has(pos)) {
        alcanzables.push({ pos, distancia: distancias.get(pos) });
      } else {
        noAlcanzables.push({
          pos,
          distancia: distanciaManhattan(buscador.pos, pos),
        });
      }
    }
  }

  const comparar = (a, b) => (
    a.distancia - b.distancia || compararFilaColumna(a.pos, b.pos)
  );
  alcanzables.sort(comparar);
  noAlcanzables.sort(comparar);
  return { alcanzables, noAlcanzables };
}

function candidatasMinimas(estado, buscador, w, h) {
  const { alcanzables, noAlcanzables } = candidatasErrante(estado, buscador, w, h);
  const grupo = alcanzables.length > 0 ? alcanzables : noAlcanzables;
  if (grupo.length === 0) return [];
  const minima = grupo[0].distancia;
  return grupo.filter((item) => item.distancia === minima).map((item) => item.pos);
}

function buscadorValido(estado, id) {
  const figura = estado.figuras?.find((candidata) => candidata?.id === id);
  if (!figura) return { figura: null, motivo: 'no_encontrado' };
  if (
    (figura.bando !== 'heroe' && figura.bando !== 'aliado')
    || figura.vivo === false
    || !figura.pos
  ) {
    return { figura: null, motivo: 'objetivo_invalido' };
  }
  return { figura, motivo: null };
}

function siguienteId(figuras) {
  let mayor = 0;
  for (const figura of figuras ?? []) {
    const coincidencia = /^m(\d+)$/.exec(figura?.id ?? '');
    if (coincidencia) mayor = Math.max(mayor, Number(coincidencia[1]));
  }
  return `m${mayor + 1}`;
}

function miniaturaDisponible(estado, ref, entrada) {
  const reutilizable = estado.figuras.find(
    // 24/12/2026: no se reutiliza a los que la misión puso al empezar: cuentan para el objetivo y para sus sucesos.
    (figura) => figura?.ref === ref && figura.vivo === false && figura.bando === 'monstruo' && figura.pos_inicial == null
  ) ?? null;
  return { reutilizable };
}

export function aplicar(ctx, accion) {
  if (accion.actor !== 'zargon' && accion.actor !== 'sistema') {
    ctx.rechazar('no_permitido_a_figura');
  }
  if (ctx.estado.turno.fase !== 'heroes' && ctx.estado.turno.fase !== 'zargon') {
    ctx.rechazar('fuera_de_fase');
  }

  const entrada = ctx.catalogo(accion.ref);
  if (!entrada) ctx.rechazar('no_encontrado');
  const perfil = perfilEntrada(entrada);
  if (!perfil) ctx.rechazar('objetivo_invalido');

  const motivo = motivoDe(accion);
  if (!MOTIVOS.includes(motivo)) ctx.rechazar('objetivo_invalido');
  if (motivo === 'errante' && accion.junto_a === undefined) {
    ctx.rechazar('objetivo_invalido');
  }
  if ((motivo === 'notas' || motivo === 'refuerzo') && accion.pos === undefined) {
    ctx.rechazar('objetivo_invalido');
  }

  let buscador = null;
  if (motivo === 'errante') {
    const resultado = buscadorValido(ctx.estado, accion.junto_a);
    if (resultado.motivo) ctx.rechazar(resultado.motivo);
    buscador = resultado.figura;
  }

  const disponibilidad = miniaturaDisponible(ctx.estado, accion.ref, entrada);

  const w = disponibilidad.reutilizable?.w ?? perfil.w;
  const h = disponibilidad.reutilizable?.h ?? perfil.h;
  let pos = accion.pos;

  if (pos !== undefined) {
    const rechazo = motivoHuellaInvalida(ctx.estado, pos, w, h);
    if (rechazo) ctx.rechazar(rechazo);
  }

  if (motivo === 'errante') {
    const minimas = candidatasMinimas(ctx.estado, buscador, w, h);
    if (minimas.length === 0) ctx.rechazar('camino_bloqueado');
    if (pos === undefined) pos = minimas[0];
    else if (!minimas.includes(pos)) ctx.rechazar('objetivo_invalido');
  }

  let monstruo = disponibilidad.reutilizable;
  if (monstruo) {
    monstruo.vivo = true;
    monstruo.pos = pos;
    if (!enteroNoNegativo(monstruo.pc_max)) monstruo.pc_max = perfil.stats.cuerpo;
    monstruo.pc = monstruo.pc_max;
    monstruo.fichas_calavera = 0;
    if (Array.isArray(monstruo.estados)) monstruo.estados = [];
  } else {
    monstruo = {
      id: siguienteId(ctx.estado.figuras),
      bando: 'monstruo',
      ref: accion.ref,
      pos,
      w,
      h,
      pc: perfil.stats.cuerpo,
      pc_max: perfil.stats.cuerpo,
      ataque_dados: perfil.stats.ataque,
      defensa_dados: perfil.stats.defensa,
      movimiento: perfil.stats.movimiento,
      vivo: true,
      oculto: false,
      en_foso: false,
    };
    if (enteroNoNegativo(perfil.stats.mente)) monstruo.pm = perfil.stats.mente;
    const hechizos = hechizosDeMonstruo({ catalogo: ctx.estado.datos?.catalogo }, entrada);
    if (hechizos.length > 0) monstruo.hechizos = hechizos;
    ctx.estado.figuras.push(monstruo);
  }

  ajustarRecienLlegado(ctx.estado, monstruo);

  const aparicion = {
    tipo: 'monstruo_aparece',
    monstruo: monstruo.id,
    ref: accion.ref,
    pos,
    motivo,
  };
  if (accion.junto_a !== undefined) aparicion.junto_a = accion.junto_a;
  ctx.emitir(aparicion);
  ctx.emitir({
    tipo: 'elemento_colocado',
    clase: 'monstruo',
    id: monstruo.id,
    ref: accion.ref,
    pos,
    w,
    h,
    motivo: 'aparicion',
  });
}

export function plantillas(_estado, _actor) {
  return [];
}

export function objetivos(estado, accion) {
  if (!estado || !accion || motivoDe(accion) !== 'errante') return [];
  if (accion.actor !== 'zargon' && accion.actor !== 'sistema') return [];
  if (estado.fin != null || estado.pendiente != null) return [];
  if (estado.turno?.fase !== 'heroes' && estado.turno?.fase !== 'zargon') return [];

  const catalogos = estado.datos?.catalogo;
  let entrada = null;
  if (catalogos && typeof catalogos === 'object') {
    for (const nombre of Object.keys(catalogos).sort()) {
      if (nombre === 'efectos_motor') continue;
      if (catalogos[nombre]?.[accion.ref] != null) {
        entrada = catalogos[nombre][accion.ref];
        break;
      }
    }
  }
  const perfil = perfilEntrada(entrada);
  if (!perfil) return [];
  const resultado = buscadorValido(estado, accion.junto_a);
  if (resultado.motivo) return [];

  const disponibilidad = miniaturaDisponible(estado, accion.ref, entrada);
  if (disponibilidad.agotada) return [];
  const w = disponibilidad.reutilizable?.w ?? perfil.w;
  const h = disponibilidad.reutilizable?.h ?? perfil.h;
  return candidatasMinimas(estado, resultado.figura, w, h);
}
