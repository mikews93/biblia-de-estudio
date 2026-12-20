// /api/podcast-grabado: graba el pódcast con una ElevenLabs simulada y lo deja listo para todos.
// Necesita DATABASE_URL (ver tests/api/helpers.ts); los MP3 se guardan en una carpeta temporal.
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import postgres from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { codificarMp3, decodificarMp3 } from '../../api/_mp3';
import { muestrasA16, volumenHabla } from '../../src/lib/nivelarVoces';
import { client, DB_URL, ensureSchema, Post, prepareEnv, request } from './helpers';

type Parte = { muestras: Float32Array; segmentos: { start_time_seconds: number; end_time_seconds: number; dialogue_input_index: number }[] };
type Handler = {
  GET: (r: Request) => Promise<Response>;
  POST: Post;
  scriptLines: (t: string) => { voice: string; text: string }[];
  proximoDia: (hoy: string) => { reto: string; fecha: string; capitulos: [string, number][] } | null;
  hoyEnColombia: (ahora?: Date) => string;
  mudas: (p: Parte, n: number, rate?: number, textos?: string[], soloUltima?: boolean) => number[];
  ultimaPerdida: (p: Parte, lines: { text: string }[]) => Parte | null;
  reemplazar: (p: Parte, k: number, nuevo: Float32Array) => Parte;
  renivelar: (s: ReturnType<typeof postgres>, where: { book: string; chapter: number }, url: string) => Promise<void>;
};

const RATE = 24000;
const ANA = 'CaJslL1xziwefCeTNzHv';
/** Un tono que suena `seg` segundos a cierto volumen y al final calla `pausa`, como una intervención. */
function voz(amplitud: number, seg: number, pausa = seg / 5, hz = 220): Float32Array {
  const m = new Float32Array(Math.round(seg * RATE));
  const habla = m.length - Math.round(pausa * RATE);
  for (let i = 0; i < habla; i++) m[i] = amplitud * Math.sin((2 * Math.PI * hz * i) / RATE);
  return m;
}
/** Ana muy baja y Tomás fuerte, como las entrega ElevenLabs. */
const amplitud = (voice: string) => (voice === ANA ? 0.08 : 0.4);

const calls: { inputs: { text: string; voice_id: string }[]; model_id: string; language_code?: string; sola?: boolean }[] = [];
const paths: string[] = [];
let failNext = false;
/** Como pasó en producción: ElevenLabs entrega muda la última intervención de cada tramo de varias. */
let mudaUltima = false;
/** La voz sola falla (como si ElevenLabs rechazara el pedido). */
let ttsFalla = false;
// Text-to-speech rechaza Eleven v4 (por si ElevenLabs deja de aceptarlo ahí): se usa Multilingual v2.
let ttsSinV4 = false;
/** Créditos que le quedan a la cuenta de ElevenLabs este mes. */
let creditosQuedan = 100_000;
const eleven = createServer((req, res) => {
  let raw = '';
  req.on('data', (c) => (raw += c));
  req.on('end', () => {
    if (req.url === '/v1/user/subscription') {
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ character_count: 500_000 - creditosQuedan, character_limit: 500_000 }));
      return;
    }
    // Falla el diálogo (la intervención final, grabada aparte con la voz sola, tiene sus propios caminos).
    if (failNext && !req.url?.startsWith('/v1/text-to-speech/')) {
      failNext = false;
      res.writeHead(500).end('falló');
      return;
    }
    const body = JSON.parse(raw);
    paths.push(req.url ?? '');
    // La voz sola (text-to-speech): PCM sin más, con un poco de silencio en los bordes.
    const tts = req.url?.match(/^\/v1\/text-to-speech\/([^?]+)/);
    if (tts && ttsSinV4 && body.model_id === 'eleven_v4') {
      res.writeHead(400).end('{"detail":{"status":"invalid_model"}}');
      return;
    }
    if (tts && ttsFalla) {
      res.writeHead(400).end('{"detail":{"status":"invalid_request"}}');
      return;
    }
    if (tts) {
      calls.push({ inputs: [{ text: body.text, voice_id: tts[1] }], model_id: body.model_id, language_code: body.language_code, sola: true });
      const m = Float32Array.from([...voz(0, 0.1, 0), ...voz(amplitud(tts[1]), 0.6, 0.1)]);
      const pcm = muestrasA16(m);
      res.writeHead(200, { 'Content-Type': 'application/octet-stream' }).end(Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength));
      return;
    }
    calls.push(body);
    // Un segundo por tramo, repartido entre las intervenciones, en PCM de 16 bits con dónde suena cada una.
    const n = body.inputs.length;
    const partes = body.inputs.map((x: { voice_id: string }, i: number) =>
      voz(mudaUltima && n > 1 && i === n - 1 ? 0 : amplitud(x.voice_id), 1 / n),
    );
    const pcm = muestrasA16(Float32Array.from(partes.flatMap((p: Float32Array) => [...p])));
    let at = 0;
    const voice_segments = partes.map((p: Float32Array, i: number) => {
      const seg = { voice_id: body.inputs[i].voice_id, start_time_seconds: at / RATE, end_time_seconds: (at + p.length) / RATE, dialogue_input_index: i };
      at += p.length;
      return seg;
    });
    const audio_base64 = Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength).toString('base64');
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ audio_base64, voice_segments }));
  });
});

