// Qué datos enseña la ficha de «Base de datos» y con qué palabras (norma del proyecto: lenguaje de jugador).
// Lo que no está en la lista de su catálogo NO se enseña: códigos, fuentes, medidas y notas internas se quedan en los datos.
import { nombreDeExpansion } from '../logica/etiquetas.js';

// El orden es el de lectura: primero lo que hace la pieza, luego cómo se usa y al final de dónde viene.
export const CAMPOS_POR_CATALOGO = {
  enemigos: ['stats', 'rol', 'habilidad_texto', 'descripcion', 'ataques_por_turno', 'hechizos_ids', 'inmunidades', 'variante_de', 'expansion', 'alias'],
  personajes: ['tipo', 'rol', 'subtipo', 'stats', 'habilidad', 'habilidades', 'descripcion', 'trasfondo', 'equipo_inicial_ids', 'hechizos_ids', 'coste_oro_por_mision', 'expansion', 'alias'],
  hechizos: ['efecto', 'grupo', 'tipo', 'lanzadores', 'alcance', 'objetivo', 'usos', 'usos_por', 'requiere_linea_de_vision', 'duracion', 'expansion', 'alias'],
  equipo: ['texto_carta', 'categoria', 'coste_oro', 'tienda', 'ambito_venta', 'campanas', 'ataque_dados', 'defensa_dados', 'dos_manos', 'ataca_en_diagonal', 'arrojadiza', 'clases_excluidas', 'clases_exclusivas',
    'combinable_con', 'incompatible_con', 'equipo_inicial_de', 'cantidad_en_caja', 'expansion', 'alias'],
  trampas: ['reglas', 'activacion', 'oculta', 'desactivable', 'saltable', 'queda_en_tablero', 'ficha_fisica', 'termina_cuando', 'expansion', 'alias'],
  mobiliario_tesoros_elementos: ['categoria', 'subtipo', 'tamano', 'cantidad', 'texto_carta', 'descripcion', 'uso', 'bloquea_paso', 'bloquea_proyectiles', 'contiene', 'valor_oro', 'expansion', 'alias'],
  losetas: ['tipo', 'suelo', 'expansion', 'alias'],
  historias: ['tipo', 'resumen', 'objetivo', 'jefe', 'monstruo_errante', 'recompensa', 'dificultad', 'tono', 'expansion'],
};
const GENERICO = ['descripcion', 'texto_carta', 'reglas', 'efecto', 'expansion'];

// Nombres de los datos cuando el catálogo no trae el suyo (`_meta.ayuda_jugador`).
const NOMBRES = {
  stats: 'Cifras', rol: 'Papel', habilidad_texto: 'Habilidad', habilidad: 'Habilidad', habilidades: 'Habilidades', descripcion: 'Descripción', ataques_por_turno: 'Ataques por turno',
  hechizos_ids: 'Hechizos que lanza', inmunidades: 'No le afecta', variante_de: 'Es una variante de', expansion: 'Caja o expansión', alias: 'También se llama', tipo: 'Tipo', subtipo: 'Clase',
  trasfondo: 'Historia', equipo_inicial_ids: 'Equipo con el que empieza', coste_oro_por_mision: 'Precio por misión', efecto: 'Qué hace', grupo: 'Familia', lanzadores: 'Quién lo lanza',
  alcance: 'Alcance', objetivo: 'Objetivo', usos: 'Usos', usos_por: 'Se recupera', requiere_linea_de_vision: 'Hay que ver al objetivo', duracion: 'Cuánto dura', texto_carta: 'Texto de la carta',
  categoria: 'Clase', coste_oro: 'Precio', tienda: 'Se compra en', ambito_venta: 'Dónde se vende', campanas: 'Solo en las campañas', ataque_dados: 'Dados de ataque', defensa_dados: 'Dados de defensa', dos_manos: 'Necesita las dos manos',
  ataca_en_diagonal: 'Ataca en diagonal', arrojadiza: 'Se puede arrojar', clases_excluidas: 'No lo pueden usar', clases_exclusivas: 'Solo lo pueden usar', combinable_con: 'Se puede llevar con',
  incompatible_con: 'No se puede llevar con', equipo_inicial_de: 'Quién empieza con él', cantidad_en_caja: 'Copias en la caja', reglas: 'Reglas', activacion: 'Cómo se activa',
  oculta: 'Está escondida', desactivable: 'Se puede desactivar', saltable: 'Se puede saltar', queda_en_tablero: 'Después de activarse', ficha_fisica: 'Tiene pieza de cartón',
  termina_cuando: 'Termina cuando', tamano: 'Tamaño en el tablero', cantidad: 'Cuántos hay', uso: 'Cómo se usa', bloquea_paso: 'No deja pasar', bloquea_proyectiles: 'Para los disparos',
  contiene: 'Contiene', valor_oro: 'Vale', suelo: 'Suelo', resumen: 'De qué va', jefe: 'Jefe', monstruo_errante: 'Monstruo errante', recompensa: 'Recompensa', dificultad: 'Dificultad', tono: 'Ambiente',
  nombre: 'Nombre', texto: 'Texto', movimiento: 'Movimiento', ataque: 'Ataque', defensa: 'Defensa', cuerpo: 'Cuerpo', mente: 'Mente', pc: 'Cuerpo', pm: 'Mente', oro: 'Oro',
};

