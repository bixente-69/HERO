// ¿La app aplica esta pieza SOLA o es solo texto para la mesa? La regla es un DATO del catálogo (`_meta.aplicacion_en_app`), no código:
//   { aplica_sola_si_alguno: [{ ruta: 'dano.pc_fijo', mayor_que: 0 }, …], frase_si: '…', frase_no: '…' }
// Devuelve { aplica: boolean, frase } o null si el catálogo no declara regla.
export function aplicacionEnApp(regla, valores) {
  if (!regla || typeof regla !== 'object' || !Array.isArray(regla.aplica_sola_si_alguno)) return null;
  const aplica = regla.aplica_sola_si_alguno.some((c) => {
    const n = Number(valores?.[c?.ruta]);
    return Number.isFinite(n) && n > (Number.isFinite(Number(c?.mayor_que)) ? Number(c.mayor_que) : 0);
  });
  const frase = aplica ? regla.frase_si : regla.frase_no;
  return typeof frase === 'string' && frase ? { aplica, frase } : null;
}
