/**
 * 07_JUGAR/controlador/mapa.js
 * Modelo puro de mapa para la vista (sin DOM, sin reloj, sin dependencias, sin node:).
 */

const RE_CASILLA = /^([A-Z])([1-9][0-9]?)$/;

export function parseCasilla(casilla) {
  if (typeof casilla !== 'string') return null;
  const m = RE_CASILLA.exec(casilla);
  if (!m) return null;
  return { c: m[1].charCodeAt(0) - 64, r: Number(m[2]) };
}

export function nombreCasilla(c, r) {
  return String.fromCharCode(64 + c) + String(r);
}

export function casillasDePieza(posOrObj, w = 1, h = 1) {
  let pos = posOrObj;
  let ancho = w;
  let alto = h;
  if (posOrObj && typeof posOrObj === 'object') {
    pos = posOrObj.pos;
    ancho = posOrObj.w ?? posOrObj.ancho ?? w;
    alto = posOrObj.h ?? posOrObj.alto ?? h;
  }
  const p = parseCasilla(pos);
  if (!p) return [];
  const res = [];
  for (let r = p.r; r < p.r + alto; r++) {
    for (let c = p.c; c < p.c + ancho; c++) {
      res.push(nombreCasilla(c, r));
    }
  }
  return res;
}

function buscarEntradaCatalogo(catalogo, ref) {
  if (!catalogo || typeof catalogo !== 'object' || ref == null) return null;
  for (const nombreCat of Object.keys(catalogo).sort()) {
    if (nombreCat === 'efectos_motor') continue;
    const cat = catalogo[nombreCat];
    if (cat && typeof cat === 'object') {
      const e = cat[ref];
      if (e !== undefined && e !== null) return e;
    }
  }
  return null;
}

function esCasillaRoca(cb) {
  if (!cb) return false;
  if (cb.roca === true) return true;
  if (cb.ref === 'roca' || cb.clase === 'roca' || cb.tipo === 'roca') return true;
  if (typeof cb.id === 'string' && cb.id.startsWith('roca')) return true;
  // el bloque que cae de una trampa (`cb_<id de la trampa>`) es un muro de piedra para siempre: se dibuja como la roca del tablero (A8r)
  if (typeof cb.id === 'string' && cb.id.startsWith('cb_')) return true;
  if (cb.revelada === true && ((cb.w && cb.w > 1) || (cb.h && cb.h > 1)) && (!cb.id || !cb.id.startsWith('bq'))) {
    return true;
  }
  return false;
}

/**
 * Casillas que se ven con «A través de la Roca» (o cualquier efecto que deje atravesar paredes): todas las que
 * quedan a la distancia de lo que le queda de movimiento al héroe del turno, en todas direcciones.
 * Se detecta por el alcance del motor (alguna casilla `atraviesa_pared`), sin leer el catálogo.
 */
function casillasVistasPorAtravesar(motor, estado, columnas, filas) {
  const vistas = new Set();
  const turno = estado?.turno;
  if (turno?.fase !== 'heroes' || !turno?.actor) return vistas;
  const restante = turno?.movimiento?.restante;
  if (!(restante > 0) || typeof motor?.casillasAlcanzables !== 'function') return vistas;
  const figura = (estado?.figuras ?? []).find((f) => f && f.id === turno.actor);
  const origen = parseCasilla(figura?.pos);
  if (!origen) return vistas;
  let alcance;
  try { alcance = motor.casillasAlcanzables(estado, turno.actor)?.casillas ?? []; } catch (_) { return vistas; }
  if (!alcance.some((c) => c?.atraviesa_pared === true)) return vistas;
  for (let r = Math.max(1, origen.r - restante); r <= Math.min(filas, origen.r + restante); r++) {
    for (let c = Math.max(1, origen.c - restante); c <= Math.min(columnas, origen.c + restante); c++) {
      if (Math.abs(c - origen.c) + Math.abs(r - origen.r) <= restante) vistas.add(nombreCasilla(c, r));
    }
  }
  return vistas;
}

