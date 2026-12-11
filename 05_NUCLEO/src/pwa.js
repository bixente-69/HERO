export function crearPwa({ navegador, ventana, urlSW, alCambiar } = {}) {
  const avisar = typeof alCambiar === 'function' ? alCambiar : () => {};
  const sw = navegador?.serviceWorker;
  let registro;
  let peticionInstalacion;
  let recargada = false;
  let activacionSolicitada = false;

  ventana?.addEventListener?.('beforeinstallprompt', (evento) => {
    evento.preventDefault?.();
    peticionInstalacion = evento;
    avisar({ tipo: 'instalable' });
  });
  ventana?.addEventListener?.('appinstalled', () => {
    peticionInstalacion = undefined;
    avisar({ tipo: 'instalada' });
  });
  function recargar() {
    if (recargada) return;
    recargada = true;
    ventana?.location?.reload?.();
  }
  sw?.addEventListener?.('controllerchange', () => {
    if (activacionSolicitada) recargar();
    else avisar({ tipo: 'actualizada' }); // otra pestaña activó la versión nueva: quita el aviso de esta
  });

  function observar(registration) {
    const comprobar = () => {
      const instalando = registration.installing;
      instalando?.addEventListener?.('statechange', () => {
        if (instalando.state === 'installed' && registration.waiting) {
          avisar({ tipo: 'actualizacion' });
        }
      });
    };
    registration.addEventListener?.('updatefound', comprobar);
    if (registration.waiting) avisar({ tipo: 'actualizacion' });
  }

  async function registrar() {
    if (!sw?.register) return;
    try {
      registro = await sw.register(urlSW);
      observar(registro);
    } catch (error) {
      console.warn?.('No se pudo registrar el servicio sin conexión:', error);
      avisar({
        tipo: 'sw_no_disponible',
        mensaje: 'No se pudo activar el modo sin conexión en este aparato. La app funciona igual mientras tengas conexión.',
        detalle: { causa: error?.message ?? String(error) },
      });
    }
  }

  async function instalar() {
    if (!peticionInstalacion) return 'no_disponible';
    const peticion = peticionInstalacion;
    peticionInstalacion = undefined;
    try {
      await peticion.prompt?.();
      const eleccion = await peticion.userChoice;
      return eleccion?.outcome === 'accepted' ? 'aceptada' : 'rechazada';
    } catch {
      return 'rechazada';
    }
  }

  // Pulsar «Actualizar» siempre termina recargando la página, aunque el aviso de «controllerchange» no llegue
  // (otra pestaña ya activó la versión nueva, la página no estaba controlada, o el navegador no lo emite).
  function activarActualizacion() {
    activacionSolicitada = true;
    const nueva = registro?.waiting;
    if (!nueva?.postMessage) { recargar(); return; }
    nueva.addEventListener?.('statechange', () => {
      if (nueva.state === 'activated' || nueva.state === 'redundant') recargar();
    });
    nueva.postMessage({ tipo: 'activar' });
    // Último recurso: si a los 4 s nada ha recargado, se recarga igual (la versión nueva ya estará activa o lo hará al abrir).
    ventana?.setTimeout?.(recargar, 4000);
  }

  async function precachear(urls) {
    const activo = registro?.active ?? sw?.controller;
    if (!activo?.postMessage) return;
    let destinos = urls;
    if (destinos === undefined) {
      const documento = ventana?.location?.href;
      const origen = ventana?.location?.origin;
      const recursos = ventana?.performance?.getEntriesByType?.('resource') ?? [];
      destinos = recursos.map((entrada) => entrada.name).filter((url) => {
        try { return new URL(url, documento).origin === origen; } catch { return false; }
      });
      if (documento) destinos.push(documento);
    }
    activo.postMessage({ tipo: 'precachear', urls: [...new Set(destinos ?? [])] });
  }

  return {
    registrar,
    puedeInstalar: () => Boolean(peticionInstalacion),
    instalar,
    hayActualizacion: () => Boolean(registro?.waiting),
    activarActualizacion,
    precachear,
  };
}
