import { describe, expect, it } from 'vitest';

import { partes } from './sembrarPlay';

describe('partes del precio de Google Play', () => {
  it('separa la moneda de la cifra, vaya antes o después', () => {
    expect(partes('COP 12.500', 3)).toEqual({ moneda: 'COP', cifra: '12.500' });
    expect(partes('US$3.00', 3)).toEqual({ moneda: 'US$', cifra: '3.00' });
    expect(partes('12,99 €', 3)).toEqual({ moneda: '€', cifra: '12,99' });
  });

  it('sin precio de Play todavía, el monto en dólares', () => {
    expect(partes(undefined, 5)).toEqual({ moneda: 'USD', cifra: '5' });
  });
});
