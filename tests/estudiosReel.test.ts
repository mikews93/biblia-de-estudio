import { describe, expect, it } from 'vitest';

import { BOOKS } from './fixtures/books';
import { planDef } from '../src/lib/planes';
import { BOOK_SLUGS } from '../src/lib/routes';
import { estudiosReel, getEstudioReel, planEstudioId } from '../src/lib/estudiosReel';
import { autorDe, PREDICADORES } from '../src/lib/sermones';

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

  it('el plan corto de cada estudio se abre en Planes, con capítulos que existen y un sermón de un predicador conocido', () => {
    const conPlan = estudiosReel().filter((s) => getEstudioReel(s)!.plan);
    expect(conPlan.length).toBeGreaterThan(0);
    for (const s of conPlan) {
      const def = planDef(planEstudioId(s), BOOKS)!;
      expect(def, s).toBeDefined();
      expect(def.days?.length, s).toBe(def.spec.length);
      expect(def.questions?.every((q) => q.trim().length > 0), s).toBe(true);
      for (const [libro, cap] of def.spec) {
        const b = BOOKS.find((x) => x.id === libro);
        expect(b, `${s}: ${libro}`).toBeDefined();
        expect(cap! <= b!.chapters, `${s}: ${libro} ${cap}`).toBe(true);
      }
      for (const id of def.sermones ?? []) if (id) expect(PREDICADORES[autorDe(id)], `${s}: ${id}`).toBeDefined();
    }
    expect(planDef('estudio-constructor', BOOKS)).toBeUndefined();
  });
});
