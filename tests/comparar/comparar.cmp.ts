// Comparación de modelos (Mike, 2026-12-10): los mismos pedidos reales de Zarza (estudio, devocional, pódcast y una
// pregunta de seguimiento) con Opus, Sonnet y Haiku, con el código de api/estudiar.ts tal como corre en producción.
// No es una prueba: gasta dinero de verdad. Corre solo en la acción «Comparar modelos» (ANTHROPIC_API_KEY real) y
// escribe comparacion/resultados.md y comparacion/resultados.json con cada respuesta y su costo.

import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { request as httpsRequest } from 'node:https';
import path from 'node:path';
import postgres from 'postgres';
import { expect, it, vi } from 'vitest';

import { client, DB_URL, ensureSchema, Post, prepareEnv, request } from '../api/helpers';

const CLAVE = process.env.CLAVE_REAL ?? '';
const MODELOS = (process.env.MODELOS ?? 'claude-opus-5-5,claude-sonnet-5-5,claude-haiku-5-5').split(',');
// Precio por millón de tokens (entrada, salida); la caché se lee al 10 % y se escribe al 125 % de la entrada.
const PRECIO: Record<string, [number, number]> = {
  'claude-opus-5-5': [4, 20],
  'claude-sonnet-5-5': [2, 10],
  'claude-haiku-5-5': [0.1, 0.5],
};
const PASAJES = [
  { book: '1sa', chapter: 1, nombre: '1 Samuel 1' },
  { book: 'luk', chapter: 24, nombre: 'Lucas 24' },
  { book: 'psa', chapter: 119, verse: 18, nombre: 'Salmos 119:18' },
];
const PREGUNTA = '¿Qué me enseña este pasaje para cuando Dios parece guardar silencio?';

type Uso = { input_tokens?: number; output_tokens?: number; cache_read_input_tokens?: number; cache_creation_input_tokens?: number };
let usos: Uso[] = [];

/** El uso de una respuesta: message_start trae la entrada y message_delta la salida final; sin partes, un solo JSON. */
function anotar(texto: string) {
  const datos = texto.startsWith('{') ? [texto] : texto.split('\n').filter((l) => l.startsWith('data: ')).map((l) => l.slice(6));
  for (const d of datos) {
    try {
      const e = JSON.parse(d);
      if (e.type === 'message_start') usos.push({ ...e.message.usage });
      else if (e.type === 'message_delta' && usos.length) usos[usos.length - 1].output_tokens = e.usage?.output_tokens;
      else if (e.type === 'message' && e.usage) usos.push(e.usage);
    } catch {}
  }
}

/** Reenvía a la API de Anthropic y anota el uso de cada respuesta (normal o por partes). */
function proxy(): Promise<number> {
  return new Promise((resolve) => {
    const srv = createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        const headers = { ...req.headers, host: 'api.anthropic.com', 'x-api-key': CLAVE } as unknown as Record<string, string>;
        delete headers['content-length'];
        const up = httpsRequest({ host: 'api.anthropic.com', path: req.url, method: req.method, headers }, (r) => {
          res.writeHead(r.statusCode ?? 500, r.headers);
          let texto = '';
          r.on('data', (c) => {
            texto += c.toString();
            res.write(c);
          });
          r.on('end', () => {
            res.end();
            anotar(texto);
          });
        });
        up.end(Buffer.concat(chunks));
      });
    });
    srv.listen(0, '127.0.0.1', () => resolve((srv.address() as { port: number }).port));
  });
}

const costo = (modelo: string, u: Uso[]) => {
  const [i, o] = PRECIO[modelo] ?? [0, 0];
  const t = u.reduce(
    (a, x) => ({
      i: a.i + (x.input_tokens ?? 0),
      o: a.o + (x.output_tokens ?? 0),
      r: a.r + (x.cache_read_input_tokens ?? 0),
      w: a.w + (x.cache_creation_input_tokens ?? 0),
    }),
    { i: 0, o: 0, r: 0, w: 0 },
  );
  return { ...t, usd: (t.i * i + t.o * o + t.r * i * 0.1 + t.w * i * 1.25) / 1e6 };
};

