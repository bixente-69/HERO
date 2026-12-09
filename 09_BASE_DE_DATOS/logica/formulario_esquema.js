// Clona profundamente un objeto, array o valor primitivo para evitar mutaciones no deseadas.
function clonarProfundo(valor) {
  if (valor === null || typeof valor !== 'object') {
    return valor;
  }
  if (Array.isArray(valor)) {
    return valor.map(clonarProfundo);
  }
  const copia = {};
  for (const [clave, val] of Object.entries(valor)) {
    copia[clave] = clonarProfundo(val);
  }
  return copia;
}

// Obtiene el valor anidado en un objeto siguiendo una ruta declarativa con puntos.
function obtenerRuta(objeto, ruta) {
  if (!objeto || typeof objeto !== 'object') return undefined;
  const partes = ruta.split('.');
  let actual = objeto;
  for (const parte of partes) {
    if (actual === null || actual === undefined || typeof actual !== 'object') {
      return undefined;
    }
    actual = actual[parte];
  }
  return actual;
}

// Establece un valor anidado en un objeto siguiendo una ruta declarativa con puntos.
function establecerRuta(objeto, ruta, valor) {
  if (!objeto || typeof objeto !== 'object') return;
  const partes = ruta.split('.');
  let actual = objeto;
  for (let i = 0; i < partes.length - 1; i++) {
    const parte = partes[i];
    if (!actual[parte] || typeof actual[parte] !== 'object') {
      actual[parte] = {};
    }
    actual = actual[parte];
  }
  actual[partes[partes.length - 1]] = valor;
}

// Elimina una propiedad anidada en un objeto siguiendo una ruta declarativa con puntos.
function eliminarRuta(objeto, ruta) {
  if (!objeto || typeof objeto !== 'object') return;
  const partes = ruta.split('.');
  let actual = objeto;
  for (let i = 0; i < partes.length - 1; i++) {
    actual = actual[partes[i]];
    if (!actual || typeof actual !== 'object') return;
  }
  delete actual[partes[partes.length - 1]];
}

// Indica si un valor se considera vacío (cadena vacía, nulo, indefinido o array sin elementos).
function esVacio(valor) {
  if (valor === '' || valor === null || valor === undefined) return true;
  if (typeof valor === 'string' && valor.trim() === '') return true;
  if (Array.isArray(valor) && valor.length === 0) return true;
  return false;
}

// Genera una etiqueta legible a partir del identificador de ruta de un campo.
function etiquetaDeRuta(ruta) {
  if (ruta === 'id') return 'ID';
  if (ruta === 'nombre') return 'Nombre';
  const trozo = ruta.split('.').pop().replace(/\[\]/g, '');
  const conEspacios = trozo.replace(/_/g, ' ').trim();
  if (!conEspacios) return ruta;
  return conEspacios.charAt(0).toUpperCase() + conEspacios.slice(1);
}

// Busca la ayuda explicativa de un campo en el diccionario de documentación del esquema.
function buscarAyuda(ruta, camposAyuda) {
  if (!camposAyuda || typeof camposAyuda !== 'object') return '';
  if (typeof camposAyuda[ruta] === 'string') return camposAyuda[ruta];

  const ultimo = ruta.split('.').pop().replace(/\[\]/g, '');
  if (typeof camposAyuda[ultimo] === 'string') return camposAyuda[ultimo];

  for (const [clave, texto] of Object.entries(camposAyuda)) {
    const partes = clave.split(/[,/]/).map((p) => p.trim());
    if (partes.includes(ruta) || partes.includes(ultimo)) {
      return texto;
    }
  }
  return '';
}

// Traduce un tipo o especificación del esquema declarativo a los tipos del formulario.
function partesDeTipo(tipoEsquema) {
  // El esquema admite «int|null» (texto con barra) o ['int', 'null'] (lista): son lo mismo.
  if (Array.isArray(tipoEsquema)) return tipoEsquema;
  return typeof tipoEsquema === 'string' ? tipoEsquema.split('|').map((x) => x.trim()) : [];
}

function mapearTipo(tipoEsquema) {
  if (!tipoEsquema) return 'texto';
  const t = partesDeTipo(tipoEsquema).find((x) => x !== 'null');
  if (!t) return 'texto';
  switch (t) {
    case 'int':
      return 'entero';
    case 'float':
    case 'num':
      return 'numero';
    case 'bool':
      return 'booleano';
    case 'list':
      return 'lista';
    case 'dict':
      return 'json';
    case 'texto':
      return 'texto_largo';
    case 'str':
    default:
      return 'texto';
  }
}

