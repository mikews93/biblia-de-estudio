import { describe, expect, it } from 'vitest';

import { armar, comentarioDel, markdown, paginaFicha, strongDe } from '../api/_paginas';
import { fichaHref, fichaId } from '../src/lib/fichaRuta';

const ls = [{ id: 'jhn', name: 'Juan', abbr: 'Jn', chapters: 21, testament: 'NT' }] as never;

describe('páginas para buscadores', () => {
  it('la ficha se sirve con o sin nombre en la dirección y su canónica es la que enlaza la app', async () => {
    const leer = async (r: string) =>
      r === '/data/fichas/f/h0085.json' ? { id: 'h0085', nombre: 'Abraham', tipo: 'm', breve: 'Hijo de Taré' } : r.endsWith('books.json') ? [] : null;
    for (const param of ['h0085', 'h0085-abraham', 'h0085-otro']) {
      const p = await paginaFicha(leer, param);
      expect(p?.ruta).toBe('/ficha/h0085-abraham');
      expect(p?.titulo).toBe('¿Quién fue Abraham en la Biblia?');
    }
    expect(await paginaFicha(leer, 'h9999-nadie')).toBeNull();

    const conFamilia = async (r: string) =>
      r === '/data/fichas/f/h1732.json'
        ? {
            id: 'h1732',
            nombre: 'David',
            tipo: 'm',
            tribu: 'Tribu de Judá',
            familia: { padres: [{ id: 'h3448', nombre: 'Isaí' }], conyuges: [], hijos: [{ id: 'h8010', nombre: 'Salomón' }, { id: 'h0053', nombre: 'Absalón' }], hermanos: [] },
          }
        : r.endsWith('books.json')
          ? []
          : null;
    const d = await paginaFicha(conFamilia, 'h1732-david');
    expect(d?.cuerpo).toContain('<h2>La familia de David</h2>');
    expect(d?.cuerpo).toContain('<a href="/ficha/h8010-salomon">Salomón</a>');
    const preguntas = (d?.ld.find((x) => (x as { '@type': string })['@type'] === 'FAQPage') as { mainEntity: { name: string; acceptedAnswer: { text: string } }[] }).mainEntity;
    expect(preguntas.map((q) => q.name)).toEqual(['¿Quiénes fueron los padres de David?', '¿Quiénes fueron los hijos de David?', '¿De qué tribu era David?']);
    expect(preguntas[0].acceptedAnswer.text).toBe('Según la Biblia, David fue hijo de Isaí.');
    expect(preguntas[2].acceptedAnswer.text).toBe('David era de la tribu de Judá.');
    expect(fichaHref({ id: 'h3078', nombre: 'Joaquín (Jeconías)' })).toBe('/ficha/h3078-joaquin');
    expect(fichaId('h3078-joaquin')).toBe('h3078');
  });


  it('lee los números de Strong como los escribe la app o la persona', () => {
    expect(strongDe('g26')).toBe('G0026');
    expect(strongDe('G3004G')).toBe('G3004G');
    expect(strongDe('H2148z')).toBe('H2148z');
    expect(strongDe('G20447')).toBe('G20447');
    expect(strongDe('juan')).toBeNull();
  });

  it('toma la nota más ajustada al versículo y deja fuera los resúmenes del capítulo', () => {
    const secciones = [
      { desde: 1, hasta: 1, partes: [], es: ['**10:1-42** Resumen de todo.'] },
      { desde: 27, hasta: 27, partes: [], es: ['**10:27-29** Como buen pastor…\n\nSigue la nota.'] },
      { desde: 30, hasta: 30, partes: [], es: ['**10:30** Otra.'] },
    ];
    expect(comentarioDel(secciones, 'jhn', 10, 28, true)).toEqual(['**10:27-29** Como buen pastor…', 'Sigue la nota.']);
    const jfb = [{ desde: 1, hasta: 30, partes: [], es: ['**13. Todo lo puedo—** fuerza.\n\n14. Otra cosa.'] }];
    expect(comentarioDel(jfb, 'php', 4, 13, true)).toEqual(['**13. Todo lo puedo—** fuerza.']);
  });

  it('de Matthew Henry solo los párrafos que citan el versículo', () => {
    const mhc = [
      { desde: 0, hasta: 0, partes: [], es: ['Capítulo ⟦jhn.10.1-jhn.10.42⟧.'] },
      { desde: 22, hasta: 42, partes: [], es: ['Algo general.\n\nYo les doy vida eterna, ⟦jhn.10.28⟧.'] },
    ];
    expect(comentarioDel(mhc, 'jhn', 10, 28, false)).toEqual(['Yo les doy vida eterna, ⟦jhn.10.28⟧.']);
  });

  it('convierte las citas en enlaces y escapa el texto', () => {
    expect(markdown(ls, '**Ver** ⟦jhn.3.16⟧ <b>')).toBe('<p><strong>Ver</strong> <a href="/juan/3/16">Juan 3:16</a> &lt;b&gt;</p>');
  });

  it('deja el contenido junto a la app, con título, canónica y datos estructurados', () => {
    const shell = '<html><head><title>Zarza</title></head><body><div id="root"></div></body></html>';
    const html = armar(shell, { titulo: 'Juan 3:16', descripcion: 'd', ruta: '/juan/3/16', cuerpo: '<h1>Juan 3:16</h1>', ld: [{ a: '</script>' }] });
    expect(html).toContain('<link rel="canonical" href="https://zarzabiblia.com/juan/3/16" />');
    expect(html).toContain('<div id="root"></div><main class="seo"><h1>Juan 3:16</h1></main>');
    expect(html).toContain('\\u003c/script>');
  });
});