let api: Handler;
let comunidades: Post;
let sql: ReturnType<typeof postgres>;
const llaves: string[] = [];

const SCRIPT = Array.from({ length: 10 }, (_, i) => (i % 2 ? `TOMÁS: Respuesta ${i} ⟦${i}⟧.` : `ANA: Pregunta ${i}?`)).join('\n');

beforeAll(async () => {
  await new Promise<void>((r) => eleven.listen(0, '127.0.0.1', r));
  process.env.ELEVENLABS_BASE_URL = `http://127.0.0.1:${(eleven.address() as AddressInfo).port}`;
  process.env.ELEVENLABS_API_KEY = 'clave-de-prueba';
  process.env.PODCAST_STORE_DIR = await mkdtemp(path.join(tmpdir(), 'podcast-'));
  process.env.PODCAST_LIMITE_CUENTA = '2';
  process.env.PODCAST_LIMITE_DIA = '1000';
  process.env.PODCAST_RESERVA_CREDITOS = '15000';
  process.env.PODCAST_CREDITOS_MS = '0';
  // ElevenLabs simulada habla muy rápido (un segundo por tramo): que la duración esperada no la dé por cortada.
  process.env.PODCAST_CHARS_POR_S = '200';
  await prepareEnv();
  api = (await import('../../api/podcast-grabado')) as unknown as Handler;
  if (!DB_URL) return;
  ({ POST: comunidades } = await import('../../api/comunidades'));
  await ensureSchema(comunidades);
  const call = client(comunidades, '2026-10-18');
  for (const nombre of ['Ana', 'Tomás', 'Rut', 'Lea']) llaves.push((await call('registrarse', { nombre })).json.llave);
  sql = postgres(DB_URL, { max: 1, onnotice: () => {} });
  await sql`create table if not exists herramientas_ia (
    herramienta text not null, libro text not null, capitulo int not null, texto text not null,
    fuentes jsonb not null, modelo text, creado timestamptz not null default now(),
    primary key (herramienta, libro, capitulo))`;
  await api.GET(new Request('http://localhost/api/podcast-grabado?book=oba&chapter=1')); // crea la tabla
  await sql`delete from podcast_grabado where libro in ('oba', 'phm', 'jud', '2jn', '3jn', 'palabra:jesed')`;
  await sql`insert into herramientas_ia (herramienta, libro, capitulo, texto, fuentes)
    values ('palabra-podcast', 'jesed', 0, ${SCRIPT}, '[]') on conflict (herramienta, libro, capitulo) do update set texto = excluded.texto`;
  await sql`delete from herramientas_ia where herramienta = 'palabra-podcast' and libro = 'agape'`;
  for (const libro of ['oba', 'phm', 'jud', '2jn']) {
    await sql`insert into herramientas_ia (herramienta, libro, capitulo, texto, fuentes)
      values ('podcast', ${libro}, 1, ${SCRIPT}, '[]') on conflict do nothing`;
  }
  await sql`delete from podcast_grabado where libro like 'oba:%'`;
  await sql`insert into herramientas_ia (herramienta, libro, capitulo, texto, fuentes)
    values ('podcast:pdt', 'oba', 1, ${SCRIPT.replace('Pregunta 0', 'En la PDT')}, '[]')
    on conflict (herramienta, libro, capitulo) do update set texto = excluded.texto`;
});

afterAll(async () => {
  eleven.close();
  // Las e2e usan la misma base de datos en CI: no dejar grabado ni guardado lo que estas pruebas prepararon.
  if (sql) {
    await sql`delete from podcast_grabado where libro in ('oba', 'phm', 'jud', '2jn', '3jn', 'palabra:jesed') or libro like 'oba:%'`;
    await sql`delete from herramientas_ia where (herramienta = 'palabra-podcast' and libro in ('jesed', 'agape'))
      or (herramienta in ('podcast', 'podcast:pdt') and libro in ('oba', 'phm', 'jud', '2jn', '3jn'))`;
  }
  await sql?.end();
});

const get = (book: string, chapter: number) =>
  api.GET(new Request(`http://localhost/api/podcast-grabado?book=${book}&chapter=${chapter}`)).then((r) => r.json());
const post = (body: unknown, llave?: string) => api.POST(request('/api/podcast-grabado', body, llave));

