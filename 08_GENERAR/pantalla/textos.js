/**
 * 08_GENERAR/pantalla/textos.js
 * Textos en castellano de España para las pantallas del área Generar (A9a y A9b1).
 * Lenguaje de mesa sobrio y accesible: «código», nunca «semilla».
 * Módulo ES puro, sin dependencias.
 */

export const SIN_NOMBRE = 'Sin nombre';

export const TX = Object.freeze({
  sinNombre: SIN_NOMBRE,
  comun: Object.freeze({
    tituloArea: 'Crear una misión',
    cargando: 'Cargando…',
    volver: 'Volver',
    reintentar: 'Reintentar',
    enConstruccion: 'En construcción',
    errorInesperado: 'Ha ocurrido un problema inesperado.',
    separadorLista: ', ',
  }),

  sinServidor: Object.freeze({
    titulo: 'Generador no disponible',
    mensaje:
      'Generar solo funciona en el ordenador donde abres DesHero con el doble clic. ' +
      'Aquí puedes jugar las misiones que ya tengas.',
  }),

  sinPython: Object.freeze({
    titulo: 'Falta Python o el generador',
    mensaje: 'Falta Python 3.11 o superior en este ordenador. Instálalo y vuelve a abrir DesHero.',
  }),

  portada: Object.freeze({
    titulo: 'Crear una misión',
    subtitulo: 'Inventa una aventura nueva para jugar en el tablero: rápida al azar o ajustada a tu gusto.',
    sorprendemeTitulo: 'Sorpréndeme',
    sorprendemeDesc: 'Una misión al azar, lista en un momento.',
    aMiGustoTitulo: 'Misión a mi gusto',
    aMiGustoDesc: 'Eliges cuántos héroes, qué hay que hacer, el ambiente y la dureza.',
    campanaTitulo: 'Campaña',
    campanaDesc: 'Enlaza varias misiones en una historia continua.',
    bibliotecaTitulo: 'Una historia de la biblioteca',
    bibliotecaDesc: 'Misiones inspiradas en relatos y leyendas archivadas.',
    libroTitulo: 'Desde un libro, película o idea',
    libroDesc: 'Adapta una obra o concepto a una aventura de tablero.',
  }),

  formulario: Object.freeze({
    titulo: 'Misión a mi gusto',
    subtitulo: 'Personaliza los detalles de la expedición antes de desplegar el tablero.',
    seccionHeroes: 'Héroes que participarán',
    heroesElegidos: (n) => `${n} ${n === 1 ? 'héroe elegido' : 'héroes elegidos'}`,
    seccionTipo: '¿Qué hay que hacer?',
    seccionTema: '¿Qué ambiente tendrá?',
    seccionDificultad: '¿Qué tal de dura?',
    seccionCodigo: 'Código de la misión',
    etiquetaSemilla: 'Código de la misión (déjalo en blanco para uno nuevo)',
    placeholderSemilla: 'Ej. 123456789 (opcional)',
    ayudaSemilla: 'Un número que permite repetir exactamente la misma distribución del mapa.',
    botonGenerar: 'Montar la misión',
    botonVolver: 'Volver',
  }),

  generando: Object.freeze({
    aviso: 'Montando la misión… puede tardar hasta un minuto',
  }),

  guardando: Object.freeze({
    aviso: 'Guardando la misión…',
  }),

  previa: Object.freeze({
    tituloPorDefecto: 'Misión generada',
    formatoTitulo: (titulo, provisional) => titulo || provisional || 'Misión generada',
    tituloSeccionDetalles: 'Ficha de la misión',
    seccionPlano: 'Plano del mapa',
    heroes: 'Héroes',
    formatoHeroes: (heroes) => (Array.isArray(heroes) ? heroes.map((h) => h?.nombre || '').filter(Boolean).join(', ') : ''),
    monstruos: 'Monstruos',
    sinMonstruos: 'Sin monstruos iniciales',
    formatoMonstruos: (monstruos) => {
      const total = monstruos?.total ?? 0;
      const desglose = Array.isArray(monstruos?.porTipo)
        ? monstruos.porTipo.map((m) => `${m.n} ${m.nombre || ''}`).join(', ')
        : '';
      if (desglose) return `${total} (${desglose})`;
      if (total > 0) return String(total);
      return 'Sin monstruos iniciales';
    },
    jefe: 'Jefe',
    sinJefe: 'Sin jefe especial',
    formatoJefe: (jefe) => (jefe?.nombre ? jefe.nombre : 'Sin jefe especial'),
    salas: 'Salas',
    trampas: 'Trampas',
    muebles: 'Muebles',
    formatoSalas: (n) => `Salas: ${n}`,
    formatoTrampas: (n) => `Trampas: ${n}`,
    formatoMuebles: (n) => `Muebles: ${n}`,
    codigoMision: (c) => `Código de la misión: ${c}`,
    avisosTitulo: (n) => `Avisos del generador (${n})`,
    formatoAviso: (aviso) => (typeof aviso === 'string' ? aviso : (aviso?.mensaje || String(aviso))),
    avisoTextoPendiente:
      'Esta misión todavía no tiene textos (pergamino, notas del Zargon, cierre). ' +
      'Se puede jugar igual; se escribirán después.',
    botonOtra: 'Otra distinta',
    botonGuardar: 'Guardar misión',
    botonGuardarYJugar: 'Guardar y jugar',
    botonCopiarPeticion: 'Copiar petición de redacción',
    peticionCopiada: '¡Petición copiada al portapapeles!',
    botonCopiar: (copiado) => (copiado ? '¡Petición copiada al portapapeles!' : 'Copiar petición de redacción'),
    botonVolver: 'Volver',
    guardadoExito: (fichero) => `Guardada como ${fichero}. La encontrarás en Jugar → Partida nueva.`,
    nombreSugeridoEtiqueta: 'Nombre para guardar',
  }),

  campanaElegir: Object.freeze({
    titulo: 'Crear una campaña',
    subtitulo: 'Diseña una serie de misiones conectadas para jugar en orden con tus héroes.',
    guiadaTitulo: 'Campaña guiada',
    guiadaDesc: 'Tú eliges cuántas misiones, los héroes, el tema, la dificultad y el código.',
    aleatoriaTitulo: 'Campaña aleatoria',
    aleatoriaDesc: 'Solo eliges cuántas misiones y el código. Lo demás saldrá al azar.',
  }),

  campanaFormulario: Object.freeze({
    tituloGuiada: 'Campaña guiada',
    subtituloGuiada: 'Personaliza los parámetros del arco de misiones antes de montarlo.',
    tituloAleatoria: 'Campaña aleatoria',
    subtituloAleatoria: 'Indica cuántas misiones quieres; el resto de detalles saldrán al azar.',
    seccionMisiones: '¿Cuántas misiones tendrá?',
    etiquetaMisionN: (n) => (n === 1 ? '1 misión' : `${n} misiones`),
    seccionCodigo: 'Código de la campaña',
    etiquetaSemilla: 'Código de la campaña (déjalo en blanco para uno nuevo)',
    placeholderSemilla: 'Ej. 123456789 (opcional)',
    ayudaSemilla: 'Un número que permite repetir exactamente la misma campaña.',
    seccionNombre: 'Nombre de la campaña',
    etiquetaNombre: 'Nombre de la campaña (opcional)',
    placeholderNombre: 'Ej. La sombra del nigromante',
    avisoAleatoria: 'Lo demás sale al azar y lo verás antes de guardar.',
    botonGenerar: 'Montar la campaña',
    botonVolver: 'Volver',
  }),

  campanaTrabajando: Object.freeze({
    titulo: 'Montando la campaña…',
    barraAriaLabel: 'Progreso de montaje de la campaña',
    progresoPorDefecto: 'Diseñando misiones…',
    segundos: (s) => (s === 1 ? '1 segundo' : `${s} segundos`),
    botonCancelar: 'Cancelar',
    cancelando: 'Cancelando…',
  }),

  campanaPrevia: Object.freeze({
    tituloPorDefecto: 'Campaña generada',
    formatoTitulo: (titulo, provisional) => titulo || provisional || 'Campaña generada',
    ayudaNombre: 'Se guardará con este nombre.',
    tituloSeccionArco: 'Arco de la campaña',
    misionNumero: (orden) => `Misión ${orden}`,
    tipoMision: (nombre) => `Tipo: ${nombre}`,
    protagonista: 'Protagonista',
    jefe: 'Jefe',
    heroes: 'Héroes',
    formatoHeroes: (heroes) =>
      (Array.isArray(heroes) ? heroes.map((h) => (h ? (h.nombre || SIN_NOMBRE) : '')).filter(Boolean).join(', ') : ''),
    codigoCampana: (c) => `Código de la campaña: ${c}`,
    avisosTitulo: (n) => `Avisos del generador (${n})`,
    formatoAviso: (aviso) => (typeof aviso === 'string' ? aviso : (aviso?.mensaje || String(aviso))),
    avisoTextoPendiente: 'Los textos —pergamino, notas del Zargon, cierre— se añadirán más adelante.',
    guardadoExito: (fichero) => `Guardada como ${fichero}. La encontrarás en Campañas.`,
    guardadoRepetida: (fichero) => `Esta campaña ya estaba guardada como ${fichero}. La encontrarás en Campañas.`,
    botonGuardarYJugar: 'Guardar e ir a mis campañas',
    botonGuardar: 'Guardar campaña',
    botonOtra: 'Otra distinta',
    botonVolver: 'Volver',
    roles: Object.freeze({
      presentacion: 'Presentación',
      complicacion: 'Complicación',
      giro: 'Giro',
      lugarteniente: 'Lugarteniente',
      climax: 'Clímax',
    }),
    rolTexto: (rol) => {
      const clave = String(rol ?? '').trim().toLowerCase();
      return TX.campanaPrevia.roles[clave] || (rol ? String(rol) : 'Misión');
    },
  }),

  campanaGuardando: Object.freeze({
    aviso: 'Guardando la campaña…',
  }),

  redactor: Object.freeze({
    titulo: 'Redactor de campaña',
    subtitulo: 'Copia las peticiones para redactar cada parte y revisa el resultado antes de aplicarlo.',
    cargando: 'Cargando textos de la campaña…',
    seccionPiezas: 'Partes de la campaña',
    estadosPieza: Object.freeze({
      pendiente: 'Pendiente',
      parcial: 'Parcial',
      redactada: 'Redactada',
    }),
    formatoPiezaCampana: (estado) => (estado ? `Campaña (${estado})` : 'Campaña'),
    formatoPiezaMision: (num, estado) => (estado ? `Misión ${num} (${estado})` : `Misión ${num}`),
    seccionPeticion: 'Petición para redactar',
    ayudaPeticion: 'Copia este pergamino de instrucciones para pegarlo en tu asistente.',
    botonCopiarPeticion: 'Copiar petición',
    copiadoExito: '¡Petición copiada al portapapeles!',
    copiadoManual: 'Texto seleccionado. Pulsa Ctrl+C para copiar.',
    seccionPegado: 'Texto recibido',
    ayudaPegado: 'Pega aquí el texto que te ha devuelto tu asistente con las notas y pergaminos.',
    placeholderPegado: 'Pega aquí el texto con el contenido de las misiones o campaña…',
    botonRevisar: 'Revisar textos',
    seccionRevision: 'Revisión de los textos',
    revisionCorrecta: 'Los textos son válidos y están listos para aplicarse a la campaña.',
    revisionConProblemas: 'Se han detectado problemas que debes corregir antes de aplicar los textos:',
    tituloProblemas: (n) => (n === 1 ? '1 problema en el texto' : `${n} problemas en el texto`),
    tituloAvisos: (n) => (n === 1 ? '1 aviso del revisor' : `${n} avisos del revisor`),
    tituloCambios: (n) => (n === 1 ? '1 cambio preparado' : `${n} cambios preparados`),
    // Etiquetas llanas para la ruta técnica de cada cambio (p. ej. «mision_01.notas.A» → «Misión 1 · Nota de la zona A»).
    rutaCampana: 'Campaña',
    rutaMision: (n) => `Misión ${n}`,
    rutaNota: (letra) => `Nota de la zona ${letra}`,
    rutaLugar: (n) => `Nombre del lugar ${n}`,
    rutaPersonaje: (id) => `Personaje ${id}`,
    rutaCampos: {
      titulo: 'Título',
      historia: 'Historia',
      pergamino: 'Pergamino',
      reglas_especiales: 'Reglas especiales',
      cierre: 'Cierre',
      relato: 'Relato',
      epilogo: 'Epílogo',
      reglas_campana: 'Reglas de la campaña'
    },
    cambioNuevo: 'nuevo',
    cambioModificado: 'cambia',
    secretoZargon: 'Secreto del Zargon',
    textoAnterior: 'Antes:',
    textoNuevo: 'Después:',
    sinTextoAnterior: '(sin texto anterior)',
    camposIguales: (n) => (n === 1 ? '1 campo sin modificaciones.' : `${n} campos sin modificaciones.`),
    trabajandoRevisando: 'Revisando…',
    trabajandoAplicando: 'Aplicando…',
    trabajandoDeshaciendo: 'Deshaciendo cambios…',
    hechoAplicado: (n) =>
      (n === 1 ? 'Se ha aplicado 1 cambio correctamente.' : `Se han aplicado ${n} cambios correctamente.`),
    hechoDeshecho: 'Se han deshecho los cambios anteriores de la campaña.',
    botonAplicar: 'Aplicar',
    botonDeshacer: 'Deshacer',
    botonVolver: 'Volver',
  }),

  libro: Object.freeze({
    titulo: 'Libro para leer e imprimir',
    subtitulo: 'Consulta la aventura completa con sus planos y notas, o prepárala para llevarla al papel.',
    cargando: 'Preparando el libro para leer e imprimir…',
    tituloVisor: 'Libro de campaña',
    botonGuardarHtml: 'Guardar copia (HTML)',
    botonHacerPdf: 'Hacer PDF',
    botonCancelarPdf: 'Cancelar',
    botonVolver: 'Volver',
    haciendoPdf: 'Preparando el documento PDF…',
    guardadoExito: (formato, fichero) =>
      `Libro guardado en formato ${formato ? String(formato).toUpperCase() : 'HTML'} como ${fichero}.`,
    sinEdge:
      'Este ordenador no tiene Microsoft Edge: no se puede hacer el PDF. Puedes guardar el libro e imprimirlo desde el navegador.',
  }),

  error: Object.freeze({
    titulo: 'No se pudo crear la misión',
    generico: 'Ha ocurrido un error al generar la misión. Puedes volver a intentarlo o cambiar los parámetros.',
    ocupado: 'Ya se está montando otra cosa; espera a que termine.',
    botonVolver: 'Volver',
    botonReintentar: 'Reintentar',
  }),

  expansiones: Object.freeze({
    titulo: 'Usar solo estas expansiones',
    ayuda: 'Si no marcas ninguna se usan todas.',
    resumen: (cuantas, total) => `${cuantas} de ${total} expansiones`,
    formatoChip: (nombre, piezas) => `${nombre} (${piezas})`,
    avisoPocasPiezas: (catalogos) => {
      const lista = Array.isArray(catalogos)
        ? catalogos.map((c) => String(c).replace(/_/g, ' ')).join(', ')
        : String(catalogos).replace(/_/g, ' ');
      return `Con esta elección no habría ningún ${lista}. Prueba a marcar alguna más.`;
    },
    errorInsuficientes: 'Expansiones insuficientes para montar la aventura.',
  }),
});
