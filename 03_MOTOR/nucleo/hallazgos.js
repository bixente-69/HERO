// hallazgos.js — Hallazgos de cada héroe y reparto del oro al terminar la misión (contrato A3j).
// Módulos ES puros sin dependencias de Node. Todo JSON serializable.

/**
 * Anota oro encontrado o recogido por un héroe durante la misión.
 * Si figura.bando === 'heroe' y cantidad es entero > 0:
 * inicializa figura.hallazgos ??= { oro: 0, objetos: [] } y suma la cantidad.
 * Si no, no hace nada (aliados y monstruos nunca llevan hallazgos).
 */
export function anotarOroHallado(figura, cantidad) {
  if (
    figura &&
    figura.bando === 'heroe' &&
    typeof cantidad === 'number' &&
    Number.isInteger(cantidad) &&
    cantidad > 0
  ) {
    if (!figura.hallazgos) {
      figura.hallazgos = { oro: 0, objetos: [] };
    }
    figura.hallazgos.oro = (figura.hallazgos.oro ?? 0) + cantidad;
  }
}

/**
 * Anota un objeto hallado o recogido por un héroe durante la misión.
 * Si figura.bando === 'heroe' y ref es cadena no vacía:
 * inicializa figura.hallazgos ??= { oro: 0, objetos: [] } y añade ref a hallazgos.objetos.
 * Si no, no hace nada.
 */
export function anotarObjetoHallado(figura, ref) {
  if (
    figura &&
    figura.bando === 'heroe' &&
    typeof ref === 'string' &&
    ref.length > 0
  ) {
    if (!figura.hallazgos) {
      figura.hallazgos = { oro: 0, objetos: [] };
    }
    if (!Array.isArray(figura.hallazgos.objetos)) {
      figura.hallazgos.objetos = [];
    }
    figura.hallazgos.objetos.push(ref);
  }
}

/**
 * Quita una aparición de ref de hallazgos.objetos si estaba.
 * Devuelve true si la quitó, false si no.
 */
export function quitarObjetoHallado(figura, ref) {
  if (
    !figura ||
    figura.bando !== 'heroe' ||
    typeof ref !== 'string' ||
    !figura.hallazgos ||
    !Array.isArray(figura.hallazgos.objetos)
  ) {
    return false;
  }
  const idx = figura.hallazgos.objetos.indexOf(ref);
  if (idx >= 0) {
    figura.hallazgos.objetos.splice(idx, 1);
    return true;
  }
  return false;
}

/**
 * Resta cantidad de hallazgos.oro sin bajar de 0.
 */
export function quitarOroHallado(figura, cantidad) {
  if (
    figura &&
    figura.bando === 'heroe' &&
    typeof cantidad === 'number' &&
    Number.isInteger(cantidad) &&
    cantidad > 0 &&
    figura.hallazgos
  ) {
    const actual = figura.hallazgos.oro ?? 0;
    figura.hallazgos.oro = Math.max(0, actual - cantidad);
  }
}

/**
 * Lista de refs de hallazgos.objetos que el héroe SIGUE teniendo en figura.equipo
 * (un objeto gastado —poción bebida— o regalado ya no cuenta).
 * Por cada ref: min(veces en hallazgos.objetos, suma de (item.cantidad ?? 1) de los items
 * de equipo con ese ref), repetido ese número de veces, en el orden de aparición en hallazgos.objetos.
 */
export function objetosQueConserva(figura) {
  if (!figura || !figura.hallazgos || !Array.isArray(figura.hallazgos.objetos) || figura.hallazgos.objetos.length === 0) {
    return [];
  }
  const equipo = Array.isArray(figura.equipo) ? figura.equipo : [];
  const conteoEquipo = new Map();
  for (const item of equipo) {
    const ref = typeof item === 'string' ? item : (item?.ref ?? item?.id);
    if (ref) {
      const cant = typeof item === 'object' && typeof item?.cantidad === 'number' && item.cantidad > 0
        ? item.cantidad
        : 1;
      conteoEquipo.set(ref, (conteoEquipo.get(ref) ?? 0) + cant);
    }
  }

  const conservados = [];
  for (const ref of figura.hallazgos.objetos) {
    const disponibles = conteoEquipo.get(ref) ?? 0;
    if (disponibles > 0) {
      conservados.push(ref);
      conteoEquipo.set(ref, disponibles - 1);
    }
  }
  return conservados;
}

