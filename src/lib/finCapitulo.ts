// El final del capítulo muestra una sola sugerencia para quedarse un momento con lo leído (src/components/ChapterEnd.tsx).
// Aquí se decide cuál, sin React, para poder probarlo: la pregunta del reto si hay un plan de temporada, si no un hallazgo
// de «Descubrir» (antes, la invitación a los avisos si no están activos), si no los sermones clásicos, si no los lugares en el mapa, y si no leerlo con alguien.
// Lo que la persona cierra con ✕ no vuelve en ese capítulo y deja su lugar a la siguiente; el reto no se cierra.

export type Sugerencia = 'reto' | 'avisos' | 'hallazgo' | 'sermones' | 'mapa' | 'juntos';

// «avisos» (activar los avisos con un toque) va justo después del reto: es lo que más ayuda a volver mañana, y sale
// solo mientras no estén activos y la persona no haya dicho «Ahora no» (src/lib/avisos.ts tocaInvitarLeer).
export const ORDEN: Sugerencia[] = ['reto', 'avisos', 'hallazgo', 'sermones', 'mapa', 'juntos'];

/** Las que se pueden cerrar con ✕. */
export const cerrable = (s: Sugerencia) => s !== 'reto';

/** Lo que se guarda al cerrar una sugerencia en un capítulo: «sermones:gen.5». */
export const claveCerrada = (s: Sugerencia, libro: string, capitulo: number) => `${s}:${libro}.${capitulo}`;

/** La sugerencia de este capítulo, o null si no queda ninguna. */
export function elegirSugerencia(
  hay: Partial<Record<Sugerencia, boolean>>,
  libro: string,
  capitulo: number,
  cerradas: readonly string[],
): Sugerencia | null {
  return ORDEN.find((s) => hay[s] && !(cerrable(s) && cerradas.includes(claveCerrada(s, libro, capitulo)))) ?? null;
}
