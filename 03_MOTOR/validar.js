import { normalizarEstado } from './nucleo/estado.js';
import { parseCasilla, DIRECCIONES, casillasDePieza } from './nucleo/coordenadas.js';
import { hayParedEntre, infoGeometria } from './geometria/geometria.js';

function rectangulo(pieza) {
  const pos = parseCasilla(pieza?.pos);
  const w = pieza?.w ?? 1;
  const h = pieza?.h ?? 1;
  if (!pos || !Number.isInteger(w) || !Number.isInteger(h) || w < 1 || h < 1) return null;
  return { c1: pos.c, r1: pos.r, c2: pos.c + w - 1, r2: pos.r + h - 1 };
}

function solapan(a, b) {
  return a.c1 <= b.c2 && b.c1 <= a.c2 && a.r1 <= b.r2 && b.r1 <= a.r2;
}

function dentro(info, pieza) {
  const rect = rectangulo(pieza);
  return rect !== null && rect.c1 >= 1 && rect.r1 >= 1 && rect.c2 <= info.cols && rect.r2 <= info.rows;
}

function separaRectangulosDeSala(geometria, a, b) {
  const salasA = [];
  const salasB = [];
  for (const sala of geometria.rooms ?? []) {
    const c1 = sala.c1 ?? sala.x1;
    const r1 = sala.r1 ?? sala.y1;
    const c2 = sala.c2 ?? sala.x2;
    const r2 = sala.r2 ?? sala.y2;
    if (a.c >= c1 && a.c <= c2 && a.r >= r1 && a.r <= r2) salasA.push(sala.id);
    if (b.c >= c1 && b.c <= c2 && b.r >= r1 && b.r <= r2) salasB.push(sala.id);
  }
  return salasA.some((idA) => salasB.some((idB) => idA !== idB));
}

