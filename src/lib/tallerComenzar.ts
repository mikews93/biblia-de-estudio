// Con qué pasaje empezar un mensaje del Taller (Mike, 2026-12-28, «Arranque nuevo completo»). Del 18 al 28 de diciembre,
// 10 de 24 mensajes se quedaron en el paso 1 sin pasaje: el «+» creaba un mensaje vacío y dejaba a la persona frente a
// un buscador en blanco. Ahora el mensaje nace cuando ya tiene pasaje, y estas sugerencias se eligen de un toque.
import { verseOfTheDay } from './daily';
import type { Pasaje, Tipo } from './taller';

export type Sugerido = { pasaje: Pasaje; motivo: string };

/** Pasajes probados para cada tipo de mensaje, que dan para una idea clara. */
const CLASICOS: Record<Tipo, Pasaje[]> = {
  reflexion: [
    { book: 'psa', chapter: 23 },
    { book: 'mat', chapter: 11, from: 28, to: 30 },
    { book: 'lam', chapter: 3, from: 21, to: 26 },
  ],
  encuentro: [
    { book: 'luk', chapter: 15, from: 11, to: 32 },
    { book: 'jhn', chapter: 4, from: 1, to: 26 },
    { book: 'mrk', chapter: 4, from: 35, to: 41 },
  ],
  sermon: [
    { book: 'luk', chapter: 15, from: 11, to: 32 },
    { book: 'rom', chapter: 8, from: 28, to: 39 },
    { book: 'jhn', chapter: 3, from: 1, to: 21 },
  ],
};

const igual = (a: Pasaje, b: Pasaje) => a.book === b.book && a.chapter === b.chapter && a.from === b.from && a.to === b.to;
const mismoCapitulo = (a: Pasaje, b: Pasaje) => a.book === b.book && a.chapter === b.chapter;

/**
 * Hasta cinco pasajes para empezar: el capítulo que la persona venía leyendo, el versículo del día (con su contexto
 * cercano, para que dé para un mensaje) y los clásicos del tipo, sin repetir capítulo.
 */
export function sugerencias(tipo: Tipo, ultima: { book: string; chapter: number } | null, fecha = new Date()): Sugerido[] {
  const lista: Sugerido[] = [];
  const poner = (pasaje: Pasaje, motivo: string) => {
    if (!lista.some((s) => igual(s.pasaje, pasaje) || mismoCapitulo(s.pasaje, pasaje))) lista.push({ pasaje, motivo });
  };
  if (ultima) poner({ book: ultima.book, chapter: ultima.chapter }, 'Lo que venías leyendo');
  const v = verseOfTheDay(fecha);
  poner({ book: v.book, chapter: v.chapter, from: Math.max(1, v.verse - 2), to: v.verse + 2 }, 'Alrededor del versículo de hoy');
  for (const p of CLASICOS[tipo]) poner(p, 'Da para una idea clara');
  return lista.slice(0, 5);
}
