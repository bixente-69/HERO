// mapa_vivo.js — «Todo en pantalla»: el tablero tal como va en cada paso del turno de Zargon.
// El motor resuelve el turno entero de una vez y el estado ya es el FINAL. Aquí se parte del mapa de ANTES y se le van aplicando los
// sucesos anteriores al paso que se enseña: dónde está cada figura, cuánto Cuerpo le queda y quién ha caído.
// Módulo PURO: sin DOM, sin motor. Lo que no se pueda deducir (niebla, puertas…) se pone al día al acabar los pasos.

/** El mapa con los sucesos ya vistos. `despues` solo se usa para saber cómo es una figura que aparece a mitad del turno. */
export function mapaTrasSucesos(antes, eventos, despues = null) {
  if (!antes) return antes;
  const figuras = new Map((antes.figuras ?? []).map((f) => [f.id, { ...f }]));
  const poner = (id, datos) => { const f = figuras.get(id); if (f) Object.assign(f, datos); };
  for (const ev of eventos ?? []) {
    switch (ev?.tipo) {
      case 'movimiento_realizado': if (ev.hasta) poner(ev.actor, { pos: ev.hasta }); break;
      case 'figura_empujada':
      case 'traslado_por_tirada':
      case 'figura_reubicada': if (ev.hasta) poner(ev.figura, { pos: ev.hasta }); break;
      case 'dano_infligido':
      case 'pc_recuperados': if (ev.pc_despues != null) poner(ev.figura, { pc: ev.pc_despues }); break;
      case 'figura_muerta':
      case 'figura_retirada': figuras.delete(ev.figura); break;
      case 'heroe_entra':
        if (!figuras.has(ev.heroe)) { const f = (despues?.figuras ?? []).find((x) => x.id === ev.heroe); if (f) figuras.set(f.id, { ...f }); }
        if (ev.pos) poner(ev.heroe, { pos: ev.pos });
        break;
      case 'figura_corregida':
        if (ev.sobre?.clase === 'figura') poner(ev.sobre.id, Object.fromEntries(['pc', 'pos'].filter((k) => ev.cambios?.[k] != null).map((k) => [k, ev.cambios[k]])));
        break;
      case 'heroe_sale': figuras.delete(ev.heroe); break;
      case 'monstruo_aparece': {
        const nueva = (despues?.figuras ?? []).find((f) => f.id === ev.monstruo);
        if (nueva && !figuras.has(ev.monstruo)) figuras.set(ev.monstruo, { ...nueva, pos: ev.pos ?? nueva.pos, pc: nueva.pc_max ?? nueva.pc });
        break;
      }
      default: break;
    }
  }
  return { ...antes, figuras: [...figuras.values()] };
}
