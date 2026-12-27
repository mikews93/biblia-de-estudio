// «Retos de preguntas» (api/_retos.ts, por /api/comunidades) contra un Postgres de verdad (DATABASE_URL).
import { randomUUID } from 'node:crypto';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { capitulosDelDia, codigoRetoDia, fuentesDelDia } from '../../src/lib/retoDelDia';
import { retoSemana } from '../../src/lib/retoTexto';
import { client, DB_URL, ensureSchema, Post, prepareEnv, unique } from './helpers';

const HOY = new Date().toISOString().slice(0, 10);
let POST: Post;
let call: ReturnType<typeof client>;
let sql: ReturnType<typeof postgres>;

const REPASO = [1, 2, 3, 4]
  .map((n) => `P: Pregunta ${n} del capítulo\nA) Uno\nB) Dos\nC) Tres\nD) Cuatro\nR: B\nV: Juan 3:${n}`)
  .join('\n\n');

const PREGUNTAS = [0, 1, 2].map((n) => ({ texto: `¿Pregunta ${n}?`, opciones: ['Sí', 'No', 'Tal vez'], correcta: n, cita: 'Hechos 17:11' }));

beforeAll(async () => {
  await prepareEnv();
  ({ POST } = await import('../../api/comunidades'));
  call = client(POST, HOY);
  if (DB_URL) {
    await ensureSchema(POST);
    sql = postgres(DB_URL, { max: 1, onnotice: () => {} });
  }
});

afterAll(async () => {
  await sql?.end();
});

async function persona(name: string) {
  const { nombre } = unique(name);
  const r = await call<{ llave: string; usuario: { id: string } }>('registrarse', { nombre });
  expect(r.status).toBe(200);
  return { llave: r.json.llave, id: r.json.usuario.id, nombre };
}

async function grupoCon(a: { llave: string }, b: { llave: string }) {
  const g = await call('crearGrupo', { nombre: 'Célula de prueba', tipo: 'celula' }, a.llave);
  expect(g.status).toBe(200);
  const id = g.json.id as string;
  const [{ codigo }] = await sql<{ codigo: string }[]>`select codigo from grupos where id = ${id}`;
  expect((await call('unirse', { codigo }, b.llave)).status).toBe(200);
  return id;
}

