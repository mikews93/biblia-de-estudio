// El final del capítulo muestra una sola sugerencia para quedarse un momento con lo leído (src/components/ChapterEnd.tsx).
// Aquí se decide cuál, sin React, para poder probarlo: la pregunta del reto si hay un plan de temporada, si no un hallazgo
// de «Descubrir» (antes, la invitación a los avisos si no están activos), si no los sermones clásicos, si no los lugares en el mapa, y si no leerlo con alguien.
// Lo que la persona cierra con ✕ no vuelve en ese capítulo y deja su lugar a la siguiente; el reto no se cierra.

export type Sugerencia = 'reto' | 'app' | 'avisos' | 'pregunta' | 'hallazgo' | 'rara' | 'sermones' | 'mapa' | 'juntos';

// «avisos» (activar los avisos con un toque) va justo después del reto: es lo que más ayuda a volver mañana, y sale
// solo mientras no estén activos y la persona no haya dicho «Ahora no» (src/lib/avisos.ts tocaInvitarLeer).
// «app» (instalar Zarza) solo existe en la web, mientras no esté instalada ni se haya cerrado hace poco
// (src/lib/invitarApp.ts): va antes que los avisos porque la app ya trae los suyos y retiene mucho más (D1 Android 42 %
// contra 1,4 % en la web, 11-16 dic 2026).
// «pregunta» (hilo de la psicología de los retos, 2026-12-19): un toque sobre qué dejó el capítulo y, si quiere, una
// línea que abre lo que escribieron quienes lo leyeron (src/components/MuroCandado.tsx). Va antes del hallazgo porque
// es lo único que pide algo de la persona, y en los retos fue lo que más gente completó; se cierra con ✕ como las demás.
// «rara» (Lo que casi nadie nota, PR #276, integrado el 2026-12-20): una palabra del original que sale solo 2 o 3 veces en
// toda la Biblia. Va junto al hallazgo porque es de la misma familia («¿te diste cuenta?»); 989 de 1.189 capítulos tienen
// una. No suma otra tarjeta ni otro chip: si no sale aquí, está en la hoja «Más» (Mike: ya hay muchas opciones abajo).
export const ORDEN: Sugerencia[] = ['reto', 'app', 'avisos', 'pregunta', 'hallazgo', 'rara', 'sermones', 'mapa', 'juntos'];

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
