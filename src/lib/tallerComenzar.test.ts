import { describe, expect, it } from 'vitest';

import { sugerencias } from './tallerComenzar';

describe('sugerencias para empezar un mensaje', () => {
  it('pone primero lo que venía leyendo y no repite capítulos', () => {
    const s = sugerencias('sermon', { book: 'luk', chapter: 15 }, new Date(2026, 11, 28));
    expect(s[0]).toEqual({ pasaje: { book: 'luk', chapter: 15 }, motivo: 'Lo que venías leyendo' });
    const capitulos = s.map((x) => `${x.pasaje.book} ${x.pasaje.chapter}`);
    expect(new Set(capitulos).size).toBe(capitulos.length);
    expect(s.length).toBeLessThanOrEqual(5);
  });

  it('sin lectura empieza por el versículo del día con su contexto', () => {
    const s = sugerencias('reflexion', null, new Date(2026, 11, 28));
    expect(s[0].motivo).toBe('Alrededor del versículo de hoy');
    expect(s[0].pasaje.from).toBeGreaterThanOrEqual(1);
    expect(s[0].pasaje.to! - s[0].pasaje.from!).toBeLessThanOrEqual(4);
    expect(s.length).toBeGreaterThanOrEqual(3);
  });
});
