/**
 * 07_JUGAR/pantalla/registro_vista.js
 * Vista del registro de acciones y eventos de la partida.
 * Sin DOM global, sin red, sin node:.
 */

import { t, frase, frasesActuales } from './textos.js';

export const ACCIONES_MIRADA_AUTOMATICA = [
  'mover',
  'abrir_puerta',
  'abrir_puerta_secreta',
  'cerrar_puerta',
  'saltar_trampa',
  'desactivar_trampa',
  'aportar_tirada',
  'elegir',
];

/**
 * Determina si la entrada i del registro corresponde a una mirada automática del controlador.
 * Regla: tipo 'mirar' sin dirección ni hacia, cuya entrada anterior es una acción de la lista
 * {mover, abrir_puerta, abrir_puerta_secreta, cerrar_puerta, saltar_trampa, desactivar_trampa, aportar_tirada, elegir}.
 * @param {Array} registro - Lista de entradas del registro.
 * @param {number} i - Índice de la entrada a evaluar.
 * @returns {boolean}
 */
export function esMiradaAutomatica(registro, i) {
  if (registro && !Array.isArray(registro) && typeof registro === 'object') {
    const entrada = registro;
    const anterior = i;
    if (!anterior || typeof anterior !== 'object') return false;
    const tipo = entrada.tipo ?? entrada.accion?.tipo;
    if (tipo !== 'mirar') return false;
    const direccion = entrada.direccion ?? entrada.accion?.direccion;
    const hacia = entrada.hacia ?? entrada.accion?.hacia;
    if (Boolean(direccion) || Boolean(hacia)) return false;
    const tipoAnterior = anterior.tipo ?? anterior.accion?.tipo;
    if (!tipoAnterior) return false;
    return ACCIONES_MIRADA_AUTOMATICA.includes(tipoAnterior);
  }

  if (!Array.isArray(registro) || registro.length === 0) {
    return false;
  }
  const idx = typeof i === 'number' ? i : registro.length - 1;
  if (idx <= 0 || idx >= registro.length) {
    return false;
  }
  const entrada = registro[idx];
  if (!entrada) return false;

  const tipo = entrada.tipo ?? entrada.accion?.tipo;
  if (tipo !== 'mirar') return false;

  const direccion = entrada.direccion ?? entrada.accion?.direccion;
  const hacia = entrada.hacia ?? entrada.accion?.hacia;
  if (Boolean(direccion) || Boolean(hacia)) return false;

  const anterior = registro[idx - 1];
  if (!anterior) return false;

  const tipoAnterior = anterior.tipo ?? anterior.accion?.tipo;
  if (!tipoAnterior) return false;

  return ACCIONES_MIRADA_AUTOMATICA.includes(tipoAnterior);
}

/**
 * Comprueba si un evento es visible para el jugador.
 * Omite eventos ocultos (según la lista ocultos de frases.json) y eventos desconocidos.
 * @param {object} ev - Evento a evaluar.
 * @returns {boolean}
 */
export function esEventoVisible(ev) {
  if (!ev) return false;
  const tipo = ev.tipo ?? ev.evento ?? (typeof ev === 'string' ? ev : null);
  if (!tipo || typeof tipo !== 'string') return false;

  const frases = frasesActuales();
  const ocultos = Array.isArray(frases?.ocultos) ? frases.ocultos : [];
  if (ocultos.includes(tipo)) return false;

  const eventos = frases?.eventos;
  if (!eventos || typeof eventos !== 'object') return false;
  return Object.prototype.hasOwnProperty.call(eventos, tipo);
}

function procesarRegistroParaVista(registro) {
  if (!Array.isArray(registro) || registro.length === 0) return [];

  const resultado = [];
  for (let i = 0; i < registro.length; i++) {
    const entrada = registro[i];
    if (!entrada) continue;

    const eventosDibujables = (entrada.eventos ?? []).filter((ev) => esEventoVisible(ev));

    if (esMiradaAutomatica(registro, i)) {
      if (resultado.length > 0) {
        resultado[resultado.length - 1].eventos.push(...eventosDibujables);
      }
    } else {
      resultado.push({
        n: entrada.n,
        accion: entrada.accion,
        tipo: entrada.tipo,
        entrada,
        eventos: [...eventosDibujables],
      });
    }
  }
  return resultado;
}

/**
 * Dibuja la zona de registro de eventos.
 * @param {object} doc - Documento DOM mínimo.
 * @param {object} params - Configuración y datos.
 * @returns {object} Nodo data-zona="registro"
 */
