/**
 * 08_GENERAR/logica/peticion_campana.js
 * Genera el texto formal de solicitud de redacción para una pieza de la campaña (§5.1).
 * Módulo puro, sin dependencias del DOM ni valores tecleados a mano.
 */

import { REGLAS_ESTILO, FRASES, EJEMPLOS_FORMATO } from './peticion_datos.js';

// Extrae las claves solicitadas de PNJ si el informe las incluye o las tiene pendientes.
function extraerClavesPnj(informe) {
  const pnjDoc = informe?.campana?.pnj;
  if (pnjDoc && typeof pnjDoc === 'object' && Object.keys(pnjDoc).length > 0) {
    return Object.keys(pnjDoc);
  }
  const pendientes = informe?.pendientes ?? [];
  const claves = new Set();
  for (const p of pendientes) {
    if (p.startsWith('campana.pnj.')) {
      const parte = p.slice('campana.pnj.'.length);
      if (parte) claves.add(parte);
    }
  }
  return [...claves];
}

// Comprueba si el informe solicita reglas especiales de campaña en sus datos o pendientes.
function solicitaReglasCampana(informe) {
  const reglas = informe?.campana?.reglas_campana;
  if (Array.isArray(reglas) && reglas.length > 0) return true;
  return (informe?.pendientes ?? []).some((p) => p.startsWith('campana.reglas_campana'));
}

// Construye la sección de textos ya escritos para mantener la continuidad narrativa.
function construirTextosExistentes(informe, esCampana, misionNum) {
  const lineas = [];
  const camp = informe?.campana;

  if (camp?.titulo) lineas.push(`- Título de la campaña: ${camp.titulo}`);
  if (camp?.relato) lineas.push(`- Relato de la campaña: ${camp.relato}`);
  if (camp?.epilogo) lineas.push(`- Epílogo de la campaña: ${camp.epilogo}`);

  const misiones = informe?.misiones ?? [];
  for (const m of misiones) {
    if (!esCampana && m.orden === misionNum) continue;
    const partes = [];
    if (m.titulo) partes.push(`Título: «${m.titulo}»`);
    if (m.texto?.historia) partes.push(`Historia: «${m.texto.historia}»`);
    if (m.texto?.pergamino) partes.push(`Pergamino: «${m.texto.pergamino}»`);
    if (m.texto?.cierre) partes.push(`Cierre: «${m.texto.cierre}»`);
    if (partes.length > 0) {
      lineas.push(`- Misión ${m.orden}: ${partes.join(' | ')}`);
    }
  }

  if (lineas.length === 0) {
    return '(No hay textos redactados previamente; esta es la primera pieza que se escribe).';
  }
  return lineas.join('\n');
}

// Genera el bloque de ejemplo JSON formateado para la pieza de campaña.
function construirFormatoCampana(informe) {
  const locs = informe?.campana?.localizaciones ?? [];
  const nLocs = locs.length > 0 ? locs.length : (informe?.campana?.n_misiones ?? informe?.misiones?.length ?? 1);

  const localizaciones = {};
  for (let i = 1; i <= nLocs; i++) {
    localizaciones[String(i)] = EJEMPLOS_FORMATO.campana.localizacion.replace('{n}', String(i));
  }

  const campanaObj = {
    titulo: EJEMPLOS_FORMATO.campana.titulo,
    relato: EJEMPLOS_FORMATO.campana.relato,
    epilogo: EJEMPLOS_FORMATO.campana.epilogo,
    localizaciones
  };

  const clavesPnj = extraerClavesPnj(informe);
  if (clavesPnj.length > 0) {
    campanaObj.pnj = {};
    for (const k of clavesPnj) {
      campanaObj.pnj[k] = EJEMPLOS_FORMATO.campana.pnj;
    }
  }

  if (solicitaReglasCampana(informe)) {
    campanaObj.reglas_campana = [EJEMPLOS_FORMATO.campana.reglaCampana];
  }

  return JSON.stringify({ campana: campanaObj }, null, 2);
}

