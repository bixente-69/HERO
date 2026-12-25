import { clonar, elementoPorRef, figuraPorId } from './estado.js';
import { debePedirTirada } from './tiradas.js';
import { tratarDanoRecibido } from './muerte.js';
import { danoAnulado, frenaHechizo } from './inmunidad.js';
import { repartirVinculo } from './vinculo.js';
import { casillasDePieza, parseCasilla, vecina } from './coordenadas.js';
import { infoGeometria, puedePasar } from '../geometria/geometria.js';
import { aplicar as colocarMonstruo } from '../acciones/colocar_monstruo.js';
import { debeGuardarse } from './guardados.js';
import { tirarParaRomper } from './rotura_estados.js';
import { quitarEstado } from './estados.js';
import { dadosEfectivos, iniciarAtaque } from './combate.js';
import { abrirPuertaADistancia } from '../acciones/abrir_puerta.js';
import { zonaDeBusqueda } from './zona.js';
import { casillasLibresCercanas } from './casillas_libres.js';
import { estaRevelada } from '../geometria/niebla.js';
import { casillasFosoParaMonstruos, trampaALaVista } from '../geometria/movimiento.js';
import { casillasPasoBrumoso, maldicionDe } from './objetos_nuevos.js';
import { mirarDesde } from '../acciones/mirar.js';

const TIPOS_A3D_AJENOS = [
  'ataque_en_linea',
  'ataque_adicional',
  'atravesar_enemigo',
];
const DIRECCIONES_ORTOGONALES = ['N', 'E', 'S', 'W'];

function objeto(valor) {
  return valor != null && typeof valor === 'object' && !Array.isArray(valor);
}

function entradaDeCatalogo(catalogo, id) {
  if (!objeto(catalogo) || id == null) return null;
  for (const nombre of Object.keys(catalogo).sort()) {
    if (nombre === 'efectos_motor') continue;
    const entrada = catalogo[nombre]?.[id];
    if (entrada != null) return entrada;
  }
  return null;
}

function textoManual(entrada) {
  return entrada?.efecto ?? entrada?.texto_carta;
}

function metodoAtravesar(permite) {
  if (permite?.paredes === true) return 'roca';
  if (permite?.monstruos === true) return 'niebla';
  return undefined;
}

function derivarInvocacion(invoca, entrada) {
  if (Array.isArray(invoca)) {
    const refs = invoca.map((item) => (
      typeof item === 'string' ? item : item?.ref ?? item?.id
    )).filter((ref) => typeof ref === 'string' && ref.length > 0);
    if (refs.length === 0) return null;
    return {
      tipo: 'invocar',
      refs,
      cantidad: Number.isInteger(entrada?.cantidad_invocada)
        ? entrada.cantidad_invocada
        : refs.length,
    };
  }
  if (typeof invoca === 'string' && invoca.length > 0) {
    return { tipo: 'invocar', refs: [invoca], cantidad: 1 };
  }
  if (objeto(invoca)) {
    const refs = Array.isArray(invoca.refs)
      ? invoca.refs.filter((ref) => typeof ref === 'string' && ref.length > 0)
      : [invoca.ref ?? invoca.id].filter((ref) => typeof ref === 'string' && ref.length > 0);
    if (refs.length === 0) return null;
    return {
      tipo: 'invocar',
      refs,
      cantidad: Number.isInteger(invoca.cantidad) ? invoca.cantidad : refs.length,
    };
  }
  return null;
}

function derivarEfectos(entrada) {
  const efectos = [];
  if (typeof entrada?.dano_pc === 'number') {
    efectos.push({ tipo: 'dano', cantidad: entrada.dano_pc });
  }
  if (typeof entrada?.cura_pc === 'number') {
    efectos.push({ tipo: 'curar', recurso: 'pc', cantidad: entrada.cura_pc });
  }
  const permite = entrada?.permite_atravesar;
  if (
    objeto(permite)
    && entrada?.duracion != null
    && (permite.paredes === true || permite.monstruos === true || permite.mobiliario === true)
  ) {
    const modificador = {
      atravesar: {
        paredes: permite.paredes === true,
        monstruos: permite.monstruos === true,
        mobiliario: permite.mobiliario === true,
      },
    };
    const metodo = metodoAtravesar(permite);
    if (metodo) modificador.metodo = metodo;
    efectos.push({
      tipo: 'estado',
      duracion: clonar(entrada.duracion),
      modificadores: [modificador],
    });
  }
  const invocacion = derivarInvocacion(entrada?.invoca, entrada);
  if (invocacion) efectos.push(invocacion);
  return efectos;
}

function objetivosDerivados(entrada) {
  if (entrada?.objetivos !== undefined) return clonar(entrada.objetivos);
  if (entrada?.objetivo == null && entrada?.alcance == null) return undefined;
  const objetivos = {};
  if (entrada.objetivo != null) objetivos.tipo = entrada.objetivo;
  if (entrada.alcance != null) objetivos.alcance = entrada.alcance;
  return objetivos;
}

function resultadoMotor(entrada, motor, origen, fiabilidadPorDefecto) {
  const efectos = Array.isArray(motor?.efectos) ? clonar(motor.efectos) : [];
  const resultado = {
    entrada,
    origen,
    efectos,
    coste_pm: motor?.coste_pm ?? entrada?.coste_pm,
    gasta_accion: motor?.gasta_accion ?? entrada?.gasta_accion,
    fiabilidad: motor?.fiabilidad ?? entrada?.fiabilidad ?? fiabilidadPorDefecto,
    objetivos: motor?.objetivos !== undefined
      ? clonar(motor.objetivos)
      : objetivosDerivados(entrada),
  };
  return resultado;
}

