import { describe, expect, it } from 'vitest';

import { deComunidad, deZarza, filtrar, porqueTerminaste } from './descubrirPlanes';
import type { MyPlan } from './planes';
import { PLANS } from './planesCatalogo';

const caps = () => 20;
const zarza = PLANS.map((d) => deZarza(d, caps));
const comunidad = deComunidad({
  codigo: 'ABC2345',
  titulo: 'Perdonar de verdad',
  descripcion: 'Siete días para soltar.',
  categorias: ['fe', 'familia'],
  dias: Array.from({ length: 7 }, () => ({ titulo: '', lecturas: [['mat', 18]], nota: '', pregunta: '' })),
  autor: { nombre: 'Ana Gómez', iglesia: 'Vida Nueva', foto: null },
  estado: 'publicado',
  leyendo: 4,
});
const todos = [...zarza, comunidad];

describe('Descubrir planes', () => {
  it('los de temporada van en «Año cristiano» y los de un tema tienen 7 días', () => {
    expect(zarza.find((p) => p.id === 'adviento')?.categorias).toEqual(['temporada']);
    expect(zarza.find((p) => p.id === 'paz-ansiedad')?.dias).toBe(7);
  });
  it('filtra por tema, duración y texto (también el autor y su iglesia)', () => {
    expect(filtrar(todos, { texto: '', categoria: 'familia', duracion: null }).map((p) => p.id)).toEqual(['c-ABC2345']);
    expect(filtrar(todos, { texto: 'gomez', categoria: null, duracion: null }).map((p) => p.id)).toEqual(['c-ABC2345']);
    expect(filtrar(todos, { texto: '', categoria: 'ansiedad', duracion: 'corto' }).every((p) => p.dias <= 7)).toBe(true);
  });
  it('«Porque terminaste» sugiere planes del mismo tema que no se han empezado', () => {
    const mio = { id: 'libre-condenacion', def: 'libre-condenacion', title: 'Libre de condenación', finished: '2026-12-01' } as MyPlan;
    const r = porqueTerminaste([mio], todos);
    expect(r?.de).toBe('Libre de condenación');
    expect(r?.planes.map((p) => p.id)).toContain('c-ABC2345');
    expect(r?.planes.map((p) => p.id)).not.toContain('libre-condenacion');
  });
});