// Palabras que en los datos van como código.
const PALABRAS = {
  heroquest: 'HeroQuest', descent: 'Descent', mezo: 'Mezo', deshero: 'DesHero', herodes: 'Herodes', armeria: 'Armería', alquimista: 'Alquimista', campana: 'Campaña', mision: 'Misión',
  sin_valorar: 'Sin valorar', dificil: 'Difícil', facil: 'Fácil', muy_dificil: 'Muy difícil', cuerpo_a_cuerpo: 'Cuerpo a cuerpo', distancia: 'A distancia', pnj: 'Personaje de la historia',
  pocion: 'Poción', localizacion: 'Lugar', gargola: 'Gárgola', barbaro: 'Bárbaro', picaro: 'Pícaro', clerigo: 'Clérigo', paladin: 'Paladín', druida: 'Druida', explorador: 'Explorador',
};
// Las cifras se escriben en una línea; «pc» y «pm» son otra forma de llamar a Cuerpo y Mente.
const CIFRAS = [['movimiento', 'Movimiento'], ['ataque', 'Ataque'], ['defensa', 'Defensa'], ['cuerpo', 'Cuerpo'], ['pc', 'Cuerpo'], ['mente', 'Mente'], ['pm', 'Mente']];
// Datos que nombran a otra pieza: se enseña su nombre.
const REFERENCIAS = {
  hechizos_ids: ['hechizos'], equipo_inicial_ids: ['equipo'], combinable_con: ['equipo'], incompatible_con: ['equipo'], equipo_inicial_de: ['personajes'], lanzadores: ['personajes'],
  clases_excluidas: ['personajes'], clases_exclusivas: ['personajes'], contiene: ['mobiliario_tesoros_elementos', 'equipo'],
};
const DINERO = new Set(['coste_oro', 'coste_oro_por_mision', 'valor_oro']);
const INTERNOS = new Set(['id', 'fuente', 'fuente_pdf', 'pagina_pdf', 'fiabilidad', 'cita', 'verificado', 'sistema', 'variante', 'estado', 'nota_transcripcion', 'miniatura', 'carta']);
const SUELTO = /^[a-z0-9áéíóúñ]+(?:_[a-z0-9áéíóúñ]+)*$/u;
const COLADO = /[a-z0-9áéíóúñ]+(?:_[a-z0-9áéíóúñ]+)+/gu;

const vacio = (v) => v === null || v === undefined || v === '' || (Array.isArray(v) && v.length === 0)
  || (typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === 0);
const mayuscula = (t) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : '');
const enPalabras = (codigo) => mayuscula(String(codigo).replace(/_/gu, ' ').trim());
const propia = (objeto, clave) => Boolean(objeto) && Object.prototype.hasOwnProperty.call(objeto, clave);

