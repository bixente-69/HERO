const esperar = (doc, ms, fn) => (doc?.defaultView?.setTimeout ?? globalThis.setTimeout)(fn, ms);

/** Aplica la celebración de una transacción y deja siempre el DOM en su valor final. */
export function animarVenta(doc, nodos = {}, datos = {}) {
  const seccion = nodos.seccion;
  const tipo = datos.ingresos > 0 && datos.gastos > 0 ? 'mixta' : datos.ingresos > 0 ? 'venta' : 'compra';
  seccion?.setAttribute?.('data-animacion', tipo);
  for (const boton of nodos.botones ?? []) { boton.disabled = true; boton.setAttribute?.('disabled', 'disabled'); }
  const oro = nodos.oro;
  const final = Number(datos.oroDespues ?? 0);
  const inicial = Number(datos.oroAntes ?? final);
  const reducir = doc?.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  if (datos.articulo) {
    const objeto = doc.createElement(datos.articulo.url ? 'img' : 'span'); objeto.setAttribute('data-efecto', 'objeto-vuela'); objeto.className = 'tiendas-objeto-vuela';
    if (datos.articulo.url) { objeto.setAttribute('src', datos.articulo.url); objeto.setAttribute('alt', datos.articulo.nombre || 'Objeto comprado'); objeto.addEventListener('error', () => { objeto.removeAttribute?.('src'); objeto.textContent = datos.articulo.nombre || 'Objeto'; }); } else objeto.textContent = datos.articulo.nombre || 'Objeto';
    const base = seccion?.getBoundingClientRect?.() ?? { left: 0, top: 0 }; const desde = nodos.origenObjeto?.getBoundingClientRect?.() ?? { left: 0, top: 0 }; const hasta = nodos.destinoObjeto?.getBoundingClientRect?.() ?? { left: 0, top: 0 };
    objeto.setAttribute('style', `--x:${desde.left - base.left}px;--y:${desde.top - base.top}px;--dx:${hasta.left - desde.left}px;--dy:${hasta.top - desde.top}px`); if (reducir) objeto.setAttribute('data-reducido', 'si'); seccion?.append?.(objeto); esperar(doc, reducir ? 40 : 800, () => objeto?.remove?.());
  }
  const raf = doc?.defaultView?.requestAnimationFrame;
  const poner = (valor, termina = false) => {
    if (!oro) return;
    oro.textContent = String(Math.round(valor));
    if (termina) oro.setAttribute?.('data-valor', String(final));
  };
  if (reducir || typeof raf !== 'function') {
    poner(final, true); seccion?.removeAttribute?.('data-animacion');
    // El DOM minimo de pruebas no ofrece requestAnimationFrame: se deja un instante
    // observable, sin retrasar la actualizacion final de la cesta.
    return datos.articulo && !reducir ? new Promise((resolve) => esperar(doc, 8, resolve)) : Promise.resolve();
  }
  const vuelo = doc.createElement('div'); vuelo.className = 'tiendas-monedas-vuelo'; seccion?.append?.(vuelo);
  const cajaSeccion = seccion?.getBoundingClientRect?.() ?? { left: 0, top: 0 };
  const cajaOrigen = nodos.origen?.getBoundingClientRect?.() ?? { left: 24, top: 80, width: 44, height: 44 };
  const cajaDestino = oro?.getBoundingClientRect?.() ?? { left: 180, top: 20, width: 30, height: 30 };
  const x = cajaOrigen.left - cajaSeccion.left + (cajaOrigen.width ?? 0) / 2;
  const y = cajaOrigen.top - cajaSeccion.top + (cajaOrigen.height ?? 0) / 2;
  const dx = cajaDestino.left - cajaOrigen.left; const dy = cajaDestino.top - cajaOrigen.top;
  const estiloMoneda = (i) => `--x:${x + (i % 3) * 5}px;--y:${y + (i % 2) * 6}px;--dx:${dx}px;--dy:${dy}px;--retraso:${i * 80}ms`;
  const monedaCss = (i) => {
    const respaldo = doc.createElement('span'); respaldo.className = 'tiendas-moneda';
    respaldo.setAttribute('data-grafico', 'efecto.monedas'); respaldo.setAttribute('style', estiloMoneda(i));
    return respaldo;
  };
  const urlMoneda = datos.urlGrafico?.('icono.moneda') ?? null;
  for (let i = 0; i < 6; i += 1) {
    if (!urlMoneda) { vuelo.append(monedaCss(i)); continue; }
    const moneda = doc.createElement('img'); moneda.className = 'tiendas-moneda tiendas-moneda-imagen';
    moneda.setAttribute('data-grafico', 'efecto.monedas'); moneda.setAttribute('src', urlMoneda);
    moneda.setAttribute('alt', ''); moneda.setAttribute('decoding', 'async'); moneda.draggable = false;
    moneda.setAttribute('style', estiloMoneda(i));
    moneda.addEventListener('error', () => moneda.replaceWith?.(monedaCss(i)), { once: true });
    vuelo.append(moneda);
  }
  esperar(doc, 800, () => {
    const urlDestello = datos.urlGrafico?.('efecto.monedas') ?? null;
    if (!urlDestello || !vuelo?.isConnected) return;
    const destello = doc.createElement('img'); destello.className = 'tiendas-destello tiendas-rebote';
    destello.setAttribute('data-grafico', 'efecto.monedas'); destello.setAttribute('src', urlDestello);
    destello.setAttribute('alt', ''); destello.setAttribute('decoding', 'async'); destello.draggable = false;
    destello.setAttribute('style', `--x:${cajaDestino.left - cajaSeccion.left + (cajaDestino.width ?? 0) / 2}px;--y:${cajaDestino.top - cajaSeccion.top + (cajaDestino.height ?? 0) / 2}px`);
    destello.addEventListener('error', () => destello.remove?.(), { once: true }); vuelo.append(destello);
  });
  const inicio = Date.now() + 300;
  const contar = () => {
    const t = Math.max(0, Math.min(1, (Date.now() - inicio) / 900)); poner(inicial + (final - inicial) * t, t === 1);
    if (t === 1) oro?.classList?.add?.('tiendas-rebote');
    if (t < 1) raf.call(doc.defaultView, contar);
  };
  raf.call(doc.defaultView, contar);
  return new Promise((resolve) => esperar(doc, 1600, () => {
    poner(final, true); vuelo?.replaceChildren?.(); vuelo?.remove?.(); seccion?.removeAttribute?.('data-animacion'); resolve();
  }));
}
