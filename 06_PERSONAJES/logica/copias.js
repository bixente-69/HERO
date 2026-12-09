import { idNuevo } from './personaje.js';
import { esDeReserva } from './origen.js';
import { clonar, slug } from './util.js';

const comprobarComun = (personaje, opciones) => {
  if (personaje?.estado === 'muerto') throw new Error('No se puede copiar un personaje muerto.');
  if (!opciones || typeof opciones.fecha !== 'string') throw new Error('La fecha de la copia es obligatoria.');
};

const copiar = (personaje, { origen, existentes, fecha, nota }) => {
  const copia = clonar(personaje);
  copia.id = idNuevo(slug(personaje.nombre ?? personaje.heroe_base), existentes ?? []);
  copia.origen = origen;
  copia.modificado = fecha;
  copia.historial = [...(copia.historial ?? []), { fecha, tipo: 'copia', motivo: nota }];
  return copia;
};

export function copiarACampana(personaje, { libro, existentes = [], fecha } = {}) {
  comprobarComun(personaje, { fecha });
  if (!esDeReserva(personaje)) throw new Error('Solo se puede copiar a una campaña un personaje de Mis héroes.');
  if (typeof libro !== 'string' || !/^[a-z0-9_]+$/.test(libro)) throw new Error('El identificador del libro de campaña no es válido.');
  return copiar(personaje, { origen: `campana:${libro}`, existentes, fecha, nota: `copia para la campaña ${libro}` });
}

export function copiaFueraDeCampana(personaje, { existentes = [], fecha } = {}) {
  comprobarComun(personaje, { fecha });
  return copiar(personaje, { origen: 'suelto', existentes, fecha, nota: 'copia guardada en Mis héroes' });
}
