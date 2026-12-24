import { esAliadoDeMision } from './turno.js';
import { enDestinoDeSalida, heroeEnJuego } from './escalera.js';
import { esObjetivoDeHallazgo, progresoDeObjetivo } from './objetivo.js';
import { calcularHallazgos } from './hallazgos.js';
import { entregarCargas } from './carga.js';
import { cumplirAlternativa } from './botin.js';
import { devolverEquipo } from './equipo.js';

function ordenarIds(estado, lista) {
  const orden = estado?.turno?.orden ?? [];
  const resultado = [];
  const restantes = new Map(lista.map((f) => [f.id, f]));

  for (const id of orden) {
    if (restantes.has(id)) {
      resultado.push(id);
      restantes.delete(id);
    }
  }
  for (const [id] of restantes) {
    resultado.push(id);
  }
  return resultado;
}

/**
 * Pone fin a la misión:
 * - mision.estado = 'ganada'|'perdida'|'abandonada'
 * - estado.fin = { resultado, motivo, heroes_vivos, heroes_muertos, cerrada: false }
 * - turno.fase = 'fin', turno.actor = null, pendiente = null
 * - eventos mision_terminada y fase_cambiada { fase: 'fin', ronda }
 */
export function terminarMision(ctx, resultado, motivo) {
  const mapaEstadoMision = {
    victoria: 'ganada',
    derrota: 'perdida',
    abandono: 'abandonada',
  };
  ctx.estado.mision.estado = mapaEstadoMision[resultado] ?? resultado;

  for (const figura of ctx.estado.figuras ?? []) {
    devolverEquipo(ctx, figura);
    if (figura?.botin) delete figura.botin; // nadie se lleva la carga a casa
  }

  const heroes = (ctx.estado.figuras ?? []).filter((f) => f && f.bando === 'heroe');
  const vivos = heroes.filter((f) => f.vivo !== false);
  const muertos = heroes.filter((f) => f.vivo === false);

  const heroes_vivos = ordenarIds(ctx.estado, vivos);
  const heroes_muertos = ordenarIds(ctx.estado, muertos);
  const salidos = vivos.filter((f) => f.fuera === 'salio');
  const heroes_salidos = ordenarIds(ctx.estado, salidos);
  const cobran = resultado === 'victoria'
    ? ordenarIds(ctx.estado, vivos.filter((f) => (f.fuera === 'salio' ? f.cobra === true : f.fuera !== 'espera')))
    : [];
  const cobranSet = new Set(cobran);
  const sin_recompensa = ordenarIds(ctx.estado, vivos.filter((f) => !cobranSet.has(f.id)));
  const { supervivientes, hallazgos } = calcularHallazgos(ctx.estado);
  ctx.estado.fin = {
    resultado,
    motivo,
    heroes_vivos,
    heroes_muertos,
    heroes_salidos,
    cobran,
    sin_recompensa,
    supervivientes,
    hallazgos,
    cerrada: false,
  };

  const ronda = ctx.estado.turno?.ronda ?? 1;
  ctx.estado.turno.fase = 'fin';
  ctx.estado.turno.actor = null;
  ctx.estado.pendiente = null;

  const eventoFin = {
    tipo: 'mision_terminada',
    resultado,
    motivo,
    heroes_vivos,
    heroes_muertos,
    heroes_salidos,
    cobran,
    sin_recompensa,
  };
  ctx.emitir(eventoFin);

  ctx.emitir({
    tipo: 'fase_cambiada',
    fase: 'fin',
    ronda,
  });
}

const STOPWORDS = new Set(['de', 'del', 'el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas']);

function normalizarTexto(texto) {
  return typeof texto === 'string'
    ? texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/_/g, ' ').replace(/\s+/g, ' ').trim()
    : '';
}

function palabrasSignificativas(norm) {
  return norm.split(' ').map((p) => p.trim()).filter((p) => p.length > 0 && !STOPWORDS.has(p));
}

function coincide(a, b) {
  if (!a || !b) return false;
  if (a.includes(b) || b.includes(a)) return true;
  const sinEspaciosA = a.replace(/\s+/g, '');
  const sinEspaciosB = b.replace(/\s+/g, '');
  if (sinEspaciosA.includes(sinEspaciosB) || sinEspaciosB.includes(sinEspaciosA)) return true;

  const palA = palabrasSignificativas(a);
  const palB = palabrasSignificativas(b);
  if (palA.length > 0 && palB.length > 0) {
    const textoA = palA.join(' ');
    const textoB = palB.join(' ');
    if (textoA.includes(textoB) || textoB.includes(textoA)) return true;
    const setA = new Set(palA);
    const setB = new Set(palB);
    const aEnB = palA.every((p) => setB.has(p));
    const bEnA = palB.every((p) => setA.has(p));
    if (aEnB || bEnA) return true;
  }
  return false;
}

