import { describe, expect, it } from 'vitest';

import { BOOKS } from '../../tests/fixtures/books';
import { BOOK_SLUGS, bookIdFromParam, chapterHref, devocionalHref, enLector, verseHref } from './routes';

describe('rutas en español', () => {
  it('cada libro tiene un nombre de URL único y sin acentos', () => {
    expect(Object.keys(BOOK_SLUGS).sort()).toEqual(BOOKS.map((b) => b.id).sort());
    const slugs = Object.values(BOOK_SLUGS);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const s of slugs) expect(s).toMatch(/^[a-z0-9-]+$/);
  });

  it('arma los enlaces de capítulo y versículo', () => {
    expect(chapterHref('jhn', 3)).toBe('/juan/3');
    expect(verseHref('1co', 13, 4)).toBe('/1-corintios/13/4');
    expect(chapterHref('desconocido', 1)).toBe('/desconocido/1');
  });

  it('acepta el nombre en la URL, el código antiguo y mayúsculas o escapes', () => {
    expect(bookIdFromParam('juan')).toBe('jhn');
    expect(bookIdFromParam('1-corintios')).toBe('1co');
    expect(bookIdFromParam('JHN')).toBe('jhn');
    expect(bookIdFromParam('G%C3%A9nesis')).toBe('gen'); // con acento, como se escribe a mano
    expect(bookIdFromParam('Genesis')).toBe('gen');
  });

  it('ida y vuelta: del código a la URL y de la URL al código', () => {
    for (const b of BOOKS) expect(bookIdFromParam(chapterHref(b.id, 1).split('/')[1])).toBe(b.id);
  });
});

describe('devocional a pantalla completa', () => {
  it('lleva el tema de «Para ti» cuando el devocional sale de lo que se pidió al orar', () => {
    expect(devocionalHref('jhn', 14, 27, undefined, true, 'ansiedad')).toBe('/devocional/juan/14?v=27&pensar=1&pt=ansiedad');
    expect(devocionalHref('jhn', 14, 27)).toBe('/devocional/juan/14?v=27');
  });
});

describe('enLector', () => {
  it('reconoce el capítulo y el versículo en el lector', () => {
    expect(enLector('/juan/3')).toBe(true);
    expect(enLector('/juan/3/16')).toBe(true);
    expect(enLector('/apocalipsis/7')).toBe(true);
  });
  it('no confunde otras pantallas con número', () => {
    expect(enLector('/podcast/apocalipsis/7')).toBe(false);
    expect(enLector('/evento/12')).toBe(false);
    expect(enLector('/')).toBe(false);
  });
});
