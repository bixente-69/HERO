/**
 * 08_GENERAR/logica/textos_pegados.js
 * Revisión pura del texto pegado por el usuario y cálculo de piezas de campaña (§4).
 * Módulo puro sin dependencias externas ni manipulación del DOM.
 */

const PATRON_RUTAS = /(?:[a-zA-Z]:\\|\.\.[\\\/]|file:)/i;
const PATRON_CONTROL = /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/;
const PATRON_DIRECCION = /[\u202A-\u202E\u2066-\u2069]/;
const PATRON_SUSTITUTO = /(?:[^\uD800-\uDBFF]|^)[\uDC00-\uDFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])/;

// Normaliza el texto de entrada retirando marcas iniciales y vallas de código markdown.
function normalizarEntrada(texto) {
  if (typeof texto !== 'string') return '';
  let limpia = texto.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').trim();
  const valla = limpia.match(/^```(?:json)?\s*\n([\s\S]*?)\n```$/i);
  if (valla) {
    limpia = valla[1].trim();
  }
  return limpia;
}

// Valida un campo de texto comprobando longitud, no vacío y ausencia de patrones prohibidos.
function validarTextoHoja(val, ruta, maxLongitud, problemas) {
  if (val === null || val === undefined) {
    problemas.push(`El campo «${ruta}» no puede ser nulo; escribe un texto descriptivo.`);
    return;
  }
  if (typeof val !== 'string') {
    problemas.push(`El campo «${ruta}» debe ser una cadena de texto llano.`);
    return;
  }
  if (val.trim().length === 0) {
    problemas.push(`El campo «${ruta}» está vacío; escribe un texto para este apartado.`);
    return;
  }
  if (val.length > maxLongitud) {
    problemas.push(
      `El campo «${ruta}» tiene ${val.length} caracteres y supera el límite de ${maxLongitud}; acorta el texto.`
    );
  }
  if (PATRON_CONTROL.test(val)) {
    problemas.push(`El campo «${ruta}» contiene caracteres de control no permitidos; quítalos.`);
  }
  if (PATRON_SUSTITUTO.test(val)) {
    problemas.push(`El campo «${ruta}» contiene caracteres sustitutos huérfanos; corrígelos.`);
  }
  if (PATRON_DIRECCION.test(val)) {
    problemas.push(`El campo «${ruta}» contiene marcas de dirección de texto no permitidas; quítalas.`);
  }
  if (PATRON_RUTAS.test(val)) {
    problemas.push(`El campo «${ruta}» parece contener una ruta de disco o archivo («file:»); usa texto narrativo.`);
  }
}

// Valida exhaustivamente el bloque de la campaña según los límites y campos de §4.
function validarCampana(campana, informe, problemas) {
  if (typeof campana !== 'object' || campana === null || Array.isArray(campana)) {
    problemas.push('La sección «campana» debe ser un objeto JSON con sus propiedades.');
    return;
  }

  const permitidas = new Set(['titulo', 'relato', 'epilogo', 'reglas_campana', 'pnj', 'localizaciones']);
  for (const k of Object.keys(campana)) {
    if (!permitidas.has(k)) {
      problemas.push(
        `La clave «${k}» no está permitida en campana (solo titulo, relato, epilogo, reglas_campana, pnj, localizaciones).`
      );
    }
  }

  if ('titulo' in campana) validarTextoHoja(campana.titulo, 'campana.titulo', 120, problemas);
  if ('relato' in campana) validarTextoHoja(campana.relato, 'campana.relato', 6000, problemas);
  if ('epilogo' in campana) validarTextoHoja(campana.epilogo, 'campana.epilogo', 6000, problemas);

  if ('reglas_campana' in campana) {
    if (!Array.isArray(campana.reglas_campana)) {
      problemas.push('El campo «campana.reglas_campana» debe ser una lista de textos.');
    } else {
      if (campana.reglas_campana.length > 20) {
        problemas.push('El campo «campana.reglas_campana» no puede contener más de 20 reglas; reduce la lista.');
      }
      for (let i = 0; i < campana.reglas_campana.length; i++) {
        validarTextoHoja(campana.reglas_campana[i], `campana.reglas_campana[${i}]`, 1200, problemas);
      }
    }
  }

  if ('pnj' in campana) {
    if (typeof campana.pnj !== 'object' || campana.pnj === null || Array.isArray(campana.pnj)) {
      problemas.push('El campo «campana.pnj» debe ser un objeto con los nombres de los personajes.');
    } else {
      const claves = Object.keys(campana.pnj);
      if (claves.length > 30) {
        problemas.push('El campo «campana.pnj» no puede tener más de 30 personajes.');
      }
      for (const k of claves) {
        if (k.length > 60 || /[\\\/]|\.\./.test(k)) {
          problemas.push(`La clave de personaje «${k}» no es válida (máximo 60 caracteres y sin «/», «\\» ni «..»).`);
        }
        validarTextoHoja(campana.pnj[k], `campana.pnj.${k}`, 1200, problemas);
      }
    }
  }

  if ('localizaciones' in campana) {
    if (
      typeof campana.localizaciones !== 'object' ||
      campana.localizaciones === null ||
      Array.isArray(campana.localizaciones)
    ) {
      problemas.push('El campo «campana.localizaciones» debe ser un objeto con claves numéricas.');
    } else {
      const nLocs =
        informe?.campana?.localizaciones?.length ??
        informe?.campana?.n_misiones ??
        informe?.misiones?.length ??
        14;
      for (const k of Object.keys(campana.localizaciones)) {
        const num = Number(k);
        if (!Number.isInteger(num) || num < 1 || num > nLocs || String(num) !== k) {
          problemas.push(
            `La clave «${k}» de localizaciones no es válida (debe ser un número de lugar entre 1 y ${nLocs}).`
          );
        } else {
          validarTextoHoja(campana.localizaciones[k], `campana.localizaciones.${k}`, 120, problemas);
        }
      }
    }
  }
}

