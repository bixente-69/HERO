const clon = (valor) => structuredClone(valor);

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
  const objetosGenerales = fin.recompensa?.general?.objetos ?? [];
  const arrastra = paquete?.plan?.recompensa?.arrastra ?? [];
  const catalogoEquipo = paquete?.catalogo?.equipo ?? {};
  const entregados = resultado === 'victoria'
    ? [...new Set([...objetosGenerales.filter((ref) => !arrastraDeSet.has(ref)), ...arrastra])]
    : [];
  const premios = resultado === 'victoria'
    ? entregados.filter((ref) => Object.hasOwn(catalogoEquipo, ref))
    : [];
  const pistas = resultado === 'victoria'
    ? entregados.filter((ref) => !Object.hasOwn(catalogoEquipo, ref))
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
