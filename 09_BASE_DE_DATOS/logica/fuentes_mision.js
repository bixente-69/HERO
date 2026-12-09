const listaCampanas = (v) => Array.isArray(v) ? v : (Array.isArray(v?.campanas) ? v.campanas : []);
const unir = (base, ruta) => new URL(String(ruta ?? '').replace(/^\/+/, ''), base).href;
// Una misión sin título se nombra por su fichero, en palabras: sin «deshero-», sin la fecha y con «héroes» en vez de «h».
const nombrePorFichero = (fichero) => {
  const t = String(fichero).replace(/\.[^.]+$/u, '').replace(/^deshero-/u, '').replace(/-\d{4}-\d{2}-\d{2}(-\d+)?$/u, '')
    .replace(/-(\d+)h$/u, (_, n) => ` (${n} ${n === '1' ? 'héroe' : 'héroes'})`).replace(/[-_]+/gu, ' ').trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
};

export function crearFuentes({
  fetchFn = (...a) => globalThis.fetch(...a),
  propias = null,
  urlCampanas = new URL('../../04_DATOS/campanas/', import.meta.url).href,
  urlApp = '/api/app'
} = {}) {
  let campanas = new Map();
  let misiones = new Map();

  const leerJson = async (url) => {
    const r = await fetchFn(url);
    if (!r?.ok) throw new Error('No se pudo leer.');
    return r.json();
  };
  const fecha = (v) => {
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? '' : new Intl.DateTimeFormat('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(d);
  };

  async function listar() {
    const salida = [];
    const vistos = new Set();
    let leido = false;
    campanas = new Map();
    misiones = new Map();
    try {
      const datos = await leerJson(unir(urlCampanas, 'indice.json'));
      leido = true;
      for (const c of listaCampanas(datos)) {
        if (!c?.id || vistos.has(c.id)) continue;
        vistos.add(c.id); campanas.set(`campana:${c.id}`, { ...c, propia: false });
        salida.push({ clave: `campana:${c.id}`, tipo: 'campana', titulo: c.titulo || c.id, detalle: `${Number(c.misiones) || (Array.isArray(c.misiones) ? c.misiones.length : 0)} misiones` });
      }
    } catch (_) {}
    if (propias?.indice) {
      try {
        const datos = await propias.indice();
        leido = true;
        for (const c of listaCampanas(datos)) {
          if (!c?.id || vistos.has(c.id)) continue;
          vistos.add(c.id); campanas.set(`campana:${c.id}`, { ...c, propia: true });
          salida.push({ clave: `campana:${c.id}`, tipo: 'campana', titulo: c.titulo || c.id, detalle: `${Number(c.misiones) || (Array.isArray(c.misiones) ? c.misiones.length : 0)} misiones` });
        }
      } catch (_) {}
    }
    try {
      const datos = await leerJson(`${urlApp.replace(/\/$/u, '')}/misiones`);
      leido = true;
      const ficheros = Array.isArray(datos?.ficheros) ? [...datos.ficheros] : [];
      ficheros.sort((a, b) => new Date(b?.modificado || 0) - new Date(a?.modificado || 0));
      for (const f of ficheros) {
        if (!f?.fichero) continue;
        let paquete = null;
        try { paquete = await leerJson(`${urlApp.replace(/\/$/u, '')}/misiones/${encodeURIComponent(f.fichero)}`); } catch (_) {}
        const clave = `mision:${f.fichero}`;
        misiones.set(clave, paquete);
        salida.push({ clave, tipo: 'mision', titulo: paquete?.titulo || paquete?.quest?.title || nombrePorFichero(f.fichero), detalle: fecha(f.modificado) });
      }
    } catch (_) {}
    if (!leido) throw new Error('No se pudieron leer las misiones.');
    return salida;
  }

  async function paquetes(clave) {
    if (String(clave).startsWith('mision:')) {
      let paquete = misiones.get(clave);
      if (!paquete) paquete = await leerJson(`${urlApp.replace(/\/$/u, '')}/misiones/${encodeURIComponent(String(clave).slice(8))}`);
      if (!paquete) throw new Error('No se pudo leer la mision.');
      return [paquete];
    }
    if (!String(clave).startsWith('campana:')) throw new Error('Fuente desconocida.');
    let info = campanas.get(clave);
    if (!info) {
      await listar(); info = campanas.get(clave);
    }
    if (!info) throw new Error('No se pudo leer la campana.');
    const ruta = String(info.ruta || '').replace(/^\/+|\/+$/gu, '');
    const leerCampana = async (fichero) => ruta.startsWith('propias/') && propias?.leer
      ? propias.leer(`${ruta}/${fichero}`)
      : leerJson(unir(urlCampanas, `${ruta}/${fichero}`));
    let manifiesto = info;
    try { manifiesto = await leerCampana('campana.json'); } catch (_) {}
    const referencias = Array.isArray(manifiesto?.misiones) ? manifiesto.misiones : [];
    const salida = [];
    for (const m of referencias) {
      const fichero = typeof m === 'string' ? m : m?.paquete;
      if (!fichero) continue;
      try { salida.push(await leerCampana(fichero)); } catch (_) {}
    }
    if (!salida.length) throw new Error('No se pudo leer ninguna mision.');
    return salida;
  }

  return { listar, paquetes };
}
