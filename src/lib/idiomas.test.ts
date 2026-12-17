import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { OTRO_IDIOMA, enOtroIdioma, idiomaDe, porIdioma } from './idiomas';
import { LICENSED } from './licenciadas';
import { versionPodcast } from './podcastVersion';

describe('idiomas', () => {
  it('sin dato, español', () => {
    expect(idiomaDe('rv1909')).toBe('es');
    expect(idiomaDe(undefined)).toBe('es');
    expect(idiomaDe('kjv')).toBe('en');
    expect(enOtroIdioma('lsg')).toBe(true);
    expect(enOtroIdioma('pdt')).toBe(false);
  });

  it('agrupa por idioma con el español primero', () => {
    const vs = ['kjv', 'rv1909', 'nbla', 'lsg', 'bsb', 'niv'].map((id) => ({ id }));
    expect(porIdioma(vs).map((g) => [g.idioma, g.versiones.map((v) => v.id)])).toEqual([
      ['es', ['rv1909', 'nbla']],
      ['en', ['kjv', 'bsb', 'niv']],
      ['fr', ['lsg']],
    ]);
  });

  it('el pódcast de una versión en otro idioma es en español', () => {
    expect(versionPodcast('kjv')).toBe('pdt');
    expect(versionPodcast('bes')).toBe('bes');
  });

  it('cada versión libre en otro idioma está en pipeline/build_data.py', () => {
    const build = readFileSync('pipeline/build_data.py', 'utf8');
    for (const id of Object.keys(OTRO_IDIOMA).filter((id) => !LICENSED.some((l) => l.id === id))) expect(build).toContain(`"id": "${id}"`);
  });
});
