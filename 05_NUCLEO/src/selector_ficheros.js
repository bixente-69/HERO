/**
 * selector_ficheros.js - Componente de selección e importación de ficheros para DesHero (A8e).
 * DOM estándar sin frameworks.
 */

import { nombreLegible as nombreLegiblePorDefecto } from './nombres.js';

function formatearFecha(entrada) {
  if (typeof entrada?.fecha === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(entrada.fecha)) {
    const [anio, mes, dia] = entrada.fecha.split('-');
    return `${dia}/${mes}/${anio}`;
  }
  if (entrada?.modificado != null) {
    const d = new Date(entrada.modificado);
    if (!Number.isNaN(d.getTime())) {
      const dia = String(d.getDate()).padStart(2, '0');
      const mes = String(d.getMonth() + 1).padStart(2, '0');
      const anio = d.getFullYear();
      return `${dia}/${mes}/${anio}`;
    }
  }
  return '';
}

// Los estilos del selector viven en su propio archivo (estilo.css del núcleo tiene tope de longitud, A5):
// se enlazan una sola vez, la primera vez que se dibuja un selector. Sin estilos, la lista sigue funcionando.
function asegurarEstilos(doc) {
  try {
    const cabeza = doc?.head;
    if (!cabeza || typeof doc.createElement !== 'function') return;
    if (typeof doc.getElementById === 'function' && doc.getElementById('ficheros-estilo')) return;
    const enlace = doc.createElement('link');
    enlace.setAttribute('rel', 'stylesheet');
    enlace.setAttribute('id', 'ficheros-estilo');
    enlace.setAttribute('href', new URL('../ficheros.css', import.meta.url).href);
    cabeza.append(enlace);
  } catch { /* nada: solo es el aspecto */ }
}

