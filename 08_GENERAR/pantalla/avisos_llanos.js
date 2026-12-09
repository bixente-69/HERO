// Los avisos del generador están escritos para quien programa: aquí se pasan a lenguaje de jugador
// y se descartan los que no cambian nada en la mesa.

const TRADUCCIONES = [
  [/permiten enemigos en \d+ de \d+ salas/i, 'Algunas habitaciones quedan sin monstruos: no hay figuras para llenarlas todas.'],
  [/composici[oó]n no colocada|no hubo hueco f[ií]sico|no cupo/i, 'No han cabido en el tablero todas las figuras previstas.'],
  [/por encima del presupuesto/i, 'Esta misión puede ser más dura de lo normal.'],
  [/pide m[aá]s figuras de las/i, 'Algún monstruo necesita más figuras de las que trae la caja básica: usa otra parecida.'],
  [/ficha propia|ficha de jefe dise/i, 'El jefe tiene cifras nuevas que todavía no se han probado en la mesa.'],
];

const INTERNOS = /colocaci[oó]n no declarada|se infiere|ignorad[oa]|descartad[oa]|miniatura|cifras de h[eé]roe|ficha de jefe =|cifras completas|no existe en el cat[aá]logo|fichero|plantel|_/i;

export function avisosParaElJugador(avisos) {
  const salida = [];
  for (const aviso of Array.isArray(avisos) ? avisos : []) {
    const texto = typeof aviso === 'string' ? aviso : (aviso?.mensaje ?? aviso?.texto);
    if (!texto) continue;
    const traduccion = TRADUCCIONES.find(([patron]) => patron.test(texto));
    const llano = traduccion ? traduccion[1] : (INTERNOS.test(texto) ? null : texto);
    if (llano && !salida.includes(llano)) salida.push(llano);
  }
  return salida;
}
