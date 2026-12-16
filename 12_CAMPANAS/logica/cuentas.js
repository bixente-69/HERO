/** Libro de cuentas de una visita al pueblo. Logica pura, sin DOM. */
import { nombreObjeto } from './nombre_objeto.js';
const cantidad = (pieza) => Number.isFinite(pieza?.cantidad) ? pieza.cantidad : 1;

function inventario(personaje) {
  const cantidades = new Map(); const orden = [];
  for (const pieza of (Array.isArray(personaje?.equipo) ? personaje.equipo : [])) {
    const ref = pieza?.ref; if (ref == null) continue;
    if (!cantidades.has(ref)) orden.push(ref);
    cantidades.set(ref, (cantidades.get(ref) ?? 0) + cantidad(pieza));
  }
  return { cantidades, orden };
}

const nombreEquipo = (ref, catalogo) => nombreObjeto(ref, catalogo);

export function cuentasDelPueblo(entrada = [], actuales = [], catalogo = {}) {
  const iniciales = Array.isArray(entrada) ? entrada : [];
  return (Array.isArray(actuales) ? actuales : []).map((ahora) => {
    const antes = iniciales.find((p) => p?.id === ahora?.id) ?? ahora;
    const a = inventario(antes); const b = inventario(ahora);
    const ganados = b.orden.filter((ref) => (b.cantidades.get(ref) ?? 0) > (a.cantidades.get(ref) ?? 0)).map((ref) => nombreEquipo(ref, catalogo));
    const perdidos = a.orden.filter((ref) => (a.cantidades.get(ref) ?? 0) > (b.cantidades.get(ref) ?? 0)).map((ref) => nombreEquipo(ref, catalogo));
    const objetosAntes = [...a.cantidades.values()].reduce((s, n) => s + n, 0); const objetosAhora = [...b.cantidades.values()].reduce((s, n) => s + n, 0);
    const oroAntes = Number.isFinite(antes?.oro) ? antes.oro : 0; const oroAhora = Number.isFinite(ahora?.oro) ? ahora.oro : 0;
    return { id: ahora?.id ?? '', nombre: ahora?.nombre || antes?.nombre || 'Héroe', oroAntes, oroAhora, objetosAntes, objetosAhora, ganados, perdidos, cambia: oroAntes !== oroAhora || ganados.length > 0 || perdidos.length > 0 };
  });
}
