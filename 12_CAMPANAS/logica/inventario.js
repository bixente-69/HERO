import {
  aplicarOp,
  motivoNoEquipable,
  esPermanente,
  buscarEntrada,
  resumenDe,
  recalcular,
} from '../../06_PERSONAJES/index.js';
import { nombreObjeto } from './nombre_objeto.js';

const CAMPOS = [
  ['ataque', 'ataque_dados'],
  ['defensa', 'defensa_dados'],
  ['movimiento', 'movimiento_dados'],
];

const cantidadDe = (pieza) => Number.isInteger(pieza?.cantidad) && pieza.cantidad > 0 ? pieza.cantidad : 1;

function nombreHeroe(personaje) {
  if (typeof personaje?.nombre === 'string' && personaje.nombre.trim()) return personaje.nombre.trim();
  const limpio = String(personaje?.id ?? '')
    .replace(/^(pj_|heroe_)/, '')
    .replace(/_\d+$/, '')
    .replace(/[_-]+/g, ' ')
    .trim();
  return limpio
    ? limpio.replace(/\b\p{L}/gu, (letra) => letra.toLocaleUpperCase('es'))
    : 'El héroe';
}

function articulo(nombre) {
  const primera = String(nombre ?? '').trim().split(/\s+/)[0]?.toLocaleLowerCase('es') ?? '';
  return /a$/.test(primera) ? 'la' : 'el';
}

function equipoSinPuestos(personaje) {
  return {
    ...personaje,
    equipo: (Array.isArray(personaje?.equipo) ? personaje.equipo : [])
      .map((pieza) => ({ ...pieza, equipado: false })),
  };
}

function eventoRechazado(resultado) {
  return (resultado?.eventos ?? []).find((evento) => evento?.tipo === 'accion_rechazada') ?? null;
}

function cifras(personaje, catalogo) {
  try {
    const normalizado = recalcular(personaje, catalogo);
    const resumen = resumenDe(normalizado, catalogo);
    return resumen?.cifras ?? normalizado?.caracteristicas?.actuales ?? {};
  } catch (_) {
    return personaje?.caracteristicas?.actuales ?? {};
  }
}

export function inventarioDeHeroe(personaje, catalogo) {
  const filas = new Map();
  for (const pieza of Array.isArray(personaje?.equipo) ? personaje.equipo : []) {
    if (typeof pieza?.ref !== 'string' || !pieza.ref) continue;
    const anterior = filas.get(pieza.ref);
    if (anterior) {
      anterior.cantidad += cantidadDe(pieza);
      anterior.puesto ||= pieza.equipado === true;
      continue;
    }
    const entrada = buscarEntrada(catalogo, pieza.ref);
    const sinPuestos = equipoSinPuestos(personaje);
    filas.set(pieza.ref, {
      ref: pieza.ref,
      nombre: nombreObjeto(pieza.ref, catalogo),
      cantidad: cantidadDe(pieza),
      puesto: pieza.equipado === true,
      sePuedePoner: esPermanente(entrada)
        && motivoNoEquipable(sinPuestos, pieza.ref, catalogo) === null,
    });
  }
  return [...filas.values()];
}

function objetoQueDesbloquea(personaje, ref, catalogo) {
  const puestos = (Array.isArray(personaje?.equipo) ? personaje.equipo : [])
    .filter((pieza) => pieza?.equipado === true && pieza?.ref !== ref);
  for (const puesto of puestos) {
    const prueba = {
      ...personaje,
      equipo: personaje.equipo.map((pieza) => pieza === puesto ? { ...pieza, equipado: false } : { ...pieza }),
    };
    if (motivoNoEquipable(prueba, ref, catalogo) === null) return puesto.ref;
  }
  return null;
}

