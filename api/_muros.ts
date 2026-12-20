// Muros con candado (src/lib/muroTexto.ts): un toque que devuelve algo al instante y una línea propia que abre lo que
// escribieron los demás, en el devocional, el final del capítulo, «Dios respondió» y las publicaciones de Zarza.
// Se hacen con o sin cuenta (sin cuenta, con el id del teléfono de los eventos, como los retos). Sin conteos de nadie:
// los números son colectivos y solo desde 3. En el Modo Jóvenes solo se leen las líneas de amigos.
//
// El guion bajo hace que Vercel no la publique como función: sus acciones («muro…») van por /api/comunidades.

import type postgres from 'postgres';

import {
  type LineaMuro,
  type MuroVista,
  MURO,
  colectivo,
  limpiarEleccion,
  limpiarTexto,
  tipoDe,
} from '../src/lib/muroTexto';
import { revisarTexto } from './_moderar';
import { esCuidador } from './_senales';

export const MUROS_SCHEMA = `
create table if not exists muro_respuestas (
  id bigserial primary key,
  muro text not null,
  quien text not null,
  usuario_id uuid references usuarios on delete cascade,
  eleccion text,
  texto text,
  anonima boolean not null default true,
  oculta boolean not null default false,
  creado timestamptz not null default now(),
  escrito timestamptz,
  unique (muro, quien)
);
create index if not exists muro_respuestas_muro on muro_respuestas (muro, escrito desc nulls last);
create table if not exists muro_reportes (
  respuesta_id bigint not null references muro_respuestas on delete cascade,
  quien text not null,
  creado timestamptz not null default now(),
  primary key (respuesta_id, quien)
);
`;

type Sql = ReturnType<typeof postgres>;
type Json = Record<string, unknown>;
type Yo = { id: string; nombre: string; correo?: string | null };
type Ctx = { sql: Sql; body: Json; request: Request };
type Helpers = {
  quien: (sql: Sql, request: Request) => Promise<Yo | null>;
  fail: (message: string, status?: number) => Error;
};

/** Con tantos reportes de personas distintas una línea deja de verse (quien la reporta deja de verla al instante). */
export const REPORTES_PARA_OCULTAR = 2;

const nombreCorto = (n: string) => n.trim().split(/\s+/)[0] ?? n;

function muroDe(body: Json, fail: Helpers['fail']) {
  const m = typeof body.muro === 'string' ? body.muro.trim().toLowerCase() : '';
  if (!MURO.test(m)) throw fail('Ese muro no existe', 404);
  return m;
}

/** Quién responde: la cuenta, o el id del teléfono (el mismo de los eventos y los retos) sin cuenta. */
function quienDe(yo: Yo | null, body: Json, fail: Helpers['fail']) {
  if (yo) return `u:${yo.id}`;
  const p = typeof body.participante === 'string' ? body.participante : '';
  if (!/^[A-Za-z0-9-]{8,64}$/.test(p)) throw fail('Falta el id del teléfono', 400);
  return `p:${p}`;
}

const amigosDe = (sql: Sql, me: string) => sql`
  select case when de = ${me} then para else de end from amistades where aceptada and (de = ${me} or para = ${me})`;