/**
 * Genera el modelo completo del mapa a partir del motor y del estado de la partida.
 * Función pura: solo lee, no modifica nada.
 * @param {object} motor - Módulo del motor (03_MOTOR/index.js).
 * @param {object} estado - Estado de la partida.
 * @param {object} [opciones={}] - Opciones de configuración (ej. vision: 'grupo' | 'turno').
 * @returns {object} Modelo del mapa para la vista.
 */
export function modeloMapa(motor, estado, opciones = {}) {
  const geom = estado?.datos?.geometria;
  const catalogo = estado?.datos?.catalogo ?? {};

  const columnas = geom?.cols ?? geom?.width ?? geom?.cell_type?.[0]?.length ?? 26;
  const filas = geom?.rows ?? geom?.height ?? geom?.cell_type?.length ?? 19;

  // 1. Casillas reveladas: las calcula el motor (A7-1: `casillasReveladas` ya está en motor@1)
  const reveladasSet = new Set(typeof motor?.casillasReveladas === 'function' ? motor.casillasReveladas(estado) : []);

  // 09/12/2026: con «A través de la Roca» activo se ve lo que hay bajo la niebla en todo el alcance
  // de la tirada, en 360 grados (roca, muebles, figuras), para elegir adónde ir. Solo para dibujar: el motor no cambia.
  const vistasAtravesar = casillasVistasPorAtravesar(motor, estado, columnas, filas);
  for (const pos of vistasAtravesar) reveladasSet.add(pos);
  const enVistas = (pieza) => vistasAtravesar.size > 0 && casillasDePieza(pieza).some((pos) => vistasAtravesar.has(pos));

  // 2. Casillas roca
  const rocaSet = new Set();
  const deltasVecinas = [
    [0, -1], // N
    [0, 1],  // S
    [1, 0],  // E
    [-1, 0], // W
  ];

  for (const cb of estado?.tablero?.casillas_bloqueadas ?? []) {
    if (cb.revelada === true && esCasillaRoca(cb) && cb.pos) {
      const celdas = casillasDePieza(cb.pos, cb.w ?? 1, cb.h ?? 1);
      let visible = celdas.some((pos) => reveladasSet.has(pos));

      if (!visible) {
        for (const b of celdas) {
          const pb = parseCasilla(b);
          if (!pb) continue;
          for (const [dc, dr] of deltasVecinas) {
            const ac = pb.c + dc;
            const ar = pb.r + dr;
            if (ac >= 1 && ac <= columnas && ar >= 1 && ar <= filas) {
              const a = nombreCasilla(ac, ar);
              if (reveladasSet.has(a)) {
                const res = typeof motor?.puedePasar === 'function'
                  ? motor.puedePasar(estado, a, b)
                  : null;
                if (res?.motivo === 'casilla_bloqueada') {
                  visible = true;
                  break;
                }
              }
            }
          }
          if (visible) break;
        }
      }

      if (visible) {
        for (const pos of celdas) {
          rocaSet.add(pos);
        }
      }
    }
  }

  // A8a: la escalera (entrada y salida) se ve siempre, también en la preparación, antes de que el motor revele su sala.
  // Solo afecta al dibujo de sus casillas: la visibilidad de puertas, muebles y figuras sigue mandando `reveladasSet` (motor).
  const mostradasSet = new Set(reveladasSet);
  const escaleraTablero = estado?.tablero?.escalera;
  if (escaleraTablero?.pos) {
    for (const pos of casillasDePieza(escaleraTablero.pos, escaleraTablero.w ?? 1, escaleraTablero.h ?? 1)) mostradasSet.add(pos);
  }
  const tipos = geom?.cell_type;

  const visionResumen = { descubierto: 0, por_descubrir: 0 };

  // 3. Rejilla completa ordenada fila a fila
  const casillas = [];
  for (let r = 1; r <= filas; r++) {
    for (let c = 1; c <= columnas; c++) {
      const pos = nombreCasilla(c, r);
      let estadoCasilla;
      let visionCasilla;
      if (rocaSet.has(pos)) {
        estadoCasilla = 'roca';
        visionCasilla = 'roca';
      } else if (mostradasSet.has(pos)) {
        estadoCasilla = 'revelada';
        visionCasilla = 'descubierto';
        visionResumen.descubierto++;
      } else {
        estadoCasilla = 'oculta';
        visionCasilla = 'por_descubrir';
        visionResumen.por_descubrir++;
      }
      const tipoCelda = tipos?.[r - 1]?.[c - 1];
      casillas.push({
        pos,
        col: c,
        fila: r,
        estado: estadoCasilla,
        tipo: tipoCelda === 'C' ? 'pasillo' : tipoCelda === 'R' ? 'sala' : null,
        vision: visionCasilla,
      });
    }
  }

  // 4. Muros de todo el tablero (sin duplicados; las puertas no descubiertas se dibujan como muro)
  const puertasPorBorde = new Map();
  for (const puerta of estado?.tablero?.puertas ?? []) {
    if (!puerta?.pos || !puerta?.borde) continue;
    const pa = parseCasilla(puerta.pos);
    if (!pa) continue;
    const bUpper = String(puerta.borde).toUpperCase();
    let bc = pa.c;
    let br = pa.r;
    if (bUpper === 'N') br -= 1;
    else if (bUpper === 'S') br += 1;
    else if (bUpper === 'E') bc += 1;
    else if (bUpper === 'W') bc -= 1;
    if (bc >= 1 && bc <= columnas && br >= 1 && br <= filas) {
      const b = nombreCasilla(bc, br);
      puertasPorBorde.set(`${puerta.pos}_${b}`, puerta);
      puertasPorBorde.set(`${b}_${puerta.pos}`, puerta);
    }
  }

  const murosMap = new Map();
  const lados = ['N', 'E', 'S', 'W'];

  for (let r = 1; r <= filas; r++) {
    for (let c = 1; c <= columnas; c++) {
      const pos = nombreCasilla(c, r);
      const p = { c, r };

      for (const lado of lados) {
        let nc = p.c;
        let nr = p.r;
        if (lado === 'N') nr -= 1;
        else if (lado === 'S') nr += 1;
        else if (lado === 'E') nc += 1;
        else if (lado === 'W') nc -= 1;

        const fuera = nc < 1 || nc > columnas || nr < 1 || nr > filas;
        if (fuera) {
          // Borde del tablero: se da desde la casilla del borde
          const clave = `${pos}_${lado}`;
          if (!murosMap.has(clave)) {
            murosMap.set(clave, { pos, lado });
          }
        } else {
          const vecinoPos = nombreCasilla(nc, nr);
          const puertaEnBorde = puertasPorBorde.get(`${pos}_${vecinoPos}`);
          let esMuro = false;
          if (puertaEnBorde) {
            esMuro = puertaEnBorde.descubierta !== true;
          } else {
            const res = typeof motor?.puedePasar === 'function'
              ? motor.puedePasar(estado, pos, vecinoPos)
              : { permitido: false, motivo: 'pared' };
            esMuro = res?.motivo === 'pared';
          }

          if (esMuro) {
            // Borde interior: se da desde su casilla de arriba o de la izquierda
            let posCanonica;
            let ladoCanonico;
            if (p.c === nc) {
              // Muro horizontal: la casilla de arriba es la de menor fila
              const rArriba = Math.min(p.r, nr);
              posCanonica = nombreCasilla(p.c, rArriba);
              ladoCanonico = 'S';
            } else {
              // Muro vertical: la casilla de la izquierda es la de menor columna
              const cIzq = Math.min(p.c, nc);
              posCanonica = nombreCasilla(cIzq, p.r);
              ladoCanonico = 'E';
            }
            const clave = `${posCanonica}_${ladoCanonico}`;
            if (!murosMap.has(clave)) {
              murosMap.set(clave, { pos: posCanonica, lado: ladoCanonico });
            }
          }
        }
      }
    }
  }

  const muros = Array.from(murosMap.values());

  // 5. Puertas
  const puertas = (estado?.tablero?.puertas ?? []).map((puerta) => {
    const a = puerta.pos;
    const pa = parseCasilla(a);
    let b = null;
    if (pa && puerta.borde) {
      let bc = pa.c;
      let br = pa.r;
      if (puerta.borde === 'N') br -= 1;
      else if (puerta.borde === 'S') br += 1;
      else if (puerta.borde === 'E') bc += 1;
      else if (puerta.borde === 'W') bc -= 1;
      if (bc >= 1 && bc <= columnas && br >= 1 && br <= filas) {
        b = nombreCasilla(bc, br);
      }
    }

    const reveladaA = a ? reveladasSet.has(a) : false;
    const reveladaB = b ? reveladasSet.has(b) : false;
    const descubierta = Boolean(puerta.descubierta);
    const visible = (reveladaA || reveladaB) && (puerta.estado !== 'secreta' || descubierta);

    return {
      id: puerta.id,
      pos: puerta.pos,
      borde: puerta.borde,
      estado: puerta.estado,
      descubierta,
      // 16/12/2026 (R3): la secreta hallada queda abierta, pero se sigue dibujando con su ficha (la losa abierta).
      secreta: puerta.estado === 'secreta' || puerta.secreta === true,
      visible,
      cruza: [a ?? null, b],
    };
  });

  // 6. Figuras (solo vivo !== false, pos no nula y no oculto)
  const figuras = (estado?.figuras ?? [])
    .filter((f) => f && f.vivo !== false && f.pos != null && (f.oculto !== true || (f.en_espera !== true && enVistas(f))))
    .map((f) => {
      const entrada = f.ref ? buscarEntradaCatalogo(catalogo, f.ref) : null;
      const nombre = entrada?.nombre ?? f.nombre ?? f.ref ?? f.id;
      const miniatura = f.miniatura ?? entrada?.miniatura ?? null;
      const miniatura_estado = f.miniatura_estado ?? entrada?.miniatura_estado ?? null;
      return {
        id: f.id,
        bando: f.bando,
        ref: f.ref ?? null,
        nombre,
        pos: f.pos,
        w: f.w ?? f.ancho ?? entrada?.w ?? entrada?.ancho ?? 1,
        h: f.h ?? f.alto ?? entrada?.h ?? entrada?.alto ?? 1,
        pc: f.pc ?? 0,
        pc_max: f.pc_max ?? f.pc ?? 0,
        pm: f.pm ?? 0,
        miniatura,
        miniatura_estado,
        etiqueta: f.id,
        // Campo misión 4: lleva una pieza de la misión (arcón)
        // M10 (19/12/2026): lleva el oro de la mina
        ...(f.botin ? { botin: { id: f.botin.id, marca: f.botin.marca ?? `Lleva ${f.botin.nombre}` } } : {}),
        ...(f.carga ? { carga: { id: f.carga.id, ref: f.carga.ref ?? null, dados: dadosDeCarga(estado) } } : {}),
      };
    });

  // 6b. Héroes caídos que aún tienen sus cosas encima (R21): se marca su casilla para saber adónde ir a por ellas.
  const caidos = (estado?.figuras ?? [])
    .filter((f) => f?.bando === 'heroe' && f.vivo === false && f.pos != null
      && ((f.equipo ?? []).length > 0 || (f.posesiones ?? []).length > 0 || (f.oro ?? 0) > 0))
    .map((f) => ({ id: f.id, pos: f.pos }));

  // 7. Muebles (solo revelado)
  const muebles = (estado?.tablero?.muebles ?? [])
    .filter((m) => Boolean(m?.revelado) || enVistas(m))
    .map((m) => {
      const entrada = m.ref ? buscarEntradaCatalogo(catalogo, m.ref) : null;
      const nombre = entrada?.nombre ?? m.nombre ?? m.ref ?? m.id;
      const miniatura = m.miniatura ?? entrada?.miniatura ?? null;
      const miniatura_estado = m.miniatura_estado ?? entrada?.miniatura_estado ?? null;
      return {
        ...structuredClone(m),
        nombre,
        miniatura,
        miniatura_estado,
      };
    });

  // 8. Trampas (solo descubierta o ficha; incluye activada, ficha, desactivada)
  const trampas = (estado?.tablero?.trampas ?? [])
    .filter((t) => Boolean(t?.descubierta || t?.ficha))
    .map((t) => {
      const entrada = t.ref ? buscarEntradaCatalogo(catalogo, t.ref) : null;
      const nombre = entrada?.nombre ?? t.nombre ?? t.ref ?? t.id;
      const miniatura = t.miniatura ?? entrada?.miniatura ?? null;
      const miniatura_estado = t.miniatura_estado ?? entrada?.miniatura_estado ?? null;
      return {
        ...structuredClone(t),
        nombre,
        miniatura,
        miniatura_estado,
      };
    });

  // 9. Casillas bloqueadas (solo revelada y no roca)
  const bloqueadas = (estado?.tablero?.casillas_bloqueadas ?? [])
    .filter((cb) => Boolean(cb?.revelada) && !esCasillaRoca(cb))
    // donde se paró la gran bola se dibuja la propia bola (abajo, en «peligros»), no un bloque caído
    .filter((cb) => !(estado?.mision?.avances ?? []).some((a) => a.tapona && a.terminado && cb.id === `cb_${a.id}`))
    .map((cb) => {
      const entrada = cb.ref ? buscarEntradaCatalogo(catalogo, cb.ref) : null;
      // sin id internos visibles: el bloque que cae de una trampa se llama `cb_<id de la trampa>`
      const nombre = entrada?.nombre ?? cb.nombre ?? (String(cb.id ?? '').startsWith('cb_') ? 'Bloque caído' : 'Paso bloqueado'); // nunca el id interno
      const miniatura = cb.miniatura ?? entrada?.miniatura ?? null;
      const miniatura_estado = cb.miniatura_estado ?? entrada?.miniatura_estado ?? null;
      return {
        ...structuredClone(cb),
        nombre,
        miniatura,
        miniatura_estado,
      };
    });

  // 10. Escalera
  let escaleraObj = null;
  const esc = estado?.tablero?.escalera;
  if (esc && typeof esc === 'object') {
    const entrada = esc.ref ? buscarEntradaCatalogo(catalogo, esc.ref) : null;
    const nombre = entrada?.nombre ?? esc.nombre ?? esc.ref ?? 'Escalera';
    const miniatura = esc.miniatura ?? entrada?.miniatura ?? null;
    const miniatura_estado = esc.miniatura_estado ?? entrada?.miniatura_estado ?? null;
    escaleraObj = {
      ...structuredClone(esc),
      nombre,
      miniatura,
      miniatura_estado,
    };
  }

  // A8a: el tablero físico completo (paredes y tipos de casilla) viene siempre de la geometría de la partida (board.json):
  // se dibuja entero aunque esté bajo la niebla. El campo `muros` de arriba (solo junto a lo revelado) se conserva por compatibilidad.
  const geometria = {
    tipos: Array.isArray(tipos) ? [...tipos] : [],
    muros_h: (geom?.hwalls ?? []).map(([c, r]) => [c, r]),
    muros_v: (geom?.vwalls ?? []).map(([c, r]) => [c, r]),
    salas: (geom?.rooms ?? []).map((s) => ({ id: s.id, c1: s.c1, r1: s.r1, c2: s.c2, r2: s.r2 })),
  };

  return {
    columnas,
    filas,
    geometria,
    casillas,
    muros,
    puertas,
    figuras,
    caidos,
    muebles,
    trampas,
    escalera: escaleraObj,
    entrada: estado?.tablero?.entrada?.pos ? { ...estado.tablero.entrada } : null,
    salida: estado?.tablero?.salida?.pos ? { ...estado.tablero.salida } : null,
    // C1: peligros que ruedan por un corredor (la gran bola de piedra).
    peligros: (estado?.mision?.avances ?? [])
      .filter((a) => (!a.terminado || a.tapona) && a.camino?.[a.indice])
      .map((a) => ({ id: a.id, pos: a.camino[a.indice], ...(a.terminado ? { parada: true } : {}) })),
    bloqueadas,
    vision_resumen: visionResumen,
  };
}

/** C1: dados rojos con los que se mueve quien carga con la pieza de la misión. */
export function dadosDeCarga(estado) {
  const objetivos = [estado?.mision?.objetivo, ...(estado?.mision?.secundarios ?? [])];
  const n = objetivos.find((o) => o?.transporte)?.transporte?.dados_movimiento;
  return Number.isInteger(n) && n >= 0 ? n : 1;
}