// Comprueba si una especificación de tipos admite valores nulos.
function esNulable(tipoEsquema) {
  return partesDeTipo(tipoEsquema).includes('null');
}

// Comprueba si un valor cumple las condiciones declaradas de activación de un campo.
function cumpleCondicion(condicion, valores) {
  if (!condicion || typeof condicion !== 'object') return true;
  if (condicion.si && typeof condicion.si === 'object') {
    for (const [clave, esperado] of Object.entries(condicion.si)) {
      const actual = valores?.[clave];
      const listaEsperada = Array.isArray(esperado) ? esperado : [esperado];
      if (!listaEsperada.some((esp) => esp === actual)) {
        return false;
      }
    }
  }
  if (condicion.si_no && typeof condicion.si_no === 'object') {
    for (const [clave, esperado] of Object.entries(condicion.si_no)) {
      const actual = valores?.[clave];
      const listaEsperada = Array.isArray(esperado) ? esperado : [esperado];
      if (listaEsperada.some((esp) => esp === actual)) {
        return false;
      }
    }
  }
  return true;
}

// Genera la lista de descriptores de campo y grupos a partir del esquema declarativo de un catálogo.
// Tipo del esquema que corresponde al valor con el que una condición compara un campo que el esquema no declara.
function tipoDeValorComparado(valor) {
  if (typeof valor === 'boolean') return 'bool';
  if (typeof valor === 'number') return Number.isInteger(valor) ? 'int' : 'num';
  return 'str';
}

// Tipo que dan los datos reales a una ruta sin tipo en el esquema: todo sí/no, todo entero o todo número.
function tipoInferidoDeMuestra(ruta, muestra) {
  const valores = (Array.isArray(muestra) ? muestra : []).map((e) => obtenerRuta(e, ruta)).filter((v) => v !== undefined && v !== null);
  if (!valores.length) return null;
  if (valores.every((v) => typeof v === 'boolean')) return 'bool';
  if (valores.every((v) => Number.isInteger(v))) return 'int';
  if (valores.every((v) => typeof v === 'number')) return 'num';
  return null;
}

