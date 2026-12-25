import { t, textoMotivo } from './textos.js';
import { obtenerConfigEscuela } from './escena_vista.js';

export function textoMotivoVision(motivo, bloqueadoPor) {
  if (motivo === 'sin_linea_de_vision') {
    if (bloqueadoPor === 'pared') {
      return t('uso_vision_pared', {}, 'No lo ves: hay una pared por medio.');
    }
    if (bloqueadoPor === 'puerta') {
      return t('uso_vision_puerta', {}, 'No lo ves: hay una puerta cerrada por medio.');
    }
    if (bloqueadoPor === 'figura') {
      return t('uso_vision_figura', {}, 'No lo ves: hay alguien por medio.');
    }
    return t('uso_vision_generica', {}, 'No lo ves desde aquí.');
  }
  if (motivo === 'fuera_de_alcance') {
    return t('uso_fuera_de_alcance', {}, 'Está fuera de alcance.');
  }
  return textoMotivo(motivo);
}

export function datosHojaUso(controlador, actorId, tipo, seleccion = {}) {
  // Obtener análisis del controlador (sin excepciones)
  let analisisLista = [];
  try {
    if (tipo === 'lanzar_hechizo') {
      analisisLista = controlador.usosHechizo?.(actorId) ?? [];
    } else if (tipo === 'activar_habilidad') {
      analisisLista = controlador.usosHabilidad?.(actorId) ?? [];
    }
  } catch (e) {
    analisisLista = [];
  }

  // Un pergamino no tiene escuela ni gasta Mente: no se rellena el hueco con «Sin escuela · sin coste PM».
  const detallePergamino = (escuela, coste) => (escuela
    ? `Pergamino · ${escuela.charAt(0).toUpperCase() + escuela.slice(1)} · ${coste || 'sin coste'} PM`
    : 'Pergamino · se gasta al leerlo');

  // Construir usos
  const usos = analisisLista.map(analisis => {
    const detalle = tipo === 'lanzar_hechizo'
      ? analisis.desde === 'pergamino'
        ? detallePergamino(analisis.escuela, analisis.coste_pm)
        : `${analisis.escuela ? analisis.escuela.charAt(0).toUpperCase() + analisis.escuela.slice(1) : 'Sin escuela'} · ${analisis.coste_pm || 'sin coste'} PM`
      : analisis.gasta_accion
        ? `Gasta la acción${analisis.coste_pm ? ` · ${analisis.coste_pm} PM` : ''}`
        : 'Gratis';

    const claveEfecto = tipo === 'lanzar_hechizo'
      ? (obtenerConfigEscuela(analisis.escuela)?.efecto || 'impacto')
      : null;
    const icono = claveEfecto ? `efecto.${claveEfecto}` : null;

    return {
      id: analisis.id,
      etiqueta: analisis.nombre,
      detalle,
      descripcion: analisis.texto,
      habilitado: analisis.usable,
      motivo: analisis.usable ? null : explicarMotivoUso(analisis),
      icono,
      ...(analisis.miniatura ? { miniatura: analisis.miniatura } : {}), // cada pergamino, con su dibujo
    };
  });

  // Determinar uso elegido
  let usoElegido = null;
  let analisisElegido = null;
  
  if (usos.length > 0) {
    // Si hay selección válida y usable, usarla
    if (seleccion.uso && usos.find(u => u.id === seleccion.uso)?.habilitado) {
      usoElegido = seleccion.uso;
    } else {
      // Buscar primer uso usable
      const primerUsable = usos.find(u => u.habilitado);
      if (primerUsable) {
        usoElegido = primerUsable.id;
      }
    }

    // Obtener análisis completo del elegido
    if (usoElegido) {
      analisisElegido = analisisLista.find(a => a.id === usoElegido);
    }
  }

  // Configurar títulos y textos fijos
  const titulo = t(tipo === 'lanzar_hechizo' ? 'uso_titulo_hechizo' : 'uso_titulo_habilidad', {}, 
    tipo === 'lanzar_hechizo' ? 'Lanzar hechizo' : 'Usar habilidad');
  const textoUso = t(tipo === 'lanzar_hechizo' ? 'uso_texto_hechizo' : 'uso_texto_habilidad', {},
    tipo === 'lanzar_hechizo' ? 'Elegir hechizo' : 'Elegir habilidad');
  const textoConfirmar = t(tipo === 'lanzar_hechizo' ? 'uso_confirmar_hechizo' : 'uso_confirmar_habilidad', {},
    tipo === 'lanzar_hechizo' ? 'Lanzar hechizo' : 'Usar habilidad');
  const textoConfirmarInutil = t('uso_confirmar_inutil', {}, 'Usar igualmente');

  // Configurar objetivos según forma_objetivo
  let objetivos = [];
  let sinObjetivo = null;
  let textoSinObjetivos = '';
  let objetivoElegido = null;

  if (analisisElegido) {
    if (analisisElegido.forma_objetivo === 'figura' || analisisElegido.forma_objetivo === 'puerta') {
      objetivos = (analisisElegido.objetivos || []).map(o => ({
        id: o.id,
        nombre: o.nombre,
        detalle: o.util === false ? 'No serviría de nada'
          : (Array.isArray(o.afectados) && o.afectados.length > 1 ? `Alcanza a ${o.afectados.join(', ')}` : ''),
        util: o.util !== false,
        aviso: o.util === false ? textoAvisoUso(analisisElegido, o) : '',
      }));
      
      if (objetivos.length === 0) {
        if (analisisElegido.forma_objetivo === 'puerta') {
          textoSinObjetivos = t('uso_sin_puertas', {}, 'No hay ninguna puerta cerrada en el tablero.');
        } else {
          textoSinObjetivos = t(tipo === 'lanzar_hechizo' ? 'uso_sin_objetivos_hechizo' : 'uso_sin_objetivos_habilidad', {},
            tipo === 'lanzar_hechizo' ? 'No hay nadie a quien puedas lanzarlo ahora mismo.' : 'No hay nadie a quien puedas aplicarla ahora mismo.');
        }
      }
      
      objetivoElegido = seleccion.objetivo && objetivos.find(o => o.id === seleccion.objetivo)?.id || null;
    } 
    else if (analisisElegido.forma_objetivo === 'casilla') {
      // R19 Paso brumoso: las casillas se marcan en el mapa; en la lista solo sale la elegida.
      const casillas = analisisElegido.objetivos ?? [];
      objetivos = casillas.filter((o) => o.id === seleccion.objetivo)
        .map((o) => ({ id: o.id, nombre: o.nombre, detalle: 'Aparecerás aquí', util: true, aviso: '' }));
      objetivoElegido = objetivos[0]?.id ?? null;
      if (objetivos.length === 0) {
        textoSinObjetivos = casillas.length > 0
          ? t('uso_toca_casilla', {}, 'Toca en el mapa la casilla donde quieres aparecer: están marcadas.')
          : t('uso_sin_casillas', {}, 'No hay ninguna casilla libre a la vista a 6 o menos.');
      }
    }
    else if (analisisElegido.forma_objetivo === 'ninguno') {
      objetivos = [];
      sinObjetivo = {
        texto: analisisElegido.afecta.length > 0
          ? t('uso_afecta_a', { afectas: analisisElegido.afecta.join(', ') }, `Afecta a: ${analisisElegido.afecta.join(', ')}.`)
          : t(tipo === 'lanzar_hechizo' ? 'uso_sin_objetivo_hechizo' : 'uso_sin_objetivo_habilidad', {},
            tipo === 'lanzar_hechizo' ? 'Se lanza sin elegir objetivo.' : 'Se aplica sin elegir objetivo.'),
      };
    } 
    else if (analisisElegido.forma_objetivo === 'direccion') {
      objetivos = analisisElegido.objetivos.map(o => ({
        id: o.id,
        nombre: o.nombre,
        detalle: o.util === false ? 'No serviría de nada' : (o.afectados.length > 0 ? `Alcanza a ${o.afectados.join(', ')}` : 'No hay nadie'),
        util: o.util !== false,
        aviso: o.util === false ? textoAvisoUso(analisisElegido, o) : '',
      }));
      
      objetivoElegido = seleccion.objetivo && objetivos.find(o => o.id === seleccion.objetivo)?.id || null;
    }
  } else {
    textoSinObjetivos = t('uso_nada_usable', {}, 'No puedes usar ninguna ahora mismo.');
  }

  const bloqueados = (analisisElegido?.bloqueados ?? []).map(b => ({
    id: b.id,
    nombre: b.nombre,
    bando: b.bando,
    motivo: b.motivo,
    bloqueado_por: b.bloqueado_por,
    texto: textoMotivoVision(b.motivo, b.bloqueado_por),
  }));
  const trayectos = analisisElegido?.trayectos ?? {};

  return {
    titulo,
    textoUso,
    usos,
    usoElegido,
    objetivos,
    objetivoElegido,
    sinObjetivo,
    textoSinObjetivos,
    textoConfirmar,
    textoConfirmarInutil,
    bloqueados,
    trayectos,
    formaObjetivo: analisisElegido?.forma_objetivo || null,
    analisisElegido,
  };
}

