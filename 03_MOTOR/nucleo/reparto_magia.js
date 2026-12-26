import { entradaCatalogo, figuraPorId } from './estado.js';
import { gruposDeHeroe, hechizosDeGrupo, lanzadorPermitido } from './hechizos.js';

export const HECHIZOS_POR_GRUPO = 3;                       // MAGIA-03
export const EXCLUSIVIDAD_DE_GRUPOS = true;                // un grupo = un solo héroe (reglas de HeroQuest reutilizadas); los SUELTOS no son exclusivos (ver «Por qué»)

function compararCadenas(a, b) {
  const sa = String(a ?? '');
  const sb = String(b ?? '');
  if (sa < sb) return -1;
  if (sa > sb) return 1;
  return 0;
}

export function hechizosDeFigura(figura) {
  if (!figura || !Array.isArray(figura.hechizos)) return [];
  const ids = [];
  for (const item of figura.hechizos) {
    if (typeof item === 'string') {
      if (item) ids.push(item);
    } else if (item && typeof item === 'object') {
      const ref = item.ref ?? item.id;
      if (ref) ids.push(String(ref));
    }
  }
  return ids;
}

export function magiaDeHeroe(estado, figura) {
  if (!estado || !figura || !figura.ref) return null;
  const catalogo = estado.datos?.catalogo ?? {};
  const solap = catalogo?.efectos_motor;
  const magia = solap?.[figura.ref]?.magia ?? entradaCatalogo(estado, figura.ref)?.magia ?? null;
  if (!magia) return null;
  const grupos = Math.max(0, Number(magia.grupos ?? 0));
  const sueltos = Math.max(0, Number(magia.sueltos ?? 0));
  if (grupos === 0 && sueltos === 0) return null;
  const grupos_sueltos = Array.isArray(magia.grupos_sueltos) ? magia.grupos_sueltos : null;
  return {
    grupos,
    sueltos,
    grupos_sueltos,
  };
}

export function repartoDeMagia(estado) {
  const catalogo = estado?.datos?.catalogo ?? {};
  const candidatos = [];

  for (const figura of estado?.figuras ?? []) {
    if (!figura) continue;
    if (figura.bando !== 'heroe') continue;
    if (figura.vivo === false) continue;
    const cupo = magiaDeHeroe(estado, figura);
    if (!cupo) continue;

    // Los aprendidos en la tienda no ocupan el cupo de los de serie.
    const hechizosIds = hechizosDeFigura(figura).filter((id) => entradaCatalogo(estado, id)?.se_aprende !== true).sort(compararCadenas);
    const gruposValidosHeroe = gruposDeHeroe(catalogo, figura.ref);

    const hechosGrupos = [];
    const hechizosDeGruposCompletos = new Set();
    for (const g of gruposValidosHeroe) {
      const delGrupo = hechizosDeGrupo(catalogo, g, figura.ref);
      if (delGrupo.length === HECHIZOS_POR_GRUPO) {
        const idsDelGrupo = delGrupo.map((h) => h.id);
        if (idsDelGrupo.every((id) => hechizosIds.includes(id))) {
          hechosGrupos.push(g);
          for (const id of idsDelGrupo) {
            hechizosDeGruposCompletos.add(id);
          }
        }
      }
    }
    hechosGrupos.sort(compararCadenas);

    const hechosSueltos = hechizosIds
      .filter((id) => !hechizosDeGruposCompletos.has(id))
      .sort(compararCadenas);

    const faltanGrupos = Math.max(0, cupo.grupos - hechosGrupos.length);
    const faltanSueltos = Math.max(0, cupo.sueltos - hechosSueltos.length);

    candidatos.push({
      figura,
      cupo,
      hechosGrupos,
      hechosSueltos,
      hechosHechizos: hechizosIds,
      faltanGrupos,
      faltanSueltos,
    });
  }

  const heroes = [];
  for (const cand of candidatos) {
    const { figura, cupo, hechosGrupos, hechosSueltos, hechosHechizos, faltanGrupos, faltanSueltos } = cand;

    const listaGrupos = [];
    if (cupo.grupos > 0) {
      const gruposCandidatos = gruposDeHeroe(catalogo, figura.ref);
      for (const g of gruposCandidatos) {
        const delGrupo = hechizosDeGrupo(catalogo, g, figura.ref);
        if (delGrupo.length !== HECHIZOS_POR_GRUPO) continue;

        const hechizosGrupo = delGrupo
          .map((h) => ({ id: h.id, nombre: h.nombre || 'Hechizo sin nombre' }))
          .sort((a, b) => compararCadenas(a.id, b.id));

        const elegido = hechosGrupos.includes(g);
        let tomadoPor = null;
        if (EXCLUSIVIDAD_DE_GRUPOS) {
          for (const otro of candidatos) {
            if (otro.figura.id === figura.id) continue;
            if (otro.hechosGrupos.includes(g)) {
              tomadoPor = otro.figura.id;
              break;
            }
          }
        }

        const elegible = !elegido && tomadoPor == null && faltanGrupos > 0;
        let motivo = null;
        if (!elegible && !elegido) {
          if (tomadoPor != null) {
            motivo = 'hechizo_ya_repartido';
          } else if (faltanGrupos === 0) {
            motivo = 'cupo_de_magia_superado';
          }
        }

        listaGrupos.push({
          id: g,
          hechizos: hechizosGrupo,
          elegido,
          tomado_por: tomadoPor,
          motivo,
          elegible,
        });
      }
      listaGrupos.sort((a, b) => compararCadenas(a.id, b.id));
    }

    const listaSueltos = [];
    if (cupo.sueltos > 0) {
      const gruposSueltos = cupo.grupos_sueltos ?? gruposDeHeroe(catalogo, figura.ref);
      const mapaSueltos = new Map();
      for (const g of gruposSueltos) {
        for (const h of hechizosDeGrupo(catalogo, g, figura.ref)) {
          if (!mapaSueltos.has(h.id)) {
            mapaSueltos.set(h.id, h);
          }
        }
      }

      const idsSueltos = [...mapaSueltos.keys()].sort(compararCadenas);
      for (const id of idsSueltos) {
        const h = mapaSueltos.get(id);
        const elegido = hechosSueltos.includes(id);
        const elegible = !elegido && faltanSueltos > 0;
        const motivo = (!elegido && faltanSueltos === 0) ? 'cupo_de_magia_superado' : null;

        listaSueltos.push({
          id,
          nombre: h.nombre || 'Hechizo sin nombre',
          grupo: h.grupo ?? null,
          elegible,
          elegido,
          tomado_por: null,
          motivo,
        });
      }
    }

    const completoHeroe =
      (faltanGrupos === 0 || !listaGrupos.some((g) => g.elegible)) &&
      (faltanSueltos === 0 || !listaSueltos.some((s) => s.elegible));

    heroes.push({
      heroe: figura.id,
      ref: figura.ref,
      nombre: figura.nombre || entradaCatalogo(estado, figura.ref)?.nombre || 'Héroe sin nombre',
      cupo: {
        grupos: cupo.grupos,
        sueltos: cupo.sueltos,
        grupos_sueltos: cupo.grupos_sueltos,
      },
      hechos: {
        grupos: hechosGrupos,
        sueltos: hechosSueltos,
        hechizos: hechosHechizos,
      },
      faltan: {
        grupos: faltanGrupos,
        sueltos: faltanSueltos,
      },
      completo: completoHeroe,
      grupos: listaGrupos,
      sueltos: listaSueltos,
    });
  }

  const completoGlobal = heroes.every((h) => h.completo);
  return {
    completo: completoGlobal,
    heroes,
  };
}
