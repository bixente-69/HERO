// Validación de miniaturas por bytes (PNG/JPEG/WebP), sin librerías externas.

export const TIPOS_IMAGEN = {
  png: { ext: 'png', tipo: 'image/png' },
  jpeg: { ext: 'jpg', tipo: 'image/jpeg' },
  webp: { ext: 'webp', tipo: 'image/webp' },
};

const LIMITE_IMAGEN = 2 * 1024 * 1024; // 2 MiB
const LADO_MAXIMO = 1024;
const FIRMA_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** Lanza un error tipado con código y estado HTTP. */
function fallo(error, estado) {
  throw { error, estado };
}

/** Devuelve el tipo real de la imagen según los bytes mágicos. */
function detectarTipo(b) {
  if (b.length >= 8 && b.subarray(0, 8).equals(FIRMA_PNG)) return 'png';
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg';
  const riff = b.subarray(0, 4).toString('latin1');
  const webp = b.subarray(8, 12).toString('latin1');
  if (b.length >= 12 && riff === 'RIFF' && webp === 'WEBP') return 'webp';
  return null;
}

/** Lee ancho/alto de un PNG (IHDR) y exige cierre IEND. */
function leerPng(b) {
  if (b.length < 24) return null;
  if (b.subarray(12, 16).toString('latin1') !== 'IHDR') return null;
  if (b.subarray(b.length - 8, b.length - 4).toString('latin1') !== 'IEND') return null;
  return { ancho: b.readUInt32BE(16), alto: b.readUInt32BE(20) };
}

/** Recorre marcadores JPEG hasta el SOF y devuelve ancho/alto. */
function leerJpeg(b) {
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) { i += 1; continue; }
    const marcador = b[i + 1];
    if (marcador === 0xff) { i += 1; continue; }
    const esSof = marcador >= 0xc0 && marcador <= 0xcf &&
      marcador !== 0xc4 && marcador !== 0xc8 && marcador !== 0xcc;
    if (esSof) return { alto: b.readUInt16BE(i + 5), ancho: b.readUInt16BE(i + 7) };
    if (marcador === 0xd8 || marcador === 0xd9 || marcador === 0x01 ||
      (marcador >= 0xd0 && marcador <= 0xd7)) { i += 2; continue; }
    const longitud = b.readUInt16BE(i + 2);
    if (longitud < 2) return null;
    i += 2 + longitud;
  }
  return null;
}

/** Lee ancho/alto de un WebP (VP8, VP8L o VP8X). */
function leerWebp(b) {
  const cuatro = b.subarray(12, 16).toString('latin1');
  if (cuatro === 'VP8X') {
    if (b.length < 30) return null;
    const ancho = 1 + (b[24] | (b[25] << 8) | (b[26] << 16));
    const alto = 1 + (b[27] | (b[28] << 8) | (b[29] << 16));
    return { ancho, alto };
  }
  if (cuatro === 'VP8L') {
    if (b.length < 25 || b[20] !== 0x2f) return null;
    const bits = (b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24)) >>> 0;
    return { ancho: (bits & 0x3fff) + 1, alto: ((bits >>> 14) & 0x3fff) + 1 };
  }
  if (cuatro === 'VP8 ') {
    if (b.length < 30 || b[23] !== 0x9d || b[24] !== 0x01 || b[25] !== 0x2a) return null;
    return { ancho: (b[26] | (b[27] << 8)) & 0x3fff, alto: (b[28] | (b[29] << 8)) & 0x3fff };
  }
  return null;
}

/** Devuelve las dimensiones según el tipo, o null si no se pueden leer. */
function leerDimensiones(tipo, b) {
  if (tipo === 'png') return leerPng(b);
  if (tipo === 'jpeg') return leerJpeg(b);
  if (tipo === 'webp') return leerWebp(b);
  return null;
}

/**
 * Valida una imagen cruda: bytes, tipo declarado, tamaño y lado <= ladoMaximo (1024 por defecto).
 * Devuelve { tipo, extension, ancho, alto } o lanza { error, estado }.
 */
export function validarImagen(buffer, tipoDeclarado, ladoMaximo = LADO_MAXIMO) {
  const b = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  if (b.length === 0) fallo('miniatura_corrupta', 422);
  if (b.length > LIMITE_IMAGEN) fallo('miniatura_grande', 422);
  const tipo = detectarTipo(b);
  if (!tipo) fallo('miniatura_tipo_no_permitido', 415);
  if (tipoDeclarado && tipoDeclarado !== TIPOS_IMAGEN[tipo].tipo) fallo('miniatura_tipo_no_permitido', 415);
  const dim = leerDimensiones(tipo, b);
  if (!dim) fallo('miniatura_corrupta', 422);
  const tope = typeof ladoMaximo === 'number' && Number.isFinite(ladoMaximo) && ladoMaximo > 0
    ? ladoMaximo
    : (typeof ladoMaximo?.ladoMaximo === 'number' && Number.isFinite(ladoMaximo.ladoMaximo) && ladoMaximo.ladoMaximo > 0
      ? ladoMaximo.ladoMaximo
      : LADO_MAXIMO);
  if (dim.ancho < 1 || dim.alto < 1 || dim.ancho > tope || dim.alto > tope) {
    fallo('miniatura_grande', 422);
  }
  return { tipo, extension: TIPOS_IMAGEN[tipo].ext, ancho: dim.ancho, alto: dim.alto };
}
