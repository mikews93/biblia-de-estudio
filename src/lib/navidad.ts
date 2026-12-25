/**
 * El saludo de Navidad de Zarza (Mike, 2026-12-23: un post para redes, un correo y «un banner en la app»). La tarjeta
 * de Hoy sale el 24 y el 25 de diciembre (el 26 ya va la de Año Nuevo, src/lib/anioNuevo.ts), en la fecha del aparato; el correo, el 25 (api/_correoEspecial.ts). Puro,
 * para probarlo sin React.
 */
export const NAVIDAD = {
  cita: 'Lucas 2:11',
  version: 'RV1909',
  versiculo: 'Os ha nacido hoy, en la ciudad de David, un Salvador, que es CRISTO el Señor.',
  libro: 'luk',
  capitulo: 2,
} as const;

/** El año de la Navidad si hoy toca enseñar la tarjeta (24 o 25 de diciembre); si no, null. */
export function navidadEnHoy(hoy = new Date()): number | null {
  return hoy.getMonth() === 11 && hoy.getDate() >= 24 && hoy.getDate() <= 25 ? hoy.getFullYear() : null;
}
