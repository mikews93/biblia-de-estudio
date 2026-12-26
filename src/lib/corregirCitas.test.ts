import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { BOOKS } from '../../tests/fixtures/books';
import { buscarEnBiblia, corregirCitas, sinCitasRepetidas } from './corregirCitas';

const leer = async (book: string, chapter: number, version = 'rv1909') =>
  JSON.parse(readFileSync(`public/data/text/${version}/${book}/${chapter}.json`, 'utf8'));
const base = { books: BOOKS, leer, versiones: ['rv1909'] };

describe('corregirCitas', () => {
  it('deja igual una respuesta con las citas bien', async () => {
    const texto = 'Dios «ha dado á su Hijo unigénito» (Juan 3:16).';
    expect(await corregirCitas(texto, base)).toEqual({ texto, cambios: [] });
  });

  it('pone el versículo de al lado si las palabras están ahí', async () => {
    const { texto } = await corregirCitas('«Porque no envió Dios á su Hijo al mundo» (Juan 3:16).', base);
    expect(texto).toBe('«Porque no envió Dios á su Hijo al mundo» (Juan 3:17).');
  });

  it('busca la frase en el capítulo y luego en toda la Biblia', async () => {
    const enCapitulo = await corregirCitas('Jesús dice «el que en él cree, no es condenado» (Juan 3:2).', base);
    expect(enCapitulo.texto).toContain('(Juan 3:18)');
    const enOtroLibro = await corregirCitas('«Jehová es mi pastor; nada me faltará» (Juan 3:17).', {
      ...base,
      buscar: (f) => buscarEnBiblia(f, BOOKS.filter((b) => b.id === 'psa'), (b, c) => leer(b, c)),
    });
    expect(enOtroLibro.texto).toBe('«Jehová es mi pastor; nada me faltará» (Salmos 23:1).');
  });

  it('cita el capítulo si el versículo no existe', async () => {
    const { texto } = await corregirCitas('Lo repite en Juan 3:99 y en Juan 30:1.', base);
    expect(texto).toBe('Lo repite en Juan 3 y en Juan.');
  });

  it('pide a la IA lo que no se arregla solo y aplica sus cambios', async () => {
    const pedidos: unknown[] = [];
    const { texto } = await corregirCitas('Pablo enseña. Romanos 8:28 dice: «el amor nunca deja de ser» y nos consuela.', {
      ...base,
      reparar: async (t, problemas) => {
        pedidos.push(problemas);
        return [{ de: 'Romanos 8:28 dice: «el amor nunca deja de ser»', a: '1 Corintios 13:8 dice: «La caridad nunca deja de ser»' }];
      },
    });
    expect(pedidos).toHaveLength(1);
    expect(texto).toBe('Pablo enseña. 1 Corintios 13:8 dice: «La caridad nunca deja de ser» y nos consuela.');
  });

  it('si nada la arregla, quita la oración con la frase inventada', async () => {
    const { texto, cambios } = await corregirCitas('Dios es fiel. Romanos 8:28 dice: «los gatos vuelan sobre el mar». Confía en él.', base);
    expect(texto).toBe('Dios es fiel. Confía en él.');
    expect(cambios).toEqual(['quitada: Romanos 8:28']);
  });
});

describe('comillas junto a una fuente', () => {
  it('no llama a la IA ni cambia nada si solo no cuadran las comillas de una fuente ⟦n⟧', async () => {
    let llamadas = 0;
    const texto = 'Respuesta a «¿qué significa unigénito en este versículo?» ⟦1⟧.';
    const r = await corregirCitas(texto, {
      ...base,
      sources: [{ n: 1, label: 'Juan 3:16', ref: 'jhn.3.16' }],
      reparar: async () => {
        llamadas++;
        return [];
      },
    });
    expect(r.texto).toBe(texto);
    expect(llamadas).toBe(0);
  });
});

