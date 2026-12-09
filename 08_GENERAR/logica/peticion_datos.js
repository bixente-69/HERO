/**
 * 08_GENERAR/logica/peticion_datos.js
 * Datos estáticos para la construcción de peticiones de redacción literaria (§5.1).
 * Módulo puro de datos constantes: no contiene lógica condicional de negocio.
 */

export const REGLAS_ESTILO = [
  'Escribe en castellano de España, con ambientación de fantasía heroica clásica.',
  'El pergamino debe redactarse en segunda persona («vosotros»), breve y directo, pensado para leerse en voz alta al inicio.',
  'La historia contextualiza la misión, enlaza con los acontecimientos previos y anticipa el conflicto inmediato.',
  'El cierre concluye la misión tras alcanzar el objetivo y deja planteado el siguiente paso de la campaña.',
  'Las notas por letra detallan lo que ocurre o se descubre en cada zona específica según sus elementos y monstruos.',
  'Estructura y palabras propias, sin copiar pasajes de obras ajenas ni textos protegidos.',
  'Todos los campos deben ser texto llano: no incluyas etiquetas HTML ni rutas de ficheros de disco («C:\\», «D:\\», «..\\», «file:»).'
];

export const FRASES = {
  solicitudCampana: 'Redacta los textos generales de la campaña (título, relato introductorio, epílogo y nombres de lugares).',
  solicitudMision: 'Redacta los textos narrativos de la misión {orden} (título, historia, pergamino, reglas especiales, notas y cierre).',
  encabezadoReglas: 'REGLAS DE ESTILO OBLIGATORIAS:',
  encabezadoDatos: 'DATOS DE LA PIEZA (extraídos del diseño de la campaña):',
  encabezadoGuia: 'GUÍA DE LA ESCALERA Y ACCESOS (requisitos espaciales del mapa):',
  encabezadoExistentes: 'TEXTOS YA REDACTADOS (mantén coherencia y continuidad):',
  encabezadoFormato: 'FORMATO EXACTO DE RESPUESTA (devuelve este JSON con los textos completados):',
  soloJson: 'Responde únicamente con el bloque JSON solicitado, sin explicaciones ni texto introductorio ni de cierre.'
};

export const EJEMPLOS_FORMATO = {
  campana: {
    titulo: '«Título evocador y heroico de la campaña»',
    relato: '«Relato introductorio que narra los antecedentes, la amenaza que se cierne y el inicio del viaje...»',
    epilogo: '«Epílogo final que describe las consecuencias de la victoria y el destino de los héroes y las tierras...»',
    localizacion: '«Nombre evocador del lugar {n}»',
    pnj: '«Descripción del personaje no jugador, su actitud y su papel en los acontecimientos...»',
    reglaCampana: '«Descripción de la regla especial que rige durante el transcurso de la campaña...»'
  },
  mision: {
    titulo: '«Título de la misión {orden}»',
    historia: '«Historia de ambientación que conecta con los hechos previos y prepara el objetivo actual...»',
    pergamino: '«Texto breve en segunda persona para leer en voz alta al grupo de héroes al entrar...»',
    nota: '«Descripción de lo que contemplan o enfrentan los héroes en la zona {letra} según su contenido...»',
    reglasEspeciales: '«Reglas especiales y condiciones particulares aplicables a esta misión...»',
    cierre: '«Texto de cierre tras lograr el objetivo que abre el camino hacia la siguiente aventura...»'
  }
};