describe('la víspera de «La Biblia en un año»', () => {
  it('el viernes prepara el lunes, y el 31 de diciembre el 1 de enero', () => {
    const primero = api.proximoDia('2026-12-31')!;
    expect(primero).toMatchObject({ reto: 'biblia-anio-2027', fecha: '2027-01-01' });
    expect(primero.capitulos[0]).toEqual(['gen', 1]);
    expect(api.proximoDia('2027-01-08')!.fecha).toBe('2027-01-11');
    expect(api.proximoDia('2027-01-09')!.fecha).toBe('2027-01-11');
    // Cada día va en un solo libro.
    expect(new Set(api.proximoDia('2027-03-03')!.capitulos.map(([b]) => b)).size).toBe(1);
  });

  it('el día es el de Colombia, no el del servidor', () => {
    expect(api.hoyEnColombia(new Date('2027-01-08T03:00:00Z'))).toBe('2027-01-07');
    expect(api.hoyEnColombia(new Date('2027-01-08T06:00:00Z'))).toBe('2027-01-08');
  });
});

describe('guion', () => {
  it('separa a Ana y Tomás y quita las marcas de cita', () => {
    const lines = api.scriptLines('ANA: ¿Por qué de noche? ⟦1⟧\nTOMÁS: Juan no lo dice ⟦2⟧⟦3⟧.\nsigue aquí');
    expect(lines.map((l) => l.text)).toEqual(['¿Por qué de noche?', 'Juan no lo dice. sigue aquí']);
    expect(lines[0].voice).not.toBe(lines[1].voice);
  });

  it('encuentra la intervención muda y la cambia por otra, corriendo lo que viene después', () => {
    const muestras = Float32Array.from([...voz(0.3, 1, 0), ...voz(0, 1, 0), ...voz(0.3, 1, 0)]);
    const seg = (k: number, a: number, b: number) => ({ start_time_seconds: a, end_time_seconds: b, dialogue_input_index: k });
    const parte = { muestras, segmentos: [seg(0, 0, 1), seg(1, 1, 2), seg(2, 2, 3)] };
    expect(api.mudas(parte, 3)).toEqual([1]);
    // Una que ElevenLabs ni ubicó también falta.
    expect(api.mudas({ muestras, segmentos: [seg(0, 0, 1)] }, 2)).toEqual([1]);
    const nueva = api.reemplazar(parte, 1, voz(0.3, 0.5, 0));
    expect(nueva.muestras.length).toBe(Math.round(2.5 * RATE));
    expect(nueva.segmentos.map((x) => [x.start_time_seconds, x.end_time_seconds])).toEqual([[0, 1], [1, 1.5], [1.5, 2.5]]);
    expect(api.mudas(nueva, 3)).toEqual([]);
  });

  it('también falta la que suena mucho menos de lo que dura su texto (cortada o casi muda)', () => {
    // Romanos 11: la última intervención, larga, apenas dejaba un respiro antes de terminar.
    const larga = 'x'.repeat(1200); // con 200 caracteres por segundo en las pruebas: unos 6 s, mínimo 2,1 s
    const muestras = Float32Array.from([...voz(0.3, 3, 0), ...voz(0.3, 0.2, 0), ...voz(0, 2.8, 0)]);
    const seg = (k: number, a: number, b: number) => ({ start_time_seconds: a, end_time_seconds: b, dialogue_input_index: k });
    const parte = { muestras, segmentos: [seg(0, 0, 3), seg(1, 3, 6)] };
    expect(api.mudas(parte, 2, RATE, ['Hola.', larga])).toEqual([1]);
    expect(api.mudas(parte, 2, RATE, ['Hola.', 'Corta.'])).toEqual([]);
    // Con tiempos estimados solo se mira la duración de la última.
    expect(api.mudas({ muestras, segmentos: [seg(0, 0, 0.1), seg(1, 0.1, 6)] }, 2, RATE, [larga, 'Corta.'], true)).toEqual([]);
  });

  it('un tramo sin tiempos que acaba en un silencio largo perdió su última intervención', () => {
    const lines = [{ text: 'Uno.' }, { text: 'Dos.' }];
    const bien = { muestras: Float32Array.from([...voz(0.3, 1, 0.2), ...voz(0.3, 1, 0.2)]), segmentos: [] };
    expect(api.ultimaPerdida(bien, lines)).toBeNull();
    const muda = { muestras: Float32Array.from([...voz(0.3, 1, 0.2), ...voz(0, 3, 0)]), segmentos: [] };
    const ubicada = api.ultimaPerdida(muda, lines)!;
    expect(ubicada.segmentos).toHaveLength(1);
    expect(ubicada.segmentos[0].dialogue_input_index).toBe(1);
    expect(ubicada.segmentos[0].start_time_seconds).toBeCloseTo(0.9, 1);
  });
});

