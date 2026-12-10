import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';

import postgres from 'postgres';

import { cuentaPlay, firmaStripeValida, montoPlay, modeloDe, SEMBRAR_SCHEMA, topeCon } from '../../api/_sembrar';
import { DB_URL } from './helpers';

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

  it.skipIf(!DB_URL)('el tope y el modelo crecen con el aporte vigente', async () => {
    const sql = postgres(DB_URL!, { max: 1, onnotice: () => {} });
    try {
      await sql.unsafe(SEMBRAR_SCHEMA);
      const nuevo = async (monto: number | null, dias = 30) => {
        const [{ id }] = await sql<{ id: string }[]>`insert into usuarios (nombre) values ('Nivel') returning id`;
        if (monto !== null) {
          await sql`insert into sembradores (referencia, usuario_id, fuente, producto, mensual, hasta, monto)
            values (${'nivel-' + id}, ${id}, 'stripe', 'prueba', true, now() + make_interval(days => ${dias}), ${monto})`;
        }
        return id;
      };
      const nada = await nuevo(null);
      const vencido = await nuevo(5, -1);
      const [uno, tres, cinco] = [await nuevo(1), await nuevo(3), await nuevo(5)];
      expect(await topeCon(sql, nada, 10, 'estudios')).toBe(10);
      expect(await topeCon(sql, vencido, 10, 'estudios')).toBe(10);
      expect(await topeCon(sql, uno, 10, 'estudios')).toBe(12);
      expect(await topeCon(sql, uno, 3, 'podcast')).toBe(3);
      expect(await topeCon(sql, tres, 15, 'preguntas')).toBe(30);
      expect(await topeCon(sql, cinco, 1, 'dramatizado')).toBe(3);
      expect(await modeloDe(sql, nada)).toBe('claude-sonnet-5-5');
      expect(await modeloDe(sql, vencido)).toBe('claude-sonnet-5-5');
      expect(await modeloDe(sql, uno)).toBe('claude-opus-5-5');
    } finally {
      await sql.end();
    }
  });
});