// `muestra` (opcional): entradas reales del catálogo, para dar tipo a los campos que el esquema cita sin tipo.
export function camposDesdeEsquema(meta, muestra = []) {
  const m = meta?.esquema ? meta : (meta?._meta ?? meta ?? {});
  const esquema = m.esquema ?? {};
  const ayudas = m.campos ?? {};
  // Textos en lenguaje de jugador (decisión 143-144): `_meta.ayuda_jugador[ruta] = {etiqueta, ayuda, opciones}`. Lo que falte cae al texto de siempre.
  const sugerenciasMap = m.sugerencias && typeof m.sugerencias === 'object' ? m.sugerencias : {}; // frases hechas para campos de texto libre
  const jugador = m.ayuda_jugador && typeof m.ayuda_jugador === 'object' ? m.ayuda_jugador : {};
  const deJugador = (clave) => (jugador[clave] && typeof jugador[clave] === 'object' ? jugador[clave] : null);

  const obligatoriosSet = new Set(esquema.obligatorios ?? []);
  const noVaciosSet = new Set(esquema.no_vacios ?? []);
  const ficherosSet = new Set(esquema.ficheros ?? []);
  const tiposMap = { ...(esquema.tipos ?? {}) };
  const enumsMap = { ...(esquema.enums ?? {}) };
  // Un `null` dentro de una lista del esquema solo sirve para que el validador deje pasar las piezas que no tienen ese dato; no es una opción que se elija.
  for (const clave of Object.keys(enumsMap)) if (Array.isArray(enumsMap[clave])) enumsMap[clave] = enumsMap[clave].filter((v) => v !== null);
  const referenciasMap = { ...(esquema.referencias ?? {}) };
  const abiertosSet = new Set(esquema.enums_abiertos ?? []); // G3: listas que el jugador puede ampliar con una opción nueva

  // Diccionario para registrar condiciones asociadas a rutas declaradas en condicionales
  const condicionesRutas = new Map();
  const condicionales = Array.isArray(esquema.condicionales) ? esquema.condicionales : [];
  for (const cond of condicionales) {
    const condicion = {
      ...(cond.si ? { si: cond.si } : {}),
      ...(cond.si_no ? { si_no: cond.si_no } : {})
    };
    for (const r of cond.obligatorios ?? []) {
      obligatoriosSet.add(r);
      condicionesRutas.set(r, condicion);
    }
    for (const r of cond.no_vacios ?? []) {
      noVaciosSet.add(r);
      condicionesRutas.set(r, condicion);
    }
    for (const r of cond.ficheros ?? []) {
      ficherosSet.add(r);
      condicionesRutas.set(r, condicion);
    }
    for (const [r, tipo] of Object.entries(cond.tipos ?? {})) {
      tiposMap[r] = tipo;
      condicionesRutas.set(r, condicion);
    }
    for (const [r, en] of Object.entries(cond.enums ?? {})) {
      enumsMap[r] = en;
      condicionesRutas.set(r, condicion);
    }
    for (const [r, ref] of Object.entries(cond.referencias ?? {})) {
      referenciasMap[r] = ref;
      condicionesRutas.set(r, condicion);
    }
    for (const [r, valor] of [...Object.entries(cond.si ?? {}), ...Object.entries(cond.si_no ?? {})]) {
      if (!(r in tiposMap)) tiposMap[r] = tipoDeValorComparado(Array.isArray(valor) ? valor[0] : valor);
    }
  }

  // Recolectar todas las rutas citadas en el esquema
  const todasLasRutas = new Set([
    ...obligatoriosSet,
    ...noVaciosSet,
    ...ficherosSet,
    ...Object.keys(tiposMap),
    ...Object.keys(enumsMap),
    ...Object.keys(referenciasMap)
  ]);

  // Un campo citado sin tipo toma el de los datos reales (así «movimiento» se guarda como número y no como texto).
  for (const ruta of todasLasRutas) {
    if (ruta in tiposMap || ruta.includes('[]')) continue;
    const inferido = tipoInferidoDeMuestra(ruta, muestra);
    if (inferido) tiposMap[ruta] = inferido;
  }

  // Identificar subrutas de listas de grupos (fases[].etiqueta) y elementos de listas (alias[])
  const subcamposDeLista = new Map();
  const listasElementosSimples = new Set();
  const rutasPuntuales = new Set();

  for (const r of todasLasRutas) {
    const indiceCorchete = r.indexOf('[]');
    if (indiceCorchete !== -1) {
      const nombreLista = r.slice(0, indiceCorchete);
      const resto = r.slice(indiceCorchete + 2);
      if (resto.startsWith('.')) {
        const subcampo = resto.slice(1);
        if (!subcamposDeLista.has(nombreLista)) {
          subcamposDeLista.set(nombreLista, new Set());
        }
        subcamposDeLista.get(nombreLista).add(subcampo);
      } else {
        listasElementosSimples.add(nombreLista);
      }
    } else {
      rutasPuntuales.add(r);
    }
  }

  // Descartar objetos que son solo contenedores de subrutas directas (por ejemplo stats cuando hay stats.movimiento)
  const rutasParaCampos = new Set();
  for (const r of rutasPuntuales) {
    const tieneSubrutas = Array.from(rutasPuntuales).some((otra) => otra !== r && otra.startsWith(r + '.'));
    if (!tieneSubrutas) {
      rutasParaCampos.add(r);
    }
  }

  // Añadir campos base fijos obligatorios y de miniatura
  rutasParaCampos.add('id');
  rutasParaCampos.add('nombre');
  rutasParaCampos.add('miniatura');
  rutasParaCampos.add('miniatura_estado');

  // Añadir nombres base de listas identificadas
  for (const lista of subcamposDeLista.keys()) {
    rutasParaCampos.add(lista);
  }
  for (const lista of listasElementosSimples) {
    rutasParaCampos.add(lista);
  }

  const campos = [];

  for (const ruta of rutasParaCampos) {
    const esId = ruta === 'id';
    const esNombre = ruta === 'nombre';
    const esMiniatura = ruta === 'miniatura' || ruta === 'miniatura_estado';

    const obligatorio = esId || esNombre || obligatoriosSet.has(ruta);
    const noVacio = esId || esNombre || noVaciosSet.has(ruta) || tiposMap[ruta] === 'texto';
    const fichero = ficherosSet.has(ruta) || (ruta === 'miniatura');
    const condicion = condicionesRutas.get(ruta) ?? null;
    const nulable = esNulable(tiposMap[ruta]);

    // Asignación de grupo según si tiene subruta o si es obligatorio/opcional
    let grupo = 'principal';
    if (ruta.includes('.')) {
      grupo = ruta.split('.')[0];
    } else if (!obligatorio && !esMiniatura) {
      grupo = 'Más campos';
    }

    // Caso lista de grupos con subcampos
    if (subcamposDeLista.has(ruta)) {
      const subcamposDesc = [];
      for (const sub of subcamposDeLista.get(ruta)) {
        const rutaCompleta = `${ruta}[].${sub}`;
        const subTipoRaw = tiposMap[rutaCompleta];
        const subTipo = mapearTipo(subTipoRaw);
        subcamposDesc.push({
          ruta: sub,
          rutaCompleta,
          etiqueta: deJugador(rutaCompleta)?.etiqueta ?? etiquetaDeRuta(sub),
          ayuda: deJugador(rutaCompleta)?.ayuda ?? (buscarAyuda(rutaCompleta, ayudas) || buscarAyuda(sub, ayudas)),
          opciones: deJugador(rutaCompleta)?.opciones ?? null,
          tipo: subTipo,
          obligatorio: obligatoriosSet.has(rutaCompleta),
          nulable: esNulable(subTipoRaw),
          enumeracion: enumsMap[rutaCompleta] ?? null,
          referencia: referenciasMap[rutaCompleta] ?? null,
          fichero: ficherosSet.has(rutaCompleta),
          noVacio: noVaciosSet.has(rutaCompleta) || subTipoRaw === 'texto',
          condicion: condicionesRutas.get(rutaCompleta) ?? null,
          grupo,
          lista: null,
          subcampos: null,
          oculto: false
        });
      }

      campos.push({
        ruta,
        etiqueta: deJugador(ruta)?.etiqueta ?? etiquetaDeRuta(ruta),
        ayuda: deJugador(ruta)?.ayuda ?? buscarAyuda(ruta, ayudas),
        opciones: deJugador(ruta)?.opciones ?? null,
        tipo: 'lista',
        obligatorio,
        nulable,
        enumeracion: enumsMap[ruta] ?? null,
        referencia: referenciasMap[ruta] ?? null,
        fichero: ficherosSet.has(ruta),
        noVacio,
        condicion,
        grupo,
        lista: 'grupo',
        subcampos: subcamposDesc,
        oculto: esMiniatura
      });
      continue;
    }

    // Caso lista de elementos simples
    if (listasElementosSimples.has(ruta) || tiposMap[ruta] === 'list' || Array.isArray(tiposMap[ruta]) && tiposMap[ruta].includes('list')) {
      const rutaElem = `${ruta}[]`;
      const elemTipoRaw = tiposMap[rutaElem] || 'str';
      const elemTipo = mapearTipo(elemTipoRaw);
      const enumeracion = enumsMap[ruta] ?? enumsMap[rutaElem] ?? null;
      const referencia = referenciasMap[ruta] ?? referenciasMap[rutaElem] ?? null;

      campos.push({
        ruta,
        etiqueta: deJugador(ruta)?.etiqueta ?? etiquetaDeRuta(ruta),
        ayuda: deJugador(ruta)?.ayuda ?? buscarAyuda(ruta, ayudas),
        opciones: deJugador(ruta)?.opciones ?? null,
        tipo: 'lista',
        obligatorio,
        nulable,
        enumeracion,
        referencia,
        fichero: ficherosSet.has(ruta) || ficherosSet.has(rutaElem),
        noVacio: noVacio || noVaciosSet.has(rutaElem),
        condicion,
        grupo,
        lista: elemTipo,
        subcampos: null,
        oculto: esMiniatura
      });
      continue;
    }

    // Campo regular
    const tipoRaw = tiposMap[ruta];
    let tipo = mapearTipo(tipoRaw);
    if (esId || esNombre) {
      tipo = 'texto';
    }

    const enumeracion = enumsMap[ruta] ?? (ruta === 'miniatura_estado' ? ['oficial_ficha', 'simbolo_mapa', 'adaptada', 'pendiente']
      : ruta === 'origen' ? PROCEDENCIAS : null);
    const referencia = referenciasMap[ruta] ?? null;

    campos.push({
      ruta,
      etiqueta: deJugador(ruta)?.etiqueta ?? etiquetaDeRuta(ruta),
      ayuda: deJugador(ruta)?.ayuda ?? buscarAyuda(ruta, ayudas),
      opciones: deJugador(ruta)?.opciones ?? null,
      tipo,
      obligatorio,
      nulable,
      enumeracion,
      referencia,
      enumeracionAbierta: Boolean(enumeracion) && abiertosSet.has(ruta),
      sugerencias: !enumeracion && Array.isArray(sugerenciasMap[ruta]) ? sugerenciasMap[ruta].filter((x) => typeof x === 'string') : null,
      fichero,
      noVacio,
      condicion,
      grupo,
      lista: null,
      subcampos: null,
      oculto: esMiniatura
    });
  }

  // Ordenar campos: id primero, luego nombre, después obligatorios, y finalmente opcionales
  campos.sort((a, b) => {
    if (a.ruta === 'id') return -1;
    if (b.ruta === 'id') return 1;
    if (a.ruta === 'nombre') return -1;
    if (b.ruta === 'nombre') return 1;
    if (a.obligatorio && !b.obligatorio) return -1;
    if (!a.obligatorio && b.obligatorio) return 1;
    return a.ruta.localeCompare(b.ruta);
  });

  const grupos = [...new Set(campos.map((c) => c.grupo).filter(Boolean))];

  return { campos, grupos };
}

