import { describe, expect, it } from 'vitest';

import { navidadEnHoy } from './navidad';

describe('navidadEnHoy', () => {
  it('sale el 24 y el 25 de diciembre', () => {
    expect(navidadEnHoy(new Date(2026, 11, 23, 23, 59))).toBeNull();
    expect(navidadEnHoy(new Date(2026, 11, 24, 0, 1))).toBe(2026);
    expect(navidadEnHoy(new Date(2026, 11, 25, 12))).toBe(2026);
    expect(navidadEnHoy(new Date(2026, 11, 26, 0, 1))).toBeNull();
    expect(navidadEnHoy(new Date(2027, 5, 25))).toBeNull();
  });
});
