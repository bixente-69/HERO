import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ejecutarCasoPersonaje } from './ejecutar_caso_personaje.js';

export function cargarCatalogos() {
  const directorio = new URL('../../../05_catalogos/', import.meta.url);
  const catalogo = {};
  for (const archivo of readdirSync(directorio).filter((nombre) => /^catalogo_.+\.json$/.test(nombre)).sort()) {
    const nombre = archivo.slice('catalogo_'.length, -'.json'.length);
    const documento = JSON.parse(readFileSync(new URL(archivo, directorio), 'utf8'));
    catalogo[nombre] = Object.fromEntries((documento.entradas ?? []).map((entrada) => [entrada.id, entrada]));
  }
  return catalogo;
}

export function cargarCasos() {
  const directorio = new URL('../../02_REGLAS/casos_definitivos/', import.meta.url);
  return readdirSync(directorio).filter((nombre) => /^casos_.+\.json$/.test(nombre)).sort()
    .flatMap((archivo) => JSON.parse(readFileSync(new URL(archivo, directorio), 'utf8')).casos ?? [])
    .filter((caso) => caso.ambito === 'personaje');
}

export function ejecutarTodos() {
  const catalogo = cargarCatalogos();
  const contextos = JSON.parse(readFileSync(new URL('../datos/contexto_casos.json', import.meta.url), 'utf8'));
  const casos = cargarCasos();
  let verdes = 0;
  for (const caso of casos) {
    const salida = ejecutarCasoPersonaje(caso, catalogo, { contexto: contextos[caso.id] ?? {} });
    if (salida.ok) {
      verdes += 1;
      console.log(`ok ${caso.id}`);
    } else {
      console.log(`FALLA ${caso.id}: ${salida.diferencias.join(' | ')}`);
    }
  }
  console.log(`${verdes}/${casos.length} en verde`);
  return verdes === casos.length;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === fileURLToPath(new URL(`file:///${process.argv[1].replaceAll('\\', '/')}`))) {
  if (!ejecutarTodos()) process.exitCode = 1;
}
