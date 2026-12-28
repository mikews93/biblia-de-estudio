// «La Biblia en un año» acompañados (Mike, 2026-12-27; reglas en src/lib/juntosAnio.ts):
//  - planDeAmigo: dónde va quien te invitó (con su código de amistad), para empezar donde va.
//  - leerCon: empezar con quien te invitó. Quedan amigos, se anota la invitación (para su regalo) y entras al grupo
//    «Leyendo con Ana», que es de quien invita y donde leen todos los que llegaron con su enlace.
//  - grupoAbierto: un grupo con gente que no se conoce y hace el plan (hasta MAX_ABIERTO; Modo Jóvenes aparte).
//  - recordarGrupo: un aviso a quienes del grupo no han leído lo de hoy. Una vez al día por quien recuerda, y a cada
//    persona le llega a lo más uno por grupo al día. Respeta el silencio del grupo y los bloqueos.
//  - compania: a quiénes invitaste al plan y cuánto llevan (el regalo: un dramatizado por cada uno que ya lee, hasta 3).
//
// El guion bajo hace que Vercel no la publique como función.
import type postgres from 'postgres';

import { notifyUser } from './_push';
import {
  type Abierto,
  avanceDelPlan,
  avisoEmpezo,
  avisoRecordar,
  invitadoActivo,
  leidasDeClaves,
  MAX_ABIERTO,
  nombreAbierto,
  nombreGrupoCon,
  regalosPorInvitar,
} from '../src/lib/juntosAnio';
import { planById } from '../src/lib/planesCatalogo';
import { diasDeReto, parseRetoId } from '../src/lib/temporadas';

type Sql = ReturnType<typeof postgres>;
type Json = Record<string, unknown>;
type Ctx = { sql: Sql; body: Json; request: Request };
type User = { id: string; nombre: string };

export const JUNTOS_SCHEMA = `
-- Quién invitó a quién a un plan (La Biblia en un año): el regalo de quien invita se cuenta aquí.
create table if not exists invitados_plan (
  plan text not null,
  invitado uuid not null references usuarios on delete cascade,
  anfitrion uuid not null references usuarios on delete cascade,
  creado timestamptz not null default now(),
  primary key (plan, invitado)
);
create index if not exists invitados_plan_anfitrion on invitados_plan (anfitrion, plan);
-- Un grupo abierto (gente que no se conoce y hace el plan): 'todos' o 'jovenes'. Null en los demás.
alter table grupos add column if not exists abierto text;
-- El grupo «Leyendo con Ana»: de quien invita, uno por plan.
alter table grupos add column if not exists anfitrion uuid references usuarios on delete set null;
create table if not exists recordatorios (
  grupo_id uuid not null references grupos on delete cascade,
  de uuid not null references usuarios on delete cascade,
  para uuid not null references usuarios on delete cascade,
  dia date not null,
  primary key (grupo_id, para, dia)
);
create index if not exists recordatorios_de on recordatorios (grupo_id, de, dia);
`;

type Helpers = {
  auth: (sql: Sql, request: Request) => Promise<User>;
  fail: (message: string, status?: number) => Error;
  /** El código de amistad de la cuenta (se crea si no tiene): va en el enlace para invitar al plan. */
  codigoDe: (sql: Sql, usuarioId: string) => Promise<string>;
  /** Crea un grupo con código y devuelve su id. */
  crearGrupo: (sql: Sql, campos: { nombre: string; tipo: string; plan_reto: string }) => Promise<string>;
  /** La lectura de hoy del grupo y quién ya la leyó (si soy miembro; si no, lanza). */
  lecturaDeGrupo: (
    sql: Sql,
    user: User,
    grupo: unknown,
    hoy: string,
  ) => Promise<{ id: string; nombre: string; lectura: string | null; activa: boolean; leyeron: Set<string> }>;
};