export function cambiarPuesto(personaje, ref, puesto, catalogo, { fecha } = {}) {
  const equipo = Array.isArray(personaje?.equipo) ? personaje.equipo : [];
  if (!equipo.some((pieza) => pieza?.ref === ref)) {
    return { ok: false, texto: 'No tiene ese objeto.' };
  }

  const nombre = nombreObjeto(ref, catalogo);
  if (puesto === true) {
    const motivo = motivoNoEquipable(personaje, ref, catalogo);
    if (motivo !== null) {
      const choque = objetoQueDesbloquea(personaje, ref, catalogo);
      if (choque) {
        const otro = nombreObjeto(choque, catalogo);
        return {
          ok: false,
          texto: `No puede llevar a la vez ${articulo(nombre)} ${nombre} y ${articulo(otro)} ${otro}: quítale antes ${articulo(otro)} ${otro}.`,
        };
      }
      return { ok: false, texto: `${nombreHeroe(personaje)} no puede usar ${nombre}.` };
    }
  }

  const antes = cifras(personaje, catalogo);
  const resultado = aplicarOp(
    personaje,
    { tipo: 'equipar', objeto: ref, equipado: puesto === true },
    catalogo,
    { fecha },
  );
  if (eventoRechazado(resultado)) {
    return { ok: false, texto: `${nombreHeroe(personaje)} no puede usar ${nombre}.` };
  }

  const despues = cifras(resultado.personaje, catalogo);
  const cambios = CAMPOS.flatMap(([clave, campo]) => {
    const valorAntes = Number.isFinite(antes?.[campo]) ? antes[campo] : 0;
    const valorDespues = Number.isFinite(despues?.[campo]) ? despues[campo] : 0;
    if (valorAntes === valorDespues) return [];
    return [{
      clave,
      antes: valorAntes,
      despues: valorDespues,
      sentido: valorDespues > valorAntes ? 'sube' : 'baja',
      por: nombre,
    }];
  });

  return {
    ok: true,
    personaje: resultado.personaje,
    cambios,
    texto: puesto === true
      ? `Se pone ${articulo(nombre)} ${nombre}.`
      : `Guarda ${articulo(nombre)} ${nombre} en la mochila.`,
  };
}

function quitarUnaUnidad(personaje, ref) {
  const equipo = (Array.isArray(personaje?.equipo) ? personaje.equipo : []).map((pieza) => ({ ...pieza }));
  // Se da primero lo que está en la mochila; solo si no queda, lo que lleva puesto.
  let indice = equipo.findIndex((pieza) => pieza.ref === ref && pieza.equipado !== true);
  if (indice < 0) indice = equipo.findIndex((pieza) => pieza.ref === ref);
  if (indice < 0) return null;
  const cantidad = cantidadDe(equipo[indice]);
  if (cantidad > 1) {
    equipo[indice].cantidad = cantidad - 1;
    if (equipo[indice].cantidad === 1) delete equipo[indice].cantidad;
  } else {
    equipo.splice(indice, 1);
  }
  return equipo;
}

export function cederObjeto(de, a, ref, catalogo, { fecha } = {}) {
  if (de === a || (de?.id && de.id === a?.id)) {
    return { ok: false, texto: 'No puede darse un objeto a sí mismo.' };
  }
  const equipoDe = quitarUnaUnidad(de, ref);
  if (!equipoDe) return { ok: false, texto: 'No tiene ese objeto.' };

  const nombre = nombreObjeto(ref, catalogo);
  const resultadoDe = aplicarOp(
    de,
    { tipo: 'fijar_equipo', equipo: equipoDe, nota: `Entrega ${nombre}` },
    catalogo,
    { fecha },
  );
  if (eventoRechazado(resultadoDe)) {
    return { ok: false, texto: `No se pudo entregar ${nombre}.` };
  }

  const equipoA = Array.isArray(a?.equipo) ? a.equipo.map((pieza) => ({ ...pieza })) : [];
  // Se junta con uno igual que guarde en la mochila; lo que el otro lleva puesto no se toca.
  const indiceMismaRef = equipoA.findIndex((pieza) => pieza.ref === ref && pieza.equipado !== true);
  if (indiceMismaRef >= 0) {
    equipoA[indiceMismaRef].cantidad = cantidadDe(equipoA[indiceMismaRef]) + 1;
  } else {
    equipoA.push({ ref, equipado: false });
  }
  const resultadoA = aplicarOp(
    a,
    { tipo: 'fijar_equipo', equipo: equipoA, nota: `Recibe ${nombre}` },
    catalogo,
    { fecha },
  );
  if (eventoRechazado(resultadoA)) {
    return { ok: false, texto: `No se pudo entregar ${nombre}.` };
  }

  return {
    ok: true,
    de: resultadoDe.personaje,
    a: resultadoA.personaje,
    texto: `${nombreHeroe(de)} le da ${nombre} a ${nombreHeroe(a)}.`,
  };
}