// Extrae un mapa plano de valores a partir de una entrada existente para rellenar el formulario.
export function valoresDe(entrada, campos) {
  const valores = {};
  const listaCampos = Array.isArray(campos) ? campos : [];

  for (const campo of listaCampos) {
    const val = obtenerRuta(entrada, campo.ruta);
    if (val !== undefined) {
      valores[campo.ruta] = clonarProfundo(val);
    } else if (campo.tipo === 'booleano') {
      valores[campo.ruta] = campo.nulable ? null : false;
    } else if (campo.tipo === 'lista') {
      valores[campo.ruta] = [];
    } else if (campo.tipo === 'entero' || campo.tipo === 'numero') {
      valores[campo.ruta] = campo.nulable ? null : '';
    } else if (campo.tipo === 'json') {
      valores[campo.ruta] = null;
    } else {
      valores[campo.ruta] = campo.nulable ? null : '';
    }
  }

  return valores;
}

// Convierte un valor de formulario según el tipo esperado del descriptor de campo.
function convertirValor(valor, campo) {
  if (valor === null || valor === undefined) return valor;
  if (campo.tipo === 'entero') {
    if (typeof valor === 'number') return Math.round(valor);
    if (typeof valor === 'string') {
      const limpio = valor.trim();
      if (!limpio) return '';
      const n = parseInt(limpio, 10);
      return Number.isNaN(n) ? valor : n;
    }
  }
  if (campo.tipo === 'numero') {
    if (typeof valor === 'number') return valor;
    if (typeof valor === 'string') {
      const limpio = valor.trim();
      if (!limpio) return '';
      const n = parseFloat(limpio);
      return Number.isNaN(n) ? valor : n;
    }
  }
  if (campo.tipo === 'booleano') {
    if (typeof valor === 'boolean') return valor;
    if (valor === 'true' || valor === 1 || valor === '1') return true;
    if (valor === 'false' || valor === 0 || valor === '0') return false;
  }
  if (campo.tipo === 'json' && typeof valor === 'string') {
    const limpio = valor.trim();
    if (!limpio) return null;
    try {
      return JSON.parse(limpio);
    } catch {
      return valor;
    }
  }
  return valor;
}

