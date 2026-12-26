// El correo de regreso (api/_correoVuelta.ts) contra un Postgres de verdad. Resend no sale: se atrapa la llamada.
import postgres from 'postgres';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { correoVuelta, primerNombre } from '../../src/lib/correoVueltaTexto';
import { client, DB_URL, ensureSchema, Post, prepareEnv, unique } from './helpers';

let POST: Post;
let call: ReturnType<typeof client>;
let lotes: { to: string[]; from: string; subject: string; text: string; html: string; headers: Record<string, string> }[][] = [];
const fetchReal = globalThis.fetch;
const cuidadora = unique('Cuida');

beforeAll(async () => {
  await prepareEnv();
  process.env.RESEND_API_KEY = 're_prueba';
  process.env.CUIDADORES = cuidadora.correo;
  vi.stubGlobal('fetch', async (url: string | URL | Request, init?: RequestInit) => {
    const u = String(url);
    if (u.startsWith('https://api.resend.com/')) {
      const cuerpo = JSON.parse(String(init?.body));
      const lote = Array.isArray(cuerpo) ? cuerpo : [cuerpo];
      lotes.push(lote);
      return Response.json({ data: lote.map((_: unknown, i: number) => ({ id: `r-${lotes.length}-${i}` })) });
    }
    return fetchReal(url, init);
  });
  ({ POST } = await import('../../api/comunidades'));
  // Estas pruebas miden el candado del día, no las fechas sin correo (Navidad): corridas el 25 o el 26 de diciembre
  // el correo se saltaba y fallaban (CI del 2026-12-25).
  (await import('../../api/_correoVuelta')).SIN_CORREO_VUELTA.clear();
  call = client(POST, '2026-12-15');
  if (DB_URL) await ensureSchema(POST);
});
afterAll(() => vi.unstubAllGlobals());
beforeEach(() => void (lotes = []));

describe('el texto del correo de regreso', () => {
  const c = correoVuelta({ nombre: 'Ana María López', hoy: '2026-12-15', baja: 'https://zarzabiblia.com/correos?u=x&f=y', lectura: { titulo: 'Juan 3', url: '/juan/3' } });

  it('saluda por el primer nombre, trae tres cosas con enlace y la baja', () => {
    expect(c.subject).toBe('Ana, ¿sabías esto de la Biblia?');
    expect(c.text).toContain('Hola, Ana:');
    expect(c.text).toContain('/estudio/');
    expect(c.text).toContain('/podcast/juan/3');
    expect(c.text).toContain('Seguir con Juan 3');
    expect(c.text).toContain('https://zarzabiblia.com/correos?u=x&f=y');
    expect(c.html).toContain('href="https://zarzabiblia.com/correos?u=x&amp;f=y"');
    // Cada enlace dice de dónde vino la visita.
    expect(c.text.match(/de=correo-vuelta/g)!.length).toBeGreaterThanOrEqual(4);
  });

  it('escapa el nombre y no saluda con nombres raros', () => {
    expect(correoVuelta({ nombre: '<b>Eva</b>', hoy: '2026-12-15', baja: 'x' }).html).not.toContain('<b>Eva');
    expect(primerNombre('  ')).toBe('');
    expect(correoVuelta({ nombre: 'X', hoy: '2026-12-15', baja: 'x' }).text.startsWith('Hola:')).toBe(true);
  });
});