export function dibujarZonaRegistro(doc, {
  registro = [],
  registroPlegado = false,
  controlador,
  resolverNombre,
  onPlegar,
}) {
  const cont = doc.createElement('div');
  cont.setAttribute('data-zona', 'registro');

  const cab = doc.createElement('div');
  cab.className = 'registro-cabecera';

  const tit = doc.createElement('h3');
  tit.textContent = t('registro', {}, 'Registro');
  cab.append(tit);

  const btnPlegar = doc.createElement('button');
  btnPlegar.setAttribute('data-accion', 'plegar-registro');
  btnPlegar.textContent = registroPlegado ? 'Desplegar' : 'Plegar';
  btnPlegar.addEventListener('click', () => {
    if (typeof onPlegar === 'function') {
      onPlegar();
    }
  });
  cab.append(btnPlegar);
  cont.append(cab);

  const fnResolver = typeof resolverNombre === 'function'
    ? resolverNombre
    : (ref) => (typeof controlador?.nombre === 'function' ? controlador.nombre(ref) : ref);

  const entradasProcesadas = procesarRegistroParaVista(registro);
  const bloquesConEventos = entradasProcesadas.filter((item) => item.eventos.length > 0);

  // Zona último: las frases de la última acción que tenga algo visible
  const zonaUltimo = doc.createElement('div');
  zonaUltimo.setAttribute('data-zona', 'ultimo');
  zonaUltimo.className = 'registro-ultimo';

  if (bloquesConEventos.length > 0) {
    const ultAccion = bloquesConEventos[bloquesConEventos.length - 1];
    for (const ev of ultAccion?.eventos ?? []) {
      const p = doc.createElement('p');
      p.textContent = frase(ev, fnResolver);
      zonaUltimo.append(p);
    }
  }
  cont.append(zonaUltimo);

  // Lista de eventos si no está plegado
  if (!registroPlegado) {
    if (bloquesConEventos.length === 0) {
      const vacio = doc.createElement('p');
      vacio.className = 'registro-vacio';
      vacio.textContent = t('sin_eventos', {}, 'Sin eventos');
      cont.append(vacio);
    } else {
      const listaReg = doc.createElement('div');
      listaReg.className = 'registro-entradas';

      const ultimos30 = bloquesConEventos.slice(-30).reverse();
      for (const item of ultimos30) {
        const bloque = doc.createElement('div');
        if (item.n !== undefined) {
          bloque.setAttribute('data-n', String(item.n));
        }
        bloque.className = 'registro-entrada';

        for (const ev of item.eventos) {
          const p = doc.createElement('p');
          p.textContent = frase(ev, fnResolver);
          bloque.append(p);
        }

        listaReg.append(bloque);
      }
      cont.append(listaReg);
    }
  }

  return cont;
}

/**
 * Dibuja la franja de lo último que ha pasado en la partida (H34).
 * Devuelve un nodo data-zona="franja-ultimo" con UNA línea (texto del último suceso visible,
 * con data-n; si aún no hay nada: «Aún no ha pasado nada.») y un botón data-accion="abrir-registro"
 * con el texto «Registro» que llama a onAbrir().
 * @param {object} doc - Documento DOM mínimo.
 * @param {object} params - { registro = [], resolverNombre, onAbrir }
 * @returns {object} Nodo data-zona="franja-ultimo"
 */
export function dibujarFranjaUltimo(doc, {
  registro = [],
  resolverNombre,
  onAbrir,
} = {}) {
  const cont = doc.createElement('div');
  cont.setAttribute('data-zona', 'franja-ultimo');
  cont.className = 'franja-ultimo';

  const fnResolver = typeof resolverNombre === 'function'
    ? resolverNombre
    : (ref) => ref;

  const entradasProcesadas = procesarRegistroParaVista(registro);
  const bloquesConEventos = entradasProcesadas.filter((item) => item.eventos.length > 0);

  const linea = doc.createElement('p');
  linea.className = 'franja-ultimo-texto';

  if (bloquesConEventos.length > 0) {
    const ultBloque = bloquesConEventos[bloquesConEventos.length - 1];
    const ultEvento = ultBloque.eventos[ultBloque.eventos.length - 1];
    const nVal = ultEvento?.n !== undefined ? ultEvento.n : ultBloque.n;
    if (nVal !== undefined) {
      linea.setAttribute('data-n', String(nVal));
    }
    linea.textContent = frase(ultEvento, fnResolver);
  } else {
    linea.textContent = 'Aún no ha pasado nada.';
  }
  cont.append(linea);

  const btn = doc.createElement('button');
  btn.setAttribute('data-accion', 'abrir-registro');
  btn.textContent = 'Registro';
  btn.addEventListener('click', () => {
    if (typeof onAbrir === 'function') {
      onAbrir();
    }
  });
  cont.append(btn);

  return cont;
}
