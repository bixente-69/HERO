// Ficha de una entrada: miniatura, etiquetas, datos legibles, carta y acciones (editar, borrar en dos pasos, copiar).
import { nombreDeExpansion } from '../logica/etiquetas.js';
import { el, miniatura, urlCatalogo, valorLegible } from './dom.js';
import { filasDeFicha } from './filas_ficha.js';
import { TX } from './textos.js';
import { destinatariosDe, destinatariosSonHabituales } from '../logica/destinatarios.js';
import { CATALOGOS_CON_CARTA, panelImpresion } from './impresion_vista.js';
import { esCartaPropia } from '../../05_NUCLEO/src/imagenes_propias.js';
import { crearSeccionImagenes } from './imagen_vista.js';

const CIFRAS = [['movimiento', 'Movimiento'], ['ataque', 'Ataque'], ['defensa', 'Defensa'], ['cuerpo', 'Cuerpo'], ['mente', 'Mente']];

// Carta: la imagen del catálogo o, si no hay y hay cifras, un recuadro sencillo con ellas.
function cartaDe(doc, entrada) {
  const url = urlCatalogo(entrada.carta);
  if (url) return el(doc, 'img', { class: 'bd-carta', src: url, alt: TX.carta, 'data-basedatos': 'carta' });
  const stats = entrada.stats;
  if (stats && typeof stats === 'object') {
    return el(doc, 'dl', { class: 'bd-cifras', 'data-basedatos': 'cifras' },
      CIFRAS.filter(([k]) => stats[k] !== undefined && stats[k] !== null)
        .map(([k, t]) => el(doc, 'div', { class: 'bd-cifra' }, el(doc, 'dt', { texto: t }), el(doc, 'dd', { texto: valorLegible(stats[k]) }))));
  }
  return el(doc, 'p', { class: 'bd-sub', texto: TX.sinCarta });
}

