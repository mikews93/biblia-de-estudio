import { describe, expect, it } from 'vitest';

import { DIAS_DESLIZAR, MAX_DESLIZAR, aspectoDe, claveVista, cuantasSinVer, deAntes, ordenParaVer, otraVuelta, paraDeslizar, partirPorVistas } from './deslizar';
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

describe('lo ya visto', () => {
  const p = (id: string, actualizado = '2026-12-05T10:00:00Z') => ({ id, actualizado }) as Publicacion;
  it('pone primero lo que falta y cuenta solo eso', () => {
    const posts = [p('a'), p('b'), p('c')];
    const vistas = new Set([claveVista(p('a'))]);
    expect(ordenParaVer(posts, vistas).map((x) => x.id)).toEqual(['b', 'c', 'a']);
    expect(cuantasSinVer(posts, vistas)).toBe(2);
  });
  it('lo de hoy ya visto no abre el deslizar: va aparte, a la mezcla de lo de antes', () => {
    const posts = [p('zarza-hoy'), p('b')];
    const r = partirPorVistas(posts, new Set([claveVista(p('zarza-hoy'))]));
    expect(r.nuevas.map((x) => x.id)).toEqual(['b']);
    expect(r.vistas.map((x) => x.id)).toEqual(['zarza-hoy']);
  });
  it('vuelve a ser nueva si se actualizó', () => {
    expect(cuantasSinVer([p('a', '2026-12-05T11:00:00Z')], new Set([claveVista(p('a'))]))).toBe(1);
  });
});

describe('lo de antes, para que el deslizar no se acabe', () => {
  it('toma lo más viejo que los días del deslizar, sin lo mío, lo fijado ni repetidos', () => {
    const viejo = post({ id: 'v', actualizado: hace(24 * (DIAS_DESLIZAR + 2)) });
    const nuevo = post({ id: 'n', actualizado: hace(2) });
    const mio = post({ id: 'm', mia: true, actualizado: hace(24 * 10) });
    const fijado = post({ id: 'f', datos: { fijado: true }, actualizado: hace(24 * 10) });
    expect(deAntes([viejo, nuevo, mio, fijado, viejo], ahora).map((p) => p.id)).toEqual(['v']);
  });

  it('otra vuelta no empieza por lo que acaba de salir', () => {
    const [a, b, c] = ['a', 'b', 'c'].map((id) => post({ id }));
    expect(otraVuelta([a, b, c], a).map((p) => p.id)).toEqual(['b', 'c', 'a']);
    expect(otraVuelta([b, a, c], a).map((p) => p.id)).toEqual(['b', 'a', 'c']);
    expect(otraVuelta([a], a).map((p) => p.id)).toEqual(['a']);
  });
});
