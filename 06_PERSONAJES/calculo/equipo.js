import { buscarEntrada, esPermanente } from './catalogo.js';
import { clonar, slug } from '../logica/util.js';

export function tokensClase(personaje, catalogo) {
  const heroe = buscarEntrada(catalogo, personaje?.heroe_base);
  const textos = [personaje?.heroe_base, personaje?.clase, heroe?.clase_hq, heroe?.nombre, ...(Array.isArray(heroe?.alias) ? heroe.alias : [])];
  const tokens = new Set(textos.filter((v) => typeof v === 'string' && v.length > 0).map(slug));
  if (Boolean(heroe?.magia) || (Array.isArray(heroe?.hechizos_ids) && heroe.hechizos_ids.length > 0)
    || (Array.isArray(personaje?.hechizos) && personaje.hechizos.length > 0)) tokens.add('personajes_magicos');
  return tokens;
}

export function claseAdmite(personaje, id, catalogo) {
  const refId = typeof id === 'object' && id !== null ? (id.ref || id.id) : id;
  const entrada = buscarEntrada(catalogo, refId);
  if (!entrada) return false;
  const tokens = tokensClase(personaje, catalogo);
  if ((Array.isArray(entrada.clases_excluidas) ? entrada.clases_excluidas : []).some((v) => tokens.has(slug(v)))) return false;
  const exclusivas = Array.isArray(entrada.clases_exclusivas) ? entrada.clases_exclusivas : [];
  if (exclusivas.length > 0 && !exclusivas.some((v) => tokens.has(slug(v)))) return false;
  if ([...tokens].some((token) => entrada[`usable_por_${token}`] === false)) return false;
  return true;
}

export function motivoNoEquipable(personaje, id, catalogo) {
  const inventario = Array.isArray(personaje?.equipo) ? personaje.equipo : [];
  if (!inventario.some((objeto) => objeto?.ref === id)) return 'objeto_no_poseido';
  const entrada = buscarEntrada(catalogo, id);
  if (!entrada) return 'no_encontrado';
  if (!esPermanente(entrada)) return 'no_puede_equipar';
  if (!claseAdmite(personaje, id, catalogo)) return 'no_puede_equipar';
  for (const otro of inventario) {
    if (otro?.ref === id || otro?.equipado !== true) continue;
    const otraEntrada = buscarEntrada(catalogo, otro.ref);
    if (!otraEntrada) continue;
    if (entrada.incompatible_con?.includes(otro.ref) || otraEntrada.incompatible_con?.includes(id)
      || (entrada.dos_manos === true && otraEntrada.pieza === 'escudo')
      || (otraEntrada.dos_manos === true && entrada.pieza === 'escudo')
      || (entrada.pieza != null && entrada.pieza === otraEntrada.pieza)) return 'no_puede_equipar';
  }
  return null;
}

export function equiparAlAnadir(personaje, ref, catalogo) {
  if ((personaje?.equipo ?? []).some((objeto) => objeto?.ref === ref)) return false;
  const entrada = buscarEntrada(catalogo, ref);
  if (!entrada || !['arma', 'armadura', 'herramienta', 'objeto'].includes(entrada.categoria)) return false;
  const simulado = clonar(personaje);
  if (!Array.isArray(simulado.equipo)) simulado.equipo = [];
  simulado.equipo.push({ ref, equipado: false });
  return motivoNoEquipable(simulado, ref, catalogo) === null;
}