export function vistaFicha(doc, controlador, deps = {}) {
  const cuerpo = el(doc, 'div', { class: 'bd-ficha' });
  const nodo = el(doc, 'div', { class: 'bd-pantalla', 'data-basedatos': 'ficha' }, cuerpo);
  const imagenes = crearSeccionImagenes(doc, controlador, deps?.navegador);
  let botonCarta = null;
  let estadoActual = null;
  const cerrarVisor = () => { controlador.cerrarVisor(); botonCarta?.focus?.(); };
  doc.addEventListener?.('keydown', (ev) => { if (ev.key === 'Escape' && estadoActual?.visorAbierto) { ev.preventDefault?.(); cerrarVisor(); } });

  function actualizar(estado) {
    estadoActual = estado;
    const e = estado.entradaSeleccionada;
    if (!e) { cuerpo.replaceChildren(); nodo.replaceChildren(cuerpo); return; }
    const mia = e._capa === 'usuario';
    const activo = estado.catalogos.find((c) => c.id === estado.catalogoActivo);
    const editable = activo?.editable !== false;
    const aj = activo?.ayuda_jugador ?? {}; // nombres y explicaciones para jugadores (si el catálogo los trae)
    const confirmando = estado.borrandoId === e.id;
    const acciones = [el(doc, 'button', { type: 'button', class: 'bd-boton', 'data-basedatos': 'volver', texto: TX.volverAListado, onclick: () => controlador.cerrarFicha() })];
    // «Editar» sale SIEMPRE (también en lo del juego): en lo tuyo cambia la entrada; en lo del juego abre una copia tuya
    // (el controlador ya lo hace en `iniciarEdicion`) y una nota lo explica. Así datos y miniatura se pueden cambiar en cualquier ficha.
    if (editable && !confirmando) {
      acciones.push(el(doc, 'button', { type: 'button', class: 'bd-boton bd-primario', 'data-basedatos': 'editar', texto: TX.editar, onclick: () => controlador.iniciarEdicion(e.id) }));
    }
    if (editable && mia && !confirmando) {
      acciones.push(el(doc, 'button', { type: 'button', class: 'bd-boton bd-peligro', 'data-basedatos': 'borrar', texto: TX.borrar, onclick: () => controlador.pedirBorrar(e.id) }));
    }
    if (editable && mia && confirmando) {
      acciones.push(el(doc, 'button', { type: 'button', class: 'bd-boton bd-peligro', 'data-basedatos': 'confirmar-borrar', texto: TX.borrarDeVerdad, onclick: () => controlador.confirmarBorrar() }));
      acciones.push(el(doc, 'button', { type: 'button', class: 'bd-boton', 'data-basedatos': 'cancelar-borrar', texto: TX.noCancelar, onclick: () => controlador.cancelarBorrar() }));
    }
    if (estado.hayAnterior) {
      acciones.push(el(doc, 'button', { type: 'button', class: 'bd-boton', 'data-basedatos': 'deshacer', texto: TX.deshacer, onclick: () => controlador.deshacer() }));
    }
    const carta = deps.cartas?.cartaDe?.(e, { catalogo: estado.catalogoActivo }) ?? null;
    if (carta) acciones.push(el(doc, 'button', { type: 'button', class: 'bd-boton', 'data-basedatos': 'imprimir', texto: TX.imprimir, onclick: () => controlador.abrirImpresion('ficha') }));
    if (carta?.clase === 'generada') acciones.push(el(doc, 'button', { type: 'button', class: 'bd-boton', 'data-basedatos': 'guardar-imagen',
      disabled: estado.imagenCarta?.guardando, texto: TX.guardarImagen, onclick: () => controlador.guardarComoImagen({ documento: doc, origen: globalThis.location?.origin, urlMiniatura: urlCatalogo, urlCarta: urlCatalogo }) }));
    if (carta?.congelada && mia) acciones.push(el(doc, 'button', { type: 'button', class: 'bd-boton', 'data-basedatos': 'quitar-imagen',
      disabled: estado.imagenCarta?.guardando, texto: TX.quitarImagen, onclick: () => controlador.quitarImagenGuardada() }));
    let bloqueCarta = cartaDe(doc, e);
    if (carta) {
      const dibujo = deps.cartas.dibujarCarta(doc, carta, { urlMiniatura: urlCatalogo, urlCarta: urlCatalogo, formato: deps.cartas.formato?.() });
      botonCarta = el(doc, 'button', { type: 'button', class: 'bd-carta-boton', 'data-basedatos': 'abrir-visor',
        'aria-label': TX.carta, onclick: () => controlador.abrirVisor() }, dibujo);
      const sello = (carta.propia || esCartaPropia(carta.ruta) || Boolean(e._propias?.carta))
        ? TX.cartaTuya
        : (carta.congelada ? TX.cartaGuardada : (carta.clase === 'real' ? TX.cartaJuego : TX.cartaGenerada));
      bloqueCarta = el(doc, 'div', { class: 'bd-carta-con-sello' }, botonCarta,
        el(doc, 'span', { class: 'bd-etiqueta', 'data-basedatos': 'carta-sello', texto: sello }));
    } else if (esCartaPropia(e.carta) || Boolean(e._propias?.carta)) {
      bloqueCarta = el(doc, 'div', { class: 'bd-carta-con-sello' }, bloqueCarta,
        el(doc, 'span', { class: 'bd-etiqueta', 'data-basedatos': 'carta-sello', texto: TX.cartaTuya }));
    }
    const regla = activo?.destinatarios_por_defecto ?? estado.meta?.destinatarios_por_defecto;
    const mostrarDestinatarios = ['hechizos', 'equipo'].includes(estado.catalogoActivo) && regla;
    // Solo lo que le importa a un jugador, con sus nombres (filas_ficha.js); «Para quién» se añade aparte.
    const filasDatos = filasDeFicha(e, { catalogo: estado.catalogoActivo, ayudaJugador: aj, nombreDe: deps.nombreDe })
      .map((f) => [el(doc, 'dt', { texto: f.etiqueta, title: f.ayuda || null }), el(doc, 'dd', { texto: f.valor })]);
    if (mostrarDestinatarios) {
      const habituales = destinatariosSonHabituales(e);
      const valor = valorLegible(destinatariosDe(e, regla), aj.destinatarios?.opciones);
      filasDatos.push([el(doc, 'dt', { texto: aj.destinatarios?.etiqueta ?? TX.paraQuien, title: aj.destinatarios?.ayuda || TX.ayudaDestinatarios }),
        el(doc, 'dd', { texto: `${valor}${habituales ? ` ${TX.habitual}` : ''}`, title: aj.destinatarios?.ayuda || TX.ayudaDestinatarios, 'data-basedatos': 'destinatarios' })]);
    }
    cuerpo.replaceChildren(...[
      el(doc, 'div', { class: 'bd-ficha-cabecera' }, miniatura(doc, e, 'bd-mini bd-mini-grande'),
        el(doc, 'div', {}, el(doc, 'h2', { class: 'bd-titulo', texto: e.nombre || TX.sinNombre }),
          el(doc, 'p', { class: 'bd-etiquetas' },
            el(doc, 'span', { class: 'bd-etiqueta', texto: nombreDeExpansion(e._expansion) }),
            ...(e._juegos ?? []).map((j) => el(doc, 'span', { class: 'bd-etiqueta', texto: j === 'herodes' ? 'Herodes' : 'DesHero' })),
            mia ? el(doc, 'span', { class: 'bd-etiqueta bd-mia', texto: TX.mia }) : null))),
      el(doc, 'div', { class: 'bd-acciones' }, acciones),
      confirmando ? el(doc, 'p', { class: 'bd-franja', role: 'alert', texto: TX.pedirBorrar }) : null,
      editable && !mia ? el(doc, 'p', { class: 'bd-sub', 'data-basedatos': 'nota-kit', texto: TX.notaEditarKit }) : null,
      bloqueCarta,
      estado.imagenCarta?.error ? el(doc, 'p', { class: 'bd-franja', role: 'alert', texto: estado.imagenCarta.error }) : null,
      estado.imagenCarta?.resultado ? el(doc, 'p', { class: 'bd-correcto', role: 'status', 'data-basedatos': 'imagen-resultado' },
        estado.imagenCarta.resultado, estado.imagenCarta.url ? [' ', el(doc, 'a', { 'data-basedatos': 'abrir-imagen', target: '_blank', rel: 'noopener', href: estado.imagenCarta.url, texto: TX.abrirImagen })] : null) : null,
      panelImpresion(doc, estado, controlador, deps, 'ficha'),
      imagenes.actualizar(estado),
      el(doc, 'dl', { class: 'bd-datos', 'data-basedatos': 'datos' }, filasDatos),
    ].filter(Boolean));
    const visor = estado.visorAbierto && carta ? el(doc, 'div', { class: 'bd-visor', 'data-basedatos': 'visor', role: 'dialog', 'aria-modal': 'true',
      onclick: (ev) => { if (ev.target === ev.currentTarget) cerrarVisor(); } },
      el(doc, 'button', { type: 'button', class: 'bd-boton bd-visor-cerrar', 'data-basedatos': 'cerrar-visor', texto: TX.cerrar, onclick: cerrarVisor }),
      el(doc, 'div', { class: 'bd-visor-carta' }, deps.cartas.dibujarCarta(doc, carta, { urlMiniatura: urlCatalogo, urlCarta: urlCatalogo, formato: deps.cartas.formato?.() }))) : null;
    nodo.replaceChildren(...(visor ? [cuerpo, visor] : [cuerpo]));
  }
  return { nodo, actualizar };
}
