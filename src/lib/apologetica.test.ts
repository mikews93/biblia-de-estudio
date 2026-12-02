import { describe, expect, it } from 'vitest';

import { BOOKS } from '../../tests/fixtures/books';
import { ARGUMENTOS, CLASICOS, GRUPOS, LIBROS, PRUEBAS, libroHref, librosParaIa } from './apologetica';
import { parseCita } from './cita';
import { PREPARADAS } from './preguntasPreparadas';

describe('apologética', () => {
  it('cada argumento tiene grupo, pasaje válido y clásicos y libros que existen', () => {
    for (const a of ARGUMENTOS) {
      expect(GRUPOS.some((g) => g.id === a.grupo)).toBe(true);
      const c = parseCita(a.pasaje, BOOKS, ['rv1909']);
      expect(c && !c.problem && c.verse, a.pasaje).toBeTruthy();
      for (const id of a.clasicos) expect(CLASICOS.some((x) => x.id === id), id).toBe(true);
      for (const id of a.libros) expect(LIBROS.some((x) => x.id === id), id).toBe(true);
    }
  });

  it('las cinco pruebas de 1 Juan 4 tienen pasajes válidos', () => {
    expect(PRUEBAS).toHaveLength(5);
    for (const p of PRUEBAS) {
      const c = parseCita(p.pasaje, BOOKS, ['rv1909']);
      expect(c && !c.problem && c.verse, p.pasaje).toBeTruthy();
    }
  });

  it('las preguntas son preparadas únicas, en la categoría «Defender la fe»', () => {
    const ids = PREPARADAS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const a of ARGUMENTOS) expect(PREPARADAS.find((p) => p.id === a.id)).toMatchObject({ cat: 'apologetica', texto: a.pregunta });
  });

  it('los libros con derechos solo se enlazan a una búsqueda en la tienda', () => {
    expect(libroHref(LIBROS[0])).toMatch(/^https:\/\/www\.amazon\.com\/s\?k=/);
    expect(librosParaIa()).toContain('«Mero cristianismo», de C. S. Lewis');
  });
});
