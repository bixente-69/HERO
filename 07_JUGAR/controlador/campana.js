const clon = (valor) => structuredClone(valor);

function objetosDeEfectos(nodo, salida) {
  if (Array.isArray(nodo)) nodo.forEach((x) => objetosDeEfectos(x, salida));
  else if (nodo && typeof nodo === 'object') {
    if (nodo.tipo === 'tesoro') for (const ref of nodo.objetos ?? []) salida.add(ref);
    Object.values(nodo).forEach((x) => objetosDeEfectos(x, salida));
  }
  return salida;
}

/**
 * 23/12/2026 (R12): objetos de la recompensa que quedan por entregar al terminar. Los que la misión ya da jugando (en un cofre o a quien
 * derrota al jefe) los tiene quien los consiguió, o nadie si no se encontraron: no se dan otra vez.
 */
export function premiosPorEntregar(objetos, momentos) {
  const jugando = objetosDeEfectos((momentos ?? []).map((m) => m?.efectos ?? []), new Set());
  return (objetos ?? []).filter((ref) => !jugando.has(ref));
}

/** Construye el contrato que 12_CAMPANAS anota en el libro al cerrar una misión. */
export function resultadoParaCampana({ situacion, estado, personajes, paquete, campana }) {
  const fin = situacion?.fin ?? {};
  const resultado = fin.resultado;
  const figuras = (estado?.figuras ?? []).filter((figura) => figura?.bando === 'heroe');
  const docs = new Map((personajes ?? []).map((pj) => [pj?.id, pj]));
  const cobran = new Set(fin.cobran ?? []);
  const heroes = figuras.map((figura) => {
    const personaje = figura.personaje ?? figura.id;
    const recompensa = fin.recompensa?.por_personaje?.[personaje] ?? {};
    const desglose = recompensa.desglose ?? {};
    const equipo = Array.isArray(figura.equipo) ? figura.equipo : [];
    const hechizosElegidos = [];
    for (const item of figura.hechizos ?? []) {
      const ref = typeof item === 'string' ? item : item?.ref;
      if (typeof ref === 'string' && ref.length > 0 && !hechizosElegidos.includes(ref)) hechizosElegidos.push(ref);
    }
    return {
      personaje,
      figura: figura.id,
      entro: figura.fuera !== 'espera',
      vivo: figura.vivo !== false && docs.get(personaje)?.estado !== 'muerto',
      salio: (fin.heroes_salidos ?? []).includes(figura.id) || figura.fuera === 'salio',
      cobra: cobran.has(figura.id),
      equipo_final: clon(equipo),
      oro_total: recompensa.oro ?? 0,
      oro_hallado: desglose.oro_hallado ?? 0,
      oro_final: desglose.oro_final ?? 0,
      objetos_hallados: clon(desglose.objetos_hallados ?? []),
      hechizos_elegidos: hechizosElegidos,
    };
  });
  const arrastraDe = paquete?.plan?.app?.campana?.arco?.arrastra_de;
  const arrastraDeLista = Array.isArray(arrastraDe) ? arrastraDe : [];
  const arrastraDeSet = new Set(arrastraDeLista);
  const objetosGenerales = premiosPorEntregar(fin.recompensa?.general?.objetos, estado?.mision?.momentos ?? paquete?.plan?.momentos);
  const arrastra = paquete?.plan?.recompensa?.arrastra ?? [];
  const catalogoEquipo = paquete?.catalogo?.equipo ?? {};
  // 23/12/2026: los artefactos (Anillo de Hechizos…) no están en `equipo` y acababan apuntados como «pista», sin dárselos a nadie.
  const tesoros = paquete?.catalogo?.mobiliario_tesoros_elementos ?? {};
  const esPremio = (ref) => Object.hasOwn(catalogoEquipo, ref)
    || (Object.hasOwn(tesoros, ref) && tesoros[ref]?.subtipo === 'artefacto' && tesoros[ref]?.colocable_en_mapa === false);
  // 25/12/2026 (R20): si la misión da el mismo objeto a cada héroe (Telor 12, cuatro Anillos de Fortaleza), va uno por héroe que cobra;
  // lo que se arrastra a la misión siguiente no se cuenta otra vez.
  const cobradores = heroes.filter((h) => h.vivo && h.entro && h.cobra).length;
  const copias = new Map();
  const porMision = objetosGenerales.filter((ref) => {
    if (arrastraDeSet.has(ref)) return false;
    copias.set(ref, (copias.get(ref) ?? 0) + 1);
    return copias.get(ref) <= Math.max(1, cobradores);
  });
  const entregados = resultado === 'victoria'
    ? [...porMision, ...new Set(arrastra.filter((ref) => !copias.has(ref)))]
    : [];
  const premios = resultado === 'victoria'
    ? entregados.filter(esPremio)
    : [];
  const pistas = resultado === 'victoria'
    ? entregados.filter((ref) => !esPremio(ref))
    : [];
  return {
    tipo: 'campana_mision_cerrada',
    libro: campana.libro,
    mision: campana.mision,
    partida: estado?.partida?.id ?? estado?.partida_id ?? situacion?.partida ?? null,
    paquete: paquete?.id ?? null,
    resultado,
    objetivo_principal: (fin.objetivos ?? []).find((o) => o?.rol === 'principal')?.cumplido === true,
    reparto_oro: fin.reparto_oro ?? null,
    heroes,
    premios,
    pistas,
    arrastra_de: clon(arrastraDeLista),
  };
}
