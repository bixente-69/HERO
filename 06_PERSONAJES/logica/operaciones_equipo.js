import { buscarEntrada, objetoLlevable } from '../calculo/catalogo.js';
import { ordenarPuestos, quitarDeHueco } from '../../05_NUCLEO/src/huecos.js';
import { dadosParaOrdenar } from '../calculo/ataque_ficha.js';
import { claseAdmite, motivoNoEquipable, ponerObjeto } from '../calculo/equipo.js';
import { anadirEquipo, sinUndefined } from './comun.js';
import { clonar } from './util.js';
import { esVendible, precioDeVenta, seAprende } from './precios.js';

const fijarEquipo = (personaje, op, catalogo, opts = {}) => {
  if (opts.en_mision === true) return { rechazo: 'fuera_de_fase' };
  if (op.equipo.some(({ ref }) => !objetoLlevable(catalogo, ref))) return { rechazo: 'objeto_desconocido' };
  if (op.equipo.some(({ cantidad }) => cantidad !== undefined && (!Number.isInteger(cantidad) || cantidad < 1))) return { rechazo: 'valor_fuera_de_rango' };

  const anteriores = new Map();
  for (const pieza of personaje.equipo ?? []) {
    if (!anteriores.has(pieza.ref)) anteriores.set(pieza.ref, []);
    anteriores.get(pieza.ref).push(pieza);
  }
  const copia = clonar(personaje);
  copia.equipo = op.equipo.map((dada) => {
    const anterior = anteriores.get(dada.ref)?.shift();
    return sinUndefined({
      ref: dada.ref,
      equipado: dada.equipado ?? anterior?.equipado,
      hueco: (dada.equipado ?? anterior?.equipado) === true ? (dada.hueco ?? anterior?.hueco) : undefined,
      cantidad: (dada.cantidad ?? 1) > 1 ? (dada.cantidad ?? 1) : undefined,
      origen: anterior?.origen ?? 'tesoro',
      nota: anterior?.nota,
    });
  });
  copia.equipo = ordenarPuestos(copia.equipo, (ref) => buscarEntrada(catalogo, ref), dadosParaOrdenar(copia)).equipo;
  return { personaje: copia, historial: sinUndefined({ nota: op.nota }), eventos: [], equipo: true };
};

const anotarTesoro = (personaje, op, catalogo) => {
  const tieneOro = op.oro !== undefined;
  const tieneObjeto = op.objeto !== undefined;
  if (!tieneOro && !tieneObjeto) return { rechazo: 'valor_fuera_de_rango' };
  if (tieneObjeto && !buscarEntrada(catalogo, op.objeto)) return { rechazo: 'no_encontrado' };

  const antes = personaje.oro ?? 0;
  let copia = clonar(personaje);
  const eventos = [];
  if (tieneOro) {
    copia.oro = antes + op.oro;
    eventos.push({ tipo: 'oro_cambiado', antes, despues: copia.oro, delta: op.oro, motivo: op.comentario ?? 'tesoro' });
  }
  if (tieneObjeto) copia = anadirEquipo(copia, op.objeto, 1, 'tesoro', catalogo);
  return {
    personaje: copia,
    historial: sinUndefined({ delta: tieneOro ? op.oro : undefined, motivo: op.comentario, nota: tieneObjeto ? op.objeto : undefined }),
    eventos,
    equipo: tieneObjeto,
  };
};