/** Un plan de La Biblia en un año válido («biblia-anio-2027»): su id y sus días. */
function planDe(id: unknown, fail: Helpers['fail']) {
  const p = typeof id === 'string' ? parseRetoId(id) : null;
  const def = p && planById(p.def);
  const year = new Date().getFullYear();
  if (!p || !def?.season || !def.porDia || Math.abs(p.year - year) > 1) throw fail('Plan no válido', 400);
  return { id: `${def.id}-${p.year}`, dias: diasDeReto(def) };
}

const limpiarCodigo = (c: unknown) =>
  String(c ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');

const hoyDe = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : new Date().toISOString().slice(0, 10));

const sinBloqueo = (sql: Sql, a: string, b: string | postgres.PendingQuery<postgres.Row[]>) => sql`
  not exists (select 1 from bloqueos k where (k.de = ${a} and k.a = ${b}) or (k.de = ${b} and k.a = ${a}))`;

/** Lo que lleva cada persona de un plan: id → { hechos, siguiente }. */
async function avances(sql: Sql, ids: string[], plan: { id: string; dias: number[][] }) {
  const out = new Map<string, ReturnType<typeof avanceDelPlan> & { enPlan: boolean }>();
  if (!ids.length) return out;
  const filas = await sql<{ usuario_id: string; clave: string }[]>`
    select usuario_id, clave from datos
    where usuario_id = any(${ids}::uuid[]) and almacen = 'planes' and (clave = ${plan.id} or clave like ${`${plan.id}/d/%`})`;
  const porUsuario = new Map<string, string[]>();
  for (const f of filas) porUsuario.set(f.usuario_id, [...(porUsuario.get(f.usuario_id) ?? []), f.clave]);
  for (const id of ids) {
    const claves = porUsuario.get(id) ?? [];
    out.set(id, { ...avanceDelPlan(leidasDeClaves(plan.id, claves), plan.dias), enPlan: claves.length > 0 });
  }
  return out;
}

/** Los invitados de una cuenta que ya leen (en cualquier plan de La Biblia en un año): para el regalo. */
export async function invitadosActivos(sql: Sql, usuarioId: string): Promise<number> {
  const filas = await sql<{ plan: string; invitado: string }[]>`
    select plan, invitado from invitados_plan where anfitrion = ${usuarioId}`.catch(() => []);
  let activos = 0;
  const porPlan = new Map<string, string[]>();
  for (const f of filas) porPlan.set(f.plan, [...(porPlan.get(f.plan) ?? []), f.invitado]);
  for (const [planId, ids] of porPlan) {
    const p = parseRetoId(planId);
    const def = p && planById(p.def);
    if (!def?.porDia) continue;
    const av = await avances(sql, ids, { id: planId, dias: diasDeReto(def) });
    activos += [...av.values()].filter((a) => invitadoActivo(a.hechos)).length;
  }
  return activos;
}

/** Los dramatizados extra que regalan los invitados que ya leen (0 a 3). */
export const dramatizadosPorInvitar = async (sql: Sql, usuarioId: string) => regalosPorInvitar(await invitadosActivos(sql, usuarioId));

