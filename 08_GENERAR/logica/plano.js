// Convierte columna y fila con base cero en referencia alfanumérica del tablero (por ejemplo col 0, fila 0 -> 'A1').
function refDeCelda(col, fila) {
  let c = col + 1;
  let letras = '';
  while (c > 0) {
    const resto = (c - 1) % 26;
    letras = String.fromCharCode(65 + resto) + letras;
    c = Math.floor((c - 1) / 26);
  }
  return `${letras}${fila + 1}`;
}

// Interpreta una coordenada alfanumérica del tablero (por ejemplo 'B3') en columna y fila con base cero.
function celda(ref) {
  if (typeof ref === 'object' && ref !== null && 'col' in ref && 'fila' in ref) {
    return {
      col: Number(ref.col),
      fila: Number(ref.fila)
    };
  }
  const patron = String(ref ?? '').match(/^([A-Z]+)(\d+)/);
  if (!patron) {
    return null;
  }
  let col = 0;
  for (const caracter of patron[1]) {
    col = col * 26 + caracter.charCodeAt(0) - 64;
  }
  return {
    col: col - 1,
    fila: Number(patron[2]) - 1
  };
}

// Descompone una referencia de celda simple ('A1') o rango ('B2:E2') en coordenadas individuales.
function celdasDeRango(ref) {
  if (!ref) {
    return [];
  }
  if (typeof ref === 'object' && ref !== null && 'col' in ref && 'fila' in ref) {
    return [ref];
  }
  if (typeof ref !== 'string') {
    return [];
  }
  const limpio = ref.trim();
  const partes = limpio.split(':');
  if (partes.length === 1) {
    const c = celda(partes[0]);
    return c ? [c] : [];
  }
  const cInicio = celda(partes[0]);
  const cFin = celda(partes[1]);
  if (!cInicio || !cFin) {
    return [];
  }
  const minCol = Math.min(cInicio.col, cFin.col);
  const maxCol = Math.max(cInicio.col, cFin.col);
  const minFila = Math.min(cInicio.fila, cFin.fila);
  const maxFila = Math.max(cInicio.fila, cFin.fila);
  const resultado = [];
  for (let f = minFila; f <= maxFila; f++) {
    for (let c = minCol; c <= maxCol; c++) {
      resultado.push({ col: c, fila: f });
    }
  }
  return resultado;
}

// Crea una estructura de marca para posicionar una entidad en el plano.
function marca(posicionOEntidad, tipo, id) {
  const referencia =
    typeof posicionOEntidad === 'string'
      ? posicionOEntidad
      : (posicionOEntidad?.at ?? posicionOEntidad);
  const coordenada = celda(referencia);
  if (!coordenada) {
    return null;
  }
  const at =
    typeof referencia === 'string'
      ? referencia
      : refDeCelda(coordenada.col, coordenada.fila);
  return {
    ...coordenada,
    at,
    tipo,
    id
  };
}

// Extrae la información geométrica y marcas de una misión para construir su plano en planta.
export function planoDe(paquete) {
  const t = paquete?.tablero ?? {};
  const q = paquete?.quest ?? {};
  const plan = paquete?.plan ?? {};
  const jefeId = plan?.jefe?.id;
  const jefeAt = plan?.jefe?.at;

  let jefeAsignado = false;
  const marcasMonstruos = (q.monsters ?? []).map((x) => {
    const at = typeof x === 'string' ? x : x?.at;
    const id = typeof x === 'string' ? undefined : x?.kind;
    const coincideAt = Boolean(jefeAt && at === jefeAt);
    const coincideId = Boolean(!jefeAt && jefeId && id === jefeId);
    const esJefe = !jefeAsignado && (coincideAt || coincideId);
    if (esJefe) {
      jefeAsignado = true;
    }
    return marca(x, esJefe ? 'jefe' : 'monstruo', id);
  });
  const marcasMuebles = (q.furniture ?? []).map((x) => marca(x, 'mueble', x?.kind));
  const marcasTrampas = (q.traps ?? []).map((x) => marca(x, 'trampa', x?.kind));

  const marcas = [...marcasMonstruos, ...marcasMuebles, ...marcasTrampas].filter(Boolean);

  if (!jefeAsignado && jefeAt) {
    const marcaJefe = marca(jefeAt, 'jefe', jefeId);
    if (marcaJefe) {
      marcas.push(marcaJefe);
      jefeAsignado = true;
    }
  }

  return {
    ancho: t.cols,
    alto: t.rows,
    celdas: q.rock ?? t.cell_type ?? [],
    rocas: q.rock ?? [],
    paredes: {
      horizontales: t.hwalls ?? [],
      verticales: t.vwalls ?? []
    },
    puertas: q.doors ?? [],
    escalera: q.stairs ?? null,
    marcas,
    tablero: t,
    quest: q,
    plan
  };
}

// Crea un elemento SVG respetando entornos con o sin soporte de espacios de nombres XML (SVG NS).
function crearElementoSvg(doc, etiqueta) {
  if (typeof doc.createElementNS === 'function') {
    return doc.createElementNS('http://www.w3.org/2000/svg', etiqueta);
  }
  return doc.createElement(etiqueta);
}