async function vista(sql: Sql, muro: string, yo: Yo | null, quien: string, jovenes: boolean): Promise<MuroVista> {
  const [mia] = await sql<{ eleccion: string | null; texto: string | null; anonima: boolean }[]>`
    select eleccion, texto, anonima from muro_respuestas where muro = ${muro} and quien = ${quien}`;
  const votos = await sql<{ e: string; n: number }[]>`
    select eleccion as e, count(*)::int as n from muro_respuestas where muro = ${muro} and eleccion is not null group by 1`;
  const [c] = await sql<{ total: number; escribieron: number }[]>`
    select count(*) filter (where eleccion is not null)::int as total,
      count(*) filter (where texto is not null and not oculta)::int as escribieron
    from muro_respuestas where muro = ${muro}`;
  const total = colectivo(c.total);
  const cuidador = !!yo && esCuidador(yo.correo ?? null);

  let lineas: LineaMuro[] | null = null;
  if (mia?.texto || cuidador) {
    const bloqueo = yo
      ? sql`and (x.usuario_id is null or not exists (select 1 from bloqueos b where (b.de = ${yo.id} and b.a = x.usuario_id) or (b.de = x.usuario_id and b.a = ${yo.id})))`
      : sql``;
    // En el Modo Jóvenes, de los demás solo se leen amigos (como en la charla del capítulo).
    const soloAmigos = jovenes ? (yo ? sql`and (x.quien = ${quien} or x.usuario_id in (${amigosDe(sql, yo.id)}))` : sql`and x.quien = ${quien}`) : sql``;
    const rows = await sql<
      { id: string; nombre: string | null; texto: string; eleccion: string | null; quien: string; oculta: boolean; amigo: boolean }[]
    >`
      select x.id::text, case when x.anonima then null else u.nombre end as nombre, x.texto, x.eleccion, x.quien,
        (x.oculta or (select count(*) from muro_reportes r where r.respuesta_id = x.id) >= ${REPORTES_PARA_OCULTAR}) as oculta,
        ${yo ? sql`coalesce(x.usuario_id in (${amigosDe(sql, yo.id)}), false)` : sql`false`} as amigo
      from muro_respuestas x left join usuarios u on u.id = x.usuario_id
      where x.muro = ${muro} and x.texto is not null
        ${cuidador ? sql`` : sql`and (x.quien = ${quien} or (not x.oculta
          and (select count(*) from muro_reportes r where r.respuesta_id = x.id) < ${REPORTES_PARA_OCULTAR}
          and not exists (select 1 from muro_reportes r where r.respuesta_id = x.id and r.quien = ${quien})))`}
        ${bloqueo} ${soloAmigos}
      order by (x.quien = ${quien}) desc, x.escrito desc nulls last limit 60`;
    lineas = rows.map((r) => ({
      id: Number(r.id),
      nombre: r.nombre ? nombreCorto(r.nombre) : null,
      texto: r.texto,
      eleccion: r.eleccion,
      mia: r.quien === quien,
      amigo: !!r.amigo,
      oculta: r.oculta,
    }));
  }
  return {
    muro,
    votos: total === null ? null : Object.fromEntries(votos.map((v) => [v.e, v.n])),
    total,
    escribieron: colectivo(c.escribieron),
    yo: mia ? { eleccion: mia.eleccion, texto: mia.texto, anonima: mia.anonima } : null,
    lineas: mia?.texto || cuidador ? lineas : null,
    cuidador,
  };
}

