// Los regalos de «La Biblia en un año» en el servidor (tabla de premios en src/lib/premiosBibliaAnio.ts). Los sellos
// ganados llegan con la sincronización de la cuenta (tabla datos, almacén «sellos», claves «g.<id>» con la fecha), así
// que aquí solo se leen. Un dramatizado extra usado se anota en premios_usados.
//
// La app es quien gana los sellos: alguien que la manipule podría darse uno sin leer. Lo más que se lleva son unas
// preguntas y unos dramatizados más; se aceptó así (2026-12-27).
//
// El guion bajo hace que Vercel no la publique como función.
import type postgres from 'postgres';

import { migrar } from './_esquema';
import { dramatizadosPorInvitar } from './_juntosAnio';
import { dramatizadosGanados, nivelPremio, type NivelPremio } from '../src/lib/premiosBibliaAnio';

type Sql = ReturnType<typeof postgres>;

const ESQUEMA = `
create table if not exists premios_usados (
  usuario_id uuid not null references usuarios on delete cascade,
  premio text not null,
  creado timestamptz not null default now()
);
create index if not exists premios_usados_usuario on premios_usados (usuario_id, premio);
`;

let listo: Promise<unknown> | null = null;
const asegurar = (sql: Sql) =>
  (listo ??= migrar(sql, ESQUEMA).catch((err) => {
    listo = null;
    throw err;
  }));

/** Los sellos de La Biblia en un año que ganó la cuenta: «anio-ley» → «AAAA-MM-DD». */
export async function sellosDelAnio(sql: Sql, usuarioId: string): Promise<Record<string, string>> {
  const filas = await sql<{ clave: string; valor: unknown }[]>`
    select clave, valor from datos where usuario_id = ${usuarioId} and almacen = 'sellos' and (clave like 'g.anio-%' or clave like 'g.juntos-anio-%')`;
  const out: Record<string, string> = {};
  for (const f of filas) if (typeof f.valor === 'string') out[f.clave.slice(2)] = f.valor;
  return out;
}

/** El tramo de topes que regala el camino a esta cuenta, o null. Si algo falla, null: es un regalo, no un requisito. */
export async function premioDe(sql: Sql, usuarioId: string | null | undefined): Promise<NivelPremio | null> {
  if (!usuarioId) return null;
  try {
    return nivelPremio(await sellosDelAnio(sql, usuarioId));
  } catch (err) {
    console.error('premios del año', err);
    return null;
  }
}

/**
 * Usa un dramatizado extra si la cuenta tiene alguno sin usar. Devuelve true si lo usó (y lo deja anotado).
 * Se llama solo cuando ya se pasó el tope del día.
 */
export async function usarDramatizadoExtra(sql: Sql, usuarioId: string): Promise<boolean> {
  try {
    await asegurar(sql);
    const ganados = dramatizadosGanados(await sellosDelAnio(sql, usuarioId)) + (await dramatizadosPorInvitar(sql, usuarioId));
    if (!ganados) return false;
    const [fila] = await sql<{ id: string }[]>`
      insert into premios_usados (usuario_id, premio)
      select ${usuarioId}, 'dramatizado'
      where (select count(*) from premios_usados where usuario_id = ${usuarioId} and premio = 'dramatizado') < ${ganados}
      returning usuario_id as id`;
    return !!fila;
  } catch (err) {
    console.error('dramatizado extra', err);
    return false;
  }
}

/** Cuántos dramatizados extra le quedan (para contarlo en la app). */
export async function dramatizadosExtra(sql: Sql, usuarioId: string): Promise<number> {
  try {
    await asegurar(sql);
    const ganados = dramatizadosGanados(await sellosDelAnio(sql, usuarioId)) + (await dramatizadosPorInvitar(sql, usuarioId));
    if (!ganados) return 0;
    const [{ n }] = await sql<{ n: number }[]>`
      select count(*)::int as n from premios_usados where usuario_id = ${usuarioId} and premio = 'dramatizado'`;
    return Math.max(0, ganados - n);
  } catch {
    return 0;
  }
}