describe('comillas rectas', () => {
  it('empareja las comillas rectas en orden y no borra las oraciones de alrededor', async () => {
    // Antes, la comilla que cierra "Verbo" se tomaba como la que abre, lo citado era «son nombres… dice que Dios», no cuadraba y se borraban las oraciones.
    const texto =
      '"Hijo" y "Verbo" son nombres de Cristo. Juan 3:16 dice que Dios "ha dado á su Hijo unigénito" al mundo. Y lo envió para salvar.';
    let llamadas = 0;
    const r = await corregirCitas(texto, {
      ...base,
      reparar: async () => {
        llamadas++;
        return [];
      },
    });
    expect(r).toEqual({ texto, cambios: [] });
    expect(llamadas).toBe(0);
  });

  it('corrige la cita entre comillas rectas sin tocar las palabras cortas', async () => {
    const { texto } = await corregirCitas('"Hijo" y "Verbo" son nombres de Cristo. Juan 3:16 dice "Porque no envió Dios á su Hijo al mundo".', base);
    expect(texto).toBe('"Hijo" y "Verbo" son nombres de Cristo. Juan 3:17 dice "Porque no envió Dios á su Hijo al mundo".');
  });
});

describe('sinCitasRepetidas', () => {
  it('deja una sola cita cuando la IA repite la corta pegada al versículo', () => {
    expect(sinCitasRepetidas('Dice que "amó Dios al mundo"De tal manera amó Dios al mundo⟦1⟧.')).toBe('Dice que "De tal manera amó Dios al mundo"⟦1⟧.');
    expect(sinCitasRepetidas('Dice que "amó Dios al mundo""De tal manera amó Dios al mundo"⟦1⟧.')).toBe('Dice que "De tal manera amó Dios al mundo"⟦1⟧.');
    expect(sinCitasRepetidas('Dice que «amó Dios al mundo»«De tal manera amó Dios al mundo»⟦2⟧.')).toBe('Dice que «De tal manera amó Dios al mundo»⟦2⟧.');
  });

  it('no toca citas normales', () => {
    for (const t of [
      'Dice que "amó Dios al mundo" y lo repite: De tal manera amó Dios al mundo⟦1⟧.',
      'Dice que "amó Dios al mundo": De tal manera amó Dios al mundo⟦1⟧.',
      '"Luz" y "Verbo"Otra cosa distinta⟦1⟧.',
      'Dios «ha dado á su Hijo unigénito» (Juan 3:16).',
    ])
      expect(sinCitasRepetidas(t)).toBe(t);
  });
});

describe('citas que estaban bien (Deuteronomio 13:3, 2026-12-25)', () => {
  const buscar = (f: string) => buscarEnBiblia(f, BOOKS, (b, c) => leer(b, c));

  it('no cambia la referencia por el sentido de una palabra entre comillas', async () => {
    const texto =
      'En Deuteronomio 13:3 el hebreo usa ***nasah***, que según el léxico significa "probar" o "poner a prueba": observar a alguien mientras actúa para conocerlo<a>⟦3⟧</a>. Es el primer sentido.';
    let llamadas = 0;
    const r = await corregirCitas(texto, { ...base, buscar, reparar: async () => (llamadas++, []) });
    expect(r).toEqual({ texto, cambios: [] });
    expect(llamadas).toBe(0);
  });

  it('no lleva a otro libro una frase corta que está en muchos versículos', async () => {
    expect(await buscar('poner a prueba')).toBeNull();
    expect(await buscar('Jehová es mi pastor; nada me faltará')).toMatchObject({ book: 'psa', chapter: 23, verse: 1 });
  });

  it('al cambiar una referencia deja la palabra de antes («En Juan…»)', async () => {
    const { texto } = await corregirCitas('En Juan 3:16 dice «Porque no envió Dios á su Hijo al mundo».', base);
    expect(texto).toBe('En Juan 3:17 dice «Porque no envió Dios á su Hijo al mundo».');
  });
});