export const OBJETIVOS_QUE_FALLAN_SI_MUERE_EL_ALIADO = ['escoltar', 'rescatar']; // pendiente de confirmar
// A3h2 (pendiente de confirmar): dónde debe estar el aliado para cumplir cada objetivo. 'donde' = la casilla de llegada del propio objetivo
// (escolta: «hasta el punto de llegada»); 'escalera' = la escalera (rescate: «encontrar a X y llevarlo hasta la escalera»; ahí
// `objetivo.donde` es dónde está preso, NO la meta).
export const DESTINO_DEL_ALIADO_POR_OBJETIVO = { escoltar: 'donde', rescatar: 'escalera' };
export const OBJETIVOS_QUE_CUMPLE_EL_ALIADO = Object.keys(DESTINO_DEL_ALIADO_POR_OBJETIVO);

/** M13 (24/12/2026): ¿un héroe vivo, dentro o ya fuera, tiene el objeto que hay que sacar? Sin `llevar`, siempre sí. */
export function objetoASalvo(estado, objetivo) {
  if (!objetivo?.llevar) return true;
  return (estado?.figuras ?? []).some((f) => f?.bando === 'heroe' && f.vivo !== false
    && (f.equipo ?? []).some((item) => (typeof item === 'string' ? item : item?.ref ?? item?.id) === objetivo.llevar));
}

/** Si el portador cae, el objetivo deja de estar cumplido hasta que otro héroe recoja el objeto. */
function perderObjetoDelObjetivo(ctx, objetivo) {
  if (objetivo.cumplido !== true || objetoASalvo(ctx.estado, objetivo)) return;
  objetivo.cumplido = false;
  const nombre = ctx.catalogo?.(objetivo.llevar)?.nombre ?? 'El objeto de la misión';
  ctx.emitir({
    tipo: 'texto_zona', clase: 'notas', publico: true, nota: 'objeto_perdido',
    texto: `${nombre} ha quedado junto a quien lo llevaba. Recogedlo: sin él no se gana la misión.`,
  });
}

function evaluarObjetivo(ctx, objetivo, rol, id, cumplidoAntes) {
  if (!objetivo) return;
  if (cumplidoAntes === undefined) cumplidoAntes = objetivo.cumplido === true;
  const anterior = objetivo.progreso;
  const progreso = progresoDeObjetivo(ctx.estado, objetivo);
  if (progreso === null) return;
  objetivo.progreso = progreso;
  if (anterior && anterior.hecho !== progreso.hecho) {
    const evento = { tipo: 'objetivo_avanzado', rol, objetivo: objetivo.tipo, ...progreso };
    if (id !== undefined) evento.id = id;
    ctx.emitir(evento);
  }
  if (progreso.hecho === progreso.total && !cumplidoAntes) {
    objetivo.cumplido = true;
    const evento = { tipo: 'objetivo_cumplido', objetivo: objetivo.tipo, rol };
    if (id !== undefined) evento.id = id;
    ctx.emitir(evento);
  }
}

/**
 * Comprueba si la misión ha alcanzado una condición de fin:
 * (1) Derrota: no queda ningún héroe vivo -> motivo 'heroes_muertos'.
 * (2) Victoria: objetivo cumplido, escalera presente y todos los vivos en ella -> motivo 'objetivo_cumplido'.
 *     (antes emite heroe_a_salvo por cada héroe vivo en orden).
 */
