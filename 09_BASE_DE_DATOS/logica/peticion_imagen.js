// Construcción de la petición en texto plano para generar dibujos o cartas (ESPECIFICACION_A10c.md §8). Puro, sin DOM.
const CAMPOS_DESCRIPCION = ['descripcion', 'descripcion_corta', 'texto_carta', 'efecto', 'texto'];
const CIFRAS = [
  ['movimiento', 'Movimiento', false],
  ['ataque', 'Ataque', true],
  ['defensa', 'Defensa', true],
  ['cuerpo', 'Cuerpo', false],
  ['pc', 'Cuerpo', false],
  ['mente', 'Mente', false],
  ['pm', 'Mente', false],
];

function textoPlano(valor) {
  if (valor === null || valor === undefined) return '';
  if (typeof valor === 'boolean' || typeof valor === 'number') return String(valor);
  if (typeof valor === 'string') {
    const limpio = valor.replace(/\s+/gu, ' ').trim();
    return limpio === 'undefined' || limpio === 'null' ? '' : limpio;
  }
  if (Array.isArray(valor)) {
    return valor.map(textoPlano).filter(Boolean).join(' ');
  }
  if (typeof valor === 'object') {
    for (const k of ['texto', 'efecto', 'descripcion', 'nombre']) {
      const t = textoPlano(valor[k]);
      if (t) return t;
    }
    return '';
  }
  return '';
}

function statsDe(entrada) {
  let cifras = entrada?.stats;
  if (Array.isArray(cifras)) {
    const vigente = entrada?.stats_vigentes;
    cifras = cifras.find((s) => s && vigente !== undefined && (s.id === vigente || s.variante === vigente || s.nombre === vigente || s.fuente === vigente))
      ?? (Number.isInteger(vigente) ? cifras[vigente] : null)
      ?? cifras[0];
  }
  if (!cifras || typeof cifras !== 'object' || Array.isArray(cifras)) return '';
  const puestas = new Set();
  const partes = [];
  for (const [clave, nombre, enDados] of CIFRAS) {
    if (puestas.has(nombre)) continue;
    const raw = cifras[clave];
    if (raw === null || raw === undefined || raw === '') continue;
    const t = textoPlano(raw);
    if (!t) continue;
    puestas.add(nombre);
    if (enDados && /^\d+$/u.test(t)) {
      const n = Number(t);
      partes.push(`${nombre} ${n} ${n === 1 ? 'dado' : 'dados'}`);
    } else {
      partes.push(`${nombre} ${t}`);
    }
  }
  return partes.join(' · ');
}

function descripcionDe(entrada) {
  if (!entrada || typeof entrada !== 'object') return '';
  for (const campo of CAMPOS_DESCRIPCION) {
    const t = textoPlano(entrada[campo]);
    if (t) return t;
  }
  return '';
}

function textoDeRegla(entrada, catalogo) {
  if (!entrada || typeof entrada !== 'object') return '';
  if (catalogo === 'hechizos') return textoPlano(entrada.efecto ?? entrada.reglas ?? entrada.regla ?? entrada.texto);
  if (catalogo === 'equipo') return textoPlano(entrada.texto_carta ?? entrada.efecto ?? entrada.reglas ?? entrada.regla ?? entrada.texto);
  if (catalogo === 'trampas') return textoPlano(entrada.reglas) || textoPlano(entrada.regla ?? entrada.efecto ?? entrada.activacion ?? entrada.texto);
  return textoPlano(entrada.habilidad_texto ?? entrada.habilidad ?? entrada.reglas ?? entrada.regla ?? entrada.efecto ?? entrada.texto);
}

/** Rellena la plantilla de `peticion_imagen.json` para una ficha y un tipo (`'miniatura'` o `'carta'`). */
export function construirPeticion(plantillas, entrada, catalogo, tipo) {
  if (!plantillas || typeof plantillas !== 'object') return '';
  const esCarta = tipo === 'carta';
  const plantilla = esCarta ? plantillas.carta : plantillas.dibujo;
  if (typeof plantilla !== 'string' || !plantilla) return '';

  const valores = {
    tipo: textoPlano(plantillas.tipos?.[catalogo]),
    nombre: textoPlano(entrada?.nombre),
    descripcion: descripcionDe(entrada),
    cifras: statsDe(entrada),
    texto: textoDeRegla(entrada, catalogo),
    estilo: textoPlano(esCarta ? plantillas.estilo_carta : plantillas.estilo_dibujo),
  };

  const lineas = [];
  for (const linea of plantilla.split(/\r?\n/u)) {
    const huecos = [...linea.matchAll(/\{([a-z0-9_]+)\}/gu)];
    if (huecos.length > 0 && huecos.every((m) => !valores[m[1]])) {
      continue;
    }
    lineas.push(linea.replace(/\{([a-z0-9_]+)\}/gu, (_, clave) => valores[clave] ?? ''));
  }
  return lineas.join('\n').replace(/\n{3,}/gu, '\n\n').trim();
}
