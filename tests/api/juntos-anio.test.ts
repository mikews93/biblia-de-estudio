// La Biblia en un año acompañados (api/_juntosAnio.ts): dónde va quien invita, empezar con su enlace y leer en su
// grupo, el regalo por invitar, recordar la lectura del día y los grupos abiertos. Necesita DATABASE_URL.
import postgres from 'postgres';
import { beforeAll, describe, expect, it } from 'vitest';

import { dramatizadosExtra } from '../../api/_premiosAnio';
import { planById } from '../../src/lib/planesCatalogo';
import { diasDeReto, nextSeason } from '../../src/lib/temporadas';
import { client, DB_URL, ensureSchema, Post, prepareEnv, unique } from './helpers';

const HOY = new Date().toISOString().slice(0, 10);
const def = planById('biblia-anio')!;
const run = nextSeason(def)!;
const PLAN = `biblia-anio-${run.year}`;
const dias = diasDeReto(def);

let POST: Post;
let call: ReturnType<typeof client>;

beforeAll(async () => {
  if (!DB_URL) return;
  await prepareEnv();
  ({ POST } = await import('../../api/comunidades'));
  call = client(POST, HOY);
  await ensureSchema(POST);
});

async function persona(name: string) {
  const { nombre } = unique(name);
  const r = await call<{ llave: string; usuario: { id: string } }>('registrarse', { nombre });
  expect(r.status).toBe(200);
  return { llave: r.json.llave, id: r.json.usuario.id, nombre };
}

/** Marca leídos los primeros `n` días del plan en los datos sincronizados de la cuenta. */
async function leerDias(sql: postgres.Sql, id: string, n: number) {
  await sql`insert into datos (usuario_id, almacen, clave, valor, t) values (${id}, 'planes', ${PLAN}, ${sql.json({ def: 'biblia-anio' })}, 1) on conflict do nothing`;
  for (const i of dias.slice(0, n).flat()) {
    await sql`insert into datos (usuario_id, almacen, clave, valor, t) values (${id}, 'planes', ${`${PLAN}/d/${i}`}, ${sql.json(HOY)}, 1) on conflict do nothing`;
  }
}

