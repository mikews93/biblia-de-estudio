// «Deslizar lo de hoy» (src/app/comunidades/deslizar.tsx): qué publicaciones entran y cuántas hay nuevas.
// La idea viene de las apps que dejan deslizar versículos como videos: primero lo nuevo de las personas que conoces y,
// cuando se acaba, no hay un «ya estás al día» (Mike, 2026-12-18): sigue, al azar, lo de antes de tus amigos y de Zarza.

import { type ImageLook, lookDeDatos } from './compartir';
import { FONDOS, LETRAS } from './fondos';
import type { Publicacion } from './social';

/** Cuántos días hacia atrás mira el deslizar: lo de «hoy» con un poco de margen, nunca el muro entero. */
export const DIAS_DESLIZAR = 3;
/** Tope de pantallas por vez, aunque los amigos hayan compartido mucho. */
export const MAX_DESLIZAR = 30;

/** Lo de los demás (no lo mío) con algo que mostrar. El aviso fijado arriba del muro no entra en el deslizar: si
 * contara, el aviso de «nuevas» nunca se iría. */
const deslizable = (p: Publicacion) =>
  !p.mia &&
  !p.datos.fijado &&
  (p.tipo === 'lectura' ? Boolean(p.libro && (p.datos.capitulos?.length || p.capitulo)) : Boolean(p.cita || p.texto || p.datos.medios?.length));

/** Lo que se puede deslizar primero: lo de estos días, del más nuevo al más viejo. */
export function paraDeslizar(posts: Publicacion[], ahora = Date.now()): Publicacion[] {
  const limite = ahora - DIAS_DESLIZAR * 86_400_000;
  return posts
    .filter((p) => deslizable(p) && Date.parse(p.actualizado) > limite)
    .sort((a, b) => Date.parse(b.actualizado) - Date.parse(a.actualizado))
    .slice(0, MAX_DESLIZAR);
}

/** Lo de antes (más viejo que los días del deslizar) de amigos y de Zarza, para seguir cuando se acaba lo nuevo. */
export function deAntes(posts: Publicacion[], ahora = Date.now()): Publicacion[] {
  const limite = ahora - DIAS_DESLIZAR * 86_400_000;
  const vistos = new Set<string>();
  return posts.filter((p) => deslizable(p) && Date.parse(p.actualizado) <= limite && !vistos.has(p.id) && vistos.add(p.id));
}

/**
 * Otra vuelta de lo de antes para que el deslizar no se acabe: la misma mezcla, pero sin empezar por lo que acaba de
 * salir (ni la misma publicación seguida al unir las vueltas).
 */
export function otraVuelta(vuelta: Publicacion[], anterior: Publicacion | undefined): Publicacion[] {
  if (!anterior || vuelta.length < 2 || vuelta[0].id !== anterior.id) return vuelta;
  return [...vuelta.slice(1), vuelta[0]];
}

/** Los fondos dibujados de «compartir como imagen» (Amanecer, Montes, Mar…), los mismos de las imágenes del muro. */
const ILUSTRADOS = FONDOS.filter((f) => f.grupo === 'ilustracion');

/**
 * Cómo se ve cada pantalla: la imagen compartida conserva su propio fondo y letra; lo demás recibe uno de los
 * fondos dibujados, siempre el mismo para la misma publicación (sale de su id), para que no cambie al volver.
 */
export function aspectoDe(p: Publicacion): ImageLook {
  if (p.tipo === 'imagen' && p.datos.estilo) return lookDeDatos(p.datos);
  let h = 0;
  for (const c of p.id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return { fondo: ILUSTRADOS[h % ILUSTRADOS.length], letra: LETRAS[0] };
}

/**
 * Lo ya visto, como el anillo gris de las historias: una publicación cuenta como vista con la versión que se vio
 * (si alguien la edita o vuelve a leer, `actualizado` cambia y vuelve a ser nueva).
 */
export const claveVista = (p: Publicacion) => `${p.id}@${p.actualizado}`;

/** Primero lo que falta por ver (del más nuevo al más viejo), después lo ya visto, para repasarlo si se quiere. */
export function ordenParaVer(posts: Publicacion[], vistas: ReadonlySet<string>): Publicacion[] {
  return [...posts.filter((p) => !vistas.has(claveVista(p))), ...posts.filter((p) => vistas.has(claveVista(p)))];
}

/**
 * Lo de estos días partido en lo que falta por ver y lo ya visto. Lo ya visto no abre el deslizar (Mike, 2026-12-20:
 * «siempre sale la misma del día de hoy»): pasa a la mezcla de lo de antes, para que cada vez que se entra se vea
 * algo nuevo.
 */
export function partirPorVistas(posts: Publicacion[], vistas: ReadonlySet<string>) {
  return { nuevas: posts.filter((p) => !vistas.has(claveVista(p))), vistas: posts.filter((p) => vistas.has(claveVista(p))) };
}

export const cuantasSinVer = (posts: Publicacion[], vistas: ReadonlySet<string>) => posts.filter((p) => !vistas.has(claveVista(p))).length;