/**
 * Resuelve una entrada de efecto sin modificar el catálogo.
 * Prioridad: efecto_motor embebido, solapamiento efectos_motor y campos estructurados.
 * Devuelve null si el id no existe en ningún catálogo.
 */
export function resolverEntrada(catalogo, id) {
  if (!objeto(catalogo) || typeof id !== 'string' || id.length === 0) return null;
  const entradaCatalogo = entradaDeCatalogo(catalogo, id);
  const solapamiento = catalogo.efectos_motor?.[id] ?? null;

  if (objeto(entradaCatalogo?.efecto_motor)) {
    return resultadoMotor(
      entradaCatalogo,
      entradaCatalogo.efecto_motor,
      'efecto_motor',
      'estructurado'
    );
  }
  if (objeto(solapamiento)) {
    return resultadoMotor(
      entradaCatalogo ?? solapamiento,
      solapamiento,
      'solapamiento',
      'estructurado'
    );
  }
  if (!entradaCatalogo) return null;

  const derivados = derivarEfectos(entradaCatalogo);
  if (derivados.length > 0) {
    return {
      entrada: entradaCatalogo,
      origen: 'catalogo',
      efectos: derivados,
      coste_pm: entradaCatalogo.coste_pm,
      gasta_accion: entradaCatalogo.gasta_accion,
      fiabilidad: 'estructurado',
      objetivos: objetivosDerivados(entradaCatalogo),
    };
  }
  return {
    entrada: entradaCatalogo,
    origen: 'catalogo',
    efectos: [{ tipo: 'manual', texto: textoManual(entradaCatalogo) }],
    coste_pm: entradaCatalogo.coste_pm,
    gasta_accion: entradaCatalogo.gasta_accion,
    fiabilidad: 'manual',
    objetivos: objetivosDerivados(entradaCatalogo),
  };
}

function catalogoDe(ctx) {
  return ctx.estado?.datos?.catalogo ?? {};
}

function figuraValida(ctx, id) {
  const figura = figuraPorId(ctx.estado, id);
  if (!figura || figura.vivo === false) ctx.rechazar('objetivo_invalido');
  return figura;
}

function idsObjetivosValidos(ctx, objetivos) {
  if (!Array.isArray(objetivos)) ctx.rechazar('objetivo_invalido');
  return objetivos.map((objetivo) => {
    const id = typeof objetivo === 'string' ? objetivo : objetivo?.id;
    if (typeof id !== 'string') ctx.rechazar('objetivo_invalido');
    figuraValida(ctx, id);
    return id;
  });
}

function origenDano(contexto) {
  return contexto?.origen === 'habilidad' ? 'habilidad' : 'hechizo';
}

function origenCuracion(contexto) {
  if (contexto?.origen === 'pocion') return 'pocion';
  if (contexto?.origen === 'habilidad') return 'habilidad';
  if (contexto?.origen === 'descanso') return 'descanso';
  return 'hechizo';
}

function numeroDadosResistencia(resistencia, objetivo) {
  const valor = resistencia?.dados;
  if (valor === 'pm_objetivo') return Math.max(0, objetivo.pm ?? 0);
  return Number.isInteger(valor) && valor > 0 ? valor : 0;
}

function tirarOPedirEfecto(ctx, { actor, dados, contexto }) {
  if (debePedirTirada(ctx, actor, dados)) {
    ctx.pedirTirada({ actor, para: 'trampa_dados', dados, contexto });
    return null;
  }
  const resultado = ctx.tirar({ actor, para: 'trampa_dados', dados });
  return { dados: resultado.dados };
}

function exitosResistencia(dados, resistencia) {
  const exitos = Array.isArray(resistencia?.exitos) ? resistencia.exitos : [5, 6];
  return (dados ?? []).filter(
    (dado) => dado?.dado === 'movimiento' && exitos.includes(Number(dado.resultado))
  ).length;
}

function danoTrasResistencia(cantidad, resistencia, exitos) {
  const base = Math.max(0, Number(cantidad) || 0);
  if (!resistencia || exitos <= 0) return base;
  if (resistencia.resultado === 'reduce_1_por_exito') return Math.max(0, base - exitos);
  if (resistencia.resultado === 'evita' || resistencia.resultado === 'rompe_efecto') return 0;
  return base;
}

// Los dos hechizos que nombra la carta de la Poción de Calidez.
const HECHIZOS_DE_HIELO = ['hechizo_escalofrio', 'hechizo_tormenta_de_hielo'];