function palabra(texto, opciones) {
  if (propia(opciones, texto) && typeof opciones[texto] === 'string' && opciones[texto]) return opciones[texto];
  if (propia(PALABRAS, texto)) return PALABRAS[texto];
  const t = texto.trim();
  if (SUELTO.test(t)) return enPalabras(t);
  return t.replace(COLADO, (c) => c.replace(/_/gu, ' ')); // un código metido dentro de una frase
}

function formatear(valor, { opciones = null, referencias = null, nombreDe = () => null } = {}) {
  if (typeof valor === 'boolean') return valor ? 'sí' : 'no';
  if (typeof valor === 'number') return String(valor);
  if (typeof valor === 'string') {
    for (const catalogo of referencias ?? []) {
      const nombre = nombreDe(catalogo, valor);
      if (nombre) return nombre;
    }
    return palabra(valor, opciones);
  }
  if (Array.isArray(valor)) {
    const partes = valor.filter((x) => !vacio(x)).map((x) => formatear(x, { opciones, referencias, nombreDe })).filter(Boolean);
    return partes.join(valor.some((x) => x && typeof x === 'object') ? ' · ' : ', ');
  }
  if (valor && typeof valor === 'object') {
    const texto = valor.texto ?? valor.efecto ?? valor.descripcion;
    if (typeof valor.nombre === 'string' && typeof texto === 'string') return `${valor.nombre}: ${palabra(texto)}`;
    return Object.entries(valor).filter(([k, x]) => !k.startsWith('_') && !INTERNOS.has(k) && !vacio(x))
      .map(([k, x]) => `${NOMBRES[k] ?? enPalabras(k)}: ${formatear(x, { nombreDe })}`).join(' · ');
  }
  return '';
}

function cifrasEnUnaLinea(entrada) {
  let cifras = entrada.stats;
  if (Array.isArray(cifras)) {
    const vigente = entrada.stats_vigentes;
    cifras = cifras.find((s) => s && vigente !== undefined && (s.id === vigente || s.fuente === vigente || s.variante === vigente)) ?? cifras[0];
  }
  const puestas = new Set();
  const partes = [];
  for (const [clave, nombre] of CIFRAS) {
    if (vacio(cifras?.[clave]) || puestas.has(nombre)) continue;
    puestas.add(nombre);
    partes.push(`${nombre} ${formatear(cifras[clave])}`);
  }
  return partes.join(' · ');
}

/** Las filas de datos de la ficha: [{ clave, etiqueta, valor, ayuda }]. `nombreDe(catalogo, id)` da el nombre de otra pieza o null. */
export function filasDeFicha(entrada, { catalogo, ayudaJugador = {}, nombreDe = () => null } = {}) {
  const e = entrada && typeof entrada === 'object' ? entrada : {};
  const ayudas = ayudaJugador && typeof ayudaJugador === 'object' ? ayudaJugador : {};
  const filas = [];
  for (const clave of CAMPOS_POR_CATALOGO[catalogo] ?? GENERICO) {
    let valor = '';
    if (clave === 'tamano') {
      if (e.colocable_en_mapa && Number.isInteger(e.w) && Number.isInteger(e.h)) valor = `${e.w} × ${e.h} casillas`;
    } else if (vacio(e[clave])) continue;
    else if (clave === 'stats') valor = cifrasEnUnaLinea(e);
    else if (clave === 'expansion') valor = nombreDeExpansion(e.expansion, ayudas.expansion?.opciones);
    else if (DINERO.has(clave) && typeof e[clave] === 'number') valor = `${e[clave]} monedas de oro`;
    else valor = formatear(e[clave], { opciones: ayudas[clave]?.opciones, referencias: clave === 'variante_de' ? [catalogo] : REFERENCIAS[clave], nombreDe });
    if (!valor) continue;
    filas.push({ clave, etiqueta: ayudas[clave]?.etiqueta || NOMBRES[clave] || enPalabras(clave), valor, ayuda: ayudas[clave]?.ayuda || '' });
  }
  return filas;
}