export function accionDeUso(tipo, actorId, analisis, objetivoId) {
  if (!analisis || !analisis.usable) return null;

  const accion = {
    tipo: tipo === 'lanzar_hechizo' ? 'lanzar_hechizo' : 'activar_habilidad',
    actor: actorId,
  };

  if (tipo === 'lanzar_hechizo') {
    accion.hechizo = analisis.hechizo ?? analisis.id;
    if (analisis.desde === 'pergamino') {
      accion.desde = 'pergamino';
    }
    if (analisis.parametros && typeof analisis.parametros === 'object') {
      accion.parametros = { ...analisis.parametros };
    }
    if (analisis.forma_objetivo === 'puerta' && objetivoId) {
      if (!accion.parametros) {
        accion.parametros = {};
      }
      accion.parametros.puerta = objetivoId;
    } else if (analisis.forma_objetivo === 'casilla') {
      if (!objetivoId) return null;
      accion.parametros = { ...accion.parametros, casilla: objetivoId };
    } else if (analisis.forma_objetivo === 'figura' && objetivoId) {
      accion.objetivos = [objetivoId];
    }
  } else {
    accion.habilidad = analisis.id;
    if (analisis.forma_objetivo === 'figura' && objetivoId) {
      accion.objetivo = objetivoId;
    } else if (analisis.forma_objetivo === 'direccion' && objetivoId) {
      accion.parametros = { direccion: objetivoId };
    }
  }

  return accion;
}

