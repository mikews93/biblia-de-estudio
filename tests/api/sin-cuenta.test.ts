import postgres from 'postgres';
import { beforeAll, describe, expect, it } from 'vitest';

import { client, DB_URL, ensureSchema, Post, prepareEnv } from './helpers';

// Sin cuenta, cada dispositivo puede pedir pocas traducciones nuevas al día (api/comentario.ts).
describe.skipIf(!DB_URL)('traducciones sin cuenta', () => {
  let comunidades: Post;
  let gastarSinCuenta: typeof import('../../api/comentario').gastarSinCuenta;

  beforeAll(async () => {
    prepareEnv();
    process.env.TRADUCIR_SIN_CUENTA_DIA = '2';
    ({ POST: comunidades } = await import('../../api/comunidades'));
    ({ gastarSinCuenta } = await import('../../api/comentario'));
    await ensureSchema(comunidades);
  });

  const pedido = (ip: string, llave?: string) =>
    new Request('http://localhost/api/comentario', {
      method: 'POST',
      headers: { 'x-real-ip': ip, ...(llave ? { Authorization: `Bearer ${llave}` } : {}) },
    });

  it('deja pocas al día por dispositivo y no cuenta a quien tiene cuenta', async () => {
    const sql = postgres(DB_URL!, { max: 1, onnotice: () => {} });
    try {
      const ip = `10.0.0.${Math.floor(Math.random() * 250)}-${Date.now()}`;
      await gastarSinCuenta(sql, pedido(ip));
      await gastarSinCuenta(sql, pedido(ip));
      await expect(gastarSinCuenta(sql, pedido(ip))).rejects.toMatchObject({ status: 429 });
      // Otro dispositivo tiene las suyas
      await gastarSinCuenta(sql, pedido(`${ip}-otro`));
      // Con cuenta no hay tope por dispositivo
      const llave = (await client(comunidades, '2026-10-18')('registrarse', { nombre: 'Con cuenta' })).json.llave as string;
      for (let i = 0; i < 4; i++) await gastarSinCuenta(sql, pedido(ip, llave));
    } finally {
      await sql.end();
    }
  });
});
