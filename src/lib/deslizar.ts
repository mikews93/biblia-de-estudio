// «Deslizar lo de hoy» (src/app/comunidades/deslizar.tsx): qué publicaciones entran y cuántas hay nuevas.
// La idea viene de las apps que dejan deslizar versículos como videos, pero sin sus fallas:
// el feed es corto y se acaba, es de personas que conoces y cada versículo lleva a su capítulo.

import type { Publicacion } from './social';

/** Cuántos días hacia atrás mira el deslizar: lo de «hoy» con un poco de margen, nunca el muro entero. */
export const DIAS_DESLIZAR = 3;
/** Tope de pantallas por vez, aunque los amigos hayan compartido mucho. */
export const MAX_DESLIZAR = 30;

/** Lo que se puede deslizar: lo de los demás (no lo mío), con algo que mostrar, del más nuevo al más viejo. */
export function paraDeslizar(posts: Publicacion[], ahora = Date.now()): Publicacion[] {
  const limite = ahora - DIAS_DESLIZAR * 86_400_000;
  return posts
    .filter((p) => !p.mia && Date.parse(p.actualizado) > limite)
    .filter((p) => (p.tipo === 'lectura' ? Boolean(p.libro && (p.datos.capitulos?.length || p.capitulo)) : Boolean(p.cita || p.texto)))
    .sort((a, b) => Date.parse(b.actualizado) - Date.parse(a.actualizado))
    .slice(0, MAX_DESLIZAR);
}
