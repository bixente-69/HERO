/**
 * 12_CAMPANAS/pantalla/textos.js
 * Textos en castellano llano para las siete pantallas de campañas (A8g).
 * Módulo ES puro, sin dependencias.
 */

export const TX = Object.freeze({
  comun: Object.freeze({
    cargando: 'Cargando…',
    errorCarga: 'No se pudieron cargar los datos.',
    errorInesperado: 'Ha ocurrido un problema inesperado.',
    volver: 'Volver',
    atras: 'Volver',
    continuar: 'Continuar',
    cancelar: 'Cancelar',
    aceptar: 'Aceptar',
    guardar: 'Guardar',
    borrar: 'Borrar',
    oro: 'Oro',
    monedas: 'monedas',
    misiones: 'misiones',
    mision: 'misión',
    heroes: 'héroes',
    sinDatos: 'Sin datos disponibles.',
  }),

  lista: Object.freeze({
    titulo: 'Campañas',
    enCursoTitulo: 'Tus campañas en curso',
    sinCampanasEnCurso: 'Todavía no has empezado ninguna campaña. Elige una campaña debajo para comenzar.',
    continuar: 'Continuar',
    borrar: 'Borrar',
    confirmarBorrarPregunta: (nombre) => `¿Borrar «${nombre || 'esta campaña'}»? No se puede deshacer.`,
    confirmarBorradoBtn: 'Sí, borrar',
    cancelarBorradoBtn: 'Cancelar',
    disponiblesTitulo: 'Elegir una campaña',
    sinCampanasDisponibles: 'No hay campañas disponibles en el catálogo.',
    verCampana: 'Ver campaña',
    misionesContador: (n) => (n === 1 ? '1 misión' : `${n} misiones`),
    grupos: Object.freeze({
      oficial: 'Campaña oficial',
      propia: 'Campaña propia',
      prueba: 'De prueba',
      fan: 'Campaña de la comunidad',
      mias: 'Mía',
    }),
    abrirFichero: 'Abrir un fichero de campaña',
    importarExito: 'Campaña importada con éxito.',
    errorImportar: 'No se pudo importar el archivo de campaña.',
    errorBorrar: 'No se pudo borrar la campaña.',
    cargando: 'Cargando campañas…',
  }),

  portada: Object.freeze({
    volverLista: 'Volver a campañas',
    misionesTitulo: 'Misiones de la campaña',
    heroesSugeridosTitulo: 'Héroes sugeridos',
    campoNombre: 'Nombre de tu partida',
    nombreDefecto: (titulo, fecha) => `${titulo || 'Campaña'} · ${fecha || ''}`.trim(),
    empezarCampana: 'Empezar la campaña',
    creando: 'Empezando la campaña…',
    errorCargarCampana: 'No se pudo cargar la información de la campaña.',
    errorCrear: 'No se pudo crear la campaña.',
    cargando: 'Cargando portada…',
    borrarCampana: 'Borrar esta campaña',
    confirmarBorrarPregunta: 'Los libros ya empezados con ella dejarán de poder abrir sus misiones',
    confirmarBorrarBtn: 'Sí, borrar',
    cancelarBorrarBtn: 'No, conservarla',
    borradaExito: 'Campaña borrada con éxito.',
    errorBorrar: 'No se pudo borrar la campaña.',
    sinTextos: 'Sin textos todavía',
    textosParcial: (n, total) => `Textos: ${n} de ${total} misiones`,
    textosCompletos: 'Redactada',
    estadoTextos: (redactadas, total) => {
      const n = Number.isInteger(redactadas) ? redactadas : 0;
      const tot = Number.isInteger(total) ? total : 0;
      if (n <= 0) return TX.portada.sinTextos;
      if (tot > 0 && n >= tot) return TX.portada.textosCompletos;
      return TX.portada.textosParcial(n, tot);
    },
    redactarTextos: 'Redactar los textos',
    libroImprimir: 'Libro para leer e imprimir',
  }),

  libro: Object.freeze({
    volverCampanas: 'Volver a campañas',
    campanaTerminada: 'Campaña terminada',
    jugarMision: (n) => `Jugar misión ${n}`,
    continuarPartida: (n) => `Continuar la partida de la misión ${n}`,
    reiniciarMision: (n) => `Reiniciar la misión ${n}`,
    reiniciarPregunta: (n) => `¿Empezar la misión ${n} de cero?`,
    reiniciarExplica: 'Se pierde lo jugado en ella. Tus héroes quedan como estaban al empezarla.',
    reiniciarSi: 'Reiniciar',
    reiniciarVolver: 'Volver',
    reiniciarHecho: 'Listo: la misión vuelve a empezar. Elige quién juega.',
    reiniciarQuitados: (nombres) => `Salen de la campaña ${nombres.join(' y ')}; podrás volver a elegirlos.`,
    volverMisionTitulo: 'Volver a una misión anterior',
    volverAqui: 'Volver aquí',
    volverPregunta: (n) => `¿Volver al inicio de la misión ${n}?`,
    volverExplica: 'Se pierde lo anotado desde entonces (oro, objetos, bajas).',
    volverQuitados: (nombres) => `Se quitan ${nombres.join(' y ')}, que se unieron después.`,
    volverCancelar: 'Cancelar',
    volverHecho: (n) => `Listo: estás al inicio de la misión ${n}.`,
    quitarHeroe: 'Quitar de la campaña',
    quitarPregunta: (nombre) => `¿Quitar a ${nombre} de la campaña?`,
    quitarOriginal: (nombre) => `Tu ${nombre} de «Mis héroes» no cambia.`,
    quitarJugado: () => 'Ya ha jugado: no se borra; se queda en el libro como retirado y deja de ir a misiones y tiendas.',
    quitarSi: 'Quitar',
    quitarVolver: 'Volver',
    anotarMision: (n) => `Anotar la misión ${n}`,
    irPueblo: 'Ir al pueblo',
    verFinal: 'Ver epílogo y final',
    misionesTitulo: 'Misiones',
    estadoMision: Object.freeze({
      hecha: '✓ Hecha',
      laQueToca: 'Siguiente misión',
      pendiente: 'Pendiente',
    }),
    intentos: (n) => (n === 1 ? '1 intento' : `${n} intentos`),
    heroesTitulo: 'Héroes de la campaña',
    sinHeroes: 'Los héroes se eligen al empezar la misión.',
    heroesCaidosTitulo: 'Héroes caídos',
    cayoEnMision: (n) => `Cayó en la misión ${n}`,
    heroesRetiradosTitulo: 'Héroes retirados',
    retiradoTrasMision: (n) => Number.isFinite(n) ? `Retirado tras la misión ${n}` : 'Retirado',
    pistasTitulo: 'Pistas descubiertas',
    sinPistas: 'Todavía no se han descubierto pistas.',
    guardarFichero: 'Guardar copia en un fichero',
    exportarExito: 'Copia de seguridad guardada.',
    errorExportar: 'No se pudo exportar la campaña.',
    errorCargarLibro: 'No se pudo cargar el libro de campaña.',
    cargando: 'Cargando libro de campaña…',
  }),

  fin: Object.freeze({
    titulo: (n) => `Fin de la misión ${n}`,
    resultadoTitulo: 'Resultado de la misión',
    victoria: '¡Victoria!',
    derrota: 'Derrota',
    abandono: 'Misión abandonada',
    oroGanado: (n) => `Oro: +${n}`,
    objetosHallados: 'Objetos hallados',
    sinObjetosHallados: 'No se hallaron objetos en la mazmorra.',
    estadoHeroe: Object.freeze({
      vivo: 'Vivo',
      caido: 'Caído',
      salio: 'Salió de la mazmorra',
      noEntro: 'No llegó a entrar',
    }),
    avisoCaido: (n) => `Cayó en la misión ${n}: lo que nadie recogió se queda atrás`,
    recompensaTitulo: 'Objetos de la recompensa',
    sinPremios: 'No hay objetos de recompensa en esta misión.',
    instruccionRecompensa: 'Toca el nombre del héroe que debe recibir cada objeto.',
    faltaAsignar: 'Falta asignar algunos objetos de recompensa.',
    anotarEnLibro: 'Anotar en el libro',
    anotando: 'Anotando resultados en el libro…',
    errorAnotar: 'No se pudo registrar el resultado de la misión.',
  }),

  pueblo: Object.freeze({
    titulo: 'El pueblo',
    subtitulo: 'Descanso y reposición de recursos',
    recursosTitulo: 'Estado de los héroes tras el descanso',
    pc: 'Puntos de Cuerpo',
    pm: 'Puntos de Mente',
    antesDespues: (antes, despues) => `${antes} → ${despues}`,
    hechizosDevueltos: (n) => `Hechizos devueltos: ${n}`,
    tiendasTitulo: 'Tiendas de la villa',
    tiendasProximamente: 'Tiendas: llegarán pronto',
    seguirSiguiente: 'Seguir con la misión siguiente',
    terminarCampana: 'Terminar la campaña',
    errorPueblo: 'No se pudo registrar el paso por el pueblo.',
  }),

  heroe: Object.freeze({
    volverLibro: 'Volver al libro',
    abrirHojaCompleta: 'Abrir la hoja completa',
    equipoTitulo: 'Equipo',
    sinEquipo: 'Sin equipo.',
    equipado: 'Equipado',
    oro: (n) => `Oro: ${n} monedas`,
    historialTitulo: 'Historial de misiones',
    sinHistorial: 'Todavía no ha participado en ninguna misión.',
    voltearCarta: 'Voltear carta',
    misionDetalle: (titulo, resultado, oro) => `${titulo} · ${resultado} (${oro >= 0 ? '+' : ''}${oro} oro)`,
    errorCargarHeroe: 'No se encontró el héroe solicitado.',
    cargando: 'Cargando datos del héroe…',
  }),

  final: Object.freeze({
    titulo: '¡Campaña completada!',
    epilogoTitulo: 'Epílogo',
    resumenTitulo: 'Resumen de la campaña',
    misionesSuperadas: (hechas, total) => `${hechas} de ${total} misiones superadas`,
    heroesSupervivientes: 'Héroes que completaron la aventura',
    guardarEnMisHeroes: 'Guardar una copia en Mis héroes',
    guardadoEnMisHeroes: 'Guardado en Mis héroes',
    errorGuardarEnMisHeroes: 'No se pudo guardar la copia en Mis héroes.',
    volverCampanas: 'Volver a campañas',
  }),
});

/**
 * Traduce o devuelve un texto amigable para un grupo de campaña.
 * @param {string} grupo - Identificador del grupo (oficial, propia, prueba, fan).
 * @returns {string} Etiqueta en castellano.
 */
export function etiquetaGrupo(grupo) {
  if (!grupo || typeof grupo !== 'string') return TX.lista.grupos.propia;
  const g = grupo.toLowerCase().trim();
  return TX.lista.grupos[g] || TX.lista.grupos.propia;
}

/**
 * Limpia y humaniza identificadores técnicos para que nunca se muestren en la interfaz.
 * @param {string} cadena - Texto o identificador técnico.
 * @returns {string} Cadena humanizada sin guiones ni mayúsculas caóticas.
 */
export function humanizarTexto(cadena) {
  if (!cadena || typeof cadena !== 'string') return '';
  const s = cadena.trim().toLowerCase();
  if (s === 'undefined' || s === 'null') return '';
  return s
    .replace(/[_-]+/g, ' ')
    .replace(/\b[a-záéíóúñ]/g, (c) => c.toUpperCase());
}
