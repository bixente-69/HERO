// 06_PERSONAJES · resumen_vista.js
// Componente puro y reutilizable para dibujar el resumen de un héroe.
// Subconjunto de DOM estándar: createElement, append, textContent,
// setAttribute/getAttribute/removeAttribute, hidden, addEventListener.

import { calcularIniciales } from './selector_vista.js';
import { urlImagen as urlImagenDefault } from './pieza.js';

function asegurarEstilosResumen(doc) {
  const head = doc?.head || doc?.defaultView?.document?.head || (typeof document !== 'undefined' ? document?.head : null);
  if (!head) return;
  const yaExiste = Array.from(head.children || []).some(
    (hijo) => hijo.getAttribute?.('id') === 'resumen-estilo' || hijo.id === 'resumen-estilo'
  );
  if (yaExiste) return;
  const link = doc.createElement('link');
  link.setAttribute('rel', 'stylesheet');
  link.setAttribute('id', 'resumen-estilo');
  link.id = 'resumen-estilo';
  link.setAttribute('href', new URL('./resumen.css', import.meta.url).href);
  head.append(link);
}

function crearMiniaturaElemento(doc, { miniatura, nombre, urlImg }) {
  const iniciales = calcularIniciales(nombre);

  if (miniatura !== null && miniatura !== undefined && String(miniatura).trim() !== '') {
    const url = typeof urlImg === 'function' ? urlImg(miniatura) : null;
    if (url) {
      const img = doc.createElement('img');
      img.setAttribute('data-miniatura', 'imagen');
      img.setAttribute('src', url);
      img.src = url;
      img.setAttribute('alt', '');
      img.alt = '';
      img.setAttribute('decoding', 'async');

      img.addEventListener('error', () => {
        const respaldo = doc.createElement('span');
        respaldo.setAttribute('data-miniatura', 'respaldo');
        respaldo.className = 'h-resumen-respaldo';
        respaldo.textContent = iniciales;
        if (typeof img.replaceWith === 'function') {
          img.replaceWith(respaldo);
        } else if (img.parentNode) {
          if (typeof img.parentNode.replaceChild === 'function') {
            img.parentNode.replaceChild(respaldo, img);
          } else if (Array.isArray(img.parentNode.children)) {
            const idx = img.parentNode.children.indexOf(img);
            if (idx !== -1) {
              img.parentNode.children[idx] = respaldo;
              respaldo.parentNode = img.parentNode;
            } else {
              img.hidden = true;
              img.parentNode.append(respaldo);
            }
          } else {
            img.hidden = true;
          }
        }
      });

      return [img];
    }
  }

  const respaldo = doc.createElement('span');
  respaldo.setAttribute('data-miniatura', 'respaldo');
  respaldo.className = 'h-resumen-respaldo';
  respaldo.textContent = iniciales;
  return [respaldo];
}

