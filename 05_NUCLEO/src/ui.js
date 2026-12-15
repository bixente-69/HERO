import { ErrorNucleo, CODIGOS } from './errores.js';
import { clonar } from './util.js';
import { montarEntrada } from './entrada.js';
import { aplicarAyudas, vigilarAyudas } from './ayudas.js';
import { leerHash, fijarHash } from './navegacion.js';
import { urlsKit } from './urls_kit.js';
import { instalarTeclas } from './teclas.js';

const TEXTO_ERROR_DESCONOCIDO = 'Algo no ha salido bien. Vuelve a intentarlo; si se repite, guarda la partida y ábrela de nuevo.';

function esCodigoConocido(codigo) {
    return typeof codigo === 'string' && Object.prototype.hasOwnProperty.call(CODIGOS, codigo);
}

const COLECCIONES_COPIA = ['personajes', 'partidas', 'paquetes'];

const COLECCION_A_CLASE = {
    paquetes: 'misiones',
    personajes: 'personajes',
    partidas: 'partidas'
};

const NOMBRE_COLECCION = {
    misiones: 'Misión',
    paquetes: 'Misión',
    personajes: 'Personaje',
    partidas: 'Partida',
    campanas: 'Campaña'
};

const ARTICULO_COLECCION = {
    misiones: 'la misión',
    paquetes: 'la misión',
    personajes: 'el personaje',
    partidas: 'la partida',
    campanas: 'la campaña'
};

async function nombreCopia(app, coleccion, id, defecto = 'sin nombre') {
    const clase = COLECCION_A_CLASE[coleccion] ?? coleccion;
    let doc = null;
    try {
        doc = await app.almacen?.cargar?.(coleccion, id);
    } catch {
        doc = null;
    }
    if (doc && typeof app.ficheros?.nombreLegible === 'function') {
        try {
            const legible = app.ficheros.nombreLegible(clase, doc);
            if (typeof legible === 'string' && legible.trim()) return legible.trim();
        } catch {
            // cae al nombre del propio documento
        }
    }
    const nombreDoc = typeof doc?.nombre === 'string' && doc.nombre.trim() ? doc.nombre.trim() : null;
    const tituloDoc = typeof doc?.titulo === 'string' && doc.titulo.trim() ? doc.titulo.trim() : null;
    return nombreDoc ?? tituloDoc ?? defecto;
}

async function mensajeImportado(app, resultado) {
    const col = resultado?.coleccion;
    const id = resultado?.id;
    const articulo = ARTICULO_COLECCION[col] ?? ARTICULO_COLECCION[COLECCION_A_CLASE[col]] ?? 'la copia';
    let nombre = resultado?.documento?.nombre ?? resultado?.documento?.titulo ?? resultado?.nombre ?? resultado?.titulo ?? null;
    if (typeof nombre === 'string') nombre = nombre.trim() || null;
    if (!nombre && col && id) {
        nombre = await nombreCopia(app, col, id, null);
    }
    return nombre ? `Se ha importado ${articulo} «${nombre}».` : `Se ha importado ${articulo}.`;
}

const PANTALLAS_NUCLEO = ['inicio', 'juego', 'ajustes', 'piezas'];

function buscarEnArbol(raiz, attr, val) {
    if (!raiz) return null;
    if (raiz.getAttribute?.(attr) === String(val)) return raiz;
    for (const hijo of raiz.children ?? []) {
        const h = buscarEnArbol(hijo, attr, val);
        if (h) return h;
    }
    return null;
}

function ponerDato(elemento, nombre, valor) {
    elemento.setAttribute(`data-${nombre}`, String(valor));
}

function tituloArea(id) {
    const texto = String(id).replaceAll('_', ' ');
    return texto ? texto[0].toUpperCase() + texto.slice(1) : texto;
}

function listaPiezas(app) {
    const piezas = app.piezas ?? [];
    return Array.isArray(piezas) ? piezas : Object.values(piezas);
}

function mensajeError(error) {
    return error?.message || String(error || 'Error desconocido.');
}

