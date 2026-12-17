// Portadas de los planes que crea la gente (api/_planes.ts, por /api/comunidades) contra un Postgres de verdad
// (DATABASE_URL): una de Zarza, una foto subida (en una carpeta en vez de Vercel Blob) o una creada con IA (Claude
// imagina la escena y un Cloudflare simulado la pinta).
import { mkdtempSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';

import { client, DB_URL, ensureSchema, HAS_DATA, Post, prepareEnv, unique } from './helpers';

const HOY = new Date().toISOString().slice(0, 10);
const FOTOS = mkdtempSync(path.join(tmpdir(), 'portadas-'));
// Una «foto» mínima: basta con que empiece como un JPEG.
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 0xff, 0xd9]);
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(300, 1)]);

let POST: Post;
let call: ReturnType<typeof client>;
let mock: { requests: { messages: { content: unknown }[]; system?: unknown }[] };
const pintadas: { prompt: string; auth: string }[] = [];

beforeAll(async () => {
  mock = (await prepareEnv({ ai: true })) as typeof mock;
  // Cloudflare simulado: devuelve la imagen envuelta en JSON, en base64, como hace el gateway
  const cf = createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => (raw += c));
    req.on('end', () => {
      const body = JSON.parse(raw);
      pintadas.push({ prompt: body.input.prompt, auth: String(req.headers.authorization) });
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ success: true, result: { image: PNG.toString('base64') } }));
    });
  });
  await new Promise<void>((ok) => cf.listen(0, '127.0.0.1', ok));
  Object.assign(process.env, {
    FOTOS_STORE_DIR: FOTOS,
    // Como en producción, una dirección https: así la revisión de la IA recibe la foto
    FOTOS_URL: 'https://fotos.prueba.test/fotos',
    PORTADA_IA_URL: `http://127.0.0.1:${(cf.address() as AddressInfo).port}/run`,
  });
  ({ POST } = await import('../../api/comunidades'));
  call = client(POST, HOY);
  if (DB_URL) await ensureSchema(POST);
});

async function persona(name: string) {
  const { nombre } = unique(name);
  const r = await call<{ llave: string }>('registrarse', { nombre });
  expect(r.status).toBe(200);
  return r.json.llave;
}

const plan = (portada: string | null) => ({
  titulo: 'Aprender a perdonar',
  descripcion: 'Siete días para soltar lo que te hirieron.',
  categorias: ['dolor'],
  portada,
  dias: [{ titulo: 'Setenta veces siete', lecturas: [['mat', 18]], nota: 'Pedro preguntó cuántas veces.', pregunta: '¿A quién te cuesta perdonar?' }],
});

describe.skipIf(!DB_URL || !HAS_DATA)('portadas de los planes de la comunidad', () => {
  it('una de Zarza se guarda tal cual; una dirección de fuera no', async () => {
    const llave = await persona('Portada');
    const r = await call<{ plan: { codigo: string; portada: string | null } }>('planGuardar', { plan: plan('zarza:galeria-3') }, llave);
    expect(r.status).toBe(200);
    expect(r.json.plan.portada).toBe('zarza:galeria-3');
    const ajena = await call<{ plan: { portada: string | null } }>(
      'planGuardar',
      { codigo: r.json.plan.codigo, plan: plan('https://otro-sitio.test/anuncio.jpg') },
      llave,
    );
    expect(ajena.json.plan.portada).toBeNull();
    const visto = await call<{ plan: { portada: string | null } }>('planVer', { codigo: r.json.plan.codigo });
    expect(visto.json.plan.portada).toBeNull();
  });

  it('una foto subida queda para quien la subió y la IA la mira al pedir Descubrir', async () => {
    const ana = await persona('Ana');
    const beto = await persona('Beto');
    const sub = await call<{ url: string }>('planPortadaSubir', { imagen: JPEG.toString('base64') }, ana);
    expect(sub.status).toBe(200);
    expect(sub.json.url).toMatch(/^https:\/\/fotos\.prueba\.test\/fotos\/planes-.+\.jpg$/);
    expect((await call('planPortadaSubir', { imagen: Buffer.from('hola').toString('base64') }, ana)).status).toBe(400);

    // Beto no puede usar la foto de Ana
    const deBeto = await call<{ plan: { portada: string | null } }>('planGuardar', { plan: plan(sub.json.url) }, beto);
    expect(deBeto.json.plan.portada).toBeNull();

    const g = await call<{ plan: { codigo: string; portada: string } }>('planGuardar', { plan: plan(sub.json.url) }, ana);
    expect(g.json.plan.portada).toBe(sub.json.url);
    const antes = mock.requests.length;
    expect((await call('planPublicar', { codigo: g.json.plan.codigo }, ana)).status).toBe(200);
    const revision = mock.requests.slice(antes).find((b) => JSON.stringify(b.system).includes('Eres quien revisa los planes'));
    expect(JSON.stringify(revision?.messages[0].content)).toContain(sub.json.url);
  });

  it('crear con IA: la escena de Claude va a Cloudflare con la acuarela de Zarza, 3 al día', async () => {
    expect((await call<{ ia: boolean }>('planPortadaOpciones')).json.ia).toBe(true);
    const llave = await persona('Carla');
    const r = await call<{ url: string; quedan: number }>('planPortadaIA', { titulo: 'Luz en la noche', descripcion: 'Para quien no duerme.' }, llave);
    expect(r.status).toBe(200);
    expect(r.json.url).toMatch(/\.png$/);
    expect(r.json.quedan).toBe(2);
    expect(pintadas.at(-1)!.prompt).toContain('Soft watercolor and gouache');
    expect(pintadas.at(-1)!.prompt).toContain('Scene: A clay oil lamp');
    const g = await call<{ plan: { portada: string } }>('planGuardar', { plan: plan(r.json.url) }, llave);
    expect(g.json.plan.portada).toBe(r.json.url);
    await call('planPortadaIA', { titulo: 'Luz en la noche' }, llave);
    await call('planPortadaIA', { titulo: 'Luz en la noche' }, llave);
    const cuarta = await call<{ error: string }>('planPortadaIA', { titulo: 'Luz en la noche' }, llave);
    expect(cuarta.status).toBe(429);
  });
});
