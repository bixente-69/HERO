import { ErrorNucleo, CODIGOS } from './errores.js';
import { clonar } from './util.js';
import { crearEsquemas } from './esquemas.js';
import { crearBus } from './bus.js';
import { planificar, resolverModulo } from './manifiesto.js';
import { cargarPiezas } from './cargador.js';
import { crearAlmacen } from './almacen.js';
import { crearCopiaPersonajes } from './copia_personajes.js';
import { crearMigraciones } from './migraciones.js';
import { crearArchivos } from './archivos.js';
import { crearAjustes } from './ajustes.js';
import { crearNavegacion } from './navegacion.js';
import { crearPartida } from './partida.js';
import { montarUI } from './ui.js';
import { prepararTabla, vigilarAyudas } from './ayudas.js';
import { crearPwa } from './pwa.js';
import { crearGestor } from './carpeta.js';
import { abrirKv } from './kv_idb.js';
import { crearSelector } from './selector_ficheros.js';
import { nombreFichero, nombreLegible } from './nombres.js';
import { crearGraficos } from './graficos.js';
import { crearCartas } from './cartas.js';
import { crearPropias } from './propias.js';

/**
 * Función principal de arranque del núcleo DesHero.
 * Cumple DISENO.md §13 y NUNCA lanza por problemas de manifiesto, piezas o almacenamiento.
 *
 * @param {Element|null} raiz - Elemento DOM raíz donde montar la interfaz (o null).
 * @param {object} opciones - Opciones de configuración.
 * @returns {Promise<object>} La instancia de la aplicación (app).
 */
