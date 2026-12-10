// Cuántas veces pasa algo al día, sin saber a quién (Mike, 2026-12-10: «ver qué se usa más y dónde se traba»).
//
// Solo se guarda la fecha, una clave de la lista de abajo y un número: ni cuenta, ni aparato, ni dirección. Sirve
// para lo que Vercel Analytics no ve: cómo termina entrar con Google o Facebook (y si la vuelta llegó sin galletas)
// y cuántos teléfonos abren la app nativa cada día (cada uno avisa una vez al día, sin identificarse).

import type postgres from 'postgres';

import { migrar } from './_esquema';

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
export const claveValida = (clave: unknown): clave is string => typeof clave === 'string' && clave.length < 80 && CLAVES.some((r) => r.test(clave));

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
      insert into uso_diario (dia, clave, n) values (current_date, ${clave}, 1)
      on conflict (dia, clave) do update set n = uso_diario.n + 1`;
  } catch (err) {
    console.error('uso', err);
  }
}

/** Las claves de los últimos `dias` días con su total, de la más usada a la menos. */
export async function usoReciente(sql: Sql, dias = 7) {
  await (listo ??= migrar(sql, USO_SCHEMA));
  return sql<{ clave: string; n: number; hoy: number }[]>`
    select clave, sum(n)::int as n, coalesce(sum(n) filter (where dia = current_date), 0)::int as hoy
    from uso_diario where dia > current_date - ${dias}::int group by clave order by n desc`;
}

/** Navegador integrado de Instagram, Facebook o TikTok: Google no deja entrar desde ahí. */
export const dentroDeApp = (ua: string | null) => Boolean(ua && /instagram|FBAN|FBAV|FB_IAB|musical_ly|bytedance/i.test(ua));