const equipar = (personaje, op, catalogo) => {
  const piezas = (personaje.equipo ?? []).filter((objeto) => objeto.ref === op.objeto);
  if (piezas.length === 0) return { rechazo: 'objeto_no_poseido' };
  const despues = op.equipado !== false;
  if (despues) {
    const motivo = motivoNoEquipable(personaje, op.objeto, catalogo);
    if (motivo !== null) return { rechazo: motivo };
  }
  const antes = piezas.some((pieza) => pieza.equipado === true);
  if (!despues) {
    const copia = { ...clonar(personaje), equipo: quitarDeHueco(personaje.equipo, op.objeto) };
    return { personaje: copia, historial: { campo: op.objeto, antes, despues }, eventos: [], equipo: true };
  }
  const { personaje: copia, desplazados } = ponerObjeto(clonar(personaje), op.objeto, catalogo, op.hueco);
  // Para «Deshacer»: lo que se ha guardado y, si es un anillo, en qué sitio estaba.
  const sitio = copia.equipo.find((pieza) => pieza.ref === op.objeto && pieza.equipado === true)?.hueco;
  const nota = desplazados.length > 0 ? `a la mochila: ${desplazados.join(', ')}${sitio ? ` (${sitio})` : ''}` : undefined;
  return { personaje: copia, historial: sinUndefined({ campo: op.objeto, antes, despues, nota }), eventos: [], equipo: true, desplazados };
};

const comprar = (personaje, op, catalogo, opts) => {
  if (opts.en_mision === true) return { rechazo: 'fuera_de_fase' };
  const lineas = [];
  let coste = 0;
  for (const articulo of op.articulos) {
    const entrada = buscarEntrada(catalogo, articulo.ref);
    if (!esVendible(entrada)) return { rechazo: 'articulo_no_disponible' };
    const cantidad = articulo.cantidad ?? 1;
    const aprende = seAprende(entrada);
    if (aprende && !claseAdmite(personaje, articulo.ref, catalogo)) return { rechazo: 'no_puede_aprender' };
    if (aprende && (cantidad > 1 || lineas.some((l) => l.ref === articulo.ref) || (personaje.hechizos ?? []).some((h) => h.ref === articulo.ref))) return { rechazo: 'ya_aprendido' };
    lineas.push({ ref: articulo.ref, cantidad, aprende });
    coste += entrada.coste_oro * cantidad;
  }
  const antes = personaje.oro ?? 0;
  if (coste > antes) return { rechazo: 'oro_insuficiente' };

  let copia = clonar(personaje);
  copia.oro = antes - coste;
  const articulos = [];
  for (const linea of lineas) {
    if (linea.aprende) copia.hechizos = [...(copia.hechizos ?? []), { ref: linea.ref, usado: false }];
    else copia = anadirEquipo(copia, linea.ref, linea.cantidad, 'compra', catalogo);
    for (let i = 0; i < linea.cantidad; i += 1) articulos.push(linea.ref);
  }
  return {
    personaje: copia,
    historial: { delta: -coste, motivo: 'compra', nota: articulos.join(',') },
    eventos: [
      { tipo: 'compra_realizada', articulos, coste },
      { tipo: 'oro_cambiado', antes, despues: copia.oro, delta: -coste, motivo: 'compra' },
    ],
    equipo: true,
  };
};