// Valida exhaustivamente el bloque de misiones comprobando claves enteras 1..N y notas por zona.
function validarMisiones(misiones, informe, problemas) {
  if (typeof misiones !== 'object' || misiones === null || Array.isArray(misiones)) {
    problemas.push('La sección «misiones» debe ser un objeto JSON con las misiones numeradas.');
    return;
  }

  const nMisiones = informe?.misiones?.length ?? informe?.campana?.n_misiones ?? 14;
  const permitidas = new Set(['titulo', 'historia', 'pergamino', 'notas', 'reglas_especiales', 'cierre']);

  for (const mKey of Object.keys(misiones)) {
    const mNum = Number(mKey);
    if (!Number.isInteger(mNum) || mNum < 1 || mNum > nMisiones || String(mNum) !== mKey) {
      problemas.push(`La clave de misión «${mKey}» no es válida (debe ser un número entre 1 y ${nMisiones}).`);
      continue;
    }

    const mData = misiones[mKey];
    if (typeof mData !== 'object' || mData === null || Array.isArray(mData)) {
      problemas.push(`La misión «${mKey}» debe ser un objeto con sus campos de texto.`);
      continue;
    }

    for (const ck of Object.keys(mData)) {
      if (!permitidas.has(ck)) {
        problemas.push(
          `La clave «${ck}» no está permitida en la misión ${mKey} (solo titulo, historia, pergamino, notas, reglas, cierre).`
        );
      }
    }

    if ('titulo' in mData) {
      validarTextoHoja(mData.titulo, `mision_${mKey}.titulo`, 120, problemas);
    }
    if ('historia' in mData) {
      validarTextoHoja(mData.historia, `mision_${mKey}.historia`, 6000, problemas);
    }
    if ('pergamino' in mData) {
      validarTextoHoja(mData.pergamino, `mision_${mKey}.pergamino`, 3000, problemas);
    }
    if ('reglas_especiales' in mData) {
      validarTextoHoja(mData.reglas_especiales, `mision_${mKey}.reglas_especiales`, 3000, problemas);
    }
    if ('cierre' in mData) {
      validarTextoHoja(mData.cierre, `mision_${mKey}.cierre`, 3000, problemas);
    }

    if ('notas' in mData) {
      if (typeof mData.notas !== 'object' || mData.notas === null || Array.isArray(mData.notas)) {
        problemas.push(`El campo «notas» de la misión ${mKey} debe ser un objeto con las letras de cada zona.`);
      } else {
        const infMision = (informe?.misiones ?? []).find((m) => m.orden === mNum);
        const letrasEsperadas = [...new Set((infMision?.zonas ?? []).map((z) => z.letra))].sort();
        const letrasDadas = Object.keys(mData.notas).sort();

        for (const l of letrasEsperadas) {
          if (!Object.prototype.hasOwnProperty.call(mData.notas, l)) {
            problemas.push(`Falta la nota de la zona «${l}» en la misión ${mKey}; descríbela en «notas.${l}».`);
          }
        }
        for (const l of letrasDadas) {
          if (!letrasEsperadas.includes(l)) {
            problemas.push(`La nota «${l}» no pertenece a ninguna zona de la misión ${mKey}; quítala.`);
          }
          validarTextoHoja(mData.notas[l], `mision_${mKey}.notas.${l}`, 1200, problemas);
        }
      }
    }
  }
}

