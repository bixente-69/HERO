// ajustes_monstruos.js — dados de más o de menos que la misión da a sus monstruos (26/12/2026). `mision.ajustes_monstruos` vale también
// para los que aún no han llegado: errantes, refuerzos e invocados. Va suelto para no crear una carga circular con momentos.js.
export function aplicarAjuste(figura, ajuste) {
  if (figura?.bando !== 'monstruo' || (ajuste.todos !== true && figura.ref !== ajuste.ref)) return false;
  if (typeof ajuste.defensa === 'number') figura.defensa_dados = (figura.defensa_dados ?? 0) + ajuste.defensa;
  if (typeof ajuste.ataque === 'number') figura.ataque_dados = (figura.ataque_dados ?? 0) + ajuste.ataque;
  return true;
}

export function ajustarRecienLlegado(estado, figura) {
  for (const ajuste of estado.mision?.ajustes_monstruos ?? []) aplicarAjuste(figura, ajuste);
  return figura;
}
