// solo_pantalla.js — qué misiones se pueden jugar en «Solo pantalla» (sin tablero en la mesa) y qué ajustes lleva cada modo.
// Las de EN_CONSTRUCCION tienen reglas propias que la app todavía no aplica sola: con el tablero las aplicáis vosotros.
// Al programar las reglas de una misión, se quita de la lista. El objetivo es dejarla vacía.
const mision = (libro, ...numeros) => numeros.map((n) => `${libro}_mision_${String(n).padStart(2, '0')}`);

export const EN_CONSTRUCCION = Object.freeze([
  ...mision('cripta', 2, 5),
  ...mision('luna', 2, 4, 5, 9),
  ...mision('maga', 2, 4, 5, 6, 7, 10),
  ...mision('retorno', 5, 6, 10),
  ...mision('telor', 4, 9, 12),
  ...mision('tormento', 3, 5, 11),
]);

/** ¿Se puede EMPEZAR en «Solo pantalla»? Las partidas ya empezadas no lo miran. */
export const seJuegaSoloEnPantalla = (id) => !EN_CONSTRUCCION.includes(id);

/** Los ajustes de partida de cada opción de «¿Cómo vais a jugar?». */
export const ajustesDeModo = (modo) => (modo === 'pantalla' ? { dados_heroes: 'app', tablero: 'pantalla' } : { dados_heroes: modo });
