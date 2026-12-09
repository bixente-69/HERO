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
  sw?.addEventListener?.('controllerchange', () => {
    if (!activacionSolicitada || recargada) return;
    recargada = true;
    ventana?.location?.reload?.();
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

  function activarActualizacion() {
    if (!registro?.waiting?.postMessage) return;
    activacionSolicitada = true;
    registro.waiting.postMessage({ tipo: 'activar' });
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
