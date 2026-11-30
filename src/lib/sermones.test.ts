import { describe, expect, it, vi } from 'vitest';

vi.mock('@react-native-async-storage/async-storage', () => ({ default: { getItem: async () => null, setItem: async () => {} } }));
vi.mock('./sincronia', () => ({ registrar: () => {}, cambio: () => {} }));

import { fechaLarga, minutos, pasajeDe, predicaSobre, type SermonInfo } from './sermones';

const s = (o: Partial<SermonInfo>): SermonInfo => ({
  id: 'x', autor: 'spurgeon', n: 1, titulo: '', es: '', fecha: '', lugar: '', libro: 'mat', cap: 17, v: 19, cap2: 17, v2: 21, palabras: 6000, ...o,
});

describe('sermones', () => {
  it('sabe si un sermón predica sobre un capítulo o un versículo', () => {
    const m = s({});
    expect(predicaSobre(m, 'mat', 17)).toBe(true);
    expect(predicaSobre(m, 'mat', 17, 20)).toBe(true);
    expect(predicaSobre(m, 'mat', 17, 22)).toBe(false);
    expect(predicaSobre(m, 'mat', 18)).toBe(false);
    expect(predicaSobre(s({ cap: 1, v: 1, cap2: 2, v2: 3 }), 'mat', 2, 3)).toBe(true);
  });

  it('escribe el pasaje, la fecha y los minutos', () => {
    expect(pasajeDe(s({}), 'Mateo')).toBe('Mateo 17:19-21');
    expect(pasajeDe(s({ v: 12, v2: 12 }), 'Mateo')).toBe('Mateo 17:12');
    expect(fechaLarga('1864-01-03')).toBe('3 de enero de 1864');
    expect(fechaLarga('1862')).toBe('1862');
    expect(minutos(6000)).toBe(33);
  });
});