export function murosActions({ quien: quienEs, fail }: Helpers) {
  const contexto = async ({ sql, body, request }: Ctx) => {
    const muro = muroDe(body, fail);
    const yo = await quienEs(sql, request);
    return { muro, yo, quien: quienDe(yo, body, fail), jovenes: body.jovenes === true };
  };
  return {
    /** Lo que ve quien llega: los números colectivos, lo suyo y, si ya escribió, el muro. */
    async muroVer(ctx: Ctx) {
      const { muro, yo, quien, jovenes } = await contexto(ctx);
      return { vista: await vista(ctx.sql, muro, yo, quien, jovenes) };
    },

    /** Un toque: la opción de la encuesta o el versículo que marcó. Se puede cambiar; null lo quita. */
    async muroTocar(ctx: Ctx) {
      const { muro, yo, quien, jovenes } = await contexto(ctx);
      const eleccion = limpiarEleccion(ctx.body.eleccion);
      await ctx.sql`
        insert into muro_respuestas (muro, quien, usuario_id, eleccion) values (${muro}, ${quien}, ${yo?.id ?? null}, ${eleccion})
        on conflict (muro, quien) do update set eleccion = excluded.eleccion`;
      return { vista: await vista(ctx.sql, muro, yo, quien, jovenes) };
    },

    /** La línea propia: al guardarla se abre el muro. Sin cuenta sale como «Alguien». */
    async muroEscribir(ctx: Ctx) {
      const { muro, yo, quien, jovenes } = await contexto(ctx);
      const texto = limpiarTexto(ctx.body.texto);
      if (!texto) throw fail('Escribe algo antes de enviarlo', 400);
      const anonima = !yo || ctx.body.anonima !== false;
      const eleccion = ctx.body.eleccion === undefined ? undefined : limpiarEleccion(ctx.body.eleccion);
      // Lo que no puede ir no se guarda; lo que suena a riesgo se guarda solo para quien lo escribió (oculta).
      const revision = await revisarTexto(ctx.sql, texto, 'muro', (m) => fail(m, 400));
      const oculta = revision.tipo === 'riesgo';
      await ctx.sql`
        insert into muro_respuestas (muro, quien, usuario_id, eleccion, texto, anonima, escrito, oculta)
        values (${muro}, ${quien}, ${yo?.id ?? null}, ${eleccion ?? null}, ${texto}, ${anonima}, now(), ${oculta})
        on conflict (muro, quien) do update set texto = excluded.texto, anonima = excluded.anonima, escrito = now(),
          oculta = muro_respuestas.oculta or excluded.oculta,
          eleccion = ${eleccion === undefined ? ctx.sql`muro_respuestas.eleccion` : ctx.sql`excluded.eleccion`}`;
      return { vista: await vista(ctx.sql, muro, yo, quien, jovenes) };
    },

    /** Quitar lo mío del muro (el toque se queda). */
    async muroQuitar(ctx: Ctx) {
      const { muro, yo, quien, jovenes } = await contexto(ctx);
      await ctx.sql`update muro_respuestas set texto = null, escrito = null where muro = ${muro} and quien = ${quien}`;
      return { vista: await vista(ctx.sql, muro, yo, quien, jovenes) };
    },

    /** Reportar una línea de otra persona: deja de verla al instante; con varios reportes deja de verse para todos. */
    async muroReportar(ctx: Ctx) {
      const { muro, yo, quien, jovenes } = await contexto(ctx);
      const id = Number(ctx.body.id);
      if (!Number.isInteger(id)) throw fail('Falta cuál', 400);
      const [linea] = await ctx.sql<{ quien: string }[]>`select quien from muro_respuestas where id = ${id} and muro = ${muro}`;
      if (!linea) throw fail('Esa línea ya no está', 404);
      if (linea.quien === quien) throw fail('No puedes reportar lo tuyo', 400);
      await ctx.sql`insert into muro_reportes (respuesta_id, quien) values (${id}, ${quien}) on conflict do nothing`;
      return { vista: await vista(ctx.sql, muro, yo, quien, jovenes) };
    },

    /** Quien cuida Zarza oculta (o vuelve a mostrar) una línea. */
    async muroOcultar(ctx: Ctx) {
      const { muro, yo, quien, jovenes } = await contexto(ctx);
      if (!yo || !esCuidador(yo.correo ?? null)) throw fail('Solo quienes cuidan Zarza pueden hacer esto.', 403);
      const id = Number(ctx.body.id);
      if (!Number.isInteger(id)) throw fail('Falta cuál', 400);
      await ctx.sql`update muro_respuestas set oculta = ${ctx.body.oculta !== false} where id = ${id} and muro = ${muro}`;
      // Volver a mostrarla también borra sus reportes (si no, seguiría oculta por ellos).
      if (ctx.body.oculta === false) await ctx.sql`delete from muro_reportes where respuesta_id = ${id}`;
      return { vista: await vista(ctx.sql, muro, yo, quien, jovenes) };
    },
  };
}

/** Para /cuidar y las pruebas: de qué tipo es un muro. */
export { tipoDe };
