import { describe, expect, it } from 'vitest';

import { PLANS } from './planesCatalogo';
import { comoPlanUsuario, esCodigoZarza, planJuntos } from './planesJuntos';
import { CODIGO_PLAN, MAX_PREGUNTA_DIA, MAX_TITULO_DIA } from './planUsuario';

const juntos = PLANS.filter((p) => p.juntos);

describe('planes para leer con alguien', () => {
  it('son Juan en 21 días y 40 días de amor, con un título y una pregunta por capítulo', () => {
    expect(juntos.map((p) => [p.id, p.spec.length])).toEqual([
      ['juan-21', 21],
      ['amor-40', 40],
    ]);
    for (const p of juntos) {
      expect(p.days).toHaveLength(p.spec.length);
      expect(p.questions).toHaveLength(p.spec.length);
      expect(p.spec.every(([, c]) => typeof c === 'number')).toBe(true);
      expect(new Set(p.days).size).toBe(p.days!.length);
    }
  });

  it('su código es como el de un plan de la comunidad y empieza por ZARZA', () => {
    for (const p of juntos) {
      expect(p.juntos).toMatch(CODIGO_PLAN);
      expect(esCodigoZarza(p.juntos!)).toBe(true);
      expect(planJuntos(p.juntos!)).toBe(p);
    }
    expect(planJuntos('ABCDEFG')).toBeUndefined();
  });

  it('se ve como un plan de la comunidad de Zarza, que cabe en sus límites', () => {
    const amor = comoPlanUsuario(planJuntos('ZARZAMR')!);
    expect(amor).toMatchObject({ codigo: 'ZARZAMR', titulo: '40 días de amor', autor: { nombre: 'Zarza' }, estado: 'publicado' });
    expect(amor.dias[0]).toEqual({ titulo: 'Hechos el uno para el otro', lecturas: [['gen', 2]], nota: '', pregunta: expect.stringMatching(/^Reto: /) });
    for (const p of juntos) {
      for (const d of comoPlanUsuario(p).dias) {
        expect(d.titulo.length).toBeLessThanOrEqual(MAX_TITULO_DIA);
        expect(d.pregunta.length).toBeLessThanOrEqual(MAX_PREGUNTA_DIA);
      }
    }
  });
});