function ordenarFiguras(estado, listaFiguras) {
  const orden = estado?.turno?.orden ?? [];
  const restantes = new Map(listaFiguras.map((f) => [f.id, f]));
  const resultado = [];
  for (const id of orden) {
    if (restantes.has(id)) {
      resultado.push(restantes.get(id));
      restantes.delete(id);
    }
  }
  for (const f of restantes.values()) {
    resultado.push(f);
  }
  return resultado;
}

/**
 * Calcula supervivientes y hallazgos según §4:
 * - Superviviente: héroe con vivo !== false y fuera !== 'espera' (orden de mesa).
 * - hallazgos: entrada por cada superviviente (aunque no tenga hallazgos) y por cada héroe muerto que tenga algo en hallazgos (oro > 0 u objetos).
 */
export function calcularHallazgos(estado) {
  const heroes = (estado?.figuras ?? []).filter((f) => f && f.bando === 'heroe');

  const supervivientesFig = heroes.filter((f) => f.vivo !== false && f.fuera !== 'espera');
  const supervivientesOrdenados = ordenarFiguras(estado, supervivientesFig);
  const supervivientes = supervivientesOrdenados.map((f) => f.id);

  const figurasParaHallazgos = heroes.filter((f) => {
    if (f.vivo !== false && f.fuera !== 'espera') {
      return true;
    }
    if (f.vivo === false) {
      const oro = f.hallazgos?.oro ?? 0;
      const tieneObjetos = Array.isArray(f.hallazgos?.objetos) && f.hallazgos.objetos.length > 0;
      return oro > 0 || tieneObjetos;
    }
    return false;
  });

  const figurasHallazgosOrdenadas = ordenarFiguras(estado, figurasParaHallazgos);

  const hallazgos = figurasHallazgosOrdenadas.map((f) => {
    const esMuerto = f.vivo === false;
    const estadoHeroe = esMuerto ? 'muerto' : (f.fuera === 'salio' ? 'salio' : 'dentro');
    const oro = f.hallazgos?.oro ?? 0;
    const objetos = esMuerto
      ? (Array.isArray(f.hallazgos?.objetos) ? [...f.hallazgos.objetos] : [])
      : objetosQueConserva(f);

    const entrada = {
      heroe: f.id,
      estado: estadoHeroe,
      oro,
      objetos,
    };
    if (esMuerto) {
      entrada.perdido = true;
    }
    return entrada;
  });

  return { supervivientes, hallazgos };
}

/**
 * Reparto de oro hallado entre supervivientes (§5). Función pura: no modifica el estado.
 * modo: 'cada_uno' | 'equitativo'
 */
export function repartirOroHallado(estado, modo = 'cada_uno') {
  const modoEfectivo = modo === 'equitativo' ? 'equitativo' : 'cada_uno';
  let supIds;
  let hallazgosLista;

  if (Array.isArray(estado?.fin?.supervivientes) && Array.isArray(estado?.fin?.hallazgos)) {
    supIds = estado.fin.supervivientes;
    hallazgosLista = estado.fin.hallazgos;
  } else {
    const calc = calcularHallazgos(estado);
    supIds = calc.supervivientes;
    hallazgosLista = calc.hallazgos;
  }

  const mapaHallazgos = new Map(hallazgosLista.map((h) => [h.heroe, h]));

  const por_heroe = {};
  const n = supIds.length;

  if (n === 0) {
    return { modo: modoEfectivo, por_heroe };
  }

  if (modoEfectivo === 'equitativo') {
    let bolsa = 0;
    for (const id of supIds) {
      const entrada = mapaHallazgos.get(id);
      bolsa += entrada?.oro ?? 0;
    }
    const base = Math.floor(bolsa / n);
    const sobrantes = bolsa % n;

    for (let i = 0; i < n; i++) {
      const id = supIds[i];
      const entrada = mapaHallazgos.get(id);
      const oro_hallado = entrada?.oro ?? 0;
      const oro_recibido = base + (i < sobrantes ? 1 : 0);
      const objetos = entrada?.objetos ? [...entrada.objetos] : [];
      por_heroe[id] = {
        oro_hallado,
        oro_recibido,
        objetos,
      };
    }
  } else {
    // 'cada_uno'
    for (const id of supIds) {
      const entrada = mapaHallazgos.get(id);
      const oro_hallado = entrada?.oro ?? 0;
      const oro_recibido = oro_hallado;
      const objetos = entrada?.objetos ? [...entrada.objetos] : [];
      por_heroe[id] = {
        oro_hallado,
        oro_recibido,
        objetos,
      };
    }
  }

  return { modo: modoEfectivo, por_heroe };
}
