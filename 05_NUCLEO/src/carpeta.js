/** Carpeta de ficheros de DesHero, en disco o almacenamiento interno. */

import { ErrorNucleo, CODIGOS } from './errores.js';
import { CLASES, analizarNombre, fechaDia, nombreFichero } from './nombres.js';

const codificador = new TextEncoder();

function validarClase(clase) {
  if (!CLASES.includes(clase)) {
    throw new ErrorNucleo(CODIGOS.nombre_no_valido, 'La clase de fichero no es valida');
  }
}

function validarFichero(fichero) {
  if (typeof fichero !== 'string' || !fichero || !fichero.toLowerCase().endsWith('.json') ||
      fichero.includes('/') || fichero.includes('\\') || fichero.includes('..') || fichero.includes('\0')) {
    throw new ErrorNucleo(CODIGOS.nombre_no_valido, 'El nombre de fichero no es valido');
  }
}

function noEncontrado(error) {
  return error?.name === 'NotFoundError';
}

function errorNoEncontrado() {
  return new ErrorNucleo(CODIGOS.fichero_no_encontrado, 'El fichero no existe');
}

function idDocumento(texto) {
  try {
    const doc = JSON.parse(texto);
    const id = doc?.id ?? doc?.personaje?.id;
    return id === undefined || id === null ? { tiene: false } : { tiene: true, id };
  } catch {
    return { tiene: false };
  }
}

function entrada(fichero, bytes, modificado) {
  const analisis = analizarNombre(fichero);
  return {
    fichero,
    slug: analisis?.slug ?? null,
    fecha: analisis?.fecha ?? null,
    n: analisis?.n ?? null,
    bytes,
    modificado
  };
}

function ordenar(entradas) {
  return entradas.sort((a, b) => b.modificado - a.modificado || a.fichero.localeCompare(b.fichero));
}

function colaEscrituras() {
  let cola = Promise.resolve();
  return operacion => {
    const turno = cola.then(operacion, operacion);
    cola = turno.catch(() => {});
    return turno;
  };
}

function validarTexto(texto) {
  try {
    JSON.parse(texto);
  } catch {
    throw new ErrorNucleo(CODIGOS.documento_invalido, 'El documento no contiene JSON valido');
  }
}

async function elegirDestino({ nombre, id, fecha, leerExistente }) {
  let n = 1;
  while (true) {
    const fichero = nombreFichero(nombre, fecha, n);
    const texto = await leerExistente(fichero);
    if (texto == null) return { fichero, sobrescrito: false };
    const hallado = idDocumento(texto);
    if (hallado.tiene && hallado.id === id) return { fichero, sobrescrito: true };
    n++;
  }
}