export function explicarMotivoUso(analisis, actorNombre = '') {
  if (analisis.pasiva) {
    return t('uso_motivo_pasiva', { nombre: analisis.nombre }, 
      `«${analisis.nombre}» es una habilidad pasiva: funciona sola, no hay que activarla.`);
  }

  const motivo = analisis.motivo;
  if (!motivo) return '';

  switch (motivo) {
    case 'no_es_su_turno':
      return t('uso_motivo_no_es_su_turno', { nombre: actorNombre || 'este héroe' }, 
        `Ahora no es el turno de ${actorNombre || 'este héroe'}.`);
    case 'fuera_de_fase':
      return t('uso_motivo_fuera_de_fase', {}, 'Solo se puede usar durante el turno de los héroes.');
    case 'accion_ya_usada':
      return t('uso_motivo_accion_ya_usada', {}, 'Ya has usado tu acción este turno.');
    case 'pm_insuficientes':
      return t('uso_motivo_pm_insuficientes', { coste_pm: analisis.coste_pm }, 
        `Cuesta ${analisis.coste_pm} PM y no te quedan suficientes.`);
    case 'sin_hechizo':
      return t('uso_motivo_sin_hechizo', {}, 'No tienes ese hechizo.');
    case 'hechizo_ya_usado':
      return t('uso_motivo_hechizo_ya_usado', { nombre: analisis.nombre }, 
        `Ya lanzaste «${analisis.nombre}» en esta misión: cada hechizo se usa una sola vez.`);
    case 'objetivo_invalido':
      return t('uso_motivo_objetivo_invalido', { nombre: analisis.nombre },
        `Ahora no se puede usar «${analisis.nombre}»: tiene su momento.`);
    default:
      return textoMotivo(motivo);
  }
}

export function textoAvisoUso(analisis, objetivo) {
  if (!objetivo || objetivo.util !== false) return '';

  const aviso = objetivo.aviso;
  if (!aviso) return '';

  switch (aviso) {
    case 'sin_pc_perdidos':
      return t('uso_aviso_sin_pc_perdidos', { nombre: objetivo.nombre }, 
        `«${objetivo.nombre}» ya tiene todos sus puntos corporales: no ganaría nada.`);
    case 'sin_pm_perdidos':
      return t('uso_aviso_sin_pm_perdidos', { nombre: objetivo.nombre }, 
        `«${objetivo.nombre}» ya tiene todos sus puntos de mente: no ganaría nada.`);
    case 'sin_enemigos':
      return t('uso_aviso_sin_enemigos', {}, 'No hay ningún enemigo en esa dirección: se gastaría la acción sin efecto.');
    default:
      return t('uso_aviso_default', {}, 'No parece que sirva de nada.');
  }
}