/** Monta las pantallas del núcleo con el subconjunto mínimo del DOM. */
export function montarUI({ raiz, app }) {
    const documento = raiz.ownerDocument;
    const ventana = documento.defaultView;
    let viva = true;
    let pantalla = 'inicio';
    let areaActual = null;
    let ultimoJuegoId = 'deshero';
    let montajes = [];
    let bajas = [];
    let avisosLocales = [];
    const avisosCerrados = new Set();
    let numeroAviso = 0;

    const crear = (tag, texto) => {
        const elemento = documento.createElement(tag);
        if (texto !== undefined) elemento.textContent = texto;
        return elemento;
    };

    const contenedor = crear('div');
    ponerDato(contenedor, 'nucleo', 'app');
    const cabecera = crear('header');
    ponerDato(cabecera, 'zona', 'cabecera');
    const navegacion = crear('nav');
    ponerDato(navegacion, 'zona', 'navegacion');
    const avisos = crear('section');
    ponerDato(avisos, 'zona', 'avisos');
    const zonaPantalla = crear('main');
    ponerDato(zonaPantalla, 'zona', 'pantalla');
    contenedor.append(cabecera, navegacion, avisos, zonaPantalla);
    raiz.replaceChildren(contenedor);

    function escuchar(objeto, tipo, fn) {
        objeto.addEventListener(tipo, fn);
        bajas.push(() => objeto.removeEventListener(tipo, fn));
    }

    let modalEleccionActivo = null;

    function desmontarPiezas() {
        const anteriores = montajes;
        montajes = [];
        for (const montaje of anteriores) montaje?.desmontar?.();
        if (modalEleccionActivo) {
            modalEleccionActivo.desmontar();
            modalEleccionActivo = null;
        }
    }

    function esModoDesarrollo() {
        return Boolean(app.ajustes?.obtener?.()?.modo_desarrollo);
    }

    function anotarAviso(error, mensajeVisible) {
        const conocido = esCodigoConocido(error?.codigo);
        const textoTecnico = error?.message || (typeof error === 'string' ? error : String(error || ''));
        let mensaje = mensajeVisible;
        if (!mensaje) {
            mensaje = conocido ? (error.mensaje || error.message) : TEXTO_ERROR_DESCONOCIDO;
        }
        if (!conocido && textoTecnico) {
            console.error(textoTecnico);
        }
        avisosLocales.push({
            codigo: error?.codigo || 'error_interfaz',
            mensaje,
            detalle: { causa: textoTecnico },
            _detalleTecnico: !conocido ? textoTecnico : undefined,
            _ui: ++numeroAviso
        });
        dibujarAvisos();
    }

    function dibujarAvisos() {
        if (!viva) return;
        const modoDev = esModoDesarrollo();
        const nodos = [];
        for (const error of app.errores ?? []) {
            if (!error.pieza) continue;
            const conocido = esCodigoConocido(error.codigo);
            const textoTecnico = error.mensaje || error.message || String(error || '');
            const mensajeVisible = conocido ? (error.mensaje || error.message) : TEXTO_ERROR_DESCONOCIDO;
            const linea = crear('div');
            ponerDato(linea, 'aviso', error.codigo || 'error_pieza');
            ponerDato(linea, 'pieza', error.pieza);
            if (!conocido) {
                console.error(textoTecnico);
                ponerDato(linea, 'detalle', textoTecnico);
            }
            linea.append(crear('span', mensajeVisible));
            if (!conocido && modoDev) {
                const chico = crear('small', textoTecnico);
                linea.append(chico);
            }
            nodos.push(linea);
        }
        const informativos = [...(app.avisos ?? []), ...avisosLocales];
        for (let i = 0; i < informativos.length; i += 1) {
            const aviso = informativos[i];
            const clave = aviso._ui ? `local:${aviso._ui}` : `app:${i}:${aviso.codigo}:${aviso.mensaje}`;
            if (avisosCerrados.has(clave)) continue;
            const linea = crear('div');
            ponerDato(linea, 'aviso', aviso.codigo);
            if (aviso._detalleTecnico) {
                ponerDato(linea, 'detalle', aviso._detalleTecnico);
            }
            linea.append(crear('span', aviso.mensaje));
            if (aviso._detalleTecnico && modoDev) {
                const chico = crear('small', aviso._detalleTecnico);
                linea.append(chico);
            }
            const cerrar = crear('button', 'Cerrar');
            cerrar.type = 'button';
            ponerDato(cerrar, 'accion', 'cerrar');
            escuchar(cerrar, 'click', () => {
                avisosCerrados.add(clave);
                dibujarAvisos();
            });
            linea.append(cerrar);
            nodos.push(linea);
        }
        if (app.pwa?.hayActualizacion?.()) {
            const linea = crear('div', 'Hay una actualización disponible. ');
            ponerDato(linea, 'aviso', 'actualizacion');
            const actualizar = crear('button', 'Actualizar');
            actualizar.type = 'button';
            ponerDato(actualizar, 'accion', 'actualizar');
            escuchar(actualizar, 'click', () => {
                actualizar.disabled = true;
                actualizar.textContent = 'Actualizando…';
                app.pwa.activarActualizacion();
            });
            linea.append(actualizar);
            nodos.push(linea);
        }
        avisos.replaceChildren(...nodos);
        aplicarAyudas(avisos, app.ayudaDe?.('nucleo')); // los botones de los avisos («Actualizar», «Cerrar») también explican qué hacen
    }

    function subDeParametros(destino, parametros) {
        return parametros?.sub
            ?? (destino === 'jugar' ? parametros?.vista : undefined)
            ?? (destino === 'juego' ? parametros?.id : undefined)
            ?? null;
    }

    function ir(destino, parametros, opciones) {
        const sub = subDeParametros(destino, parametros);
        fijarHash(ventana, destino, sub);
        if (app.navegacion) {
            try { app.navegacion.navegar(destino, parametros, opciones); }
            catch (error) { anotarAviso(error); }
            return;
        }
        areaActual = (app.areas ?? []).includes(destino) ? destino : null;
        pantalla = areaActual ? 'area' : destino;
        redibujar();
    }

    // Un paso atrás de verdad (historial de pantallas y pasos internos de la pieza). Sin historia (p. ej. se abrió por un enlace
    // directo) cae a la pantalla de arriba: «juego», y desde «juego» a «inicio».
    function volverAtras(destinoActual) {
        let fue = false;
        try { fue = app.navegacion?.volver?.() === true; } catch (error) { anotarAviso(error); }
        if (fue) return;
        // Sin apuntarse al historial: si no, «Volver» desde «juego» regresaría a la pantalla de la que se acaba de salir (y vuelta a empezar).
        if (destinoActual === 'juego') ir('inicio', undefined, { sinHistorial: true });
        else ir('juego', { id: ultimoJuegoId }, { sinHistorial: true });
    }

    function botonNavegar(texto, destino, atributo, valor = destino, parametros) {
        const boton = crear('button', texto);
        boton.type = 'button';
        ponerDato(boton, atributo, valor);
        const activo = (pantalla === 'area' ? areaActual : pantalla) === destino;
        if (activo) boton.setAttribute('aria-current', 'page');
        escuchar(boton, 'click', () => ir(destino, parametros));
        return boton;
    }

    function dibujarNavegacion() {
        if (app.estado === 'error' || app.estado === 'cargando') {
            navegacion.hidden = true;
            navegacion.replaceChildren();
            return;
        }
        const navActual = app.navegacion?.actual?.();
        const destinoActual = navActual?.area ?? (pantalla === 'area' ? areaActual : pantalla);
        const parametrosActuales = navActual?.parametros;
        const partida = destinoActual === 'jugar'
            && (parametrosActuales?.vista === 'partida' || parametrosActuales?.sub === 'partida');
        navegacion.hidden = partida;
        ponerDato(navegacion, 'nav', partida ? 'oculta' : 'visible');
        if (partida) {
            navegacion.replaceChildren();
            return;
        }
        const marca = botonNavegar('', 'inicio', 'accion');
        marca.removeAttribute('aria-current');
        marca.className = 'barra-superior-marca';
        const icono = crear('img');
        icono.setAttribute('src', 'iconos/icono-192.png');
        icono.setAttribute('width', '36');
        icono.setAttribute('height', '36');
        icono.setAttribute('alt', '');
        icono.className = 'barra-superior-icono';
        const nombre = crear('span', 'HERO');
        nombre.className = 'barra-superior-titulo';
        marca.append(icono, nombre);
        const nodos = [marca];
        if (destinoActual === 'inicio') {
            const ajustes = botonNavegar('Ajustes', 'ajustes', 'accion');
            ajustes.className = 'barra-superior-ajustes';
            nodos.push(ajustes);
        } else {
            // «Volver» sale en TODAS las pantallas menos en inicio y vuelve a la pantalla ANTERIOR (o un paso atrás dentro de la pieza).
            const volver = crear('button', 'Volver');
            volver.type = 'button';
            ponerDato(volver, 'accion', 'volver');
            escuchar(volver, 'click', () => volverAtras(destinoActual));
            nodos.push(volver);
        }
        navegacion.replaceChildren(...nodos);
        aplicarAyudas(navegacion, app.ayudaDe?.('nucleo')); // A10b-3: ayudas al pasar el ratón de la barra de arriba
    }

    function crearListaPiezas() {
        const lista = crear('ul');
        ponerDato(lista, 'lista', 'piezas');
        for (const pieza of listaPiezas(app)) {
            const estado = pieza.estado;
            const detalle = estado === 'fallida'
                ? `: ${pieza.error?.mensaje || pieza.error?.message || 'falló'}`
                : estado === 'sustituida' ? `: sustituida por ${pieza.sustituidaPor}` : '';
            const linea = crear('li', `${pieza.id} ${pieza.version}${detalle}`);
            ponerDato(linea, 'pieza', pieza.id);
            ponerDato(linea, 'estado', estado);
            lista.append(linea);
        }
        return lista;
    }

    function crearBotonInstalar() {
        const instalar = crear('button', 'Instalar');
        instalar.type = 'button';
        ponerDato(instalar, 'accion', 'instalar');
        instalar.hidden = !app.pwa?.puedeInstalar?.();
        escuchar(instalar, 'click', async () => {
            try { await app.pwa.instalar(); } catch (error) { anotarAviso(error, 'No se pudo instalar la aplicación.'); }
        });
        return instalar;
    }

    function buscarJuego(id) {
        return app.entrada?.juegos?.juegos?.find?.((juego) => juego.id === id);
    }

    function obtenerResumenPartidas() {
        try {
            const proveedor = app.proveedor?.('jugar', 1);
            if (typeof proveedor?.resumenPartidas !== 'function') return undefined;
            return async () => {
                try { return await proveedor.resumenPartidas(); }
                catch { return undefined; }
            };
        } catch {
            return undefined;
        }
    }

    function dibujarEntrada(pantallaEntrada) {
        const navActual = app.navegacion?.actual?.();
        const parametros = navActual?.parametros ?? {};
        const aviso = clonar(parametros.aviso);
        const juegoId = pantallaEntrada === 'juego' ? parametros.id : undefined;
        ponerDato(zonaPantalla, 'pantalla', pantallaEntrada);
        if (pantallaEntrada === 'jugar' && parametros.vista) {
            contenedor.setAttribute('data-vista', parametros.vista);
        } else {
            contenedor.removeAttribute('data-vista');
        }
        const montaje = montarEntrada(zonaPantalla, {
            documento,
            pantalla: pantallaEntrada,
            juegoId,
            aviso,
            datos: app.entrada,
            version: app.manifiesto?.app?.version,
            modoDesarrollo: Boolean(app.ajustes?.obtener?.().modo_desarrollo),
            navegar: (destino, parametrosNavegacion) => ir(destino, parametrosNavegacion),
            url: urlsKit,
            resumenPartidas: obtenerResumenPartidas()
        });
        montajes.push(montaje);
    }

    function piezasVisuales(filtro) {
        return listaPiezas(app).filter((pieza) => {
            if (pieza.estado !== 'cargada') return false;
            const modulo = app.modulo(pieza.id);
            return modulo && typeof modulo.montar === 'function' && filtro(modulo);
        });
    }

    function montarVisuales(piezas) {
        const nodos = [];
        for (const pieza of piezas) {
            const seccion = crear('section');
            ponerDato(seccion, 'montada', pieza.id);
            nodos.push(seccion);
            try { montajes.push(app.montarPieza(pieza.id, seccion)); }
            catch (error) { anotarAviso(error, `No se pudo montar ${pieza.id}.`); }
        }
        zonaPantalla.replaceChildren(...nodos);
    }

    function dibujarArea() {
        ponerDato(zonaPantalla, 'pantalla', 'area');
        ponerDato(zonaPantalla, 'area-pantalla', areaActual);
        const piezas = piezasVisuales((modulo) => modulo.area === areaActual);
        if (piezas.length) montarVisuales(piezas);
        else {
            const vacia = crear('p', 'Esta parte todavía no está hecha.');
            ponerDato(vacia, 'vacia', 'true');
            zonaPantalla.replaceChildren(vacia);
        }
    }

    function dibujarPiezas() {
        ponerDato(zonaPantalla, 'pantalla', 'piezas');
        const titulo = crear('h2', 'Piezas');
        const lista = crearListaPiezas();
        const instalar = crearBotonInstalar();
        const modo = crear('p', `Almacenamiento: ${app.almacen?.modo?.()}`);
        const nodos = [titulo, lista, instalar, modo];
        for (const pieza of piezasVisuales((modulo) => !modulo.area)) {
            const seccion = crear('section');
            ponerDato(seccion, 'montada', pieza.id);
            nodos.push(seccion);
            try { montajes.push(app.montarPieza(pieza.id, seccion)); }
            catch (error) { anotarAviso(error, `No se pudo montar ${pieza.id}.`); }
        }
        zonaPantalla.replaceChildren(...nodos);
    }

    function controlAjuste(clave, definicion, valor) {
        let control;
        if (Array.isArray(definicion.enum)) {
            control = crear('select');
            for (const opcionValor of definicion.enum) {
                const opcion = crear('option', String(opcionValor));
                opcion.value = String(opcionValor);
                control.append(opcion);
            }
            control.value = String(valor ?? '');
        } else if (definicion.type === 'boolean') {
            control = crear('input');
            control.type = 'checkbox';
            control.checked = Boolean(valor);
        } else return null;
        ponerDato(control, 'ajuste', clave);
        escuchar(control, 'change', async () => {
            const nuevo = definicion.type === 'boolean' ? control.checked : control.value;
            control.disabled = true;
            try { await app.ajustes.fijar(clave, nuevo); }
            catch (error) { anotarAviso(error, `No se pudo guardar el ajuste ${clave}.`); }
            finally { if (viva) control.disabled = false; }
        });
        return control;
    }

    function mostrarSelectorParaElegir() {
        return new Promise((resolve) => {
            if (modalEleccionActivo) {
                modalEleccionActivo.desmontar();
            }

            const contenedorModal = crear('div');
            ponerDato(contenedorModal, 'ficheros', 'elegir-modal');
            contenedorModal.className = 'ficheros-modal';
            zonaPantalla.append(contenedorModal);

            let terminado = false;

            const finalizar = (res) => {
                if (terminado) return;
                terminado = true;
                modalEleccionActivo = null;
                sel?.desmontar?.();
                if (contenedorModal.parentNode) {
                    const hermanos = [...contenedorModal.parentNode.children].filter(nodo => nodo !== contenedorModal);
                    contenedorModal.parentNode.replaceChildren(...hermanos);
                }
                resolve(res);
            };

            const sel = app.ficheros.dibujarSelector(contenedorModal, {
                clase: 'misiones',
                conBuscarOtro: false,
                alCambiarEstado: (estado) => {
                    if (estado?.modo !== 'sin_elegir') finalizar(true);
                }
            });

            modalEleccionActivo = { desmontar: () => finalizar(false) };
        });
    }

    async function poblarCopias(lista, marca) {
        try {
            for (const coleccion of COLECCIONES_COPIA) {
                const ids = await app.almacen.listar(coleccion);
                if (!viva || marca !== zonaPantalla._marcaUi) return;
                const clase = COLECCION_A_CLASE[coleccion] ?? coleccion;
                for (const id of ids) {
                    const nombre = await nombreCopia(app, coleccion, id);
                    if (!viva || marca !== zonaPantalla._marcaUi) return;
                    const etiquetaCol = NOMBRE_COLECCION[coleccion] ?? NOMBRE_COLECCION[clase] ?? 'Copia';
                    const linea = crear('li', `${etiquetaCol}: ${nombre} `);
                    ponerDato(linea, 'copia', `${coleccion}/${id}`);
                    const exportar = crear('button', 'Exportar');
                    exportar.type = 'button';
                    ponerDato(exportar, 'accion', 'exportar');
                    escuchar(exportar, 'click', async () => {
                        try {
                            const blob = await app.exportar(coleccion, id);
                            if (app.ficheros) {
                                const doc = await app.almacen.cargar(coleccion, id);
                                const hoy = new Date();
                                const nombre = app.ficheros.nombreFichero(
                                    app.ficheros.nombreLegible(clase, doc),
                                    hoy
                                );
                                const texto = await blob.text();
                                app.ficheros.bajar(nombre, texto);
                            } else if (globalThis.URL?.createObjectURL) {
                                const enlace = crear('a');
                                enlace.setAttribute('href', globalThis.URL.createObjectURL(blob));
                                enlace.setAttribute('download', `${id}.json`);
                                enlace.click();
                            }
                        } catch (error) { anotarAviso(error, `No se pudo exportar «${nombre}».`); }
                    });
                    linea.append(exportar);

                    if (app.ficheros) {
                        const guardarCarpeta = crear('button', 'Guardar en la carpeta');
                        guardarCarpeta.type = 'button';
                        ponerDato(guardarCarpeta, 'accion', 'guardar-carpeta');
                        escuchar(guardarCarpeta, 'click', async () => {
                            try {
                                const doc = await app.almacen.cargar(coleccion, id);
                                const blob = await app.exportar(coleccion, id);
                                const texto = await blob.text();
                                const nombre = app.ficheros.nombreLegible(clase, doc);

                                let est = await app.ficheros.estado();
                                if (est.modo === 'sin_elegir') {
                                    await mostrarSelectorParaElegir();
                                    est = await app.ficheros.estado();
                                    if (est.modo === 'sin_elegir') return;
                                }

                                const res = await app.ficheros.guardar(clase, { nombre, id, texto });
                                avisosLocales.push({
                                    codigo: 'guardado_fichero',
                                    mensaje: `Guardado: ${res.fichero}`,
                                    _ui: ++numeroAviso
                                });
                                dibujarAvisos();
                                redibujar();
                            } catch (error) {
                                anotarAviso(error, 'No se pudo guardar en la carpeta.');
                            }
                        });
                        linea.append(guardarCarpeta);
                    }

                    lista.append(linea);
                }
            }
        } catch (error) { anotarAviso(error, 'No se pudieron listar las copias.'); }
    }

    function dibujarAjustes() {
        const marca = {};
        zonaPantalla._marcaUi = marca;
        ponerDato(zonaPantalla, 'pantalla', 'ajustes');
        const titulo = crear('h2', 'Ajustes');
        const formulario = crear('section');
        const esquema = app.ajustes.esquema();
        const actuales = app.ajustes.obtener();
        for (const [clave, definicion] of Object.entries(esquema.properties ?? {})) {
            const control = controlAjuste(clave, definicion, actuales[clave]);
            if (!control) continue;
            const rotulo = clave === 'modo_desarrollo'
                ? 'Modo desarrollo (muestra la pantalla «Piezas»)' 
                : tituloArea(clave);
            const etiqueta = crear('label', `${rotulo} `);
            etiqueta.append(control);
            formulario.append(etiqueta);
        }

        const elementosPantalla = [titulo, formulario];

        // (a) Bloque «Dónde guardo»
        if (app.ficheros) {
            const seccionDonde = crear('section');
            ponerDato(seccionDonde, 'ficheros', 'donde-guardo');
            const titDonde = crear('h3', 'Dónde guardo');
            const estadoLinea = crear('div');
            ponerDato(estadoLinea, 'ficheros', 'estado');
            estadoLinea.className = 'ficheros-estado';

            const textoSpan = crear('span');
            textoSpan.className = 'ficheros-estado-texto';
            estadoLinea.append(textoSpan);

            seccionDonde.append(titDonde, estadoLinea);
            elementosPantalla.push(seccionDonde);

            const refrescarDonde = async () => {
                if (!viva || marca !== zonaPantalla._marcaUi) return;
                try {
                    const est = await app.ficheros.estado();
                    let desc = 'Todavía no has elegido dónde guardar';
                    if (est.modo === 'disco') desc = `Guardando en: ${est.etiqueta}`;
                    else if (est.modo === 'interno') desc = 'Guardando en: dentro de la app';
                    else if (est.modo === 'servidor') desc = `Guardando en: ${est.etiqueta}${est.ruta ? ` (${est.ruta})` : ''}`;
                    else if (est.modo === 'servidor_caido') desc = `Guardando en: ${est.etiqueta}. DesHero no responde ahora: ábrelo de nuevo para guardar.`;
                    textoSpan.textContent = desc + ' ';

                    const botones = [];
                    if (est.modo === 'sin_elegir') {
                        if (est.puedeElegirCarpeta) {
                            const btnElegir = crear('button', 'Elegir carpeta…');
                            btnElegir.type = 'button';
                            ponerDato(btnElegir, 'ficheros-accion', 'elegir-carpeta');
                            btnElegir.className = 'ficheros-boton';
                            escuchar(btnElegir, 'click', async () => {
                                try {
                                    const res = await app.ficheros.elegirCarpeta();
                                    if (res) redibujar();
                                } catch (err) {
                                    anotarAviso(err);
                                }
                            });
                            botones.push(btnElegir);
                        } else {
                            const fraseNo = crear('span', 'Este aparato no deja elegir carpeta: se guardará dentro de la app. ');
                            fraseNo.className = 'ficheros-no-deja';
                            botones.push(fraseNo);
                        }

                        const btnInterno = crear('button', 'Guardar dentro de la app');
                        btnInterno.type = 'button';
                        ponerDato(btnInterno, 'ficheros-accion', 'usar-interno');
                        btnInterno.className = 'ficheros-boton';
                        escuchar(btnInterno, 'click', async () => {
                            try {
                                await app.ficheros.usarInterno();
                                redibujar();
                            } catch (err) {
                                anotarAviso(err);
                            }
                        });
                        botones.push(btnInterno);
                    } else if (est.modo !== 'servidor' && est.modo !== 'servidor_caido') {
                        const btnCambiar = crear('button', 'Cambiar');
                        btnCambiar.type = 'button';
                        ponerDato(btnCambiar, 'ficheros-accion', 'cambiar');
                        btnCambiar.className = 'ficheros-boton';
                        escuchar(btnCambiar, 'click', async () => {
                            try {
                                await app.ficheros.olvidar();
                                redibujar();
                            } catch (err) {
                                anotarAviso(err);
                            }
                        });
                        botones.push(btnCambiar);

                        if (est.permiso === 'pendiente') {
                            const btnPermiso = crear('button', 'Dar permiso a la carpeta');
                            btnPermiso.type = 'button';
                            ponerDato(btnPermiso, 'ficheros-accion', 'dar-permiso');
                            btnPermiso.className = 'ficheros-boton';
                            escuchar(btnPermiso, 'click', async () => {
                                try {
                                    await app.ficheros.darPermiso();
                                    redibujar();
                                } catch (err) {
                                    anotarAviso(err);
                                }
                            });
                            botones.push(btnPermiso);
                        }
                    } else {
                        const fraseServidor = crear('p', 'Tus misiones, personajes y partidas se guardan solos en esa carpeta de tu ordenador.');
                        fraseServidor.className = 'ficheros-servidor-explicacion';
                        botones.push(fraseServidor);
                    }
                    estadoLinea.replaceChildren(textoSpan, ...botones);
                } catch (err) {
                    anotarAviso(err);
                }
            };
            void refrescarDonde();
        }

        const tituloCopias = crear('h3', 'Copias');
        const lista = crear('ul');
        const importar = crear('input');
        importar.type = 'file';
        ponerDato(importar, 'accion', 'importar');
        escuchar(importar, 'change', async () => {
            if (!importar.files?.[0]) return;
            try {
                const resultado = await app.importarYGuardar(importar.files[0]);
                const mensaje = await mensajeImportado(app, resultado);
                avisosLocales.push({codigo: 'importacion_completada', mensaje, _ui: ++numeroAviso});
                dibujarAvisos();
                redibujar();
            } catch (error) { anotarAviso(error, 'No se pudo importar el archivo.'); }
        });

        elementosPantalla.push(tituloCopias, lista, importar);

        // (c) Debajo, un selector por clase (misiones, personajes, partidas)
        if (app.ficheros) {
            const titulosPorClase = {
                misiones: 'Misiones guardadas en la carpeta',
                personajes: 'Personajes guardados en la carpeta',
                partidas: 'Partidas guardadas en la carpeta'
            };
            for (const clase of ['misiones', 'personajes', 'partidas']) {
                const contClase = crear('div');
                ponerDato(contClase, 'ficheros-clase', clase);
                elementosPantalla.push(contClase);

                const selClase = app.ficheros.dibujarSelector(contClase, {
                    clase,
                    titulo: titulosPorClase[clase] ?? clase,
                    conBuscarOtro: false,
                    conBorrar: true,
                    alElegir: async (texto, fichero) => {
                        try {
                            const resultado = await app.importarYGuardar(texto);
                            const mensaje = await mensajeImportado(app, resultado);
                            avisosLocales.push({
                                codigo: 'importacion_completada',
                                mensaje,
                                _ui: ++numeroAviso
                            });
                            dibujarAvisos();
                            redibujar();
                        } catch (error) {
                            anotarAviso(error, 'No se pudo importar el archivo.');
                        }
                    }
                });
                montajes.push(selClase);
            }
        }

        zonaPantalla.replaceChildren(...elementosPantalla);
        void poblarCopias(lista, marca);
    }

    function textoError(error) {
        let texto = error.mensaje || mensajeError(error);
        const detalles = error.detalle?.errores;
        if (Array.isArray(detalles)) {
            texto += detalles.map((detalle) => ` ${detalle.ruta || '/'}: ${detalle.mensaje}`).join('');
        }
        return texto;
    }

    function dibujarError() {
        ponerDato(zonaPantalla, 'pantalla', 'error');
        const nodos = [crear('h2', 'No se pudo iniciar la aplicación')];
        for (const error of app.errores ?? []) {
            const linea = crear('p', textoError(error));
            ponerDato(linea, 'error', error.codigo);
            nodos.push(linea);
        }
        const reintentar = crear('button', 'Reintentar');
        reintentar.type = 'button';
        ponerDato(reintentar, 'accion', 'reintentar');
        escuchar(reintentar, 'click', () => app.recargar?.());
        nodos.push(reintentar);
        zonaPantalla.replaceChildren(...nodos);
    }

    function redibujar() {
        if (!viva) return;
        desmontarPiezas();
        zonaPantalla.removeAttribute('data-area-pantalla');
        zonaPantalla.removeAttribute('data-estilo');
        cabecera.replaceChildren();
        cabecera.hidden = true;
        if (app.estado === 'error') pantalla = 'error';
        const destinoActual = pantalla === 'area' ? areaActual : pantalla;
        const esEntrada = (destinoActual === 'inicio' || destinoActual === 'juego' || destinoActual === 'jugar') && app.estado !== 'error';
        if (esEntrada) {
            ponerDato(zonaPantalla, 'estilo', 'entrada');
            if (documento?.documentElement) {
                ponerDato(documento.documentElement, 'estilo-pantalla', 'entrada');
            }
        } else {
            documento?.documentElement?.removeAttribute?.('data-estilo-pantalla');
        }
        dibujarNavegacion();
        dibujarAvisos();
        if (app.estado === 'cargando') {
            ponerDato(zonaPantalla, 'pantalla', 'cargando');
            zonaPantalla.replaceChildren(crear('p', 'Cargando…'));
        } else if (app.estado === 'error') dibujarError();
        else if (pantalla === 'area' && areaActual) dibujarArea();
        else if (pantalla === 'piezas') dibujarPiezas();
        else if (pantalla === 'ajustes') dibujarAjustes();
        else if (pantalla === 'jugar') {
            ponerDato(zonaPantalla, 'pantalla', 'jugar');
            const navActual = app.navegacion?.actual?.();
            const vista = navActual?.parametros?.vista;
            if (vista) ponerDato(zonaPantalla, 'vista', vista);
            else zonaPantalla.removeAttribute('data-vista');

            try {
                montajes.push(app.montarPieza('jugar', zonaPantalla));
            } catch (error) {
                anotarAviso(error, 'No se pudo montar Jugar.');
            }
        }
        else if (pantalla === 'juego') dibujarEntrada('juego');
        else dibujarEntrada('inicio');
        // A10b-3: ayudas al pasar el ratón de las pantallas del propio núcleo (inicio, juego, ajustes…); las piezas llevan las suyas (montarPieza).
        const ayudaNucleo = app.ayudaDe?.('nucleo');
        if (ayudaNucleo && pantalla !== 'area' && pantalla !== 'jugar') {
            const vigilante = vigilarAyudas(zonaPantalla, ayudaNucleo);
            montajes.push({ desmontar: () => vigilante.parar() });
        }
    }

    function aplicarNavegacion(actual) {
        if (!actual?.area) return;
        const esPantalla = actual.esPantalla ?? PANTALLAS_NUCLEO.includes(actual.area);
        if (actual.area === 'juego') {
            const id = actual.parametros?.id ?? actual.parametros?.sub;
            const juego = buscarJuego(id);
            if (app.entrada && (!juego || juego.estado !== 'activo')) {
                ir('inicio', {
                    aviso: {
                        tipo: 'juego_en_construccion',
                        nombre: juego?.nombre || 'Ese juego'
                    }
                });
                return;
            }
            if (juego?.estado === 'activo') ultimoJuegoId = juego.id;
        }
        if (esPantalla) {
            pantalla = actual.area;
            areaActual = null;
        } else {
            areaActual = actual.area;
            pantalla = 'area';
        }
        redibujar();
    }

    function sincronizarHashDesdeUi() {
        if (app.estado === 'cargando') return null;
        if (typeof app.navegacion?.sincronizarHash === 'function') {
            try { return app.navegacion.sincronizarHash(); }
            catch (error) { anotarAviso(error); return null; }
        }
        let { destino, sub } = leerHash(ventana);
        const areas = typeof app.navegacion?.areas === 'function'
            ? app.navegacion.areas()
            : (app.areas ?? []);
        const conocidos = [...areas, ...PANTALLAS_NUCLEO];
        if (!conocidos.includes(destino)) { destino = 'inicio'; sub = null; }
        if (destino === 'jugar' && !sub) sub = 'nueva';
        const parametros = sub
            ? { sub, ...(destino === 'jugar' ? { vista: sub } : {}), ...(destino === 'juego' ? { id: sub } : {}) }
            : {};
        fijarHash(ventana, destino, sub);
        try { app.navegacion?.navegar?.(destino, parametros); }
        catch (error) { anotarAviso(error); }
        return app.navegacion?.actual?.();
    }

    // Conserva una copia defensiva únicamente para comprobar que el objeto es clonable.
    // Esto mantiene explícito el contrato JSON de las aplicaciones que consume la UI.
    try { clonar(app.areas ?? []); } catch (causa) {
        throw new ErrorNucleo('documento_no_serializable', 'No se pudieron preparar las pantallas de la app. Cierra la app y vuelve a abrirla.', {causa: mensajeError(causa)});
    }
    if (typeof app.navegacion?.fijarRuta === 'function') {
        const originalFijarRuta = app.navegacion.fijarRuta;
        app.navegacion.fijarRuta = function (...args) {
            const res = originalFijarRuta.apply(this, args);
            const actual = app.navegacion.actual?.();
            if (actual?.area) {
                const esPantalla = actual.esPantalla ?? PANTALLAS_NUCLEO.includes(actual.area);
                if (esPantalla) {
                    pantalla = actual.area;
                    areaActual = null;
                } else {
                    areaActual = actual.area;
                    pantalla = 'area';
                }
            }
            dibujarNavegacion();
            return res;
        };
        bajas.push(() => {
            app.navegacion.fijarRuta = originalFijarRuta;
        });
    }
    const bajaNavegacion = app.navegacion?.escuchar?.(aplicarNavegacion);
    if (typeof bajaNavegacion === 'function') bajas.push(bajaNavegacion);
    const bajaAjustes = app.ajustes?.escuchar?.(() => {
        if (['ajustes', 'inicio', 'juego'].includes(pantalla)) redibujar();
    });
    if (typeof bajaAjustes === 'function') bajas.push(bajaAjustes);
    function alCambiarHash() {
        if (viva && app.estado !== 'cargando') sincronizarHashDesdeUi();
    }
    if (typeof ventana?.addEventListener === 'function') {
        ventana.addEventListener('hashchange', alCambiarHash);
        bajas.push(() => ventana.removeEventListener?.('hashchange', alCambiarHash));
    }
    // 10/12/2026: Intro = continuar y Esc = volver en TODA la app (también en la partida), sin pisar las teclas que ya usa cada pantalla.
    bajas.push(instalarTeclas({ ventana, documento }));
    if (app.estado === 'cargando') {
        redibujar();
    } else {
        const inicial = app.navegacion?.actual?.();
        if (inicial?.area) {
            aplicarNavegacion(inicial);
        } else {
            const sincronizado = sincronizarHashDesdeUi();
            if (!sincronizado?.area || !app.navegacion?.escuchar) redibujar();
        }
    }

    return {
        refrescar() { redibujar(); },
        refrescarRuta() { dibujarNavegacion(); },
        desmontar() {
            if (!viva) return;
            viva = false;
            documento?.documentElement?.removeAttribute?.('data-estilo-pantalla');
            desmontarPiezas();
            for (const baja of bajas.splice(0)) baja();
            raiz.replaceChildren();
        }
    };
}
