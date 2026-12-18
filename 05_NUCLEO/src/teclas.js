// Teclado global de la app (10/12/2026, pedido del usuario):
//   Intro = continuar / aceptar      Esc = volver atrás / cancelar / cerrar
//   Espacio (18/12/2026, decisión: «Espacio siempre continúa») = igual que Intro, pero SIEMPRE: aunque el foco
//   esté en otro botón (Registro, Mover...) no lo vuelve a pulsar; pulsa el «Continuar» de la zona. Si no hay uno claro, no hace
//   nada (ni repite el último botón ni desplaza la página). Casillas, opciones, deslizadores y desplegables siguen con su Espacio.
// Se escucha en la VENTANA (fase de burbuja), así que llega DESPUÉS que cualquier tecla que ya maneje una pantalla
// (documento o elementos). Si esa pantalla la ha usado (preventDefault), aquí no se hace nada: lo que ya existe manda.
// Tampoco se hace nada cuando:
//   · hay Ctrl/Alt/Meta/Mayús pulsadas, se está componiendo texto (IME) o la tecla se mantiene pulsada (Intro repetido);
//   · Intro: el foco está en un campo de texto, un desplegable, un enlace o en un botón de la zona activa (Intro ya lo pulsa el navegador);
//   · Esc: el foco está en un desplegable;
//   · algún antepasado del foco tiene data-teclas="propias" (una pantalla que quiera quedarse con las teclas);
//   · no hay UN botón claro que pulsar (si hay dos «Continuar», no se adivina: no se pulsa ninguno).
// Qué se pulsa:
//   · Zona activa = la última ventana modal visible ([aria-modal="true"], [role="dialog"], [role="alertdialog"]); si no hay, la página.
//   · Intro: el botón marcado con data-tecla="intro"; si no, el de «continuar» de la zona (por data-accion o por su texto).
//   · Esc en una ventana: su botón de cancelar / cerrar / volver. Esc sin ventana: el «Volver» de la barra de arriba o, si no
//     está, el único botón de volver de la pantalla.

const ACCIONES_CONTINUAR = /^(continuar|continuar-escena|momento-continuar|aceptar|confirmar|siguiente|seguir|entendido|cerrar-retorno)(-|$)/;
const TEXTOS_CONTINUAR = /^(continuar|aceptar|confirmar|siguiente|seguir adelante|vale|entendido|de acuerdo|listo|hecho|ok|empezar)\b/;
const ACCIONES_VOLVER_VENTANA = /^(cancelar|cerrar|volver|atras|salir-ventana)(-|$)/;
const TEXTOS_VOLVER_VENTANA = /^(cancelar|cerrar|volver|atrás|atras|seguir jugando|no\b|×|✕)/;
const SELECTOR_VOLVER_PAGINA = [
    '[data-accion="volver"]', '[data-accion^="volver-"]', '[data-accion="cambiar-juego"]',
    '[data-basedatos="volver"]', '[data-campana-accion="volver"]', '[data-tecla="esc"]'
].join(',');
const SELECTOR_BOTONES = 'button, [role="button"], input[type="button"], input[type="submit"]';
const SELECTOR_VENTANAS = '[aria-modal="true"], [role="dialog"], [role="alertdialog"]';

function texto(el) {
    return String(el?.textContent ?? el?.value ?? '')
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/^[^\p{L}\p{N}×✕]+/u, '')
        .toLowerCase();
}

function visible(el) {
    if (!el || el.isConnected === false) return false;
    if (el.closest?.('[hidden], [inert], [aria-hidden="true"]')) return false;
    if (typeof el.getClientRects === 'function') {
        try { if (el.getClientRects().length === 0) return false; } catch { /* sin medidas: se da por visible */ }
    }
    return true;
}

function activo(el) {
    return visible(el) && !el.disabled && !el.hasAttribute?.('disabled') && el.getAttribute?.('aria-disabled') !== 'true';
}

function lista(raiz, selector) {
    try { return Array.from(raiz?.querySelectorAll?.(selector) ?? []); } catch { return []; }
}

/** La ventana modal que está encima (la última visible en el documento), o null. */
export function zonaActiva(documento) {
    const ventanas = lista(documento, SELECTOR_VENTANAS)
        .filter((v) => v.getAttribute('aria-modal') !== 'false' && visible(v));
    return ventanas.at(-1) ?? null;
}

// Un solo botón claro; si hay varios con la misma función, ninguno (no se adivina).
function unico(candidatos) {
    const distintos = Array.from(new Set(candidatos));
    return distintos.length === 1 ? distintos[0] : null;
}

function elegir(botones, accionRe, textoRe, marca) {
    const marcados = botones.filter((b) => (b.getAttribute?.('data-tecla') || '').split(/\s+/).includes(marca));
    if (marcados.length) return unico(marcados);
    const porAccion = botones.filter((b) => accionRe.test(b.getAttribute?.('data-accion') || ''));
    if (porAccion.length) return unico(porAccion);
    return unico(botones.filter((b) => textoRe.test(texto(b)) || textoRe.test(String(b.getAttribute?.('aria-label') || '').toLowerCase())));
}

export function botonContinuar(documento) {
    const zona = zonaActiva(documento) ?? documento.body ?? documento;
    return elegir(lista(zona, SELECTOR_BOTONES).filter(activo), ACCIONES_CONTINUAR, TEXTOS_CONTINUAR, 'intro');
}

export function botonVolver(documento) {
    const ventana = zonaActiva(documento);
    if (ventana) return elegir(lista(ventana, SELECTOR_BOTONES).filter(activo), ACCIONES_VOLVER_VENTANA, TEXTOS_VOLVER_VENTANA, 'esc');
    const barra = lista(documento, '[data-zona="navegacion"] [data-accion="volver"]').find(activo);
    if (barra) return barra;
    return unico(lista(documento, SELECTOR_VOLVER_PAGINA).filter(activo));
}