const vender = (personaje, op, catalogo, opts = {}) => {
  if (opts.en_mision === true) return { rechazo: 'fuera_de_fase' };
  if (op.articulos.length === 0 || op.articulos.some(({ cantidad }) => cantidad !== undefined && (!Number.isInteger(cantidad) || cantidad < 1))) {
    return { rechazo: 'valor_fuera_de_rango' };
  }

  const pedidos = new Map();
  for (const articulo of op.articulos) pedidos.set(articulo.ref, (pedidos.get(articulo.ref) ?? 0) + (articulo.cantidad ?? 1));

  let ingreso = 0;
  for (const [ref, cantidad] of pedidos) {
    const poseidas = (personaje.equipo ?? []).filter((pieza) => pieza.ref === ref).reduce((total, pieza) => total + (pieza.cantidad ?? 1), 0);
    if (poseidas < cantidad) return { rechazo: 'objeto_no_poseido' };
    const entrada = buscarEntrada(catalogo, ref);
    if (!esVendible(entrada)) return { rechazo: 'articulo_no_vendible' };
    ingreso += precioDeVenta(entrada) * cantidad;
  }

  const copia = clonar(personaje);
  const articulos = [];
  for (const [ref, cantidadPedida] of pedidos) {
    let restante = cantidadPedida;
    const indices = copia.equipo
      .map((pieza, indice) => ({ pieza, indice }))
      .filter(({ pieza }) => pieza.ref === ref)
      .sort((a, b) => Number(a.pieza.equipado === true) - Number(b.pieza.equipado === true));
    for (const { pieza } of indices) {
      if (restante === 0) break;
      const disponibles = pieza.cantidad ?? 1;
      const quitar = Math.min(disponibles, restante);
      const quedan = disponibles - quitar;
      if (quedan > 1) pieza.cantidad = quedan;
      else if (quedan === 1) delete pieza.cantidad;
      else pieza.__vendida = true;
      restante -= quitar;
    }
    for (let i = 0; i < cantidadPedida; i += 1) articulos.push(ref);
  }
  copia.equipo = copia.equipo.filter((pieza) => pieza.__vendida !== true);
  copia.oro = (personaje.oro ?? 0) + ingreso;
  const antes = personaje.oro ?? 0;
  return {
    personaje: copia,
    historial: { delta: ingreso, motivo: 'venta', nota: articulos.join(',') },
    eventos: [
      { tipo: 'venta_realizada', articulos, ingreso },
      { tipo: 'oro_cambiado', antes, despues: copia.oro, delta: ingreso, motivo: 'venta' },
    ],
    equipo: true,
  };
};

const aplicarRecompensa = (personaje, op, catalogo) => {
  const objetos = op.objetos ?? [];
  const hechizosOriginales = op.hechizos ?? [];
  const tieneOro = op.oro !== undefined;
  if (!tieneOro && objetos.length === 0 && hechizosOriginales.length === 0) return { rechazo: 'valor_fuera_de_rango' };

  const entradasObjetos = objetos.map((ref) => buscarEntrada(catalogo, ref));
  if (entradasObjetos.some((entrada) => entrada === null)) return { rechazo: 'no_encontrado' };
  const hechizos = [...new Set(hechizosOriginales)];
  const entradasHechizos = hechizos.map((ref) => buscarEntrada(catalogo, ref));
  if (entradasHechizos.some((entrada) => entrada === null)) return { rechazo: 'no_encontrado' };
  const poseidos = new Set((personaje.hechizos ?? []).map((hechizo) => hechizo.ref));
  if (hechizos.some((ref) => poseidos.has(ref))) return { rechazo: 'duplicado' };

  const antes = personaje.oro ?? 0;
  let copia = clonar(personaje);
  if (tieneOro) copia.oro = antes + op.oro;
  for (const ref of objetos) copia = anadirEquipo(copia, ref, 1, 'recompensa', catalogo);
  copia.hechizos ??= [];
  hechizos.forEach((ref, i) => {
    const entrada = entradasHechizos[i];
    copia.hechizos.push(sinUndefined({ ref, usado: false, grupo: entrada.grupo }));
  });

  const recompensa = sinUndefined({
    tipo: 'recompensa_aplicada',
    oro: tieneOro ? op.oro : undefined,
    objetos: op.objetos !== undefined ? objetos : undefined,
    hechizos: op.hechizos !== undefined ? hechizos : undefined,
  });
  const eventos = [recompensa];
  if (tieneOro) eventos.push({ tipo: 'oro_cambiado', antes, despues: copia.oro, delta: op.oro, motivo: 'recompensa' });
  return {
    personaje: copia,
    historial: sinUndefined({
      delta: tieneOro ? op.oro : undefined,
      nota: [...objetos, ...hechizos].length > 0 ? [...objetos, ...hechizos].join(',') : undefined,
    }),
    eventos,
    equipo: objetos.length > 0,
  };
};

export const manejadoresEquipo = { anotar_tesoro: anotarTesoro, equipar, comprar, vender, aplicar_recompensa: aplicarRecompensa, fijar_equipo: fijarEquipo };
