// Formulario generado desde el esquema del catálogo. Los campos se construyen cuando cambia su ESTRUCTURA (campos activos,
// filas de las listas); mientras se teclea solo se repintan errores y botones, para no perder el foco.
import { el, humanizar } from './dom.js';
import { aplicacionEnApp } from '../logica/aplicacion.js';
import { crearCampo } from './campo_vista.js';
import { crearControlMiniatura } from './miniatura_vista.js';
import { TX } from './textos.js';

// Clave que cambia solo cuando hay que reconstruir los campos.
function estructuraDe(estado) {
  const activos = estado.camposActivos ?? [];
  return JSON.stringify([
    estado.modoFormulario, estado.entradaSeleccionada?.id ?? null, activos.map((c) => c.ruta),
    activos.filter((c) => c.tipo === 'lista' && !(c.enumeracion?.length)).map((c) => (estado.valores?.[c.ruta] ?? []).length),
  ]);
}

export function vistaFormulario(doc, controlador, deps) {
  const titulo = el(doc, 'h2', { class: 'bd-titulo', 'data-basedatos': 'titulo-formulario' });
  const mini = crearControlMiniatura(doc, controlador, deps?.navegador);
  const zonaObligatorios = el(doc, 'div', { class: 'bd-campos', 'data-basedatos': 'campos-obligatorios' });
  const resumenMas = el(doc, 'summary', { texto: TX.masCampos });
  const zonaMas = el(doc, 'div', { class: 'bd-campos' });
  const mas = el(doc, 'details', { class: 'bd-mas', 'data-basedatos': 'mas-campos' }, resumenMas, zonaMas);
  const franja = el(doc, 'p', { class: 'bd-franja', role: 'alert', hidden: true, 'data-basedatos': 'franja' });
  const aplicacion = el(doc, 'p', { class: 'bd-aplicacion', role: 'status', hidden: true, 'data-basedatos': 'aplicacion' });
  const correcto = el(doc, 'p', { class: 'bd-correcto', role: 'status', hidden: true, 'data-basedatos': 'correcto', texto: `✓ ${TX.todoCorrecto}` });
  const comprobar = el(doc, 'button', { type: 'button', class: 'bd-boton', 'data-basedatos': 'validar', onclick: () => controlador.validar() });
  const guardar = el(doc, 'button', { type: 'button', class: 'bd-boton bd-primario', 'data-basedatos': 'guardar', onclick: () => controlador.guardar() });
  const cancelar = el(doc, 'button', { type: 'button', class: 'bd-boton', 'data-basedatos': 'cancelar', texto: TX.cancelar, onclick: () => controlador.cerrarFormulario() });
  const pie = el(doc, 'div', { class: 'bd-pie', 'data-basedatos': 'pie' }, comprobar, guardar, cancelar);
  const nodo = el(doc, 'div', { class: 'bd-pantalla bd-formulario', 'data-basedatos': 'formulario' }, titulo, mini.nodo, franja, aplicacion, zonaObligatorios, mas, correcto, pie);

  let clave = null;
  let campos = [];

  function construir(estado) {
    const visibles = (estado.camposActivos ?? []).filter((c) => !c.oculto);
    campos = visibles.map((campo) => ({ campo, ...crearCampo(doc, campo, estado, controlador, deps) }));
    zonaObligatorios.replaceChildren(...campos.filter((x) => x.campo.obligatorio).map((x) => x.nodo));
    const resto = campos.filter((x) => !x.campo.obligatorio);
    zonaMas.replaceChildren(...resto.map((x) => x.nodo));
    mas.hidden = resto.length === 0;
    if (resto.some((x) => (estado.errores?.[x.campo.ruta] ?? []).length)) mas.open = true;
  }

  function actualizar(estado) {
    const nueva = estructuraDe(estado);
    if (nueva !== clave) { clave = nueva; construir(estado); }
    const catalogo = humanizar(estado.catalogoActivo);
    const copiaDe = estado.modoFormulario === 'nueva' && estado.base ? (estado.base.nombre ?? estado.base.id) : null;
    titulo.textContent = copiaDe ? TX.editarCopia(copiaDe)
      : estado.modoFormulario === 'editar' ? `${TX.editar} · ${catalogo}` : `${TX.anadir} · ${catalogo}`;
    mini.actualizar(estado);
    campos.forEach((x) => x.pintarErrores(estado));
    // «La app la aplica sola» / «Solo texto»: sale de una regla del catálogo (dato) y se actualiza al teclear.
    const regla = (estado.catalogos ?? []).find((c) => c.id === estado.catalogoActivo)?.aplicacion_en_app;
    const ap = aplicacionEnApp(regla, estado.valores);
    aplicacion.hidden = !ap;
    aplicacion.textContent = ap ? `${ap.aplica ? '✔ ' : 'ℹ '}${ap.frase}` : '';
    aplicacion.setAttribute('data-aplica', ap ? String(ap.aplica) : '');
    const general = estado.errores?.general ?? [];
    const textoGeneral = [...general.map((x) => x.frase ?? x.mensaje), estado.error].filter(Boolean).join(' ');
    franja.hidden = !textoGeneral;
    franja.textContent = textoGeneral;
    correcto.hidden = estado.valido !== true;
    const ocupado = Boolean(estado.guardando || estado.validando || estado.subiendoMiniatura);
    comprobar.disabled = ocupado;
    guardar.disabled = ocupado;
    comprobar.textContent = estado.validando ? TX.validando : TX.comprobar;
    guardar.textContent = estado.guardando ? TX.guardando : TX.guardar;
    // Una pieza nueva sin imagen queda como «pendiente» (el esquema exige ese estado y el usuario no lo ve).
    const trae = (estado.campos ?? []).some((c) => c.ruta === 'miniatura_estado');
    if (trae && estado.modoFormulario === 'nueva' && !estado.valores?.miniatura_estado) {
      controlador.cambiarCampo('miniatura_estado', 'pendiente');
    }
  }
  return { nodo, actualizar };
}
