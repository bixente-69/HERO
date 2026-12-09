// errores.js — Clases de error para el motor DesHero (A3a).

export class Rechazo extends Error {
  constructor(motivo, detalle) {
    super(detalle ? `${motivo}: ${detalle}` : motivo);
    this.name = 'Rechazo';
    this.motivo = motivo;
    if (detalle !== undefined && detalle !== null) {
      this.detalle = detalle;
    }
  }
}

export class AccionNoImplementada extends Error {
  constructor(tipo, tanda = null) {
    super(tanda ? `Acción '${tipo}' no implementada (tanda ${tanda})` : `Acción '${tipo}' no implementada`);
    this.name = 'AccionNoImplementada';
    this.tipo = tipo;
    this.tanda = tanda;
  }
}

export class ResolutorNoImplementado extends Error {
  constructor(para) {
    super(`Resolutor no implementado para '${para}'`);
    this.name = 'ResolutorNoImplementado';
    this.para = para;
  }
}

export class DocumentoInvalido extends Error {
  constructor(mensaje = 'Documento inválido') {
    super(mensaje);
    this.name = 'DocumentoInvalido';
    this.mensaje = mensaje;
  }
}

export class AccionSinEventos extends Error {
  constructor(tipo) {
    super(`Acción '${tipo}' ejecutada sin emitir ningún evento`);
    this.name = 'AccionSinEventos';
    this.tipo = tipo;
  }
}
