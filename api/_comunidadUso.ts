// «Qué funciona en Comunidad» para /cuidar → Comunidad (Mike, 2026-12-14: «muy pocas interacciones… saber qué cosas
// funcionan, qué cosas no, cómo mejorarlas»). Dos fuentes, ninguna dice quién:
// - Lo que ya está en la base: publicaciones, reacciones, comentarios, amistades, charlas y oración, contado por clase de
//   publicación y sin quienes cuidan.
// - Las sumas anónimas del teléfono (api/_uso.ts, claves de src/lib/comunidadClaves.ts): quién vio, se quedó mirando,
//   pasó rápido o abrió cada clase de publicación, el embudo de Deslizar y cada video o carrusel de Rvela. Cada aparato
//   cuenta cada clave una vez al día, así que son «personas al día», no veces.

import type postgres from 'postgres';

import { ZARZA_ID } from '../src/lib/zarzaOficial';
import { HOY_SQL } from './_dia';
import { migrar } from './_esquema';
import { cuidadores } from './_senales';
import { USO_SCHEMA } from './_uso';

type Sql = ReturnType<typeof postgres>;

/** Una cuenta: si la tabla o la columna aún no existe (una base nueva), no hay dato. */
async function siHay<T>(consulta: () => Promise<T>): Promise<T | null> {
  try {
    return await consulta();
  } catch (err) {
    const code = (err as { code?: string }).code;
    if (code === '42P01' || code === '42703') return null;
    throw err;
  }
}

/** El grupo de una publicación en SQL, igual que grupoDe en src/lib/medirComunidad.ts. */
const GRUPO_SQL = `case
  when p.clave like 'medio:%' then case when p.tipo = 'video' then 'video' else 'carrusel' end
  when p.usuario_id = '${ZARZA_ID}' then case when p.datos->>'fijado' = 'true' then 'zarza-aviso' else 'zarza-dia' end
  else 'gente-' || p.tipo end`;

export type FilaGrupo = { grupo: string; publicaciones: number; autores: number; reacciones: number; quienesReaccionan: number; comentarios: number; quienesComentan: number };

