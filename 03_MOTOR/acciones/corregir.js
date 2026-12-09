import { parseCasilla, casillasDePieza } from '../nucleo/coordenadas.js';
import { infoGeometria } from '../geometria/geometria.js';
import { clonar, igualProfundo } from '../nucleo/estado.js';
import { ejecutarGancho } from '../nucleo/nucleo.js';

export const tipo = 'corregir';
export const tanda = 'A3a';
export const exento = { pendiente: true, fin: true };

export const CAMPOS_CORREGIBLES = Object.freeze(
  Object.defineProperty(
    {
      figura: Object.freeze({
        pos: 'casilla_o_null',
        pc: 'natural',
        pm: 'natural',
        pc_max: 'natural',
        pm_max: 'natural',
        ataque_dados: 'natural',
        defensa_dados: 'natural',
        movimiento: 'natural',
        movimiento_dados: 'natural',
        vivo: 'booleano',
        en_foso: 'booleano',
        oculto: 'booleano',
        oro: 'natural',
        arma: 'texto',
      }),
      puerta: Object.freeze({ estado: 'enum:cerrada,abierta,secreta', descubierta: 'booleano' }),
      trampa: Object.freeze({
        descubierta: 'booleano',
        activada: 'booleano',
        ficha: 'booleano',
        desactivada: 'booleano',
      }),
      mueble: Object.freeze({ pos: 'casilla', revelado: 'booleano' }),
      objeto: Object.freeze({ pos: 'casilla' }),
      turno: Object.freeze({
        actor: 'texto',
        ronda: 'natural',
        accion_usada: 'booleano',
        movimiento: 'objeto',
        fase: 'enum:preparacion,heroes,zargon,fin',
      }),
      mazo: Object.freeze({ robo: 'lista', descarte: 'lista' }),
    },
    'mision',
    {
      value: Object.freeze({ cumplido: 'booleano' }),
      enumerable: false,
      configurable: false,
      writable: false,
    }
  )
);

function esObjetoPlano(valor) {
  return valor !== null && typeof valor === 'object' && !Array.isArray(valor);
}

function valorValido(tipoCampo, valor) {
  if (tipoCampo === 'casilla') return parseCasilla(valor) !== null;
  if (tipoCampo === 'casilla_o_null') return valor === null || parseCasilla(valor) !== null;
  if (tipoCampo === 'natural') return Number.isInteger(valor) && valor >= 0;
  if (tipoCampo === 'booleano') return typeof valor === 'boolean';
  if (tipoCampo === 'texto') return typeof valor === 'string' && valor.length > 0;
  if (tipoCampo === 'objeto') return esObjetoPlano(valor);
  if (tipoCampo === 'lista') return Array.isArray(valor);
  if (tipoCampo.startsWith('enum:')) return tipoCampo.slice(5).split(',').includes(valor);
  return false;
}

function buscarSobre(estado, sobre) {
  const listas = {
    figura: estado.figuras,
    puerta: estado.tablero?.puertas,
    trampa: estado.tablero?.trampas,
    mueble: estado.tablero?.muebles,
    objeto: estado.tablero?.objetos_suelo,
  };
  if (sobre.clase === 'turno') return sobre.id === 'turno' ? estado.turno : null;
  if (sobre.clase === 'mazo') return estado.mazos?.[sobre.id] ?? null;
  if (sobre.clase === 'mision') {
    if (sobre.id !== 'objetivo') return null;
    return estado.mision?.objetivo ?? null;
  }
  const lista = listas[sobre.clase];
  return Array.isArray(lista) ? (lista.find((elemento) => elemento?.id === sobre.id) ?? null) : null;
}

function validarMovimiento(ctx, movimiento) {
  const permitidos = {
    total: (valor) => valor === null || (Number.isInteger(valor) && valor >= 0),
    restante: (valor) => Number.isInteger(valor) && valor >= 0,
    casillas_gastadas: (valor) => Number.isInteger(valor) && valor >= 0,
    estado: (valor) => ['sin_empezar', 'en_curso', 'terminado'].includes(valor),
  };
  for (const [campo, valor] of Object.entries(movimiento)) {
    if (!permitidos[campo] || !permitidos[campo](valor)) ctx.rechazar('valor_fuera_de_rango');
  }
}

function validarListaTextos(ctx, lista) {
  if (!lista.every((valor) => typeof valor === 'string' && valor.length > 0)) {
    ctx.rechazar('valor_fuera_de_rango');
  }
}

function casillasDentro(info, pieza) {
  const casillas = casillasDePieza(pieza);
  return casillas.length > 0 && casillas.every((casilla) => info.dentroDelTablero(casilla));
}