export function crearCarpetaDisco(raiz, { ahora = () => new Date() } = {}) {
  const enCola = colaEscrituras();
  const subcarpeta = (clase, create) => raiz.getDirectoryHandle(clase, { create });

  async function listar(clase) {
    validarClase(clase);
    let dir;
    try { dir = await subcarpeta(clase, false); } catch (error) {
      if (noEncontrado(error)) return [];
      throw error;
    }
    const resultado = [];
    const iterable = typeof dir.entries === 'function' ? dir.entries() : dir.values();
    for await (const elemento of iterable) {
      const handle = Array.isArray(elemento) ? elemento[1] : elemento;
      const nombre = Array.isArray(elemento) ? elemento[0] : handle.name;
      if (handle?.kind !== 'file' || typeof nombre !== 'string' || !nombre.toLowerCase().endsWith('.json')) continue;
      const file = await handle.getFile();
      resultado.push(entrada(nombre, file.size, file.lastModified));
    }
    return ordenar(resultado);
  }

  async function leer(clase, fichero) {
    validarClase(clase); validarFichero(fichero);
    try {
      const dir = await subcarpeta(clase, false);
      const handle = await dir.getFileHandle(fichero, { create: false });
      return await (await handle.getFile()).text();
    } catch (error) {
      if (noEncontrado(error)) throw errorNoEncontrado();
      throw error;
    }
  }

  async function guardar(clase, { nombre, id, texto, fecha = fechaDia(ahora()) }) {
    validarClase(clase); validarTexto(texto);
    return enCola(async () => {
      const dir = await subcarpeta(clase, true);
      const destino = await elegirDestino({ nombre, id, fecha, leerExistente: async fichero => {
        try {
          const existente = await dir.getFileHandle(fichero, { create: false });
          return await (await existente.getFile()).text();
        } catch (error) {
          if (noEncontrado(error)) return null;
          throw error;
        }
      }});
      const { fichero, sobrescrito } = destino;
      let eraNuevo = false;
      try { await dir.getFileHandle(fichero, { create: false }); }
      catch (error) {
        if (noEncontrado(error)) eraNuevo = true;
        else throw error;
      }
      const handle = await dir.getFileHandle(fichero, { create: true });
      const escritor = await handle.createWritable();
      try {
        await escritor.write(texto);
        await escritor.close();
      } catch (error) {
        try { await escritor.abort(); } catch {}
        if (eraNuevo) {
          try { await dir.removeEntry(fichero); } catch {}
        }
        throw error;
      }
      return { fichero, sobrescrito };
    });
  }

  async function borrar(clase, fichero) {
    validarClase(clase); validarFichero(fichero);
    return enCola(async () => {
      try {
        const dir = await subcarpeta(clase, false);
        await dir.removeEntry(fichero);
      } catch (error) {
        if (noEncontrado(error)) throw errorNoEncontrado();
        throw error;
      }
    });
  }

  return { tipo: 'disco', etiqueta: `carpeta «${raiz.name}»`, listar, leer, guardar, borrar };
}

export function crearCarpetaInterna(kv, { ahora = () => new Date() } = {}) {
  const enCola = colaEscrituras();
  const clave = (clase, fichero) => `${clase}/${fichero}`;

  async function listar(clase) {
    validarClase(clase);
    const resultado = [];
    for (const llave of await kv.claves(`${clase}/`)) {
      const fichero = llave.slice(clase.length + 1);
      if (!llave.startsWith(`${clase}/`) || fichero.includes('/') || fichero.includes('\\') ||
          !fichero.toLowerCase().endsWith('.json')) continue;
      const bruto = await kv.leer(llave);
      if (bruto == null) continue;
      const valor = JSON.parse(bruto);
      resultado.push(entrada(fichero, codificador.encode(valor.texto).length, valor.modificado));
    }
    return ordenar(resultado);
  }

  async function leer(clase, fichero) {
    validarClase(clase); validarFichero(fichero);
    const bruto = await kv.leer(clave(clase, fichero));
    if (bruto == null) throw errorNoEncontrado();
    return JSON.parse(bruto).texto;
  }

  async function guardar(clase, { nombre, id, texto, fecha = fechaDia(ahora()) }) {
    validarClase(clase); validarTexto(texto);
    return enCola(async () => {
      const { fichero, sobrescrito } = await elegirDestino({ nombre, id, fecha, leerExistente: async fichero => {
        const bruto = await kv.leer(clave(clase, fichero));
        if (bruto == null) return null;
        try { return JSON.parse(bruto).texto; } catch { return ''; }
      }});
      await kv.escribir(clave(clase, fichero), JSON.stringify({ texto, modificado: ahora().getTime() }));
      return { fichero, sobrescrito };
    });
  }

  async function borrar(clase, fichero) {
    validarClase(clase); validarFichero(fichero);
    return enCola(async () => {
      const llave = clave(clase, fichero);
      if (await kv.leer(llave) == null) throw errorNoEncontrado();
      await kv.borrar(llave);
    });
  }

  return { tipo: 'interno', etiqueta: 'dentro de la app', listar, leer, guardar, borrar };
}

