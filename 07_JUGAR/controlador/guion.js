// guion.js — convierte los eventos del motor en un GUION de pasos para la pantalla de enfrentamiento (A8k).
// Contrato: ../ESPECIFICACION_A8k.md §3 (tabla de pasos y «Reglas exactas de lectura»). Módulo PURO: sin DOM, sin motor, sin estado propio.
// El controlador añade a cada paso `id`, `indice` y `total`; aquí se calcula todo lo demás (incluido `grupo`).

const CAMBIO_PC = new Set(['dano_infligido', 'pc_recuperados']);
const COLA_DE_ATAQUE = new Set(['dano_infligido', 'ficha_calavera_colocada', 'figura_muerta', 'figura_retirada', 'heroe_a_cero', 'posesiones_reclamadas']);
const ORIGEN_DANO_SUELTO = new Set(['trampa', 'habilidad', 'corporal', 'sistema']);
const ORIGEN_CURA_SUELTA = new Set(['pocion', 'habilidad']);
// A3g: la tirada de resistencia de un hechizo de daño (p. ej. Bola de Fuego: 2 dados rojos, 5 o 6 reducen el daño) la emite el motor como `tirada` con estos `para`
// Campo misión 2 (29/11/2026): la de Dormir (romper el sueño con un 6 por Punto Mental) llega con `para: 'otra'` y no se enseñaba
const PARA_RESISTENCIA = new Set(['trampa', 'trampa_dados', 'resistencia', 'otra', 'mente', 'tirada_de_mente']);
const FRONTERA_HECHIZO = new Set(['hechizo_lanzado', 'ataque_declarado', 'monstruo_activado', 'habilidad_activada', 'fase_cambiada', 'trampa_activada']);
const FRONTERA_TRAMPA = new Set(['trampa_activada', 'movimiento_realizado', 'salto_resuelto', 'desactivacion_resuelta', 'ataque_declarado', 'hechizo_lanzado', 'monstruo_activado', 'habilidad_activada', 'fase_cambiada']);

const esFronteraDeHechizo = (e) => FRONTERA_HECHIZO.has(e.tipo) || String(e.tipo).startsWith('turno_');
const esFronteraPruebaTrampa = (e) => e.tipo === 'movimiento_realizado' || e.tipo === 'ataque_declarado' || e.tipo === 'hechizo_lanzado' || e.tipo === 'monstruo_activado' || e.tipo === 'fase_cambiada' || String(e.tipo).startsWith('turno_');
const esInicioDeRodada = (e) => e?.tipo === 'turno_zargon_iniciado' || e?.tipo === 'avance';
const esCambioPc = (e) => CAMBIO_PC.has(e.tipo);
// R19: daño que llega por un Vínculo protector y punto que salva la Guarda de la muerte. No son del golpe que se está contando: van en su propia escena.
const esDelVinculo = (e) => e?.tipo === 'dano_infligido' && e.fuente === 'pergamino_vinculo_protector';
const esDeLaGuarda = (EV, k) => EV[k]?.tipo === 'pc_recuperados' && EV[k - 1]?.tipo === 'muerte_evitada' && EV[k - 1].objeto === 'pergamino_guarda_muerte';

function datosRafaga(EV, i, actor) {
  const anterior = (desde) => {
    let k = desde;
    while (k >= 0 && EV[k].tipo === 'penalizacion_aplicada') k -= 1;
    return k;
  };
  let k = anterior(i - 1);
  if (k < 0 || EV[k].tipo !== 'proyectil_trazado' || EV[k].actor !== actor) return null;
  k = anterior(k - 1);
  if (k < 0 || EV[k].tipo !== 'habilidad_activada' || EV[k].actor !== actor || EV[k].habilidad !== 'rafaga_arcana') return null;
  k = anterior(k - 1);
  const pm = EV[k];
  if (k < 0 || pm.tipo !== 'pm_cambiados' || pm.figura !== actor || pm.motivo !== 'habilidad') return null;
  return Number.isFinite(pm.pm_antes) && Number.isFinite(pm.pm_despues) && pm.pm_antes > pm.pm_despues ? pm : null;
}

/** Si el suceso pregunta algo a un héroe (cargar o dejar el oro), la escena enseña los botones de la respuesta. */
function eleccionDeMomento(ev, lector) {
  const oferta = (ev.efectos ?? []).find((e) => e?.tipo === 'ofrecer_botin');
  if (!oferta) return {};
  const nombre = lector.figura(oferta.heroe)?.nombre ?? 'El héroe';
  return { eleccion: { para: 'botin', actor: oferta.heroe, pregunta: `${nombre}, ¿qué haces?`, opciones: structuredClone(oferta.opciones ?? []) } };
}

/**
 * @param {Array<object>} eventos eventos del motor, en orden (el buffer de una o más acciones)
 * @param {{figura:(id:string)=>object|null, nombreHechizo?:(id:string)=>string}} lector lectura del estado FINAL
 * @returns {Array<object>} pasos, en el orden en que deben enseñarse
 */