export function crearSelector(gestor, { documento } = {}) {
  const nombreLegible = gestor?.nombreLegible ?? nombreLegiblePorDefecto;

  return function dibujarSelector(contenedor, opciones = {}) {
    const doc = documento ?? contenedor?.ownerDocument ?? globalThis.document;
    asegurarEstilos(doc);
    let desmontado = false;
    // null significa que la persona todavía no ha decidido: entonces manda N ≤ 3.
    let listaAbiertaElegida = null;

    const {
      clase,
      titulo,
      resumir = (c, d) => ({ titulo: nombreLegible(c, d), detalle: '' }),
      alElegir = () => {},
      alCambiarEstado = () => {},
      conBuscarOtro = true,
      conBorrar = false,
      campoArchivo = null // valor de data-campo para el <input type="file"> de «Buscar otro archivo…» (compatibilidad con bots y pantallas antiguas)
    } = opciones;

    const crear = (tag, texto) => {
      const el = doc.createElement(tag);
      if (texto !== undefined) el.textContent = texto;
      return el;
    };

    const avisoEl = crear('div');
    avisoEl.setAttribute('data-ficheros', 'aviso');
    avisoEl.setAttribute('role', 'status');
    avisoEl.className = 'ficheros-aviso';

    function mostrarAviso(error) {
      const mensaje = error?.message || String(error || 'Error desconocido.');
      avisoEl.textContent = mensaje;
    }

    function limpiarAviso() {
      avisoEl.textContent = '';
    }

    async function bajarFichero(nombre, contenido) {
      if (typeof gestor?.bajar === 'function') {
        gestor.bajar(nombre, contenido);
        return;
      }
      const enlace = doc.createElement('a');
      enlace.setAttribute('download', nombre);
      if (globalThis.URL?.createObjectURL && typeof Blob !== 'undefined') {
        const blob = new Blob([contenido], { type: 'application/json' });
        const url = globalThis.URL.createObjectURL(blob);
        enlace.setAttribute('href', url);
        enlace.click();
        setTimeout(() => {
          try { globalThis.URL?.revokeObjectURL?.(url); } catch {}
        }, 1000);
      } else {
        enlace.setAttribute('href', 'data:application/json;charset=utf-8,' + encodeURIComponent(contenido));
        enlace.click();
      }
    }

    async function actualizar() {
      if (desmontado || !contenedor) return;

      let est = { modo: 'sin_elegir', etiqueta: 'sin elegir', puedeElegirCarpeta: false, permiso: null };
      try {
        if (typeof gestor?.estado === 'function') {
          est = await gestor.estado();
        }
      } catch (err) {
        mostrarAviso(err);
      }
      if (desmontado) return;

      const hijos = [];
      hijos.push(avisoEl);

      if (titulo) {
        const tit = crear('h3', titulo);
        tit.className = 'ficheros-titulo-seccion';
        hijos.push(tit);
      }

      // 1. Línea de estado
      const estadoLinea = crear('div');
      estadoLinea.setAttribute('data-ficheros', 'estado');
      estadoLinea.className = 'ficheros-estado';

      let textoEstado = 'Todavía no has elegido dónde guardar';
      if (est.modo === 'disco') {
        textoEstado = `Guardando en: ${est.etiqueta}`;
      } else if (est.modo === 'interno') {
        textoEstado = 'Guardando en: dentro de la app';
      } else if (est.modo === 'servidor') {
        textoEstado = `Guardando en: ${est.etiqueta}${est.ruta ? ` (${est.ruta})` : ''}`;
      } else if (est.modo === 'servidor_caido') {
        textoEstado = `Guardando en: ${est.etiqueta}. DesHero no responde ahora: ábrelo de nuevo para guardar.`;
      }

      const estadoTexto = crear('span', textoEstado + ' ');
      estadoTexto.className = 'ficheros-estado-texto';
      estadoLinea.append(estadoTexto);

      if (est.modo !== 'servidor' && est.modo !== 'servidor_caido') {
        const btnCambiar = crear('button', 'Cambiar');
        btnCambiar.type = 'button';
        btnCambiar.setAttribute('data-ficheros-accion', 'cambiar');
        btnCambiar.className = 'ficheros-boton';
        btnCambiar.addEventListener('click', async () => {
          limpiarAviso();
          try {
            await gestor.olvidar();
            await actualizar();
            await alCambiarEstado(await gestor.estado());
          } catch (err) {
            mostrarAviso(err);
          }
        });
        estadoLinea.append(btnCambiar);
      }
      hijos.push(estadoLinea);

      // 2. Si el modo es sin_elegir
      if (est.modo === 'sin_elegir') {
        const panelElegir = crear('div');
        panelElegir.setAttribute('data-ficheros', 'elegir');
        panelElegir.className = 'ficheros-elegir';

        const pregunta = crear('p', '¿Dónde guardo tus misiones, personajes y partidas?');
        pregunta.className = 'ficheros-pregunta';
        const sugerencia = crear('p', 'Te propongo la carpeta DESHERO APP: la crea el doble clic en D:.');
        sugerencia.className = 'ficheros-sugerencia';
        panelElegir.append(pregunta, sugerencia);

        const contenedorBotones = crear('div');
        contenedorBotones.className = 'ficheros-elegir-botones';

        if (est.puedeElegirCarpeta) {
          const btnElegirCarpeta = crear('button', 'Elegir carpeta…');
          btnElegirCarpeta.type = 'button';
          btnElegirCarpeta.setAttribute('data-ficheros-accion', 'elegir-carpeta');
          btnElegirCarpeta.className = 'ficheros-boton';
          btnElegirCarpeta.addEventListener('click', async () => {
            limpiarAviso();
            try {
              const res = await gestor.elegirCarpeta();
              if (res) {
                await actualizar();
                await alCambiarEstado(await gestor.estado());
              }
            } catch (err) {
              mostrarAviso(err);
            }
          });
          contenedorBotones.append(btnElegirCarpeta);
        } else {
          const fraseNoDeja = crear('p', 'Este aparato no deja elegir carpeta: se guardará dentro de la app.');
          fraseNoDeja.className = 'ficheros-no-deja';
          panelElegir.append(fraseNoDeja);
        }

        const btnUsarInterno = crear('button', 'Guardar dentro de la app');
        btnUsarInterno.type = 'button';
        btnUsarInterno.setAttribute('data-ficheros-accion', 'usar-interno');
        btnUsarInterno.className = 'ficheros-boton';
        btnUsarInterno.addEventListener('click', async () => {
          limpiarAviso();
          try {
            await gestor.usarInterno();
            await actualizar();
            await alCambiarEstado(await gestor.estado());
          } catch (err) {
            mostrarAviso(err);
          }
        });
        contenedorBotones.append(btnUsarInterno);
        panelElegir.append(contenedorBotones);
        hijos.push(panelElegir);
      }

      // 3. Si el permiso está pendiente
      if (est.permiso === 'pendiente') {
        const btnDarPermiso = crear('button', 'Dar permiso a la carpeta');
        btnDarPermiso.type = 'button';
        btnDarPermiso.setAttribute('data-ficheros-accion', 'dar-permiso');
        btnDarPermiso.className = 'ficheros-boton';
        btnDarPermiso.addEventListener('click', async () => {
          limpiarAviso();
          try {
            await gestor.darPermiso();
            await actualizar();
            await alCambiarEstado(await gestor.estado());
          } catch (err) {
            mostrarAviso(err);
          }
        });
        hijos.push(btnDarPermiso);
      }

      // 4. La lista (solo si modo !== 'sin_elegir')
      if (est.modo !== 'sin_elegir') {
        const listaEl = crear('ul');
        listaEl.setAttribute('data-ficheros', 'lista');
        listaEl.className = 'ficheros-lista';

        let entradas = [];
        try {
          if (clase && typeof gestor?.listar === 'function') {
            entradas = await gestor.listar(clase);
          }
        } catch (err) {
          mostrarAviso(err);
        }
        if (desmontado) return;

        if (entradas.length === 0) {
          const vacia = crear('li', 'No hay ficheros guardados todavía.');
          vacia.className = 'ficheros-vacia';
          listaEl.append(vacia);
        } else {
          for (const ent of entradas) {
            const fila = crear('li');
            fila.setAttribute('data-fichero', ent.fichero);
            fila.className = 'ficheros-fila';

            let textoLeido = null;
            let doc = null;
            let errorLectura = false;
            try {
              textoLeido = await gestor.leer(clase, ent.fichero);
              doc = JSON.parse(textoLeido);
            } catch {
              errorLectura = true;
            }
            if (desmontado) return;

            const infoDiv = crear('div');
            infoDiv.className = 'ficheros-info';

            const fechaTexto = formatearFecha(ent);

            if (errorLectura || !doc) {
              const errSpan = crear('span', 'No se puede leer este archivo');
              errSpan.className = 'ficheros-error-archivo';
              const fSpan = crear('span', ` (${fechaTexto})`);
              fSpan.className = 'ficheros-fecha';
              infoDiv.append(errSpan, fSpan);
            } else {
              let desc;
              try {
                desc = resumir(clase, doc) || {};
              } catch (error) {
                errorLectura = true;
                mostrarAviso(error);
              }

              if (errorLectura) {
                const errSpan = crear('span', 'No se puede leer este archivo');
                errSpan.className = 'ficheros-error-archivo';
                infoDiv.append(errSpan);
                if (fechaTexto) {
                  const fSpan = crear('span', ` (${fechaTexto})`);
                  fSpan.className = 'ficheros-fecha';
                  infoDiv.append(fSpan);
                }
                fila.append(infoDiv);
              } else {
              const titSpan = crear('span', desc.titulo || ent.fichero);
              titSpan.className = 'ficheros-titulo';
              infoDiv.append(titSpan);

              if (desc.detalle) {
                const detSpan = crear('span', ` · ${desc.detalle}`);
                detSpan.className = 'ficheros-detalle';
                infoDiv.append(detSpan);
              }

              if (fechaTexto) {
                const fSpan = crear('span', ` (${fechaTexto})`);
                fSpan.className = 'ficheros-fecha';
                infoDiv.append(fSpan);
              }
              }
            }
            if (infoDiv.parentNode !== fila) fila.append(infoDiv);

            const accionesDiv = crear('div');
            accionesDiv.className = 'ficheros-acciones';

            if (!errorLectura && doc) {
              const btnUsar = crear('button', 'Usar');
              btnUsar.type = 'button';
              btnUsar.setAttribute('data-ficheros-accion', 'usar');
              btnUsar.className = 'ficheros-boton';
              btnUsar.addEventListener('click', async () => {
                limpiarAviso();
                try {
                  await alElegir(textoLeido, ent.fichero);
                } catch (err) {
                  mostrarAviso(err);
                }
              });
              accionesDiv.append(btnUsar);
            }

            if (est.modo === 'interno' && !errorLectura && textoLeido != null) {
              const btnSacar = crear('button', 'Sacar');
              btnSacar.type = 'button';
              btnSacar.setAttribute('data-ficheros-accion', 'sacar');
              btnSacar.className = 'ficheros-boton';
              btnSacar.addEventListener('click', async () => {
                limpiarAviso();
                try {
                  await bajarFichero(ent.fichero, textoLeido);
                } catch (err) {
                  mostrarAviso(err);
                }
              });
              accionesDiv.append(btnSacar);
            }

            if (conBorrar) {
              const btnBorrar = crear('button', 'Borrar');
              btnBorrar.type = 'button';
              btnBorrar.setAttribute('data-ficheros-accion', 'borrar');
              btnBorrar.className = 'ficheros-boton';

              const contenedorConfirm = crear('span');
              contenedorConfirm.className = 'ficheros-confirmacion';
              contenedorConfirm.hidden = true;

              const txtSeguro = crear('span', '¿Seguro? No se puede deshacer ');
              txtSeguro.className = 'ficheros-confirmacion-texto';

              const btnSi = crear('button', 'Sí, borrar');
              btnSi.type = 'button';
              btnSi.setAttribute('data-ficheros-accion', 'confirmar-borrar');
              btnSi.className = 'ficheros-boton';
              btnSi.addEventListener('click', async () => {
                limpiarAviso();
                try {
                  await gestor.borrar(clase, ent.fichero);
                  await actualizar();
                } catch (err) {
                  mostrarAviso(err);
                }
              });

              const btnNo = crear('button', 'No');
              btnNo.type = 'button';
              btnNo.setAttribute('data-ficheros-accion', 'cancelar-borrar');
              btnNo.className = 'ficheros-boton';
              btnNo.addEventListener('click', () => {
                contenedorConfirm.hidden = true;
                btnBorrar.hidden = false;
              });

              contenedorConfirm.append(txtSeguro, btnSi, btnNo);

              btnBorrar.addEventListener('click', () => {
                btnBorrar.hidden = true;
                contenedorConfirm.hidden = false;
              });

              accionesDiv.append(btnBorrar, contenedorConfirm);
            }

            fila.append(accionesDiv);
            listaEl.append(fila);
          }
        }
        if (entradas.length === 0) {
          hijos.push(listaEl);
        } else {
          const desplegable = crear('details');
          desplegable.setAttribute('data-ficheros', 'desplegable');
          desplegable.className = 'ficheros-desplegable';
          const abierto = listaAbiertaElegida ?? entradas.length <= 3;
          desplegable.open = abierto;
          if (abierto) desplegable.setAttribute('open', '');

          const resumen = crear('summary', entradas.length === 1
            ? 'Ver el fichero de la carpeta'
            : `Ver los ${entradas.length} ficheros de la carpeta`);
          resumen.setAttribute('data-ficheros', 'resumen-lista');
          resumen.className = 'ficheros-resumen';
          desplegable.addEventListener('toggle', () => {
            listaAbiertaElegida = Boolean(desplegable.open);
          });
          desplegable.append(resumen, listaEl);
          hijos.push(desplegable);
        }
      }

      // 5. «Buscar otro archivo…»
      if (conBuscarOtro) {
        const etiquetaBuscar = crear('label');
        etiquetaBuscar.setAttribute('data-ficheros', 'buscar-otro');
        etiquetaBuscar.className = 'ficheros-buscar-otro';

        const txtBuscar = crear('span', 'Buscar otro archivo… ');
        const inputBuscar = crear('input');
        inputBuscar.type = 'file';
        inputBuscar.setAttribute('accept', '.json,application/json');
        inputBuscar.className = 'ficheros-input-file';
        if (campoArchivo) inputBuscar.setAttribute('data-campo', campoArchivo);

        inputBuscar.addEventListener('change', async () => {
          limpiarAviso();
          const file = inputBuscar.files?.[0];
          if (!file) return;
          try {
            let texto;
            if (typeof file.text === 'function') {
              texto = await file.text();
            } else if (typeof file.texto === 'string') {
              texto = file.texto;
            } else if (typeof file === 'string') {
              texto = file;
            } else {
              texto = await new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(reader.result);
                reader.onerror = () => reject(reader.error);
                reader.readAsText(file);
              });
            }
            await alElegir(texto, file.name || 'archivo.json');
          } catch (err) {
            mostrarAviso(err);
          }
        });

        etiquetaBuscar.append(txtBuscar, inputBuscar);
        hijos.push(etiquetaBuscar);
      }

      contenedor.replaceChildren(...hijos);
    }

    void actualizar();

    return {
      actualizar,
      desmontar() {
        if (desmontado) return;
        desmontado = true;
        contenedor?.replaceChildren?.();
      }
    };
  };
}