export function juntosActions({ auth, fail, codigoDe, crearGrupo, lecturaDeGrupo }: Helpers) {
  async function anfitrionDe(sql: Sql, codigo: unknown) {
    const c = limpiarCodigo(codigo);
    const [p] = c
      ? await sql<{ id: string; nombre: string; foto: string | null }[]>`select id, nombre, foto from usuarios where codigo = ${c}`
      : [];
    if (!p) throw fail('Ese enlace de invitación no existe', 404);
    return p;
  }

  return {
    /** Dónde va quien te invitó (sin cuenta también: el enlace ya es de quien lo compartió). */
    async planDeAmigo({ sql, body, request }: Ctx) {
      const plan = planDe(body.plan, fail);
      const p = await anfitrionDe(sql, body.codigo);
      const yo = request.headers.get('authorization') ? await auth(sql, request).catch(() => null) : null;
      const av = (await avances(sql, [p.id], plan)).get(p.id)!;
      const amigo = { nombre: p.nombre, foto: p.foto, hechos: av.hechos, siguiente: av.enPlan ? av.siguiente : 0, enPlan: av.enPlan };
      return { amigo: { ...amigo, soyYo: yo?.id === p.id } };
    },

    /** Empezar con quien te invitó: amigos, la invitación anotada y su grupo «Leyendo con …» (se crea la primera vez). */
    async leerCon({ sql, body, request }: Ctx) {
      const user = await auth(sql, request);
      const plan = planDe(body.plan, fail);
      const host = await anfitrionDe(sql, body.codigo);
      if (host.id === user.id) throw fail('Este es tu propio enlace', 400);
      const [libre] = await sql`select 1 as ok where ${sinBloqueo(sql, user.id, host.id)}`;
      if (!libre) throw fail('Esa persona ya no está en la comunidad', 404);
      const hechas = await sql`
        update amistades set aceptada = true where (de = ${user.id} and para = ${host.id}) or (de = ${host.id} and para = ${user.id}) returning 1`;
      if (!hechas.length) await sql`insert into amistades (de, para, aceptada) values (${host.id}, ${user.id}, true) on conflict do nothing`;
      await sql`update usuarios set invitado_por = ${host.id} where id = ${user.id} and invitado_por is null`;
      const [nueva] = await sql`
        insert into invitados_plan (plan, invitado, anfitrion) values (${plan.id}, ${user.id}, ${host.id})
        on conflict do nothing returning 1`;
      let [g] = await sql<{ id: string }[]>`
        select id from grupos where anfitrion = ${host.id} and plan_reto = ${plan.id} order by id limit 1`;
      if (!g) {
        const id = await crearGrupo(sql, { nombre: nombreGrupoCon(host.nombre), tipo: 'amigos', plan_reto: plan.id });
        await sql`update grupos set anfitrion = ${host.id} where id = ${id}`;
        await sql`insert into miembros (grupo_id, usuario_id, rol) values (${id}, ${host.id}, 'admin') on conflict do nothing`;
        g = { id };
      }
      await sql`insert into miembros (grupo_id, usuario_id, rol) values (${g.id}, ${user.id}, 'miembro') on conflict do nothing`;
      if (nueva) await notifyUser(sql, host.id, { ...avisoEmpezo(user.nombre), url: `/grupos/${g.id}`, tag: `leer-con-${user.id}` });
      return { grupo: g.id, anfitrion: { id: host.id, nombre: host.nombre } };
    },

    /** Entrar a un grupo abierto del plan con lugar, o abrir uno nuevo. Nunca con alguien bloqueado. */
    async grupoAbierto({ sql, body, request }: Ctx) {
      const user = await auth(sql, request);
      const plan = planDe(body.plan, fail);
      const abierto: Abierto = body.jovenes === true ? 'jovenes' : 'todos';
      const [ya] = await sql<{ id: string }[]>`
        select g.id from grupos g join miembros m on m.grupo_id = g.id and m.usuario_id = ${user.id}
        where g.abierto = ${abierto} and g.plan_reto = ${plan.id} limit 1`;
      if (ya) return { grupo: ya.id, nuevo: false };
      // El más lleno que aún tiene lugar: así los grupos se llenan y no quedan muchos de dos
      const [g] = await sql<{ id: string }[]>`
        select g.id from grupos g
        where g.abierto = ${abierto} and g.plan_reto = ${plan.id}
          and (select count(*) from miembros m where m.grupo_id = g.id) < ${MAX_ABIERTO}
          and not exists (
            select 1 from miembros m join bloqueos k on (k.de = m.usuario_id and k.a = ${user.id}) or (k.de = ${user.id} and k.a = m.usuario_id)
            where m.grupo_id = g.id)
        order by (select count(*) from miembros m where m.grupo_id = g.id) desc, g.id
        limit 1`;
      let id = g?.id;
      let nuevo = false;
      if (!id) {
        const [{ n }] = await sql<{ n: number }[]>`select count(*)::int + 1 as n from grupos where abierto = ${abierto} and plan_reto = ${plan.id}`;
        id = await crearGrupo(sql, { nombre: nombreAbierto(n, abierto), tipo: 'amigos', plan_reto: plan.id });
        await sql`update grupos set abierto = ${abierto} where id = ${id}`;
        nuevo = true;
      }
      // En un grupo abierto nadie administra: así nadie lo cambia ni lo cierra para los demás
      await sql`insert into miembros (grupo_id, usuario_id, rol) values (${id}, ${user.id}, 'miembro') on conflict do nothing`;
      return { grupo: id, nuevo };
    },

    /** Recordar la lectura de hoy a quienes del grupo aún no la leen. */
    async recordarGrupo({ sql, body, request }: Ctx) {
      const user = await auth(sql, request);
      const hoy = hoyDe(body.hoy);
      const g = await lecturaDeGrupo(sql, user, body.grupo, hoy);
      if (!g.activa) throw fail('Hoy el grupo no tiene lectura', 400);
      const [hecho] = await sql`select 1 from recordatorios where grupo_id = ${g.id} and de = ${user.id} and dia = ${hoy} limit 1`;
      if (hecho) throw fail('Ya les recordaste hoy. Mañana puedes hacerlo otra vez.', 429);
      const faltan = await sql<{ usuario_id: string }[]>`
        select m.usuario_id from miembros m
        where m.grupo_id = ${g.id} and m.usuario_id <> ${user.id} and m.avisos
          and not (m.usuario_id = any(${[...g.leyeron]}::uuid[]))
          and not exists (select 1 from bloqueos k where (k.de = m.usuario_id and k.a = ${user.id}) or (k.de = ${user.id} and k.a = m.usuario_id))
          and not exists (select 1 from recordatorios r where r.grupo_id = ${g.id} and r.para = m.usuario_id and r.dia = ${hoy})`;
      const aviso = avisoRecordar(user.nombre, g.nombre, g.lectura);
      let avisados = 0;
      for (const f of faltan) {
        const [nuevo] = await sql`
          insert into recordatorios (grupo_id, de, para, dia) values (${g.id}, ${user.id}, ${f.usuario_id}, ${hoy})
          on conflict do nothing returning 1`;
        if (!nuevo) continue;
        await notifyUser(sql, f.usuario_id, { ...aviso, url: `/grupos/${g.id}`, tag: `recordar-${g.id}-${hoy}` });
        avisados++;
      }
      // Aunque no hubiera a quién avisar, queda anotado: un toque por día
      if (!avisados) await sql`insert into recordatorios (grupo_id, de, para, dia) values (${g.id}, ${user.id}, ${user.id}, ${hoy}) on conflict do nothing`;
      return { avisados };
    },

    /** A quiénes invité al plan y cuánto llevan. */
    async compania({ sql, body, request }: Ctx) {
      const user = await auth(sql, request);
      const plan = planDe(body.plan, fail);
      const filas = await sql<{ id: string; nombre: string; foto: string | null }[]>`
        select u.id, u.nombre, u.foto from invitados_plan i join usuarios u on u.id = i.invitado
        where i.anfitrion = ${user.id} and i.plan = ${plan.id} and ${sinBloqueo(sql, user.id, sql`u.id`)}
        order by i.creado`;
      const av = await avances(sql, filas.map((f) => f.id), plan);
      const invitados = filas.map((f) => ({ ...f, hechos: av.get(f.id)?.hechos ?? 0 }));
      const activos = await invitadosActivos(sql, user.id);
      return { codigo: await codigoDe(sql, user.id), invitados, activos, regalos: regalosPorInvitar(activos) };
    },
  };
}
