import { describe, expect, it } from 'vitest';

import { estimarTiempos, limitesTramo } from './tramoAudio';

const tiempos: [number, number][] = [[1, 0], [2, 8.5], [3, 15], [4, 22.4], [5, 30], [6, 41]];

describe('tramo de versículos', () => {
  it('empieza en el primero y se para donde empieza el siguiente al último', () => {
    expect(limitesTramo(tiempos, 2, 4)).toEqual({ inicio: 8.5, fin: 30 });
  });
  it('si el tramo llega al final del capítulo, no tiene fin', () => {
    expect(limitesTramo(tiempos, 4, 6)).toEqual({ inicio: 22.4, fin: null });
  });
  it('sin tiempos o fuera del capítulo no hay tramo', () => {
    expect(limitesTramo([], 1, 3)).toBeNull();
    expect(limitesTramo(tiempos, 9, 12)).toBeNull();
  });
});

describe('tiempos estimados', () => {
  it('reparte la duración según lo largo de cada versículo', () => {
    expect(estimarTiempos(100, [[1, 'aaaa'], [2, 'aaaaaa'], [3, 'aaaaaaaaaa']])).toEqual([[1, 0], [2, 20], [3, 50]]);
  });
  it('sin texto o sin duración no hay tiempos', () => {
    expect(estimarTiempos(0, [[1, 'a']])).toEqual([]);
    expect(estimarTiempos(60, [])).toEqual([]);
  });
});
