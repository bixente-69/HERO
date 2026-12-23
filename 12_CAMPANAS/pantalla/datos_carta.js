import { resumenDe } from '../../06_PERSONAJES/index.js';

/** Convierte una ruta interna del catalogo en URL, rechazando rutas inseguras. */
export function urlImagenCatalogo(ruta) {
  if (typeof ruta !== 'string') return null;
  const limpia = ruta.trim().replace(/^\/+/, '');
  if (!limpia || limpia.includes('..') || limpia.includes('\\') || /^[a-z][a-z\d+.-]*:/i.test(limpia)) return null;
  return `/HERO/catalogos/${limpia}`;
}

/** Adapta un personaje real al contrato visual de dibujarCarta. */
export function datosDeCarta(personaje = {}, catalogo = {}) {
  const actual = personaje?.caracteristicas?.actuales ?? {};
  let desglose = null;
  let ataqueTexto = null;
  try {
    const resumen = resumenDe(personaje, catalogo);
    desglose = resumen?.desglose ?? null;
    ataqueTexto = resumen?.cifras?.ataque_texto ?? null;
  } catch (_) {}
  const heroe = catalogo?.personajes?.[personaje?.heroe_base] ?? {};
  const equipados = (personaje?.equipo ?? [])
    .filter((pieza) => pieza?.equipado)
    .map((pieza) => catalogo?.equipo?.[pieza.ref]?.nombre ?? catalogo?.mobiliario_tesoros_elementos?.[pieza.ref]?.nombre ?? pieza.ref ?? '')
    .filter(Boolean);
  return {
    id: personaje?.id ?? '', nombre: personaje?.nombre ?? heroe.nombre ?? 'Héroe',
    titulo: heroe.titulo, clase: personaje?.clase, heroe_base: personaje?.heroe_base,
    estado: personaje?.estado ?? 'activo', imagenes: heroe.imagenes,
    miniatura: heroe.miniatura, miniatura_estado: heroe.miniatura_estado,
    habilidad: heroe.habilidad,
    pc: actual.pc ?? 0, pc_max: actual.pc_max ?? 0,
    pm: actual.pm ?? 0, pm_max: actual.pm_max ?? 0,
    ataque: desglose?.ataque?.total ?? actual.ataque_dados ?? 0,
    ...(ataqueTexto ? { ataque_texto: ataqueTexto } : {}),
    defensa: desglose?.defensa?.total ?? actual.defensa_dados ?? 0,
    movimiento: desglose?.movimiento?.total ?? actual.movimiento_dados ?? 0,
    oro: personaje?.oro ?? 0, equipados, desglose,
  };
}
