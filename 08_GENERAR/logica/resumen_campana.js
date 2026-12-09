import { planoDe } from './plano.js';

// Localiza un elemento por su identificador dentro de una lista.
function entrada(elementos, id) {
  return (elementos ?? []).find((x) => x?.id === id);
}

// Resuelve el nombre legible de una entidad consultando catálogos de paquetes y opciones.
function resolverNombre(id, paquetes, grupoCatalogo, opcionesLista) {
  if (!id) return '';
  for (const p of paquetes) {
    const nombreCat = p?.catalogo?.[grupoCatalogo]?.[id]?.nombre;
    if (nombreCat) return nombreCat;
  }
  const opc = entrada(opcionesLista, id);
  if (opc?.nombre) return opc.nombre;
  return id;
}

// Extrae la lista ordenada de paquetes de misiones de un documento de campaña.
function extraerListaPaquetes(docPropia) {
  let lista = [];
  if (Array.isArray(docPropia?.paquetes)) {
    lista = [...docPropia.paquetes];
  } else if (docPropia?.paquetes && typeof docPropia.paquetes === 'object') {
    const claves = Object.keys(docPropia.paquetes).sort();
    lista = claves.map((k) => docPropia.paquetes[k]);
  } else if (docPropia?.generador?.misiones && typeof docPropia.generador.misiones === 'object') {
    const claves = Object.keys(docPropia.generador.misiones).sort();
    lista = claves.map((k) => docPropia.generador.misiones[k]);
  }
  return lista.sort((a, b) => (a?.orden ?? 0) - (b?.orden ?? 0));
}

// Construye el resumen estructurado de una campaña generada para su vista previa en la app.
export function resumenCampanaDe(generacion, opciones) {
  const genReal = generacion?.resultado ?? generacion ?? {};
  const docPropia = genReal?.campana ?? genReal ?? {};
  const campanaApp = docPropia.campana ?? {};
  const campanaGen = docPropia.generador?.campana ?? {};
  const peticion = genReal?.peticion ?? campanaGen.peticion ?? campanaApp.peticion ?? {};

  const titulo =
    (typeof genReal?.titulo_provisional === 'string' && genReal.titulo_provisional) ||
    campanaApp.titulo ||
    docPropia.titulo ||
    genReal?.nombre_sugerido ||
    genReal?.id ||
    '';

  const id = genReal?.id ?? docPropia.id ?? campanaApp.id ?? '';
  const semilla = genReal?.semilla ?? peticion.semilla ?? campanaGen.semilla ?? campanaGen.peticion?.semilla;

  const temaId = peticion.tema ?? campanaGen.peticion?.tema ?? campanaApp.tema ?? '';
  const temaNombre = entrada(opciones?.temas, temaId)?.nombre ?? temaId;
  const tema = { id: temaId, nombre: temaNombre };

  const dificultadId = peticion.dificultad ?? campanaGen.peticion?.dificultad ?? campanaApp.dificultad ?? '';
  const dificultadNombre = entrada(opciones?.dificultades, dificultadId)?.nombre ?? dificultadId;
  const dificultad = { id: dificultadId, nombre: dificultadNombre };

  const paquetes = extraerListaPaquetes(docPropia);

  const heroesIds =
    peticion.heroes ??
    campanaGen.peticion?.heroes ??
    campanaApp.heroes_sugeridos ??
    [];
  const heroes = (Array.isArray(heroesIds) ? heroesIds : []).map((hId) => ({
    id: hId,
    nombre: resolverNombre(hId, paquetes, 'personajes', opciones?.heroes?.disponibles)
  }));

  const villanoId = campanaGen.villano ?? campanaApp.villano ?? peticion.villano ?? null;
  const villano = villanoId
    ? { id: villanoId, nombre: resolverNombre(villanoId, paquetes, 'enemigos', opciones?.jefes) }
    : null;

  const arco = campanaGen.arco ?? campanaApp.arco ?? docPropia.arco ?? [];

  const misiones = paquetes.map((p, index) => {
    const orden = p?.orden ?? index + 1;
    const arcoEntry = Array.isArray(arco) ? (arco.find((a) => a?.orden === orden) ?? arco[index]) : null;

    const tituloMision = p?.titulo ?? (p?.plan?.titulo || `Misión ${orden}`);
    const rol = arcoEntry?.rol ?? p?.plan?.rol ?? p?.rol ?? '';

    const tipoId = arcoEntry?.tipo ?? p?.peticion?.tipo ?? p?.plan?.tipo ?? '';
    const tipoNombre = entrada(opciones?.tipos, tipoId)?.nombre ?? tipoId;
    const tipo = { id: tipoId, nombre: tipoNombre };

    const protId = arcoEntry?.protagonista ?? p?.peticion?.protagonista ?? null;
    const protagonista = protId
      ? { id: protId, nombre: resolverNombre(protId, paquetes, 'personajes', opciones?.heroes?.disponibles) }
      : null;

    const resumenTexto =
      typeof p?.plan?.objetivo === 'string'
        ? p.plan.objetivo
        : (p?.plan?.objetivo?.descripcion ?? p?.resumen ?? p?.descripcion ?? '');

    const jefeId = p?.plan?.jefe?.id ?? arcoEntry?.jefe ?? p?.peticion?.jefe ?? null;
    const jefe = jefeId
      ? { id: jefeId, nombre: resolverNombre(jefeId, paquetes, 'enemigos', opciones?.jefes) }
      : null;

    const totalMonstruos =
      (p?.plan?.enemigos ?? []).reduce((acc, e) => acc + (e?.cantidad ?? 0), 0) ||
      (p?.quest?.monsters?.length ?? 0);
    const salas = p?.plan?.salas?.length ?? p?.tablero?.rooms?.length ?? 0;
    const plano = planoDe(p);

    return {
      orden,
      titulo: tituloMision,
      rol,
      tipo,
      protagonista,
      resumen: resumenTexto,
      jefe,
      monstruos: totalMonstruos,
      salas,
      plano
    };
  });

  const avisosMisiones = paquetes.flatMap((p) => p?.avisos ?? []);
  const avisosCrudos = [
    ...(genReal?.avisos ?? []),
    ...(campanaGen?.avisos ?? []),
    ...(docPropia?.avisos ?? []),
    ...avisosMisiones
  ];
  const avisos = [...new Set(
    avisosCrudos
      .filter((a) => a !== null && a !== undefined && a !== '')
      .map((a) => (typeof a === 'string' ? a : (a?.mensaje ?? a?.texto ?? String(a))))
  )];

  return {
    titulo,
    id,
    semilla,
    tema,
    dificultad,
    heroes,
    villano,
    misiones,
    avisos,
    textoPendiente: true
  };
}
