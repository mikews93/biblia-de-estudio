import { describe, expect, it } from 'vitest';

import { añoDeTemporada } from './temporadaAno';

describe('añoDeTemporada', () => {
  it('sale del 20 de diciembre al 10 de enero', () => {
    expect(añoDeTemporada(new Date(2026, 11, 19))).toBeNull();
    expect(añoDeTemporada(new Date(2026, 11, 20))).toBe(2026);
    expect(añoDeTemporada(new Date(2026, 11, 31))).toBe(2026);
    expect(añoDeTemporada(new Date(2027, 0, 10))).toBe(2026);
    expect(añoDeTemporada(new Date(2027, 0, 11))).toBeNull();
    expect(añoDeTemporada(new Date(2027, 5, 1))).toBeNull();
  });
});