function infligirDano(ctx, objetivo, cantidad, datos) {
  // A1: inmunes (Balur y el fuego, el Señor de los Brujos) e invulnerables (brebaje púrpura) no pierden cuerpo.
  const esHechizo = typeof datos.origenId === 'string' && ctx.estado.datos?.catalogo?.hechizos?.[datos.origenId] != null;
  const anulado = Math.trunc(Number(cantidad) || 0) > 0
    ? danoAnulado(ctx.estado, objetivo, esHechizo ? { hechizo: datos.origenId } : {})
    : null;
  if (anulado) {
    ctx.emitir({ tipo: 'dano_anulado', figura: objetivo.id, cantidad: Math.trunc(cantidad), motivo: anulado, fuente: datos.origenId });
    return;
  }
  const pcAntes = Math.max(0, objetivo.pc ?? 0);
  const aplicado = Math.min(pcAntes, repartirVinculo(ctx, objetivo, Math.max(0, Math.trunc(cantidad))));
  objetivo.pc = pcAntes - aplicado;
  if (aplicado > 0) {
    datos.contexto.hizo_dano = true; // Robar vida solo cura si de verdad quitó un punto
    ctx.emitir({
      tipo: 'dano_infligido',
      figura: objetivo.id,
      cantidad: aplicado,
      origen: origenDano(datos.contexto),
      fuente: datos.origenId,
      pc_antes: pcAntes,
      pc_despues: objetivo.pc,
    });
  }
  tratarDanoRecibido(ctx, objetivo, {
    origen: origenDano(datos.contexto),
    atacante: datos.lanzador,
    hielo: aplicado > 0 ? HECHIZOS_DE_HIELO.includes(datos.origenId) : objetivo.dano_hielo === true,
  });
}

function datosContinuacion(datos) {
  return {
    origenId: datos.origenId,
    lanzador: datos.lanzador,
    objetivos: [...datos.objetivos],
    efectos: clonar(datos.efectos),
    parametros: clonar(datos.parametros),
    contexto: clonar(datos.contexto),
  };
}

function contextoResistencia(datos, efecto, ids, indice, siguienteEfecto) {
  return {
    tipo: 'resistencia',
    continuar: {
      datos: datosContinuacion(datos),
      efecto: clonar(efecto),
      objetivos: [...ids],
      indice,
      siguienteEfecto,
    },
  };
}

function debeTirarLaApp(datos, objetivo, lanzador) {
  return objetivo.bando === 'monstruo' || lanzador?.bando === 'monstruo';
}

function procesarDanoObjetivos(ctx, datos, efecto, ids, indice, siguienteEfecto) {
  const lanzador = figuraValida(ctx, datos.lanzador);
  for (let i = indice; i < ids.length; i++) {
    const objetivo = figuraValida(ctx, ids[i]);
    const resistencia = efecto.resistencia;
    const numeroDados = numeroDadosResistencia(resistencia, objetivo);
    let exitos = 0;
    if (numeroDados > 0) {
      let tirada;
      if (debeTirarLaApp(datos, objetivo, lanzador)) {
        const resultado = ctx.tirar({
          actor: objetivo.id,
          para: 'trampa_dados',
          dados: { movimiento: numeroDados },
        });
        tirada = { dados: resultado.dados };
      } else {
        tirada = tirarOPedirEfecto(ctx, {
          actor: objetivo.id,
          dados: { movimiento: numeroDados },
          contexto: contextoResistencia(datos, efecto, ids, i, siguienteEfecto),
        });
      }
      if (tirada == null) return;
      exitos = exitosResistencia(tirada.dados, resistencia);
    }
    infligirDano(
      ctx,
      objetivo,
      danoTrasResistencia(efecto.cantidad, resistencia, exitos),
      datos
    );
    if (ctx.estado.pendiente != null) return;
  }
  ejecutarDesde(ctx, datos, siguienteEfecto);
}

function cantidadCuracion(cantidad, actual, maximo) {
  if (cantidad === 'hasta_max') return Math.max(0, maximo - actual);
  return Math.max(0, Number(cantidad) || 0);
}

function aplicarCuracion(ctx, datos, efecto, objetivo, cantidad) {
  const recurso = efecto.recurso === 'pm' ? 'pm' : 'pc';
  const maximo = Math.max(0, objetivo[`${recurso}_max`] ?? objetivo[recurso] ?? 0);
  const antes = Math.max(0, objetivo[recurso] ?? 0);
  const despues = Math.min(maximo, antes + Math.max(0, Math.trunc(cantidad)));
  objetivo[recurso] = despues;
  if (recurso === 'pc') {
    ctx.emitir({
      tipo: 'pc_recuperados',
      figura: objetivo.id,
      cantidad: despues - antes,
      pc_antes: antes,
      pc_despues: despues,
      origen: origenCuracion(datos.contexto),
    });
  } else {
    ctx.emitir({
      tipo: 'pm_cambiados',
      figura: objetivo.id,
      delta: despues - antes,
      pm_antes: antes,
      pm_despues: despues,
      motivo: origenCuracion(datos.contexto),
    });
  }
}

function contextoCuracion(datos, efecto, ids, indice, siguienteEfecto) {
  return {
    tipo: 'efecto_dados',
    continuar: {
      operacion: 'curar',
      datos: datosContinuacion(datos),
      efecto: clonar(efecto),
      objetivos: [...ids],
      indice,
      siguienteEfecto,
    },
  };
}

