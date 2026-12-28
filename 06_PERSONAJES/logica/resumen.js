import { crearPersonaje } from './personaje.js';
import { esDeReserva, origenDe } from './origen.js';
import { validarPersonaje } from './validacion.js';
import { objetoLlevable } from '../calculo/catalogo.js';
import { desglose } from '../calculo/desglose.js';
import { ataqueGuardadoAlDia, textoAtaquePersonaje } from '../calculo/ataque_ficha.js';

// 16/12/2026: para la carta, de dónde sale cada cifra (carta + equipo equipado).
function desgloseCarta(personaje, catalogo) {
  let completo = null;
  try { completo = desglose(personaje, catalogo); } catch (_) { return null; }
  const pasar = (clave) => {
    const d = completo?.[clave];
    if (!d || !Array.isArray(d.partes)) return null;
    const [carta, ...resto] = d.partes;
    return { base: carta?.valor ?? 0, total: d.total, partes: resto.filter((p) => p.valor !== 0) };
  };
  return { ataque: pasar('ataque_dados'), defensa: pasar('defensa_dados'), movimiento: pasar('movimiento_dados') };
}

const enteroONull = (valor) => Number.isInteger(valor) ? valor : null;
const textoNoVacio = (valor) => typeof valor === 'string' && valor.length > 0 ? valor : null;
const miniaturaDe = (entrada) => entrada?.miniatura_estado === 'pendiente' ? null : textoNoVacio(entrada?.miniatura);

export function resumenDe(personaje, catalogo) {
  if (personaje == null) throw new TypeError('personaje obligatorio');
  const heroe = catalogo?.personajes?.[personaje.heroe_base];
  const actuales = personaje.caracteristicas?.actuales ?? {};
  const pieza = (elemento) => {
    const entrada = objetoLlevable(catalogo, elemento.ref);
    return {
      ref: elemento.ref,
      nombre: entrada?.nombre ?? elemento.ref,
      equipado: typeof elemento.equipado === 'boolean' ? elemento.equipado : false,
      cantidad: Number.isInteger(elemento.cantidad) && elemento.cantidad >= 1 ? elemento.cantidad : 1,
      categoria: entrada?.categoria ?? null,
      miniatura: miniaturaDe(entrada),
      miniatura_estado: entrada?.miniatura_estado ?? null,
    };
  };
  const piezas = (Array.isArray(personaje.equipo) ? personaje.equipo : []).map(pieza);
  const ataqueTexto = textoAtaquePersonaje(personaje, catalogo);
  return {
    id: personaje.id,
    nombre: personaje.nombre,
    heroe_base: personaje.heroe_base,
    titulo: heroe?.titulo ?? null,
    clase: personaje.clase ?? heroe?.clase_hq ?? heroe?.nombre ?? null,
    estado: personaje.estado,
    origen: origenDe(personaje),
    cifras: {
      pc: enteroONull(actuales.pc), pc_max: enteroONull(actuales.pc_max),
      pm: enteroONull(actuales.pm), pm_max: enteroONull(actuales.pm_max),
      ataque_dados: enteroONull(ataqueGuardadoAlDia(personaje, catalogo)), defensa_dados: enteroONull(actuales.defensa_dados),
      movimiento_dados: enteroONull(actuales.movimiento_dados),
      ...(ataqueTexto ? { ataque_texto: ataqueTexto } : {}),
      oro: Number.isInteger(personaje.oro) && personaje.oro >= 0 ? personaje.oro : 0,
    },
    piezas: [...piezas.filter((p) => p.equipado), ...piezas.filter((p) => !p.equipado)],
    hechizos: (Array.isArray(personaje.hechizos) ? personaje.hechizos : []).map((elemento) => {
      const entrada = catalogo?.hechizos?.[elemento.ref] ?? catalogo?.equipo?.[elemento.ref]; // los aprendidos en la tienda están en `equipo`
      return {
        ref: elemento.ref,
        nombre: entrada?.nombre ?? elemento.ref,
        grupo: elemento.grupo ?? entrada?.grupo ?? null,
        usado: typeof elemento.usado === 'boolean' ? elemento.usado : false,
        miniatura: miniaturaDe(entrada),
        miniatura_estado: entrada?.miniatura_estado ?? null,
      };
    }),
    misiones: Array.isArray(personaje.misiones_hechas) ? personaje.misiones_hechas.length : 0,
    desglose: desgloseCarta(personaje, catalogo),
    imagenes: {
      miniatura: miniaturaDe(heroe),
      miniatura_estado: heroe?.miniatura_estado ?? null,
      arte: textoNoVacio(heroe?.imagenes?.arte),
      carta_anverso: textoNoVacio(heroe?.imagenes?.carta_anverso),
      carta_reverso: textoNoVacio(heroe?.imagenes?.carta_reverso),
    },
  };
}

export function resumenDeBase(heroe_base, catalogo, { fecha } = {}) {
  if (typeof fecha !== 'string') throw new TypeError('fecha obligatoria');
  return resumenDe(crearPersonaje({ heroe_base, catalogo, fecha, id: 'borrador' }), catalogo);
}

export function listarReserva(personajes, catalogo, { estados = ['activo'] } = {}) {
  if (!Array.isArray(personajes)) return [];
  return personajes
    .filter((personaje) => validarPersonaje(personaje).length === 0 && esDeReserva(personaje) && estados.includes(personaje.estado))
    .map((personaje) => ({ personaje, resumen: resumenDe(personaje, catalogo) }))
    .sort((a, b) => {
      const fechaA = a.personaje.modificado ?? a.personaje.creado;
      const fechaB = b.personaje.modificado ?? b.personaje.creado;
      return fechaB.localeCompare(fechaA) || a.personaje.nombre.localeCompare(b.personaje.nombre, 'es') || a.personaje.id.localeCompare(b.personaje.id);
    })
    .map(({ resumen }) => resumen);
}
