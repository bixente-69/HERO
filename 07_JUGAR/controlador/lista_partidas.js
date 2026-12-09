export const FORMATO_ARCHIVO = 'deshero_partida_archivo';

export const FASES = Object.freeze({
  preparacion: 'Fase de preparación',
  heroes: 'Fase de héroes',
  zargon: 'Fase de Zargon',
  fin: 'Fase terminada',
});

export function traducirFase(fase) {
  return FASES[fase] ?? 'En curso';
}

export function nombreHeroes(estado) {
  const figuras = Array.isArray(estado?.figuras) ? estado.figuras : [];
  // El catálogo del estado de partida vive en `estado.datos.catalogo` (03_MOTOR); los otros dos sitios son por si llega un paquete suelto.
  const catalogo = estado?.datos?.catalogo ?? estado?.catalogo ?? estado?.paquete?.catalogo ?? {};
  return figuras
    .filter((figura) => figura?.bando === 'heroe')
    .map((figura) => {
      if (typeof figura.nombre === 'string' && figura.nombre.trim()) return figura.nombre.trim();
      const ref = figura.ref ?? figura.heroe_base ?? figura.personaje;
      const entrada = catalogo?.personajes?.[ref] ?? catalogo?.[ref];
      return entrada?.nombre ?? entrada?.titulo ?? figura.id;
    })
    .filter((nombre) => typeof nombre === 'string' && nombre.length > 0);
}

/** Ficha de cada héroe por su nombre: con ella se encuentra su retrato aunque el nombre sea otro. */
export function fichasDeHeroes(estado) {
  const figuras = (Array.isArray(estado?.figuras) ? estado.figuras : []).filter((f) => f?.bando === 'heroe');
  const nombres = nombreHeroes(estado);
  const fichas = {};
  figuras.forEach((figura, i) => {
    const ref = figura.ref ?? figura.heroe_base;
    if (ref && nombres[i]) fichas[nombres[i]] = ref;
  });
  return fichas;
}

function fechaCorta(fecha) {
  const valor = fecha instanceof Date ? fecha : new Date(fecha);
  if (Number.isNaN(valor.getTime())) return '';
  return `${String(valor.getDate()).padStart(2, '0')}/${String(valor.getMonth() + 1).padStart(2, '0')}/${valor.getFullYear()}`;
}

export function nombrePorDefecto({ mision, heroes, fecha } = {}) {
  const titulo = typeof mision === 'string' ? mision.trim() : '';
  const listaHeroes = Array.isArray(heroes)
    ? heroes.map((h) => typeof h === 'string' ? h.trim() : '').filter(Boolean).join(', ')
    : '';
  const dia = fecha == null ? '' : fechaCorta(fecha);
  const partesFijas = [listaHeroes, dia].filter(Boolean);
  let nombre = [titulo, ...partesFijas].filter(Boolean).join(' · ');
  if (!nombre) return 'Partida nueva';
  if (nombre.length <= 120) return nombre;

  if (titulo) {
    const sufijo = partesFijas.length ? ` · ${partesFijas.join(' · ')}` : '';
    const disponibles = Math.max(0, 120 - sufijo.length);
    if (disponibles > 1) nombre = `${titulo.slice(0, disponibles - 1)}…${sufijo}`;
    else nombre = sufijo.slice(-120);
  }
  return nombre.slice(0, 120);
}

export function formatearFechaAmigable(valor, ahora = new Date()) {
  const fecha = valor instanceof Date ? valor : new Date(valor);
  const hoy = ahora instanceof Date ? ahora : new Date(ahora);
  if (Number.isNaN(fecha.getTime()) || Number.isNaN(hoy.getTime())) return '';
  const inicio = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const dias = Math.round((inicio(hoy) - inicio(fecha)) / 86400000);
  if (dias === 0) return `hoy a las ${String(fecha.getHours()).padStart(2, '0')}:${String(fecha.getMinutes()).padStart(2, '0')}`;
  if (dias === 1) return 'ayer';
  const meses = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
  return `${fecha.getDate()} de ${meses[fecha.getMonth()]}${fecha.getFullYear() === hoy.getFullYear() ? '' : ` de ${fecha.getFullYear()}`}`;
}

