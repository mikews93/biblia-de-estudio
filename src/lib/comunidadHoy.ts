// Hoy en Comunidad (api/comunidades.ts comunidadHoy): la pregunta de Zarza para responder de un toque y números de
// toda la comunidad que no son de nadie (Mike, 2026-12-15). Las frases van aquí, puras, para probarlas.

import { api } from './comunidad';
import type { Publicacion } from './social';

export type NumerosComunidad = {
  /** Personas (aparatos o cuentas) que leyeron hoy un capítulo. */
  leyeron: number;
  /** El capítulo que más personas leyeron hoy (si fueron 2 o más). */
  capitulo: { libro: string; capitulo: number; nombre: string; n: number } | null;
  /** Oraciones de la comunidad en 7 días: «Oré» y «Estoy orando». */
  oraron: number;
  /** Cuentas que terminaron hoy el devocional. */
  devocionales: number;
};
export type ComunidadHoy = {
  zarza: Publicacion | null;
  /** Si esta cuenta ya respondió esa pregunta: entonces la tarjeta no vuelve a salir por ella. */
  respondi?: boolean;
  numeros: NumerosComunidad;
  ayudaste: number;
};

export const comunidadHoy = () => api<ComunidadHoy>('comunidadHoy');

/** Debajo de esto un número no dice «hay gente»: mejor no decirlo. */
export const MINIMO = 3;

/**
 * Las cifras de la comunidad que valen la pena hoy, cortas (Mike, 2026-12-15: «demasiado texto»): un número grande y
 * dos o tres palabras. Ninguna es de nadie y ninguna sale con menos de 3.
 */
export function cifrasComunidad(n: NumerosComunidad): { valor: number; texto: string }[] {
  const out: { valor: number; texto: string }[] = [];
  if (n.leyeron >= MINIMO) out.push({ valor: n.leyeron, texto: 'leyeron hoy' });
  if (n.devocionales >= MINIMO) out.push({ valor: n.devocionales, texto: 'devocionales hoy' });
  if (n.oraron >= MINIMO) out.push({ valor: n.oraron, texto: 'oraciones esta semana' });
  return out;
}

/** Lo que solo ve quien compartió: a cuántas personas les habló esta semana. */
export const fraseAyudaste = (personas: number) =>
  personas <= 0 ? null : personas === 1 ? 'Lo que compartiste le habló a una persona' : `Lo que compartiste le habló a ${personas} personas`;