const MENSAJE_SERVIDOR = 'DesHero ya no responde: mira que la ventana negra de DesHero siga abierta y, si la cerraste, vuelve a abrirlo con el acceso directo.';

function errorServidor() {
  return new ErrorNucleo(CODIGOS.servidor_no_responde, MENSAJE_SERVIDOR);
}

// El servidor cierra las conexiones inactivas y el navegador puede reutilizar una ya cerrada: la PRIMERA petición falla entonces
// con un error de red aunque el servidor esté vivo (visto en A8j: «Todavía no has elegido dónde guardar» al abrir la app).
// Todas las operaciones de la API son idempotentes, así que se repite UNA vez (salvo si la cortó el tiempo máximo).
function conReintento(peticion) {
  return async (destino, opciones) => {
    try { return await peticion(destino, opciones); }
    catch (error) {
      if (opciones?.signal?.aborted) throw error;
      return await peticion(destino, opciones);
    }
  };
}

export function crearCarpetaServidor(peticionCruda, {
  base = '/api/app', ahora = () => new Date(), nombre = 'DESHERO APP', ruta = '', alFallo = () => {}
} = {}) {
  const peticion = conReintento(peticionCruda);
  const enCola = colaEscrituras();
  const url = (...partes) => `${String(base).replace(/\/$/, '')}/${partes.map(encodeURIComponent).join('/')}`;
  async function pedir(destino, opciones = {}) {
    let respuesta;
    try {
      respuesta = await peticion(destino, {
        ...opciones,
        headers: { ...(opciones.headers ?? {}), 'X-DesHero': '1' }
      });
    } catch { alFallo(); throw errorServidor(); }
    if (respuesta.status >= 500) { alFallo(); throw errorServidor(); }
    if (!respuesta.ok) {
      let codigo;
      try { codigo = (await respuesta.json())?.error; } catch {}
      const permitidos = [CODIGOS.fichero_no_encontrado, CODIGOS.nombre_no_valido, CODIGOS.documento_invalido];
      if (permitidos.includes(codigo)) {
        const mensajes = {
          [CODIGOS.fichero_no_encontrado]: 'El fichero no existe',
          [CODIGOS.nombre_no_valido]: 'El nombre de fichero no es válido',
          [CODIGOS.documento_invalido]: 'El documento no contiene JSON válido'
        };
        throw new ErrorNucleo(codigo, mensajes[codigo]);
      }
      throw errorServidor();
    }
    return respuesta;
  }
  async function listar(clase) {
    validarClase(clase);
    let datos;
    try { datos = await (await pedir(url(clase))).json(); }
    catch (error) {
      if (error instanceof ErrorNucleo) throw error;
      alFallo(); throw errorServidor();
    }
    return ordenar((datos.ficheros ?? []).map(x => entrada(x.fichero, x.bytes, x.modificado)));
  }
  async function leer(clase, fichero) {
    validarClase(clase); validarFichero(fichero);
    return (await pedir(url(clase, fichero))).text();
  }
  async function guardar(clase, { nombre: nombreDoc, id, texto, fecha = fechaDia(ahora()) }) {
    validarClase(clase); validarTexto(texto);
    return enCola(async () => {
      const existentes = new Set((await listar(clase)).map(x => x.fichero.toLowerCase()));
      const destino = await elegirDestino({ nombre: nombreDoc, id, fecha, leerExistente: async fichero => {
        if (!existentes.has(fichero.toLowerCase())) return null;
        try { return await leer(clase, fichero); }
        catch (error) { if (error?.codigo === CODIGOS.fichero_no_encontrado) return null; throw error; }
      }});
      await pedir(url(clase, destino.fichero), {
        method: 'PUT', body: texto, headers: { 'Content-Type': 'application/json; charset=utf-8' }
      });
      return destino;
    });
  }
  async function borrar(clase, fichero) {
    validarClase(clase); validarFichero(fichero);
    await enCola(() => pedir(url(clase, fichero), { method: 'DELETE' }));
  }
  return { tipo: 'servidor', etiqueta: `carpeta «${nombre}»`, ruta, listar, leer, guardar, borrar };
}

