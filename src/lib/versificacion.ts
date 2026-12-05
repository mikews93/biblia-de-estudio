// La RV1909 numera algunos capítulos como la Biblia hebrea; las demás versiones de la app (NBLA, NVI, PDT, RVG…)
// numeran como las Biblias en inglés. La IA trabaja con la RV1909, así que cuando escribe ⟪Job 40:10⟫ (Behemot en la
// RV1909) en otra versión hay que abrir Job 40:15: si no, sale otro versículo («Adórnate ahora de majestad…»).
// Los tramos salen de comparar versículo a versículo public/data/text/rv1909 con rvg (misma traducción, la otra
// numeración); ver src/lib/versificacion.test.ts.

/** [libro, capítulo RV1909, desde, hasta, capítulo en las demás, cuánto se suma al versículo]. */
type Tramo = [string, number, number, number, number, number];

const TRAMOS: Tramo[] = [
  ['num', 13, 1, 1, 12, 15], // 13:1 → 12:16
  ['num', 13, 2, 33, 13, -1],
  ['num', 30, 1, 1, 29, 39], // 30:1 → 29:40
  ['num', 30, 2, 16, 30, -1],
  ['1sa', 24, 1, 1, 23, 28], // 24:1 → 23:29
  ['1sa', 24, 2, 23, 24, -1],
  ['2ch', 33, 10, 24, 33, 1],
  ['job', 39, 1, 3, 38, 38], // 39:1-3 → 38:39-41
  ['job', 39, 4, 30, 39, -3],
  ['job', 40, 1, 19, 40, 5], // 40:10 (Behemot) → 40:15
  ['hos', 12, 1, 1, 11, 11], // 12:1 → 11:12
  ['hos', 12, 2, 15, 12, -1],
  ['jon', 2, 1, 1, 1, 16], // 2:1 → 1:17
  ['jon', 2, 2, 11, 2, -1],
  ['2co', 13, 13, 13, 13, 1],
];

export type Lugar = { chapter: number; verse: number };

/** Dónde está en las demás versiones el versículo que la RV1909 numera así. */
export function desdeRV1909(book: string, chapter: number, verse: number): Lugar {
  const t = TRAMOS.find(([b, c, desde, hasta]) => b === book && c === chapter && verse >= desde && verse <= hasta);
  return t ? { chapter: t[4], verse: verse + t[5] } : { chapter, verse };
}

/** ¿Numera esta versión como la RV1909? */
export const numeraComoRV1909 = (version: string | undefined) => !version || version === 'rv1909';

/**
 * Un tramo de la RV1909 (del mismo capítulo) en la numeración de `version`. Si el tramo cruza el corte (Job 38:41 –
 * 39:1 en las demás), se queda en el capítulo donde empieza.
 */
export function enNumeracion(version: string | undefined, book: string, chapter: number, first: number, last: number) {
  if (numeraComoRV1909(version)) return { chapter, first, last };
  const a = desdeRV1909(book, chapter, first);
  const b = desdeRV1909(book, chapter, last);
  return { chapter: a.chapter, first: a.verse, last: b.chapter === a.chapter ? b.verse : a.verse };
}