function procesarCuracion(ctx, datos, efecto, ids, indice, siguienteEfecto) {
  for (let i = indice; i < ids.length; i++) {
    const objetivo = figuraValida(ctx, ids[i]);
    const actual = efecto.recurso === 'pm' ? objetivo.pm ?? 0 : objetivo.pc ?? 0;
    const maximo = efecto.recurso === 'pm'
      ? objetivo.pm_max ?? actual
      : objetivo.pc_max ?? actual;
    let cantidad;
    if (objeto(efecto.cantidad) && Number.isInteger(efecto.cantidad.dados)) {
      const numeroDados = Math.max(0, efecto.cantidad.dados);
      const tirada = tirarOPedirEfecto(ctx, {
        actor: objetivo.id,
        dados: { movimiento: numeroDados },
        contexto: contextoCuracion(datos, efecto, ids, i, siguienteEfecto),
      });
      if (tirada == null) return;
      cantidad = tirada.dados.reduce(
        (suma, dado) => suma + (dado.dado === 'movimiento' ? Number(dado.resultado) : 0),
        0
      );
    } else {
      // Poción de Calidez: cura más si lo último que le ha hecho daño es el hielo (dano_hielo lo borra su siguiente acción).
      const pedida = objetivo.dano_hielo === true && efecto.cantidad_tras_hielo != null ? efecto.cantidad_tras_hielo : efecto.cantidad;
      cantidad = cantidadCuracion(pedida, actual, maximo);
    }
    aplicarCuracion(ctx, datos, efecto, objetivo, cantidad);
  }
  ejecutarDesde(ctx, datos, siguienteEfecto);
}

/** Quita de `ids` a quien frena este hechizo de Zargon con la Poción de Resistencia mágica, que se gasta. */
function sinResistentes(ctx, datos, ids) {
  if (figuraPorId(ctx.estado, datos.lanzador)?.bando !== 'monstruo' || !ctx.estado.datos?.catalogo?.hechizos?.[datos.origenId]) return ids;
  return ids.filter((id) => {
    const figura = figuraPorId(ctx.estado, id);
    const pocion = frenaHechizo(ctx.estado, figura);
    if (!pocion) return true;
    ctx.emitir({ tipo: 'dano_anulado', figura: id, cantidad: 0, motivo: 'inmune', fuente: datos.origenId });
    quitarEstado(ctx, figura, pocion);
    return false;
  });
}

/** Los héroes de la zona (Nube de Terror), sin quien acaba de frenar el hechizo con la Poción de Resistencia mágica. */
function heroesAlcanzados(ctx, datos) {
  return heroesDeLaZona(ctx, datos.lanzador).filter((id) => !datos.frenado?.includes(id));
}

function duracionComoTexto(duracion) {
  if (typeof duracion === 'string') return duracion;
  if (Number.isInteger(duracion?.turnos)) return `turnos:${duracion.turnos}`;
  return 'permanente';
}

/**
 * Devuelve los ids de héroes y aliados vivos, con posición, no ocultos,
 * cuya casilla está en zonaDeBusqueda(ctx.estado, lanzador).casillas,
 * en el orden en que aparecen en ctx.estado.figuras.
 */
export function heroesDeLaZona(ctx, lanzadorId) {
  const lanzador = figuraPorId(ctx.estado, lanzadorId);
  if (!lanzador) return [];
  const zona = zonaDeBusqueda(ctx.estado, lanzador);
  const casillasZona = new Set(zona?.casillas ?? []);
  const ids = [];
  for (const figura of ctx.estado.figuras ?? []) {
    if (
      figura
      && (figura.bando === 'heroe' || figura.bando === 'aliado')
      && figura.vivo !== false
      && figura.pos != null
      && figura.oculto !== true
      && casillasZona.has(figura.pos)
    ) {
      ids.push(figura.id);
    }
  }
  return ids;
}

function aplicarEstado(ctx, datos, efecto) {
  const ids = efecto.sobre === 'lanzador'
    ? [datos.lanzador]
    : efecto.sobre === 'heroes_de_la_zona'
      ? heroesAlcanzados(ctx, datos)
      : datos.objetivos;
  for (const id of ids) {
    const figura = figuraValida(ctx, id);
    if (!Array.isArray(figura.estados)) figura.estados = [];
    const nuevo = { ref: datos.origenId };
    if (datos.contexto?.origenId != null) nuevo.origen = datos.contexto.origenId;
    else nuevo.origen = datos.origenId;
    if (Number.isInteger(efecto.duracion?.turnos)) nuevo.restante = efecto.duracion.turnos;
    if (efecto.recuerda_lanzador === true) nuevo.lanzador = datos.lanzador; // Vínculo protector: con quién se reparte el daño
    if (debeGuardarse(ctx.estado, figura, efecto.duracion)) nuevo.guardado = true;
    const indice = figura.estados.findIndex((estado) => estado?.ref === datos.origenId);
    if (indice >= 0) figura.estados[indice] = nuevo;
    else figura.estados.push(nuevo);
    if (efecto.una_vez_por_figura === true) figura.ya_recibio = [...new Set([...(figura.ya_recibio ?? []), datos.origenId])];
    ctx.emitir({
      tipo: 'efecto_aplicado',
      sobre: figura.id,
      efecto: datos.origenId,
      origen: datos.origenId,
      duracion: duracionComoTexto(efecto.duracion),
      valores: { modificadores: clonar(efecto.modificadores ?? []) },
    });
    // Dominación lanzada en el turno de Zargon: el héroe empieza a actuar para él en el turno siguiente.
    if ((efecto.modificadores ?? []).some((m) => m?.dominado === true)) yaNoActuaEsteTurno(ctx, figura.id);
    // Poción de Resistencia mágica: si ya sufre hechizos de Zargon, los anula y se gasta; si no, espera al próximo.
    if ((efecto.modificadores ?? []).some((m) => m?.frena_hechizo === true)) {
      const sufridos = figura.estados.map((e) => e?.ref).filter((ref) => ctx.estado.datos?.catalogo?.hechizos?.[ref]?.tipo === 'terror');
      for (const ref of sufridos) quitarEstado(ctx, figura, ref);
      if (sufridos.length > 0) quitarEstado(ctx, figura, datos.origenId);
    }
  }
}

