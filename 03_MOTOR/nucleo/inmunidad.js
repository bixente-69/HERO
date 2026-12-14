// A1 (13/12/2026): figuras a las que un golpe o un hechizo no les hace daño.
// - invulnerable: un estado con el modificador { invulnerable: true } (el brebaje púrpura de «El Mago Perdido»).
// - inmune: `figura.inmunidad`, que pone un suceso de misión:
//     { salvo_armas: [...] }      solo le hieren los ataques con esas armas (Señor de los Brujos y el Filo del Espíritu);
//     { hechizos_grupo: [...] }   no le hacen daño los hechizos de esos grupos (Balur y los hechizos de fuego).
import { modificadoresDe } from './estados.js';

export function danoAnulado(estado, objetivo, { arma, hechizo } = {}) {
  if (!objetivo) return null;
  if (modificadoresDe(estado, objetivo).some((m) => m?.invulnerable === true)) return 'invulnerable';
  const inmunidad = objetivo.inmunidad;
  if (!inmunidad || typeof inmunidad !== 'object') return null;
  if (Array.isArray(inmunidad.salvo_armas)) {
    const conArma = !hechizo && typeof arma === 'string' && arma !== 'desarmado' && inmunidad.salvo_armas.includes(arma);
    if (!conArma) return 'inmune';
  }
  if (Array.isArray(inmunidad.hechizos_grupo) && typeof hechizo === 'string') {
    const grupo = estado?.datos?.catalogo?.hechizos?.[hechizo]?.grupo;
    if (grupo && inmunidad.hechizos_grupo.includes(grupo)) return 'inmune';
  }
  return null;
}