// Genera el bloque de ejemplo JSON formateado para una misión concreta con todas sus letras.
function construirFormatoMision(informe, misionNum) {
  const m = (informe?.misiones ?? []).find((x) => x.orden === misionNum);
  const letras = [...new Set((m?.zonas ?? []).map((z) => z.letra))].sort();

  const notas = {};
  for (const letra of letras) {
    notas[letra] = EJEMPLOS_FORMATO.mision.nota.replace('{letra}', letra);
  }

  const misionObj = {
    titulo: EJEMPLOS_FORMATO.mision.titulo.replace('{orden}', String(misionNum)),
    historia: EJEMPLOS_FORMATO.mision.historia,
    pergamino: EJEMPLOS_FORMATO.mision.pergamino,
    notas,
    reglas_especiales: EJEMPLOS_FORMATO.mision.reglasEspeciales,
    cierre: EJEMPLOS_FORMATO.mision.cierre
  };

  return JSON.stringify({ misiones: { [String(misionNum)]: misionObj } }, null, 2);
}

// Genera la petición completa para pegar en un asistente de IA según la pieza solicitada.
export function peticionCampana(informe, pieza) {
  const esCampana = pieza === 'campana';
  const misionNum = esCampana ? null : Number(pieza);

  const bloques = [];

  // (1) Qué se pide en una frase
  if (esCampana) {
    bloques.push(FRASES.solicitudCampana);
  } else {
    bloques.push(FRASES.solicitudMision.replace('{orden}', String(misionNum)));
  }

  // (2) Reglas de estilo obligatorias
  bloques.push(`${FRASES.encabezadoReglas}\n` + REGLAS_ESTILO.map((r) => `- ${r}`).join('\n'));

  // (3) Datos de la pieza extraídos del informe
  const lineasDatos = [`${FRASES.encabezadoDatos}`];
  const camp = informe?.campana;

  if (esCampana) {
    const temaNombre = camp?.tema?.nombre ?? camp?.tema?.id ?? '(tema no especificado)';
    const heroesNombres = (camp?.heroes ?? []).map((h) => h.nombre ?? h.id).join(', ') || '(sin héroes asignados)';
    lineasDatos.push(`- Tema del mundo: ${temaNombre}`);
    lineasDatos.push(`- Dificultad: ${camp?.dificultad ?? 'normal'}`);
    lineasDatos.push(`- Código (semilla): ${camp?.semilla ?? '(aleatorio)'}`);
    lineasDatos.push(`- Grupo de héroes participantes: ${heroesNombres}`);
    lineasDatos.push(`- Villano principal o némesis: ${camp?.villano ?? '(desconocido)'}`);

    const arco = camp?.arco ?? [];
    if (arco.length > 0) {
      lineasDatos.push('- Estructura del arco de misiones:');
      for (const a of arco) {
        const giroTexto = a.giro ? ' [Punto de giro / Giro dramático]' : '';
        const jefeTexto = a.jefe ? `, némesis: ${a.jefe}` : '';
        lineasDatos.push(
          `  * Misión ${a.orden}: rol «${a.rol}», tipo «${a.tipo}», protagonista «${a.protagonista}»${jefeTexto}${giroTexto}`
        );
      }
    }

    const nLocs = camp?.localizaciones?.length ?? camp?.n_misiones ?? 1;
    lineasDatos.push(`- Lugares que deben recibir nombre: 1 a ${nLocs}.`);

    const pnjClaves = extraerClavesPnj(informe);
    if (pnjClaves.length > 0) {
      lineasDatos.push(`- Personajes no jugadores (PNJ) a describir: ${pnjClaves.join(', ')}.`);
    }

    if (solicitaReglasCampana(informe)) {
      lineasDatos.push('- Se requieren reglas especiales generales para la campaña.');
    }
  } else {
    const m = (informe?.misiones ?? []).find((x) => x.orden === misionNum);
    if (m) {
      lineasDatos.push(`- Misión número: ${m.orden}`);
      lineasDatos.push(`- Tipo de misión: ${m.tipo}`);
      lineasDatos.push(`- Rol en la campaña: ${m.rol}`);
      lineasDatos.push(`- Héroe protagonista asignado: ${m.protagonista}`);
      lineasDatos.push(`- Objetivo principal: ${m.objetivo}`);

      const jefeNombre = m.jefe?.nombre ?? (m.jefe?.id ? m.jefe.id : null);
      lineasDatos.push(`- Jefe o líder enemigo: ${jefeNombre ?? 'Ninguno (misión sin jefe específico)'}`);

      const enemigosTexto = (m.enemigos ?? []).map((e) => `${e.nombre} (${e.cantidad})`).join(', ');
      lineasDatos.push(`- Enemigos presentes: ${enemigosTexto || 'Ninguno registrado'}`);

      const oro = m.recompensa?.oro ?? 0;
      const objetos = (m.recompensa?.objetos ?? []).join(', ');
      const arrastra = (m.recompensa?.arrastra ?? []).join(', ');
      lineasDatos.push(
        `- Recompensa: ${oro} monedas de oro${objetos ? `, objetos: ${objetos}` : ''}${arrastra ? `, arrastra: ${arrastra}` : ''}`
      );

      lineasDatos.push(`- Peligros adicionales: ${m.peligros ?? 'Ninguno'}`);

      const muebles = (m.examinar_mueble ?? [])
        .map((e) => `${e.mueble} en ${e.at}${e.carta ? ` (${e.carta})` : ''}`)
        .join(', ');
      lineasDatos.push(`- Mobiliario con interacción o pistas: ${muebles || 'Ninguno'}`);

      lineasDatos.push('- Zonas del tablero con letra asignada (y su contenido):');
      for (const z of m.zonas ?? []) {
        const nombres = (z.nombres ?? []).join(', ');
        const detalle = nombres || JSON.stringify(z.contenido);
        lineasDatos.push(`  * Zona ${z.letra} (sala ${z.sala}, clase «${z.clase}»): ${detalle}`);
      }
    }
  }
  bloques.push(lineasDatos.join('\n'));

  // (4) Guía de la escalera de esa misión (solo misiones)
  if (!esCampana) {
    const g = (informe?.guia ?? []).find((x) => x.mision === misionNum);
    if (g) {
      const lineasGuia = [
        `${FRASES.encabezadoGuia}`,
        `- Escalera de acceso: ${g.escalera} (en la sala ${g.sala_de_la_escalera})`,
        `- Modo de inicio de los héroes: ${g.modo_inicio} (casilla inicial: ${g.inicio})`,
        `- Letras situadas en la sala de la escalera: ${g.letras_en_esa_sala?.length ? g.letras_en_esa_sala.join(', ') : 'ninguna'}`,
        `- Regla operativa de la misión: ${g.regla}`,
        `- Aspectos que el texto debe contar obligatoriamente:`,
        ...(g.pedir_al_texto ?? []).map((p) => `  * ${p}`),
        `- Matiz narrativo según el tipo de misión: ${g.nota_del_tipo}`
      ];
      bloques.push(lineasGuia.join('\n'));
    }
  }

  // (5) Textos ya escritos para enlace y coherencia
  const existentes = construirTextosExistentes(informe, esCampana, misionNum);
  bloques.push(`${FRASES.encabezadoExistentes}\n${existentes}`);

  // (6) Formato exacto del JSON de respuesta
  const jsonEjemplo = esCampana ? construirFormatoCampana(informe) : construirFormatoMision(informe, misionNum);
  bloques.push(`${FRASES.encabezadoFormato}\n\`\`\`json\n${jsonEjemplo}\n\`\`\``);

  // (7) Responde solo con el JSON
  bloques.push(FRASES.soloJson);

  return bloques.join('\n\n');
}