describe.skipIf(!DB_URL)('retos de preguntas', () => {
  it('el reto del mensaje: respuestas en orden, votos desde 3, muro tras la abierta y «Cómo va»', async () => {
    const pastor = await persona('Pastor');
    const creado = await call('retoCrear', { tipo: 'mensaje', titulo: 'Los nobles de Berea', pasaje: 'Hechos 17:10-12', preguntas: PREGUNTAS, tarea: 'Lee Hechos 17 cada día', evento: 'ABC234' }, pastor.llave);
    expect(creado.status).toBe(200);
    const codigo = creado.json.codigo as string;
    expect(codigo).toMatch(/^[A-Y2-9]{6}$/);

    // Sin cuenta, con el id del teléfono. La correcta no viaja antes de responder.
    const tel = () => randomUUID();
    const t1 = tel();
    const ver = await call('retoVer', { codigo, participante: t1 });
    expect(ver.status).toBe(200);
    expect(ver.json.reto.preguntas[0]).not.toHaveProperty('correcta');
    expect(ver.json.reto.muro).toBeNull();

    // Fuera de orden no se puede.
    expect((await call('retoResponder', { codigo, participante: t1, pregunta: 1, opcion: 0 })).status).toBe(409);
    const r1 = await call('retoResponder', { codigo, participante: t1, pregunta: 0, opcion: 0 });
    expect(r1.json.resultado).toMatchObject({ correcta: 0, elegida: 0, votos: null });
    // Responder otra vez no cambia nada.
    const r1b = await call('retoResponder', { codigo, participante: t1, pregunta: 0, opcion: 2 });
    expect(r1b.json.resultado.elegida).toBe(0);

    // Con tres personas ya hay votos.
    for (const t of [tel(), tel()]) await call('retoResponder', { codigo, participante: t, pregunta: 0, opcion: 1 });
    const r3 = await call('retoVer', { codigo, participante: t1 });
    expect(r3.json.reto.yo.resultados[0].votos).toEqual([1, 2, 0]);

    // La abierta pide responder todas antes.
    expect((await call('retoAbierta', { codigo, participante: t1, texto: 'Leer más' })).status).toBe(409);
    await call('retoResponder', { codigo, participante: t1, pregunta: 1, opcion: 1 });
    await call('retoResponder', { codigo, participante: t1, pregunta: 2, opcion: 0 });
    const ab = await call('retoAbierta', { codigo, participante: t1, texto: 'Voy a leer con mi hijo' });
    expect(ab.status).toBe(200);
    expect(ab.json.reto.yo.terminado).toBe(true);
    expect(ab.json.reto.muro).toEqual([expect.objectContaining({ texto: 'Voy a leer con mi hijo', nombre: null, mia: true })]);

    expect((await call('retoSumarse', { codigo, participante: t1 })).json).toMatchObject({ sumado: true, sumados: null });

    // La congregación lo encuentra desde el evento.
    expect((await call('retoDeEvento', { evento: 'abc234' })).json.reto.codigo).toBeTruthy();

    // Cómo va: solo quien lo creó.
    const otro = await persona('Otro');
    expect((await call('retoComoVa', { codigo }, otro.llave)).status).toBe(403);
    const como = await call('retoComoVa', { codigo }, pastor.llave);
    expect(como.json.comoVa).toMatchObject({ participantes: 3, terminaron: 1, sumados: 1, abiertas: 1 });
    const id = como.json.comoVa.muro[0].id as number;
    await call('retoOcultar', { codigo, id, oculta: true }, pastor.llave);
    const t4 = tel();
    for (let i = 0; i < 3; i++) await call('retoResponder', { codigo, participante: t4, pregunta: i, opcion: 0 });
    const ab4 = await call('retoAbierta', { codigo, participante: t4, texto: 'Orar más' });
    expect(ab4.json.reto.muro.map((m: { texto: string }) => m.texto)).toEqual(['Orar más']);
  });

  it('valida las preguntas del mensaje', async () => {
    const p = await persona('Pastora');
    const r = await call('retoCrear', { tipo: 'mensaje', titulo: 'X', preguntas: [{ texto: 'a', opciones: ['b'], correcta: 0 }] }, p.llave);
    expect(r.status).toBe(400);
    expect((await call('retoCrear', { tipo: 'mensaje', titulo: 'X', preguntas: PREGUNTAS })).status).toBe(401);
  });

  it('el reto de la semana sale del repaso guardado del capítulo; nombres solo de amigos', async () => {
    const s = retoSemana(HOY);
    await sql`create table if not exists herramientas_ia (herramienta text not null, libro text not null, capitulo int not null,
      texto text not null, fuentes jsonb not null, modelo text, creado timestamptz not null default now(), primary key (herramienta, libro, capitulo))`;
    await sql`delete from retos where codigo = ${s.codigo}`;
    await sql`delete from herramientas_ia where herramienta = 'repaso' and libro = ${s.libro} and capitulo = ${s.capitulo}`;
    const t = randomUUID();
    const sin = await call('retosParaMi', { participante: t });
    expect(sin.json.pendiente).toEqual({ libro: s.libro, capitulo: s.capitulo });

    await sql`insert into herramientas_ia (herramienta, libro, capitulo, texto, fuentes) values ('repaso', ${s.libro}, ${s.capitulo}, ${REPASO}, '[]')`;
    const con = await call('retosParaMi', { participante: t });
    expect(con.json.pendiente).toBeUndefined();
    const semana = con.json.retos.find((r: { tipo: string }) => r.tipo === 'semana');
    expect(semana).toMatchObject({ codigo: s.codigo, de: 'Zarza', preguntas: 5 });

    // Amigos: Ana lo termina y Beto (su amigo) ve su nombre.
    const ana = await persona('Ana');
    const beto = await persona('Beto');
    await sql`insert into amistades (de, para, aceptada) values (${ana.id}, ${beto.id}, true) on conflict do nothing`;
    for (let i = 0; i < 4; i++) await call('retoResponder', { codigo: s.codigo, pregunta: i, opcion: 1 }, ana.llave);
    await call('retoAbierta', { codigo: s.codigo, texto: 'Gracias', anonima: false }, ana.llave);
    const vb = await call('retoVer', { codigo: s.codigo }, beto.llave);
    expect(vb.json.reto.presencia.amigos).toContain(ana.nombre.split(' ')[0]);
  });

  it('el reto de cada día de La Biblia en un año: sale del repaso y de un juego, igual para todos y fuera de las tarjetas', async () => {
    await sql`create table if not exists herramientas_ia (herramienta text not null, libro text not null, capitulo int not null,
      texto text not null, fuentes jsonb not null, modelo text, creado timestamptz not null default now(), primary key (herramienta, libro, capitulo))`;
    const anio = 2090;
    const dia = 0;
    const codigo = codigoRetoDia(anio, dia);
    await sql`delete from retos where codigo = ${codigo}`;
    const fuentes = fuentesDelDia(dia);
    for (const f of fuentes) await sql`delete from herramientas_ia where herramienta = ${f.herramienta} and libro = ${f.libro} and capitulo = ${f.capitulo}`;

    expect((await call('retoDelDia', { anio, dia: 9999 })).status).toBe(400);
    const falta = await call('retoDelDia', { anio, dia });
    expect(falta.json.pendientes).toEqual(fuentes);

    // El juego del día 0 es la ruleta: preguntas con su casilla.
    const RULETA = `C: tema\nN: 2\nP: ¿Qué enseña el capítulo?\nA) Uno\nB) Dos\nC) Tres\nD) Cuatro\nR: C\nV: Génesis 3:15`;
    for (const f of fuentes)
      await sql`insert into herramientas_ia (herramienta, libro, capitulo, texto, fuentes)
        values (${f.herramienta}, ${f.libro}, ${f.capitulo}, ${f.herramienta === 'repaso' ? REPASO : RULETA}, '[]')`;
    const listo = await call('retoDelDia', { anio, dia });
    expect(listo.json).toEqual({ codigo });
    const t = randomUUID();
    const ver = await call('retoVer', { codigo, participante: t });
    expect(ver.json.reto).toMatchObject({ tipo: 'dia', de: 'Zarza', tarea: null, titulo: 'La Biblia en un año · Día 1' });
    // Con los datos de la app, el nombre del libro (sin ellos, su id).
    expect(ver.json.reto.pasaje).toMatch(/^(Génesis|gen) 1–5$/);
    const [l0, c0] = capitulosDelDia(dia)[0];
    expect(ver.json.reto).toMatchObject({ libro: l0, capitulo: c0 });
    const preguntas = ver.json.reto.preguntas as { juego?: string; categoria?: string; nivel?: number }[];
    expect(preguntas).toHaveLength(6);
    expect(preguntas.filter((p) => p.juego)).toEqual([expect.objectContaining({ juego: 'ruleta', categoria: 'tema', nivel: 2 })]);

    // Lo empiezo y no sale en mis tarjetas de retos (se llega desde el plan).
    await call('retoResponder', { codigo, participante: t, pregunta: 0, opcion: 1 });
    const mios = await call('retosParaMi', { participante: t });
    expect(mios.json.retos.map((r: { codigo: string }) => r.codigo)).not.toContain(codigo);

    // Si la IA no pudo con el juego, se arma sin él.
    const otro = codigoRetoDia(anio, 1);
    await sql`delete from retos where codigo = ${otro}`;
    for (const f of fuentesDelDia(1)) await sql`delete from herramientas_ia where herramienta = ${f.herramienta} and libro = ${f.libro} and capitulo = ${f.capitulo}`;
    for (const f of fuentesDelDia(1).filter((x) => x.herramienta === 'repaso'))
      await sql`insert into herramientas_ia (herramienta, libro, capitulo, texto, fuentes) values ('repaso', ${f.libro}, ${f.capitulo}, ${REPASO}, '[]')`;
    expect((await call('retoDelDia', { anio, dia: 1 })).json.pendientes).toHaveLength(1);
    expect((await call('retoDelDia', { anio, dia: 1, sinJuego: true })).json).toEqual({ codigo: otro });
  });

  it('el reto de un grupo avisa al grupo y aparece en sus retos', async () => {
    const a = await persona('Lider');
    const b = await persona('Miembro');
    const grupo = await grupoCon(a, b);
    await sql`create table if not exists herramientas_ia (herramienta text not null, libro text not null, capitulo int not null,
      texto text not null, fuentes jsonb not null, modelo text, creado timestamptz not null default now(), primary key (herramienta, libro, capitulo))`;
    await sql`insert into herramientas_ia (herramienta, libro, capitulo, texto, fuentes) values ('repaso', 'mrk', 7, ${REPASO}, '[]') on conflict do nothing`;
    const pend = await call('retoCrear', { tipo: 'grupo', grupos: [grupo], libro: 'mrk', capitulo: 8, pasaje: 'Marcos 8' }, a.llave);
    if (pend.json.pendiente) expect(pend.json.pendiente).toEqual({ libro: 'mrk', capitulo: 8 });
    const r = await call('retoCrear', { tipo: 'grupo', grupos: [grupo], libro: 'mrk', capitulo: 7, pasaje: 'Marcos 7' }, a.llave);
    expect(r.status).toBe(200);
    const lista = await call('retosParaMi', {}, b.llave);
    expect(lista.json.retos.map((x: { codigo: string }) => x.codigo)).toContain(r.json.codigo);
    const v = await call('retoVer', { codigo: r.json.codigo }, b.llave);
    expect(v.json.reto).toMatchObject({ tipo: 'grupo', de: 'Célula de prueba', tarea: expect.stringContaining('Marcos 7') });
  });

  it('cuándo hará la tarea, invitar a un amigo y los avisos de la tarea y del repaso', async () => {
    const { avisoRepasoReto, avisoTareaReto, tareasConMomento } = await import('../../api/_retos');
    const pastor = await persona('Pastor');
    const ana = await persona('Ana');
    const beto = await persona('Beto');
    const extrano = await persona('Extraño');
    await sql`insert into amistades (de, para, aceptada) values (${ana.id}, ${beto.id}, true) on conflict do nothing`;
    const { codigo } = (await call('retoCrear', { tipo: 'mensaje', titulo: 'Berea', preguntas: PREGUNTAS, tarea: 'Leer cada día', dias: 7 }, pastor.llave)).json;

    // Me sumo y elijo la mañana; volver a sumarse sin «momento» no lo borra.
    expect((await call('retoSumarse', { codigo, momento: 'manana' }, ana.llave)).json).toMatchObject({ sumado: true, momento: 'manana' });
    await call('retoSumarse', { codigo }, ana.llave);
    expect((await call('retoVer', { codigo }, ana.llave)).json.reto.yo.momento).toBe('manana');

    // Invitar: solo a amigos, una vez.
    expect((await call('retoInvitar', { codigo, amigo: extrano.id }, ana.llave)).status).toBe(403);
    expect((await call('retoInvitar', { codigo, amigo: beto.id }, ana.llave)).json).toMatchObject({ invitado: true, yaLoHizo: false });
    const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from reto_invitaciones where reto = ${codigo}`;
    expect(n).toBe(1);

    // A mitad del reto: el recordatorio de la mañana (no el del aviso diario), una sola vez.
    await sql`update retos set creado = now() - interval '4 days', hasta = now() + interval '3 days' where codigo = ${codigo}`;
    expect((await tareasConMomento(sql)).get(ana.id)).toBe(7 * 60);
    expect(await avisoTareaReto(sql, ana.id)).toBeNull();
    expect((await avisoTareaReto(sql, ana.id, 'manana'))?.title).toBe('Tu tarea de esta mañana · Berea');
    expect(await avisoTareaReto(sql, ana.id, 'manana')).toBeNull();
    expect((await tareasConMomento(sql)).has(ana.id)).toBe(false);

    // El repaso: dos días después de terminar, una vez.
    for (let i = 0; i < 3; i++) await call('retoResponder', { codigo, pregunta: i, opcion: 1 }, beto.llave);
    await call('retoAbierta', { codigo, texto: 'Orar', anonima: false }, beto.llave);
    expect(await avisoRepasoReto(sql, beto.id)).toBeNull();
    await sql`update reto_respuestas set terminado = now() - interval '3 days' where reto = ${codigo} and usuario_id = ${beto.id}`;
    expect((await avisoRepasoReto(sql, beto.id))?.url).toBe(`/reto/${codigo}?repaso=1`);
    expect(await avisoRepasoReto(sql, beto.id)).toBeNull();
    // Quien ya lo terminó no recibe otra invitación.
    expect((await call('retoInvitar', { codigo, amigo: beto.id }, ana.llave)).json).toMatchObject({ yaLoHizo: true });
    // Beto entró por la invitación de Ana: cuenta como hecho por ella, con su nombre porque son amigos.
    const va = (await call('retoVer', { codigo }, ana.llave)).json.reto;
    expect(va.porMi).toEqual({ total: 1, amigos: [beto.nombre.split(' ')[0]] });
  });

  it('retar con el enlace: quién me retó, cuántos lo hicieron por mí y nunca uno mismo', async () => {
    const pastor = await persona('Pastor');
    const ana = await persona('Ana');
    const { codigo } = (await call('retoCrear', { tipo: 'mensaje', titulo: 'Berea', preguntas: PREGUNTAS, dias: 7 }, pastor.llave)).json;
    const yo = (await call('retoVer', { codigo }, ana.llave)).json.reto;
    expect(yo.miCodigo).toMatch(/^[A-Z0-9]+$/);
    expect(yo.retador).toBeNull();
    // Con mi propio código no me reto a mí misma.
    expect((await call('retoVer', { codigo, por: yo.miCodigo }, ana.llave)).json.reto.retador).toBeNull();

    // Sin cuenta, por el enlace de Ana: ve que Ana lo retó; al terminar cuenta para ella, sin nombre (no son amigos).
    const participante = randomUUID();
    const v = (await call('retoVer', { codigo, por: yo.miCodigo, participante })).json.reto;
    expect(v.retador).toBe(ana.nombre.split(' ')[0]);
    for (let i = 0; i < 3; i++) await call('retoResponder', { codigo, pregunta: i, opcion: 0, participante, ...(i === 0 && { por: yo.miCodigo }) });
    expect((await call('retoVer', { codigo, participante })).json.reto.retador).toBe(ana.nombre.split(' ')[0]);
    await call('retoAbierta', { codigo, texto: 'Leer más', participante });
    expect((await call('retoVer', { codigo }, ana.llave)).json.reto.porMi).toEqual({ total: 1, amigos: [] });
    // La tarjeta trae mi código para retar sin entrar.
    expect((await call('retosParaMi', {}, ana.llave)).json.miCodigo).toBe(yo.miCodigo);
  });
});
