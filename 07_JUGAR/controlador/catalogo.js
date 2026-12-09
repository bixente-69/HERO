/**
 * 07_JUGAR/controlador/catalogo.js
 * Fusión del catálogo del paquete con el solapamiento del motor (efectos y habilidades).
 * Lógica pura, sin DOM, sin reloj, sin dependencias, sin node:.
 */

function normalizarEntradas(fuente) {
  if (!fuente) return [];
  if (Array.isArray(fuente)) return fuente;
  if (Array.isArray(fuente.entradas)) return fuente.entradas;
  if (fuente.entradas && typeof fuente.entradas === 'object') {
    return Object.entries(fuente.entradas).map(([id, entrada]) => ({
      id: entrada?.id ?? id,
      ...entrada,
    }));
  }
  if (typeof fuente === 'object') {
    return Object.entries(fuente).map(([id, entrada]) => ({
      id: entrada?.id ?? id,
      ...entrada,
    }));
  }
  return [];
}

/**
 * Fusión profunda del catálogo del paquete con el solapamiento del motor.
 * @param {object} catalogoPaquete - Catálogo extraído del paquete de misión.
 * @param {object} solapamiento - { efectos, habilidades } leídos del motor.
 * @returns {object} Catálogo fusionado (copia profunda).
 */
export function fusionarCatalogo(catalogoPaquete, solapamiento) {
  const catalogo = catalogoPaquete ? structuredClone(catalogoPaquete) : {};
  const efectosMotorPrevios = catalogo.efectos_motor ? structuredClone(catalogo.efectos_motor) : {};

  const efectosEntradas = normalizarEntradas(solapamiento?.efectos);
  const habilidadesEntradas = normalizarEntradas(solapamiento?.habilidades);

  const mapaEfectos = new Map();

  // Partir de los efectos_motor previos si los hubiera
  for (const [id, entrada] of Object.entries(efectosMotorPrevios)) {
    const copia = structuredClone(entrada);
    if (!copia.nombre) copia.nombre = id;
    mapaEfectos.set(id, copia);
  }

  // Fusionar efectos: ordenados por id para reproducibilidad
  const efectosOrdenados = [...efectosEntradas].sort((a, b) =>
    String(a?.id ?? '').localeCompare(String(b?.id ?? ''))
  );
  for (const entrada of efectosOrdenados) {
    if (!entrada || entrada.id === undefined) continue;
    const id = String(entrada.id);
    const copia = structuredClone(entrada);
    if (!copia.nombre) copia.nombre = id;
    const previo = mapaEfectos.get(id) ?? {};
    mapaEfectos.set(id, { ...previo, ...copia });
  }

  // Fusionar habilidades sobre los efectos
  const habilidadesOrdenadas = [...habilidadesEntradas].sort((a, b) =>
    String(a?.id ?? '').localeCompare(String(b?.id ?? ''))
  );
  for (const entrada of habilidadesOrdenadas) {
    if (!entrada || entrada.id === undefined) continue;
    const id = String(entrada.id);
    const copia = structuredClone(entrada);
    if (!copia.nombre) copia.nombre = id;
    const previo = mapaEfectos.get(id) ?? {};
    mapaEfectos.set(id, { ...previo, ...copia });

    // Si categoria === 'arma' o clase === 'objeto', fusionar en catalogo.equipo si ya existe en el paquete
    if (entrada.categoria === 'arma' || entrada.clase === 'objeto') {
      if (catalogo.equipo && Object.prototype.hasOwnProperty.call(catalogo.equipo, id)) {
        catalogo.equipo[id] = { ...catalogo.equipo[id], ...structuredClone(entrada) };
      }
    }
  }

  // Construir catalogo.efectos_motor con claves ordenadas alfabéticamente
  const efectosMotorFinal = {};
  const clavesOrdenadas = Array.from(mapaEfectos.keys()).sort();
  for (const id of clavesOrdenadas) {
    efectosMotorFinal[id] = mapaEfectos.get(id);
  }
  catalogo.efectos_motor = efectosMotorFinal;

  // Si existe equipo, asegurar claves ordenadas
  if (catalogo.equipo) {
    const equipoOrdenado = {};
    for (const id of Object.keys(catalogo.equipo).sort()) {
      equipoOrdenado[id] = catalogo.equipo[id];
    }
    catalogo.equipo = equipoOrdenado;
  }

  return catalogo;
}

/**
 * Devuelve una copia del paquete con su catálogo fusionado con el solapamiento del motor.
 * El paquete original no se modifica.
 * @param {object} paquete - Documento paquete_mision.
 * @param {object} solapamiento - { efectos, habilidades } del motor.
 * @returns {object} Copia del paquete preparada para el motor.
 */
export function paqueteParaMotor(paquete, solapamiento) {
  if (!paquete || typeof paquete !== 'object') return null;
  const copia = structuredClone(paquete);
  copia.catalogo = fusionarCatalogo(copia.catalogo, solapamiento);
  return copia;
}
