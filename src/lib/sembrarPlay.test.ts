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

describe('enlaces de Stripe con la cuenta', () => {
  it('añade client_reference_id solo a Stripe y con sesión', async () => {
    const { conCuenta } = await import('./sostener');
    expect(conCuenta('https://buy.stripe.com/abc', 'u1')).toBe('https://buy.stripe.com/abc?client_reference_id=u1');
    expect(conCuenta('https://buy.stripe.com/abc', null)).toBe('https://buy.stripe.com/abc');
    expect(conCuenta('https://github.com/sponsors/x', 'u1')).toBe('https://github.com/sponsors/x');
  });
});
