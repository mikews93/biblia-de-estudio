// Cuántas veces pasa algo al día, sin saber a quién (Mike, 2026-12-10: «ver qué se usa más y dónde se traba»).
//
// Solo se guarda la fecha, una clave de la lista de abajo y un número: ni cuenta, ni aparato, ni dirección. Sirve
// para lo que Vercel Analytics no ve: cómo termina entrar con Google o Facebook (y si la vuelta llegó sin galletas)
// y cuántos teléfonos abren la app nativa cada día (cada uno avisa una vez al día, sin identificarse).

import type postgres from 'postgres';

import { claveDeUsoValida } from '../src/lib/usoClaves';
import { diaColombia, HOY_SQL } from './_dia';
import { migrar } from './_esquema';
import { waitUntil } from './_seguir';

type Sql = ReturnType<typeof postgres>;

export const USO_SCHEMA = `
create table if not exists uso_diario (
  dia date not null,
  clave text not null,
  n int not null default 0,
  primary key (dia, clave)
);
`;

/** Las claves aceptadas. Todo lo demás se ignora, así nadie llena la tabla con lo que quiera. */
const CLAVES = [
  /^entrar:(google|facebook|apple):(web|app):(creada|listo|conectado|cancelado|error|correo|ocupada|rescate)$/,
  /^entrar:(google|facebook|apple):(web|app):dentro-de-app$/,
  /^entrar:sin-viaje$/,
  /^app:(android|ios):abierta$/,
];
export const claveValida = (clave: unknown): clave is string =>
  claveDeUsoValida(clave) || (typeof clave === 'string' && clave.length < 80 && CLAVES.some((r) => r.test(clave)));

let listo: Promise<unknown> | null = null;

/** Suma uno a la clave de hoy. Nunca falla hacia afuera: medir no puede romper lo que se mide. */
export async function contarUso(sql: Sql, clave: string) {
  if (!claveValida(clave)) return;
  try {
    listo ??= migrar(sql, USO_SCHEMA).catch((err) => {
      listo = null;
      throw err;
    });
    await listo;
    await sql`
      insert into uso_diario (dia, clave, n) values (${sql.unsafe(HOY_SQL)}, ${clave}, 1)
      on conflict (dia, clave) do update set n = uso_diario.n + 1`;
  } catch (err) {
    console.error('uso', err);
  }
}

const MAX_LOTE = 120;
const iso = (d: Date) => d.toISOString().slice(0, 10);

/** El día del aparato si es hoy, ayer o mañana en UTC (Bogotá va 5 horas atrás); si no, hoy en Colombia. */
export function diaDelLote(dia: unknown, ahora = new Date()) {
  const hoy = diaColombia(ahora);
  if (typeof dia !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dia)) return hoy;
  const cerca = [-1, 0, 1].map((n) => iso(new Date(ahora.getTime() + n * 86_400_000)));
  return cerca.includes(dia) ? dia : hoy;
}

/** Las claves válidas y distintas de un lote, a lo sumo MAX_LOTE. */
export const clavesDelLote = (claves: unknown): string[] =>
  Array.isArray(claves) ? [...new Set(claves.filter(claveDeUsoValida))].slice(0, MAX_LOTE) : [];

/**
 * Un lote del aparato (src/lib/medir.ts): se junta en la memoria de la instancia (cada clave suma uno en el día del
 * aparato) y se pasa a Quilate (ADR 0009 de Quilate), donde se ve junto a las trazas. Sin cuenta, sin aparato, sin
 * dirección. A la base va después con guardarUso, cuando ya está despierta por otra cosa o cuando lo juntado tiene
 * GUARDAR_USO_CADA: así contar a quien entra sin cuenta no despierta Neon en cada visita (api/_sinBase.ts).
 */
export function juntarLote(dia: string, claves: string[]) {
  if (!claves.length) return;
  juntar(dia, claves);
  // Cada video de Rvela (`medio:…`) se queda aquí: a Quilate solo van las sumas por clase.
  const generales = claves.filter((c) => !c.startsWith('medio:'));
  if (generales.length) waitUntil(aQuilate(dia, generales));
}

/** «La app nativa se abrió hoy», junto con lo demás (ver juntarLote). */
export function juntarUso(clave: string, ahora = new Date()) {
  if (claveValida(clave)) juntar(diaColombia(ahora), [clave]);
}

/** Cada cuánto, a lo más, lo juntado espera a que la base despierte sola antes de despertarla para guardarlo. */
export const GUARDAR_USO_CADA = 20 * 60_000;

