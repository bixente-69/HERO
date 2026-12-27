// antes_de_tirar.js — primero la escena, luego los dados (27/12/2026). Con «Tablero y tiro yo», cuando un suceso acaba en una tirada
// (la gárgola que ataca, el río helado), la historia se enseña antes de abrir la ventana de los dados; al darlos se ve solo el resultado.
// Módulo PURO: sin DOM, sin motor. Lo usa partida.js con los eventos que aún no se han contado.

const esHistoria = (e) => (e?.tipo === 'momento' && e.titulo != null)
  || (e?.tipo === 'monstruo_aparece' && e.motivo === 'errante')
  || (e?.tipo === 'texto_zona' && (e.nota === 'monstruo_errante' || e.nota === 'objeto_perdido'));
const tieneResultado = (m) => (m.efectos ?? []).some((x) => x?.tipo === 'azar' || x?.tipo === 'ofrecer_botin');
const claveDe = (s) => `${s.id ?? ''}|${s.titulo}|${s.texto ?? ''}`;

/** Dónde empieza lo que está a medias (o -1) y se cuenta entero después: un ataque o una trampa sin sus dados, o una pregunta aún sin abrir. */
function loAbierto(eventos) {
  const ataque = eventos.findLastIndex((e) => e?.tipo === 'ataque_declarado');
  const trampa = eventos.findLastIndex((e) => e?.tipo === 'trampa_activada');
  const resto = (k) => eventos.slice(k);
  const abiertos = [
    ataque >= 0 && !resto(ataque).some((e) => e?.tipo === 'ataque_resuelto') ? ataque : -1,
    trampa >= 0 && resto(trampa).findLastIndex((e) => e?.tipo === 'tirada_pedida' && String(e.para).startsWith('trampa'))
      > resto(trampa).findLastIndex((e) => e?.tipo === 'tirada') ? trampa : -1,
    eventos.findIndex((e) => e?.tipo === 'momento' && (e.efectos ?? []).some((x) => x?.tipo === 'ofrecer_botin')),
  ].filter((k) => k >= 0);
  return abiertos.length ? Math.min(...abiertos) : -1;
}

/** El suceso cuya historia ya se enseñó antes de tirar: ahora solo su resultado. Devuelve { eventos, contado }. */
export function quitarYaContado(eventos, contado) {
  if (!contado) return { eventos, contado: null };
  const i = eventos.findIndex((e) => e?.tipo === 'momento' && contado.id != null && e.id === contado.id);
  if (i < 0) return { eventos, contado };
  const ev = eventos[i];
  const base = contado.texto ?? '';
  const resto = String(ev.texto ?? '').startsWith(base) ? String(ev.texto ?? '').slice(base.length).trim() : String(ev.texto ?? '');
  const danos = (ev.efectos ?? []).filter((x) => x?.tipo === 'dano');
  const sinDano = danos.length > 0 && danos.every((x) => !(x.cantidad > 0)) ? 'Esta vez no perdéis ningún punto.' : '';
  // El daño de Cuerpo ya tiene su propia escena; el de Mente no.
  const mente = danos.filter((x) => x.cifra === 'mente' && x.cantidad > 0).map((x) => `{heroe:${x.figura}} pierde ${x.cantidad} de Mente.`).join(' ');
  const texto = resto || sinDano || mente;
  const queda = texto !== '' || tieneResultado(ev);
  const copia = [...eventos];
  copia[i] = queda ? { ...ev, texto, ...(contado.conMesa ? { mesa: null } : {}) } : { ...ev, titulo: null };
  return { eventos: copia, contado: null };
}

/**
 * Hay una tirada pendiente de la mesa: qué se enseña ya (`antes`) y qué espera a los dados (`despues`).
 * `estado`: el de la partida, con el pendiente. `contado`: lo que devolvió la llamada anterior (o null).
 */
export function partirAntesDeTirar(eventos, estado, contado = null) {
  const abierto = loAbierto(eventos);
  const contables = abierto >= 0 ? eventos.slice(0, abierto) : eventos;
  const corte = contables.findLastIndex(esHistoria) + 1;
  const p = estado?.pendiente;
  if (p?.para === 'suceso' && abierto < 0) {
    const ctx = p.contexto ?? {};
    const m = (estado.mision?.momentos ?? []).find((x) => x?.id != null && x.id === ctx.momento) ?? { titulo: ctx.titulo, texto: ctx.texto };
    if (m.titulo && m.texto) {
      if (contado && contado.clave === claveDe(m)) return { antes: eventos.slice(0, corte), despues: eventos.slice(corte), contado };
      const conMesa = m.mesa != null && !tieneResultado(m); // con un resultado por ver, el aviso de la mesa va con él
      const historia = {
        tipo: 'momento', id: m.id ?? 'suceso', titulo: m.titulo, texto: m.texto, mesa: conMesa ? m.mesa : null,
        ...(conMesa && m.solo_mesa === true ? { solo_mesa: true } : {}), ...(conMesa && m.mesa_hace ? { mesa_hace: m.mesa_hace } : {}),
        imagen: m.imagen ?? null, efectos: [], dados: [],
      };
      return { antes: [...eventos, historia], despues: [], contado: { clave: claveDe(m), id: m.id ?? null, texto: m.texto, conMesa } };
    }
  }
  return { antes: eventos.slice(0, corte), despues: eventos.slice(corte), contado };
}
