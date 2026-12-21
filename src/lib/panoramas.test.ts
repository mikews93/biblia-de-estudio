import { describe, expect, it } from 'vitest';

import { PANORAMAS, libroDelPlan, panoramaDe } from './panoramas';
import { PLANS } from './planesCatalogo';
import { BOOK_SLUGS, panoramaHref } from './routes';

describe('panoramas de los libros', () => {
  it('cada plan que lee un libro entero tiene su introducción', () => {
    const deUnLibro = PLANS.map((p) => libroDelPlan(p.spec)).filter((b): b is string => !!b);
    expect(deUnLibro.length).toBeGreaterThan(0);
    for (const b of deUnLibro) expect(panoramaDe(b), b).toBeDefined();
  });

  it('solo un libro entero cuenta como plan de un libro', () => {
    expect(libroDelPlan([['jhn']])).toBe('jhn');
    expect(libroDelPlan([['jhn', 3]])).toBeNull();
    expect(libroDelPlan([['jhn'], ['rom']])).toBeNull();
  });

  it('las partes van en orden y las citas son del libro', () => {
    for (const p of PANORAMAS) {
      expect(BOOK_SLUGS[p.book], p.book).toBeDefined();
      const desde = p.partes.map((x) => x.desde);
      expect([...desde].sort((a, b) => a - b), p.book).toEqual(desde);
      expect(desde[0]).toBe(1);
      for (const x of p.partes) expect(x.peso).toBeGreaterThan(0);
      for (const f of p.tabla.filas) expect(f.cita[0]).toBeGreaterThan(0);
      expect(p.clave.versiculo).toBeGreaterThan(0);
    }
  });

  it('no repite libros y su página tiene ruta en español', () => {
    expect(new Set(PANORAMAS.map((p) => p.book)).size).toBe(PANORAMAS.length);
    expect(panoramaHref('gen')).toBe('/panorama/genesis');
  });
});

describe('todos los libros', () => {
  it('los 66 libros tienen su introducción', () => {
    for (const b of Object.keys(BOOK_SLUGS)) expect(panoramaDe(b), b).toBeDefined();
    expect(PANORAMAS.length).toBe(66);
  });
});
