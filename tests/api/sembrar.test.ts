import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';

import { cuentaPlay, firmaStripeValida, montoPlay } from '../../api/_sembrar';

describe('sembradores', () => {
  const secreto = 'whsec_prueba';
  const cuerpo = '{"type":"checkout.session.completed"}';
  const firmar = (t: number, s = secreto) => `t=${t},v1=${createHmac('sha256', s).update(`${t}.${cuerpo}`).digest('hex')}`;

  it('acepta la firma de Stripe hecha con el secreto y reciente', () => {
    const t = Math.floor(Date.now() / 1000);
    expect(firmaStripeValida(cuerpo, firmar(t), secreto)).toBe(true);
  });

  it('rechaza otra firma, una vieja o ninguna', () => {
    const t = Math.floor(Date.now() / 1000);
    expect(firmaStripeValida(cuerpo, firmar(t, 'otro'), secreto)).toBe(false);
    expect(firmaStripeValida(cuerpo, firmar(t - 3600), secreto)).toBe(false);
    expect(firmaStripeValida(cuerpo, null, secreto)).toBe(false);
  });

  it('el id de Google Play no deja ver el de la cuenta y cabe en 64 caracteres', () => {
    const id = '3f1c2b9e-1a2b-4c3d-8e9f-0a1b2c3d4e5f';
    expect(cuentaPlay(id)).toHaveLength(64);
    expect(cuentaPlay(id)).not.toContain(id.slice(0, 8));
  });

  it('saca el monto en USD del producto de Play', () => {
    expect(montoPlay('sembrar_1')).toBe(1);
    expect(montoPlay('sembrar_mes_3')).toBe(3);
    expect(montoPlay('sembrar_mes_5')).toBe(5);
  });
});
