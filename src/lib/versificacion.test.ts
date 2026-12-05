import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { desdeRV1909, enNumeracion } from './versificacion';

const capitulo = (version: string, book: string, chapter: number): [number, string][] =>
  JSON.parse(readFileSync(join(__dirname, '../../public/data/text', version, book, `${chapter}.json`), 'utf8'));

const palabras = (t: string) =>
  t
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .match(/[a-zñ]+/g) ?? [];

/** Parecido entre dos versículos: palabras y pares de palabras en común (0 a 2). */
function parecido(a: string, b: string) {
  const x = palabras(a);
  const y = palabras(b);
  const jac = (p: Set<string>, q: Set<string>) => [...p].filter((w) => q.has(w)).length / Math.max(1, new Set([...p, ...q]).size);
  const pares = (w: string[]) => new Set(w.slice(1).map((v, i) => `${w[i]} ${v}`));
  return jac(new Set(x), new Set(y)) + jac(pares(x), pares(y));
}

describe('numeración de la RV1909 en las demás versiones', () => {
  it('Behemot: Job 40:10 de la RV1909 es Job 40:15 en las demás', () => {
    expect(desdeRV1909('job', 40, 10)).toEqual({ chapter: 40, verse: 15 });
    expect(capitulo('rv1909', 'job', 40)[9][1]).toContain('behemoth');
    expect(capitulo('rvg', 'job', 40)[14][1]).toContain('behemot');
  });

  it('los capítulos sin diferencias no cambian', () => {
    expect(desdeRV1909('jhn', 3, 16)).toEqual({ chapter: 3, verse: 16 });
    expect(desdeRV1909('job', 40, 20)).toEqual({ chapter: 40, verse: 20 });
  });

  it('un tramo se queda en un capítulo', () => {
    expect(enNumeracion('nbla', 'jon', 2, 1, 2)).toEqual({ chapter: 1, first: 17, last: 17 });
    expect(enNumeracion('nbla', 'job', 40, 10, 12)).toEqual({ chapter: 40, first: 15, last: 17 });
    expect(enNumeracion('rv1909', 'job', 40, 10, 12)).toEqual({ chapter: 40, first: 10, last: 12 });
  });

  // Cada versículo movido se parece más a su destino en la RVG (otra Reina-Valera con la numeración de las demás)
  // que al que tiene el mismo número.
  const movidos: [string, number, number[]][] = [
    ['num', 13, [1, 2, 17, 33]],
    ['num', 30, [1, 2, 15]],
    ['1sa', 24, [1, 2, 10, 22]],
    ['2ch', 33, [10, 17, 24]],
    ['job', 39, [1, 3, 4, 17, 27]],
    ['job', 40, [1, 5, 10, 13]],
    ['hos', 12, [1, 2, 8, 13]],
    ['jon', 2, [1, 2, 5, 9]],
  ];
  it.each(movidos)('%s %i', (book, chapter, versos) => {
    const rv = capitulo('rv1909', book, chapter);
    for (const v of versos) {
      const destino = desdeRV1909(book, chapter, v);
      const texto = rv.find(([n]) => n === v)![1];
      const en = (c: number, n: number) => capitulo('rvg', book, c).find(([m]) => m === n)?.[1] ?? '';
      expect(parecido(texto, en(destino.chapter, destino.verse)), `${book} ${chapter}:${v}`).toBeGreaterThan(
        parecido(texto, en(chapter, v)),
      );
    }
  });
});