export async function iniciar(raiz, opciones = {}) {
    // Si se invoca como pieza interna desde cargador.js (pieza 'nucleo')
    if (raiz && typeof raiz === 'object' && raiz.id === 'nucleo' && raiz.bus && raiz.almacen && !raiz.ownerDocument) {
        return;
    }

    const refUrl = opciones.referencia
        ? (typeof opciones.referencia === 'string' ? new URL(opciones.referencia, import.meta.url).href : opciones.referencia.href)
        : (globalThis.document?.baseURI || import.meta.url);

    let urlBase = opciones.base
        ? new URL(opciones.base, refUrl).href
        : new URL('../../', import.meta.url).href;
    if (!urlBase.endsWith('/')) {
        urlBase += '/';
    }

    let urlEsquemas = opciones.esquemas
        ? new URL(opciones.esquemas, refUrl).href
        : new URL('04_DATOS/esquemas/', urlBase).href;
    if (!urlEsquemas.endsWith('/')) {
        urlEsquemas += '/';
    }

    let urlDatos = opciones.datos
        ? new URL(opciones.datos, refUrl).href
        : new URL('../', import.meta.url).href;
    if (!urlDatos.endsWith('/')) {
        urlDatos += '/';
    }

    const urlModulos = opciones.modulos
        ? new URL(opciones.modulos, refUrl).href
        : new URL('../modulos.json', import.meta.url).href;

    const leer = typeof opciones.leer === 'function'
        ? opciones.leer
        : async (url) => {
            const resp = await fetch(url);
            if (!resp.ok) {
                throw new Error(`HTTP ${resp.status} al leer ${url}`);
            }
            const texto = await resp.text();
            try {
                return JSON.parse(texto);
            } catch {
                return texto;
            }
        };

    const importar = typeof opciones.importar === 'function'
        ? opciones.importar
        : (url) => import(url);

    const graficos = crearGraficos();
    void graficos.cargar();
    const cartas = crearCartas();
    void cartas.cargar();

    const fetchParaPropias = opciones.peticion !== undefined
        ? opciones.peticion
        : (typeof globalThis.fetch === 'function' ? globalThis.fetch.bind(globalThis) : undefined);
    const propias = opciones.propias ?? crearPropias({
        fetchFn: fetchParaPropias,
        base: opciones.basePropias ?? ''
    });

    let ui = null;
    let plan = { piezas: [], orden: [], errores: [] };
    const modulosCargados = new Map();
    const fachadas = new Map();
    const tablasAyudas = new Map(); // A10b-3: id de pieza → ayudas al pasar el ratón ya preparadas (ver ayudas.js)

    const app = {
        estado: 'cargando',
        errores: [],
        avisos: [],
        manifiesto: null,
        piezas: plan.piezas,
        areas: opciones.areas ?? [],
        pantallas: opciones.pantallas ?? ['inicio', 'juego', 'ajustes', 'piezas'],
        entrada: null,
        dev: Boolean(opciones.dev),
        bus: null,
        almacen: null,
        ajustes: null,
        navegacion: null,
        archivos: null,
        partida: null,
        pwa: null,
        esquemas: null,
        ficheros: null,
        graficos,
        propias,
        cartas,
        ayudaDe: (id) => tablasAyudas.get(id) ?? null,
        modulo: (id) => {
            const efectiva = resolverModulo(plan.piezas, id);
            if (!efectiva || efectiva.estado === 'fallida' || efectiva.estado === 'inactiva' || efectiva.estado === 'sustituida') {
                return undefined;
            }
            return modulosCargados.get(efectiva.id);
        },
        proveedor: (contrato, version) => {
            for (const pieza of plan.piezas) {
                if (pieza.estado === 'cargada' || (pieza.estado === 'pendiente' && modulosCargados.has(pieza.id))) {
                    const cumple = (pieza.cumple ?? []).some(c =>
                        c.contrato === contrato && (version === undefined || c.version === version)
                    );
                    if (cumple) {
                        return modulosCargados.get(pieza.id);
                    }
                }
            }
            return undefined;
        },
        navegar: (destino, parametros) => {
            if (app.navegacion) {
                app.navegacion.navegar(destino, parametros);
            }
        },
        fijarRuta: (destino, sub) => {
            if (app.navegacion) {
                const res = app.navegacion.fijarRuta(destino, sub);
                ui?.refrescarRuta?.();
                return res;
            }
        },
        exportar: async (coleccion, id) => {
            if (!app.archivos) {
                throw new ErrorNucleo(CODIGOS.no_encontrado, 'El sistema de archivos no está iniciado.');
            }
            return app.archivos.exportar(coleccion, id);
        },
        importar: async (archivo) => {
            if (!app.archivos) {
                throw new ErrorNucleo(CODIGOS.formato_desconocido, 'El sistema de archivos no está iniciado.');
            }
            return app.archivos.importar(archivo);
        },
        importarYGuardar: async (archivo, opts) => {
            if (!app.archivos) {
                throw new ErrorNucleo(CODIGOS.formato_desconocido, 'El sistema de archivos no está iniciado.');
            }
            return app.archivos.importarYGuardar(archivo, opts);
        },
        montarPieza: (id, elemento) => {
            const mod = app.modulo(id);
            if (!mod || typeof mod.montar !== 'function') {
                throw new ErrorNucleo(
                    CODIGOS.no_encontrado,
                    `La pieza «${id}» no existe o no se puede montar.`,
                    { id }
                );
            }
            if (elemento && !elemento.ownerDocument) {
                const docPrincipal = raiz?.ownerDocument ?? globalThis.document;
                if (docPrincipal) {
                    elemento.ownerDocument = docPrincipal;
                }
            }
            const fachada = app.bus ? app.bus.paraPieza(id) : null;
            const ctx = {
                estado: app.partida ? app.partida.estado : (() => null),
                paquete: app.partida ? app.partida.paquete : (() => null),
                personaje: app.partida ? app.partida.personaje : (() => null),
                ajustes: app.ajustes ? app.ajustes.obtener : (() => ({})),
                parametros: () => clonar(app.navegacion?.actual?.()?.parametros ?? {}),
                navegar: (destino, parametros) => app.navegacion?.navegar(destino, parametros),
                // Decisión 142: una pieza con pantallas internas registra aquí su «un paso atrás» (devuelve true si lo hizo);
                // el «‹ Volver» de la barra lo llama antes de volver a la pantalla anterior. Devuelve la función para darse de baja.
                registrarVolver: (manejador) => app.navegacion?.registrarVolver?.(manejador) ?? (() => {}),
                // A8n3: «sigo en una partida en curso»; mientras sea true el Atrás del navegador no la abandona.
                retenerAtras: (fn) => app.navegacion?.retenerAtras?.(fn) ?? (() => {}),
                fijarRuta: (destino, sub) => {
                    const actual = app.navegacion?.fijarRuta(destino, sub);
                    ui?.refrescarRuta?.();
                    return actual;
                },
                suscribir: fachada ? (nombre, fn) => fachada.escuchar(nombre, fn) : () => () => {},
                solicitar: app.partida ? app.partida.solicitar : () => {
                    throw new ErrorNucleo(CODIGOS.sin_partida, 'No hay sistema de partida.');
                }
            };
            const resultado = mod.montar(elemento, ctx);
            // A10b-3: las ayudas al pasar el ratón de esta pieza (también para lo que se dibuje después).
            const ayudas = vigilarAyudas(elemento, tablasAyudas.get(id) ?? null);
            return {
                desmontar() {
                    try {
                        ayudas.parar();
                        resultado?.desmontar?.();
                    } finally {
                        fachada?.soltarTodo?.();
                    }
                }
            };
        },
        recargar: opciones.recargar ?? (() => iniciar(raiz, opciones)),
        cerrar: () => {
            try { app.almacen?.cerrar?.(); } catch {}
            try { app.partida?.cerrar?.(); } catch {}
            try { app.navegacion?.cerrar?.(); } catch {}
            try { ui?.desmontar?.(); } catch {}
        }
    };

    // (1) Si hay raíz, monta la UI con «Cargando…»
    if (raiz) {
        ui = montarUI({ raiz, app });
    }

    try {
        // (2) Importa validar.mjs de la carpeta de esquemas y crea esquemas; lee contrato_nucleo.json; precarga esquemas
        let contratoNucleo = null;
        let vocabulario = null;
        let esquemas = null;

        try {
            const urlValidar = new URL('validar.mjs', urlEsquemas).href;
            const moduloValidar = await importar(urlValidar);
            const validarFn = moduloValidar?.validar;
            if (typeof validarFn !== 'function') {
                throw new Error('El módulo validar.mjs no exporta la función "validar"');
            }

            esquemas = await crearEsquemas({ leer, base: urlEsquemas, validarFn });
            app.esquemas = esquemas;

            const urlContrato = new URL('contrato_nucleo.json', urlDatos).href;
            const rawContrato = await leer(urlContrato);
            contratoNucleo = typeof rawContrato === 'string' ? JSON.parse(rawContrato) : rawContrato;

            if (contratoNucleo.colecciones && !contratoNucleo.colecciones.campanas) {
                contratoNucleo.colecciones.campanas = { almacen: 'datos' };
            }
            if (contratoNucleo.almacenes?.datos && !contratoNucleo.almacenes.datos.version) {
                contratoNucleo.almacenes.datos.version = 2;
            }
            const navEnum = contratoNucleo.mensajes?.navegar?.properties?.area?.enum;
            if (Array.isArray(navEnum) && !navEnum.includes('campanas')) {
                navEnum.push('campanas');
            }

            const aPrecargar = new Set(['modulos.schema.json', 'vocabulario.json']);
            if (contratoNucleo.ajustes_esquema) {
                aPrecargar.add(contratoNucleo.ajustes_esquema);
            }
            if (contratoNucleo.formatos) {
                for (const fmt of Object.values(contratoNucleo.formatos)) {
                    if (fmt.esquema) aPrecargar.add(fmt.esquema);
                    if (fmt.esquema_archivo) aPrecargar.add(fmt.esquema_archivo);
                }
            }
            if (contratoNucleo.mensajes) {
                for (const m of Object.values(contratoNucleo.mensajes)) {
                    if (typeof m.$ref === 'string') aPrecargar.add(m.$ref);
                    if (typeof m.items?.$ref === 'string') aPrecargar.add(m.items.$ref);
                }
            }

            await esquemas.precargar(Array.from(aPrecargar));
            vocabulario = esquemas.obtener('vocabulario.json');
        } catch (error) {
            app.estado = 'error';
            app.errores.push({
                codigo: CODIGOS.esquemas_no_disponibles,
                mensaje: `No se pudieron cargar los esquemas necesarios: ${error?.message || error}`,
                detalle: error?.detalle || { causa: String(error?.message || error) }
            });
            if (raiz) {
                ui?.desmontar?.();
                ui = montarUI({ raiz, app });
            }
            return app;
        }

        // (3) Lee modulos.json (manifiesto_ilegible) y lo valida con modulos.schema.json (manifiesto_invalido)
        let manifiesto = null;
        try {
            const rawModulos = await leer(urlModulos);
            manifiesto = typeof rawModulos === 'string' ? JSON.parse(rawModulos) : rawModulos;
        } catch (error) {
            app.estado = 'error';
            app.errores.push({
                codigo: CODIGOS.manifiesto_ilegible,
                mensaje: `No se pudo leer el archivo de manifiesto: ${error?.message || error}`,
                detalle: { url: urlModulos, causa: String(error?.message || error) }
            });
            if (raiz) {
                ui?.desmontar?.();
                ui = montarUI({ raiz, app });
            }
            return app;
        }

        if (!manifiesto || typeof manifiesto !== 'object') {
            app.estado = 'error';
            app.errores.push({
                codigo: CODIGOS.manifiesto_invalido,
                mensaje: 'El manifiesto no es un objeto JSON válido.',
                detalle: { url: urlModulos }
            });
            if (raiz) {
                ui?.desmontar?.();
                ui = montarUI({ raiz, app });
            }
            return app;
        }

        const erroresManifiesto = esquemas.validar('modulos.schema.json', manifiesto);
        if (erroresManifiesto.length > 0) {
            app.estado = 'error';
            app.errores.push({
                codigo: CODIGOS.manifiesto_invalido,
                mensaje: 'El manifiesto no cumple el esquema modulos.schema.json.',
                detalle: { errores: erroresManifiesto }
            });
            if (raiz) {
                ui?.desmontar?.();
                ui = montarUI({ raiz, app });
            }
            return app;
        }

        const tieneRutaInvalida = Array.isArray(manifiesto.modulos) && manifiesto.modulos.some(m => {
            if (typeof m?.ruta !== 'string') return false;
            const ruta = m.ruta;
            return ruta.includes('\\') || ruta.split('/').includes('..');
        });

        if (tieneRutaInvalida) {
            app.estado = 'error';
            app.errores.push({
                codigo: CODIGOS.manifiesto_invalido,
                mensaje: 'La ruta de un módulo contiene segmentos ".." o barras invertidas.',
                detalle: { motivo: 'ruta_no_permitida' }
            });
            if (raiz) {
                ui?.desmontar?.();
                ui = montarUI({ raiz, app });
            }
            return app;
        }

        app.manifiesto = clonar(manifiesto);

        try {
            const [rawJuegos, rawAccesos] = await Promise.all([
                leer(new URL('datos/juegos.json', urlDatos).href),
                leer(new URL('datos/accesos.json', urlDatos).href)
            ]);
            app.entrada = {
                juegos: typeof rawJuegos === 'string' ? JSON.parse(rawJuegos) : rawJuegos,
                accesos: typeof rawAccesos === 'string' ? JSON.parse(rawAccesos) : rawAccesos
            };
        } catch {
            app.entrada = null;
            app.avisos.push({
                codigo: 'juegos_no_disponibles',
                mensaje: 'No se pudieron cargar los juegos.'
            });
        }

        // (4) Precarga los esquemas de manifiesto.contratos[].esquema
        try {
            const esquemasContratos = (manifiesto.contratos ?? [])
                .map(c => c.esquema)
                .filter(Boolean);
            if (esquemasContratos.length > 0) {
                await esquemas.precargar(esquemasContratos);
            }
        } catch (error) {
            app.estado = 'error';
            app.errores.push({
                codigo: CODIGOS.esquemas_no_disponibles,
                mensaje: `No se pudieron precargar los esquemas de los contratos del manifiesto: ${error?.message || error}`,
                detalle: { causa: String(error?.message || error) }
            });
            if (raiz) {
                ui?.desmontar?.();
                ui = montarUI({ raiz, app });
            }
            return app;
        }

        // (5) Crea almacén, bus, ajustes, archivos, navegación, PWA y partida; conecta oyentes del núcleo
        const avisarAlmacen = (codigo, mensaje, detalle) => {
            if (!app.avisos.some(a => a.codigo === codigo)) {
                app.avisos.push({ codigo, mensaje, detalle });
            }
        };
        const idb = opciones.idb !== undefined ? opciones.idb : globalThis.indexedDB;
        const almacenBase = await crearAlmacen({
            idb,
            colecciones: contratoNucleo.colecciones,
            almacenes: contratoNucleo.almacenes,
            avisar: avisarAlmacen
        });
        // 28/11/2026: los héroes se copian también a la carpeta de la app (si hay carpeta real).
        const copiaPersonajes = crearCopiaPersonajes({
            almacen: almacenBase,
            ficheros: () => app.ficheros,
            nombreDe: (p) => nombreLegible('personajes', p),
            avisar: (codigo, mensaje, detalle) => app.avisos.push({ codigo, mensaje, detalle })
        });
        const almacen = copiaPersonajes.almacen;
        app.almacen = almacen;

        const vocabMensajes = vocabulario?.mensajes ?? {};
        const contratoMensajes = contratoNucleo?.mensajes ?? {};

        for (const nombre of Object.keys(contratoMensajes)) {
            if (!Object.prototype.hasOwnProperty.call(vocabMensajes, nombre)) {
                app.avisos.push({
                    codigo: 'mensaje_fuera_de_vocabulario',
                    mensaje: `El mensaje «${nombre}» de contrato_nucleo no está en el vocabulario.`,
                    detalle: { mensaje: nombre }
                });
            }
        }

        const mensajesBus = {};
        for (const nombre of Object.keys(vocabMensajes)) {
            if (Object.prototype.hasOwnProperty.call(contratoMensajes, nombre)) {
                const esquemaMsg = contratoMensajes[nombre];
                if (esquemaMsg && typeof esquemaMsg === 'object' && Object.keys(esquemaMsg).length > 0) {
                    mensajesBus[nombre] = esquemaMsg;
                } else {
                    app.avisos.push({
                        codigo: 'mensaje_sin_esquema',
                        mensaje: `El mensaje «${nombre}» no tiene esquema en contrato_nucleo.`,
                        detalle: { mensaje: nombre }
                    });
                    mensajesBus[nombre] = true;
                }
            } else {
                app.avisos.push({
                    codigo: 'mensaje_sin_esquema',
                    mensaje: `El mensaje «${nombre}» del vocabulario no tiene esquema asociado.`,
                    detalle: { mensaje: nombre }
                });
                mensajesBus[nombre] = true;
            }
        }

        const bus = crearBus({
            mensajes: mensajesBus,
            validar: (esquema, payload) => {
                if (esquema === true || !esquema || (typeof esquema === 'object' && Object.keys(esquema).length === 0)) {
                    return [];
                }
                return esquemas.validar(esquema, payload);
            },
            dev: Boolean(opciones.dev)
        });
        app.bus = bus;

        let esquemaAjustes = contratoNucleo.ajustes_esquema;
        if (typeof esquemaAjustes === 'string') {
            const [fichero, fragmento] = esquemaAjustes.split('#');
            const doc = esquemas.obtener(fichero);
            if (fragmento) {
                const partes = fragmento.replace(/^\//, '').split('/');
                let cur = doc;
                for (const p of partes) {
                    cur = cur?.[p];
                }
                esquemaAjustes = cur ?? { $ref: contratoNucleo.ajustes_esquema };
            } else {
                esquemaAjustes = doc;
            }
        }

        const avisarAjustes = (codigo, mensaje, detalle) => {
            app.avisos.push({ codigo, mensaje, detalle });
        };

        const ajustes = await crearAjustes({
            almacen,
            validar: (ref, inst) => esquemas.validar(ref, inst),
            esquema: esquemaAjustes,
            defecto: contratoNucleo.ajustes_defecto ?? {},
            avisar: avisarAjustes
        });
        app.ajustes = ajustes;

        const migraciones = crearMigraciones();
        const ahoraFn = typeof opciones.ahora === 'function' ? opciones.ahora : () => new Date().toISOString();
        const nuevoIdFn = typeof opciones.nuevoId === 'function'
            ? opciones.nuevoId
            : (() => {
                let contador = 0;
                return () => `p_${Date.now().toString(36)}_${(contador++).toString(36)}`;
            })();

        const appNombre = manifiesto.app?.nombre ?? 'DesHero';
        const archivos = crearArchivos({
            almacen,
            validar: (ref, doc) => esquemas.validar(ref, doc),
            formatos: contratoNucleo.formatos ?? {},
            migraciones,
            ahora: ahoraFn,
            appNombre
        });
        app.archivos = archivos;

        const destinosEnum = contratoNucleo.mensajes?.navegar?.properties?.area?.enum ?? [];
        const areasIniciales = destinosEnum.filter((destino) => !app.pantallas.includes(destino));
        if (!areasIniciales.includes('campanas')) {
            areasIniciales.push('campanas');
        }
        app.areas = opciones.areas ?? areasIniciales;
        const ventanaNavegacion = opciones.ventana
            ?? raiz?.ownerDocument?.defaultView
            ?? globalThis.window;
        const navegacion = crearNavegacion({
            areas: app.areas,
            pantallas: app.pantallas,
            ventana: ventanaNavegacion
        });
        app.navegacion = navegacion;
        navegacion.sincronizarHash();

        const pwa = crearPwa({
            navegador: opciones.navegador !== undefined ? opciones.navegador : globalThis.navigator,
            ventana: opciones.ventana !== undefined ? opciones.ventana : globalThis.window,
            urlSW: opciones.urlSW ?? new URL('../sw.js', import.meta.url).href,
            alCambiar: (evento) => {
                if (evento?.tipo === 'sw_no_disponible') {
                    if (!app.avisos.some(a => a.codigo === 'sw_no_disponible')) {
                        app.avisos.push({
                            codigo: 'sw_no_disponible',
                            mensaje: evento.mensaje ?? 'No se pudo activar el modo sin conexión en este aparato. La app funciona igual mientras tengas conexión.',
                            detalle: evento.detalle ?? { causa: evento.mensaje }
                        });
                    }
                }
                ui?.refrescar?.();
            }
        });
        app.pwa = pwa;

        const partida = crearPartida({
            almacen,
            bus,
            validar: (ref, doc) => esquemas.validar(ref, doc),
            ajustes,
            proveedor: (c, v) => app.proveedor(c, v),
            ahora: ahoraFn,
            nuevoId: nuevoIdFn,
            dev: Boolean(opciones.dev),
            avisar: (codigo, mensaje, detalle) => {
                app.avisos.push({ codigo, mensaje, detalle });
            }
        });
        app.partida = partida;

        const avisarFicheros = (mensaje) => {
            // Un solo aviso de «no se guarda» basta: si el almacén ya avisó (modo privado), no se repite por los ficheros.
            if (app.avisos.some(aviso => aviso.codigo === 'almacenamiento_no_persistente')) {
                return;
            }
            app.avisos.push({
                codigo: 'almacenamiento_no_persistente',
                mensaje: String(mensaje),
                detalle: { almacen: 'ficheros' }
            });
        };

        const idbParaFicheros = opciones.idbFicheros !== undefined ? opciones.idbFicheros : idb;
        const ajustesKv = opciones.ajustesKv ?? await abrirKv(idbParaFicheros, {
            base: 'deshero_ficheros',
            almacen: 'ajustes',
            alAvisar: avisarFicheros
        });

        const internoKv = opciones.internoKv ?? await abrirKv(idbParaFicheros, {
            base: 'deshero_ficheros',
            almacen: 'ficheros',
            alAvisar: avisarFicheros
        });

        const ventanaFicheros = opciones.ventana ?? globalThis;
        const ahoraParaGestor = () => {
            if (typeof opciones.ahora === 'function') {
                const v = opciones.ahora();
                return v instanceof Date ? v : new Date(v);
            }
            return new Date();
        };

        const gestor = crearGestor({
            ventana: ventanaFicheros,
            ajustesKv,
            internoKv,
            ahora: ahoraParaGestor,
            peticion: opciones.peticion !== undefined
                ? opciones.peticion
                : (typeof globalThis.fetch === 'function' ? globalThis.fetch.bind(globalThis) : undefined),
            baseApi: opciones.baseApi ?? '/api/app'
        });

        function bajar(nombre, texto) {
            const doc = raiz?.ownerDocument ?? (typeof document !== 'undefined' ? document : null);
            if (!doc || typeof doc.createElement !== 'function') return;
            const enlace = doc.createElement('a');
            enlace.setAttribute('download', nombre);
            if (globalThis.URL?.createObjectURL && typeof Blob !== 'undefined') {
                const blob = new Blob([texto], { type: 'application/json' });
                const url = globalThis.URL.createObjectURL(blob);
                enlace.setAttribute('href', url);
                enlace.click();
                setTimeout(() => {
                    try { globalThis.URL?.revokeObjectURL?.(url); } catch {}
                }, 1000);
            } else {
                enlace.setAttribute('href', 'data:application/json;charset=utf-8,' + encodeURIComponent(texto));
                enlace.click();
            }
        }

        const selectorFn = crearSelector(
            { ...gestor, nombreLegible, bajar },
            { documento: raiz?.ownerDocument ?? (typeof document !== 'undefined' ? document : null) }
        );

        const fachadaFicheros = {
            estado: gestor.estado,
            elegirCarpeta: gestor.elegirCarpeta,
            usarInterno: gestor.usarInterno,
            darPermiso: gestor.darPermiso,
            olvidar: gestor.olvidar,
            listar: gestor.listar,
            leer: gestor.leer,
            guardar: gestor.guardar,
            borrar: gestor.borrar,
            descargar: gestor.descargar,
            dibujarSelector: (contenedor, opts) => selectorFn(contenedor, opts),
            nombreFichero,
            nombreLegible,
            bajar
        };
        app.ficheros = fachadaFicheros;

        // Recuperar desde la carpeta los héroes que falten y copiar a la carpeta los que falten allí.
        // Nunca pisa un héroe del navegador ni borra nada. Sin carpeta real no hace nada.
        try {
            app.copiaPersonajes = await copiaPersonajes.sincronizar();
        } catch (error) {
            app.avisos.push({
                codigo: 'copia_personajes_fallida',
                mensaje: 'No se pudieron sincronizar los héroes con la carpeta de la app.',
                detalle: { error: error?.message ?? String(error) }
            });
        }

        // Oyentes del propio núcleo
        bus.escuchar('accion_solicitada', async (payload) => {
            try {
                await partida.solicitar(payload);
            } catch (error) {
                bus.emitir('error_de_pieza', {
                    pieza: 'nucleo',
                    mensaje: error?.message || String(error),
                    detalle: 'accion_solicitada'
                });
            }
        }, 'nucleo');

        bus.escuchar('paquete_cargado', async (payload) => {
            try {
                await almacen.guardar('paquetes', payload.id, payload);
                partida.fijarPaquete(payload);
            } catch (error) {
                bus.emitir('error_de_pieza', {
                    pieza: 'nucleo',
                    mensaje: error?.message || String(error),
                    detalle: 'paquete_cargado'
                });
            }
        }, 'nucleo');

        bus.escuchar('personaje_cambiado', async (payload) => {
            try {
                await almacen.guardar('personajes', payload.id, payload);
                partida.fijarPersonaje(payload);
            } catch (error) {
                bus.emitir('error_de_pieza', {
                    pieza: 'nucleo',
                    mensaje: error?.message || String(error),
                    detalle: 'personaje_cambiado'
                });
            }
        }, 'nucleo');

        bus.escuchar('navegar', (payload) => {
            try {
                navegacion.navegar(payload.area, payload.parametros);
            } catch (error) {
                bus.emitir('error_de_pieza', {
                    pieza: 'nucleo',
                    mensaje: error?.message || String(error),
                    detalle: 'navegar'
                });
            }
        }, 'nucleo');

        // (6) Planificar + cargarPiezas
        plan = planificar(manifiesto, { firmas: contratoNucleo.firmas });
        app.piezas = plan.piezas;
        for (const err of plan.errores) {
            app.errores.push(err);
        }

        function crearApiParaPieza(pieza) {
            const fachadaBus = bus.paraPieza(pieza.id);
            fachadas.set(pieza.id, fachadaBus);

            const api = {
                id: pieza.id,
                version: pieza.version,
                bus: fachadaBus,
                almacen: {
                    guardar: almacen.guardar,
                    cargar: almacen.cargar,
                    listar: almacen.listar,
                    borrar: almacen.borrar
                },
                ajustes: {
                    obtener: ajustes.obtener,
                    escuchar: ajustes.escuchar
                },
                ficheros: fachadaFicheros,
                graficos,
                cartas,
                propias,
                migraciones: {
                    registrar: migraciones.registrar
                },
                validar: esquemas.validar,
                esquema: esquemas.obtener,
                modulo: app.modulo,
                proveedor: app.proveedor,
                navegar: app.navegar,
                avisar: (mensaje, detalle) => {
                    app.avisos.push({
                        codigo: 'aviso_de_pieza',
                        mensaje: String(mensaje),
                        pieza: pieza.id,
                        detalle
                    });
                },
                soltar: () => fachadaBus.soltarTodo()
            };
            fachadaBus.soltar = () => fachadaBus.soltarTodo();
            return api;
        }

        const resultadoCarga = await cargarPiezas({
            plan,
            manifiesto,
            baseUrl: urlBase,
            importar,
            modulos: modulosCargados,
            firmas: contratoNucleo.firmas ?? {},
            crearApi: crearApiParaPieza,
            alError: (pieza, error) => {
                const fachada = fachadas.get(pieza.id);
                fachada?.soltarTodo?.();
                const mensaje = error?.message || String(error);
                try {
                    bus.emitir('error_de_pieza', {
                        pieza: pieza.id,
                        mensaje,
                        detalle: error?.codigo ?? 'carga'
                    });
                } catch {
                    // Ignorar si el bus no puede emitir
                }
            }
        });

        for (const [id, exp] of resultadoCarga.modulos) {
            modulosCargados.set(id, exp);
            if (exp?.area && typeof exp.area === 'string' && !app.pantallas.includes(exp.area)) {
                if (!app.areas.includes(exp.area)) {
                    app.areas.push(exp.area);
                }
                app.navegacion?.registrarArea?.(exp.area);
            }
        }

        for (const err of resultadoCarga.errores) {
            app.errores.push(err);
        }

        // (6b) Ayudas al pasar el ratón (A10b-3): son opcionales; si un fichero falta o está mal, esa pieza se queda sin ayuda y la app sigue.
        for (const pieza of plan.piezas) {
            if (typeof pieza.ayudas !== 'string' || pieza.estado === 'fallida' || pieza.estado === 'inactiva') continue;
            try {
                const url = new URL(`${String(pieza.ruta).replace(/\/+$/, '')}/${pieza.ayudas.replace(/^\/+/, '')}`, urlBase).href;
                const crudo = await leer(url);
                const tabla = prepararTabla(typeof crudo === 'string' ? JSON.parse(crudo) : crudo);
                if (tabla) tablasAyudas.set(pieza.id, tabla);
            } catch { /* sin ayudas para esa pieza */ }
        }

        // (7) Calcula app.estado y monta la UI definitiva
        if (app.estado !== 'error') {
            const hayErroresDePieza = app.errores.some(e => e.pieza !== undefined) || app.errores.length > 0;
            app.estado = hayErroresDePieza ? 'degradada' : 'ok';
        }

        if (raiz) {
            ui?.desmontar?.();
            ui = montarUI({ raiz, app });
        }

        // (8) Registra service worker y precachea
        if (opciones.sw !== false) {
            try {
                await pwa.registrar();
            } catch (swError) {
                console.warn?.('No se pudo registrar el servicio sin conexión:', swError);
                if (!app.avisos.some(a => a.codigo === 'sw_no_disponible')) {
                    app.avisos.push({
                        codigo: 'sw_no_disponible',
                        mensaje: 'No se pudo activar el modo sin conexión en este aparato. La app funciona igual mientras tengas conexión.',
                        detalle: { causa: String(swError?.message || swError) }
                    });
                }
            }
        }

        try {
            await pwa.precachear();
        } catch {
            // Ignorar fallo de precacheo
        }

        return app;
    } catch (errorInesperado) {
        app.estado = 'error';
        app.errores.push({
            codigo: errorInesperado?.codigo ?? CODIGOS.manifiesto_invalido,
            mensaje: errorInesperado?.message ?? String(errorInesperado),
            detalle: errorInesperado?.detalle ?? { causa: String(errorInesperado?.message || errorInesperado) }
        });
        if (raiz) {
            ui?.desmontar?.();
            ui = montarUI({ raiz, app });
        }
        return app;
    }
}
