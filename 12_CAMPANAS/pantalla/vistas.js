/**
 * 12_CAMPANAS/pantalla/vistas.js
 * Enrutador de las pantallas de campañas (A8g). Convierte el subcamino del hash en una vista:
 *   ''                              → lista de campañas
 *   <campana>                       → portada de una campaña
 *   libro/<id>                      → libro de la campaña
 *   libro/<id>/fin | pueblo | final → fin de misión, pueblo, final
 *   libro/<id>/heroe/<personaje>    → hoja de un héroe
 */
import { dibujarLista } from './lista_vista.js';
import { dibujarPortada } from './portada_vista.js';
import { dibujarLibro } from './libro_vista.js';
import { dibujarHeroe } from './heroe_vista.js';
import { dibujarFin } from './fin_vista.js';
import { dibujarPueblo } from './pueblo_vista.js';
import { dibujarFinal } from './final_vista.js';

const segmento = (valor) => {
  try { return decodeURIComponent(valor); } catch (_) { return valor; }
};

/** Interpreta el subcamino y devuelve { vista, parametros }. Nunca lanza. */
export function interpretarRuta(sub) {
  const texto = typeof sub === 'string' ? sub.replace(/^\/+|\/+$/g, '') : '';
  const partes = texto ? texto.split('/').filter(Boolean).map(segmento) : [];
  if (partes.length === 0) return { vista: 'lista', parametros: {} };
  if (partes[0] === 'libro' && partes[1]) {
    const libro = partes[1];
    const resto = partes[2] ?? '';
    if (resto === 'fin') return { vista: 'fin', parametros: { libro } };
    if (resto === 'pueblo') return { vista: 'pueblo', parametros: { libro } };
    if (resto === 'final') return { vista: 'final', parametros: { libro } };
    if (resto === 'heroe' && partes[3]) return { vista: 'heroe', parametros: { libro, personaje: partes[3] } };
    return { vista: 'libro', parametros: { libro } };
  }
  if (partes[0] === 'libro') return { vista: 'lista', parametros: {} };
  return { vista: 'portada', parametros: { campana: partes[0] } };
}

const VISTAS = {
  lista: dibujarLista,
  portada: dibujarPortada,
  libro: dibujarLibro,
  heroe: dibujarHeroe,
  fin: dibujarFin,
  pueblo: dibujarPueblo,
  final: dibujarFinal,
};

function mensaje(raiz, texto) {
  const doc = raiz?.ownerDocument ?? globalThis.document;
  const div = doc.createElement('div');
  div.setAttribute('data-campanas', 'raiz');
  const h1 = doc.createElement('h1');
  h1.textContent = 'Campañas';
  const p = doc.createElement('p');
  p.textContent = texto;
  div.append(h1, p);
  raiz.replaceChildren(div);
  return { desmontar() { raiz.replaceChildren(); } };
}

export function dibujar(sub, raiz, ctx, controlador) {
  if (!controlador) return mensaje(raiz, 'Cargando…');
  const doc = raiz?.ownerDocument ?? globalThis.document;
  const { vista, parametros } = interpretarRuta(sub);
  const navegar = (destino, subruta) => {
    const argumentos = typeof subruta === 'string' ? { sub: subruta } : (subruta ?? undefined);
    return ctx?.navegar?.(destino, argumentos);
  };
  const dibujarVista = VISTAS[vista] ?? dibujarLista;
  try {
    return dibujarVista(raiz, { doc, controlador, ctx, navegar, parametros })
      ?? { desmontar() { raiz.replaceChildren(); } };
  } catch (_) {
    return mensaje(raiz, 'No se ha podido abrir esta pantalla. Vuelve a Campañas e inténtalo de nuevo.');
  }
}
