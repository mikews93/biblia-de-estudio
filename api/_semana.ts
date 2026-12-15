// El resumen del domingo de Comunidad (doc «Comunidad sana en Zarza», idea 8): un solo aviso con lo humano de la
// semana (quién oró por ti, las reacciones, los comentarios, lo que leyeron tus amigos) en vez de un aviso por cada
// reacción. Lo manda api/notificaciones.ts el domingo, junto al recordatorio diario y a la misma hora.
//
// Las tablas son las de api/comunidades.ts. Si aún no existen (una base nueva) no se manda nada.

import type postgres from 'postgres';

import { resumenSemana, type Semana } from '../src/lib/cercaTexto';
import type { Aviso } from './_push';

type Sql = ReturnType<typeof postgres>;

/** ¿Es domingo en esta fecha local (AAAA-MM-DD)? */
export const esDomingo = (fecha: string) => new Date(`${fecha}T12:00:00Z`).getUTCDay() === 0;

export async function avisoSemana(sql: Sql, userId: string): Promise<Aviso | null> {
  try {
    const noBloqueado = (col: string) =>
      sql`not exists (select 1 from bloqueos b where (b.de = ${userId} and b.a = ${sql(col)}) or (b.de = ${sql(col)} and b.a = ${userId}))`;
    const [s] = await sql<Semana[]>`
      select
        (select count(distinct x.u)::int from (
          select o.usuario_id as u from orando o join peticiones p on p.id = o.peticion_id
            where p.usuario_id = ${userId} and o.creado > now() - interval '7 days'
          union select a.usuario_id from animos a join peticiones p on p.id = a.peticion_id
            where p.usuario_id = ${userId} and a.creado > now() - interval '7 days'
          union select g.usuario_id from me_gusta g join publicaciones p on p.id = g.publicacion_id
            where p.usuario_id = ${userId} and g.reaccion = 'ore' and g.creado > now() - interval '7 days'
        ) x where x.u <> ${userId} and ${noBloqueado('x.u')}) as oraron,
        (select count(*)::int from me_gusta g join publicaciones p on p.id = g.publicacion_id
          where p.usuario_id = ${userId} and g.usuario_id <> ${userId} and g.reaccion is distinct from 'ore'
            and g.creado > now() - interval '7 days' and ${noBloqueado('g.usuario_id')}) as reacciones,
        (select count(*)::int from comentarios c join publicaciones p on p.id = c.publicacion_id
          where p.usuario_id = ${userId} and c.usuario_id <> ${userId}
            and c.creado > now() - interval '7 days' and ${noBloqueado('c.usuario_id')}) as comentarios,
        (select count(distinct x.u)::int from (
          select g.usuario_id as u from me_gusta g join publicaciones p on p.id = g.publicacion_id
            where p.usuario_id = ${userId} and g.creado > now() - interval '7 days'
          union select c.usuario_id from comentarios c join publicaciones p on p.id = c.publicacion_id
            where p.usuario_id = ${userId} and c.creado > now() - interval '7 days'
        ) x where x.u <> ${userId} and ${noBloqueado('x.u')}) as ayudaste,
        (select count(*)::int from lecturas l join usuarios u on u.id = l.usuario_id
          where u.compartir_lecturas and l.dia > current_date - 7 and l.usuario_id in (
            select case when de = ${userId} then para else de end from amistades
            where aceptada and (de = ${userId} or para = ${userId}))) as "capitulosAmigos",
        (select count(*)::int from charlas c
          where c.usuario_id <> ${userId} and c.creado > now() - interval '7 days' and ${noBloqueado('c.usuario_id')}
            and c.usuario_id in (select case when de = ${userId} then para else de end from amistades
              where aceptada and (de = ${userId} or para = ${userId}))
            and exists (select 1 from lecturas m where m.usuario_id = ${userId} and m.libro = c.libro and m.capitulo = c.capitulo)) as charlas`;
    return s ? resumenSemana(s) : null;
  } catch (err) {
    console.error('resumen de la semana', err);
    return null;
  }
}
