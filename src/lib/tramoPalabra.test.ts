import { describe, expect, it } from 'vitest';

import { MINIMO, type TiemposOriginal, tramoPalabra, tramoVersiculo } from './tramoPalabra';

const t: TiemposOriginal = {
  idioma: 'griego',
  src: 'https://archive.org/x.mp3',
  lector: 'Marilyn Phemister',
  credito: 'Lectura en griego',
  timestamps: [
    [1, 2.54],
    [2, 10.1],
  ],
  palabras: {
    '1': [
      [2.54, 2.72],
      [3.08, 3.8],
    ],
    '2': [[10.1, 10.56], null, [27.94, 28.26]],
  },
};

describe('tramoPalabra', () => {
  it('suena la palabra con un margen a cada lado', () => {
    expect(tramoPalabra(t, 1, 1)).toMatchObject({ desde: 2.96, hasta: 3.98, src: t.src });
  });
  it('una palabra muy corta se alarga hasta lo mínimo, repartido a los dos lados', () => {
    const r = tramoPalabra(t, 1, 0)!;
    expect(r.hasta - r.desde).toBeCloseTo(MINIMO, 2);
    expect(r.desde).toBeLessThan(2.54);
    expect(r.hasta).toBeGreaterThan(2.72);
  });
  it('sin tiempo (palabra que no se lee) o sin versículo, nada', () => {
    expect(tramoPalabra(t, 2, 1)).toBeNull();
    expect(tramoPalabra(t, 9, 0)).toBeNull();
  });
});

describe('tramoVersiculo', () => {
  it('va del comienzo del versículo al del siguiente', () => {
    expect(tramoVersiculo(t, 1)).toMatchObject({ desde: 2.49, hasta: 10.1 });
  });
  it('el último termina donde acaba su última palabra', () => {
    expect(tramoVersiculo(t, 2)).toMatchObject({ desde: 10.05, hasta: 28.44 });
  });
});
