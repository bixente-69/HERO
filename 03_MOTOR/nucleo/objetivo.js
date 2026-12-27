import { casillasDePieza, parseCasilla } from './coordenadas.js';
import { enDestinoDeSalida, salidaCerrada } from './escalera.js';
import { esAliadoDeMision } from './turno.js';
import { progresoDeTransporte } from './carga.js';

export const TIPOS_DE_OBJETIVO_INTERPRETADOS = Object.freeze([
  'matar_jefe', 'limpiar', 'escoltar', 'rescatar', 'hallazgo', 'huir',
]); // pendiente de confirmar

export const LOS_SECUNDARIOS_CONDICIONAN_LA_VICTORIA = false; // pendiente de confirmar

const PALABRAS_DE_HALLAZGO = ['artefacto', 'recoger', 'recoge', 'encontrar', 'encuentra', 'hallar', 'halla', 'objeto', 'tesoro'];

function normalizarTexto(texto) {
  return typeof texto === 'string'
    ? texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/_/g, ' ')
    : '';
}

export function esObjetivoDeHallazgo(objetivo) {
  const texto = `${normalizarTexto(objetivo?.tipo)} ${normalizarTexto(objetivo?.descripcion)}`;
  return PALABRAS_DE_HALLAZGO.some((palabra) => texto.includes(palabra));
}

function aliadoVisible(estado) {
  return (estado?.figuras ?? []).find((f) => (
    esAliadoDeMision(f) && f.vivo !== false && f.oculto !== true && f.pos != null
  ));
}

function casillasDestino(estado, objetivo) {
  if (objetivo.tipo === 'rescatar') {
    const escalera = estado?.tablero?.escalera ? casillasDePieza(estado.tablero.escalera) : [];
    const salida = estado?.tablero?.salida?.pos ? [estado.tablero.salida.pos] : [];
    return [...escalera, ...salida];
  }
  const donde = objetivo.donde == null ? [] : (Array.isArray(objetivo.donde) ? objetivo.donde : [objetivo.donde]);
  return donde;
}

function aliadoEnDestino(estado, objetivo, aliado = aliadoVisible(estado)) {
  if (!aliado) return false;
  const destino = new Set(casillasDestino(estado, objetivo));
  if (salidaCerrada(estado)) destino.delete(estado.tablero.salida.pos); // 27/12/2026: por la puerta sellada o por abrir tampoco sale el aliado
  return casillasDePieza(aliado).some((casilla) => destino.has(casilla));
}

function distanciaAlDestino(estado, objetivo, aliado) {
  const origen = parseCasilla(aliado?.pos);
  if (!origen) return undefined;
  const distancias = casillasDestino(estado, objetivo).map(parseCasilla).filter(Boolean).map(
    (destino) => Math.abs(origen.c - destino.c) + Math.abs(origen.r - destino.r)
  );
  return distancias.length > 0 ? Math.min(...distancias) : undefined;
}

export function progresoDeObjetivo(estado, objetivo) {
  if (!objetivo || typeof objetivo !== 'object') return null;
  // Campo misión 4: objetivo de transporte (arcones a la escalera) = piezas sacadas sobre las que hay que llevar.
  if (objetivo.transporte?.pieza) return progresoDeTransporte(estado, objetivo);
  if (objetivo.tipo === 'matar_jefe') {
    const jefe = (estado?.figuras ?? []).find((f) => f?.jefe === true);
    return { hecho: jefe?.vivo === false ? 1 : 0, total: 1 };
  }
  if (objetivo.tipo === 'limpiar') {
    const ids = Array.isArray(objetivo.monstruos) ? objetivo.monstruos : [];
    const porId = new Map((estado?.figuras ?? []).map((f) => [f?.id, f]));
    return { hecho: ids.filter((id) => !porId.has(id) || porId.get(id)?.vivo === false).length, total: ids.length };
  }
  if (objetivo.tipo === 'escoltar') {
    const aliado = aliadoVisible(estado);
    const progreso = { hecho: aliadoEnDestino(estado, objetivo, aliado) ? 1 : 0, total: 1 };
    const distancia = distanciaAlDestino(estado, objetivo, aliado);
    if (distancia !== undefined) progreso.distancia = distancia;
    return progreso;
  }
  if (objetivo.tipo === 'rescatar') {
    const aliado = aliadoVisible(estado);
    return { hecho: (aliado ? 1 : 0) + (aliadoEnDestino(estado, objetivo, aliado) ? 1 : 0), total: 2 };
  }
  if (objetivo.tipo === 'huir') {
    const haEscapado = (estado?.figuras ?? []).some((f) => (
      f?.bando === 'heroe'
      && f.vivo !== false
      && (f.fuera === 'salio' || enDestinoDeSalida(estado, f))
    ));
    return { hecho: haEscapado ? 1 : 0, total: 1 };
  }
  if (esObjetivoDeHallazgo(objetivo)) {
    return { hecho: objetivo.cumplido === true ? 1 : 0, total: 1 };
  }
  return null;
}
