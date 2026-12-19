import { t, segunTablero } from './textos.js';
import { dibujarDetalleAdaptacion } from './adaptacion_texto.js';
import { dibujarBloquesTextos } from './bloques_textos_vista.js';

export function modeloObjetivo(paquete, mision, opciones = {}) {
  // Valores por defecto
  const titulo = 'Objetivo de la misión';
  const ganar = segunTablero('Se gana cumpliendo el objetivo y saliendo por la escalera todos los héroes que sigan vivos.');
  const perder = 'Se pierde si no queda ningún héroe vivo.';
  
  // Extraer objetivo del paquete con manejo de errores
  const objetivo = paquete?.plan?.objetivo || {};
  const tipo = objetivo?.tipo || '';
  const descripcion = objetivo?.descripcion || '';
  
  // Determinar etiqueta según tipo
  const etiquetaMap = {
    limpiar: 'Limpiar la mazmorra',
    huir: 'Escapar',
    matar_jefe: 'Derrotar al jefe',
    escoltar: 'Escoltar',
    rescatar: 'Rescatar'
  };
  const etiqueta = etiquetaMap[tipo] || 'Misión';
  
  // Texto del objetivo (fallback si está vacío)
  const texto = descripcion || 'Cumple el objetivo que se indica en el libro de la misión.';
  
  // Estado de cumplimiento
  let cumplido = null;
  if (mision?.objetivo) {
    cumplido = mision.objetivo.cumplido === true;
  }
  
  // Historia y reglas
  const historia = paquete?.texto?.historia ? paquete.texto.historia : null;
  const reglas = paquete?.texto?.reglas_especiales ? paquete.texto.reglas_especiales : null;
  const textoMision = paquete?.texto ? paquete.texto : null;
  const estado = opciones?.estadoObjetivo ?? (typeof opciones?.controlador?.estadoObjetivo === 'function'
    ? opciones.controlador.estadoObjetivo() : null);

  // Frases específicas para objetivos con aliado (escoltar, rescatar) (A3h2 · P2)
  let aliado_turno = null;
  let aliado_muerte = null;
  if (['escoltar', 'rescatar'].includes(tipo)) {
    const listaAliados = Array.isArray(opciones?.aliados)
      ? opciones.aliados
      : (typeof opciones?.controlador?.aliadosDeMesa === 'function' ? opciones.controlador.aliadosDeMesa() : []);
    if (listaAliados.length > 0) {
      const primerAliado = listaAliados[0];
      const nombreAliado = primerAliado?.nombre || (primerAliado?.ref ? String(primerAliado.ref).replace(/_/g, ' ') : (primerAliado?.id ? String(primerAliado.id).replace(/_/g, ' ') : 'El aliado'));
      aliado_turno = t(
        'objetivo_aliado_turno',
        { nombre: nombreAliado },
        `${nombreAliado} juega al final de cada ronda, justo antes de Zargon: lo movéis vosotros.`
      );
      aliado_muerte = t(
        'objetivo_aliado_muerte',
        { nombre: nombreAliado },
        `Se pierde también si ${nombreAliado} muere.`
      );
    }
  }
  
  const adaptacion = typeof opciones?.controlador?.adaptacionActual === 'function'
    ? opciones.controlador.adaptacionActual()
    : (opciones?.adaptacion ?? null);

  return {
    titulo,
    etiqueta,
    texto,
    cumplido,
    historia,
    reglas,
    textoMision,
    ganar,
    perder,
    resumen: estado?.principal?.resumen ?? null,
    pista: estado?.principal?.pista ?? null,
    alternativa: estado?.principal?.alternativa ?? null,
    progreso: estado?.principal?.progreso ?? null,
    secundarios: estado?.secundarios ?? [],
    ...(aliado_turno ? { aliado_turno } : {}),
    ...(aliado_muerte ? { aliado_muerte } : {}),
    ...(adaptacion ? { adaptacion } : {}),
  };
}

