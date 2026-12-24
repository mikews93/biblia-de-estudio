import { describe, expect, it } from 'vitest';

import { anioNuevoEnHoy, yaEmpezo } from './anioNuevo';

describe('anioNuevoEnHoy', () => {
  it('sale del 30 de diciembre al 7 de enero, con el año que empieza', () => {
    expect(anioNuevoEnHoy(new Date(2026, 11, 29, 23, 59))).toBeNull();
    expect(anioNuevoEnHoy(new Date(2026, 11, 30, 0, 1))).toBe(2027);
    expect(anioNuevoEnHoy(new Date(2026, 11, 31, 23))).toBe(2027);
    expect(anioNuevoEnHoy(new Date(2027, 0, 1, 0, 5))).toBe(2027);
    expect(anioNuevoEnHoy(new Date(2027, 0, 7, 22))).toBe(2027);
    expect(anioNuevoEnHoy(new Date(2027, 0, 8, 0, 1))).toBeNull();
    expect(anioNuevoEnHoy(new Date(2027, 5, 1))).toBeNull();
  });

  it('ya empezó desde el 2 de enero', () => {
    expect(yaEmpezo(new Date(2026, 11, 31))).toBe(false);
    expect(yaEmpezo(new Date(2027, 0, 1))).toBe(false);
    expect(yaEmpezo(new Date(2027, 0, 2))).toBe(true);
  });
});
