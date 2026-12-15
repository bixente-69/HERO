import { SIN_NOMBRE } from '../pantalla/textos.js';

// Localiza un elemento por su identificador en una lista.
function entrada(elementos, id) {
  return (elementos ?? []).find((x) => x?.id === id);
}

// Obtiene el nombre legible de una entidad desde el catálogo de datos.
function nombreCatalogo(catalogo, grupo, id) {
  return catalogo?.[grupo]?.[id]?.nombre || SIN_NOMBRE;
}

// Construye un resumen estructurado de la misión generada para su presentación en la vista previa.
export function resumenDe(generacion, opciones) {
  const p = generacion?.paquete ?? {};
  const pet = p.peticion ?? {};
  const jefeId = p.plan?.jefe?.id ?? pet.jefe ?? null;
  const porTipo = (p.plan?.enemigos ?? []).map((e) => ({
    id: e.id,
    nombre: nombreCatalogo(p.catalogo, 'enemigos', e.id),
    n: e.cantidad ?? 0
  }));
  const textos = p.texto ?? {};

  const totalMonstruos = porTipo.reduce((n, x) => n + x.n, 0);
  const nombreTipo = entrada(opciones?.tipos, pet.tipo)?.nombre ?? pet.tipo;
  const nombreTema = entrada(opciones?.temas, pet.tema)?.nombre ?? pet.tema;
  const nombreDificultad = entrada(opciones?.dificultades, pet.dificultad)?.nombre ?? pet.dificultad;
  const heroes = (pet.heroes ?? []).map((id) => ({
    id,
    nombre: nombreCatalogo(p.catalogo, 'personajes', id)
  }));
  const objetoJefe = jefeId
    ? { id: jefeId, nombre: nombreCatalogo(p.catalogo, 'enemigos', jefeId) }
    : null;
  const cantidadSalas = p.plan?.salas?.length ?? p.tablero?.rooms?.length ?? 0;
  const cantidadTrampas = p.quest?.traps?.length ?? 0;
  const cantidadMuebles = p.quest?.furniture?.length ?? 0;
  const avisos = (generacion?.avisos ?? p.avisos ?? []).map((a) => {
    return typeof a === 'string' ? a : (a?.mensaje ?? a?.texto ?? String(a));
  });
  const faltaTextoPrincipal = ['historia', 'pergamino', 'cierre'].some((k) => !textos[k]);
  const faltanNotas = Object.values(textos.notas ?? {}).some((x) => !x);
  const textoPendiente = faltaTextoPrincipal || faltanNotas;

  return {
    titulo: generacion?.titulo_provisional ?? p.titulo ?? '',
    tipo: { id: pet.tipo, nombre: nombreTipo },
    tema: { id: pet.tema, nombre: nombreTema },
    dificultad: { id: pet.dificultad, nombre: nombreDificultad },
    objetivo: p.plan?.objetivo?.descripcion ?? '',
    heroes,
    monstruos: {
      total: totalMonstruos,
      porTipo
    },
    jefe: objetoJefe,
    salas: cantidadSalas,
    trampas: cantidadTrampas,
    muebles: cantidadMuebles,
    semilla: generacion?.semilla ?? pet.semilla,
    avisos,
    textoPendiente
  };
}