export function dibujarObjetivo(doc, modelo, opciones = {}) {
  const { compacto = false } = opciones;
  
  // Crear sección principal
  const section = doc.createElement('section');
  section.setAttribute('data-zona', 'objetivo');
  section.className = 'zona-objetivo';
  
  // Atributos condicionales
  if (modelo.cumplido !== null) {
    section.setAttribute('data-cumplido', modelo.cumplido.toString());
  }

  if (compacto) {
    section.setAttribute('data-compacto', 'true');
  }
  
  // Función auxiliar para crear elementos con atributos
  const crearElemento = (tag, clave, texto) => {
    const elemento = doc.createElement(tag);
    elemento.setAttribute('data-objetivo', clave);
    elemento.textContent = texto;
    return elemento;
  };
  
  // Elementos obligatorios
  section.append(
    crearElemento('h2', 'titulo', modelo.titulo),
    crearElemento('p', 'etiqueta', modelo.etiqueta),
    crearElemento('p', 'texto', modelo.texto)
  );

  if (modelo.resumen) {
    section.append(crearElemento('p', 'avance', `Avance: ${modelo.resumen}.`));
  }

  // M10: la otra forma de ganar («Lleva el oro a la escalera»)
  if (modelo.alternativa?.texto) {
    const alt = crearElemento('p', 'alternativa', modelo.alternativa.texto);
    if (modelo.alternativa.llevando) alt.setAttribute('data-llevando', 'true');
    section.append(alt);
  }

  // Campo misión 2: pista cuando ya no queda nada conocido por abrir y falta una puerta secreta
  if (modelo.pista) {
    section.append(crearElemento('p', 'pista', modelo.pista));
  }

  if (Array.isArray(modelo.secundarios) && modelo.secundarios.length > 0) {
    const tituloSec = crearElemento('h3', 'secundarios-titulo', 'Objetivos secundarios');
    const listaSec = doc.createElement('ul');
    listaSec.setAttribute('data-objetivo', 'secundarios');
    for (const secundario of modelo.secundarios) {
      const item = doc.createElement('li');
      item.setAttribute('data-cumplido', String(secundario.cumplido === true));
      item.textContent = `${secundario.cumplido ? '✓' : 'Pendiente:'} ${secundario.texto} · ${secundario.resumen}`;
      listaSec.append(item);
    }
    section.append(tituloSec, listaSec);
  }
  
  // Estado si está disponible
  if (modelo.cumplido !== null) {
    const estadoTexto = modelo.cumplido 
      ? segunTablero('Objetivo cumplido: solo falta que salgan por la escalera los héroes que sigan vivos.')
      : 'Objetivo pendiente.';
    section.append(crearElemento('p', 'estado', estadoTexto));
  }

  // A8f: Misión adaptada al número de héroes (dentro de la partida)
  const adaptacion = modelo?.adaptacion
    ?? (typeof opciones?.controlador?.adaptacionActual === 'function'
      ? opciones.controlador.adaptacionActual()
      : (typeof modelo?.controlador?.adaptacionActual === 'function'
        ? modelo.controlador.adaptacionActual()
        : null));

  if (adaptacion && adaptacion.aplicada) {
    const pAdaptada = doc.createElement('p');
    pAdaptada.setAttribute("data-zona", "adaptacion-partida-resumen");
    pAdaptada.className = 'adaptacion-partida-linea';
    pAdaptada.textContent = `Misión adaptada a ${adaptacion.n} héroes (pensada para ${adaptacion.pensada_para}).`;
    section.append(pAdaptada);

    const detPartida = dibujarDetalleAdaptacion(doc, adaptacion, { zona: "adaptacion-partida-detalle" });
    section.append(detPartida);
  }
  
  // Elementos opcionales (no en modo compacto)
  if (!compacto) {
    section.append(
      crearElemento('p', 'ganar', modelo.ganar),
      crearElemento('p', 'perder', modelo.perder)
    );

    if (modelo.aliado_turno) {
      section.append(crearElemento('p', 'aliado-turno', modelo.aliado_turno));
    }

    if (modelo.aliado_muerte) {
      section.append(crearElemento('p', 'aliado-muerte', modelo.aliado_muerte));
    }
    
    if (modelo.historia) {
      section.append(crearElemento('p', 'historia', modelo.historia));
    }
    // Las reglas especiales no se pintan aquí: cuentan las sorpresas de la
    // misión y solo salen en el desplegable «Para el Zargon (secreto)».

    const textoMisionObj = opciones?.texto
      ?? modelo?.textoMision
      ?? (typeof opciones?.controlador?.texto === 'function' ? opciones.controlador.texto() : null)
      ?? (typeof opciones?.controlador?.paquete === 'function' ? opciones.controlador.paquete()?.texto : null);
    const faseObj = opciones?.fase ?? modelo?.fase ?? null;

    if (textoMisionObj && faseObj === 'objetivo') {
      const bloquesObj = dibujarBloquesTextos(textoMisionObj, { fase: 'objetivo', doc });
      if (bloquesObj) {
        section.append(bloquesObj);
      }
    }
  }
  
  return section;
}
