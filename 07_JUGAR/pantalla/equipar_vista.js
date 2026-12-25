// 07_JUGAR · equipar_vista.js (25/12/2026): «Equipar» abre en la partida la misma hoja de equipo con huecos de Personajes y la Armería.
// Solo dibuja y pide: qué cabe, qué se quita y qué cifras quedan lo decide la acción «equipar» del motor.
import { crearEstadoHuecos, dibujarHojaEquipo } from '../../06_PERSONAJES/hoja/equipo_huecos.js';
import { t } from './textos.js';

/**
 * @param {object} p { personaje(), figura(), catalogo(), urlImagen(ruta), bloqueo(), aplicar(accion)→resultado, textoRechazo(resultado), alCerrar() }
 * @returns {{ cerrar: () => void }}
 */
export function abrirEquipar(doc, { personaje, figura, catalogo, urlImagen, bloqueo, aplicar, textoRechazo, alCerrar }) {
  const estado = crearEstadoHuecos();
  const antes = doc.activeElement;
  const nodo = (tag, texto) => { const n = doc.createElement(tag); if (texto) n.textContent = texto; return n; };
  const capa = nodo('dialog');
  capa.className = 'equipar-partida';
  capa.setAttribute('data-zona', 'equipar-partida');
  capa.setAttribute('data-teclas', 'propias'); // Esc lo atiende el propio diálogo
  const cabecera = nodo('header');
  const volver = nodo('button', t('equipar_volver', {}, 'Volver a la partida'));
  volver.setAttribute('type', 'button');
  volver.setAttribute('data-accion', 'cerrar-equipar');
  const titulo = nodo('h3');
  const nota = nodo('p');
  cabecera.append(volver, titulo, nota);
  const cuerpo = nodo('div');
  capa.append(cabecera, cuerpo);

  let aviso = '';
  let ocupado = false;
  let abierto = true;
  const cerrar = () => {
    if (!abierto) return;
    abierto = false;
    doc.defaultView?.removeEventListener?.('hashchange', cerrar);
    if (capa.open) capa.close?.();
    capa.remove();
    alCerrar?.();
    if (antes?.isConnected) antes.focus?.();
  };
  volver.addEventListener('click', cerrar);
  capa.addEventListener('close', cerrar);
  // Esc suelta primero lo que se esté arrastrando (lo corta la hoja) y, si no hay nada, cierra. No llega al resto de la pantalla.
  capa.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); cerrar(); } });
  doc.defaultView?.addEventListener?.('hashchange', cerrar);

  async function cambiar(ref, equipado, hueco) {
    if (ocupado) return;
    ocupado = true;
    try {
      const r = await aplicar({ tipo: 'equipar', objeto: ref, equipado, ...(hueco ? { hueco } : {}) });
      if (r?.aceptada === false) aviso = textoRechazo?.(r) || t('equipar_no', {}, 'Ahora no se puede cambiar.');
    } catch (error) {
      console.error('[DesHero] no se pudo cambiar el equipo:', error);
      aviso = t('equipar_no', {}, 'Ahora no se puede cambiar.');
    }
    ocupado = false;
    if (abierto) pintar();
  }
  function pintar() {
    const pj = personaje();
    if (!pj) { cerrar(); return; }
    const f = figura();
    titulo.textContent = t('equipar_titulo', { nombre: pj.nombre }, `Equipo de ${pj.nombre}`);
    capa.setAttribute('aria-label', titulo.textContent);
    nota.textContent = `Le quedan ${f.pc} de ${f.pc_max} de Cuerpo y ${f.pm ?? 0} de ${f.pm_max ?? 0} de Mente. Cambiar de equipo es gratis.`;
    if (aviso) estado.antes = null;
    cuerpo.replaceChildren(dibujarHojaEquipo(doc, { personaje: pj, catalogo: catalogo(), estado, urlImagen, bloqueo: bloqueo(), aviso },
      { onPoner: (ref, hueco) => cambiar(ref, true, hueco), onQuitar: (ref) => cambiar(ref, false) }));
    aviso = '';
  }

  pintar();
  doc.body.append(capa);
  if (typeof capa.showModal === 'function') capa.showModal();
  else capa.setAttribute('open', '');
  return { cerrar };
}