describe.skipIf(!DB_URL)('/api/comunidades: correo de regreso', () => {
  const sql = DB_URL ? postgres(DB_URL, { max: 1, onnotice: () => {} }) : null!;
  afterAll(() => sql?.end());

  async function cuenta(nombre: string, correo = unique(nombre).correo, diasAtras = 20) {
    const r = await call<{ llave: string; usuario: { id: string } }>('registrarse', { nombre, correo, clave: 'clave-segura-1' });
    expect(r.status).toBe(200);
    await sql`update usuarios set creado = now() - make_interval(days => ${diasAtras}) where correo = ${correo}`;
    return { ...r.json, correo };
  }

  it('solo quien cuida puede verlo y enviarlo', async () => {
    const ana = await cuenta('Ana');
    expect((await call('cuidarCorreoVuelta', { modo: 'ver' }, ana.llave)).status).toBe(403);
  });

  it('elige a quien lleva días sin volver, envía solo al confirmar y no repite en 30 días', async () => {
    const yo = await cuenta('Cuida', cuidadora.correo);
    const lejos = await cuenta('Lejos');
    const nueva = await cuenta('Nueva', undefined, 1);
    const activa = await cuenta('Activa');
    await sql`insert into lecturas (usuario_id, libro, capitulo, dia) values (${activa.usuario.id}, 'jhn', 3, current_date)`;
    // Leyó hace 10 días: también se aleja.
    const antes = await cuenta('Antes');
    await sql`insert into lecturas (usuario_id, libro, capitulo, dia) values (${antes.usuario.id}, 'gen', 2, current_date - 10)`;

    const ver = await call<{ personas: number; vista: { asunto: string } }>('cuidarCorreoVuelta', { modo: 'ver' }, yo.llave);
    expect(ver.status).toBe(200);
    // Las de otras pruebas también cuentan: se mira que estén las que deben y no las otras.
    const lista = (await sql<{ correo: string }[]>`select correo from usuarios where id in (${lejos.usuario.id}, ${antes.usuario.id})`).map((r) => r.correo);
    expect(ver.json.personas).toBeGreaterThanOrEqual(2);

    // Confirmar con otro número no envía nada.
    expect((await call('cuidarCorreoVuelta', { modo: 'enviar', confirmar: ver.json.personas + 1 }, yo.llave)).status).toBe(409);
    expect(lotes).toHaveLength(0);

    const env = await call<{ enviados: number }>('cuidarCorreoVuelta', { modo: 'enviar', confirmar: ver.json.personas }, yo.llave);
    expect(env.status).toBe(200);
    const a = lotes.flat().map((c) => c.to[0]);
    for (const c of lista) expect(a).toContain(c);
    expect(a).not.toContain(nueva.correo);
    expect(a).not.toContain(activa.correo);
    expect(a).not.toContain(cuidadora.correo);
    const deAntes = lotes.flat().find((c) => c.to[0] === antes.correo)!;
    expect(deAntes.from).toBe('Zarza <soporte@zarzabiblia.com>');
    expect(deAntes.headers['List-Unsubscribe']).toContain('/correos?u=');

    // Ya no salen otra vez.
    const otra = await call<{ personas: number }>('cuidarCorreoVuelta', { modo: 'ver' }, yo.llave);
    const despues = await sql`select 1 from correos_vuelta where usuario_id in (${lejos.usuario.id}, ${antes.usuario.id})`;
    expect(despues).toHaveLength(2);
    expect(otra.json.personas).toBe(0);
  });

  it('la prueba llega solo a quien cuida', async () => {
    const [yo] = await sql<{ id: string }[]>`select id from usuarios where correo = ${cuidadora.correo}`;
    const llave = (await call<{ llave: string }>('entrar', { correo: cuidadora.correo, clave: 'clave-segura-1' })).json.llave;
    expect(yo).toBeTruthy();
    const r = await call<{ probado: string }>('cuidarCorreoVuelta', { modo: 'probar' }, llave);
    expect(r.status).toBe(200);
    expect(lotes.flat().map((c) => c.to[0])).toEqual([cuidadora.correo]);
    expect(lotes[0][0].subject.startsWith('[Prueba]')).toBe(true);
  });

  it('sale solo una vez al día desde las 10, y a quien no vuelve se le escribe como mucho tres veces', async () => {
    const { correoVueltaAutomatico, MAX_SIN_RESPUESTA } = await import('../../api/_correoVuelta');
    const libros = async () => [{ id: 'jhn', name: 'Juan' }];
    await sql`delete from ajustes where clave = 'correo_vuelta_dia'`;
    const lejana = await cuenta('Lejana', undefined, 200);
    // Antes de las 10 no sale nada.
    expect(await correoVueltaAutomatico(sql, libros, 9)).toBeNull();
    expect(lotes).toHaveLength(0);
    const r = await correoVueltaAutomatico(sql, libros, 11);
    expect(r?.error).toBe(false);
    expect(lotes.flat().map((c) => c.to[0])).toContain(lejana.correo);
    // Queda anotado lo que hizo, para verlo en /cuidar.
    const [ult] = await sql<{ valor: string }[]>`select valor from ajustes where clave = 'correo_vuelta_ultimo'`;
    expect(JSON.parse(ult.valor)).toMatchObject({ error: false, enviados: r!.enviados });
    // La segunda ronda del día ya no envía.
    lotes = [];
    expect(await correoVueltaAutomatico(sql, libros, 15)).toBeNull();
    expect(lotes).toHaveLength(0);
    // Ya recibió tres sin volver: aunque pase el mes, no se le escribe más.
    await sql`update correos_vuelta set enviado = now() - interval '200 days' where usuario_id = ${lejana.usuario.id}`;
    await sql`insert into correos_vuelta (usuario_id, enviado) select ${lejana.usuario.id}, now() - make_interval(days => d) from generate_series(60, ${30 * MAX_SIN_RESPUESTA}, 30) d`;
    await sql`update ajustes set valor = '' where clave = 'correo_vuelta_dia'`;
    await correoVueltaAutomatico(sql, libros, 11);
    expect(lotes.flat().map((c) => c.to[0])).not.toContain(lejana.correo);
  });

  it('el cron de Vercel lo manda por /api/notificaciones?accion=correoVuelta, una vez al día', async () => {
    // La ronda de avisos corre en Cloud Run sin la llave de Resend: el correo sale de este cron (vercel.json).
    const { GET } = await import('../../api/notificaciones');
    await sql`delete from ajustes where clave = 'correo_vuelta_dia'`;
    await cuenta('Cron', undefined, 200);
    lotes = [];
    const llamar = async () => (await GET(new Request('http://localhost/api/notificaciones?accion=correoVuelta'))).json() as Promise<Record<string, unknown>>;
    const primera = await llamar();
    const [hora] = await sql<{ h: number }[]>`select extract(hour from now() at time zone 'America/Bogota')::int as h`;
    if (hora.h < 10) expect(primera).toMatchObject({ omitido: true });
    else expect(primera).toMatchObject({ error: false });
    const enviadosAntes = lotes.flat().length;
    expect(await llamar()).toMatchObject({ omitido: true });
    expect(lotes.flat()).toHaveLength(enviadosAntes);
  });

  it('la baja va con el enlace firmado, sin cuenta, y se puede deshacer', async () => {
    const eva = await cuenta('Eva');
    const { firmaBaja } = await import('../../api/_correoVuelta');
    expect((await call('correosBaja', { u: eva.usuario.id, f: 'mala' })).status).toBe(400);
    expect((await call('correosBaja', { u: eva.usuario.id, f: firmaBaja(eva.usuario.id) })).json).toEqual({ sinCorreos: true });
    const [u] = await sql<{ sin_correos: boolean }[]>`select sin_correos from usuarios where id = ${eva.usuario.id}`;
    expect(u.sin_correos).toBe(true);
    const yo = (await call<{ llave: string }>('entrar', { correo: cuidadora.correo, clave: 'clave-segura-1' })).json.llave;
    await call('cuidarCorreoVuelta', { modo: 'enviar', confirmar: (await call<{ personas: number }>('cuidarCorreoVuelta', { modo: 'ver' }, yo)).json.personas }, yo);
    expect(lotes.flat().map((c) => c.to[0])).not.toContain(eva.correo);
    expect((await call('correosBaja', { u: eva.usuario.id, f: firmaBaja(eva.usuario.id), volver: true })).json).toEqual({ sinCorreos: false });
  });
});
