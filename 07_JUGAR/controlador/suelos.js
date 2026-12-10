// C1: suelos especiales de una misión (hielo, ríos, toboganes…). Sirve para cualquier campaña.
// Datos: paquete.plan.suelos = [{ tipo, casillas, tras?, fondo? }] y paquete.plan.fondos = { sala: [claves], pasillo: [claves] }.
//  · tras: id de un suceso; el suelo no se enseña hasta que ocurre (en el juego de mesa la ficha se pone al pisarlo).
//  · fondo: clave de la ilustración que usan las animaciones cuando alguien está sobre ese suelo.

export const NOMBRES_SUELO = {
  rio: 'Río helado (cuesta el doble cruzarlo)',
  resbaladizo: 'Hielo resbaladizo',
  tobogan: 'Tobogán de hielo',
  boveda: 'Bóveda de hielo (el frío hace daño)',
  niebla: 'Niebla viviente',
  cornisa: 'Cornisa junto a una grieta',
  abismo: 'Abismo sin fondo',
  cripta: 'Cripta congelada',
  jaula: 'Sala de la jaula',
  sede: 'Sede del Poder',
  tesoro: 'Guarida con tesoros',
  cueva: 'Cueva de hielo',
  cetro: 'Sala del Cetro',
  tunel: 'Boca de túnel (sales por otra)',
  taberna: 'Suelo de la taberna',
  trono: 'Guarida del dragón',
  escalones: 'Escalones de piedra',
  acantilado: 'Pasillo del acantilado',
  forja: 'Forja de los Enanos',
  terror: 'Nube de Terror',
  canal: 'Canal de agua',
  escondite: 'Escondite',
  plaza: 'Plaza adoquinada',
  arenas: 'Arenas movedizas',
  losas: 'Losas hundidas',
  alfombra: 'Alfombra del Sanctasanctórum',
  arena: 'Arena de combate',
};

// Fondos de las animaciones para las misiones que no traen los suyos (misiones generadas y campañas propias).
export const FONDOS_GENERALES = {
  sala: ['escena.mazmorra.suelo_sala_a', 'escena.mazmorra.suelo_sala_b'],
  pasillo: ['escena.mazmorra.suelo_pasillo'],
};

function zonasVisibles(paquete, estado) {
  const hechos = new Set(estado?.mision?.momentos_hechos ?? []);
  return (paquete?.plan?.suelos ?? []).filter((z) => z && NOMBRES_SUELO[z.tipo] && (!z.tras || hechos.has(z.tras)));
}

/** Casilla → zona de suelo que se ve ahora mismo. Si dos zonas se pisan, manda la última de la lista. */
function zonasPorCasilla(paquete, estado) {
  const salida = new Map();
  for (const zona of zonasVisibles(paquete, estado)) {
    for (const casilla of zona.casillas ?? []) salida.set(casilla, zona);
  }
  return salida;
}

export function suelosVisibles(paquete, estado) {
  return new Map([...zonasPorCasilla(paquete, estado)].map(([casilla, zona]) => [casilla, zona.tipo]));
}

/**
 * Losetas del libro que se ven ahora: casilla → { clave, x, y, ancho, alto }. La loseta es un dibujo de ancho × alto casillas
 * puesto con su esquina en `at` (sin `at`, se repite desde A1); x, y dicen qué trozo le toca a esa casilla.
 */
export function losetasVisibles(paquete, estado) {
  const salida = new Map();
  const partes = (casilla) => /^([A-Z])(\d+)$/.exec(String(casilla ?? ''));
  const resto = (a, b) => ((a % b) + b) % b;
  for (const [casilla, zona] of zonasPorCasilla(paquete, estado)) {
    const loseta = zona.loseta;
    const aqui = partes(casilla);
    if (!loseta?.clave || !aqui) continue;
    const ancla = partes(loseta.at) ?? ['', 'A', '1'];
    const ancho = Math.max(1, Number(loseta.ancho) || 1);
    const alto = Math.max(1, Number(loseta.alto) || 1);
    salida.set(casilla, {
      clave: loseta.clave,
      x: resto(aqui[1].charCodeAt(0) - ancla[1].charCodeAt(0), ancho),
      y: resto(Number(aqui[2]) - Number(ancla[2]), alto),
      ancho,
      alto,
    });
  }
  return salida;
}

function semilla(texto) {
  let n = 0;
  for (const letra of String(texto)) n = (n * 31 + letra.charCodeAt(0)) >>> 0;
  return n;
}

/**
 * Clave de la ilustración de fondo para una animación: la del suelo que pisa quien participa (primero el héroe); si es un suelo
 * normal, una de las de sala o pasillo de la campaña, cambiando de una escena a otra. null = usar el fondo de siempre.
 * tipoDeCasilla(pos) devuelve 'sala' o 'pasillo'.
 */
export function fondoDeEscena(paso, paquete, estado, tipoDeCasilla = () => 'sala') {
  const ids = [paso?.defensor?.id, paso?.objetivos?.[0]?.id, paso?.atacante?.id].filter(Boolean);
  const figuras = ids
    .map((id) => (estado?.figuras ?? []).find((f) => f?.id === id))
    .filter((f) => f?.pos)
    .sort((a, b) => (a.bando === 'heroe' ? 0 : 1) - (b.bando === 'heroe' ? 0 : 1));
  const zonas = zonasPorCasilla(paquete, estado);
  for (const figura of figuras) {
    const fondo = zonas.get(figura.pos)?.fondo;
    if (fondo) return fondo;
  }
  const fondos = paquete?.plan?.fondos;
  if (!fondos) return null;
  const pos = figuras[0]?.pos ?? null;
  const tipo = pos ? tipoDeCasilla(pos) : 'sala';
  const lista = fondos[tipo]?.length ? fondos[tipo] : (fondos.sala ?? []);
  if (!lista.length) return null;
  const turno = Number(estado?.turno?.ronda ?? 1) + Number(paso?.grupo ?? 0);
  return lista[(semilla(ids.join('|')) + turno) % lista.length];
}
