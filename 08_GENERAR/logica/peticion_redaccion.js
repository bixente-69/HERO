// Genera el texto formal para solicitar la redacción literaria de la misión en el asistente de IA.
export function peticionDeRedaccion(generacion, { fichero } = {}) {
  const p = generacion?.paquete ?? {};
  const q = p.peticion ?? {};

  const titulo = generacion?.titulo_provisional ?? p.titulo ?? p.id;
  const codigo = generacion?.semilla ?? q.semilla;
  const heroes = (q.heroes ?? []).join(', ');
  const comando = generacion?.comando ?? '';

  const lineas = [
    `Misión: ${titulo}`,
    `Código: ${codigo}`,
    `Héroes: ${heroes}`,
    `Tipo: ${q.tipo}`,
    `Tema: ${q.tema}`,
    `Dificultad: ${q.dificultad}`,
    `Comando para regenerarla idéntica: ${comando}`
  ];

  if (fichero) {
    lineas.push(`Fichero guardado: ${fichero}`);
  }

  lineas.push(
    'Escribe los textos pendientes (pergamino, historia, notas del Zargon A…, cierre) ' +
      'con la skill `deshero-misiones` sin copiar pasajes de obras ajenas.'
  );

  return lineas.join('\n');
}
