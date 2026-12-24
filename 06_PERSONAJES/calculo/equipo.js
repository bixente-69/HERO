import { cabeSinQuitarNada, huecoDe, ponerEnHueco } from '../../05_NUCLEO/src/huecos.js';
import { buscarEntrada } from './catalogo.js';
import { slug } from '../logica/util.js';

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

/**
 * ¿Por qué no se lo puede poner? null = sí puede. Desde R14 (un objeto por hueco) solo hay tres motivos: no lo tiene, su clase no
 * puede usarlo o es algo que no se pone (pociones, herramientas…). Lo que ocupe el hueco o choque no impide nada: pasa a la mochila.
 */
export function motivoNoEquipable(personaje, id, catalogo) {
  const inventario = Array.isArray(personaje?.equipo) ? personaje.equipo : [];
  if (!inventario.some((objeto) => objeto?.ref === id)) return 'objeto_no_poseido';
  const entrada = buscarEntrada(catalogo, id);
  if (!entrada) return 'no_encontrado';
  if (huecoDe(entrada, id) === null) return 'no_puede_equipar';
  if (!claseAdmite(personaje, id, catalogo)) return 'no_puede_equipar';
  return null;
}

/** ¿Se pone solo al conseguirlo? Solo si puede usarlo, su hueco está libre y no choca con nada: nunca quita algo por su cuenta. */
export function equiparAlAnadir(personaje, ref, catalogo) {
  const inventario = Array.isArray(personaje?.equipo) ? personaje.equipo : [];
  if (inventario.some((objeto) => objeto?.ref === ref && objeto.equipado === true)) return false;
  const buscar = (r) => buscarEntrada(catalogo, r);
  return cabeSinQuitarNada(inventario, ref, buscar) && claseAdmite(personaje, ref, catalogo);
}

/** Se pone `ref` y guarda lo que ocupaba su hueco o choca. Devuelve { personaje, desplazados }. No comprueba si puede. */
export function ponerObjeto(personaje, ref, catalogo, sitio) {
  const { equipo, desplazados } = ponerEnHueco(personaje?.equipo, ref, (r) => buscarEntrada(catalogo, r), sitio);
  return { personaje: { ...personaje, equipo }, desplazados };
}
