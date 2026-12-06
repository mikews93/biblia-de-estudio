// Crear o poner al día las tablas una sola vez, no en cada arranque de cada función.
//
// Antes cada instancia nueva de una función corría su esquema (create table / alter table … if not exists) al primer
// uso. Al abrir la app salen varias peticiones a la vez y Vercel las reparte en instancias nuevas: sus «alter table»
// piden candados exclusivos sobre las mismas tablas y Postgres cortaba unas con «deadlock detected» (se vio el
// 2026-12-06: «Algo falló en el servidor» en /cuidar y entrar con Google que fallaba a veces).
//
// Ahora: si el esquema (por su huella) ya se aplicó, no se toca nada. Si no, se aplica dentro de una transacción con
// un candado consultivo, así dos instancias nunca lo corren a la vez, y se anota la huella al terminar.

import { createHash } from 'node:crypto';
import type { Sql } from 'postgres';

const CANDADO = 72_727_001;

export async function migrar(sql: Sql, esquema: string) {
  const huella = createHash('sha256').update(esquema).digest('hex').slice(0, 32);
  try {
    const [hecho] = await sql`select 1 from esquemas_aplicados where huella = ${huella}`;
    if (hecho) return;
  } catch {
    // La tabla aún no existe: se crea abajo.
  }
  await sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(${CANDADO})`;
    await tx.unsafe(
      `create table if not exists esquemas_aplicados (huella text primary key, aplicado timestamptz not null default now())`,
    );
    const [hecho] = await tx`select 1 from esquemas_aplicados where huella = ${huella}`;
    if (hecho) return;
    await tx.unsafe(esquema);
    await tx`insert into esquemas_aplicados (huella) values (${huella}) on conflict do nothing`;
  });
}