export function dibujarResumenHeroe(doc, resumen, opciones = {}) {
  if (!doc) throw new TypeError('doc obligatorio');
  if (!resumen) throw new TypeError('resumen obligatorio');

  asegurarEstilosResumen(doc);

  const urlImg = typeof opciones.urlImagen === 'function' ? opciones.urlImagen : urlImagenDefault;
  const compacto = Boolean(opciones.compacto);

  const sec = doc.createElement('section');
  sec.setAttribute('data-resumen', resumen.id ?? '');
  sec.setAttribute('data-estado', resumen.estado ?? '');
  sec.setAttribute('data-origen', resumen.origen ?? 'suelto');
  if (compacto) {
    sec.setAttribute('data-compacto', 'si');
  }
  sec.className = 'h-resumen' + (compacto ? ' h-resumen-compacto' : '');

  // 1. Cifras
  const ulCifras = doc.createElement('ul');
  ulCifras.setAttribute('data-zona', 'cifras');
  ulCifras.className = 'h-resumen-cifras';

  const cifras = resumen.cifras ?? {};

  // pc
  if (cifras.pc !== null && cifras.pc !== undefined) {
    const liPc = doc.createElement('li');
    liPc.setAttribute('data-cifra', 'pc');
    liPc.setAttribute('data-valor', String(cifras.pc));
    if (cifras.pc_max !== null && cifras.pc_max !== undefined) {
      liPc.setAttribute('data-max', String(cifras.pc_max));
    }
    const eti = doc.createElement('span');
    eti.className = 'h-resumen-cifra-eti';
    eti.textContent = 'Vida';
    const val = doc.createElement('span');
    val.className = 'h-resumen-cifra-val';
    val.textContent = (cifras.pc_max !== null && cifras.pc_max !== undefined)
      ? `${cifras.pc} / ${cifras.pc_max}`
      : String(cifras.pc);
    liPc.append(eti, val);
    ulCifras.append(liPc);
  }

  // pm (SOLO si pm_max es un número > 0)
  if (typeof cifras.pm_max === 'number' && cifras.pm_max > 0 && cifras.pm !== null && cifras.pm !== undefined) {
    const liPm = doc.createElement('li');
    liPm.setAttribute('data-cifra', 'pm');
    liPm.setAttribute('data-valor', String(cifras.pm));
    liPm.setAttribute('data-max', String(cifras.pm_max));
    const eti = doc.createElement('span');
    eti.className = 'h-resumen-cifra-eti';
    eti.textContent = 'Magia';
    const val = doc.createElement('span');
    val.className = 'h-resumen-cifra-val';
    val.textContent = `${cifras.pm} / ${cifras.pm_max}`;
    liPm.append(eti, val);
    ulCifras.append(liPm);
  }

  // ataque
  if (cifras.ataque_dados !== null && cifras.ataque_dados !== undefined) {
    const liAtq = doc.createElement('li');
    liAtq.setAttribute('data-cifra', 'ataque');
    liAtq.setAttribute('data-valor', String(cifras.ataque_dados));
    const eti = doc.createElement('span');
    eti.className = 'h-resumen-cifra-eti';
    eti.textContent = 'Ataque';
    const val = doc.createElement('span');
    val.className = 'h-resumen-cifra-val';
    val.textContent = cifras.ataque_texto ?? String(cifras.ataque_dados);
    liAtq.append(eti, val);
    ulCifras.append(liAtq);
  }

  // defensa
  if (cifras.defensa_dados !== null && cifras.defensa_dados !== undefined) {
    const liDef = doc.createElement('li');
    liDef.setAttribute('data-cifra', 'defensa');
    liDef.setAttribute('data-valor', String(cifras.defensa_dados));
    const eti = doc.createElement('span');
    eti.className = 'h-resumen-cifra-eti';
    eti.textContent = 'Defensa';
    const val = doc.createElement('span');
    val.className = 'h-resumen-cifra-val';
    val.textContent = String(cifras.defensa_dados);
    liDef.append(eti, val);
    ulCifras.append(liDef);
  }

  // movimiento
  if (cifras.movimiento_dados !== null && cifras.movimiento_dados !== undefined) {
    const liMov = doc.createElement('li');
    liMov.setAttribute('data-cifra', 'movimiento');
    liMov.setAttribute('data-valor', String(cifras.movimiento_dados));
    const eti = doc.createElement('span');
    eti.className = 'h-resumen-cifra-eti';
    eti.textContent = 'Mover';
    const val = doc.createElement('span');
    val.className = 'h-resumen-cifra-val';
    val.textContent = String(cifras.movimiento_dados);
    liMov.append(eti, val);
    ulCifras.append(liMov);
  }

  // oro
  if (cifras.oro !== null && cifras.oro !== undefined) {
    const liOro = doc.createElement('li');
    liOro.setAttribute('data-cifra', 'oro');
    liOro.setAttribute('data-valor', String(cifras.oro));
    const eti = doc.createElement('span');
    eti.className = 'h-resumen-cifra-eti';
    eti.textContent = 'Oro';
    const val = doc.createElement('span');
    val.className = 'h-resumen-cifra-val';
    val.textContent = String(cifras.oro);
    liOro.append(eti, val);
    ulCifras.append(liOro);
  }

  sec.append(ulCifras);

  // 2. Piezas
  const ulPiezas = doc.createElement('ul');
  ulPiezas.setAttribute('data-zona', 'piezas');
  ulPiezas.className = 'h-resumen-piezas';

  const piezas = Array.isArray(resumen.piezas) ? resumen.piezas : [];
  if (piezas.length === 0) {
    const liVacio = doc.createElement('li');
    liVacio.setAttribute('data-vacio', 'piezas');
    liVacio.className = 'h-resumen-vacio';
    liVacio.textContent = 'Sin equipo';
    ulPiezas.append(liVacio);
  } else {
    for (const p of piezas) {
      const li = doc.createElement('li');
      li.setAttribute('data-pieza', p.ref || '');
      li.setAttribute('data-equipado', p.equipado ? 'si' : 'no');
      li.className = 'h-resumen-item' + (p.equipado ? ' h-resumen-equipado' : '');

      const elementosMedia = crearMiniaturaElemento(doc, {
        miniatura: p.miniatura,
        nombre: p.nombre || p.ref,
        urlImg,
      });
      li.append(...elementosMedia);

      const nom = doc.createElement('span');
      nom.className = 'h-resumen-nombre';
      nom.textContent = p.nombre || p.ref || '';
      li.append(nom);

      if (Number.isInteger(p.cantidad) && p.cantidad > 1) {
        const cant = doc.createElement('span');
        cant.className = 'h-resumen-cantidad';
        cant.textContent = `×${p.cantidad}`;
        li.append(cant);
      }

      ulPiezas.append(li);
    }
  }
  sec.append(ulPiezas);

  // 3. Hechizos (SOLO si hay hechizos)
  const hechizos = Array.isArray(resumen.hechizos) ? resumen.hechizos : [];
  if (hechizos.length > 0) {
    const ulHechizos = doc.createElement('ul');
    ulHechizos.setAttribute('data-zona', 'hechizos');
    ulHechizos.className = 'h-resumen-hechizos';

    for (const h of hechizos) {
      const li = doc.createElement('li');
      li.setAttribute('data-hechizo', h.ref || '');
      li.setAttribute('data-usado', h.usado ? 'si' : 'no');
      li.className = 'h-resumen-item' + (h.usado ? ' h-resumen-usado' : '');

      const elementosMedia = crearMiniaturaElemento(doc, {
        miniatura: h.miniatura,
        nombre: h.nombre || h.ref,
        urlImg,
      });
      li.append(...elementosMedia);

      const nom = doc.createElement('span');
      nom.className = 'h-resumen-nombre';
      nom.textContent = h.nombre || h.ref || '';
      li.append(nom);

      ulHechizos.append(li);
    }
    sec.append(ulHechizos);
  }

  // 4. Misiones
  const pMisiones = doc.createElement('p');
  pMisiones.setAttribute('data-zona', 'misiones');
  pMisiones.className = 'h-resumen-misiones';
  const nMis = Number.isInteger(resumen.misiones) ? resumen.misiones : 0;
  if (nMis === 0) {
    pMisiones.textContent = 'Sin misiones todavía';
  } else if (nMis === 1) {
    pMisiones.textContent = '1 misión jugada';
  } else {
    pMisiones.textContent = `${nMis} misiones jugadas`;
  }
  sec.append(pMisiones);

  return sec;
}
