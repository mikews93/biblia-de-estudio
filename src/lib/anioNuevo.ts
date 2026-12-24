/**
 * El saludo de Año Nuevo de Zarza (Mike, 2026-12-24: «un banner para este fin de año, del 30 hasta los primeros días de
 * enero, para ver el plan de iniciar con la Biblia, desearles feliz año nuevo y que hagan lo de los propósitos»). La
 * tarjeta de Hoy sale del 26 de diciembre (Mike: «para darle tiempo a la gente, son días de fiesta»; la de Navidad
 * termina el 25) al 7 de enero, en la fecha del aparato. Puro, para probarlo sin React.
 */
export const ANIO_NUEVO = {
  cita: 'Isaías 43:19',
  version: 'RV1909',
  versiculo: 'He aquí que yo hago cosa nueva: presto saldrá a luz: ¿no la sabréis?',
  /** El plan que invita a empezar: toda la Biblia en el orden de la historia, desde el 1 de enero (planesCatalogo.ts). */
  plan: 'biblia-anio',
} as const;

/** Primer día de diciembre en que sale la tarjeta. */
export const PRIMER_DIA_DICIEMBRE = 26;
/** Último día de enero en que sale la tarjeta. */
export const ULTIMO_DIA_ENERO = 7;

/** El año que empieza si hoy toca enseñar la tarjeta (del 26 de diciembre al 7 de enero); si no, null. */
export function anioNuevoEnHoy(hoy = new Date()): number | null {
  const mes = hoy.getMonth();
  const dia = hoy.getDate();
  if (mes === 11 && dia >= PRIMER_DIA_DICIEMBRE) return hoy.getFullYear() + 1;
  if (mes === 0 && dia <= ULTIMO_DIA_ENERO) return hoy.getFullYear();
  return null;
}

/**
 * El saludo según el día: del 26 al 30 de diciembre todavía no es año nuevo («Ya casi es {año}»); el 31 y el 1 de
 * enero, «Feliz año nuevo»; desde el 2 de enero, ya empezado, «Feliz {año}».
 */
export function momentoAnioNuevo(hoy = new Date()): 'vispera' | 'ano-nuevo' | 'empezado' {
  if (hoy.getMonth() === 11) return hoy.getDate() === 31 ? 'ano-nuevo' : 'vispera';
  return hoy.getDate() <= 1 ? 'ano-nuevo' : 'empezado';
}
