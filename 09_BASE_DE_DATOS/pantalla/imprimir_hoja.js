export function imprimirHoja(documento, html) {
  return new Promise((resolve, reject) => {
    let iframe;
    try {
      if (!documento?.createElement || !documento?.body || typeof html !== 'string' || /<\s*script\b/iu.test(html)) {
        throw new Error('impresion_no_disponible');
      }
      iframe = documento.createElement('iframe');
      iframe.setAttribute('aria-hidden', 'true');
      iframe.setAttribute('title', '');
      iframe.style.position = 'fixed';
      iframe.style.left = '-10000px';
      iframe.style.width = '210mm';
      iframe.style.height = '297mm';
      iframe.style.border = '0';
      const quitar = () => { try { iframe.remove(); } catch {} };
      iframe.addEventListener('load', () => {
        try {
          const ventana = iframe.contentWindow;
          if (!ventana?.print) throw new Error('impresion_no_disponible');
          ventana.addEventListener?.('afterprint', quitar, { once: true });
          const temporizador = setTimeout(quitar, 120000);
          temporizador?.unref?.();
          ventana.focus?.();
          ventana.print();
          resolve();
        } catch (error) { quitar(); reject(error); }
      }, { once: true });
      iframe.srcdoc = html;
      documento.body.append(iframe);
    } catch (error) {
      try { iframe?.remove(); } catch {}
      reject(error);
    }
  });
}