export function validarEstado(estado, opciones = {}) {
  const errores = [];
  const normalizado = normalizarEstado(estado);
  if (!normalizado || typeof normalizado !== 'object' || Array.isArray(normalizado)) {
    errores.push('El estado no es un objeto');
    return errores;
  }

  const coleccionesConId = [
    ['figura', normalizado.figuras],
    ['puerta', normalizado.tablero?.puertas],
    ['mueble', normalizado.tablero?.muebles],
    ['trampa', normalizado.tablero?.trampas],
    ['objeto', normalizado.tablero?.objetos_suelo],
    ['casilla bloqueada', normalizado.tablero?.casillas_bloqueadas],
  ];
  const ids = new Map();
  for (const [clase, lista] of coleccionesConId) {
    for (const elemento of lista ?? []) {
      if (elemento?.id === undefined) continue;
      if (ids.has(elemento.id)) {
        errores.push(`Id duplicado '${elemento.id}' en ${ids.get(elemento.id)} y ${clase}`);
      } else {
        ids.set(elemento.id, clase);
      }
    }
  }

  const vivas = (normalizado.figuras ?? []).filter((figura) => figura?.vivo !== false && figura?.pos != null);
  for (let i = 0; i < vivas.length; i += 1) {
    const a = rectangulo(vivas[i]);
    if (!a) continue;
    for (let j = i + 1; j < vivas.length; j += 1) {
      const b = rectangulo(vivas[j]);
      if (b && solapan(a, b)) {
        // MOV-21/MOV-22: se puede compartir casilla en la escalera o en una trampa de foso (casilla con ficha)
        const comunes = casillasDePieza(vivas[i]).filter((cas) => casillasDePieza(vivas[j]).includes(cas));
        const permitidas = new Set([
          ...casillasDePieza(normalizado.tablero?.escalera ?? {}),
          ...(normalizado.tablero?.trampas ?? []).filter((t) => t?.ficha === true && t.pos).map((t) => t.pos),
        ]);
        if (comunes.length === 0 || !comunes.every((cas) => permitidas.has(cas))) {
          errores.push(`Figuras vivas solapadas '${vivas[i].id}' y '${vivas[j].id}'`);
        }
      }
    }
  }

  for (const figura of normalizado.figuras ?? []) {
    if (figura.pc !== undefined && figura.pc_max !== undefined && figura.pc > figura.pc_max) {
      errores.push(`Figura '${figura.id}': pc supera pc_max`);
    }
    if (figura.pm !== undefined && figura.pm_max !== undefined && figura.pm > figura.pm_max) {
      errores.push(`Figura '${figura.id}': pm supera pm_max`);
    }
  }

  const geometria = normalizado.datos?.geometria;
  if (geometria) {
    const info = infoGeometria(geometria);
    const piezasPosicionadas = [
      ...((normalizado.figuras ?? []).filter((figura) => figura?.pos != null).map((x) => ['figura', x])),
      ...((normalizado.tablero?.muebles ?? []).map((x) => ['mueble', x])),
      ...((normalizado.tablero?.casillas_bloqueadas ?? []).map((x) => ['casilla bloqueada', x])),
      ...((normalizado.tablero?.trampas ?? []).map((x) => ['trampa', x])),
      ...((normalizado.tablero?.objetos_suelo ?? []).map((x) => ['objeto', x])),
    ];
    if (normalizado.tablero?.escalera) piezasPosicionadas.push(['escalera', normalizado.tablero.escalera]);
    for (const [clase, pieza] of piezasPosicionadas) {
      if (!dentro(info, pieza)) {
        errores.push(`${clase} '${pieza.id ?? 'sin_id'}' fuera del tablero`);
      }
    }

    for (const puerta of normalizado.tablero?.puertas ?? []) {
      const pos = parseCasilla(puerta.pos);
      if (!pos || !info.dentroDelTablero(pos)) {
        errores.push(`Puerta '${puerta.id}' con posición inválida`);
        continue;
      }
      const vector = DIRECCIONES[puerta.borde];
      if (!vector) {
        errores.push(`Puerta '${puerta.id}' con borde inválido`);
        continue;
      }
      const vecina = { c: pos.c + vector[0], r: pos.r + vector[1] };
      if (!hayParedEntre(geometria, pos, vecina) && !separaRectangulosDeSala(geometria, pos, vecina)) {
        errores.push(`Puerta '${puerta.id}' sin pared en su borde`);
      }
    }

    const salas = new Set((geometria.rooms ?? []).map((sala) => sala.id));
    for (const habitacion of normalizado.tablero?.reveladas?.habitaciones ?? []) {
      if (!salas.has(habitacion)) errores.push(`Habitación revelada inexistente '${habitacion}'`);
    }
  }

  const figurasPorId = new Map((normalizado.figuras ?? []).map((figura) => [figura.id, figura]));
  // En la fase `zargon` el actor del turno puede ser el propio Zargon (A3b: `terminar_turno` del último héroe), que no es una figura.
  const actorTurno = normalizado.turno?.actor;
  const zargonEnSuFase = actorTurno === 'zargon' && normalizado.turno?.fase === 'zargon';
  if (actorTurno !== null && !zargonEnSuFase && !figurasPorId.has(actorTurno)) {
    errores.push(`Actor de turno inexistente '${actorTurno}'`);
  }
  for (const id of normalizado.turno?.orden ?? []) {
    if (figurasPorId.get(id)?.bando !== 'heroe') {
      errores.push(`El orden de turno contiene una figura que no es héroe '${id}'`);
    }
  }
  if (normalizado.pendiente && !figurasPorId.has(normalizado.pendiente.actor)) {
    errores.push(`Actor pendiente inexistente '${normalizado.pendiente.actor}'`);
  }

  if (typeof opciones.esquema === 'function') {
    const deEsquema = opciones.esquema(normalizado) ?? [];
    errores.push(...deEsquema.map((error) => String(error)));
  }
  return errores;
}
