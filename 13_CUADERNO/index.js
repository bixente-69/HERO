// Pieza «Cuaderno de juego»: enseña CUADERNO_DE_JUEGO.md (la fuente única de cómo se juega y qué reglas valen).
// El núcleo llama a iniciar(api) al arrancar y a montar(raiz, ctx) al abrir el área «cuaderno».
// Se abre desde el inicio: #cuaderno (todo), #cuaderno/deshero o #cuaderno/herodes (ya filtrado).
import { leerCuaderno } from './logica/leer_cuaderno.js';
import { montarCuaderno } from './pantalla/cuaderno_vista.js';

export const area = 'cuaderno';
export { leerCuaderno, seccionesVisibles, idDeTitulo, trozosEnLinea } from './logica/leer_cuaderno.js';
export { montarCuaderno } from './pantalla/cuaderno_vista.js';

const aqui = (ruta) => new URL(ruta, import.meta.url).href;

let leerTexto = async (url) => {
  const r = await fetch(url, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.text();
};
let promesa = null;

/** Lee (una vez) y prepara el cuaderno. */
export function cargarCuaderno() {
  promesa ??= leerTexto(aqui('./CUADERNO_DE_JUEGO.md')).then(leerCuaderno).catch((error) => { promesa = null; throw error; });
  return promesa;
}

export async function iniciar(_api, opciones = {}) {
  if (typeof opciones.leer === 'function') { leerTexto = opciones.leer; promesa = null; }
  return { area };
}

// Los estilos van en su propio fichero y se enlazan la primera vez (como el selector de ficheros del núcleo).
function asegurarEstilos(doc) {
  try {
    if (!doc?.head || typeof doc.createElement !== 'function') return;
    if (typeof doc.getElementById === 'function' && doc.getElementById('cuaderno-estilo')) return;
    const enlace = doc.createElement('link');
    enlace.setAttribute('rel', 'stylesheet');
    enlace.setAttribute('id', 'cuaderno-estilo');
    enlace.setAttribute('href', aqui('./pantalla/cuaderno.css'));
    doc.head.append(enlace);
  } catch { /* solo es el aspecto */ }
}

export function montar(raiz, ctx = {}) {
  const doc = raiz?.ownerDocument ?? globalThis.document;
  asegurarEstilos(doc);
  const sub = String(ctx.parametros?.()?.sub ?? '').toLowerCase();
  let vista = null;
  let desmontado = false;
  const espera = doc.createElement('p');
  espera.setAttribute('class', 'cuaderno-cargando');
  espera.textContent = 'Abriendo el cuaderno…';
  raiz.replaceChildren(espera);
  cargarCuaderno()
    .then((cuaderno) => { if (!desmontado) vista = montarCuaderno(raiz, { cuaderno, juego: sub, documento: doc }); })
    .catch(() => { if (!desmontado) vista = montarCuaderno(raiz, { cuaderno: null, documento: doc }); });
  return {
    desmontar() { desmontado = true; vista?.desmontar?.(); },
    vista: () => vista
  };
}
