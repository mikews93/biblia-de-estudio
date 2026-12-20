import { describe, expect, it, vi } from 'vitest';

vi.mock('@react-native-async-storage/async-storage', () => ({ default: { getItem: vi.fn(), setItem: vi.fn() } }));
vi.mock('./comunidad', () => ({ api: vi.fn() }));

import { claveVista } from './deslizar';
import { aprenderDe, claseDe, mezclar, pesoDe, sinRepetir } from './descubrir';
import type { Publicacion } from './social';

const p = (id: string, tipo: Publicacion['tipo'], extra: Partial<Publicacion> = {}) =>
  ({ id, tipo, actualizado: '2026-01-01T00:00:00.000Z', datos: {}, ...extra }) as Publicacion;

describe('más de Zarza', () => {
  const items = [p('v1', 'video'), p('v2', 'video'), p('v3', 'video'), p('r1', 'resaltado'), p('r2', 'resaltado'), p('f1', 'reflexion')];

  it('no pone dos de la misma clase seguidas mientras haya otra', () => {
    for (let s = 0; s < 20; s++) {
      let semilla = s + 1;
      const azar = () => ((semilla = (semilla * 16807) % 2147483647) / 2147483647);
      const orden = mezclar(items, {}, new Set(), azar).map(claseDe);
      expect(orden).toHaveLength(6);
      for (let i = 1; i < 4; i++) expect(orden[i]).not.toBe(orden[i - 1]);
    }
  });

  it('lo ya visto va al final', () => {
    const vistas = new Set([claveVista(items[0]), claveVista(items[3])]);
    const orden = mezclar(items, {}, vistas).map((x) => x.id);
    expect(orden.slice(-2).sort()).toEqual(['r1', 'v1']);
  });

  it('si ya se vio todo, empieza por lo que se vio hace más tiempo, no por lo último', () => {
    const tres = [p('a', 'video'), p('b', 'video'), p('c', 'video')];
    // Vistas de la más vieja a la más reciente: c, a, b.
    const vistas = new Set([claveVista(tres[2]), claveVista(tres[0]), claveVista(tres[1])]);
    for (let s = 0; s < 10; s++) expect(mezclar(tres, {}, vistas).map((x) => x.id)).toEqual(['c', 'a', 'b']);
  });

  it('aprende: lo que se mira sube, lo que se pasa baja, y lo viejo se olvida', () => {
    let g = aprenderDe({}, 'video', 8_000);
    expect(pesoDe(g, 'video')).toBeGreaterThan(1);
    g = aprenderDe(g, 'versiculo', 600);
    expect(pesoDe(g, 'versiculo')).toBeLessThan(1);
    expect(aprenderDe(g, 'video', 3_000)).toBe(g);
    expect(aprenderDe({ video: 1 }, 'versiculo', 8_000).video).toBe(0.9);
  });

  it('lo que más gusta sale más al principio', () => {
    const muchos = Array.from({ length: 40 }, (_, i) => p(`x${i}`, i % 2 ? 'video' : 'resaltado'));
    let videosPrimero = 0;
    for (let s = 0; s < 200; s++) if (claseDe(mezclar(muchos, { video: 3 }, new Set())[0]) === 'video') videosPrimero++;
    expect(videosPrimero).toBeGreaterThan(120);
  });

  it('no repite lo que Zarza ya publicó en el muro', () => {
    const muro = [p('z', 'resaltado', { autorOficial: true, libro: 'jhn', capitulo: 3, versiculo: 16 }), p('m', 'video', { datos: { medios: ['u1'] } })];
    const mas = [p('a', 'resaltado', { libro: 'jhn', capitulo: 3, versiculo: 16 }), p('b', 'video', { datos: { medios: ['u1'] } }), p('c', 'video', { datos: { medios: ['u2'] } })];
    expect(sinRepetir(mas, muro).map((x) => x.id)).toEqual(['c']);
  });
});
