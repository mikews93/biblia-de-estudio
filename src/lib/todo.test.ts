import { describe, expect, it } from 'vitest';

import { catalogo, filtrar } from './todo';

const ids = (texto: string) => filtrar(catalogo({ book: 'jhn', chapter: 3 }), texto).flatMap((g) => g.funciones.map((f) => f.id));

describe('Todo en Zarza', () => {
  it('lleva a «Fuentes y créditos» al buscar fuentes, documentos, libros, créditos o comentarios', () => {
    for (const q of ['fuentes', 'Documentos', 'libros', 'créditos', 'creditos', 'comentarios', 'de dónde sale']) expect(ids(q)).toContain('fuentes');
  });
});