function yaNoActuaEsteTurno(ctx, id) {
  const turno = ctx.estado.turno;
  if (turno?.fase !== 'zargon') return;
  if (!Array.isArray(turno.monstruos_activados)) turno.monstruos_activados = [];
  if (!turno.monstruos_activados.includes(id)) turno.monstruos_activados.push(id);
}

function ocupa(pieza, casilla) {
  return pieza?.pos != null && casillasDePieza(pieza).includes(casilla);
}

function figurasEn(ctx, casilla, lanzadorId) {
  return (ctx.estado.figuras ?? []).filter((figura) => (
    figura?.id !== lanzadorId
    && figura.vivo !== false
    && figura.pos != null
    && casillasDePieza(figura).includes(casilla)
  ));
}

function direccionAutomatica(ctx, lanzador) {
  if (lanzador.bando !== 'monstruo') return null;
  const origen = parseCasilla(lanzador.pos);
  if (!origen) return null;
  let mejor = null;
  for (let i = 0; i < (ctx.estado.figuras ?? []).length; i++) {
    const figura = ctx.estado.figuras[i];
    if (!figura || (figura.bando !== 'heroe' && figura.bando !== 'aliado') || figura.vivo === false || !figura.pos) continue;
    const destino = parseCasilla(figura.pos);
    if (!destino || (destino.c !== origen.c && destino.r !== origen.r)) continue;
    const distancia = Math.abs(destino.c - origen.c) + Math.abs(destino.r - origen.r);
    let direccion;
    if (destino.c > origen.c) direccion = 'E';
    else if (destino.c < origen.c) direccion = 'W';
    else if (destino.r > origen.r) direccion = 'S';
    else direccion = 'N';
    if (!mejor || distancia < mejor.distancia) mejor = { direccion, distancia, indice: i };
  }
  return mejor?.direccion ?? null;
}

function trazarProyectil(ctx, datos, efecto) {
  const lanzador = figuraValida(ctx, datos.lanzador);
  if (!lanzador.pos) ctx.rechazar('objetivo_invalido');
  const direccion = datos.parametros?.direccion ?? direccionAutomatica(ctx, lanzador);
  if (!DIRECCIONES_ORTOGONALES.includes(direccion)) ctx.rechazar('objetivo_invalido');

  const info = infoGeometria(ctx.estado.datos.geometria);
  const alcance = efecto.alcance == null ? Infinity : Math.max(0, Number(efecto.alcance) || 0);
  const casillas = [];
  const afectados = [];
  let actual = lanzador.pos;
  let detenidoEn;
  let motivoParada = 'ninguno';

  for (let pasos = 0; pasos < alcance; pasos++) {
    const siguiente = vecina(actual, direccion);
    if (!siguiente || !info.dentroDelTablero(siguiente)) {
      detenidoEn = actual;
      motivoParada = 'pared';
      break;
    }

    const paso = puedePasar(ctx.estado, actual, siguiente, { figuras: false });
    if (paso.motivo === 'pared' || paso.motivo === 'puerta_cerrada') {
      casillas.push(siguiente);
      detenidoEn = siguiente;
      motivoParada = paso.motivo;
      break;
    }

    const bloqueada = (ctx.estado.tablero?.casillas_bloqueadas ?? []).some(
      (pieza) => ocupa(pieza, siguiente)
    );
    if (bloqueada) {
      casillas.push(siguiente);
      detenidoEn = siguiente;
      motivoParada = 'casilla_bloqueada';
      break;
    }
    const muebleAlto = (ctx.estado.tablero?.muebles ?? []).some(
      (mueble) => ocupa(mueble, siguiente) && (mueble.altura ?? 'alto') !== 'bajo'
    );
    if (muebleAlto) {
      casillas.push(siguiente);
      detenidoEn = siguiente;
      motivoParada = 'mueble_alto';
      break;
    }

    casillas.push(siguiente);
    const alcanzadas = figurasEn(ctx, siguiente, lanzador.id);
    for (const figura of alcanzadas) {
      if (!afectados.includes(figura.id)) afectados.push(figura.id);
    }
    if (alcanzadas.length > 0 && efecto.afecta === 'primero') {
      detenidoEn = siguiente;
      motivoParada = 'figura';
      break;
    }
    actual = siguiente;
  }

  if (motivoParada === 'ninguno' && Number.isFinite(alcance)) {
    detenidoEn = casillas.at(-1) ?? lanzador.pos;
    motivoParada = 'alcance';
  }
  const evento = {
    tipo: 'proyectil_trazado',
    actor: lanzador.id,
    desde: lanzador.pos,
    direccion,
    casillas,
    motivo_parada: motivoParada,
    afectados,
  };
  if (detenidoEn != null) evento.detenido_en = detenidoEn;
  ctx.emitir(evento);
  return afectados;
}

function posicionesInvocacion(datos, efecto) {
  const valor = datos.parametros?.posiciones
    ?? efecto.posiciones
    ?? datos.parametros?.pos
    ?? efecto.pos;
  return Array.isArray(valor) ? [...valor] : (valor == null ? [] : [valor]);
}

