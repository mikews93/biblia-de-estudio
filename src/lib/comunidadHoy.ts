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
export type ComunidadHoy = { zarza: Publicacion | null; numeros: NumerosComunidad; ayudaste: number };

export const comunidadHoy = () => api<ComunidadHoy>('comunidadHoy');

/** Debajo de esto un número no dice «hay gente»: mejor no decirlo. */
export const MINIMO = 3;

/** Las frases de la comunidad que valen la pena hoy (cada una con un número que no es de nadie). */
export function frasesComunidad(n: NumerosComunidad): string[] {
  const out: string[] = [];
  if (n.leyeron >= MINIMO) {
    const cap = n.capitulo && n.capitulo.n >= 2 ? `, ${n.capitulo.n} de ellas ${n.capitulo.nombre} ${n.capitulo.capitulo}` : '';
    out.push(`Hoy ${n.leyeron} personas leyeron la Biblia en Zarza${cap}.`);
  }
  if (n.devocionales >= MINIMO) out.push(`${n.devocionales} personas ya hicieron el devocional de hoy.`);
  if (n.oraron >= MINIMO) out.push(`Esta semana la comunidad oró ${n.oraron} veces por otros.`);
  return out;
}

/** Lo que solo ve quien compartió: a cuántas personas les habló esta semana. */
export const fraseAyudaste = (personas: number) =>
  personas <= 0 ? null : personas === 1 ? 'Esta semana lo que compartiste le habló a una persona.' : `Esta semana lo que compartiste le habló a ${personas} personas.`;
