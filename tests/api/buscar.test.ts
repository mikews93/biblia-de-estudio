// /api/buscar: la IA simulada propone php.4.6, mat.6.34, gen.99.1 (no existe) y jhn.3.16, y se queda con los dos primeros.
// El servidor debe comprobar cada referencia contra el texto real de la versión que lee la persona (sin ella, la RV1909). Ver tests/api/helpers.ts.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';

import { client, DATA_DIR, DB_URL, ensureSchema, HAS_DATA, Post, prepareEnv, request } from './helpers';

let buscar: Post;
let aiRequests: Record<string, any>[];
let llave: string;

beforeAll(async () => {
  ({ requests: aiRequests } = await prepareEnv({ ai: true }));
  ({ POST: buscar } = await import('../../api/buscar'));
  if (DB_URL && HAS_DATA) {
    const { POST: comunidades } = await import('../../api/comunidades');
    await ensureSchema(comunidades);
    llave = (await client(comunidades, '2026-10-18')('registrarse', { nombre: 'Buscador' })).json.llave;
  }
});

const search = (body: unknown, key = llave) => buscar(request('/api/buscar', body, key));
const text = (version: string, book: string, chapter: number, verse: number) =>
  (JSON.parse(readFileSync(path.join(DATA_DIR, 'text', version, book, `${chapter}.json`), 'utf8')) as [number, string][]).find(
    ([n]) => n === verse,
  )![1];
const rv = (book: string, chapter: number, verse: number) => text('rv1909', book, chapter, verse);