it('compara modelos', { timeout: 3 * 60 * 60 * 1000 }, async () => {
  // COMPARAR_SIMULADO=1 prueba el recorrido con la IA simulada, sin gastar.
  const simulado = process.env.COMPARAR_SIMULADO === '1';
  expect(simulado || CLAVE, 'falta CLAVE_REAL').toBeTruthy();
  const { requests: simuladas } = await prepareEnv({ ai: simulado });
  process.env.TEOLOGIA_DIR = path.resolve(import.meta.dirname, '../../pipeline/teologia');
  if (!simulado) {
    process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${await proxy()}`;
    process.env.ANTHROPIC_API_KEY = 'la-pone-el-proxy';
  }
  const filas: Record<string, unknown>[] = [];
  for (const modelo of MODELOS) {
    // Todos como quien no siembra: el modelo «base» es el que se compara.
    process.env.MODELO_BASE = modelo;
    vi.resetModules();
    const { POST: estudiar } = (await import('../../api/estudiar')) as { POST: Post };
    const { POST: comunidades } = (await import('../../api/comunidades')) as { POST: Post };
    await ensureSchema(comunidades);
    const sql = postgres(DB_URL!, { max: 1, onnotice: () => {} });
    await sql`delete from estudios_ia`.catch(() => {});
    await sql`delete from herramientas_ia`.catch(() => {});
    await sql.end();
    const llave = (await client(comunidades, '2026-12-10')('registrarse', { nombre: `Compara ${modelo}` })).json.llave as string;
    const pedir = async (uso: string, pasaje: (typeof PASAJES)[number], body: Record<string, unknown>) => {
      usos = [];
      const inicio = Date.now();
      const res = await estudiar(request('/api/estudiar', body, llave));
      const lineas = (await res.text()).split('\n').filter(Boolean).map((l) => JSON.parse(l) as { type: string; text?: string; message?: string });
      const texto = lineas.filter((e) => e.type === 'text').map((e) => e.text).join('');
      const error = res.status === 200 ? lineas.find((e) => e.type === 'error')?.message : `HTTP ${res.status}`;
      const c = costo(modelo, usos);
      filas.push({ modelo, uso, pasaje: pasaje.nombre, segundos: Math.round((Date.now() - inicio) / 1000), ...c, error, texto });
      console.log(`${modelo} · ${uso} · ${pasaje.nombre}: ${c.usd.toFixed(3)} USD ${error ?? ''}`);
      return texto;
    };
    for (const p of PASAJES) {
      const { nombre, ...base } = p;
      const estudio = await pedir('estudio', p, base);
      await pedir('devocional', p, { ...base, enfoque: 'devocional' });
      if (!('verse' in p)) await pedir('podcast', p, { ...base, herramienta: 'podcast' });
      await pedir('pregunta', p, { ...base, messages: [{ role: 'assistant', text: estudio }, { role: 'user', text: PREGUNTA }] });
    }
  }
  if (simulado) writeFileSync('/tmp/modelos-simulados.txt', [...new Set(simuladas.map((r) => (r as { model?: string }).model))].join(','));
  const dir = path.resolve(import.meta.dirname, '../../comparacion');
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, 'resultados.json'), JSON.stringify(filas, null, 1));
  const md = filas
    .map((f) => `## ${f.uso} · ${f.pasaje} · ${f.modelo}\n\n${(f.usd as number).toFixed(3)} USD · ${f.segundos} s · salida ${f.o} tokens${f.error ? ` · ERROR ${f.error}` : ''}\n\n${f.texto}\n`)
    .join('\n---\n\n');
  writeFileSync(path.join(dir, 'resultados.md'), md);
});
