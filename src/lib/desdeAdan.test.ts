import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import {
  SUMA_REYES,
  añoDesdeAdan,
  añoHistoria,
  cadenaDesdeAdan,
  coinciden,
  contemporaneos,
  hallazgosDesdeAdan,
  reyesDeJuda,
  vidasDesdeAdan,
} from './desdeAdan';
import type { Edades, Persona } from './patrones';

// Las cifras de pipeline/descubrir.py (la tabla EDADES), sin depender de que se hayan generado los datos.
function edades(): Edades {
  const py = readFileSync('pipeline/descubrir.py', 'utf-8');
  const filas = [...py.matchAll(/\["(\w+)", "([^"]+)", "(\w+)", (\[[^\]]+\]|P), (\[[^\]]+\]|P), (\[[^\]]+\]|P)/g)];
  const cifra = (s: string) => (s === 'P' ? undefined : (JSON.parse(s) as [number, string]));
  const personas: Persona[] = filas.map(([, id, nombre, grupo, h, d, v]) => {
    const hijo = cifra(h);
    const despues = cifra(d);
    const vida = cifra(v) ?? (hijo && despues ? ([hijo[0] + despues[0], hijo[1], despues[1]] as [number, string, string]) : undefined);
    return { id, nombre, grupo: grupo as Persona['grupo'], hijo, despues, vida };
  });
  return { grupos: {} as Edades['grupos'], personas };
}

describe('vidas desde Adán', () => {
  const vidas = vidasDesdeAdan(edades());
  const v = Object.fromEntries(vidas.map((x) => [x.id, x]));

  it('pone los años del texto masorético', () => {
    expect([v.adan.nace, v.adan.muere]).toEqual([0, 930]);
    expect([v.matusalen.nace, v.matusalen.muere]).toEqual([687, 1656]);
    expect([v.noe.nace, v.noe.muere]).toEqual([1056, 2006]);
    expect([v.sem.nace, v.sem.muere]).toEqual([1558, 2158]);
    expect([v.abraham.nace, v.abraham.muere]).toEqual([1948, 2123]);
    expect([v.jacob.nace, v.jose.nace, v.jose.muere]).toEqual([2108, 2199, 2309]);
    expect(v.enoc.muere).toBe(987);
  });

  it('cuenta quién coincidió con quién', () => {
    expect(coinciden(v.matusalen, v.adan)).toBe(243);
    expect(coinciden(v.noe, v.adan)).toBe(0);
    expect(contemporaneos(v.adan, vidas).map((c) => c.vida.id)).toEqual(['set', 'enos', 'cainan', 'mahalaleel', 'jared', 'enoc', 'matusalen', 'lamec']);
  });

  it('saca los hallazgos de las mismas cifras', () => {
    const h = hallazgosDesdeAdan(vidas);
    expect(h.find((x) => x.id === 'sem-abraham')?.titulo).toBe('Sem vivió 35 años más que Abraham');
    expect(h.find((x) => x.id === 'noe-abraham')?.titulo).toBe('Abraham tenía 58 años cuando murió Noé');
  });
});

describe('cadena de Adán a Jesús', () => {
  const vidas = vidasDesdeAdan(edades());
  const pasos = cadenaDesdeAdan(vidas);
  const p = Object.fromEntries(pasos.map((x) => [x.id, x]));

  it('suma los saltos del texto y empalma con la historia en el templo', () => {
    expect([p.llamado.adan, p.egipto.adan, p.exodo.adan, p.templo.adan]).toEqual([2023, 2238, 2668, 3148]);
    expect(añoHistoria(p.exodo.adan)).toBe(-1446);
    expect(añoHistoria(p.llamado.adan)).toBe(-2091);
    expect(añoDesdeAdan(-966)).toBe(3148);
    expect(añoHistoria(añoDesdeAdan(30))).toBe(30);
    expect(añoHistoria(añoDesdeAdan(-5))).toBe(-5);
    expect(SUMA_REYES).toBe(393.5);
    expect(pasos.map((x) => x.adan)).toEqual([...pasos.map((x) => x.adan)].sort((a, b) => a - b));
  });

  // Con los datos de la app (npm run data): cada cita dice lo que la cadena le hace decir.
  const texto = (ref: string) => {
    const [b, c, v] = ref.split('.');
    const f = `public/data/text/rv1909/${b}/${c}.json`;
    if (!existsSync(f)) return null;
    return (JSON.parse(readFileSync(f, 'utf-8')) as [number, string][]).find(([n]) => n === Number(v))?.[1] ?? '';
  };
  const citas = [...pasos.flatMap((x) => x.citas), ...reyesDeJuda().map((r) => r.cita)];
  it.skipIf(texto('gen.1.1') === null)('cada cita dice su cifra en la RV1909', () => {
    const mal = citas.filter((c) => !texto(c.ref)!.toLowerCase().includes(c.dice.toLowerCase()));
    expect(mal).toEqual([]);
  });
});