export function construirGuion(eventos, lector, opciones = {}) {
  if (!Array.isArray(eventos) || !lector || typeof lector.figura !== 'function') return [];
  const EV = eventos.filter((e) => e && typeof e === 'object' && typeof e.tipo === 'string');
  const n = EV.length;
  const consumido = new Set();
  const salida = []; // { pos, orden, paso }
  let grupo = 0;
  let enActivacion = false;
  let activado = null; // a quién mueve Zargon ahora
  let atacaronEnActivacion = new Set();

  // PC de una figura «en un punto» del buffer (regla de §3): último pc_despues anterior; si no, primer pc_antes posterior; si no, el del estado final.
  const pcEn = (id, idx) => {
    for (let j = idx - 1; j >= 0; j--) if (esCambioPc(EV[j]) && EV[j].figura === id) return EV[j].pc_despues;
    for (let j = idx; j < n; j++) if (esCambioPc(EV[j]) && EV[j].figura === id) return EV[j].pc_antes;
    const f = lector.figura(id);
    return f && f.pc != null ? f.pc : null;
  };

  const combatiente = (id, pcAntes, pcDespues) => {
    const f = lector.figura(id);
    return {
      id,
      nombre: f?.nombre ?? String(id),
      bando: f?.bando ?? null,
      ref: f?.ref ?? null,
      pc_antes: pcAntes,
      pc_despues: pcDespues,
      pc_max: f?.pc_max ?? null,
      ataque_dados: f?.ataque_dados ?? null,
      defensa_dados: f?.defensa_dados ?? null,
    };
  };
  // El motor no sabe cómo se llama cada personaje: escribe {heroe:id} y aquí se pone su nombre (R21, 26/12/2026).
  const conNombres = (texto) => String(texto).replace(/\{heroe:([^}]+)\}/g, (_, id) => lector.figura(id)?.nombre || 'El héroe');
  const poner = (pos, orden, paso) => salida.push({ pos, orden, paso: { ...paso, grupo } });

  for (let i = 0; i < n; i++) {
    const ev = EV[i];
    switch (ev.tipo) {
      case 'momento': {
        if (ev.titulo == null) break;
        grupo += 1;
        // «La cura en la mano» (25/12/2026): el aviso vale para cualquier héroe; aquí se pone el nombre del que ha muerto.
        const caido = String(ev.id ?? '').startsWith('cura_sin_usar_') ? (lector.figura(ev.id.slice('cura_sin_usar_'.length))?.nombre || 'El héroe') : null;
        poner(i, -1, {
          tipo: 'momento', momento_id: ev.id ?? '', titulo: conNombres(ev.titulo),
          texto: conNombres(ev.texto ?? ''), mesa: caido ? (ev.mesa ?? '').replace('{heroe}', () => caido) : (ev.mesa == null ? null : conNombres(ev.mesa)), ...(ev.solo_mesa === true ? { solo_mesa: true } : {}),
          ...(ev.mesa_hace ? { mesa_hace: ev.mesa_hace } : {}), imagen: ev.imagen ?? null,
          ...(ev.imagen_final ? { imagen_final: ev.imagen_final } : {}),
          ...eleccionDeMomento(ev, lector),
          efectos: Array.isArray(ev.efectos) ? structuredClone(ev.efectos) : [],
          dados: Array.isArray(ev.dados) ? structuredClone(ev.dados) : [],
          // 27/12/2026 (Kellar 3): la gran bola que se desprende del techo tiene su propia animación.
          ...((ev.efectos ?? []).some((e) => e?.tipo === 'avance' && lector.avance?.(e.id)?.tapona) ? { bola: { fase: 'cae' } } : {}),
        });
        break;
      }
      // 24/12/2026: la carta de Monstruo Errante se cuenta antes de su ataque.
      case 'monstruo_aparece': {
        if (ev.motivo !== 'errante') break;
        const quien = lector.figura(ev.junto_a)?.nombre ?? 'El héroe';
        const cual = lector.figura(ev.monstruo)?.nombre ?? 'Un monstruo';
        grupo += 1;
        poner(i, -1, {
          tipo: 'momento', momento_id: 'monstruo_errante', titulo: '¡Monstruo errante!',
          texto: `${quien} buscaba tesoro y algo le acechaba: ${cual}. Si está pegado, ataca en el acto.`,
          mesa: `Poned la figura (${cual}) en ${ev.pos}.`, imagen: 'escena.general.batalla', efectos: [], dados: [],
        });
        break;
      }
      case 'texto_zona': {
        const titulo = { monstruo_errante: '¡Monstruo errante!', objeto_perdido: 'Falta algo' }[ev.nota];
        if (!titulo) break;
        grupo += 1;
        poner(i, -1, { tipo: 'momento', momento_id: ev.nota, titulo, texto: ev.texto, mesa: null, imagen: null, efectos: [], dados: [] });
        break;
      }
      // C1: forzar una puerta atrancada y la gran bola que rueda se cuentan como un momento de la historia.
      case 'prueba_de_puerta': {
        if (!ev.actor || !Array.isArray(ev.dados)) break;
        const quien = lector.figura(ev.actor)?.nombre ?? 'El héroe';
        const suma = ev.dados.reduce((a, b) => a + b, 0);
        const cifra = ev.cifra === 'mente' ? 'Mente' : 'Cuerpo';
        grupo += 1;
        // 27/12/2026: la puerta de salida de Kellar 9 usa la escena de las pruebas (saltar, desactivar), con sus dados a la vista.
        if (ev.salida === true) {
          const pc = pcEn(ev.actor, i);
          const suTirada = EV.slice(0, i).findLast((e) => e.tipo === 'tirada' && e.actor === ev.actor
            && (e.dados ?? []).map((d) => d.resultado).join() === ev.dados.join());
          poner(i, 0, {
            tipo: 'prueba_trampa', prueba: 'puerta', atacante: combatiente(ev.actor, pc, pc), defensor: null,
            trampa: { id: ev.puerta, ref: null, nombre: 'Puerta de salida', pos: null },
            con: null, dados_n: ev.dados.length, dados: ev.dados.map((resultado) => ({ dado: 'movimiento', resultado })),
            suma, cifra, valor: ev.valor, exitos_valores: ev.resultado ? [1, 2, 3, 4, 5, 6] : [], exito: Boolean(ev.resultado),
            destino: null, gastadas: null, origen_dados: suTirada?.origen ?? 'app',
          });
          break;
        }
        poner(i, -1, {
          tipo: 'momento', momento_id: 'puerta_atrancada',
          titulo: ev.resultado ? '¡La puerta cede!' : 'La puerta no se mueve',
          texto: `${quien} empuja con todas sus fuerzas. Dados: ${ev.dados.join(' + ')} = ${suma}, y su ${cifra} es ${ev.valor}. ${ev.resultado ? 'La puerta se abre de golpe.' : 'No lo consigue y ha gastado su acción.'}`,
          mesa: ev.resultado ? 'Abrid la puerta en el tablero.' : null,
          imagen: 'escena.general.trampa', efectos: [], dados: structuredClone(ev.dados),
        });
        break;
      }
      case 'avance': {
        const rueda = (ev.dados ?? []).reduce((a, b) => a + b, 0);
        const golpes = (ev.golpeados ?? []).map((g) => {
          const nombre = lector.figura(g.heroe)?.nombre ?? 'Un héroe';
          return g.dano > 0 ? `${nombre} pierde ${g.dano} de Cuerpo.` : `${nombre} sale sin daño.`;
        });
        grupo += 1;
        // 28/12/2026: el motor apunta los daños antes que la rodada. La escena va delante de ellos (y del aviso de quien cae): primero se ve
        // venir la bola y después lo que hace. También el mapa que acompaña a la escena es el de antes de los golpes.
        let antesDeGolpes = i;
        while (antesDeGolpes > 0 && !esInicioDeRodada(EV[antesDeGolpes - 1])) antesDeGolpes -= 1;
        const pos = EV.findIndex((e, k) => k >= antesDeGolpes && k < i && e.tipo === 'dano_infligido' && e.fuente === 'avance');
        const puesto = pos < 0 ? i : pos;
        // 27/12/2026 (Kellar 3): la bola que tapa el pasillo tiene su escena animada y se queda en la última casilla.
        const rodante = lector.avance?.(ev.id);
        if (rodante?.tapona) {
          const avanza = ev.hasta - ev.desde;
          const aparta = [];
          for (let j = i + 1; ev.terminado && EV[j]?.tipo === 'figura_reubicada' && EV[j].desde === ev.casilla; j += 1) aparta.push(EV[j]);
          // El tablero no lleva letras ni números: a dónde se aparta cada uno se dice con palabras (regla de la casa, 27/12/2026).
          const sitio = (e) => {
            const [a, b] = [ev.casilla, e.hasta].map((c) => [String(c).charCodeAt(0), Number(String(c).slice(1))]);
            if (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) !== 1) return 'una casilla libre cercana (en el mapa de la app se ve cuál)';
            return `la casilla libre de al lado, ${rodante.camino?.includes(e.hasta) ? 'en el pasillo por el que venía la bola' : 'pasada la esquina'}`;
          };
          const apartes = aparta.map((e) => `${lector.figura(e.figura)?.nombre ?? 'Una figura'} se aparta a ${sitio(e)}.`);
          poner(puesto, -1, {
            tipo: 'momento', momento_id: 'avance', titulo: ev.terminado ? 'La gran bola se estrella' : 'La gran bola sigue rodando',
            texto: [avanza < rueda ? `Los dados dan ${rueda}, pero solo ${avanza === 1 ? 'queda 1 casilla' : `quedan ${avanza} casillas`} de corredor.` : `Rueda ${rueda} casillas por el corredor.`, ...golpes, ...apartes, ...(ev.terminado ? ['Choca contra el muro y cierra el paso.'] : [])].join(' '),
            mesa: ev.terminado
              ? ['Dejad la bola en la esquina del final del pasillo: queda cerrada el resto de la misión.', ...aparta.map((e) => `Moved a ${lector.figura(e.figura)?.nombre ?? 'la figura'} a ${sitio(e)}.`)].join(' ')
              : `Moved la bola ${avanza} ${avanza === 1 ? 'casilla' : 'casillas'} por el pasillo.`,
            solo_mesa: true, mesa_hace: 'app_y_figuras', imagen: 'escena.kellar.bola_rueda', efectos: [], dados: structuredClone(ev.dados ?? []),
            bola: {
              fase: 'rueda', dados: structuredClone(ev.dados ?? []), desde: rodante.camino?.[ev.desde], hasta: ev.casilla, camino: [...(rodante.camino ?? [])], terminado: ev.terminado === true,
              golpeados: (ev.golpeados ?? []).map((g) => ({ ...structuredClone(g), figura: combatiente(g.heroe, g.pc_antes ?? null, g.pc_despues ?? null) })),
            },
          });
          break;
        }
        poner(puesto, -1, {
          tipo: 'momento', momento_id: 'avance',
          titulo: ev.terminado ? 'La gran bola se estrella' : 'La gran bola sigue rodando',
          texto: [`Rueda ${rueda} casillas por el corredor.`, ...golpes].join(' '),
          mesa: ev.terminado ? 'Retirad la bola del tablero.' : 'Moved la bola hasta la casilla marcada en el mapa.',
          imagen: 'escena.general.trampa', efectos: [], dados: structuredClone(ev.dados ?? []),
        });
        break;
      }

      case 'monstruo_activado':
        enActivacion = true;
        activado = ev.monstruo;
        grupo += 1;
        atacaronEnActivacion = new Set();
        break;

      // Campo misión 4 (01/12/2026): interacción narrativa héroe-misión (coger el arcón). `clave` = hueco de imagen
      // (`interaccion.<clave>` en graficos.json); sin imagen se ve la carta del héroe y el texto.
      case 'carga_cogida':
      case 'carga_entregada': {
        const pc = pcEn(ev.actor, i);
        const cogida = ev.tipo === 'carga_cogida';
        poner(i, 0, {
          tipo: 'interaccion',
          clave: cogida ? 'coger_carga' : 'sacar_carga',
          atacante: combatiente(ev.actor, pc, pc),
          pieza: ev.pieza ?? null,
          ref: ev.ref ?? null,
          momento: cogida ? 'coger' : 'sacar',
          dados_carga: lector.dadosCarga ?? null,
        });
        break;
      }

      // 13/12/2026: un héroe le da un objeto a otro → escena «ENTREGA» (cartas de los dos, el objeto y `interaccion.dar_objeto`).
      case 'objeto_transferido': {
        if (!ev.de || !ev.a) break;
        const pcDe = pcEn(ev.de, i);
        const pcA = pcEn(ev.a, i);
        poner(i, 0, {
          tipo: 'interaccion',
          clave: 'dar_objeto',
          momento: 'dar',
          atacante: combatiente(ev.de, pcDe, pcDe),
          defensor: combatiente(ev.a, pcA, pcA),
          objeto: ev.objeto ?? null,
          nombre_objeto: ev.objeto ? (lector.nombre?.(ev.objeto) ?? null) : null,
          // 16/12/2026: reparto automático de lo que un héroe no puede usar → «X no puede usar…, se lo da a Y, el más cercano».
          ...(ev.nota === 'no_puede_usarlo' ? { motivo: 'no_puede_usarlo' } : {}),
        });
        break;
      }

      // R19: usar un frasco, el aceite o el muñeco se cuenta con las cartas y el objeto en medio.
      case 'efecto_aplicado': {
        const uso = ev.origen ? lector.objetoDirigido?.(ev.origen) : null;
        if (!uso?.actor || !lector.figura(uso.actor)) break;
        const pcU = pcEn(uso.actor, i);
        const pcO = pcEn(ev.sobre, i);
        grupo += 1;
        poner(i, 0, {
          tipo: 'interaccion',
          clave: 'usar_objeto',
          momento: 'usar',
          atacante: combatiente(uso.actor, pcU, pcU),
          ...(ev.sobre !== uso.actor ? { defensor: combatiente(ev.sobre, pcO, pcO) } : {}),
          objeto: ev.origen,
          nombre_objeto: uso.nombre,
        });
        break;
      }

      case 'objetivo_elegido': {
        const pcA = pcEn(ev.monstruo, i);
        const pcD = pcEn(ev.objetivo, i);
        poner(i, 0, { tipo: 'objetivo', atacante: combatiente(ev.monstruo, pcA, pcA), defensor: combatiente(ev.objetivo, pcD, pcD), criterio: ev.criterio });
        break;
      }

      case 'monstruo_inactivo': {
        const pcA = pcEn(ev.monstruo, i);
        poner(i, 0, { tipo: 'inactivo', atacante: combatiente(ev.monstruo, pcA, pcA), motivo: ev.motivo });
        break;
      }

      case 'movimiento_realizado': {
        const f = lector.figura(ev.actor);
        // Los héroes se mueven tocando (sin paso), salvo el dominado: lo mueve Zargon y se enseña como un monstruo.
        // `conHeroes`: sin tablero en la mesa, también se ve andar al héroe.
        if (!f || (f.bando !== 'monstruo' && activado !== ev.actor && !opciones.conHeroes)) break;
        const pcA = pcEn(ev.actor, i);
        poner(i, 0, {
          tipo: 'movimiento',
          atacante: combatiente(ev.actor, pcA, pcA),
          desde: ev.desde,
          hasta: ev.hasta,
          ruta: ev.ruta,
          gastadas: ev.gastadas,
          motivo: atacaronEnActivacion.has(ev.actor) ? 'apartarse' : 'acercarse',
        });
        break;
      }

      case 'tirada': {
        if (ev.para === 'movimiento') {
          const figura = lector.figura(ev.actor);
          if (ev.origen === 'mesa' || !figura || (figura.bando !== 'heroe' && figura.bando !== 'aliado')) break;
          const dadosMovimiento = Array.isArray(ev.dados)
            ? ev.dados.map((d) => Number(d?.resultado)).filter(Number.isFinite)
            : [];
          let asignado = null;
          for (let k = i + 1; k < n; k++) {
            if (EV[k].tipo === 'tirada' || EV[k].tipo === 'monstruo_activado' || EV[k].tipo === 'ataque_declarado') break;
            if (EV[k].tipo === 'movimiento_asignado' && EV[k].actor === ev.actor && !consumido.has(k)) {
              asignado = EV[k];
              consumido.add(k);
              break;
            }
          }
          if (!enActivacion) grupo += 1;
          const pc = pcEn(ev.actor, i);
          poner(i, 0, {
            tipo: 'tirada_movimiento', actor: combatiente(ev.actor, pc, pc), dados: dadosMovimiento,
            casillas: Number.isFinite(Number(asignado?.casillas)) ? Number(asignado.casillas) : dadosMovimiento.reduce((s, valor) => s + valor, 0),
          });
          break;
        }
        if (ev.para !== 'salto' && ev.para !== 'desactivacion') break;
        let j = -1;
        for (let k = i + 1; k < n; k++) {
          if (esFronteraPruebaTrampa(EV[k])) break;
          if (ev.para === 'salto' && EV[k].tipo === 'salto_resuelto' && EV[k].actor === ev.actor) {
            j = k;
            break;
          }
          if (ev.para === 'desactivacion' && EV[k].tipo === 'desactivacion_resuelta' && EV[k].actor === ev.actor) {
            j = k;
            break;
          }
        }
        if (j < 0) break;

        const resuelto = EV[j];
        if (!enActivacion) grupo += 1;

        const pcActor = pcEn(ev.actor, i);
        const trampaId = resuelto.trampa ?? null;
        let refTrampa = null;
        let posTrampa = null;
        if (trampaId) {
          for (let k = i + 1; k < n; k++) {
            if (EV[k].tipo === 'trampa_activada' && EV[k].trampa === trampaId) {
              refTrampa = EV[k].tipo_trampa ?? null;
              posTrampa = EV[k].pos ?? null;
              break;
            }
          }
          if (!refTrampa || !posTrampa) {
            const tr = typeof lector.trampa === 'function' ? lector.trampa(trampaId) : null;
            if (tr) {
              if (!refTrampa) refTrampa = tr.ref ?? tr.tipo_trampa ?? tr.tipo ?? null;
              if (!posTrampa) posTrampa = tr.pos ?? null;
            }
          }
        }
        const nombreTrampa = (refTrampa && typeof lector.nombreTrampa === 'function' ? lector.nombreTrampa(refTrampa) : null) ?? refTrampa ?? 'Trampa';

        const dadosCopia = Array.isArray(ev.dados) ? ev.dados.map((d) => ({ ...d })) : [];
        const pasaCon = Number(resuelto.pasa_con)
          || ((ev.para === 'desactivacion' && resuelto.con === 'intuicion') ? 2 : 3);

        poner(i, 0, {
          tipo: 'prueba_trampa',
          prueba: ev.para,
          atacante: combatiente(ev.actor, pcActor, pcActor),
          defensor: null,
          trampa: {
            id: trampaId,
            ref: refTrampa,
            nombre: nombreTrampa,
            pos: posTrampa,
          },
          con: ev.para === 'desactivacion' ? (resuelto.con ?? null) : null,
          dados_n: dadosCopia.length,
          dados: dadosCopia,
          pasa_con: pasaCon,
          exitos_valores: [1, 2, 3, 4, 5, 6].filter((valor) => valor >= pasaCon),
          exito: Boolean(resuelto.exito),
          destino: ev.para === 'salto' ? (resuelto.destino ?? null) : null,
          gastadas: ev.para === 'salto' ? (resuelto.casillas_gastadas ?? null) : null,
          origen_dados: ev.origen ?? 'app',
        });
        break;
      }

      case 'trampa_activada': {
        if (!enActivacion) grupo += 1;
        const recogidos = [];
        for (let k = i + 1; k < n; k++) {
          if (FRONTERA_TRAMPA.has(EV[k].tipo)) break;
          recogidos.push({ ev: EV[k], idx: k });
        }

        let tiradaTrampa = null;
        for (const item of recogidos) {
          const e = item.ev;
          if (e.tipo === 'tirada' && (!e.actor || e.actor === ev.actor) && (e.para === 'trampa' || e.para === 'trampa_dados')) {
            tiradaTrampa = e;
            break;
          }
        }
        const dadosTrampa = Array.isArray(tiradaTrampa?.dados) ? tiradaTrampa.dados.map((d) => ({ ...d })) : [];

        const danosTrampa = [];
        for (const item of recogidos) {
          const e = item.ev;
          if (e.tipo === 'dano_infligido' && e.figura === ev.actor && e.origen === 'trampa') {
            danosTrampa.push(e);
            consumido.add(item.idx);
          }
        }
        const sumaDano = danosTrampa.reduce((acc, d) => acc + (typeof d.cantidad === 'number' ? d.cantidad : 0), 0);

        let pcDefAntes, pcDefDespues;
        if (danosTrampa.length > 0) {
          pcDefAntes = danosTrampa[0].pc_antes;
          pcDefDespues = danosTrampa[danosTrampa.length - 1].pc_despues;
        } else {
          const p = pcEn(ev.actor, i);
          pcDefAntes = p;
          pcDefDespues = p;
        }

        const refTrampa = ev.tipo_trampa ?? null;
        const nombreTrampa = (refTrampa && typeof lector.nombreTrampa === 'function' ? lector.nombreTrampa(refTrampa) : null) ?? refTrampa ?? 'Trampa';

        const golpes = dadosTrampa.filter((d) => d.resultado === 'calavera').length;
        const esquivada = recogidos.some((item) => item.ev.tipo === 'trampa_esquivada');
        const caeEnFoso = recogidos.some((item) =>
          (item.ev.tipo === 'ficha_trampa_colocada' && String(item.ev.ficha || '').includes('foso')) ||
          (item.ev.tipo === 'movimiento_detenido' && (!item.ev.actor || item.ev.actor === ev.actor) && item.ev.motivo === 'foso')
        );
        const desaparece = recogidos.some((item) => item.ev.tipo === 'trampa_eliminada');
        const movDet = recogidos.find((item) => item.ev.tipo === 'movimiento_detenido' && (!item.ev.actor || item.ev.actor === ev.actor));
        const detiene = movDet?.ev.motivo ?? null;
        const terminaTurno = recogidos.some((item) => item.ev.tipo === 'turno_heroe_terminado' && (!item.ev.heroe || item.ev.heroe === ev.actor));
        const muere = recogidos.some((item) => item.ev.tipo === 'figura_muerta' && item.ev.figura === ev.actor);
        const aCero = recogidos.some((item) => item.ev.tipo === 'heroe_a_cero' && item.ev.figura === ev.actor);

        poner(i, 0, {
          tipo: 'trampa',
          atacante: null,
          defensor: combatiente(ev.actor, pcDefAntes, pcDefDespues),
          trampa: {
            id: ev.trampa ?? null,
            ref: refTrampa,
            nombre: nombreTrampa,
            pos: ev.pos ?? null,
          },
          causa: ev.causa ?? null,
          dados_n: dadosTrampa.length,
          dados: dadosTrampa,
          ...(dadosTrampa.some((d) => d.dado === 'movimiento') ? { derrumbe: true } : {}), // R16: el único que se tira con el dado rojo
          golpes,
          esquivada,
          dano: sumaDano,
          cae_en_foso: caeEnFoso,
          desaparece,
          detiene,
          termina_turno: terminaTurno,
          muere,
          a_cero: aCero,
          origen_dados: tiradaTrampa?.origen ?? 'app',
        });
        break;
      }

      case 'ataque_declarado': {
        if (!enActivacion) grupo += 1;
        atacaronEnActivacion.add(ev.actor);
        const normales = [];
        let j = -1;
        for (let k = i + 1; k < n; k++) {
          if (EV[k].tipo === 'ataque_resuelto' && EV[k].actor === ev.actor && EV[k].objetivo === ev.objetivo) { j = k; break; }
        }
        if (j < 0) break; // jugada aún abierta: no hay pasos (se completará con los eventos siguientes)
        const resuelto = EV[j];

        const penalizaciones = [];
        for (let k = i - 1; k >= 0 && EV[k].tipo === 'penalizacion_aplicada'; k--) penalizaciones.unshift(EV[k]);
        const tiroDificil = penalizaciones.find((p) => p.motivo === 'tiro_dificil' && p.figura === ev.actor);

        let tirAtaque = null;
        let tirDefensa = null;
        for (let k = i + 1; k < j; k++) {
          if (EV[k].tipo !== 'tirada') continue;
          if (!tirAtaque && EV[k].para === 'ataque' && EV[k].actor === ev.actor) tirAtaque = EV[k];
          else if (!tirDefensa && EV[k].para === 'defensa' && EV[k].actor === ev.objetivo) tirDefensa = EV[k];
        }
        const dadosAtaque = Array.isArray(tirAtaque?.dados) ? tirAtaque.dados.map((d) => ({ ...d })) : [];
        const dadosDefensa = Array.isArray(tirDefensa?.dados) ? tirDefensa.dados.map((d) => ({ ...d })) : [];

        const cola = [];
        for (let k = j + 1; k < n && COLA_DE_ATAQUE.has(EV[k].tipo); k++) {
          cola.push(EV[k]);
          if (EV[k].tipo === 'dano_infligido' && !esDelVinculo(EV[k])) consumido.add(k);
        }
        const dano = cola.find((e) => e.tipo === 'dano_infligido' && e.figura === ev.objetivo && e.origen === 'ataque');

        // 28/12/2026: el ataque sin arma del Monje se llama «Artes marciales».
        const nombreArma = (ev.arma == null || ev.arma === 'desarmado') && !['distancia', 'arrojada'].includes(ev.modalidad)
          ? lector.figura(ev.actor)?.nombre_sin_arma ?? null : null;
        const conNombre = nombreArma ? { nombre_arma: nombreArma } : {};

        const pcAtacante = pcEn(ev.actor, i);
        const pcDefensorAntes = pcEn(ev.objetivo, i);
        normales.push([1, {
          tipo: 'ataque',
          atacante: combatiente(ev.actor, pcAtacante, pcAtacante),
          defensor: combatiente(ev.objetivo, pcDefensorAntes, pcDefensorAntes),
          arma: ev.arma ?? null,
          ...conNombre,
          modalidad: ev.modalidad,
          dados_n: dadosAtaque.length,
          dados: dadosAtaque,
          golpes: resuelto.golpes,
          origen_dados: tirAtaque?.origen ?? 'app',
          penalizaciones: penalizaciones.map((p) => ({ ...p })),
          // R23 (26/12/2026): solo aparece en el paso cuando el ataque sufre la penalización de tiro difícil.
          ...(tiroDificil ? { tiro_dificil: { causas: Array.isArray(tiroDificil.causas) ? [...tiroDificil.causas] : [] } } : {}),
        }]);

        if (resuelto.golpes > 0) {
          const defensorFigura = lector.figura(ev.objetivo);
          const antes = dano ? dano.pc_antes : pcEn(ev.objetivo, j);
          const despues = dano ? dano.pc_despues : antes;
          normales.push([2, {
            tipo: 'defensa',
            atacante: combatiente(ev.actor, pcAtacante, pcAtacante),
            defensor: combatiente(ev.objetivo, antes, despues),
            arma: ev.arma ?? null,
            ...conNombre,
            modalidad: ev.modalidad,
            dados_ataque: dadosAtaque.map((d) => ({ ...d })), // 27/12/2026: para ver también con qué se atacó
            dados_n: dadosDefensa.length,
            dados: dadosDefensa,
            golpes: resuelto.golpes,
            escudos: resuelto.escudos,
            escudos_tipo: defensorFigura && (defensorFigura.bando === 'heroe' || defensorFigura.bando === 'aliado') ? 'blanco' : 'negro',
            dano: resuelto.dano,
            origen_dados: tirDefensa?.origen ?? 'app',
            muere: cola.some((e) => e.tipo === 'figura_muerta' && e.figura === ev.objetivo),
            a_cero: cola.some((e) => e.tipo === 'heroe_a_cero' && e.figura === ev.objetivo),
          }]);
        }
        // 18/12/2026 (R7, Ráfaga Arcana): el rayo hace UNA tirada de ataque y cada enemigo de la línea tira su defensa. El motor
        // resuelve a los demás atravesados sin otro «ataque_declarado»; se enseña una defensa más por cada uno, en la misma escena.
        let orden = 3;
        let desdeK = j + 1;
        for (let k = j + 1; k < n; k++) {
          const e = EV[k];
          if (e.tipo === 'ataque_declarado' || e.tipo === 'monstruo_activado' || e.tipo === 'fase_cambiada' || String(e.tipo).startsWith('turno_')) break;
          if (e.tipo !== 'ataque_resuelto' || e.actor !== ev.actor || e.objetivo === ev.objetivo) continue;
          let tirOtra = null;
          for (let q = desdeK; q < k; q++) {
            if (EV[q].tipo === 'tirada' && EV[q].para === 'defensa' && EV[q].actor === e.objetivo) tirOtra = EV[q];
          }
          const colaOtra = [];
          for (let q = k + 1; q < n && COLA_DE_ATAQUE.has(EV[q].tipo); q++) {
            colaOtra.push(EV[q]);
            if (EV[q].tipo === 'dano_infligido') consumido.add(q);
          }
          desdeK = k + 1;
          if (!(e.golpes > 0)) continue;
          const danoOtro = colaOtra.find((x) => x.tipo === 'dano_infligido' && x.figura === e.objetivo && x.origen === 'ataque');
          const fOtra = lector.figura(e.objetivo);
          const antesOtro = danoOtro ? danoOtro.pc_antes : pcEn(e.objetivo, k);
          const dadosOtra = Array.isArray(tirOtra?.dados) ? tirOtra.dados.map((d) => ({ ...d })) : [];
          normales.push([orden, {
            tipo: 'defensa',
            atacante: combatiente(ev.actor, pcAtacante, pcAtacante),
            defensor: combatiente(e.objetivo, antesOtro, danoOtro ? danoOtro.pc_despues : antesOtro),
            arma: ev.arma ?? null,
            ...conNombre,
            modalidad: ev.modalidad,
            dados_ataque: dadosAtaque.map((d) => ({ ...d })),
            dados_n: dadosOtra.length,
            dados: dadosOtra,
            golpes: e.golpes,
            escudos: e.escudos,
            escudos_tipo: fOtra && (fOtra.bando === 'heroe' || fOtra.bando === 'aliado') ? 'blanco' : 'negro',
            dano: e.dano,
            origen_dados: tirOtra?.origen ?? 'app',
            muere: colaOtra.some((x) => x.tipo === 'figura_muerta' && x.figura === e.objetivo),
            a_cero: colaOtra.some((x) => x.tipo === 'heroe_a_cero' && x.figura === e.objetivo),
          }]);
          orden += 1;
        }
        // 18/12/2026 (escena de la Ráfaga): reúne el ataque y todas las defensas cuando los datos están completos.
        const pmRafaga = datosRafaga(EV, i, ev.actor);
        const ataque = normales[0][1];
        const defensas = normales.slice(1).map(([, paso]) => paso);
        const rafagaValida = pmRafaga && ataque.dados.length > 0 && defensas.every((paso) =>
          (paso.dados.length > 0 || paso.defensor.defensa_dados === 0) &&
          paso.defensor.pc_antes != null && paso.defensor.pc_despues != null
        );
        if (rafagaValida) {
          poner(i, 1, {
            tipo: 'rafaga',
            habilidad: 'rafaga_arcana',
            grafico: 'escena.rafaga_arcana',
            atacante: {
              ...combatiente(ev.actor, pcAtacante, pcAtacante),
              pm_antes: pmRafaga.pm_antes,
              pm_despues: pmRafaga.pm_despues,
              pm_max: lector.figura(ev.actor)?.pm_max ?? null,
            },
            arma: ataque.arma,
            modalidad: ataque.modalidad,
            dados_n: ataque.dados_n,
            dados: ataque.dados,
            golpes: ataque.golpes,
            origen_dados: ataque.origen_dados,
            penalizaciones: ataque.penalizaciones,
            enemigos: defensas.map((paso) => ({
              figura: paso.defensor,
              dados_n: paso.dados_n,
              dados: paso.dados,
              escudos: paso.escudos,
              escudos_tipo: paso.escudos_tipo,
              dano: paso.dano,
              origen_dados: paso.origen_dados,
              muere: paso.muere,
              a_cero: paso.a_cero,
            })),
          });
        } else {
          for (const [o, p] of normales) poner(i, o, p);
        }
        break;
      }

      case 'hechizo_lanzado': {
        if (!enActivacion) grupo += 1;
        const recogidos = [];
        for (let k = i + 1; k < n && !esFronteraDeHechizo(EV[k]); k++) {
          const e = EV[k];
          if (esDelVinculo(e) || esDeLaGuarda(EV, k)) continue;
          if ((esCambioPc(e) && e.origen === 'hechizo') || (e.tipo === 'pm_cambiados' && e.motivo === 'hechizo')) {
            recogidos.push(e);
            if (esCambioPc(e)) consumido.add(k);
          }
        }
        const ids = (Array.isArray(ev.objetivos) ? ev.objetivos : []).filter((id) => typeof id === 'string' && lector.figura(id));
        const objetivos = ids.map((id) => {
          const mios = recogidos.filter((e) => esCambioPc(e) && e.figura === id);
          if (mios.length) return combatiente(id, mios[0].pc_antes, mios[mios.length - 1].pc_despues);
          const v = pcEn(id, i);
          return combatiente(id, v, v);
        });
        const pcL = pcEn(ev.actor, i);
        const suyos = ids.includes(ev.actor) ? [] : recogidos.filter((e) => esCambioPc(e) && e.figura === ev.actor);
        const lanzador = combatiente(ev.actor, pcL, suyos.at(-1)?.pc_despues ?? pcL); // Robar vida: quien lo lanza se cura
        const pm = recogidos.find((e) => e.tipo === 'pm_cambiados' && e.figura === ev.actor);
        if (pm) {
          lanzador.pm_antes = pm.pm_antes;
          lanzador.pm_despues = pm.pm_despues;
          const fl = lector.figura(ev.actor);
          lanzador.pm_max = fl?.pm_max ?? null;
        }
        const pasoHechizo = {
          tipo: 'hechizo',
          atacante: lanzador,
          defensor: objetivos.length ? objetivos[0] : null,
          objetivos,
          hechizo: ev.hechizo,
          nombre_hechizo: typeof lector.nombreHechizo === 'function' ? lector.nombreHechizo(ev.hechizo) : String(ev.hechizo),
          desde: ev.desde ?? null,
          dados: [],
        };
        const pergamino = lector.pergamino?.(ev.hechizo);
        if (pergamino) Object.assign(pasoHechizo, pergamino);
        if (ev.escuela != null) pasoHechizo.escuela = ev.escuela;
        else if (typeof lector.escuelaHechizo === 'function') pasoHechizo.escuela = lector.escuelaHechizo(ev.hechizo);
        if (ev.efecto != null) pasoHechizo.efecto = ev.efecto;
        else if (typeof lector.efectoHechizo === 'function') {
          const efectoVisual = lector.efectoHechizo(ev.hechizo);
          if (efectoVisual) pasoHechizo.efecto = efectoVisual;
        }
        if (ev.area != null) pasoHechizo.area = ev.area;
        else if (typeof lector.areaHechizo === 'function') pasoHechizo.area = lector.areaHechizo(ev.hechizo);
        // A3g: la tirada de resistencia del objetivo se enseña como su propio paso (dados, éxitos, daño que se reduce), como la defensa de un ataque
        const resis = typeof lector.resistenciaHechizo === 'function' ? lector.resistenciaHechizo(ev.hechizo) : null;
        const conResistencia = new Set();
        if (resis) {
          for (let k = i + 1; k < n && !esFronteraDeHechizo(EV[k]); k++) {
            if (EV[k].tipo === 'tirada' && ids.includes(EV[k].actor) && PARA_RESISTENCIA.has(EV[k].para)) conResistencia.add(EV[k].actor);
          }
        }
        if (conResistencia.size > 0) {
          // en el paso del lanzamiento la barra de PC de esos objetivos aún NO baja: baja en el paso de resistencia
          const sinBajar = (o) => (o && conResistencia.has(o.id) ? { ...o, pc_despues: o.pc_antes } : o);
          pasoHechizo.objetivos = pasoHechizo.objetivos.map(sinBajar);
          pasoHechizo.defensor = sinBajar(pasoHechizo.defensor);
          pasoHechizo.con_resistencia = true;
        }
        poner(i, 0, pasoHechizo);
        if (resis) {
          const listaExitos = Array.isArray(resis.exitos) ? resis.exitos : [5, 6];
          for (let k = i + 1; k < n && !esFronteraDeHechizo(EV[k]); k++) {
            const t = EV[k];
            if (t.tipo !== 'tirada' || !ids.includes(t.actor) || !PARA_RESISTENCIA.has(t.para)) continue;
            const dadosRes = Array.isArray(t.dados) ? t.dados.map((d) => ({ ...d })) : [];
            const exitos = dadosRes.filter((d) => listaExitos.includes(d.resultado)).length;
            const danoEv = recogidos.find((e) => e.tipo === 'dano_infligido' && e.figura === t.actor);
            const objetivo = objetivos.find((o) => o.id === t.actor) ?? combatiente(t.actor, pcEn(t.actor, i), pcEn(t.actor, i));
            let muere = false;
            for (let m = i + 1; m < n && !esFronteraDeHechizo(EV[m]); m++) if (EV[m].tipo === 'figura_muerta' && EV[m].figura === t.actor) muere = true;
            poner(i, 1, {
              tipo: 'resistencia',
              atacante: lanzador,
              defensor: objetivo,
              objetivos,
              hechizo: ev.hechizo,
              nombre_hechizo: pasoHechizo.nombre_hechizo,
              escuela: pasoHechizo.escuela ?? null,
              efecto: pasoHechizo.efecto ?? null,
              dados_n: dadosRes.length,
              dados: dadosRes,
              exitos_valores: listaExitos,
              exitos,
              resultado: resis.resultado ?? null,
              dano_base: typeof resis.cantidad === 'number' ? resis.cantidad : null,
              dano: danoEv ? danoEv.cantidad : 0,
              origen_dados: t.origen ?? 'app',
              muere,
            });
          }
        }
        break;
      }

      case 'dano_infligido':
      case 'pc_recuperados': {
        if (consumido.has(i)) break;
        if (ev.tipo === 'dano_infligido' && ev.fuente === 'avance') break; // lo enseña la escena de la bola
        const esDano = ev.tipo === 'dano_infligido' && (ORIGEN_DANO_SUELTO.has(ev.origen) || esDelVinculo(ev));
        const esCura = ev.tipo === 'pc_recuperados' && (ORIGEN_CURA_SUELTA.has(ev.origen) || esDeLaGuarda(EV, i));
        if (!esDano && !esCura) break;
        if (!enActivacion) grupo += 1;
        // 25/12/2026: si la cura salió de un dado rojo (Poción Curativa), se enseña el dado junto a lo recuperado.
        const previo = esCura ? EV[EV[i - 1]?.tipo === 'muerte_evitada' ? i - 2 : i - 1] : null;
        const rojos = previo?.tipo === 'tirada' && previo.actor === ev.figura
          ? (previo.dados ?? []).filter((d) => d?.dado === 'movimiento').map((d) => ({ ...d }))
          : [];
        poner(i, 0, {
          ...(rojos.length > 0 ? { dados: rojos } : {}),
          tipo: 'efecto',
          atacante: null,
          defensor: combatiente(ev.figura, ev.pc_antes, ev.pc_despues),
          origen: ev.origen,
          fuente: ev.fuente ?? null,
          ...(esDelVinculo(ev) || esDeLaGuarda(EV, i) ? { causa: lector.nombreHechizo?.(ev.fuente ?? EV[i - 1].objeto) ?? null } : {}),
          cantidad: ev.cantidad,
          signo: esDano ? 'dano' : 'curacion',
        });
        break;
      }

      default:
        break;
    }
  }

  salida.sort((a, b) => (a.pos - b.pos) || (a.orden - b.orden));
  // `suceso`: a qué altura de los sucesos está cada paso (lo usa el mapa que avanza jugada a jugada, mapa_vivo.js).
  return salida.map((s) => (opciones.conSuceso ? { ...s.paso, suceso: s.pos } : s.paso));
}
