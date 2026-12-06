// migrar (api/_esquema.ts): varias instancias que arrancan a la vez no chocan, y un esquema ya aplicado no se repite.
import postgres from 'postgres';
import { describe, expect, it } from 'vitest';

import { migrar } from '../../api/_esquema';
import { DB_URL } from './helpers';

describe.skipIf(!DB_URL)('migrar', () => {
  it('ocho instancias con alter table cruzados terminan todas sin deadlock', async () => {
    const t = `prueba_${Date.now().toString(36)}`;
    // Cada mitad toca las tablas en orden contrario: sin el candado, Postgres corta alguna con «deadlock detected».
    const a = `create table if not exists ${t}_a (id int); create table if not exists ${t}_b (id int);
      alter table ${t}_a add column if not exists x int; select pg_sleep(0.05); alter table ${t}_b add column if not exists y int;`;
    const b = `create table if not exists ${t}_b (id int); create table if not exists ${t}_a (id int);
      alter table ${t}_b add column if not exists y int; select pg_sleep(0.05); alter table ${t}_a add column if not exists x int;`;
    const clientes = Array.from({ length: 8 }, () => postgres(DB_URL!, { max: 1, onnotice: () => {} }));
    try {
      const r = await Promise.allSettled(clientes.map((s, i) => migrar(s, i % 2 ? a : b)));
      expect(r.filter((x) => x.status === 'rejected')).toEqual([]);
      const [{ n }] = await clientes[0]<{ n: number }[]>`
        select count(*)::int as n from information_schema.columns where table_name in (${t + '_a'}, ${t + '_b'}) and column_name in ('x', 'y')`;
      expect(n).toBe(2);
    } finally {
      await Promise.all(clientes.map((s) => s.end()));
    }
  });

  it('un esquema ya aplicado no vuelve a correr', async () => {
    const t = `prueba_${Date.now().toString(36)}_c`;
    const s = postgres(DB_URL!, { max: 1, onnotice: () => {} });
    try {
      const esquema = `create table ${t} (id int);`; // sin «if not exists»: fallaría si corriera dos veces
      await migrar(s, esquema);
      await migrar(s, esquema);
    } finally {
      await s.end();
    }
  });
});
