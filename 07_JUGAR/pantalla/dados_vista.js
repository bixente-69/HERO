/**
 * 07_JUGAR/pantalla/dados_vista.js
 * Vistas de acciones pendientes: tiradas de dados y elecciones.
 * Sin DOM global, sin red, sin node:.
 */

import { t, textoPendiente } from './textos.js';

/**
 * Dibuja la zona de dados pendientes.
 * @param {object} doc - Documento DOM mínimo.
 * @param {object} params - { sit, tiradaRecordada, onSeleccionarDado, onAportarTirada, nombreActor }
 * @returns {object} Nodo data-zona="dados"
 */
export function dibujarZonaDados(doc, {
  sit,
  tiradaRecordada,
  onSeleccionarDado,
  onAportarTirada,
  onQueTireLaApp,
  onTirarApp,
  onAjustarDados,
  nombreActor,
}) {
  const cont = doc.createElement('div');
  cont.setAttribute('data-zona', 'dados');
  cont.setAttribute('data-para', sit?.pendiente?.para ?? '');

  const titulo = doc.createElement('h3');
  titulo.textContent = textoPendiente(sit?.pendiente?.texto ?? sit?.pendiente?.para);
  cont.append(titulo);

  if (sit?.pendiente?.suceso) {
    const pSuceso = doc.createElement('p');
    pSuceso.className = 'ayuda-dados suceso-dados';
    pSuceso.setAttribute('data-zona', 'suceso-dados');
    pSuceso.textContent = `«${sit.pendiente.suceso}»`;
    cont.append(pSuceso);
  }

  // Texto de ayuda con quién tira y cuántos dados
  const ayuda = doc.createElement('p');
  ayuda.className = 'ayuda-dados';
  const descDados = (sit?.pendiente?.pide ?? []).map((p) => {
    const nomDado = t(`dados_${p.dado}`, {}, p.dado);
    return `${p.cantidad} ${nomDado}`;
  }).join(' · ');
  ayuda.textContent = `${nombreActor ? nombreActor + ': ' : ''}${descDados}`;
  cont.append(ayuda);

  const pide = sit?.pendiente?.pide ?? [];
  let indiceDado = 0;
  const indicesDadosMovimiento = [];

  for (const grupo of pide) {
    const contGrupo = doc.createElement('div');
    contGrupo.className = `grupo-dados grupo-${grupo.dado}`;

    for (let i = 0; i < grupo.cantidad; i++) {
      const idx = indiceDado;
      indiceDado += 1;

      const filaDado = doc.createElement('div');
      filaDado.setAttribute('data-dado', String(idx));
      filaDado.className = 'fila-dado';

      const valorActual = tiradaRecordada ? tiradaRecordada[idx] : undefined;

      if (grupo.dado === 'combate') {
        const caras = sit?.pendiente?.caras?.combate ?? ['calavera', 'escudo_blanco', 'escudo_negro'];
        for (const cara of caras) {
          const btnCara = doc.createElement('button');
          btnCara.setAttribute('data-cara', cara);
          const elegida = valorActual === cara;
          btnCara.setAttribute('aria-pressed', elegida ? 'true' : 'false');
          btnCara.textContent = t(`caras_${cara}`, {}, cara);
          btnCara.addEventListener('click', () => {
            if (typeof onSeleccionarDado === 'function') {
              onSeleccionarDado(idx, cara);
            }
          });
          filaDado.append(btnCara);
        }
      } else if (grupo.dado === 'movimiento') {
        indicesDadosMovimiento.push(idx);

        const etiquetaDado = doc.createElement('span');
        etiquetaDado.setAttribute('data-etiqueta-dado', String(i + 1));
        etiquetaDado.className = 'etiqueta-dado';
        etiquetaDado.textContent = t('dado_n', { n: i + 1 }, `Dado ${i + 1}`);
        filaDado.append(etiquetaDado);

        const caras = sit?.pendiente?.caras?.movimiento ?? [1, 2, 3, 4, 5, 6];
        for (const val of caras) {
          const btnVal = doc.createElement('button');
          btnVal.setAttribute('data-valor', String(val));
          const elegida = valorActual === val;
          btnVal.setAttribute('aria-pressed', elegida ? 'true' : 'false');
          btnVal.textContent = String(val);
          btnVal.addEventListener('click', () => {
            if (typeof onSeleccionarDado === 'function') {
              onSeleccionarDado(idx, val);
            }
          });
          filaDado.append(btnVal);
        }
      }

      contGrupo.append(filaDado);
    }

    cont.append(contGrupo);
  }

  // Suma de dados de movimiento cuando están todos los dados de movimiento seleccionados
  // 12/12/2026: en saltos y desactivaciones los dados de 6 caras no se suman (cuenta cada dado: 3 o más).
  const sinSuma = sit?.pendiente?.para === 'salto' || sit?.pendiente?.para === 'desactivacion';
  if (!sinSuma && indicesDadosMovimiento.length > 0 && Array.isArray(tiradaRecordada)) {
    let todosMovPuestos = true;
    let sumaMov = 0;
    for (const idxMov of indicesDadosMovimiento) {
      const val = tiradaRecordada[idxMov];
      if (val === undefined || val === null || val === '') {
        todosMovPuestos = false;
        break;
      }
      sumaMov += Number(val) || 0;
    }
    if (todosMovPuestos) {
      const elSuma = doc.createElement('div');
      elSuma.setAttribute('data-valor', 'suma-dados');
      elSuma.className = 'suma-dados';
      elSuma.textContent = t('suma_dados', { total: sumaMov }, `Total: ${sumaMov}`);
      cont.append(elSuma);
    }
  }

  const totalDados = sit?.pendiente?.total ?? indiceDado;
  const todosCompletos = totalDados > 0 &&
    Array.isArray(tiradaRecordada) &&
    tiradaRecordada.length === totalDados &&
    tiradaRecordada.every((v) => v !== undefined && v !== null);

  const btnAportar = doc.createElement('button');
  btnAportar.setAttribute('data-accion', 'aportar-tirada');
  btnAportar.textContent = t('aplicar_tirada', {}, 'Aplicar tirada');
  btnAportar.disabled = !todosCompletos;
  if (!todosCompletos) {
    btnAportar.setAttribute('disabled', '');
  }
  btnAportar.addEventListener('click', () => {
    if (todosCompletos && typeof onAportarTirada === 'function') {
      onAportarTirada([...tiradaRecordada]);
    }
  });
  cont.append(btnAportar);

  const btnTireApp = doc.createElement('button');
  btnTireApp.setAttribute('type', 'button');
  btnTireApp.setAttribute('data-accion', 'que-tire-la-app');
  btnTireApp.className = 'btn-que-tire-la-app';
  btnTireApp.textContent = t('que_tire_la_app', {}, 'Que tire la app');
  btnTireApp.addEventListener('click', () => {
    if (typeof onQueTireLaApp === 'function') {
      onQueTireLaApp();
    } else if (typeof onTirarApp === 'function') {
      onTirarApp();
    } else if (typeof onAjustarDados === 'function') {
      onAjustarDados('app');
    }
  });
  cont.append(btnTireApp);

  return cont;
}

