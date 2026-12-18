import { describe, expect, it } from 'vitest';

import { capitulosDe } from './capitulosEstudio';

describe('capitulosDe', () => {
  it('parte el estudio por sus títulos ## y guarda la entrada', () => {
    const r = capitulosDe('Una entrada.\n\n## Momento histórico\nTexto 1\n\n## **Protagonistas**\n- Pedro\n');
    expect(r.entrada).toBe('Una entrada.');
    expect(r.capitulos).toEqual([
      { titulo: 'Momento histórico', texto: 'Texto 1' },
      { titulo: 'Protagonistas', texto: '- Pedro' },
    ]);
  });
  it('sin títulos todo es entrada', () => {
    expect(capitulosDe('Solo texto').capitulos).toEqual([]);
  });
  it('### no parte capítulos', () => {
    expect(capitulosDe('## A\n### sub\nx').capitulos).toEqual([{ titulo: 'A', texto: '### sub\nx' }]);
  });
});