describe.skipIf(!DB_URL)('/api/podcast-grabado', () => {
  it('sin cuenta no graba, y un pedido raro no vale', async () => {
    expect((await post({ book: 'oba', chapter: 1 })).status).toBe(401);
    expect((await post({ book: '../x', chapter: 1 }, llaves[0])).status).toBe(400);
    expect((await post({ book: 'oba', chapter: 0 }, llaves[0])).status).toBe(400);
  });

  it('sin guion guardado pide prepararlo primero', async () => {
    const res = await post({ book: '3jn', chapter: 1 }, llaves[0]);
    expect(res.status).toBe(409);
  });

  it('la primera persona lo graba y luego está listo para todos sin volver a grabar', async () => {
    expect(await get('oba', 1)).toEqual({ estado: 'ninguno' });
    const antes = calls.length;
    const res = await post({ book: 'oba', chapter: 1 }, llaves[0]);
    expect(res.status).toBe(200);
    const listo = await res.json();
    expect(listo).toMatchObject({ estado: 'listo', duracion: 3 });
    // 9 intervenciones en tramos de 8 (dos diálogos, con las voces alternadas y sin las marcas de cita) y la final aparte,
    // con la voz sola: es la que ElevenLabs entregaba muda como última del diálogo.
    const nuevas = calls.slice(antes);
    expect(nuevas.length).toBe(3);
    const dialogos = nuevas.filter((c) => !c.sola && c.model_id === 'eleven_v4');
    expect(dialogos.map((c) => c.inputs.length).sort()).toEqual([1, 8]);
    // La voz sola usa el mismo Eleven v4 que el diálogo.
    expect(nuevas.find((c) => c.sola)!).toMatchObject({ model_id: 'eleven_v4', inputs: [{ text: 'Respuesta 9.' }] });
    expect(listo.diagnostico).toEqual([expect.stringMatching(/^final, voz sola: bien/)]);
    nuevas.splice(0, nuevas.length, ...dialogos.sort((a, b) => b.inputs.length - a.inputs.length));
    expect(nuevas[0].inputs[1].text).toBe('Respuesta 1.');
    expect(nuevas[0].inputs[0].voice_id).not.toBe(nuevas[0].inputs[1].voice_id);
    expect(paths).toContain('/v1/text-to-dialogue/with-timestamps?output_format=pcm_24000');
    // Dónde empieza cada intervención, como lo dice ElevenLabs: 8 en el primer segundo, 1 en el segundo y la final
    // después de una pausa corta.
    expect(listo.tiempos).toEqual([0, 0.1, 0.3, 0.4, 0.5, 0.6, 0.8, 0.9, 1, 2.3]);
    // Ana llega 14 dB más baja; en el MP3 las dos voces suenan igual.
    const { muestras, rate } = await decodificarMp3(new Uint8Array(await readFile(new URL(listo.url))));
    expect(rate).toBe(RATE);
    // El MP3 añade unos milisegundos de relleno.
    expect(muestras.length / rate).toBeGreaterThanOrEqual(3);
    expect(muestras.length / rate).toBeLessThan(3.6);
    const ana = volumenHabla(muestras, rate, { desde: Math.round(1.1 * rate), hasta: Math.round(1.8 * rate) })!;
    const tomas = volumenHabla(muestras, rate, { desde: Math.round(2.3 * rate), hasta: Math.round(2.7 * rate) })!;
    expect(Math.abs(ana - tomas)).toBeLessThan(1.5);

    expect(await get('oba', 1)).toEqual(listo);
    expect(await (await post({ book: 'oba', chapter: 1 }, llaves[1])).json()).toEqual(listo);
    expect(calls.length).toBe(antes + 3);
  });

  it('una grabación de antes se nivela una vez y desde ahí se sirve la nivelada', async () => {
    // Un MP3 viejo con Ana baja y Tomás fuerte, que ya estaba listo.
    const viejo = Float32Array.from([...voz(0.08, 1, 0.4), ...voz(0.4, 1, 0.4), ...voz(0.08, 1, 0.4)]);
    const archivo = path.join(process.env.PODCAST_STORE_DIR!, '3jn-1-viejo.mp3');
    await writeFile(archivo, await codificarMp3(muestrasA16(viejo), RATE, 64));
    const url = `file://${archivo}`;
    await sql`insert into podcast_grabado (libro, capitulo, estado, url, duracion, credito)
      values ('3jn', 1, 'listo', ${url}, 3, 'Voces')`;
    // La primera visita todavía recibe la de antes y deja la nivelación andando.
    expect((await get('3jn', 1)).url).toBe(url);
    let listo = await get('3jn', 1);
    for (let i = 0; i < 100 && listo.url === url; i++) {
      await new Promise((r) => setTimeout(r, 100));
      listo = await get('3jn', 1);
    }
    expect(listo.url).toBe(`file://${path.join(process.env.PODCAST_STORE_DIR!, '3jn-1-viejo-n.mp3')}`);
    const { muestras, rate } = await decodificarMp3(new Uint8Array(await readFile(new URL(listo.url))));
    const tramo = (s: number) => volumenHabla(muestras, rate, { desde: Math.round((s + 0.1) * rate), hasta: Math.round((s + 0.5) * rate) })!;
    expect(Math.abs(tramo(0) - tramo(1))).toBeLessThan(1.5);
    expect(Math.abs(tramo(2) - tramo(1))).toBeLessThan(1.5);
    // Ya nivelada no se vuelve a tocar.
    await api.renivelar(sql, { book: '3jn', chapter: 1 }, listo.url);
    expect((await get('3jn', 1)).url).toBe(listo.url);
  });

  it('si ElevenLabs entrega muda la última intervención (la pregunta a quien escucha), se graba otra vez sola', async () => {
    await sql`delete from podcast_grabado where libro = 'jud' and capitulo = 2`;
    await sql`insert into herramientas_ia (herramienta, libro, capitulo, texto, fuentes)
      values ('podcast', 'jud', 2, ${SCRIPT}, '[]') on conflict do nothing`;
    mudaUltima = true;
    const antes = calls.length;
    try {
      const listo = await (await post({ book: 'jud', chapter: 2 }, llaves[0])).json();
      // Dos tramos (8 y 1): la última del de 8 llega muda y se graba otra vez sola; la final va siempre sola.
      const nuevas = calls.slice(antes);
      expect(nuevas.map((c) => c.inputs.length)).toEqual(expect.arrayContaining([8, 1, 1, 1]));
      const solas = nuevas.filter((c) => c.sola);
      expect(solas.map((c) => c.inputs[0].text).sort()).toEqual(['Respuesta 7.', 'Respuesta 9.']);
      expect(solas.every((c) => c.model_id === 'eleven_v4')).toBe(true);
      // Sin language_code: no todos los modelos lo aceptan, y si lo rechazan no se regraba nada (1 Reyes 21).
      expect(solas.every((c) => c.language_code === undefined)).toBe(true);
      expect(paths.filter((p) => p.startsWith('/v1/text-to-speech/')).length).toBeGreaterThanOrEqual(2);
      // La última suena: desde su inicio hasta el final del MP3 hay voz.
      const { muestras, rate } = await decodificarMp3(new Uint8Array(await readFile(new URL(listo.url))));
      const ultima = listo.tiempos.at(-1);
      expect(volumenHabla(muestras, rate, { desde: Math.round(ultima * rate), hasta: muestras.length })).not.toBeNull();
      expect(listo.tiempos.length).toBe(10);
    } finally {
      mudaUltima = false;
      await sql`delete from podcast_grabado where libro = 'jud' and capitulo = 2`;
      await sql`delete from herramientas_ia where herramienta = 'podcast' and libro = 'jud' and capitulo = 2`;
    }
  });

  it('si text-to-speech no acepta Eleven v4, la voz sola se graba con Multilingual v2', async () => {
    await sql`delete from podcast_grabado where libro = 'jud' and capitulo = 2`;
    await sql`insert into herramientas_ia (herramienta, libro, capitulo, texto, fuentes)
      values ('podcast', 'jud', 2, ${SCRIPT}, '[]') on conflict do nothing`;
    ttsSinV4 = true;
    const antes = calls.length;
    try {
      const listo = await (await post({ book: 'jud', chapter: 2 }, llaves[0])).json();
      expect(listo.estado).toBe('listo');
      const solas = calls.slice(antes).filter((c) => c.sola);
      expect(solas).toEqual([expect.objectContaining({ model_id: 'eleven_multilingual_v2', inputs: [expect.objectContaining({ text: 'Respuesta 9.' })] })]);
      expect(listo.diagnostico).toEqual([expect.stringMatching(/^final, voz sola: bien/)]);
    } finally {
      ttsSinV4 = false;
      await sql`delete from podcast_grabado where libro = 'jud' and capitulo = 2`;
      await sql`delete from herramientas_ia where herramienta = 'podcast' and libro = 'jud' and capitulo = 2`;
    }
  });

  it('si regrabar la intervención muda falla, la grabación se termina igual', async () => {
    await sql`delete from podcast_grabado where libro = 'jud' and capitulo = 2`;
    await sql`insert into herramientas_ia (herramienta, libro, capitulo, texto, fuentes)
      values ('podcast', 'jud', 2, ${SCRIPT}, '[]') on conflict do nothing`;
    mudaUltima = true;
    ttsFalla = true;
    try {
      const res = await post({ book: 'jud', chapter: 2 }, llaves[0]);
      expect(res.status).toBe(200);
      const listo = await res.json();
      expect(listo.estado).toBe('listo');
      // La final no se pierde: sin la voz sola, se graba como diálogo de una intervención; y queda dicho qué pasó.
      expect(listo.diagnostico).toHaveLength(4);
      expect(listo.diagnostico).toEqual(
        expect.arrayContaining([
          expect.stringMatching(/^final, voz sola: Error: ElevenLabs 400/),
          expect.stringMatching(/^final, diálogo solo: bien/),
          expect.stringMatching(/^tramo 1: Error: ElevenLabs 400/),
        ]),
      );
      const { muestras, rate } = await decodificarMp3(new Uint8Array(await readFile(new URL(listo.url))));
      expect(volumenHabla(muestras, rate, { desde: Math.round(listo.tiempos.at(-1) * rate), hasta: muestras.length })).not.toBeNull();
    } finally {
      mudaUltima = false;
      ttsFalla = false;
      await sql`delete from podcast_grabado where libro = 'jud' and capitulo = 2`;
      await sql`delete from herramientas_ia where herramienta = 'podcast' and libro = 'jud' and capitulo = 2`;
    }
  });

  it('con un guion nuevo («Preparar otra versión»), la grabación de antes deja de servirse y se graba el nuevo', async () => {
    await sql`delete from podcast_grabado where libro = 'jud' and capitulo = 2`;
    await sql`insert into herramientas_ia (herramienta, libro, capitulo, texto, fuentes)
      values ('podcast', 'jud', 2, ${SCRIPT}, '[]') on conflict (herramienta, libro, capitulo) do update set texto = excluded.texto`;
    try {
      const primera = await (await post({ book: 'jud', chapter: 2 }, llaves[3])).json();
      expect(primera.estado).toBe('listo');
      expect(await get('jud', 2)).toEqual(primera);
      const nuevo = SCRIPT.replace('Pregunta 0', 'Palabras del hebreo');
      await sql`update herramientas_ia set texto = ${nuevo} where herramienta = 'podcast' and libro = 'jud' and capitulo = 2`;
      expect(await get('jud', 2)).toEqual({ estado: 'ninguno' });
      const antes = calls.length;
      const segunda = await (await post({ book: 'jud', chapter: 2 }, llaves[3])).json();
      expect(segunda.estado).toBe('listo');
      expect(segunda.url).not.toBe(primera.url);
      expect(calls.slice(antes).some((c) => c.inputs.some((x) => x.text === 'Palabras del hebreo?'))).toBe(true);
      expect(await get('jud', 2)).toEqual(segunda);
    } finally {
      await sql`delete from podcast_grabado where libro = 'jud' and capitulo = 2`;
      await sql`delete from herramientas_ia where herramienta = 'podcast' and libro = 'jud' and capitulo = 2`;
    }
  });

  it('una grabación de antes con la última intervención muda se repara una vez al abrirla', async () => {
    const guion = 'ANA: Pregunta?\nTOMÁS: Respuesta.\nANA: ¿Y tú qué piensas?';
    const viejo = Float32Array.from([...voz(0.3, 1, 0.2), ...voz(0.3, 1, 0.2), ...voz(0, 1, 0)]);
    const archivo = path.join(process.env.PODCAST_STORE_DIR!, '2jn-2-muda.mp3');
    await writeFile(archivo, await codificarMp3(muestrasA16(viejo), RATE, 64));
    const url = `file://${archivo}`;
    await sql`delete from podcast_grabado where libro = '2jn' and capitulo = 2`;
    await sql`insert into podcast_grabado (libro, capitulo, estado, url, duracion, credito, guion, tiempos, nivelado)
      values ('2jn', 2, 'listo', ${url}, 3, 'Voces', ${guion}, ${sql.json([0, 1, 2])}, true)`;
    const antes = calls.length;
    try {
      expect((await get('2jn', 2)).url).toBe(url);
      let listo = await get('2jn', 2);
      for (let i = 0; i < 100 && listo.url === url; i++) {
        await new Promise((r) => setTimeout(r, 100));
        listo = await get('2jn', 2);
      }
      expect(path.basename(new URL(listo.url).pathname)).toBe('2jn-2-muda-r.mp3');
      expect(calls.slice(antes).map((c) => c.inputs.map((x) => x.text))).toEqual([['¿Y tú qué piensas?']]);
      expect(listo.tiempos).toEqual([0, 1, 2]);
      const { muestras, rate } = await decodificarMp3(new Uint8Array(await readFile(new URL(listo.url))));
      expect(volumenHabla(muestras, rate, { desde: 2 * rate, hasta: muestras.length })).not.toBeNull();
      // Revisada una vez, no se vuelve a pedir nada.
      await get('2jn', 2);
      await new Promise((r) => setTimeout(r, 300));
      expect(calls.length).toBe(antes + 1);
    } finally {
      await sql`delete from podcast_grabado where libro = '2jn' and capitulo = 2`;
    }
  });

  it('si ElevenLabs falla se puede volver a intentar', async () => {
    failNext = true;
    expect((await post({ book: 'phm', chapter: 1 }, llaves[1])).status).toBe(502);
    expect(await get('phm', 1)).toEqual({ estado: 'ninguno' });
    expect((await (await post({ book: 'phm', chapter: 1 }, llaves[1])).json()).estado).toBe('listo');
  });

  it('una grabación que se quedó «grabando» (la función murió) deja de esperarse y se puede volver a pedir', async () => {
    await sql`delete from podcast_grabado where libro = '3jn'`;
    await sql`insert into podcast_grabado (libro, capitulo, estado, guion, pedido_por, actualizado)
      values ('3jn', 1, 'grabando', 'x', null, now() - interval '1 minute')`;
    // Recién empezada: sigue grabándose
    expect(await get('3jn', 1)).toEqual({ estado: 'grabando' });
    // Pasados más de seis minutos ya no viene nada: antes la app esperaba para siempre
    await sql`update podcast_grabado set actualizado = now() - interval '10 minutes' where libro = '3jn'`;
    expect(await get('3jn', 1)).toEqual({ estado: 'ninguno' });
    await sql`delete from podcast_grabado where libro = '3jn'`;
  });

  it('cada cuenta tiene un límite diario', async () => {
    // La segunda cuenta ya grabó Filemón: con Judas llega al límite de dos.
    expect((await post({ book: 'jud', chapter: 1 }, llaves[1])).status).toBe(200);
    const res = await post({ book: '2jn', chapter: 1 }, llaves[1]);
    expect(res.status).toBe(429);
    const body = await res.json();
    expect(body.error).toContain('tus 2 pódcasts');
    // La app lee «limite» para seguir con la voz del teléfono sin enseñarlo como un fallo.
    expect(body.limite).toBe('cuenta');
    const cuota = await api.GET(new Request('http://localhost/api/podcast-grabado?cuota=1', { headers: { Authorization: `Bearer ${llaves[1]}` } })).then((r) => r.json());
    expect(cuota).toMatchObject({ quedan: 0, limite: 2, cuida: false });
    // Quien cuida Zarza (CUIDADORES) no tiene tope: puede volver a grabar lo que haga falta.
    const correo = `cuida.${Date.now()}@prueba.test`;
    const hash = createHash('sha256').update(llaves[1]).digest('hex');
    await sql`update usuarios set correo = ${correo} where id = (select usuario_id from sesiones where llave_hash = ${hash})`;
    process.env.CUIDADORES = `otra@prueba.test, ${correo.toUpperCase()}`;
    try {
      expect((await post({ book: '2jn', chapter: 1 }, llaves[1])).status).toBe(200);
    } finally {
      delete process.env.CUIDADORES;
    }
  });

  it('si a ElevenLabs le quedan pocos créditos este mes, no graba y la app sigue con la voz del teléfono', async () => {
    await sql`delete from podcast_grabado where libro = 'rut' and capitulo = 4`;
    await sql`insert into herramientas_ia (herramienta, libro, capitulo, texto, fuentes)
      values ('podcast', 'rut', 4, ${SCRIPT}, '[]') on conflict do nothing`;
    creditosQuedan = 15_100;
    try {
      const res = await post({ book: 'rut', chapter: 4 }, llaves[2]);
      expect(res.status).toBe(429);
      expect((await res.json()).limite).toBe('creditos');
      expect(await get('rut', 4)).toEqual({ estado: 'ninguno' });
      // Con créditos de sobra, sí.
      creditosQuedan = 100_000;
      expect((await post({ book: 'rut', chapter: 4 }, llaves[2])).status).toBe(200);
    } finally {
      creditosQuedan = 100_000;
      await sql`delete from podcast_grabado where libro = 'rut' and capitulo = 4`;
      await sql`delete from herramientas_ia where herramienta = 'podcast' and libro = 'rut' and capitulo = 4`;
    }
  });

  it('cada versión libre tiene su grabación; una con derechos usa la de la PDT', async () => {
    const q = (v: string) => api.GET(new Request(`http://localhost/api/podcast-grabado?book=oba&chapter=1&version=${v}`)).then((r) => r.json());
    expect((await api.GET(new Request('http://localhost/api/podcast-grabado?book=oba&chapter=1&version=../x'))).status).toBe(400);
    expect(await q('pdt')).toEqual({ estado: 'ninguno' });
    expect((await post({ book: 'oba', chapter: 1, version: 'bes' }, llaves[2])).status).toBe(409); // sin guion en la BES
    const antes = calls.length;
    const res = await post({ book: 'oba', chapter: 1, version: 'nbla' }, llaves[2]);
    expect(res.status).toBe(200);
    const listo = await res.json();
    // Se grabó el guion de la PDT, no el de la RV1909, y con otro nombre de archivo
    expect(calls.slice(antes).some((c) => c.inputs[0].text === 'En la PDT?')).toBe(true);
    expect(path.basename(new URL(listo.url).pathname)).toMatch(/^oba-pdt-1-[0-9a-f]{10}\.mp3$/);
    expect(await q('pdt')).toEqual(listo);
    expect(await q('nbla')).toEqual(listo);
    expect(await get('oba', 1)).not.toEqual(listo);
    // La app pregunta en qué versiones ya está grabado el capítulo para no grabar otro pódcast igual.
    const grabadas = (q: string) => api.GET(new Request(`http://localhost/api/podcast-grabado?grabadas=1&${q}`));
    expect(await (await grabadas('book=oba&chapter=1')).json()).toEqual({ versiones: ['rv1909', 'pdt'] }); // la RV1909 se grabó antes
    expect(await (await grabadas('book=oba&chapter=2')).json()).toEqual({ versiones: [] });
    expect((await grabadas('book=../x&chapter=1')).status).toBe(400);
  });

  it('la víspera graba los capítulos del día siguiente solo si alguien va en el plan, sin repetir lo grabado', async () => {
    process.env.VISPERA_HOY = '2027-01-08';
    const dia = api.proximoDia('2027-01-08')!;
    const caps = dia.capitulos;
    const libro = caps[0][0];
    const limpiar = async () => {
      await sql`delete from podcast_grabado where (libro = ${libro} or libro = ${`${libro}:pdt`}) and capitulo in ${sql(caps.map(([, c]) => c))}`;
      await sql`delete from herramientas_ia where herramienta = 'podcast:pdt' and libro = ${libro} and capitulo in ${sql(caps.map(([, c]) => c))}`;
      await sql`delete from grupos where plan_reto = ${dia.reto}`;
    };
    const vispera = (q = '') => api.GET(new Request(`http://localhost/api/podcast-grabado?vispera=1${q}`)).then((r) => r.json());
    try {
      await limpiar();
      for (const [b, c] of caps) {
        await sql`insert into herramientas_ia (herramienta, libro, capitulo, texto, fuentes) values ('podcast:pdt', ${b}, ${c}, ${SCRIPT}, '[]')`;
      }
      // Nadie va en el plan: no se graba nada.
      const antes = calls.length;
      expect(await vispera()).toMatchObject({ grabado: null, razon: 'nadie sigue el plan', fecha: '2027-01-11' });
      expect(calls.length).toBe(antes);

      await sql`insert into grupos (nombre, tipo, codigo, plan_reto) values ('Biblia en un año', 'celula', ${`V${Date.now()}`.slice(0, 12)}, ${dia.reto})`;
      // El primero ya estaba grabado en la RV1909: no se paga otra vez.
      await sql`insert into podcast_grabado (libro, capitulo, estado, url, guion) values (${libro}, ${caps[0][1]}, 'listo', 'http://x/y.mp3', null)`;
      // Cada llamada graba uno (la cadena se corta aquí porque localhost no responde de verdad).
      const grabados: string[] = [];
      for (let i = 0; i < caps.length; i++) {
        const r = await vispera('&cadena=99');
        if (r.grabado) grabados.push(r.grabado);
      }
      expect(grabados).toEqual(caps.slice(1).map(([b, c]) => `${b} ${c}`));
      const [{ n }] = await sql<{ n: number }[]>`select count(*)::int as n from podcast_grabado
        where libro = ${`${libro}:pdt`} and capitulo in ${sql(caps.map(([, c]) => c))} and estado = 'listo' and pedido_por is null`;
      expect(n).toBe(caps.length - 1);
      // Ya está todo: otra llamada no gasta.
      const despues = calls.length;
      expect(await vispera()).toMatchObject({ grabado: null, pendientes: 0 });
      expect(calls.length).toBe(despues);
    } finally {
      delete process.env.VISPERA_HOY;
      await limpiar();
    }
  });

  it('el pódcast de una palabra se graba con su guion y queda listo para todos', async () => {
    const palabra = (q: string) => api.GET(new Request(`http://localhost/api/podcast-grabado?${q}`));
    expect(await (await palabra('palabra=jesed')).json()).toEqual({ estado: 'ninguno' });
    expect((await palabra('palabra=inventada')).status).toBe(400);
    expect((await post({ palabra: 'jesed', book: 'oba', chapter: 1 }, llaves[2])).status).toBe(400);
    expect((await post({ palabra: 'agape' }, llaves[2])).status).toBe(409); // sin guion todavía

    const res = await post({ palabra: 'jesed' }, llaves[2]);
    expect(res.status).toBe(200);
    const listo = await res.json();
    expect(listo).toMatchObject({ estado: 'listo', duracion: 3 });
    expect(path.basename(new URL(listo.url).pathname)).toMatch(/^palabra-jesed-[0-9a-f]{10}\.mp3$/);
    expect(await (await palabra('palabra=jesed')).json()).toEqual(listo);
  });
});