// Un «no» que no estaba solo se escribe si es obligatorio y su grupo existe (o el campo no está dentro de un grupo).
function debeEscribirFalso(resultado, campo) {
  if (!campo.obligatorio) return false;
  const punto = campo.ruta.lastIndexOf('.');
  if (punto === -1) return true;
  const grupo = obtenerRuta(resultado, campo.ruta.slice(0, punto));
  return grupo !== null && typeof grupo === 'object';
}

// Escribe, conserva o quita UN campo de la entrada que se está construyendo.
function aplicarCampo(resultado, base, campo, valorOriginal) {
  const valorConvertido = convertirValor(valorOriginal, campo);
  const valorBase = base ? obtenerRuta(base, campo.ruta) : undefined;
  const estabaEnBase = valorBase !== undefined;
  const eraVacioEnBase = valorBase === null || valorBase === ''
    || (Array.isArray(valorBase) && valorBase.length === 0);
  const esVacioAhora = valorConvertido === '' || valorConvertido === null
    || (Array.isArray(valorConvertido) && valorConvertido.length === 0);

  // Ausente = «no»: un sí/no que no estaba y queda en «no» no se escribe (salvo el obligatorio de un grupo que existe).
  if (campo.tipo === 'booleano' && valorConvertido === false && !estabaEnBase && !debeEscribirFalso(resultado, campo)) {
    eliminarRuta(resultado, campo.ruta);
    return;
  }
  // Un valor vacío nunca se escribe si no estaba (ni siquiera uno obligatorio: el servidor dirá «falta»);
  // si ya estaba vacío en la base, se conserva tal cual (null sigue siendo null).
  if (esVacioAhora) {
    if (estabaEnBase && eraVacioEnBase) {
      establecerRuta(resultado, campo.ruta, clonarProfundo(valorConvertido));
    } else {
      eliminarRuta(resultado, campo.ruta);
    }
  } else if (valorConvertido !== undefined) {
    establecerRuta(resultado, campo.ruta, clonarProfundo(valorConvertido));
  }
}