function esCampo(el) {
    const tag = String(el?.tagName || '').toLowerCase();
    if (tag === 'textarea' || tag === 'select') return true;
    if (el?.isContentEditable || el?.getAttribute?.('contenteditable') === 'true') return true;
    if (tag !== 'input') return false;
    const tipo = String(el.getAttribute?.('type') || 'text').toLowerCase();
    return !['button', 'submit', 'reset', 'checkbox', 'radio', 'range', 'color', 'file', 'image'].includes(tipo);
}

function esPulsable(el) {
    const tag = String(el?.tagName || '').toLowerCase();
    return tag === 'button' || tag === 'a' || tag === 'summary' || tag === 'input'
        || el?.getAttribute?.('role') === 'button' || el?.getAttribute?.('role') === 'tab' || el?.getAttribute?.('role') === 'link';
}

function esTeclaEspacio(evento) {
    return evento?.key === ' ' || evento?.key === 'Spacebar' || evento?.code === 'Space' || evento?.keyCode === 32;
}

// Espacio es de la app salvo donde escribe o marca algo: campos de texto, desplegables, casillas, opciones, deslizadores,
// <summary> y pantallas con data-teclas="propias".
function espacioEsNuestro(foco) {
    if (foco?.closest?.('[data-teclas="propias"]')) return false;
    if (esCampo(foco)) return false;
    const tag = String(foco?.tagName || '').toLowerCase();
    if (tag === 'summary') return false;
    if (tag === 'input' && ['checkbox', 'radio', 'range', 'color', 'file'].includes(String(foco.getAttribute?.('type') || '').toLowerCase())) return false;
    const rol = foco?.getAttribute?.('role');
    return !['checkbox', 'radio', 'switch', 'slider', 'option', 'combobox', 'textbox', 'spinbutton'].includes(rol);
}

/** ¿Este Espacio lo consume la app (aunque no haya botón que pulsar)? También cuando ya lo usó una pantalla (p. ej. cerrar la
 *  tirada de dados): así el keyup no vuelve a pulsar el botón con foco. Exportado para las pruebas. */
export function espacioConsumido(evento, documento) {
    if (!evento || !esTeclaEspacio(evento)) return false;
    if (evento.ctrlKey || evento.altKey || evento.metaKey || evento.shiftKey || evento.isComposing) return false;
    const foco = evento.target && evento.target.nodeType === 1 ? evento.target : documento.activeElement;
    return espacioEsNuestro(foco);
}

/** Decide qué hacer con una tecla. Devuelve el botón a pulsar o null. Exportado para las pruebas. */
export function botonParaTecla(evento, documento) {
    if (!evento || evento.defaultPrevented) return null;
    if (evento.ctrlKey || evento.altKey || evento.metaKey || evento.shiftKey || evento.isComposing) return null;
    const tecla = evento.key || evento.code;
    const esIntro = tecla === 'Enter' || tecla === 'NumpadEnter' || evento.keyCode === 13;
    const esEsc = tecla === 'Escape' || tecla === 'Esc' || evento.keyCode === 27;
    const esEspacio = esTeclaEspacio(evento);
    if (!esIntro && !esEsc && !esEspacio) return null;
    const foco = evento.target && evento.target.nodeType === 1 ? evento.target : documento.activeElement;
    if (foco?.closest?.('[data-teclas="propias"]')) return null;
    const tag = String(foco?.tagName || '').toLowerCase();
    if (esEspacio) {
        if (evento.repeat || !espacioEsNuestro(foco)) return null;
        return botonContinuar(documento);
    }
    if (esIntro) {
        if (evento.repeat) return null;
        if (esCampo(foco)) return null;
        if (esPulsable(foco) && foco !== documento.body) {
            // Intro sobre un botón lo pulsa el navegador. Solo se corrige si el foco se quedó DETRÁS de una ventana abierta.
            const ventana = zonaActiva(documento);
            if (!ventana || ventana.contains(foco)) return null;
        }
        return botonContinuar(documento);
    }
    if (tag === 'select') return null;
    return botonVolver(documento);
}

/** Instala Intro/Esc en toda la app. Devuelve la función para quitarlo. */
export function instalarTeclas({ ventana, documento } = {}) {
    const doc = documento ?? ventana?.document;
    const destino = ventana ?? doc;
    if (!doc || typeof destino?.addEventListener !== 'function') return () => {};
    // Espacio: el navegador pulsa el botón con foco al SOLTAR la tecla, así que si la app se quedó con el Espacio
    // también se anula su keyup (si no, Espacio continuaría y además repetiría el último botón tocado).
    let espacioTomado = false;
    const alTeclado = (evento) => {
        let boton = null;
        try { boton = botonParaTecla(evento, doc); } catch { boton = null; }
        let consumido = false;
        try { consumido = espacioConsumido(evento, doc); } catch { consumido = false; }
        if (consumido) { espacioTomado = true; evento.preventDefault?.(); }
        if (!boton) return;
        evento.preventDefault?.();
        boton.click?.();
    };
    const alSoltar = (evento) => {
        if (!esTeclaEspacio(evento) || !espacioTomado) return;
        espacioTomado = false;
        evento.preventDefault?.();
    };
    destino.addEventListener('keydown', alTeclado);
    destino.addEventListener('keyup', alSoltar);
    return () => { destino.removeEventListener('keydown', alTeclado); destino.removeEventListener('keyup', alSoltar); };
}
