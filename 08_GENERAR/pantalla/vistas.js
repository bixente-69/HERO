/**
 * 08_GENERAR/pantalla/vistas.js
 * Enrutador y gestor de ciclo de vida de las pantallas del área Generar (A9a y A9b1).
 * Módulo ES puro, sin dependencias externas.
 */

import { dibujarPortada, dibujarCargando, dibujarSinServidor, dibujarSinPython, dibujarError } from './portada_vista.js';
import { dibujarFormulario, dibujarGenerando } from './formulario_vista.js';
import { dibujarPrevia, dibujarGuardando } from './previa_vista.js';
import {
  dibujarCampanaElegir,
  dibujarCampanaFormulario,
  dibujarCampanaTrabajando,
  dibujarCampanaPrevia,
  dibujarCampanaGuardando,
} from './campana_vistas.js';
import { dibujarRedactor, dibujarRedactorCargando } from './redactor_vista.js';
import { dibujarLibro, dibujarLibroCargando } from './libro_vista.js';

export {
  dibujarPortada,
  dibujarCargando,
  dibujarSinServidor,
  dibujarSinPython,
  dibujarError,
  dibujarFormulario,
  dibujarGenerando,
  dibujarPrevia,
  dibujarGuardando,
  dibujarCampanaElegir,
  dibujarCampanaFormulario,
  dibujarCampanaTrabajando,
  dibujarCampanaPrevia,
  dibujarCampanaGuardando,
  dibujarRedactor,
  dibujarRedactorCargando,
  dibujarLibro,
  dibujarLibroCargando,
};

function asegurarEstilosGenerar(doc) {
  const head = doc?.head || doc?.defaultView?.document?.head || (typeof document !== 'undefined' ? document?.head : null);
  if (!head || !head.children || typeof head.append !== 'function') return;
  const yaExiste = Array.from(head.children || []).some(
    (c) => c?.getAttribute?.('id') === 'generar-estilo' || c?.id === 'generar-estilo'
  );
  if (!yaExiste) {
    const link = doc.createElement('link');
    link.setAttribute('rel', 'stylesheet');
    link.setAttribute('id', 'generar-estilo');
    link.id = 'generar-estilo';
    try {
      link.setAttribute('href', new URL('./generar.css', import.meta.url).href);
    } catch (_) {}
    head.append(link);
  }
}

const TABLA_VISTAS = {
  cargando: dibujarCargando,
  sin_servidor: dibujarSinServidor,
  sin_python: dibujarSinPython,
  portada: dibujarPortada,
  formulario: dibujarFormulario,
  generando: dibujarGenerando,
  previa: dibujarPrevia,
  guardando: dibujarGuardando,
  error: dibujarError,
  campana_elegir: dibujarCampanaElegir,
  campana_formulario: dibujarCampanaFormulario,
  campana_trabajando: dibujarCampanaTrabajando,
  campana_previa: dibujarCampanaPrevia,
  campana_guardando: dibujarCampanaGuardando,
  redactar_cargando: dibujarRedactorCargando,
  redactar: dibujarRedactor,
  libro_cargando: dibujarLibroCargando,
  libro: dibujarLibro,
};

/**
 * Monta y gestiona la interfaz del área Generar.
 * @param {string} sub - Subcamino del hash ('', 'sorprendeme', 'a-mi-gusto', 'campana', 'campana/guiada', 'campana/aleatoria').
 * @param {Element} raiz - Elemento contenedor donde se renderizará la vista.
 * @param {object} ctx - Contexto de la aplicación (navegar, dibujarPlano, etc.).
 * @param {object} controlador - Instancia del controlador de Generar.
 * @returns {{ desmontar: () => void }}
 */
export function dibujar(sub, raiz, ctx, controlador) {
  if (!controlador) {
    return {
      desmontar() {
        raiz?.replaceChildren?.();
      },
    };
  }

  const doc = raiz?.ownerDocument ?? globalThis.document;
  asegurarEstilosGenerar(doc);

  raiz.setAttribute('data-generar', 'raiz');

  const limpiarSub = (s) => {
    if (typeof s !== 'string') return '';
    let limpia = s.trim().replace(/^#/, '').replace(/^\/+|\/+$/g, '');
    if (limpia.startsWith('generar/')) {
      limpia = limpia.slice(8);
    }
    return limpia.replace(/^\/+|\/+$/g, '');
  };

  const subRuta = limpiarSub(sub);
  let subEjecutado = false;
  let desmontado = false;
  let repintando = false;

  const comprobarSubruta = (estado) => {
    if (subEjecutado || estado?.fase !== 'portada') return false;
    if (subRuta === 'sorprendeme') {
      subEjecutado = true;
      controlador.abrirSorprendeme?.();
      return true;
    }
    if (subRuta === 'a-mi-gusto' || subRuta === 'a_mi_gusto') {
      subEjecutado = true;
      controlador.abrirAMiGusto?.();
      return true;
    }
    if (subRuta === 'campana') {
      subEjecutado = true;
      controlador.abrirCampana?.();
      return true;
    }
    if (subRuta === 'campana/guiada' || subRuta === 'campana_guiada') {
      subEjecutado = true;
      controlador.abrirCampanaGuiada?.();
      return true;
    }
    if (subRuta === 'campana/aleatoria' || subRuta === 'campana_aleatoria') {
      subEjecutado = true;
      controlador.abrirCampanaAleatoria?.();
      return true;
    }
    if (subRuta.startsWith('redactar/')) {
      subEjecutado = true;
      controlador.abrirRedactor?.(subRuta.slice(9));
      return true;
    }
    if (subRuta === 'redactar') {
      subEjecutado = true;
      controlador.abrirRedactor?.();
      return true;
    }
    if (subRuta.startsWith('libro/')) {
      subEjecutado = true;
      controlador.abrirLibro?.(subRuta.slice(6));
      return true;
    }
    if (subRuta === 'libro') {
      subEjecutado = true;
      controlador.abrirLibro?.();
      return true;
    }
    return false;
  };

  const repintar = () => {
    if (desmontado) return;
    if (repintando) return;
    repintando = true;
    try {
      let estado = controlador.actual?.() ?? { fase: 'cargando' };

      comprobarSubruta(estado);
      if (desmontado) return;

      estado = controlador.actual?.() ?? estado;
      raiz.setAttribute('data-fase', estado.fase);

      const fnVista = TABLA_VISTAS[estado.fase] ?? dibujarCargando;
      fnVista(raiz, estado, controlador, ctx);
    } finally {
      repintando = false;
    }
  };

  // Suscripción a cambios del controlador
  const desuscribir = controlador.suscribir?.(repintar);

  // Render inicial
  const estadoInicial = controlador.actual?.() ?? { fase: 'cargando' };
  repintar();

  // Si la fase inicial es cargando, llamamos a iniciar()
  if (estadoInicial.fase === 'cargando') {
    controlador.iniciar?.();
  }

  return {
    desmontar() {
      desmontado = true;
      if (typeof desuscribir === 'function') {
        desuscribir();
      }
      raiz.replaceChildren?.();
    },
  };
}
