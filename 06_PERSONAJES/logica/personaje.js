import { clonar, slug } from './util.js';
import { cifrasDeCarta, varianteDeCarta } from '../calculo/catalogo.js';
import { recalcular } from '../calculo/recalcular.js';
import { anadirEquipo, sinUndefined } from './comun.js';
import { ORIGEN_RE } from './origen.js';

export function idNuevo(base, existentes = []) {
  // Con un nombre muy largo, «pj_…_01» pasaba de las 64 letras que admite la comprobación.
  base = String(base).slice(0, 56).replace(/_+$/, '');
  const ocupados = new Set(existentes.map((x) => typeof x === 'string' ? x : x?.id));
  let n = 1;
  while (ocupados.has(`pj_${base}_${String(n).padStart(2, '0')}`)) n += 1;
  return `pj_${base}_${String(n).padStart(2, '0')}`;
}

export function crearPersonaje({ heroe_base, nombre, jugador, catalogo, fecha, id, existentes, equipo_inicial, hechizos, sistema, nota, origen }) {
  if (typeof fecha !== 'string') throw new TypeError('fecha obligatoria');
  if (origen !== undefined && (typeof origen !== 'string' || !ORIGEN_RE.test(origen))) throw new TypeError('origen no válido');
  const heroe = catalogo?.personajes?.[heroe_base];
  if (!heroe) throw new Error('héroe no encontrado');
  const sist = sistema ?? 'deshero';
  nombre = typeof nombre === 'string' && !nombre.trim() ? undefined : nombre;
  const base = cifrasDeCarta(heroe, sist);
  let personaje = sinUndefined({
    formato: 'deshero_personaje', version: 1,
    id: id ?? idNuevo(slug(nombre ?? heroe_base), existentes ?? []),
    nombre: nombre ?? heroe.nombre, jugador, heroe_base,
    clase: heroe.clase_hq ?? heroe.nombre, origen, sistema: sist,
    caracteristicas: { base: clonar(base), actuales: {}, ajustes: {} },
    equipo: [], huecos_al_dia: true, hechizos: [], habilidades: [], oro: 0, misiones_hechas: [],
    estado: 'activo', notas: nota, creado: fecha, modificado: fecha,
    historial: [{ fecha, tipo: 'crear', motivo: 'personaje nuevo desde el héroe base' }],
  });
  let inicial = equipo_inicial;
  if (inicial === undefined) inicial = heroe.equipo_inicial_ids;
  if (inicial === undefined) inicial = Object.keys(catalogo?.equipo ?? {}).filter((ref) => catalogo.equipo[ref]?.equipo_inicial_de?.includes(heroe_base)).sort();
  // Si la carta imprime su armadura de salida, su cifra de defensa ya la cuenta: se descuenta de la base para no sumarla dos veces.
  // («Escudo pequeño (+1…)» dice que va aparte.)
  const armadura = String(varianteDeCarta(heroe, sist)?.armadura ?? '').trim();
  if (armadura && !/^ninguna/i.test(armadura) && !armadura.includes('+') && Number.isInteger(personaje.caracteristicas.base.defensa_dados)) {
    const incluida = (inicial ?? []).reduce((total, ref) => {
      const objeto = catalogo?.equipo?.[ref];
      return total + (objeto?.categoria === 'armadura' && Number.isInteger(objeto.defensa_dados) ? objeto.defensa_dados : 0);
    }, 0);
    personaje.caracteristicas.base.defensa_dados = Math.max(0, personaje.caracteristicas.base.defensa_dados - incluida);
  }
  for (const ref of inicial ?? []) personaje = anadirEquipo(personaje, ref, 1, 'inicial', catalogo);
  const vistos = new Set();
  for (const ref of hechizos ?? heroe.hechizos_ids ?? []) {
    if (vistos.has(ref)) continue;
    vistos.add(ref);
    personaje.hechizos.push(sinUndefined({ ref, usado: false, grupo: catalogo?.hechizos?.[ref]?.grupo }));
  }
  const habilidades = Array.isArray(heroe.habilidades) ? heroe.habilidades : heroe.habilidad ? [heroe.habilidad] : [];
  personaje.habilidades = [...new Set(habilidades.map((h) => slug(h?.nombre)).filter(Boolean))];
  return recalcular(personaje, catalogo);
}
