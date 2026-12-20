// «La Biblia en un año, juntos» (Mike, 2026-12-20): toda la Biblia una vez, de lunes a viernes, cada día en un libro.
import { describe, expect, it } from 'vitest';

import books from '../../public/data/books.json';
import { CRONOLOGICO, CRONOLOGICO_POR_DIA } from './planCronologico';
import { PLANS } from './planesCatalogo';
import { retoProgress } from './retos';
import { diasDeReto, largoDeReto, nextSeason, seasonDates, seasonRun } from './temporadas';

const def = PLANS.find((p) => p.id === 'biblia-anio')!;

describe('La Biblia en un año, juntos', () => {
  it('trae cada capítulo de la Biblia una sola vez', () => {
    const total = (books as { chapters: number }[]).reduce((s, b) => s + b.chapters, 0);
    expect(new Set(CRONOLOGICO.map(([b, c]) => `${b}.${c}`)).size).toBe(total);
    expect(CRONOLOGICO).toHaveLength(total);
    expect(CRONOLOGICO_POR_DIA.reduce((s, n) => s + n, 0)).toBe(total);
  });

  it('va en el orden de la historia: Job tras Génesis 11 y los Evangelios antes de Hechos', () => {
    const at = (b: string, c: number) => CRONOLOGICO.findIndex(([x, y]) => x === b && y === c);
    expect(at('job', 1)).toBe(at('gen', 11) + 1);
    expect(at('gen', 12)).toBeGreaterThan(at('job', 42));
    expect(at('act', 1)).toBeGreaterThan(at('jhn', 21));
    expect(at('rev', 22)).toBe(CRONOLOGICO.length - 1);
  });

  it('cada día va dentro de un solo libro', () => {
    for (const dia of diasDeReto(def)) expect(new Set(dia.map((i) => def.spec[i][0])).size).toBe(1);
  });

  it('se lee de lunes a viernes desde el 1 de enero', () => {
    const fechas = seasonDates('biblia-anio', 2027, largoDeReto(def));
    expect(fechas).toHaveLength(261);
    expect(fechas[0]).toBe('2027-01-01');
    expect(fechas[1]).toBe('2027-01-04');
    expect(fechas[260]).toBe('2027-12-31');
    expect(fechas.every((f) => ![0, 6].includes(new Date(`${f}T12:00:00`).getDay()))).toBe(true);
  });

  it('en diciembre ofrece el del año que viene, y en enero todavía el que empezó', () => {
    expect(nextSeason(def, '2026-12-20')!.start).toBe('2027-01-01');
    expect(nextSeason(def, '2027-01-20')!.start).toBe('2027-01-01');
    expect(nextSeason(def, '2027-06-01')!.start).toBe('2028-01-03');
  });

  it('un día cuenta como hecho cuando se leyeron todos sus capítulos', () => {
    const run = seasonRun(def, 2027, '2027-01-01');
    const [dia1] = diasDeReto(def);
    const done = Object.fromEntries(dia1.slice(0, -1).map((i) => [i, '2027-01-01']));
    const plan = { id: 'biblia-anio-2027', def: 'biblia-anio', title: '', readings: CRONOLOGICO, minutes: 18, daysPerWeek: 7, started: '2027-01-01', done };
    const dias = diasDeReto(def);
    expect(retoProgress(plan, run, '2027-01-01', dias).done).toBe(0);
    expect(retoProgress({ ...plan, done: { ...done, [dia1[dia1.length - 1]]: '2027-01-01' } }, run, '2027-01-01', dias).done).toBe(1);
  });
});
