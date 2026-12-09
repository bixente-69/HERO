// Elige la vista según la fase del controlador y la repinta cuando cambia el estado.
// Una vista se crea al entrar en su fase; mientras siga en ella solo se llama a `actualizar(estado)`.
import { vistaCargando, vistaAviso } from './portada_vista.js';
import { vistaLista } from './lista_vista.js';
import { vistaFicha } from './ficha_vista.js';
import { vistaFormulario } from './formulario_vista.js';
import { el } from './dom.js';

const FABRICAS = {
  cargando: vistaCargando,
  listado: vistaLista,
  ficha: vistaFicha,
  formulario: vistaFormulario,
  error: vistaAviso,
};

// Enlaza la hoja de estilos de la pieza una sola vez.
function asegurarEstilo(doc) {
  const cabeza = doc.head ?? doc.documentElement;
  if (!cabeza) return;
  if (!doc.getElementById?.('basedatos-estilo')) {
    const enlace = doc.createElement('link');
    enlace.setAttribute('rel', 'stylesheet');
    enlace.setAttribute('id', 'basedatos-estilo');
    try { enlace.setAttribute('href', new URL('./base_datos.css', import.meta.url).href); } catch { /* sin hoja de estilos */ }
    cabeza.append(enlace);
  }
  for (const [id, ruta] of [
    ['basedatos-carta-generada-estilo', '../../05_NUCLEO/src/carta_generada.css'],
    ['basedatos-carta-texto-estilo', '../../05_NUCLEO/src/carta_texto.css'],
  ]) {
    if (doc.getElementById?.(id)) continue;
    const carta = doc.createElement('link');
    carta.setAttribute('rel', 'stylesheet'); carta.setAttribute('id', id);
    try { carta.setAttribute('href', new URL(ruta, import.meta.url).href); } catch { continue; }
    cabeza.append(carta);
  }
}

export function dibujar(raiz, controlador, deps = {}) {
  const doc = raiz.ownerDocument ?? globalThis.document;
  asegurarEstilo(doc);
  raiz.classList.add('bd-raiz');
  raiz.setAttribute('data-basedatos', 'raiz');
  const toast = el(doc, 'p', { class: 'bd-toast', role: 'status', 'aria-live': 'polite', hidden: true, 'data-basedatos': 'toast' });
  const zona = el(doc, 'div', { class: 'bd-zona' });
  raiz.replaceChildren(zona, toast);
  let fase = null;
  let vista = null;
  let temporizador = null;
  let ultimoMensaje = null;

  function pintar(estado) {
    const clave = estado.disponible === false ? 'error' : (FABRICAS[estado.fase] ? estado.fase : 'cargando');
    if (clave !== fase) {
      fase = clave;
      raiz.setAttribute('data-fase', clave);
      vista = FABRICAS[clave](doc, controlador, deps);
      zona.replaceChildren(vista.nodo);
    }
    vista.actualizar(estado);
    // El aviso de éxito se quita solo a los 2,5 s.
    if (estado.mensajeExito && estado.mensajeExito !== ultimoMensaje) {
      toast.textContent = estado.mensajeExito;
      toast.hidden = false;
      (deps.temporizador?.clear ?? clearTimeout)(temporizador);
      temporizador = (deps.temporizador?.set ?? setTimeout)(() => { toast.hidden = true; }, 2500);
    }
    ultimoMensaje = estado.mensajeExito ?? null;
  }

  const baja = controlador.suscribir(pintar);
  return {
    desmontar() {
      if (typeof baja === 'function') baja();
      (deps.temporizador?.clear ?? clearTimeout)(temporizador);
      raiz.replaceChildren();
    },
  };
}