// De dónde sale una ficha: los valores que admite el comprobador de catálogos (sus nombres para el jugador están en la ayuda de cada catálogo).
const PROCEDENCIAS = ['propia', 'heroquest', 'descent', 'mezo', 'fan'];

// Código interno propuesto a partir del nombre: minúsculas sin acentos y guion bajo, sin repetir uno que ya exista.
export function codigoDesdeNombre(nombre, existentes = []) {
  const base = String(nombre ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60).replace(/_+$/g, '');
  if (!base) return '';
  const usados = new Set(existentes);
  let codigo = base;
  for (let n = 2; usados.has(codigo); n += 1) codigo = `${base}_${n}`;
  return codigo;
}

// Construye una entrada anidada combinando los valores del formulario y conservando los datos base no editados.
export function construirEntrada(campos, valores, base) {
  const resultado = base && typeof base === 'object' ? clonarProfundo(base) : {};
  const aplicables = (Array.isArray(campos) ? campos : []).filter((campo) => valores && campo.ruta in valores);
  // Primero lo que no es sí/no: así se sabe qué grupos (p. ej. stats) acaban existiendo.
  for (const campo of aplicables.filter((c) => c.tipo !== 'booleano')) {
    aplicarCampo(resultado, base, campo, valores[campo.ruta]);
  }
  for (const campo of aplicables.filter((c) => c.tipo === 'booleano')) {
    aplicarCampo(resultado, base, campo, valores[campo.ruta]);
  }
  return resultado;
}

// Filtra los campos del formulario que están activos según el cumplimiento de sus condiciones dinámicas.
export function camposActivos(campos, valores) {
  if (!Array.isArray(campos)) return [];
  return campos.filter((c) => cumpleCondicion(c.condicion, valores));
}

// Genera avisos preventivos locales de validación que orientan al usuario sin bloquear el envío al servidor.
export function avisosPrevios(campos, valores) {
  const avisos = [];
  const activos = camposActivos(campos, valores);

  for (const campo of activos) {
    const val = valores?.[campo.ruta];

    if (campo.obligatorio && esVacio(val)) {
      avisos.push({
        campo: campo.ruta,
        mensaje: `El campo ${campo.etiqueta} es obligatorio.`
      });
      continue;
    }

    if (campo.noVacio && val !== undefined && val !== null && esVacio(val)) {
      avisos.push({
        campo: campo.ruta,
        mensaje: `${campo.etiqueta} no puede estar vacío.`
      });
      continue;
    }

    if (campo.tipo === 'entero' && val !== '' && val !== null && val !== undefined) {
      if (typeof val === 'string' && !/^-?\d+$/.test(val.trim())) {
        avisos.push({
          campo: campo.ruta,
          mensaje: `${campo.etiqueta} debe ser un número entero.`
        });
      }
    }

    if (campo.ruta === 'id' && typeof val === 'string' && val.trim() !== '') {
      if (/[A-Z]/.test(val) || /[/|\\]/.test(val) || !/^[a-z0-9_]+$/.test(val)) {
        avisos.push({
          campo: 'id',
          mensaje: 'El código interno solo puede llevar minúsculas sin acentos, números y guion bajo.'
        });
      }
    }
  }

  return avisos;
}
