/**
 * 07_JUGAR/controlador/mision_vieja.js — 13/12/2026 (Melar, ronda 33).
 * Una partida guarda su propia copia de la misión al empezar. Las empezadas antes de que la misión tuviera sus sucesos
 * (`plan.momentos`: la Llave del trono, el Talismán, la gárgola…) no los traen, y todas las empezadas antes de esta fecha
 * tienen el mazo de tesoro vacío («Buscar tesoro» siempre «nada»). Al continuar se completan desde el paquete actual
 * de la misión. Módulo puro: solo toca el estado que se le pasa.
 */

function casillasDeMuebles(estado) {
  return new Set((estado?.tablero?.muebles ?? []).map((m) => m?.pos).filter(Boolean));
}

function refsDeFiguras(estado) {
  return new Set((estado?.figuras ?? []).map((f) => f?.ref).filter(Boolean));
}

/**
 * Un suceso ya no tiene sentido en una partida en marcha si es de inicio (la partida ya empezó) o si despierta una
 * estatua que en la versión vieja de la misión ya era un monstruo (no hay mueble que quitar y ese monstruo ya existe).
 */
function sucesoYaPasado(momento, estado) {
  if (momento?.cuando?.tipo === 'inicio') return true;
  const efectos = Array.isArray(momento?.efectos) ? momento.efectos : [];
  const muebles = casillasDeMuebles(estado);
  const figuras = refsDeFiguras(estado);
  const quitaMuebleQueNoEsta = efectos.some((e) => e?.tipo === 'quitar_mueble' && e.at && !muebles.has(e.at));
  const traeMonstruoQueYaEsta = efectos.some((e) => e?.tipo === 'refuerzos' && e.kind && figuras.has(e.kind));
  return quitaMuebleQueNoEsta && traeMonstruoQueYaEsta;
}

function esDeBotin(momento) {
  return ['ofrecer_botin', 'fin_mision'].includes(momento?.cuando?.tipo);
}

/** Sucesos del oro tal como eran en la 0.35.0: la carga solo quitaba el ataque y el humo salía también al perder. */
function esReglaVieja(momento) {
  if (momento.cuando.tipo === 'fin_mision') return Boolean(momento.cuando.con_botin) && !momento.cuando.resultado;
  return (momento.efectos ?? []).some((e) => e?.tipo === 'ofrecer_botin' && e.botin?.sin_ataque === true);
}

/** Quien ya llevaba la carga al guardar la partida la sigue llevando, con las restricciones de ahora. */
function ponerAlDiaPortador(estado, momento) {
  const botin = (momento.efectos ?? []).find((e) => e?.tipo === 'ofrecer_botin')?.botin;
  for (const f of estado.figuras ?? []) {
    if (!botin || f?.botin?.id !== botin.id) continue;
    f.botin = { id: botin.id, nombre: botin.nombre };
    for (const k of ['marca', 'sin_accion', 'defensa_dados']) if (botin[k] !== undefined) f.botin[k] = botin[k];
  }
}

function cartasDeLaMision(paquete, estado) {
  const lista = paquete?.plan?.app?.mazos?.tesoro;
  if (!Array.isArray(lista)) return [];
  const catalogo = estado?.datos?.catalogo ?? {};
  const existe = (id) => Object.values(catalogo).some((col) => col && typeof col === 'object' && col[id]);
  return lista.filter((id) => typeof id === 'string' && id && existe(id));
}

function seRoboAlgunaCarta(registro) {
  return (registro ?? []).some((r) => (r?.eventos ?? []).some((e) => e?.tipo === 'carta_robada' && (e.mazo ?? 'tesoro') === 'tesoro'));
}

/**
 * Completa en `estado` los sucesos y el mazo de tesoro que le falten. Devuelve la lista de lo que cambió
 * (['sucesos', 'umbrales', 'botin', 'limpio', 'mazo']), vacía si nada.
 */
