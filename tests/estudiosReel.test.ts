import { describe, expect, it } from 'vitest';

import { BOOK_SLUGS } from '../src/lib/routes';
import { estudiosReel, getEstudioReel } from '../src/lib/estudiosReel';

describe('estudios de los reels', () => {
  it('encuentra el estudio por la palabra clave, sin mayúsculas ni tildes', () => {
    expect(getEstudioReel('MESÓN')?.serie).toBe('Lo que casi nadie nota');
    expect(getEstudioReel('meson')).toBe(getEstudioReel('Mesón'));
    expect(getEstudioReel('constructor')).toBeUndefined();
  });

  it('cada referencia apunta a un libro que existe', () => {
    const refs = estudiosReel().flatMap((s) => {
      const e = getEstudioReel(s)!;
      return [
        ...e.bloques.flatMap((b) => ('refs' in b ? b.refs ?? [] : b.tipo === 'posturas' ? b.posturas.flatMap((p) => p.refs ?? []) : [])),
        ...e.zarza.acciones.flatMap((a) => (a.ref ? [a.ref] : [])),
      ];
    });
    expect(refs.length).toBeGreaterThan(0);
    for (const r of refs) for (const parte of r.split('-')) expect(BOOK_SLUGS[parte.split('.')[0]], r).toBeTruthy();
  });
});
