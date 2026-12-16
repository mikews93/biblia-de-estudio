// Las «Lecciones de su vida» (pipeline/personajes/<id>.json) se escriben a mano: que cada archivo tenga la forma que
// espera pipeline/fichas.py, citas con el formato de las fichas y nada de textos vacíos o repetidos.
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';

const DIR = join(__dirname, '..', 'pipeline', 'personajes');
const CLAVES = ['virtudes', 'caidas', 'aprender'];
const REF = /^[1-3a-z][a-z0-9]{2}\.\d{1,3}\.\d{1,3}(-[1-3a-z][a-z0-9]{2}\.\d{1,3}\.\d{1,3})?$/;

describe('pipeline/personajes', () => {
  const archivos = readdirSync(DIR).filter((f) => f.endsWith('.json'));
  it('hay lecciones', () => expect(archivos.length).toBeGreaterThan(30));
  for (const f of archivos) {
    it(f, () => {
      expect(f).toMatch(/^[gh]\d{4}[a-z]?\.json$/);
      const d = JSON.parse(readFileSync(join(DIR, f), 'utf8')) as Record<string, unknown>;
      for (const k of Object.keys(d)) expect(['comun', 'aspecto', ...CLAVES]).toContain(k);
      if ('aspecto' in d) {
        const [t, ref] = d.aspecto as [string, string];
        expect(t).toMatch(/[.»]$/);
        expect(ref).toMatch(REF);
      }
      if ('comun' in d) expect(typeof d.comun).toBe('string');
      expect((d.aprender as unknown[]).length).toBeGreaterThan(0);
      const vistos = new Set<string>();
      for (const k of CLAVES) {
        for (const item of (d[k] ?? []) as [string, string][]) {
          const [t, ref] = item;
          expect(t.trim().length).toBeGreaterThan(10);
          expect(t).toMatch(/[.?!»]$/);
          expect(ref).toMatch(REF);
          expect(vistos.has(t)).toBe(false);
          vistos.add(t);
        }
      }
    });
  }
});