const juntado = new Map<string, number>();
let juntadoDesde = 0;

function juntar(dia: string, claves: string[], ahora = Date.now()) {
  if (!juntado.size) juntadoDesde = ahora;
  for (const clave of claves) juntado.set(`${dia}|${clave}`, (juntado.get(`${dia}|${clave}`) ?? 0) + 1);
}

/** null si no hay nada por guardar; 'ya' si lo juntado lleva GUARDAR_USO_CADA esperando; si no, 'luego'. */
export function usoPorGuardar(ahora = Date.now()): 'ya' | 'luego' | null {
  if (!juntado.size) return null;
  return ahora - juntadoDesde >= GUARDAR_USO_CADA ? 'ya' : 'luego';
}

/** Pasa a uso_diario lo juntado en esta instancia. Si falla, se queda para la próxima vez. */
export async function guardarUso(sql: Sql) {
  if (!juntado.size) return;
  const filas = [...juntado].map(([k, n]) => {
    const i = k.indexOf('|');
    return { dia: k.slice(0, i), clave: k.slice(i + 1), n };
  });
  const desde = juntadoDesde;
  juntado.clear();
  try {
    listo ??= migrar(sql, USO_SCHEMA).catch((err) => {
      listo = null;
      throw err;
    });
    await listo;
    await sql`
      insert into uso_diario ${sql(filas, 'dia', 'clave', 'n')}
      on conflict (dia, clave) do update set n = uso_diario.n + excluded.n`;
  } catch (err) {
    console.error('uso', err);
    if (!juntado.size) juntadoDesde = desde;
    for (const f of filas) juntado.set(`${f.dia}|${f.clave}`, (juntado.get(`${f.dia}|${f.clave}`) ?? 0) + f.n);
  }
}

/** Manda las sumas a Quilate (`POST /v1/uso`). Sin QUILATE_URL/QUILATE_KEY no hace nada; si falla, no pasa nada. */
async function aQuilate(dia: string, claves: string[]) {
  const url = process.env.QUILATE_URL?.replace(/\/+$/, '');
  const key = process.env.QUILATE_KEY;
  if (!url || !key) return;
  try {
    await fetch(`${url}/v1/uso`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
      body: JSON.stringify({ dia, contadores: Object.fromEntries(claves.map((c) => [c, 1])) }),
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    // Quilate caído no frena a Zarza.
  }
}

/** Las claves de los últimos `dias` días con su total, de la más usada a la menos. */
export async function usoReciente(sql: Sql, dias = 7) {
  await (listo ??= migrar(sql, USO_SCHEMA));
  // «Hoy» es el día de Colombia: el aparato manda su fecha local y la base corre en UTC (api/_dia.ts).
  const hoy = sql.unsafe(HOY_SQL);
  return sql<{ clave: string; n: number; hoy: number }[]>`
    select clave, sum(n)::int as n, coalesce(sum(n) filter (where dia = ${hoy}), 0)::int as hoy
    from uso_diario where dia > ${hoy} - ${dias}::int group by clave order by n desc`;
}

/**
 * Cada clave en los últimos `dias` contra los `dias` de antes, y el primer día con datos: para /cuidar → Uso
 * (qué pantallas, funciones y botones se usan y cuáles no). Las `medio:` (una por video) se dejan fuera.
 */
export async function usoPorClave(sql: Sql, dias: number) {
  await (listo ??= migrar(sql, USO_SCHEMA));
  const hoy = sql.unsafe(HOY_SQL);
  const filas = await sql<{ clave: string; n: number; antes: number }[]>`
    select clave, coalesce(sum(n) filter (where dia > ${hoy} - ${dias}::int), 0)::int as n,
      coalesce(sum(n) filter (where dia <= ${hoy} - ${dias}::int), 0)::int as antes
    from uso_diario where dia > ${hoy} - ${dias * 2}::int and clave not like 'medio:%' group by clave`;
  const [{ desde }] = await sql<{ desde: string | null }[]>`select to_char(min(dia), 'YYYY-MM-DD') as desde from uso_diario`;
  return { dias, desde, filas };
}

/** Navegador integrado de Instagram, Facebook o TikTok: Google no deja entrar desde ahí. */
export const dentroDeApp = (ua: string | null) => Boolean(ua && /instagram|FBAN|FBAV|FB_IAB|musical_ly|bytedance/i.test(ua));
