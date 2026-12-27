// Los regalos de La Biblia en un año en el servidor: los sellos sincronizados suben topes, dan el modelo alto y
// dramatizados extra. Necesita DATABASE_URL (ver tests/api/helpers.ts).
import { beforeAll, describe, expect, it } from 'vitest';

import postgres from 'postgres';

import { dramatizadosExtra, premioDe, usarDramatizadoExtra } from '../../api/_premiosAnio';
import { modeloDe, SEMBRAR_SCHEMA, topeCon } from '../../api/_sembrar';
import { DB_URL, ensureSchema, prepareEnv } from './helpers';

beforeAll(async () => {
  if (!DB_URL) return;
  await prepareEnv();
  const { POST: comunidades } = await import('../../api/comunidades');
  await ensureSchema(comunidades);
});

describe('premios de La Biblia en un año', () => {
  it.skipIf(!DB_URL)('los sellos sincronizados suben topes, dan Opus al final y dramatizados extra contados', async () => {
    const sql = postgres(DB_URL!, { max: 1, onnotice: () => {} });
    try {
      await sql.unsafe(SEMBRAR_SCHEMA);
      await sql.unsafe(`create sequence if not exists datos_seq;
        create table if not exists datos (usuario_id uuid not null references usuarios on delete cascade, almacen text not null,
          clave text not null, valor jsonb, t bigint not null, seq bigint not null default nextval('datos_seq'),
          primary key (usuario_id, almacen, clave));`);
      const hoy = new Date().toISOString().slice(0, 10);
      const nuevo = async (sellos: string[]) => {
        const [{ id }] = await sql<{ id: string }[]>`insert into usuarios (nombre) values ('Lector') returning id`;
        for (const s of sellos) {
          await sql`insert into datos (usuario_id, almacen, clave, valor, t) values (${id}, 'sellos', ${'g.' + s}, ${sql.json(hoy)}, 1)`;
        }
        return id;
      };
      const nada = await nuevo([]);
      const ley = await nuevo(['anio-luz', 'anio-estrellas', 'anio-ley']);
      const fin = await nuevo(['anio-completa', 'anio-tierra']);

      expect(await premioDe(sql, nada)).toBeNull();
      expect(await topeCon(sql, nada, 15, 'preguntas')).toBe(15);
      expect(await topeCon(sql, ley, 15, 'preguntas')).toBe(20);
      expect(await topeCon(sql, ley, 10, 'estudios')).toBe(12);
      expect(await topeCon(sql, fin, 15, 'preguntas')).toBe(40);
      expect(await modeloDe(sql, ley)).toBe('claude-sonnet-5-5');
      expect(await modeloDe(sql, fin)).toBe('claude-opus-5-5');

      expect(await dramatizadosExtra(sql, ley)).toBe(1);
      expect(await usarDramatizadoExtra(sql, ley)).toBe(true);
      expect(await usarDramatizadoExtra(sql, ley)).toBe(false);
      expect(await dramatizadosExtra(sql, ley)).toBe(0);
      expect(await usarDramatizadoExtra(sql, nada)).toBe(false);
    } finally {
      await sql.end();
    }
  });
});
