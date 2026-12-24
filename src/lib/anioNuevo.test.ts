import { describe, expect, it } from 'vitest';

import { anioNuevoEnHoy, momentoAnioNuevo } from './anioNuevo';

describe('anioNuevoEnHoy', () => {
  it('sale del 26 de diciembre al 7 de enero, con el año que empieza', () => {
    expect(anioNuevoEnHoy(new Date(2026, 11, 25, 23, 59))).toBeNull();
    expect(anioNuevoEnHoy(new Date(2026, 11, 26, 0, 1))).toBe(2027);
    expect(anioNuevoEnHoy(new Date(2026, 11, 31, 23))).toBe(2027);
    expect(anioNuevoEnHoy(new Date(2027, 0, 1, 0, 5))).toBe(2027);
    expect(anioNuevoEnHoy(new Date(2027, 0, 7, 22))).toBe(2027);
    expect(anioNuevoEnHoy(new Date(2027, 0, 8, 0, 1))).toBeNull();
    expect(anioNuevoEnHoy(new Date(2027, 5, 1))).toBeNull();
  });

  it('saluda en víspera, el año nuevo y ya empezado', () => {
    expect(momentoAnioNuevo(new Date(2026, 11, 26))).toBe('vispera');
    expect(momentoAnioNuevo(new Date(2026, 11, 30, 23))).toBe('vispera');
    expect(momentoAnioNuevo(new Date(2026, 11, 31))).toBe('ano-nuevo');
    expect(momentoAnioNuevo(new Date(2027, 0, 1))).toBe('ano-nuevo');
    expect(momentoAnioNuevo(new Date(2027, 0, 2))).toBe('empezado');
  });
});