/** Casillas para lo invocado, de la más cercana al lanzador a la más lejana; antes las descubiertas, sin trampa armada ni foso abierto. */
function casillasParaInvocar(ctx, lanzador) {
  const { estado } = ctx;
  if (!lanzador?.pos || !estado.datos?.geometria) return [];
  const armadas = new Set((estado.tablero?.trampas ?? []).filter((t) => t?.desactivada !== true && t?.activada !== true).map((t) => t.pos));
  const fosos = casillasFosoParaMonstruos(estado);
  const buena = (c) => estaRevelada(estado, c) && !armadas.has(c) && !fosos.has(c);
  const libres = casillasLibresCercanas(estado, lanzador.pos);
  return [...libres.filter(buena), ...libres.filter((c) => !buena(c))];
}

/** Invocar Muertos Vivientes: `tabla` = [{ de, a, refs }]; se tira 1 dado rojo y aparecen junto al lanzador. */
function invocarPorTabla(ctx, datos, efecto) {
  const posibles = efecto.tabla.flatMap((tramo) => tramo.refs ?? []);
  if (posibles.length === 0 || posibles.some((ref) => !ctx.catalogo(ref)?.stats)) {
    emitirManual(ctx, datos, { tipo: 'manual', texto: efecto.texto });
    return;
  }
  const tirada = ctx.tirar({ actor: datos.lanzador, para: 'otra', dados: { movimiento: 1 } });
  const total = Number(tirada?.dados?.[0]?.resultado);
  const refs = efecto.tabla.find((tramo) => total >= tramo.de && total <= tramo.a)?.refs ?? [];
  const casillas = casillasParaInvocar(ctx, figuraPorId(ctx.estado, datos.lanzador));
  refs.slice(0, casillas.length).forEach((ref, i) => {
    colocarMonstruo(ctx, { tipo: 'colocar_monstruo', actor: 'sistema', ref, pos: casillas[i], motivo: 'refuerzo' });
    const nuevo = (ctx.estado.figuras ?? []).find((f) => f?.pos === casillas[i] && f.ref === ref && f.vivo !== false);
    if (!nuevo) return;
    nuevo.oculto = false; // puede ser la figura de un caído que nunca se llegó a ver
    yaNoActuaEsteTurno(ctx, nuevo.id);
  });
}

function aplicarInvocacion(ctx, datos, efecto) {
  if (Array.isArray(efecto.tabla)) {
    invocarPorTabla(ctx, datos, efecto);
    return;
  }
  const refs = Array.isArray(efecto.refs) ? efecto.refs : [];
  const cantidad = Number.isInteger(efecto.cantidad) ? Math.max(0, efecto.cantidad) : refs.length;
  const posiciones = posicionesInvocacion(datos, efecto);
  if (refs.length === 0 || posiciones.length < cantidad) {
    emitirManual(ctx, datos, { tipo: 'manual', texto: efecto.texto });
    return;
  }
  for (let i = 0; i < cantidad; i++) {
    const ref = refs[i % refs.length];
    if (!resolverEntrada(catalogoDe(ctx), ref)) ctx.rechazar('objetivo_invalido');
    colocarMonstruo(ctx, {
      tipo: 'colocar_monstruo',
      actor: 'sistema',
      ref,
      pos: posiciones[i],
      motivo: 'refuerzo',
    });
  }
}

function aplicarGenio(ctx, datos, efecto) {
  const parametros = datos.parametros ?? {};
  let modo = parametros.modo;
  if (!modo && datos.objetivos?.length > 0) {
    modo = 'ataque';
  }

  if (modo === 'puerta') {
    const puerta = elementoPorRef(ctx.estado.tablero?.puertas, parametros.puerta);
    if (!puerta) ctx.rechazar('no_encontrado');
    if (puerta.estado === 'abierta') ctx.rechazar('puerta_no_cerrada');
    if (puerta.estado === 'secreta') ctx.rechazar('objetivo_invalido');
    if (puerta.estado !== 'cerrada') ctx.rechazar('objetivo_invalido');
    abrirPuertaADistancia(ctx, datos.lanzador, puerta);
    return;
  }

  if (modo === 'ataque') {
    const lanzador = figuraPorId(ctx.estado, datos.lanzador);
    const objId = datos.objetivos?.[0];
    const objetivo = objId ? figuraPorId(ctx.estado, objId) : null;
    if (!objetivo || objetivo.vivo === false || objetivo.bando !== 'monstruo') {
      ctx.rechazar('objetivo_invalido');
    }
    const dadosDefensa = dadosEfectivos(ctx, objetivo, 'defensa') ?? 2;
    ctx.sinRomperAtaquePropio = true;
    try {
      iniciarAtaque(ctx, lanzador, objetivo, {
        arma: null,
        modalidad: 'distancia',
        origen: 'habilidad',
        dadosAtaque: efecto.dados_ataque ?? 5,
        dadosDefensa,
        tiradas: datos.parametros?.tiradas,
      });
    } finally {
      delete ctx.sinRomperAtaquePropio;
    }
    return;
  }

  ctx.rechazar('objetivo_invalido');
}

