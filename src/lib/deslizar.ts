// «Deslizar lo de hoy» (src/app/comunidades/deslizar.tsx): qué publicaciones entran y cuántas hay nuevas.
// La idea viene de las apps que dejan deslizar versículos como videos, pero sin sus fallas:
// el feed es corto y se acaba, es de personas que conoces y cada versículo lleva a su capítulo.

import { type ImageLook, lookDeDatos } from './compartir';
import { FONDOS, LETRAS } from './fondos';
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
    .filter((p) => (p.tipo === 'lectura' ? Boolean(p.libro && (p.datos.capitulos?.length || p.capitulo)) : Boolean(p.cita || p.texto || p.datos.medios?.length)))
    .sort((a, b) => Date.parse(b.actualizado) - Date.parse(a.actualizado))
    .slice(0, MAX_DESLIZAR);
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
 * Cuánto se queda una pantalla antes de pasar sola, como las historias de Instagram: lo bastante para leerla con
 * calma (unas 15 letras por segundo) y nunca menos de 6 s ni más de 15 s. Un carrusel deja 4 s por imagen. El video
 * no usa esto: pasa cuando termina.
 */
export function duracionDe(p: Publicacion): number {
  if (p.tipo === 'carrusel') return Math.min(20_000, Math.max(6_000, (p.datos.medios?.length ?? 1) * 4_000));
  const letras = (p.texto ?? '').length + (p.cita ?? '').length;
  return Math.round(Math.min(15_000, Math.max(6_000, 3_000 + letras * 65)));
}

/** Tocar a la izquierda (el primer tercio) vuelve; en el resto, sigue. */
export const pasoDelToque = (x: number, ancho: number): 1 | -1 => (x < ancho / 3 ? -1 : 1);

/**
 * Lo ya visto, como el anillo gris de las historias: una publicación cuenta como vista con la versión que se vio
 * (si alguien la edita o vuelve a leer, `actualizado` cambia y vuelve a ser nueva).
 */
export const claveVista = (p: Publicacion) => `${p.id}@${p.actualizado}`;

/** Primero lo que falta por ver (del más nuevo al más viejo), después lo ya visto, para repasarlo si se quiere. */
export function ordenParaVer(posts: Publicacion[], vistas: ReadonlySet<string>): Publicacion[] {
  return [...posts.filter((p) => !vistas.has(claveVista(p))), ...posts.filter((p) => vistas.has(claveVista(p)))];
}

export const cuantasSinVer = (posts: Publicacion[], vistas: ReadonlySet<string>) => posts.filter((p) => !vistas.has(claveVista(p))).length;
