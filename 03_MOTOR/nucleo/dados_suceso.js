// dados_suceso.js — los dados de un suceso de la misión que afectan a un héroe (27/12/2026): con «Tablero y tiro yo» los tiran los jugadores.
// Un suceso salta en mitad de una acción (andar, abrir una puerta, el turno de Zargon). Para no dejar nada a medias, la acción se suspende:
// el pendiente guarda cómo estaba la partida antes (`contexto.suspendido`) y, con los dados en la mano, la acción se repite entera desde
// ahí con ellos (nucleo.js, `reanudar`). Así las tres formas de jugar recorren el mismo camino y dan el mismo resultado.
// Lo de Zargon y sus monstruos (cuántos aparecen, cuánto avanza la bola de piedra, a quién ataca) lo sigue tirando la app.
import { debePedirTirada } from './tiradas.js';
import { tirarDadoCombate, tirarDadoMovimiento } from './rng.js';

/** Sale de la acción en curso cuando faltan unos dados que tienen que tirar los jugadores. */
export class FaltanDados extends Error {
  constructor(peticion) {
    super('Faltan los dados de un suceso');
    this.name = 'FaltanDados';
    this.peticion = peticion;
  }
}

/** Los sucesos de Zargon (su turno, un monstruo que se transforma) los tira la app. */
const DE_ZARGON = new Set(['turno_zargon', 'derrotar']);

/**
 * Tira `cantidad` dados del tipo dado para esa figura y devuelve sus caras. Si los tira la mesa y aún no se han dado, suspende la acción.
 * `suceso`: el momento de la misión que los pide ({ id, titulo, texto, cuando }).
 */
export function tirarDeSuceso(ctx, figura, dado, cantidad, suceso = null) {
  if (!(cantidad > 0)) return [];
  const { estado } = ctx;
  const enJuego = estado.fin == null && estado.mision?.estado === 'en_curso';
  const dados = { [dado]: cantidad };
  if (enJuego && figura && !DE_ZARGON.has(suceso?.cuando?.tipo) && debePedirTirada(ctx, figura.id, dados)) {
    const dada = ctx.dadosDados?.shift();
    if (dada) {
      // Deshacer no hace retroceder los dados de la app (A8s): lo que tire después sigue desde donde iba.
      estado.rng.contador = Math.max(estado.rng.contador ?? 0, dada.contador ?? 0);
      return dada.dados.map((d) => d.resultado);
    }
    if (ctx.dadosAuto !== true) throw new FaltanDados({ actor: figura.id, dados, suceso });
  }
  const tirar = dado === 'combate' ? tirarDadoCombate : tirarDadoMovimiento;
  return Array.from({ length: cantidad }, () => tirar(estado.rng).resultado);
}