describe('/api/buscar', () => {
  // La búsqueda rápida no usa la IA ni la cuenta. Aquí no hay vectores (dist/data/semantica), así que es por palabras.
  describe.skipIf(!HAS_DATA)('modo rápido', () => {
    const quick = (body: Record<string, unknown>) => buscar(request('/api/buscar', { ...body, modo: 'rapido' }));

    it('sin cuenta y sin IA: encuentra el versículo de un fragmento recordado, con su texto real', async () => {
      const before = aiRequests.length;
      const res = await quick({ query: 'todo lo puedo en Cristo' });
      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.semantica).toBe(false);
      expect(body.results[0]).toEqual({ ref: 'php.4.13', label: 'Filipenses 4:13', text: rv('php', 4, 13), reason: '', version: 'rv1909' });
      expect(body.results.length).toBeLessThanOrEqual(20);
      expect(aiRequests.length).toBe(before);
    });

    it('trae el texto en la versión libre que se lee, y en RV1909 con una versión con derechos', async () => {
      const bes = await (await quick({ query: 'Mira que te mando que te esfuerces', version: 'bes' })).json();
      expect(bes.results[0]).toMatchObject({ ref: 'jos.1.9', version: 'bes', text: text('bes', 'jos', 1, 9) });
      const nbla = await (await quick({ query: 'Mira que te mando que te esfuerces', version: 'nbla' })).json();
      expect(nbla.results[0]).toMatchObject({ ref: 'jos.1.9', version: 'rv1909' });
    });

    it('encuentra el versículo con las palabras de otra versión libre, aunque se lea la RV1909', async () => {
      for (const version of ['bes', 'pdt']) {
        const fragmento = text(version, 'php', 4, 6).split(/\s+/).slice(0, 7).join(' ');
        const body = await (await quick({ query: fragmento, version: 'rv1909' })).json();
        expect(body.results[0]).toMatchObject({ ref: 'php.4.6', version: 'rv1909', text: rv('php', 4, 6) });
      }
    });

    it('dice si es un versículo recordado, una pregunta o una búsqueda; solo lo dudoso pasa por el modelo pequeño', async () => {
      const before = aiRequests.length;
      expect((await (await quick({ query: 'todo lo puedo en Cristo' })).json()).tipo).toBe('versiculo');
      expect((await (await quick({ query: '¿Qué dice la Biblia sobre la ansiedad?' })).json()).tipo).toBe('pregunta');
      expect((await (await quick({ query: 'la ansiedad' })).json()).tipo).toBe('busqueda');
      expect(aiRequests.length).toBe(before);
      // Dudosas: las decide el modelo pequeño (la IA simulada responde «pregunta» si hablan del cielo)
      expect((await (await quick({ query: 'los animales van al cielo' })).json()).tipo).toBe('pregunta');
      expect((await (await quick({ query: 'cuando tengo miedo de noche' })).json()).tipo).toBe('busqueda');
      const nuevas = aiRequests.slice(before);
      expect(nuevas).toHaveLength(2);
      expect(nuevas[0].model).toMatch(/haiku/);
      expect(nuevas[0].max_tokens).toBeLessThanOrEqual(5);
    });

    it('valida igual que la búsqueda con IA', async () => {
      expect((await (await quick({ query: 'a' })).json()).error).toBe('Escribe un poco más lo que buscas');
      expect((await (await quick({ query: 'ansiedad', version: 'inventada' })).json()).error).toBe('Versión no válida');
    });
  });

  it('sin cuenta: 401', async () => {
    const res = await buscar(request('/api/buscar', { query: 'ansiedad' }));
    expect(res.status).toBe(401);
    expect((await res.json()).cuenta).toBe(true);
  });

  describe.skipIf(!DB_URL || !HAS_DATA)('con cuenta', () => {
    it('valida la búsqueda sin llamar a la IA', async () => {
      const before = aiRequests.length;
      const err = async (body: unknown) => {
        const res = await search(body);
        expect(res.status).toBe(400);
        return (await res.json()).error;
      };
      expect(await err('{roto')).toBe('JSON no válido');
      expect(await err({ query: '  a  ' })).toBe('Escribe un poco más lo que buscas');
      expect(await err({})).toBe('Escribe un poco más lo que buscas');
      expect(await err({ query: 'x'.repeat(2001) })).toBe('La búsqueda es demasiado larga');
      expect(aiRequests.length).toBe(before);
    });

    it('comprueba cada pasaje propuesto contra la RV1909 y devuelve los que la IA conserva, con su texto real', async () => {
      const before = aiRequests.length;
      const res = await search({ query: 'versículos sobre la ansiedad' });
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({
        results: [
          { ref: 'php.4.6', label: 'Filipenses 4:6', text: rv('php', 4, 6), reason: 'Pide no estar afanosos y presentar todo a Dios en oración.', version: 'rv1909' },
          { ref: 'mat.6.34', label: 'Mateo 6:34', text: rv('mat', 6, 34), reason: 'Jesús enseña a no afanarse por el día de mañana.', version: 'rv1909' },
        ],
      });

      // Dos llamadas: propuesta y revisión. A la revisión no llega la referencia inventada.
      expect(aiRequests.length).toBe(before + 2);
      const review = aiRequests.at(-1)!.messages[0].content as string;
      expect(review).toContain('[1] Filipenses 4:6: ');
      expect(review).toContain(`[3] Juan 3:16: ${rv('jhn', 3, 16)}`);
      expect(review).not.toContain('Génesis 99');
      expect(review).toContain('«versículos sobre la ansiedad»');
      expect(review).toContain('textos reales de la versión «Reina-Valera 1909»');
    });

    it('con otra versión libre, la IA lee esa versión y los resultados vienen en ella', async () => {
      const res = await search({ query: 'versículos sobre la ansiedad', version: 'bes' });
      const { results } = await res.json();
      expect(results.map((r: { version: string }) => r.version)).toEqual(['bes', 'bes']);
      expect(results[0].text).toBe(text('bes', 'php', 4, 6));
      expect(results[0].text).not.toBe(rv('php', 4, 6));
      const review = aiRequests.at(-1)!;
      expect(review.system).toContain('(La Biblia en Español Sencillo)');
      expect(review.messages[0].content).toContain(`textos reales de la versión «La Biblia en Español Sencillo»:\n[1] Filipenses 4:6: ${text('bes', 'php', 4, 6)}`);
    });

    it('con una versión con derechos, la IA lee la RV1909 (la app muestra después la versión de la persona)', async () => {
      const res = await search({ query: 'versículos sobre la ansiedad', version: 'nbla' });
      const { results } = await res.json();
      expect(results.map((r: { version: string; text: string }) => [r.version, r.text])).toEqual([
        ['rv1909', rv('php', 4, 6)],
        ['rv1909', rv('mat', 6, 34)],
      ]);
      expect(aiRequests.at(-1)!.messages[0].content).toContain('textos reales de la versión «Reina-Valera 1909»');
    });

    it('rechaza versiones que no existen', async () => {
      const res = await search({ query: 'ansiedad', version: 'inventada' });
      expect(res.status).toBe(400);
      expect((await res.json()).error).toBe('Versión no válida');
    });
  });
});