describe('La Biblia en un año acompañados', () => {
  it.skipIf(!DB_URL)('quien llega invitado empieza donde va, lee en su grupo y quien invita gana su regalo', async () => {
    const sql = postgres(DB_URL!, { max: 1, onnotice: () => {} });
    try {
      await sql.unsafe(`create sequence if not exists datos_seq;
        create table if not exists datos (usuario_id uuid not null references usuarios on delete cascade, almacen text not null,
          clave text not null, valor jsonb, t bigint not null, seq bigint not null default nextval('datos_seq'),
          primary key (usuario_id, almacen, clave));`);
      const ana = await persona('Ana');
      const beto = await persona('Beto');

      const vacia = await call<{ codigo: string; invitados: unknown[]; regalos: number }>('compania', { plan: PLAN }, ana.llave);
      expect(vacia.status).toBe(200);
      expect(vacia.json.invitados).toEqual([]);
      const codigo = vacia.json.codigo;

      await leerDias(sql, ana.id, 3);
      const donde = await call<{ amigo: { hechos: number; siguiente: number; enPlan: boolean; soyYo: boolean } }>('planDeAmigo', { codigo, plan: PLAN });
      expect(donde.json.amigo).toMatchObject({ hechos: 3, siguiente: 3, enPlan: true, soyYo: false });
      expect((await call('planDeAmigo', { codigo, plan: PLAN }, ana.llave)).json.amigo.soyYo).toBe(true);
      expect((await call('planDeAmigo', { codigo, plan: 'biblia-anio-1990' })).status).toBe(400);

      expect((await call('leerCon', { codigo, plan: PLAN }, ana.llave)).status).toBe(400);
      const con = await call<{ grupo: string }>('leerCon', { codigo, plan: PLAN }, beto.llave);
      expect(con.status).toBe(200);
      const otra = await call<{ grupo: string }>('leerCon', { codigo, plan: PLAN }, beto.llave);
      expect(otra.json.grupo).toBe(con.json.grupo);
      const [g] = await sql<{ nombre: string; anfitrion: string; plan_reto: string }[]>`select nombre, anfitrion, plan_reto from grupos where id = ${con.json.grupo}`;
      expect(g).toMatchObject({ anfitrion: ana.id, plan_reto: PLAN });
      expect(g.nombre).toMatch(/^Leyendo con /);
      const miembros = await sql`select usuario_id, rol from miembros where grupo_id = ${con.json.grupo} order by rol`;
      expect(miembros.map((m) => m.rol)).toEqual(['admin', 'miembro']);
      const [amistad] = await sql`select aceptada from amistades where (de = ${ana.id} and para = ${beto.id}) or (de = ${beto.id} and para = ${ana.id})`;
      expect(amistad.aceptada).toBe(true);

      // Aún no lleva una semana: no hay regalo
      expect((await call<{ regalos: number }>('compania', { plan: PLAN }, ana.llave)).json.regalos).toBe(0);
      expect(await dramatizadosExtra(sql, ana.id)).toBe(0);
      await leerDias(sql, beto.id, 5);
      const ya = await call<{ invitados: { id: string; hechos: number }[]; activos: number; regalos: number }>('compania', { plan: PLAN }, ana.llave);
      expect(ya.json.invitados).toEqual([expect.objectContaining({ id: beto.id, hechos: 5 })]);
      expect(ya.json).toMatchObject({ activos: 1, regalos: 1 });
      expect(await dramatizadosExtra(sql, ana.id)).toBe(1);

      // Recordar: en un día con lectura del plan, a quien no ha leído; una vez al día
      const diaPlan = run.dates[0];
      const recordar = (llave: string) => call<{ avisados: number; error?: string }>('recordarGrupo', { grupo: con.json.grupo, hoy: diaPlan }, llave);
      const r1 = await recordar(ana.llave);
      expect(r1.status).toBe(200);
      expect(r1.json.avisados).toBe(1);
      expect((await recordar(ana.llave)).status).toBe(429);
      // A Ana ya le recordaron hoy? No: Beto puede recordarle a ella
      expect((await recordar(beto.llave)).json.avisados).toBe(1);
      expect((await call('recordarGrupo', { grupo: con.json.grupo, hoy: diaPlan }, (await persona('Ajeno')).llave)).status).toBe(403);
      // Sin dejar a nadie «en el plan» para las demás pruebas (la víspera del pódcast mira quién va en él)
      await sql`delete from datos where usuario_id in (${ana.id}, ${beto.id}) and almacen = 'planes'`;
    } finally {
      await sql.end();
    }
  });

  it.skipIf(!DB_URL)('los grupos abiertos juntan a quienes hacen el plan, sin administrador y nunca con alguien bloqueado', async () => {
    const sql = postgres(DB_URL!, { max: 1, onnotice: () => {} });
    try {
      // Empieza limpio: los de otras pruebas no cuentan
      await sql`delete from grupos where abierto is not null and plan_reto = ${PLAN}`;
      const a = await persona('Abierta');
      const b = await persona('Abierto');
      const c = await persona('Otra');
      const ga = await call<{ grupo: string; nuevo: boolean }>('grupoAbierto', { plan: PLAN }, a.llave);
      expect(ga.json.nuevo).toBe(true);
      const gb = await call<{ grupo: string; nuevo: boolean }>('grupoAbierto', { plan: PLAN }, b.llave);
      expect(gb.json).toEqual({ grupo: ga.json.grupo, nuevo: false });
      expect((await call('grupoAbierto', { plan: PLAN }, b.llave)).json.grupo).toBe(ga.json.grupo);
      const roles = await sql`select rol from miembros where grupo_id = ${ga.json.grupo}`;
      expect(roles.every((r) => r.rol === 'miembro')).toBe(true);

      await call('bloquear', { usuario: a.id }, c.llave);
      const gc = await call<{ grupo: string; nuevo: boolean }>('grupoAbierto', { plan: PLAN }, c.llave);
      expect(gc.json.grupo).not.toBe(ga.json.grupo);

      // Los de Modo Jóvenes van aparte
      const j = await persona('Joven');
      const gj = await call<{ grupo: string }>('grupoAbierto', { plan: PLAN, jovenes: true }, j.llave);
      expect([ga.json.grupo, gc.json.grupo]).not.toContain(gj.json.grupo);

      // Al salir alguien, nadie queda de administrador
      await call('salir', { grupo: ga.json.grupo }, a.llave);
      const quedan = await sql`select rol from miembros where grupo_id = ${ga.json.grupo}`;
      expect(quedan.map((r) => r.rol)).toEqual(['miembro']);
    } finally {
      await sql.end();
    }
  });
});