export function formatearFechaHora(valor) {
  if (valor == null || valor === '') return '';
  const fecha = valor instanceof Date ? valor : new Date(valor);
  if (Number.isNaN(fecha.getTime())) return '';
  return `${fechaCorta(fecha)} ${String(fecha.getHours()).padStart(2, '0')}:${String(fecha.getMinutes()).padStart(2, '0')}`;
}

const TITULOS_EJEMPLO = Object.freeze({
  campana_ejemplo_mision_01: 'Campaña de ejemplo · misión 1',
  campana_ejemplo_mision_02: 'Campaña de ejemplo · misión 2',
  campana_ejemplo_mision_03: 'Campaña de ejemplo · misión 3',
  ejemplo_escolta_4h: 'Escolta de ejemplo · 4 héroes',
  ejemplo_huida_3h: 'Huida de ejemplo · 3 héroes',
  ejemplo_jefe_4h: 'Jefe de ejemplo · 4 héroes',
  ejemplo_la_prueba: 'La Prueba',
  ejemplo_rescate_2h: 'Rescate de ejemplo · 2 héroes',
});

let TABLA_TITULOS = { ...TITULOS_EJEMPLO };

export function configurarTitulos(titulos) {
  TABLA_TITULOS = {
    ...TITULOS_EJEMPLO,
    ...(titulos && typeof titulos === 'object' ? titulos : {}),
  };
}

export function titulosActuales() {
  return TABLA_TITULOS;
}

export function humanizarId(id) {
  if (typeof id !== 'string' || !id.trim()) return '';
  const limpio = id.trim().replace(/_/g, ' ');
  return limpio.charAt(0).toUpperCase() + limpio.slice(1);
}

// Título legible de la misión:
// Orden de preferencia: título del paquete, tabla titulos.json por id, y como último recurso el id sin guiones bajos con la primera letra en mayúscula.
export function tituloDeMision({ estado, partida, paquete, id: idProp, titulos } = {}) {
  const tabla = titulos || TABLA_TITULOS || {};
  const texto = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);
  const id = idProp ?? paquete?.id ?? partida?.paquete_id ?? partida?.paquete ?? partida?.id_mision ?? estado?.paquete?.id ?? estado?.paquete_id ?? null;
  const titPaq = texto(paquete?.titulo) ?? texto(estado?.mision?.titulo) ?? texto(partida?.titulo_mision);

  // 1. Título del paquete si existe y no es solo el id sin formato cuando hay tabla
  if (titPaq && (!id || (titPaq !== id && titPaq !== id.replace(/_/g, ' ')))) {
    return titPaq;
  }

  // 2. Tabla titulos.json por id
  if (id && typeof tabla[id] === 'string' && tabla[id].trim()) {
    return tabla[id].trim();
  }

  // Si había un título que era el id sin formato o en partida/mision
  const titAlt = titPaq ?? texto(partida?.mision) ?? texto(partida?.titulo);
  if (titAlt) {
    if (typeof tabla[titAlt] === 'string') return tabla[titAlt];
    return humanizarId(titAlt);
  }

  // 3. Id sin guiones bajos con la primera letra en mayúscula
  if (id) {
    return humanizarId(id);
  }
  return null;
}

export function resumenDePartida(partida, { nombresHeroes, paquete } = {}) {
  const estado = partida?.estado ?? {};
  const heroes = Array.isArray(nombresHeroes) ? nombresHeroes : nombreHeroes(estado);
  return {
    mision: tituloDeMision({ estado, partida, paquete }),
    heroes,
    ronda: estado.turno?.ronda ?? null,
    fase: estado.turno?.fase ?? null,
    estado_mision: estado.mision?.estado ?? null,
  };
}