/**
 * Dibuja la zona de elección pendiente.
 * @param {object} doc - Documento DOM mínimo.
 * @param {object} params - { sit, nombreActor, onElegir }
 * @returns {object} Nodo data-zona="eleccion"
 */
export function dibujarZonaEleccion(doc, { sit, nombreActor, onElegir }) {
  const cont = doc.createElement('div');
  cont.setAttribute('data-zona', 'eleccion');

  const titulo = doc.createElement('h3');
  titulo.textContent = textoPendiente(sit?.pendiente?.para, nombreActor);
  cont.append(titulo);
  if (sit?.pendiente?.aviso) {
    const pAviso = doc.createElement('p');
    pAviso.className = 'ayuda-dados';
    pAviso.textContent = sit.pendiente.aviso;
    cont.append(pAviso);
  }

  const lista = doc.createElement('div');
  lista.className = 'lista-opciones-eleccion';

  for (const opt of sit?.pendiente?.opciones ?? []) {
    const btn = doc.createElement('button');
    btn.setAttribute('data-opcion', String(opt.id));
    btn.textContent = opt.etiqueta || opt.id;
    btn.addEventListener('click', () => {
      if (typeof onElegir === 'function') {
        onElegir(opt.id);
      }
    });
    lista.append(btn);
  }

  cont.append(lista);
  return cont;
}
