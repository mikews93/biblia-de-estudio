import { describe, expect, it } from 'vitest';

import { bloques, enlazar } from './sermonesTexto';

const BOOKS = [
  { id: 'jhn', name: 'Juan', chapters: 21 },
  { id: '1jn', name: '1 Juan', chapters: 5 },
  { id: '1ti', name: '1 Timoteo', chapters: 6 },
  { id: 'psa', name: 'Salmos', chapters: 150 },
];

describe('bloques', () => {
  it('separa títulos, citas y párrafos', () => {
    expect(bloques('## I. Primero\n\n> «Andaba Enoc con Dios»\n\nHermanos, oigan.')).toEqual([
      { tipo: 'h', texto: 'I. Primero' },
      { tipo: 'c', texto: '«Andaba Enoc con Dios»' },
      { tipo: 'p', texto: 'Hermanos, oigan.' },
    ]);
  });
});

describe('enlazar', () => {
  it('encuentra referencias en español, también con número y en singular', () => {
    const t = enlazar('Lo dice 1 Timoteo 1:15 y también Salmo 23:1-3, no Juan 40:1.', BOOKS);
    expect(t.filter((x) => x.ref).map((x) => [x.texto, x.ref])).toEqual([
      ['1 Timoteo 1:15', { book: '1ti', chapter: 1, verse: 15 }],
      ['Salmo 23:1-3', { book: 'psa', chapter: 23, verse: 1 }],
    ]);
    expect(t.map((x) => x.texto).join('')).toBe('Lo dice 1 Timoteo 1:15 y también Salmo 23:1-3, no Juan 40:1.');
  });

  it('distingue 1 Juan de Juan', () => {
    const [, r] = enlazar('Ver 1 Juan 4:8.', BOOKS);
    expect(r.ref).toEqual({ book: '1jn', chapter: 4, verse: 8 });
  });
});
