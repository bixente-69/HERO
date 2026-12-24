import { aplicarOp } from '../logica/operaciones.js';
import { desglose as calcularDesglose } from '../calculo/desglose.js';
import { motivoNoEquipable as calcularMotivoNoEquipable, claseAdmite } from '../calculo/equipo.js';
import { validarPersonaje } from '../logica/validacion.js';
import { importar } from '../logica/archivo.js';
import { inversaDe } from '../logica/historial.js';
import { ponerHuecosAlDia } from '../logica/al_dia.js';
import { buscarEntrada } from '../calculo/catalogo.js';
import { textoMotivo, avisoPersonajeDanado, SIN_NOMBRE_OBJETO } from './textos.js';
import { listarReserva, resumenDe, resumenDeBase } from '../logica/resumen.js';

const copia = (valor) => valor == null ? valor : structuredClone(valor);
const fechaHoy = () => new Date().toISOString().slice(0, 10);

export async function crearControlador({ api, catalogo = {}, hoy = fechaHoy, enMision = () => false }) {
  const personajes = new Map();
  const bajas = [];
  const oyentes = new Set();
  let activoId = null;
  let avisoActual = null;
  let recompensa = null;
  let archivo = null;
  let pendiente = null;
  let resultadoPeticion;
  let emitiendoPropio = false;
  let soltado = false;
  const catalogoValido = Boolean(catalogo && typeof catalogo === 'object' && catalogo.personajes && catalogo.equipo);

  const notificar = () => { if (!soltado) for (const fn of [...oyentes]) fn(); };
  const avisar = (tipo, texto) => { avisoActual = { tipo, texto }; notificar(); };
  const guardarCache = (personaje) => {
    if (!personaje?.id) return;
    personajes.set(personaje.id, copia(personaje));
    if (activoId === null) activoId = personaje.id;
  };
  const listaPersonajes = () => [...personajes.values()].map((p) => ({
    id: p.id,
    nombre: p.nombre,
    heroe_base: p.heroe_base,
    clase: p.clase,
    estado: p.estado,
    creado: p.creado,
    pc: p.caracteristicas?.actuales?.pc,
    pc_max: p.caracteristicas?.actuales?.pc_max,
    pm: p.caracteristicas?.actuales?.pm,
    pm_max: p.caracteristicas?.actuales?.pm_max,
  })).sort((a, b) => (a.nombre || a.id || '').localeCompare(b.nombre || b.id || '', 'es'));

  // R14 (23/12/2026): los héroes guardados antes de «un objeto por hueco» se ponen al día una sola vez, al abrirlos, y se dice qué cambia.
  const puestosAlDia = [];
  const nombreDe = (ref) => buscarEntrada(catalogo, ref)?.nombre ?? 'un objeto';
  for (const id of await api.almacen.listar('personajes')) {
    const personaje = await api.almacen.cargar('personajes', id);
    if (personaje && validarPersonaje(personaje).length === 0) {
      const alDia = catalogoValido ? ponerHuecosAlDia(personaje, catalogo) : { personaje, cambia: false };
      guardarCache(alDia.personaje);
      if (alDia.cambia) puestosAlDia.push(alDia);
    }
    else {
      const nombreDanado = typeof personaje?.nombre === 'string' && personaje.nombre.trim() ? personaje.nombre.trim() : null;
      avisoActual = { tipo: 'info', texto: avisoPersonajeDanado(nombreDanado) };
    }
  }
  if (!catalogoValido) avisoActual = { tipo: 'info', texto: 'Sin catálogo: no se puede crear ni equipar.' };

  const avisosHuecos = puestosAlDia.filter((x) => x.guardados.length > 0 || x.puestos.length > 0).map((x) => [
    `${x.personaje.nombre}:`,
    x.guardados.length > 0 ? `a la mochila, ${x.guardados.map(nombreDe).join(', ')}` : null,
    x.puestos.length > 0 ? `se pone ${x.puestos.map(nombreDe).join(', ')}` : null,
  ].filter(Boolean).join(' '));
  if (avisosHuecos.length > 0 && !avisoActual) avisoActual = { tipo: 'info', texto: `Ahora solo se lleva puesto un objeto en cada hueco (y dos anillos). ${avisosHuecos.join('. ')}.` };

  const emitirCambio = (personaje) => {
    emitiendoPropio = true;
    try { api.bus.emitir('personaje_cambiado', copia(personaje)); }
    finally { emitiendoPropio = false; }
  };

  const manejarOperacion = (op) => {
    try {
      if (op?.tipo === 'importar') {
        const comprobacion = importar(op.archivo);
        if (comprobacion.personaje && personajes.has(comprobacion.personaje.id)) {
          pendiente = copia(op.archivo);
          resultadoPeticion = { aceptada: false, motivo: 'duplicado', eventos: [] };
          avisar('info', 'Ya existe un personaje con ese identificador. Confirma para sustituirlo.');
          return;
        }
      }
      const actual = personajes.get(activoId) ?? null;
      const res = aplicarOp(actual, op, catalogo, {
        fecha: hoy(), existentes: [...personajes.keys()], en_mision: enMision(),
      });
      const rechazo = res.eventos?.find((e) => e.tipo === 'accion_rechazada');
      if (rechazo) {
        resultadoPeticion = { aceptada: false, motivo: rechazo.motivo, eventos: copia(res.eventos) };
        avisar('error', textoMotivo(rechazo.motivo));
        return;
      }
      resultadoPeticion = { aceptada: true, eventos: copia(res.eventos ?? []) };
      avisoActual = null;
      if (op.tipo === 'exportar') {
        const evento = res.eventos.find((e) => e.tipo === 'personaje_exportado');
        let nombre = `${actual.id}.deshero.json`;
        if (api?.ficheros?.nombreFichero && api?.ficheros?.nombreLegible) {
          try {
            const nomLeg = api.ficheros.nombreLegible('personajes', actual);
            nombre = api.ficheros.nombreFichero(nomLeg, hoy());
          } catch (_) {}
        }
        archivo = evento ? { nombre, texto: JSON.stringify(evento.archivo, null, 2) } : null;
        notificar();
        return;
      }
      if (op.tipo === 'sugerir_recompensa') { notificar(); return; }
      if (op.tipo === 'borrar') {
        const eventoBorrado = res.eventos?.find((e) => e.tipo === 'personaje_borrado');
        if (eventoBorrado) {
          const idABorrar = actual.id;
          const personajeAnterior = copia(actual);
          personajes.delete(idABorrar);
          const siguiente = listaPersonajes()[0];
          activoId = siguiente ? siguiente.id : null;
          avisoActual = { tipo: 'info', texto: `Se ha borrado a «${personajeAnterior.nombre}».` };
          notificar();
          const restaurarPorFallo = () => {
            personajes.set(idABorrar, personajeAnterior);
            activoId = idABorrar;
            avisoActual = { tipo: 'error', texto: 'No se ha podido borrar el personaje.' };
            notificar();
          };
          try {
            Promise.resolve(api.almacen.borrar('personajes', idABorrar)).catch(restaurarPorFallo);
          } catch {
            restaurarPorFallo();
          }
          return;
        }
      }
      guardarCache(res.personaje);
      if (op.tipo === 'crear' || op.tipo === 'importar') activoId = res.personaje.id;
      notificar();
      emitirCambio(res.personaje);
    } catch {
      resultadoPeticion = { aceptada: false, motivo: 'valor_fuera_de_rango', eventos: [] };
      avisar('error', textoMotivo('valor_fuera_de_rango'));
    }
  };

  bajas.push(api.bus.escuchar('operacion_personaje', manejarOperacion));
  bajas.push(api.bus.escuchar('personaje_cambiado', (personaje) => {
    if (emitiendoPropio) return;
    if (validarPersonaje(personaje).length > 0) return;
    guardarCache(personaje); notificar();
  }));
  bajas.push(api.bus.escuchar('eventos_emitidos', (eventos) => {
    const lista = Array.isArray(eventos) ? eventos : eventos?.eventos;
    const encontrada = [...(lista ?? [])].reverse().find((e) => e?.tipo === 'recompensa_sugerida');
    if (encontrada) { recompensa = copia(encontrada); notificar(); }
  }));
  for (const { personaje } of puestosAlDia) emitirCambio(personaje); // se guardan ya puestos al día

  return {
    lista: listaPersonajes,
    reserva: (opciones) => listarReserva([...personajes.values()], catalogo, opciones),
    resumenBase: (ref) => resumenDeBase(ref, catalogo, { fecha: hoy() }),
    resumen: (id) => personajes.has(id) ? resumenDe(personajes.get(id), catalogo) : null,
    activo: () => copia(personajes.get(activoId) ?? null),
    idActivo: () => activoId,
    elegir(id) { if (!personajes.has(id)) return false; activoId = id; notificar(); return true; },
    catalogo: () => copia(catalogo), sinCatalogo: () => !catalogoValido,
    desglose: () => activoId ? calcularDesglose(personajes.get(activoId), catalogo) : {},
    motivoNoEquipable: (ref) => activoId ? calcularMotivoNoEquipable(personajes.get(activoId), ref, catalogo) : 'personaje_invalido',
    puedeLlevar: (ref) => activoId && personajes.get(activoId) ? claseAdmite(personajes.get(activoId), ref, catalogo) : true,
    opcionesEquipo: () => Object.entries(catalogo?.equipo ?? {}).map(([id, e]) => ({ id, nombre: e.nombre || SIN_NOMBRE_OBJETO, categoria: e.categoria, coste_oro: e.coste_oro, tienda: e.tienda })).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
    heroesDisponibles: () => {
      const g0 = [];
      const g1 = [];
      const g2 = [];
      const claves = ['nombre', 'titulo', 'clase_hq', 'origen', 'en_juego', 'miniatura', 'miniatura_estado', 'imagenes'];
      for (const [id, e] of Object.entries(catalogo?.personajes ?? {})) {
        if (!e || e.tipo !== 'personaje') continue;
        let grupo = 2;
        if (e.origen === 'descent') {
          grupo = 0;
        } else if (typeof e.en_juego === 'string' && e.en_juego.includes('DesHero')) {
          grupo = 1;
        } else if (Array.isArray(e.en_juego) && e.en_juego.some((x) => typeof x === 'string' && x.includes('DesHero'))) {
          grupo = 1;
        }
        const etiqueta_grupo = grupo === 0
          ? 'Héroes de DesHero (Descent)'
          : grupo === 1
            ? 'Otros héroes de DesHero y fans'
            : 'Otros héroes';
        const item = { id };
        for (const clave of claves) {
          if (e[clave] !== undefined) {
            item[clave] = copia(e[clave]);
          }
        }
        item.grupo = grupo;
        item.etiqueta_grupo = etiqueta_grupo;
        if (grupo === 0) g0.push(item);
        else if (grupo === 1) g1.push(item);
        else g2.push(item);
      }
      return [...g0, ...g1, ...g2];
    },
    entradaCatalogo(ref) {
      if (typeof ref !== 'string' || ref.length === 0) return null;
      if (!catalogo?.personajes || !Object.hasOwn(catalogo.personajes, ref)) return null;
      const entrada = catalogo.personajes[ref];
      if (!entrada || typeof entrada !== 'object') return null;
      return copia({ id: ref, ...entrada, id: ref });
    },
    pedir(op) {
      resultadoPeticion = undefined;
      try { api.bus.emitir('operacion_personaje', copia(op)); }
      catch { resultadoPeticion = { aceptada: false, motivo: 'valor_fuera_de_rango', eventos: [] }; avisar('error', textoMotivo('valor_fuera_de_rango')); }
      return copia(resultadoPeticion ?? { aceptada: false, motivo: 'valor_fuera_de_rango', eventos: [] });
    },
    aviso: () => copia(avisoActual), limpiarAviso() { avisoActual = null; notificar(); },
    recompensaSugerida: () => copia(recompensa), descartarRecompensa() { recompensa = null; notificar(); },
    archivoDescargable: () => copia(archivo),
    importarTexto(texto) { let doc; try { doc = JSON.parse(texto); } catch { avisar('error', 'Ese archivo no es un personaje de DesHero. Prueba con otro.'); return { aceptada: false }; } return this.pedir({ tipo: 'importar', archivo: doc }); },
    pendienteSustituir: () => copia(pendiente),
    confirmarSustituir() {
      if (!pendiente) return { aceptada: false, motivo: 'no_hay_nada_que_deshacer', eventos: [] };
      const doc = pendiente; pendiente = null;
      const res = aplicarOp(null, { tipo: 'importar', archivo: doc }, catalogo, { fecha: hoy(), existentes: [...personajes.keys()], en_mision: enMision() });
      const rechazo = res.eventos?.find((e) => e.tipo === 'accion_rechazada');
      if (rechazo) { avisar('error', textoMotivo(rechazo.motivo)); return { aceptada: false, motivo: rechazo.motivo, eventos: copia(res.eventos) }; }
      guardarCache(res.personaje); activoId = res.personaje.id; avisoActual = null; notificar(); emitirCambio(res.personaje);
      return { aceptada: true, eventos: copia(res.eventos) };
    },
    inversaDe,
    hoy: () => hoy(),
    ficheros: () => api?.ficheros ?? null,
    suscribir(fn) { oyentes.add(fn); return () => oyentes.delete(fn); },
    soltar() { soltado = true; for (const baja of bajas.splice(0)) if (typeof baja === 'function') baja(); oyentes.clear(); },
  };
}