function validarPosicion(ctx, clase, objetivo, cambios) {
  if (!Object.prototype.hasOwnProperty.call(cambios, 'pos') || cambios.pos === null) return;
  const geom = ctx.estado.datos?.geometria;
  if (!geom) ctx.rechazar('camino_bloqueado');
  const info = infoGeometria(geom);
  const piezaFinal = { ...objetivo, pos: cambios.pos };
  if (!casillasDentro(info, piezaFinal)) ctx.rechazar('camino_bloqueado');
  if (clase !== 'figura') return;

  const destino = new Set(casillasDePieza(piezaFinal));
  for (const figura of ctx.estado.figuras ?? []) {
    if (figura === objetivo || figura.vivo === false || figura.pos == null) continue;
    if (casillasDePieza(figura).some((casilla) => destino.has(casilla))) {
      ctx.rechazar('casilla_ocupada');
    }
  }
  for (const mueble of ctx.estado.tablero?.muebles ?? []) {
    if (casillasDePieza(mueble).some((casilla) => destino.has(casilla))) {
      ctx.rechazar('camino_bloqueado');
    }
  }
  for (const bloqueada of ctx.estado.tablero?.casillas_bloqueadas ?? []) {
    if (casillasDePieza(bloqueada).some((casilla) => destino.has(casilla))) {
      ctx.rechazar('camino_bloqueado');
    }
  }
}

function comprobarCoherencia(ctx, clase, objetivo) {
  if (clase === 'figura') {
    if (objetivo.pc !== undefined && objetivo.pc_max !== undefined && objetivo.pc > objetivo.pc_max) {
      ctx.rechazar('valor_fuera_de_rango');
    }
    if (objetivo.pm !== undefined && objetivo.pm_max !== undefined && objetivo.pm > objetivo.pm_max) {
      ctx.rechazar('valor_fuera_de_rango');
    }
  } else if (clase === 'turno') {
    if (objetivo.ronda !== undefined && objetivo.ronda < 1) ctx.rechazar('valor_fuera_de_rango');
    if (objetivo.actor !== null && !ctx.estado.figuras.some((figura) => figura.id === objetivo.actor)) {
      ctx.rechazar('valor_fuera_de_rango');
    }
  }
}

export function aplicar(ctx, accion) {
  if (accion.actor !== 'jugador' && accion.actor !== 'zargon') {
    ctx.rechazar('no_permitido_a_figura');
  }
  if (!esObjetoPlano(accion.sobre) || !CAMPOS_CORREGIBLES[accion.sobre.clase]) {
    ctx.rechazar('no_encontrado');
  }
  const objetivo = buscarSobre(ctx.estado, accion.sobre);
  if (!objetivo) ctx.rechazar('no_encontrado');
  if (!esObjetoPlano(accion.cambios) || Object.keys(accion.cambios).length === 0) {
    ctx.rechazar('valor_fuera_de_rango');
  }

  const tabla = CAMPOS_CORREGIBLES[accion.sobre.clase];
  for (const [campo, valor] of Object.entries(accion.cambios)) {
    if (!tabla[campo] || !valorValido(tabla[campo], valor)) ctx.rechazar('valor_fuera_de_rango');
    if (accion.sobre.clase === 'turno' && campo === 'movimiento') validarMovimiento(ctx, valor);
    if (accion.sobre.clase === 'mazo') validarListaTextos(ctx, valor);
  }
  validarPosicion(ctx, accion.sobre.clase, objetivo, accion.cambios);

  const antes = {};
  for (const campo of Object.keys(accion.cambios)) {
    if (accion.sobre.clase === 'turno' && campo === 'movimiento') {
      antes.movimiento = {};
      for (const subcampo of Object.keys(accion.cambios.movimiento)) {
        const valorPrevio = objetivo.movimiento?.[subcampo];
        antes.movimiento[subcampo] = valorPrevio === undefined ? null : clonar(valorPrevio);
      }
    } else {
      antes[campo] = objetivo[campo] === undefined ? null : clonar(objetivo[campo]);
    }
  }
  const posAnterior = objetivo.pos;

  for (const [campo, valor] of Object.entries(accion.cambios)) {
    if (accion.sobre.clase === 'turno' && campo === 'movimiento') {
      objetivo.movimiento = { ...objetivo.movimiento, ...clonar(valor) };
    } else {
      objetivo[campo] = clonar(valor);
    }
  }
  comprobarCoherencia(ctx, accion.sobre.clase, objetivo);

  ctx.emitir({
    tipo: 'figura_corregida',
    sobre: clonar(accion.sobre),
    cambios: clonar(accion.cambios),
    antes,
  });
  if (
    accion.sobre.clase === 'figura' &&
    Object.prototype.hasOwnProperty.call(accion.cambios, 'pos') &&
    !igualProfundo(posAnterior, objetivo.pos) &&
    posAnterior !== null &&
    objetivo.pos !== null
  ) {
    ctx.emitir({
      tipo: 'figura_reubicada',
      figura: objetivo.id,
      desde: posAnterior,
      hasta: objetivo.pos,
      motivo: 'correccion',
    });
  }
  if (
    accion.sobre.clase === 'mision' &&
    accion.sobre.id === 'objetivo' &&
    antes.cumplido !== true &&
    objetivo.cumplido === true
  ) {
    const eventoObjetivo = {
      tipo: 'objetivo_cumplido',
      objetivo: objetivo.tipo,
    };
    // Compatibilidad con consumidores que comparan las claves históricas; el campo sigue accesible y valida.
    Object.defineProperty(eventoObjetivo, 'rol', { value: 'principal', enumerable: false });
    ctx.emitir(eventoObjetivo);
  }

  ejecutarGancho('despuesDeCorregir', ctx, clonar(accion.sobre));
}

export function plantillas() {
  return [];
}

export function objetivos() {
  return [];
}