export function comprobarFin(ctx) {
  if (ctx.estado.fin != null || ctx.estado.mision?.estado !== 'en_curso') {
    return;
  }

  // La muerte puede venir de trampas, hechizos o correcciones, no solo del combate. Antes de que una activación posterior
  // pueda reclamar el cadáver, se devuelve aquí lo requisado y se incorpora a la lista ya calculada por muerte.js.
  for (const figura of ctx.estado.figuras ?? []) {
    if (figura?.bando !== 'heroe' || figura.vivo !== false || !figura.requisado) continue;
    devolverEquipo(ctx, figura);
    const posesiones = new Set(figura.posesiones ?? []);
    for (const item of figura.equipo ?? []) {
      const ref = typeof item === 'string' ? item : (item?.ref ?? item?.id);
      if (ref) posesiones.add(ref);
    }
    figura.posesiones = [...posesiones];
  }

  // Comprobar derrota por muerte de aliado de escolta/rescate (decisión 58)
  const tipoObj = ctx.estado.mision?.objetivo?.tipo;
  if (OBJETIVOS_QUE_FALLAN_SI_MUERE_EL_ALIADO.includes(tipoObj)) {
    const aliadoMuerto = (ctx.estado.figuras ?? []).some(
      (f) => esAliadoDeMision(f) && f.vivo === false
    );
    if (aliadoMuerto) {
      terminarMision(ctx, 'derrota', 'aliado_muerto');
      return;
    }
  }

  // Campo misión 4: los portadores que llegan a la escalera (o salen por ella) entregan su pieza.
  entregarCargas(ctx);

  const mision = ctx.estado.mision;
  const cumplimientoAnterior = new Map(
    [mision?.objetivo, ...(mision?.secundarios ?? [])].filter(Boolean).map((objetivo) => [objetivo, objetivo.cumplido === true])
  );
  // Comprobar si la acción cumplió el objetivo por artefacto u objeto (FIN-C07, hueco A3c-4)
  for (const objetivo of [mision?.objetivo, ...(mision?.secundarios ?? [])].filter(Boolean)) {
    // Un objetivo de transporte (arcones) se cumple al sacarlos, no al «encontrar» un objeto con nombre parecido.
    // Con «alternativa» (M10) tampoco: el oro de un tesoro cualquiera no es «la mina de oro» de la descripción.
    if (objetivo.cumplido !== true && !objetivo.transporte && !objetivo.alternativa && esObjetivoDeHallazgo(objetivo)) {
      const descNorm = normalizarTexto(objetivo.descripcion);
      for (const ev of ctx.eventos ?? []) {
        if (ev?.tipo === 'tesoro_encontrado' || ev?.tipo === 'objeto_recogido') {
          const objetoId = ev.objeto;
          if (objetoId) {
            const catalogo = ctx.estado.datos?.catalogo ?? {};
            let nombre = '';
            for (const [colName, col] of Object.entries(catalogo)) {
              if (colName === 'efectos_motor') continue;
              if (col && typeof col === 'object' && col[objetoId]?.nombre) {
                nombre = col[objetoId].nombre;
                break;
              }
            }
            if (!nombre && ctx.catalogo) {
              const entrada = ctx.catalogo(objetoId);
              if (entrada?.nombre) nombre = entrada.nombre;
            }
            if (!nombre && catalogo.efectos_motor?.[objetoId]?.nombre && catalogo.efectos_motor[objetoId].nombre !== objetoId) {
              nombre = catalogo.efectos_motor[objetoId].nombre;
            }

            const idNorm = normalizarTexto(objetoId);
            const nomNorm = normalizarTexto(nombre);

            if (coincide(idNorm, descNorm) || coincide(nomNorm, descNorm)) {
              objetivo.cumplido = true;
              break;
            }
          }
        }
      }
    }
  }

  if (mision?.objetivo) perderObjetoDelObjetivo(ctx, mision.objetivo);

  evaluarObjetivo(ctx, mision.objetivo, 'principal', undefined, cumplimientoAnterior.get(mision.objetivo));
  for (const secundario of mision.secundarios ?? []) {
    evaluarObjetivo(ctx, secundario, 'secundario', secundario.id, cumplimientoAnterior.get(secundario));
  }

  const heroes = (ctx.estado.figuras ?? []).filter((f) => f && f.bando === 'heroe');
  if (heroes.length === 0) return;

  const vivos = heroes.filter((f) => f.vivo !== false);

  // (1) Derrota: ningún héroe vivo
  if (vivos.length === 0) {
    terminarMision(ctx, 'derrota', 'heroes_muertos');
    return;
  }

  // M10 (19/12/2026): también se gana volviendo todos a la escalera si uno lleva el oro de la mina.
  cumplirAlternativa(ctx);

  const enJuego = vivos.filter(heroeEnJuego);
  if (vivos.some((h) => h.fuera === 'salio') && enJuego.length === 0) {
    const cumplido = ctx.estado.mision?.objetivo?.cumplido === true;
    terminarMision(ctx, cumplido ? 'victoria' : 'abandono', cumplido ? 'objetivo_cumplido' : 'todos_salieron');
    return;
  }

  // (2) Victoria: objetivo cumplido, escalera presente y todos los héroes vivos en la escalera
  const objetivoCumplido = ctx.estado.mision?.objetivo?.cumplido === true;
  const escalera = ctx.estado.tablero?.escalera || ctx.estado.tablero?.salida;

  // C1 (Luna M10, 09/12/2026): una misión sin escalera ni salida (el combate final) que lo declara con `plan.fin_al_cumplir`
  // se gana en cuanto se cumple el objetivo. Sin esa marca, sin escalera no hay victoria (fin.test.mjs).
  if (objetivoCumplido && !escalera && ctx.estado.mision?.fin_al_cumplir === true && enJuego.length > 0) {
    terminarMision(ctx, 'victoria', 'objetivo_cumplido');
    return;
  }

  if (objetivoCumplido && escalera) {
    const todosEnEscalera = enJuego.every((h) => h.fuera === 'espera' || enDestinoDeSalida(ctx.estado, h));

    if (todosEnEscalera) {
      const dentro = enJuego.filter((h) => h.pos != null);
      const idsVivosOrdenados = ordenarIds(ctx.estado, dentro);
      const porId = new Map(dentro.map((h) => [h.id, h]));
      for (const id of idsVivosOrdenados) {
        const h = porId.get(id);
        if (h) {
          ctx.emitir({
            tipo: 'heroe_a_salvo',
            heroe: h.id,
            en: h.pos,
          });
        }
      }

      terminarMision(ctx, 'victoria', 'objetivo_cumplido');
    }
  }
}
