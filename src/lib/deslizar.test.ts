import { describe, expect, it } from 'vitest';

import { DIAS_DESLIZAR, MAX_DESLIZAR, aspectoDe, claveVista, cuantasSinVer, duracionDe, ordenParaVer, paraDeslizar, pasoDelToque } from './deslizar';
import type { Publicacion } from './social';

const ahora = Date.parse('2026-12-02T20:00:00Z');
const hace = (h: number) => new Date(ahora - h * 3_600_000).toISOString();
const post = (o: Partial<Publicacion>): Publicacion =>
  ({
    id: Math.random().toString(36).slice(2),
    tipo: 'resaltado',
    audiencia: 'amigos',
    libro: 'JHN',
    libroNombre: 'Juan',
    capitulo: 3,
    versiculo: 16,
    version: null,
    cita: 'Porque de tal manera amó Dios al mundo',
    texto: null,
    datos: {},
    creado: hace(1),
    actualizado: hace(1),
    autorId: 'a',
    autor: 'Ana',
    autorFoto: null,
    mia: false,
    meGusta: 0,
    yoMeGusta: false,
    comentarios: 0,
    ...o,
  }) as Publicacion;

describe('paraDeslizar', () => {
  it('deja fuera lo mío y lo viejo', () => {
    const r = paraDeslizar(
      [post({ id: 'mio', mia: true }), post({ id: 'viejo', actualizado: hace(DIAS_DESLIZAR * 24 + 1) }), post({ id: 'ok' })],
      ahora,
    );
    expect(r.map((p) => p.id)).toEqual(['ok']);
  });

  it('deja fuera lo que no tiene nada que mostrar', () => {
    const r = paraDeslizar(
      [post({ id: 'vacio', cita: null, texto: null }), post({ id: 'lectura', tipo: 'lectura', cita: null, datos: { capitulos: [3] } })],
      ahora,
    );
    expect(r.map((p) => p.id)).toEqual(['lectura']);
  });

  it('ordena de lo más nuevo a lo más viejo y tiene un tope', () => {
    const muchos = Array.from({ length: MAX_DESLIZAR + 5 }, (_, i) => post({ id: `p${i}`, actualizado: hace(i + 1) }));
    const r = paraDeslizar([...muchos].reverse(), ahora);
    expect(r).toHaveLength(MAX_DESLIZAR);
    expect(r[0].id).toBe('p0');
  });
});

describe('aspectoDe', () => {
  it('la imagen compartida conserva su fondo y su letra', () => {
    const a = aspectoDe(post({ tipo: 'imagen', datos: { estilo: 'Mar', letra: 'cursiva' } }));
    expect(a.fondo.name).toBe('Mar');
    expect(a.letra.id).toBe('cursiva');
  });

  it('lo demás recibe un fondo dibujado, siempre el mismo para la misma publicación', () => {
    const p = post({ id: 'abc-123' });
    expect(aspectoDe(p).fondo.grupo).toBe('ilustracion');
    expect(aspectoDe(p).fondo.name).toBe(aspectoDe({ ...p }).fondo.name);
  });
});

describe('pasar como historias', () => {
  const base = { tipo: 'resaltado', texto: null, cita: null, datos: {} } as unknown as Publicacion;
  it('da tiempo para leer, entre 6 y 15 s', () => {
    expect(duracionDe(base)).toBe(6_000);
    expect(duracionDe({ ...base, cita: 'x'.repeat(100) })).toBe(9_500);
    expect(duracionDe({ ...base, texto: 'x'.repeat(400), cita: 'y'.repeat(200) })).toBe(15_000);
  });
  it('un carrusel deja 4 s por imagen', () => {
    expect(duracionDe({ ...base, tipo: 'carrusel', datos: { medios: ['a', 'b', 'c'] } })).toBe(12_000);
  });
  it('a la izquierda vuelve, en el resto sigue', () => {
    expect(pasoDelToque(50, 400)).toBe(-1);
    expect(pasoDelToque(140, 400)).toBe(1);
    expect(pasoDelToque(390, 400)).toBe(1);
  });
});

describe('lo ya visto', () => {
  const p = (id: string, actualizado = '2026-12-05T10:00:00Z') => ({ id, actualizado }) as Publicacion;
  it('pone primero lo que falta y cuenta solo eso', () => {
    const posts = [p('a'), p('b'), p('c')];
    const vistas = new Set([claveVista(p('a'))]);
    expect(ordenParaVer(posts, vistas).map((x) => x.id)).toEqual(['b', 'c', 'a']);
    expect(cuantasSinVer(posts, vistas)).toBe(2);
  });
  it('vuelve a ser nueva si se actualizó', () => {
    expect(cuantasSinVer([p('a', '2026-12-05T11:00:00Z')], new Set([claveVista(p('a'))]))).toBe(1);
  });
});