export function completarMisionVieja(estado, paqueteActual, registro = []) {
  const cambios = [];
  if (!estado || !paqueteActual) return cambios;
  if (paqueteActual.id && estado.mision?.id && paqueteActual.id !== estado.mision.id) return cambios;

  const momentos = paqueteActual.plan?.momentos;
  if (estado.mision && !Array.isArray(estado.mision.momentos) && Array.isArray(momentos) && momentos.length > 0) {
    const copia = structuredClone(momentos);
    estado.mision.momentos = copia;
    estado.mision.momentos_hechos = copia.filter((m) => sucesoYaPasado(m, estado)).map((m) => m.id);
    cambios.push('sucesos');
  }

  // 18/12/2026 (R9, M10 «El Castillo Misterioso»): las partidas empezadas con los umbrales viejos (trasladaban al abrir la puerta
  // y la cerraban) pasan a la regla de ahora: se salta al cruzar y se sigue moviendo. Se cambian solo esos sucesos, por su id.
  if (Array.isArray(estado.mision?.momentos) && Array.isArray(momentos)) {
    let n = 0;
    estado.mision.momentos = estado.mision.momentos.map((viejo) => {
      const nuevo = momentos.find((m) => m?.id === viejo?.id);
      if (!nuevo || nuevo.cuando?.al_cruzar !== true || viejo.cuando?.al_cruzar === true) return viejo;
      n += 1;
      return structuredClone(nuevo);
    });
    // Las puertas que la regla vieja cerró se quedan cerradas: abrirlas es gratis y ya no traslada.
    if (n > 0) cambios.push('umbrales');
  }

  // 19/12/2026 (R10, M10): las partidas empezadas antes del oro de Ollar reciben sus sucesos (la oferta al entrar en la mina y los
  // dos finales) y la otra forma de ganar. Se cambian por su id; los que no estaban se añaden. Los demás no se tocan.
  if (Array.isArray(estado.mision?.momentos) && Array.isArray(momentos) && momentos.some(esDeBotin)) {
    let n = 0;
    for (const nuevo of momentos) {
      if (!esDeBotin(nuevo)) continue;
      const i = estado.mision.momentos.findIndex((m) => m?.id === nuevo.id);
      if (i >= 0 && esDeBotin(estado.mision.momentos[i])) {
        // 0.35.1: las empezadas con la 0.35.0 pasan a la regla de ahora (solo moverse; el humo, solo al ganar), sin repetir lo ya visto.
        // Nunca al revés: al continuar se mira también la copia de la misión guardada con la partida, que puede ser la vieja.
        if (!esReglaVieja(estado.mision.momentos[i]) || esReglaVieja(nuevo)) continue;
        estado.mision.momentos[i] = structuredClone(nuevo);
        ponerAlDiaPortador(estado, nuevo);
        n += 1;
        continue;
      }
      if (i >= 0) estado.mision.momentos[i] = structuredClone(nuevo);
      else estado.mision.momentos.push(structuredClone(nuevo));
      // La versión vieja pudo salir ya (al matar al último monstruo); la nueva es otra escena y tiene que poder salir al terminar.
      if (Array.isArray(estado.mision.momentos_hechos)) estado.mision.momentos_hechos = estado.mision.momentos_hechos.filter((id) => id !== nuevo.id);
      n += 1;
    }
    // Sin paquete nuevo a mano (misión suelta guardada con la 0.35.0) al menos el humo sale solo al ganar; la carga la entiende el motor.
    for (const m of estado.mision.momentos) {
      if (m?.cuando?.tipo !== 'fin_mision' || !esReglaVieja(m)) continue;
      m.cuando.resultado = ['victoria'];
      n += 1;
    }
    const objetivo = estado.mision.objetivo;
    const actual = paqueteActual.plan?.objetivo;
    if (objetivo && !objetivo.alternativa && actual?.alternativa) {
      objetivo.alternativa = structuredClone(actual.alternativa);
      if (actual.descripcion) objetivo.descripcion = actual.descripcion;
      // Antes, encontrar oro en un tesoro cualquiera lo daba por cumplido con monstruos vivos: se vuelve a contar.
      if (objetivo.cumplido === true && objetivo.progreso && objetivo.progreso.hecho < objetivo.progreso.total) objetivo.cumplido = false;
      n += 1;
    }
    if (n > 0) cambios.push('botin');
  }

  // 20/12/2026 (R9, M10): las partidas empezadas antes reciben el aviso de «todos los monstruos han caído» y, desde él, el umbral que
  // lleva a la escalera; los umbrales al azar dejan de salir tras el aviso. Solo de viejo a nuevo (la copia guardada con la partida
  // puede ser la vieja). Si al continuar ya no queda ningún monstruo, el aviso sale en la primera acción y el atajo vale ya.
  if (Array.isArray(estado.mision?.momentos) && Array.isArray(momentos)) {
    const avisos = new Set(momentos.filter((m) => m?.cuando?.tipo === 'monstruos_derrotados').map((m) => m.id));
    const ligado = (m) => avisos.has(m?.id) || avisos.has(m?.cuando?.tras) || avisos.has(m?.cuando?.salvo_tras);
    let n = 0;
    momentos.forEach((nuevo, k) => {
      if (!ligado(nuevo)) return;
      const lista = estado.mision.momentos;
      const i = lista.findIndex((m) => m?.id === nuevo.id);
      if (i >= 0) {
        if (!nuevo.cuando?.salvo_tras || lista[i].cuando?.salvo_tras) return;
        lista[i] = structuredClone(nuevo);
      } else {
        // Se mete delante del primero de los que lo siguen en la misión nueva (el aviso tiene que ir antes que los umbrales).
        const siguientes = new Set(momentos.slice(k + 1).map((m) => m?.id));
        const j = lista.findIndex((m) => siguientes.has(m?.id));
        lista.splice(j >= 0 ? j : lista.length, 0, structuredClone(nuevo));
      }
      n += 1;
    });
    if (n > 0) cambios.push('limpio');
  }

  const mazo = estado.mazos?.tesoro;
  const vacio = !mazo || ((mazo.robo ?? []).length === 0 && (mazo.descarte ?? []).length === 0);
  if (vacio && !seRoboAlgunaCarta(registro)) {
    const cartas = cartasDeLaMision(paqueteActual, estado);
    if (cartas.length > 0) {
      estado.mazos = estado.mazos ?? {};
      estado.mazos.tesoro = { robo: cartas, descarte: [], barajado: false };
      cambios.push('mazo');
    }
  }
  return cambios;
}