export async function comunidadUso(sql: Sql, dias = 30) {
  const fuera = cuidadores();
  const hoy = sql.unsafe(HOY_SQL);
  // Las cuentas que se cuentan: todas menos las de quienes cuidan (y la de Zarza).
  const gente = sql`select id from usuarios where id <> ${ZARZA_ID} and (correo is null or not (lower(correo) = any(${fuera}::text[])))`;
  const desde = sql`now() - make_interval(days => ${dias})`;
  const grupo = sql.unsafe(GRUPO_SQL);

  // Por clase de publicación: cuántas hubo (solo las de personas cuentan como publicadas en la ventana), y cuántas
  // reacciones y comentarios recibieron en la ventana, de cuántas personas distintas.
  const porGrupo =
    (await siHay(
      () => sql<FilaGrupo[]>`
      with pub as (
        select ${grupo} as grupo, count(*)::int as publicaciones, count(distinct p.usuario_id)::int as autores
        from publicaciones p
        where p.creado > ${desde} and p.tipo <> 'lectura' and (p.usuario_id = ${ZARZA_ID} or p.usuario_id in (${gente}))
        group by 1
      ), rea as (
        select ${grupo} as grupo, count(*)::int as reacciones, count(distinct g.usuario_id)::int as quienes
        from me_gusta g join publicaciones p on p.id = g.publicacion_id
        where g.creado > ${desde} and g.usuario_id in (${gente}) group by 1
      ), com as (
        select ${grupo} as grupo, count(*)::int as comentarios, count(distinct c.usuario_id)::int as quienes
        from comentarios c join publicaciones p on p.id = c.publicacion_id
        where c.creado > ${desde} and c.usuario_id in (${gente}) group by 1
      )
      select coalesce(pub.grupo, rea.grupo, com.grupo) as grupo,
        coalesce(pub.publicaciones, 0) as publicaciones, coalesce(pub.autores, 0) as autores,
        coalesce(rea.reacciones, 0) as reacciones, coalesce(rea.quienes, 0) as "quienesReaccionan",
        coalesce(com.comentarios, 0) as comentarios, coalesce(com.quienes, 0) as "quienesComentan"
      from pub full join rea on rea.grupo = pub.grupo full join com on com.grupo = coalesce(pub.grupo, rea.grupo)`,
    )) ?? [];

  // Qué reacción se usa (Me gusta, Amén, Oré, Me habló).
  const reacciones =
    (await siHay(
      () => sql<{ reaccion: string; n: number }[]>`
      select coalesce(reaccion, 'megusta') as reaccion, count(*)::int as n from me_gusta
      where creado > ${desde} and usuario_id in (${gente}) group by 1 order by 2 desc`,
    )) ?? [];

  // Cuántas personas hicieron algo en Comunidad en la ventana (publicar, reaccionar, comentar, charlar, orar).
  const [personas] =
    (await siHay(
      () => sql<{ alguna: number; publican: number; reaccionan: number; comentan: number }[]>`
      with a as (
        select usuario_id, 'publican' as que from publicaciones where creado > ${desde} and tipo <> 'lectura'
        union all select usuario_id, 'reaccionan' from me_gusta where creado > ${desde}
        union all select usuario_id, 'comentan' from comentarios where creado > ${desde}
      )
      select count(distinct usuario_id)::int as alguna,
        count(distinct usuario_id) filter (where que = 'publican')::int as publican,
        count(distinct usuario_id) filter (where que = 'reaccionan')::int as reaccionan,
        count(distinct usuario_id) filter (where que = 'comentan')::int as comentan
      from a where usuario_id in (${gente})`,
    )) ?? [null];

  // La red: sin amigos no hay muro. Cuántas cuentas tienen al menos un amigo, y las amistades que esperan respuesta.
  const [red] =
    (await siHay(
      () => sql<{ cuentas: number; conAmigos: number; amistades: number; pendientes: number; nuevasAmistades: number }[]>`
      with ok as (
        select de as a, para as b from amistades where aceptada union select para, de from amistades where aceptada
      )
      select (select count(*)::int from usuarios where id in (${gente})) as cuentas,
        (select count(distinct a)::int from ok where a in (${gente}) and b in (${gente})) as "conAmigos",
        (select count(*)::int from amistades where aceptada and de in (${gente}) and para in (${gente})) as amistades,
        (select count(*)::int from amistades where not aceptada and de in (${gente}) and para in (${gente})) as pendientes,
        (select count(*)::int from amistades where aceptada and creado > ${desde} and de in (${gente})) as "nuevasAmistades"`,
    )) ?? [null];

  // Lo de «Cerca de ti»: leer juntos y orar.
  const charlas = await siHay(async () => {
    const [r] = await sql<{ n: number; personas: number }[]>`
      select count(*)::int as n, count(distinct usuario_id)::int as personas from charlas
      where creado > ${desde} and usuario_id in (${gente})`;
    return r;
  });
  const oracion = await siHay(async () => {
    const [r] = await sql<{ peticiones: number; oraron: number }[]>`
      select (select count(*)::int from peticiones where creado > ${desde} and usuario_id in (${gente})) as peticiones,
        (select count(distinct usuario_id)::int from orando where creado > ${desde} and usuario_id in (${gente})) as oraron`;
    return r;
  });

  // Las sumas anónimas del teléfono en la ventana: claves de Comunidad, embudo, pantalla y cada medio.
  await migrar(sql, USO_SCHEMA);
  const anonimas = await sql<{ clave: string; n: number; semana: number }[]>`
    select clave, sum(n)::int as n, coalesce(sum(n) filter (where dia > ${hoy} - 7), 0)::int as semana
    from uso_diario
    where dia > ${hoy} - ${dias}::int
      and (clave like 'com:%' or clave like 'embudo:%' or clave like 'medio:%' or clave in ('pantalla:comunidades', 'funcion:comunidad'))
    group by clave`;
  // Desde cuándo hay sumas de Comunidad (para no leer «cero» como «nadie»).
  const [{ primera }] = await sql<{ primera: string | null }[]>`
    select to_char(min(dia), 'YYYY-MM-DD') as primera from uso_diario where clave like 'com:%' or clave like 'embudo:%'`;

  // Cada video o carrusel de Rvela: lo que dicen la base (reacciones y comentarios de siempre) y las sumas anónimas.
  const medios =
    (await siHay(
      () => sql<{ id: string; tipo: string; texto: string | null; portada: string | null; veces: number; reacciones: number; comentarios: number }[]>`
      select m.id::text, m.tipo, left(m.texto, 140) as texto,
        case when m.tipo = 'video' then null else m.urls->>0 end as portada, m.veces,
        (select count(*)::int from me_gusta g where g.publicacion_id = p.id and g.usuario_id in (${gente})) as reacciones,
        (select count(*)::int from comentarios c where c.publicacion_id = p.id and c.usuario_id in (${gente})) as comentarios
      from zarza_medios m
      left join publicaciones p on p.usuario_id = ${ZARZA_ID} and p.clave = 'medio:' || m.id::text`,
    )) ?? [];
  const porMedio = new Map<string, Record<string, number>>();
  for (const a of anonimas) {
    const [tipo, evento, id] = a.clave.split(':');
    if (tipo !== 'medio') continue;
    porMedio.set(id, { ...(porMedio.get(id) ?? {}), [evento]: a.n });
  }

  return {
    dias,
    desde: primera,
    porGrupo,
    reacciones,
    personas: personas ?? null,
    red: red ?? null,
    charlas,
    oracion,
    anonimas: anonimas.filter((a) => !a.clave.startsWith('medio:')),
    medios: medios
      .map((m) => ({ ...m, uso: porMedio.get(m.id) ?? {} }))
      .sort((a, b) => (b.uso.ver ?? 0) - (a.uso.ver ?? 0) || b.reacciones + b.comentarios - (a.reacciones + a.comentarios)),
  };
}

export type ComunidadUso = Awaited<ReturnType<typeof comunidadUso>>;
