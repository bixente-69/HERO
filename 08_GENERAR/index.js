import { crearCliente, ErrorGenerar } from './logica/cliente.js';
import { crearControladorGenerar } from './logica/controlador.js';
import { valoresCampana, validarCampana, peticionCampana as peticionCampanaGenerar } from './logica/formulario_campana.js';
import { resumenCampanaDe } from './logica/resumen_campana.js';
import { sondeoCampanaTrabajo, cancelarCampanaTrabajo, guardarCampanaTrabajo } from './logica/campana_flujo.js';
import { crearControladorRedactor } from './logica/controlador_redactor.js';
import { peticionCampana as peticionCampanaRedactor } from './logica/peticion_campana.js';
import { revisarTexto, piezasDe } from './logica/textos_pegados.js';
import { dibujar } from './pantalla/vistas.js';

export const area = 'generar';

let controlador = null;
let apiPieza = null;
let clienteReal = null;

// Proporciona un mecanismo de copia al portapapeles con alternativa para entornos web.
function crearPortapapelesPorDefecto() {
  return {
    async escribir(texto) {
      if (
        typeof navigator !== 'undefined' &&
        navigator?.clipboard &&
        typeof navigator.clipboard.writeText === 'function'
      ) {
        try {
          await navigator.clipboard.writeText(texto);
          return;
        } catch {
          // Intentar el mecanismo alternativo si falla writeText.
        }
      }

      if (
        typeof document !== 'undefined' &&
        typeof document.createElement === 'function' &&
        typeof document.execCommand === 'function'
      ) {
        try {
          const areaTemporal = document.createElement('textarea');
          areaTemporal.value = String(texto ?? '');
          areaTemporal.setAttribute('readonly', '');
          areaTemporal.style.position = 'fixed';
          areaTemporal.style.opacity = '0';
          areaTemporal.style.left = '-9999px';

          const contenedor = document.body || document.documentElement;
          if (contenedor && typeof contenedor.appendChild === 'function') {
            contenedor.appendChild(areaTemporal);
            areaTemporal.focus?.();
            areaTemporal.select?.();
            const exito = document.execCommand('copy');
            if (typeof areaTemporal.remove === 'function') {
              areaTemporal.remove();
            } else if (areaTemporal.parentNode) {
              areaTemporal.parentNode.removeChild(areaTemporal);
            }
            if (exito) {
              return;
            }
          }
        } catch {
          // Se rechaza a continuación si falla la alternativa.
        }
      }

      throw new Error('portapapeles_no_disponible');
    }
  };
}

// Inicializa la pieza Generar creando su controlador y registrando el proveedor en el núcleo.
export async function iniciar(api, opciones = {}) {
  apiPieza = api;
  clienteReal = opciones.cliente ?? crearCliente(opciones.clienteOpciones);

  const portapapeles =
    opciones.portapapeles ??
    api?.portapapeles ??
    crearPortapapelesPorDefecto();

  const fijarRuta =
    opciones.fijarRuta ??
    (api?.navegacion?.fijarRuta
      ? (a, b) => (b !== undefined ? api.navegacion.fijarRuta(a, b) : api.navegacion.fijarRuta('generar', a))
      : undefined);

  const propias = opciones.propias ?? api?.propias;

  controlador = crearControladorGenerar({
    cliente: clienteReal,
    propias,
    azar: opciones.azar,
    ahora: opciones.ahora,
    esperar: opciones.esperar,
    tiempoCampanaMs: opciones.tiempoCampanaMs,
    portapapeles,
    navegar: opciones.navegar ?? api?.navegar,
    fijarRuta
  });

  api?.registrarProveedor?.('generar', 1, {
    montar,
    generarPaquete
  });

  return controlador;
}

// Monta la vista correspondiente a la subruta en el elemento contenedor.
export function montar(raiz, ctx) {
  const sub = ctx?.parametros?.()?.sub ?? '';
  // «‹ Volver» de la barra de la app (decisión 142): primero un paso atrás dentro de Generar; en la portada, la pantalla anterior.
  const bajaVolver = ctx?.registrarVolver?.(() => controlador?.volverUnPaso?.() === true);
  const pantalla = dibujar(sub, raiz, ctx, controlador);
  return {
    ...pantalla,
    desmontar() {
      if (typeof bajaVolver === 'function') bajaVolver();
      pantalla?.desmontar?.();
    }
  };
}

// Genera un paquete de misión cumpliendo el contrato generar@1.
export async function generarPaquete(peticion) {
  const clienteActivo = clienteReal ?? crearCliente();
  return clienteActivo.generar(peticion);
}

// Construye la petición para generar campaña (A9b1) o la solicitud para redactar textos (A9b2).
export function peticionCampana(arg1, arg2) {
  if (arg1?.formato === 'deshero_redaccion_informe' || typeof arg2 === 'number' || arg2 === 'campana') {
    return peticionCampanaRedactor(arg1, arg2);
  }
  return peticionCampanaGenerar(arg1, arg2);
}

export {
  crearControladorGenerar,
  crearControladorRedactor,
  crearCliente,
  ErrorGenerar,
  valoresCampana,
  validarCampana,
  peticionCampanaRedactor,
  peticionCampanaGenerar,
  revisarTexto,
  piezasDe,
  resumenCampanaDe,
  sondeoCampanaTrabajo,
  cancelarCampanaTrabajo,
  guardarCampanaTrabajo
};