export function formatearPartida(item = {}) {
  const heroes = Array.isArray(item.heroes) ? item.heroes : [];
  const misionTit = tituloDeMision({
    estado: item.estado,
    partida: item,
    paquete: item.paquete,
  }) || (item.mision ? (TABLA_TITULOS[item.mision] || humanizarId(item.mision)) : '')
     || (item.titulo ? (TABLA_TITULOS[item.titulo] || humanizarId(item.titulo)) : '');

  const nombre = (typeof item.nombre === 'string' && item.nombre.trim())
    ? item.nombre.trim()
    : nombrePorDefecto({ mision: misionTit, heroes, fecha: item.modificada });
  const partes = [];
  if (misionTit) partes.push(misionTit);
  if (heroes.length) partes.push(`Héroes: ${heroes.join(', ')}`);
  if (item.ronda != null) partes.push(`Ronda ${item.ronda}`);
  if (item.fase != null) partes.push(traducirFase(item.fase));
  const fecha = formatearFechaAmigable(item.modificada);
  return { id: item.id, nombre, detalle: partes.join(' · '), mision: misionTit, ronda: item.ronda, fase: traducirFase(item.fase), heroes, fecha: fecha ? `Última vez: ${fecha}` : '' };
}

function tiempo(valor) {
  // `new Date(null)` es la fecha 0 (1970): una fecha AUSENTE no es una fecha válida y debe ir al final de la lista.
  if (valor === null || valor === undefined || valor === '') return null;
  const n = new Date(valor).getTime();
  return Number.isNaN(n) ? null : n;
}

export function ordenarPartidas(items) {
  return [...(items ?? [])].sort((a, b) => {
    const ta = tiempo(a?.modificada);
    const tb = tiempo(b?.modificada);
    if (ta == null && tb != null) return 1;
    if (ta != null && tb == null) return -1;
    if (ta != null && tb != null && ta !== tb) return tb - ta;
    return String(a?.nombre ?? '').localeCompare(String(b?.nombre ?? ''), 'es', { sensitivity: 'base' });
  });
}

export function crearSobre({ partida, paquete, personajes, ahora }) {
  const guardada = typeof ahora === 'function' ? ahora() : ahora;
  const resumen = resumenDePartida(partida, {
    nombresHeroes: (personajes ?? []).map((p) => p?.nombre).filter(Boolean),
    paquete,
  });
  return {
    formato: FORMATO_ARCHIVO,
    version: 1,
    id: partida?.id,
    nombre: partida?.nombre,
    guardada: guardada instanceof Date ? guardada.toISOString() : String(guardada),
    resumen,
    partida: structuredClone(partida),
    paquete: structuredClone(paquete),
    personajes: structuredClone(personajes ?? []),
  };
}

export function leerSobre(texto) {
  try {
    const sobre = typeof texto === 'string' ? JSON.parse(texto) : texto;
    if (!sobre || typeof sobre !== 'object' || Array.isArray(sobre)) return { ok: false, motivo: 'documento_invalido' };
    if (sobre.formato !== FORMATO_ARCHIVO) return { ok: false, motivo: 'formato' };
    if (sobre.version !== 1) return { ok: false, motivo: 'version' };
    if (typeof sobre.id !== 'string' || !sobre.id) return { ok: false, motivo: 'id' };
    if (!sobre.partida || typeof sobre.partida !== 'object' || Array.isArray(sobre.partida)
      || typeof sobre.partida.id !== 'string' || sobre.partida.id !== sobre.id) return { ok: false, motivo: 'partida' };
    if (!sobre.paquete || typeof sobre.paquete !== 'object' || Array.isArray(sobre.paquete)
      || typeof sobre.paquete.id !== 'string' || !sobre.paquete.id) return { ok: false, motivo: 'paquete' };
    return { ok: true, sobre };
  } catch (_) {
    return { ok: false, motivo: 'json' };
  }
}