/** Paso brumoso (R19): aparece en `parametros.casilla`. Una trampa que no se veía salta como si la hubiera pisado. */
function aplicarPasoBrumoso(ctx, datos, efecto) {
  const figura = figuraValida(ctx, datos.lanzador);
  const destino = datos.parametros?.casilla;
  if (!casillasPasoBrumoso(ctx.estado, figura, efecto.alcance).includes(destino)) ctx.rechazar('objetivo_invalido');
  reubicar(ctx, figura, destino, false);
  ctx.entrarEnCasilla(figura, destino, { causa: 'entrada' });
}

function reubicar(ctx, figura, hasta, enFoso) {
  const desde = figura.pos;
  figura.pos = hasta;
  figura.en_foso = enFoso;
  ctx.emitir({ tipo: 'figura_reubicada', figura: figura.id, desde, hasta, motivo: 'hechizo' });
  if (figura.bando !== 'monstruo') mirarDesde(ctx, figura.id, hasta);
}

/** Intercambio (R19): el monstruo se libra con 5 o 6 en 1 dado rojo, que tira la app; un compañero no se resiste. */
function aplicarIntercambio(ctx, datos, efecto) {
  const lanzador = figuraValida(ctx, datos.lanzador);
  const otro = figuraValida(ctx, datos.objetivos[0]);
  if (otro.id === lanzador.id || !lanzador.pos || !otro.pos) ctx.rechazar('objetivo_invalido');
  // Desde un foso no: los monstruos no saben salir de él y el que cayera dentro ya no se movería.
  if (lanzador.en_foso === true || otro.en_foso === true) ctx.rechazar('objetivo_no_afectado');
  if (otro.bando === 'monstruo') {
    const tirada = ctx.tirar({ actor: otro.id, para: 'otra', dados: { movimiento: efecto.resistencia.dados } });
    if (exitosResistencia(tirada.dados, efecto.resistencia) > 0) return;
  }
  const mio = lanzador.pos;
  const suyo = otro.pos;
  lanzador.pos = null; // que ninguno se tape a sí mismo al mirar
  otro.pos = mio;
  lanzador.pos = suyo;
  ctx.emitir({ tipo: 'figura_reubicada', figura: lanzador.id, desde: mio, hasta: suyo, motivo: 'hechizo' });
  ctx.emitir({ tipo: 'figura_reubicada', figura: otro.id, desde: suyo, hasta: mio, motivo: 'hechizo' });
  mirarDesde(ctx, lanzador.id, lanzador.pos);
  if (otro.bando !== 'monstruo') mirarDesde(ctx, otro.id, otro.pos);
  // Un monstruo puede estar encima de una trampa que nadie ha visto: el héroe que llega la pisa. Lo que ya se ve no vuelve a saltar.
  const trampa = (ctx.estado.tablero?.trampas ?? []).find((t) => t?.pos === lanzador.pos);
  if (!trampaALaVista(trampa)) ctx.entrarEnCasilla(lanzador, lanzador.pos, { causa: 'entrada' });
}

/** Muñeco de maldiciones (R19): quita un solo hechizo, el que más estorba. */
function quitarMaldicion(ctx, datos) {
  const figura = figuraValida(ctx, datos.objetivos[0]);
  const ref = maldicionDe(figura);
  if (!ref) ctx.rechazar('objetivo_no_afectado');
  quitarEstado(ctx, figura, ref);
  ctx.emitir({ tipo: 'efecto_aplicado', sobre: figura.id, efecto: datos.origenId, origen: datos.origenId, valores: { quita: ref } });
}

function emitirManual(ctx, datos, efecto) {
  const sobre = datos.objetivos[0] ?? datos.lanzador;
  figuraValida(ctx, sobre);
  const valores = { manual: true };
  if (efecto.texto !== undefined) valores.texto = efecto.texto;
  if (efecto.tipo !== 'manual') valores.tipo = efecto.tipo;
  ctx.emitir({
    tipo: 'efecto_aplicado',
    sobre,
    efecto: datos.origenId,
    origen: datos.origenId,
    valores,
  });
}