export function crearGestor({ ventana, ajustesKv, internoKv, ahora = () => new Date(), peticion, baseApi = '/api/app' }) {
  let cargado = false, carga;
  let eleccion = null, activa = null;
  let servidor = null, consultaServidor = null, consultadoEn = -Infinity;
  let servidorVisto = false; // ya hubo servidor de datos (ahora o en una sesión anterior): si desaparece, se avisa en vez de «elige carpeta»
  let ultimoServidor = null; // {nombre, ruta} del último servidor visto; se guarda en ajustes para verlo sin conexión
  const milisAhora = () => {
    const valor = ahora();
    return valor instanceof Date ? valor.getTime() : new Date(valor).getTime();
  };
  async function detectarServidor() {
    if (typeof peticion !== 'function') return null;
    const instante = milisAhora();
    if (consultaServidor && instante - consultadoEn < 10000) return consultaServidor;
    consultadoEn = instante;
    consultaServidor = (async () => {
      const controlador = typeof AbortController === 'function' ? new AbortController() : null;
      let temporizador;
      try {
        const agotado = new Promise((_, rechazar) => { temporizador = setTimeout(() => {
          controlador?.abort();
          rechazar(new Error('tiempo agotado'));
        }, 2000); });
        const respuesta = await Promise.race([
          conReintento(peticion)(`${String(baseApi).replace(/\/$/, '')}/estado`, {
            headers: { 'X-DesHero': '1' }, signal: controlador?.signal
          }),
          agotado
        ]);
        if (!respuesta.ok) return null;
        const datos = await respuesta.json();
        if (!datos?.disponible) return null;
        servidorVisto = true;
        const visto = { nombre: datos.nombre ?? 'DESHERO APP', ruta: datos.carpeta ?? '' };
        if (JSON.stringify(visto) !== JSON.stringify(ultimoServidor)) {
          ultimoServidor = visto;
          Promise.resolve(ajustesKv.escribir('servidor_visto', visto)).catch(() => {});
        }
        return crearCarpetaServidor(peticion, {
          base: baseApi, ahora, nombre: datos.nombre ?? 'DESHERO APP', ruta: datos.carpeta ?? '',
          // Un fallo de red NO se recuerda: en cuanto el servidor vuelve (el usuario reabrió DesHero) se detecta sin esperar.
          alFallo: () => { servidor = null; consultaServidor = null; consultadoEn = -Infinity; }
        });
      } catch { consultadoEn = -Infinity; return null; }
      finally { clearTimeout(temporizador); }
    })();
    servidor = await consultaServidor;
    return servidor;
  }
  const cargar = () => {
    if (!cargado) {
      cargado = true;
      carga = Promise.all([ajustesKv.leer('carpeta'), ajustesKv.leer('servidor_visto')]).then(([valor, visto]) => {
        if (visto && typeof visto === 'object') { servidorVisto = true; ultimoServidor = visto; }
        if (valor?.modo === 'disco' && valor.handle) eleccion = valor;
        else if (valor?.modo === 'interno') eleccion = { modo: 'interno' };
        else if (valor === 'interno') eleccion = { modo: 'interno' };
        else if (valor && typeof valor === 'object') eleccion = { modo: 'disco', handle: valor };
        else eleccion = { modo: 'interno' };
        actualizar();
      });
    }
    return carga;
  };
  function actualizar() {
    activa = eleccion?.modo === 'disco' ? crearCarpetaDisco(eleccion.handle, { ahora }) :
      eleccion?.modo === 'interno' ? crearCarpetaInterna(internoKv, { ahora }) : null;
  }
  async function permisoDisco() {
    if (!eleccion?.handle) return null;
    if (typeof eleccion.handle.queryPermission !== 'function') return 'concedido';
    const valor = await eleccion.handle.queryPermission({ mode: 'readwrite' });
    return valor === 'granted' ? 'concedido' : valor === 'prompt' ? 'pendiente' : 'denegado';
  }
  async function carpetaActiva() {
    await cargar();
    const remota = await detectarServidor();
    if (remota) return remota;
    if (!activa && servidorVisto) throw errorServidor();
    if (!activa) throw new ErrorNucleo(CODIGOS.carpeta_sin_elegir, 'No se ha elegido una carpeta');
    if (eleccion.modo === 'disco' && await permisoDisco() !== 'concedido')
      throw new ErrorNucleo(CODIGOS.carpeta_sin_permiso, 'La carpeta no tiene permiso de escritura');
    return activa;
  }
  async function estado() {
    await cargar();
    const remota = await detectarServidor();
    if (remota) return {
      modo: 'servidor', etiqueta: remota.etiqueta, ruta: remota.ruta,
      puedeElegirCarpeta: false, permiso: 'concedido'
    };
    // Había servidor de datos y no responde ahora: se dice eso, sin ofrecer «elegir carpeta» ni «guardar dentro de la app».
    if (servidorVisto && !activa) return {
      modo: 'servidor_caido', etiqueta: `carpeta «${ultimoServidor?.nombre ?? 'DESHERO APP'}»`, ruta: ultimoServidor?.ruta ?? '',
      puedeElegirCarpeta: false, permiso: null, servidorCaido: true
    };
    return {
      modo: eleccion?.modo ?? 'sin_elegir',
      etiqueta: activa?.etiqueta ?? 'sin elegir',
      puedeElegirCarpeta: typeof ventana?.showDirectoryPicker === 'function',
      permiso: eleccion?.modo === 'disco' ? await permisoDisco() : null,
      ...(servidorVisto && !activa ? { servidorCaido: true } : {})
    };
  }
  async function elegirCarpeta() {
    await cargar();
    if (await detectarServidor()) throw new ErrorNucleo(CODIGOS.carpeta_gestionada_por_servidor, 'DesHero ya está usando la carpeta de tu ordenador');
    if (typeof ventana?.showDirectoryPicker !== 'function')
      throw new ErrorNucleo(CODIGOS.carpeta_no_soportada, 'Este navegador no permite elegir carpetas');
    let handle;
    try { handle = await ventana.showDirectoryPicker({ id: 'deshero', mode: 'readwrite' }); }
    catch (error) { if (error?.name === 'AbortError') return null; throw error; }
    eleccion = { modo: 'disco', handle }; actualizar();
    await ajustesKv.escribir('carpeta', handle);
    return activa;
  }
  async function usarInterno() {
    await cargar();
    if (await detectarServidor()) throw new ErrorNucleo(CODIGOS.carpeta_gestionada_por_servidor, 'DesHero ya está usando la carpeta de tu ordenador');
    eleccion = { modo: 'interno' }; actualizar();
    await ajustesKv.escribir('carpeta', 'interno');
    return activa;
  }
  async function darPermiso() {
    await cargar();
    if (eleccion?.modo !== 'disco') throw new ErrorNucleo(CODIGOS.carpeta_sin_elegir, 'No se ha elegido una carpeta');
    if (typeof eleccion.handle.requestPermission === 'function')
      await eleccion.handle.requestPermission({ mode: 'readwrite' });
    return permisoDisco();
  }
  async function olvidar() {
    await cargar();
    if (await detectarServidor()) return;
    eleccion = null; actualizar(); await ajustesKv.borrar('carpeta');
  }
  const delegar = metodo => async (...args) => (await carpetaActiva())[metodo](...args);
  const leer = delegar('leer');
  return {
    estado, elegirCarpeta, usarInterno, darPermiso, olvidar,
    listar: delegar('listar'), leer, guardar: delegar('guardar'), borrar: delegar('borrar'),
    async descargar(clase, fichero) { return { nombre: fichero, texto: await leer(clase, fichero) }; }
  };
}