// Revisa el texto pegado validando normalización, límites y estructura según el informe de campaña.
export function revisarTexto(texto, informe) {
  const textoNormalizado = normalizarEntrada(texto);
  const problemas = [];

  if (!textoNormalizado) {
    return {
      ok: false,
      problemas: ['El texto pegado está vacío; pega el JSON con los textos redactados.'],
      texto_normalizado: '',
      objeto: null
    };
  }

  const bytes = new TextEncoder().encode(textoNormalizado).length;
  if (bytes > 262144) {
    return {
      ok: false,
      problemas: ['El texto pegado supera el límite máximo de 256 KiB; reduce su contenido.'],
      texto_normalizado: textoNormalizado,
      objeto: null
    };
  }

  let objeto = null;
  try {
    objeto = JSON.parse(textoNormalizado);
  } catch (err) {
    return {
      ok: false,
      problemas: ['El texto no es un JSON válido. Comprueba llaves, comillas dobles y comas.'],
      texto_normalizado: textoNormalizado,
      objeto: null
    };
  }

  if (typeof objeto !== 'object' || objeto === null || Array.isArray(objeto)) {
    return {
      ok: false,
      problemas: ['El documento debe ser un objeto JSON con las claves de la pieza redactada.'],
      texto_normalizado: textoNormalizado,
      objeto: null
    };
  }

  const clavesRaiz = Object.keys(objeto);
  for (const k of clavesRaiz) {
    if (k !== 'campana' && k !== 'misiones') {
      problemas.push(`La clave «${k}» no está permitida en la raíz (solo se admiten «campana» y «misiones»).`);
    }
  }

  if (!clavesRaiz.includes('campana') && !clavesRaiz.includes('misiones')) {
    problemas.push('El documento debe incluir al menos una sección: «campana» o «misiones».');
  }

  if (objeto.campana !== undefined) {
    validarCampana(objeto.campana, informe, problemas);
  }

  if (objeto.misiones !== undefined) {
    validarMisiones(objeto.misiones, informe, problemas);
  }

  return {
    ok: problemas.length === 0,
    problemas,
    texto_normalizado: textoNormalizado,
    objeto: problemas.length === 0 ? objeto : null
  };
}

// Calcula dinámicamente las piezas de redacción y su estado desde los pendientes del informe.
export function piezasDe(informe) {
  const pendientes = informe?.pendientes ?? [];
  const pendientesSet = new Set(pendientes);
  const resultado = [];

  // Pieza 1: Campaña general
  let totalCampana = 3; // titulo, relato, epilogo
  const nLocs =
    informe?.campana?.localizaciones?.length ??
    informe?.campana?.n_misiones ??
    informe?.misiones?.length ??
    0;
  totalCampana += nLocs;
  totalCampana += Object.keys(informe?.campana?.pnj ?? {}).length;
  totalCampana += (informe?.campana?.reglas_campana ?? []).length;

  let pendientesCampana = 0;
  for (const p of pendientes) {
    if (p.startsWith('campana.')) pendientesCampana++;
  }

  let estadoCampana = 'redactada';
  if (pendientesCampana === 0) {
    estadoCampana = 'redactada';
  } else if (pendientesCampana >= totalCampana) {
    estadoCampana = 'pendiente';
  } else {
    estadoCampana = 'parcial';
  }

  resultado.push({
    pieza: 'campana',
    etiqueta: 'Campaña',
    estado: estadoCampana
  });

  // Piezas siguientes: Misiones 1..N
  const misiones = informe?.misiones ?? [];
  for (const m of misiones) {
    const orden = m.orden;
    const prefijo = `mision_${String(orden).padStart(2, '0')}.`;

    const letrasZonas = new Set((m.zonas ?? []).map((z) => z.letra));
    if (m.texto?.notas && typeof m.texto.notas === 'object') {
      for (const k of Object.keys(m.texto.notas)) {
        letrasZonas.add(k);
      }
    }

    let totalMision = 5 + letrasZonas.size; // titulo, historia, pergamino, reglas_especiales, cierre + notas

    let pendientesMision = 0;
    for (const p of pendientes) {
      if (p.startsWith(prefijo)) pendientesMision++;
    }

    let estadoMision = 'redactada';
    if (pendientesMision === 0) {
      estadoMision = 'redactada';
    } else if (pendientesMision >= totalMision) {
      estadoMision = 'pendiente';
    } else {
      estadoMision = 'parcial';
    }

    resultado.push({
      pieza: orden,
      etiqueta: `Misión ${orden}`,
      estado: estadoMision
    });
  }

  return resultado;
}