function ejecutarDesde(ctx, datos, indiceEfecto) {
  if (indiceEfecto >= datos.efectos.length) return;
  const efecto = datos.efectos[indiceEfecto];
  if (!objeto(efecto) || typeof efecto.tipo !== 'string') {
    emitirManual(ctx, datos, { tipo: 'manual' });
    ejecutarDesde(ctx, datos, indiceEfecto + 1);
    return;
  }

  if (efecto.tipo === 'dano') {
    procesarDanoObjetivos(
      ctx,
      datos,
      efecto,
      datos.objetivos,
      0,
      indiceEfecto + 1
    );
    return;
  }
  if (efecto.tipo === 'curar') {
    if (efecto.solo_si_dano === true && datos.contexto.hizo_dano !== true) {
      ejecutarDesde(ctx, datos, indiceEfecto + 1);
      return;
    }
    const ids = efecto.sobre === 'lanzador' ? [datos.lanzador] : datos.objetivos;
    procesarCuracion(ctx, datos, efecto, ids, 0, indiceEfecto + 1);
    return;
  }
  if (efecto.tipo === 'estado') {
    aplicarEstado(ctx, datos, efecto);
    // Miedo «puede romperse en el siguiente turno»: con `rompe_desde` no hay tirada al recibirlo, solo al empezar sus turnos.
    if (Array.isArray(efecto.rompe_con) && efecto.rompe_con.includes('tirada_de_mente') && efecto.rompe_desde !== 'siguiente_turno') {
      const ids = efecto.sobre === 'lanzador'
        ? [datos.lanzador]
        : efecto.sobre === 'heroes_de_la_zona'
          ? heroesAlcanzados(ctx, datos)
          : datos.objetivos;
      for (let i = 0; i < ids.length; i++) {
        const id = ids[i];
        const fig = figuraPorId(ctx.estado, id);
        const restantes = ids.slice(i + 1);
        const res = tirarParaRomper(ctx, fig, { contexto: { restantes } });
        if (res === 'pendiente') {
          return;
        }
      }
    }
  } else if (efecto.tipo === 'proyectil') {
    const afectados = sinResistentes(ctx, datos, trazarProyectil(ctx, datos, efecto));
    procesarDanoObjetivos(
      ctx,
      datos,
      {
        tipo: 'dano',
        cantidad: efecto.dano,
        resistencia: clonar(efecto.resistencia),
      },
      afectados,
      0,
      indiceEfecto + 1
    );
    return;
  } else if (efecto.tipo === 'invocar') aplicarInvocacion(ctx, datos, efecto);
  else if (efecto.tipo === 'genio') aplicarGenio(ctx, datos, efecto);
  else if (efecto.tipo === 'paso_brumoso') aplicarPasoBrumoso(ctx, datos, efecto);
  else if (efecto.tipo === 'intercambio') aplicarIntercambio(ctx, datos, efecto);
  else if (efecto.tipo === 'quitar_maldicion') quitarMaldicion(ctx, datos);
  else if (efecto.tipo === 'manual' || TIPOS_A3D_AJENOS.includes(efecto.tipo)) {
    emitirManual(ctx, datos, efecto);
  } else {
    emitirManual(ctx, datos, efecto);
  }
  ejecutarDesde(ctx, datos, indiceEfecto + 1);
}

/** Ejecuta primitivas de efecto en orden. Las primitivas desconocidas quedan como manuales. */
export function aplicarEfectos(ctx, {
  origenId,
  lanzador,
  objetivos = [],
  efectos,
  parametros = {},
  contexto = {},
}) {
  const resuelta = resolverEntrada(catalogoDe(ctx), origenId);
  if (!resuelta) ctx.rechazar('objetivo_invalido');
  figuraValida(ctx, lanzador);
  const ids = idsObjetivosValidos(ctx, objetivos);
  const lista = efectos === undefined ? resuelta.efectos : efectos;
  if (!Array.isArray(lista)) ctx.rechazar('objetivo_invalido');

  const datos = {
    origenId,
    lanzador,
    objetivos: ids,
    efectos: clonar(lista),
    parametros: clonar(parametros) ?? {},
    contexto: clonar(contexto) ?? {},
  };
  if (ids.length > 0) {
    datos.objetivos = sinResistentes(ctx, datos, ids);
    datos.frenado = ids.filter((id) => !datos.objetivos.includes(id));
    if (datos.objetivos.length === 0) return;
  }
  ejecutarDesde(ctx, datos, 0);
}

/**
 * 25/12/2026: las pociones del mazo son una «carta» en el catálogo, y la curativa y la élfica de las misiones, un «tesoro»; lo que
 * las hace poción es su regla en efectos_motor. Solo valen las que la tienen.
 */
const POCIONES_DE_MISION = ['pocion_curativa', 'pocion_elfica_curacion'];
export function esCartaPocion(catalogo, id) {
  return (entradaDeCatalogo(catalogo ?? {}, id)?.categoria === 'carta' || POCIONES_DE_MISION.includes(id)) && catalogo.efectos_motor?.[id]?.categoria === 'pocion';
}

/** Resolutor complementario de trampa_dados, despachado por acciones/mover.js. */
export function resolverDadosEfecto(ctx, { pendiente, dados }) {
  const tipo = pendiente?.contexto?.tipo;
  const continuar = pendiente?.contexto?.continuar;
  if (!objeto(continuar) || !objeto(continuar.datos)) ctx.rechazar('objetivo_invalido');

  if (tipo === 'resistencia') {
    const objetivo = figuraValida(ctx, continuar.objetivos?.[continuar.indice]);
    const exitos = exitosResistencia(dados, continuar.efecto?.resistencia);
    infligirDano(
      ctx,
      objetivo,
      danoTrasResistencia(
        continuar.efecto?.cantidad,
        continuar.efecto?.resistencia,
        exitos
      ),
      continuar.datos
    );
    if (ctx.estado.pendiente == null) {
      procesarDanoObjetivos(
        ctx,
        continuar.datos,
        continuar.efecto,
        continuar.objetivos,
        continuar.indice + 1,
        continuar.siguienteEfecto
      );
    }
    return;
  }

  if (tipo === 'efecto_dados' && continuar.operacion === 'curar') {
    const objetivo = figuraValida(ctx, continuar.objetivos?.[continuar.indice]);
    const cantidad = (dados ?? []).reduce(
      (suma, dado) => suma + (dado?.dado === 'movimiento' ? Number(dado.resultado) : 0),
      0
    );
    aplicarCuracion(ctx, continuar.datos, continuar.efecto, objetivo, cantidad);
    procesarCuracion(
      ctx,
      continuar.datos,
      continuar.efecto,
      continuar.objetivos,
      continuar.indice + 1,
      continuar.siguienteEfecto
    );
    return;
  }
  ctx.rechazar('objetivo_invalido');
}
