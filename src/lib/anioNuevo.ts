/**
 * El saludo de Año Nuevo de Zarza (Mike, 2026-12-24: «un banner para este fin de año, del 30 hasta los primeros días de
 * enero, para ver el plan de iniciar con la Biblia, desearles feliz año nuevo y que hagan lo de los propósitos»). La
 * tarjeta de Hoy sale del 30 de diciembre al 7 de enero, en la fecha del aparato. Puro, para probarlo sin React.
 */
export const ANIO_NUEVO = {
  cita: 'Isaías 43:19',
  version: 'RV1909',
  versiculo: 'He aquí que yo hago cosa nueva: presto saldrá a luz: ¿no la sabréis?',
  /** El plan que invita a empezar: toda la Biblia en el orden de la historia, desde el 1 de enero (planesCatalogo.ts). */
  plan: 'biblia-anio',
} as const;

/** Último día de enero en que sale la tarjeta. */
export const ULTIMO_DIA_ENERO = 7;

/** El año que empieza si hoy toca enseñar la tarjeta (del 30 de diciembre al 7 de enero); si no, null. */
export function anioNuevoEnHoy(hoy = new Date()): number | null {
  const mes = hoy.getMonth();
  const dia = hoy.getDate();
  if (mes === 11 && dia >= 30) return hoy.getFullYear() + 1;
  if (mes === 0 && dia <= ULTIMO_DIA_ENERO) return hoy.getFullYear();
  return null;
}

/** «Feliz año nuevo» hasta el 1 de enero; después, ya empezado, «Feliz {año}». */
export const yaEmpezo = (hoy = new Date()) => hoy.getMonth() === 0 && hoy.getDate() > 1;