// Dibuja el elemento SVG vectorial que representa el plano técnico del tablero de la misión.
export function dibujarPlano(doc, planoOriginal) {
  let plano = planoOriginal;
  if (!plano?.marcas && (plano?.quest || plano?.tablero)) {
    plano = planoDe(plano);
  }

  const ancho = plano?.ancho ?? plano?.tablero?.cols ?? 26;
  const alto = plano?.alto ?? plano?.tablero?.rows ?? 19;

  const svg = crearElementoSvg(doc, 'svg');
  svg.setAttribute('data-generar', 'plano');
  svg.setAttribute('viewBox', `0 0 ${ancho} ${alto}`);
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Plano de la misión');

  function poner(etiqueta, atributos) {
    const elemento = crearElementoSvg(doc, etiqueta);
    for (const [clave, valor] of Object.entries(atributos)) {
      elemento.setAttribute(clave, String(valor));
    }
    svg.append(elemento);
    return elemento;
  }

  poner('rect', {
    'data-capa': 'suelo',
    x: 0,
    y: 0,
    width: ancho,
    height: alto,
    fill: '#ddd'
  });

  const rocasPintadas = new Set();
  function ponerRoca(col, fila) {
    if (col < 0 || fila < 0 || col >= ancho || fila >= alto) {
      return;
    }
    const clave = `${col},${fila}`;
    if (rocasPintadas.has(clave)) {
      return;
    }
    rocasPintadas.add(clave);
    poner('rect', {
      'data-capa': 'roca',
      x: col,
      y: fila,
      width: 1,
      height: 1,
      fill: '#333'
    });
  }

  const listaRocas = plano?.rocas ?? plano?.quest?.rock ?? [];
  if (Array.isArray(listaRocas) && listaRocas.length > 0) {
    for (const ref of listaRocas) {
      for (const c of celdasDeRango(ref)) {
        ponerRoca(c.col, c.fila);
      }
    }
  } else if (Array.isArray(plano?.celdas)) {
    for (let f = 0; f < plano.celdas.length; f++) {
      const fila = plano.celdas[f];
      if (Array.isArray(fila)) {
        for (let col = 0; col < fila.length; col++) {
          const val = fila[col];
          if (val === 'rock' || val === 0 || val === '#' || val === 'X') {
            ponerRoca(col, f);
          }
        }
      } else if (typeof fila === 'string') {
        const limpio = fila.trim();
        if (/^[A-Z]+\d+/.test(limpio)) {
          for (const c of celdasDeRango(limpio)) {
            ponerRoca(c.col, c.fila);
          }
        } else {
          for (let col = 0; col < fila.length; col++) {
            const ch = fila[col];
            if (ch === '#' || ch === 'X') {
              ponerRoca(col, f);
            }
          }
        }
      }
    }
  }

  const paredesHorizontales =
    plano?.paredes?.horizontales ?? plano?.tablero?.hwalls ?? [];
  for (const par of paredesHorizontales) {
    const [x, y] = par;
    poner('line', {
      'data-capa': 'pared',
      x1: x - 1,
      y1: y - 1,
      x2: x,
      y2: y - 1,
      stroke: '#222',
      'stroke-width': 0.08
    });
  }

  const paredesVerticales =
    plano?.paredes?.verticales ?? plano?.tablero?.vwalls ?? [];
  for (const par of paredesVerticales) {
    const [x, y] = par;
    poner('line', {
      'data-capa': 'pared',
      x1: x - 1,
      y1: y - 1,
      x2: x - 1,
      y2: y,
      stroke: '#222',
      'stroke-width': 0.08
    });
  }

  const puertas = plano?.puertas ?? plano?.quest?.doors ?? [];
  for (const puerta of puertas) {
    const ref = puerta?.at ?? puerta;
    const c = celda(ref);
    if (c) {
      const at = typeof ref === 'string' ? ref : refDeCelda(c.col, c.fila);
      poner('rect', {
        'data-capa': 'puerta',
        'data-at': at,
        x: c.col + 0.25,
        y: c.fila + 0.4,
        width: 0.5,
        height: 0.2,
        fill: '#8b5a2b'
      });
    }
  }

  const escalera = plano?.escalera ?? plano?.quest?.stairs;
  if (escalera) {
    const ref = escalera?.at ?? escalera;
    const c = celda(ref);
    if (c) {
      const at = typeof ref === 'string' ? ref : refDeCelda(c.col, c.fila);
      const textoEscalera = poner('text', {
        'data-capa': 'escalera',
        'data-at': at,
        x: c.col + 0.15,
        y: c.fila + 0.75,
        'font-size': 0.7,
        fill: '#064'
      });
      textoEscalera.textContent = '≋';
    }
  }

  const marcas = plano?.marcas ?? [];
  for (const m of marcas) {
    if (!m) {
      continue;
    }
    const x = m.col + 0.5;
    const y = m.fila + 0.5;
    const at = m.at ?? refDeCelda(m.col, m.fila);
    if (m.tipo === 'monstruo') {
      poner('circle', {
        'data-capa': 'monstruo',
        'data-at': at,
        cx: x,
        cy: y,
        r: 0.25,
        fill: '#c22'
      });
    } else if (m.tipo === 'jefe') {
      const textoJefe = poner('text', {
        'data-capa': 'jefe',
        'data-at': at,
        x: x - 0.35,
        y: y + 0.3,
        'font-size': 0.9,
        fill: '#900'
      });
      textoJefe.textContent = '★';
    } else if (m.tipo === 'mueble') {
      poner('rect', {
        'data-capa': 'mueble',
        'data-at': at,
        x: x - 0.25,
        y: y - 0.25,
        width: 0.5,
        height: 0.5,
        fill: '#865'
      });
    } else if (m.tipo === 'trampa') {
      const puntos = `${x},${y - 0.3} ${x - 0.3},${y + 0.25} ${x + 0.3},${y + 0.25}`;
      poner('polygon', {
        'data-capa': 'trampa',
        'data-at': at,
        points: puntos,
        fill: '#e90'
      });
    }
  }

  return svg;
}
